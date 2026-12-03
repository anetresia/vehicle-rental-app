import asyncio
import unittest
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from types import SimpleNamespace
from unittest.mock import Mock, patch

import jwt
from fastapi import HTTPException
from sqlalchemy.dialects import mysql

from backend.app.auth.security import decode_access_token, require_admin
from backend.app.auth.throttle import LoginThrottle
from backend.app.main import app
from backend.app.rental import rental_terms
from backend.app.routers.booking import cancel_my_booking, require_no_overlap, transition_booking
from backend.app.routers.vehicle import delete_vehicle, validate_availability


class RentalTests(unittest.TestCase):
    def test_colombo_dates_duration_and_decimal_total(self):
        result = rental_terms(
            datetime.fromisoformat("2030-01-02T00:00:00+05:30"),
            datetime.fromisoformat("2030-01-02T18:30:01+00:00"),
            Decimal("1000.05"), now=datetime(2030, 1, 1, tzinfo=timezone.utc),
        )
        self.assertEqual(result, (datetime(2030, 1, 2), datetime(2030, 1, 3, 0, 0, 1),
                                  2, Decimal("1000.05"), Decimal("2000.10")))

    def test_date_validation(self):
        now = datetime(2030, 1, 1, tzinfo=timezone.utc)
        with self.assertRaises(HTTPException):
            rental_terms(now, now, Decimal("100"), now=now)
        with self.assertRaises(HTTPException):
            rental_terms(now - timedelta(days=1), now, Decimal("100"), now=now)
        self.assertEqual(rental_terms(now, now + timedelta(days=1), Decimal("100"), now=now)[2], 1)

    def test_terminal_status(self):
        for status in ("completed", "cancelled"):
            with self.assertRaises(HTTPException) as failure:
                transition_booking(Mock(), SimpleNamespace(status=status), None, "pending")
            self.assertEqual(failure.exception.status_code, 409)

    @patch("backend.app.routers.booking.require_no_overlap")
    def test_activation_rechecks_overlap(self, overlap):
        booking = SimpleNamespace(id=1, status="confirmed", start_date=1, end_date=2)
        vehicle = SimpleNamespace(id=3, status="available", is_available=True)
        db = Mock()
        self.assertEqual(transition_booking(db, booking, vehicle, "active").status, "active")
        overlap.assert_called_once_with(db, 3, 1, 2, 1)
        db.commit.assert_called_once()

    @patch("backend.app.routers.booking.lock_booking")
    def test_owner_cancellation(self, lock):
        booking = SimpleNamespace(id=1, status="confirmed")
        lock.return_value = (booking, None)
        db = Mock()
        result = cancel_my_booking(1, SimpleNamespace(id=42), db)
        lock.assert_called_once_with(db, 1, 42)
        self.assertEqual(result.status, "cancelled")

    def test_overlap_uses_current_locking_read(self):
        db = Mock()
        query = db.query.return_value.filter.return_value
        query.with_for_update.return_value.first.return_value = (1,)
        with self.assertRaises(HTTPException) as failure:
            require_no_overlap(db, 1, datetime(2030, 1, 2), datetime(2030, 1, 3))
        self.assertEqual(failure.exception.status_code, 409)
        clauses = db.query.return_value.filter.call_args.args
        self.assertIn("start_date <", str(clauses[2].compile(dialect=mysql.dialect())))
        self.assertIn("end_date >", str(clauses[3].compile(dialect=mysql.dialect())))

    @patch("backend.app.routers.vehicle.lock_vehicle")
    def test_history_prevents_delete(self, lock):
        lock.return_value = SimpleNamespace(id=4)
        db = Mock()
        db.query.return_value.filter.return_value.with_for_update.return_value.first.return_value = (1,)
        with self.assertRaises(HTTPException) as failure:
            delete_vehicle(4, SimpleNamespace(role="admin"), db)
        self.assertEqual(failure.exception.status_code, 409)
        db.delete.assert_not_called()

    def test_fleet_availability_validation(self):
        with self.assertRaises(HTTPException):
            validate_availability("inactive", True)
        validate_availability("maintenance", False)


class AuthTests(unittest.TestCase):
    def test_customer_cannot_pass_admin_guard(self):
        with self.assertRaises(HTTPException) as failure:
            require_admin(SimpleNamespace(role="customer"))
        self.assertEqual(failure.exception.status_code, 403)

    def test_expired_and_missing_claims(self):
        now = datetime.now(timezone.utc)
        key = "isolated-test-key-abcdefghijklmnopqrstuvwxyz"
        with patch("backend.app.auth.security.settings", SimpleNamespace(
            JWT_SECRET_KEY=key, JWT_ALGORITHM="HS256"
        )):
            for payload in ({"sub": "1"}, {"sub": "1", "exp": now - timedelta(seconds=1)}):
                self.assertIsNone(decode_access_token(jwt.encode(payload, key, algorithm="HS256")))
            valid = jwt.encode({"sub": "1", "exp": now + timedelta(minutes=1)}, key, algorithm="HS256")
            self.assertEqual(decode_access_token(valid)["sub"], "1")

    def test_login_throttle_counts_account_across_sources_and_expires(self):
        now = [0]
        throttle = LoginThrottle(clock=lambda: now[0])
        for attempt in range(10):
            throttle.check(str(attempt), "account")
        with self.assertRaises(HTTPException) as failure:
            throttle.check("another source", "account")
        self.assertEqual(failure.exception.status_code, 429)
        self.assertEqual(failure.exception.headers["Retry-After"], "60")
        now[0] = 61
        throttle.check("another source", "account")

    def test_anonymous_http_guards_and_vehicle_contract(self):
        async def status(path):
            messages = []

            async def send(message):
                messages.append(message)

            async def receive():
                return {"type": "http.request", "body": b"", "more_body": False}

            scope = {
                "type": "http", "asgi": {"version": "3.0"}, "http_version": "1.1",
                "method": "GET", "scheme": "http", "path": path,
                "raw_path": path.encode(), "query_string": b"", "root_path": "",
                "headers": [], "server": ("localhost", 80), "client": ("localhost", 50000),
            }
            await app(scope, receive, send)
            return messages[0]["status"]

        for path in ("/api/bookings/my", "/api/dashboard/stats", "/api/vehicles/admin"):
            self.assertEqual(asyncio.run(status(path)), 401, path)
        schemas = app.openapi()["components"]["schemas"]
        self.assertNotIn("registration_number", schemas["PublicVehicleResponse"]["properties"])
        self.assertIn("registration_number", schemas["VehicleResponse"]["properties"])
