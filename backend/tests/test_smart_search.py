import unittest
from datetime import datetime, timezone
from decimal import Decimal
from types import SimpleNamespace
from unittest.mock import Mock, patch

from fastapi import HTTPException, Response
from sqlalchemy.dialects import mysql
from sqlalchemy.orm import Query, Session

from backend.app.rental import overlapping_reservations, rental_window
from backend.app.routers import booking, vehicle
from backend.app.schemas.booking import BookingCreate


PICKUP = datetime(2099, 1, 2)
RETURN = datetime(2099, 1, 4)


def sql(query):
    return str(query.statement.compile(
        dialect=mysql.dialect(paramstyle="named"), compile_kwargs={"literal_binds": True}
    ))


class SmartSearchTests(unittest.TestCase):
    def test_colombo_midnight_and_invalid_ranges(self):
        instant = datetime.fromisoformat("2099-01-01T18:30:00+00:00")
        end = datetime.fromisoformat("2099-01-02T18:30:01+00:00")
        now = datetime(2099, 1, 1, tzinfo=timezone.utc)
        self.assertEqual(
            rental_window(instant, end, now=now),
            (PICKUP, datetime(2099, 1, 3, 0, 0, 1), 2),
        )
        for start, finish in ((end, instant), (instant, instant),
                              (datetime(2098, 1, 1), end)):
            with self.subTest(start=start, end=finish), self.assertRaises(HTTPException):
                rental_window(start, finish, now=now)

    def test_incomplete_catalog_interval_requires_no_query(self):
        db = Mock()
        with self.assertRaises(HTTPException) as failure:
            vehicle.get_vehicles(pickup_date=PICKUP, db=db)
        self.assertEqual(failure.exception.status_code, 422)
        db.query.assert_not_called()

    def test_only_confirmed_active_block_and_adjacent_boundaries_are_strict(self):
        conditions = overlapping_reservations(7, PICKUP, RETURN)
        self.assertEqual(conditions[1].right.value, ["confirmed", "active"])
        self.assertTrue(conditions[2].compare(
            booking.Booking.start_date < RETURN
        ))
        self.assertTrue(conditions[3].compare(
            booking.Booking.end_date > PICKUP
        ))

    @patch.object(Query, "all", autospec=True, return_value=["page item"])
    @patch.object(Query, "count", autospec=True, return_value=25)
    def test_date_search_query_and_pagination_metadata(self, count, all_rows):
        with Session() as db:
            result = vehicle.get_vehicles(
                search="compact", category="car", max_price=Decimal("1500"),
                pickup_date=PICKUP, return_date=RETURN, sort="price_desc",
                page=2, page_size=12, db=db,
            )
        self.assertEqual(result, {"items": ["page item"], "page": 2, "page_size": 12,
                                  "total": 25, "total_pages": 3})
        filtered_sql = sql(count.call_args.args[0])
        self.assertIn("lower(vehicles.name) LIKE lower('%compact%')", filtered_sql)
        self.assertIn("vehicles.category = 'car'", filtered_sql)
        self.assertIn("vehicles.price_per_day <= 1500", filtered_sql)
        self.assertIn("vehicles.is_available IS true", filtered_sql)
        self.assertIn("vehicles.status = 'available'", filtered_sql)
        self.assertIn("NOT (EXISTS", filtered_sql)
        self.assertIn("bookings.vehicle_id = vehicles.id", filtered_sql)
        self.assertIn("bookings.status IN ('confirmed', 'active')", filtered_sql)
        self.assertNotIn("ORDER BY", filtered_sql)
        self.assertIn("ORDER BY vehicles.price_per_day DESC, vehicles.id ASC", sql(all_rows.call_args.args[0]))
        self.assertIn("LIMIT 12, 12", sql(all_rows.call_args.args[0]))

    @patch.object(Query, "all", autospec=True, return_value=[])
    @patch.object(Query, "count", autospec=True, return_value=0)
    def test_stable_sort_and_legacy_array(self, count, all_rows):
        with Session() as db:
            self.assertEqual(vehicle.get_vehicles(db=db), [])
            count.assert_not_called()
            for sort, order in (("newest", "vehicles.created_at DESC, vehicles.id DESC"),
                                ("price_asc", "vehicles.price_per_day ASC, vehicles.id ASC")):
                result = vehicle.get_vehicles(sort=sort, page_size=10, db=db)
                self.assertEqual((result["page"], result["total_pages"]), (1, 0))
                self.assertIn("ORDER BY " + order, sql(all_rows.call_args.args[0]))

    @patch.object(Query, "first", autospec=True)
    def test_quote_rate_and_inventory_snapshot(self, first):
        with Session() as db:
            for status, flag, blocked, available in (
                ("available", True, False, True),
                ("available", True, True, False),
                ("inactive", True, False, False),
                ("available", False, False, False),
            ):
                first.return_value = (SimpleNamespace(
                    id=8, status=status, is_available=flag, price_per_day=Decimal("123.45")
                ), blocked)
                response = Response()
                quote = vehicle.get_rental_quote(8, response, PICKUP, RETURN, db)
                self.assertEqual(quote.available, available)
                self.assertEqual(quote.currency, "LKR")
                self.assertEqual(quote.total_amount, Decimal("246.90"))
                self.assertEqual(quote.model_dump(mode="json")["total_amount"], "246.90")
                self.assertEqual(quote.pickup_date.isoformat(), "2099-01-02T00:00:00+05:30")
                self.assertEqual(response.headers["Cache-Control"], "no-store")
            self.assertIn("bookings.vehicle_id = vehicles.id", sql(first.call_args.args[0]))
            first.return_value = None
            with self.assertRaises(HTTPException) as failure:
                vehicle.get_rental_quote(8, Response(), PICKUP, RETURN, db)
            self.assertEqual(failure.exception.status_code, 404)

    @patch.object(booking, "require_no_overlap")
    @patch.object(booking, "lock_vehicle")
    def test_price_and_availability_rechecked_before_write(self, lock_vehicle, overlap):
        db = Mock()
        lock_vehicle.return_value = SimpleNamespace(
            id=8, status="available", is_available=True, price_per_day=Decimal("130.00")
        )
        request = BookingCreate(vehicle_id=8, start_date=PICKUP, end_date=RETURN,
                                quoted_price_per_day=Decimal("123.45"))
        customer = SimpleNamespace(id=3, role="customer")
        with self.assertRaises(HTTPException) as failure:
            booking.create_booking(request, customer, db)
        self.assertEqual(failure.exception.status_code, 409)
        self.assertIn("price has changed", failure.exception.detail)
        lock_vehicle.assert_called_once_with(db, 8)
        overlap.assert_called_once_with(db, 8, PICKUP, RETURN)
        db.add.assert_not_called()
        db.commit.assert_not_called()

        lock_vehicle.return_value.price_per_day = Decimal("123.45")
        overlap.side_effect = HTTPException(409, "Vehicle is already booked for these dates")
        with self.assertRaises(HTTPException) as failure:
            booking.create_booking(request, customer, db)
        self.assertEqual(failure.exception.status_code, 409)
        db.commit.assert_not_called()

    @patch.object(booking, "require_no_overlap")
    @patch.object(booking, "lock_vehicle")
    def test_successful_booking_preserves_price_snapshot_and_role_check(self, lock_vehicle, overlap):
        db = Mock()
        lock_vehicle.return_value = SimpleNamespace(
            id=8, status="available", is_available=True, price_per_day=Decimal("123.45")
        )
        request = BookingCreate(vehicle_id=8, start_date=PICKUP, end_date=RETURN,
                                quoted_price_per_day=Decimal("123.45"))
        with self.assertRaises(HTTPException) as failure:
            booking.create_booking(request, SimpleNamespace(id=1, role="admin"), db)
        self.assertEqual(failure.exception.status_code, 403)
        lock_vehicle.assert_not_called()

        result = booking.create_booking(request, SimpleNamespace(id=3, role="customer"), db)
        self.assertEqual((result.status, result.customer_id, result.total_amount),
                         ("pending", 3, Decimal("246.90")))
        overlap.assert_called_once_with(db, 8, PICKUP, RETURN)
        db.commit.assert_called_once()
