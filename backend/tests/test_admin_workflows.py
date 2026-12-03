import unittest
from datetime import datetime
from decimal import Decimal
from types import SimpleNamespace
from unittest.mock import Mock, patch

from fastapi import HTTPException
from sqlalchemy.dialects import mysql
from sqlalchemy.orm import Query, Session

from backend.app.routers import booking, dashboard, user, vehicle
from backend.app.schemas.booking import AdminBookingResponse, CustomerBookingResponse


NOW = datetime(2099, 1, 2, 12)
FUTURE = datetime(2099, 1, 3, 12)
PAST = datetime(2099, 1, 1, 12)


def sql(query):
    return str(query.statement.compile(
        dialect=mysql.dialect(paramstyle="named"), compile_kwargs={"literal_binds": True}
    ))


class BookingContracts(unittest.TestCase):
    @patch("backend.app.schemas.booking.rental_now", return_value=NOW)
    def test_role_specific_relationship_fields_keep_historical_snapshot(self, _now):
        row = SimpleNamespace(
            id=5, customer_id=2, vehicle_id=3, start_date=PAST, end_date=FUTURE,
            number_of_days=2, price_per_day=Decimal("234.56"), total_amount=Decimal("469.12"),
            status="pending", created_at=PAST,
            vehicle=SimpleNamespace(id=3, name="Archived Sedan", brand="Test", model="X",
                                    category="sedan", image=None, registration_number="TEST-3",
                                    status="inactive", price_per_day=Decimal("999.99")),
            customer=SimpleNamespace(id=2, full_name="Test Customer", email="test@example.test",
                                     phone="000001", hashed_password="not an API field"),
        )
        customer = CustomerBookingResponse.model_validate(row).model_dump(mode="json")
        staff = AdminBookingResponse.model_validate(row).model_dump(mode="json")
        self.assertEqual(customer["vehicle"]["name"], "Archived Sedan")
        self.assertNotIn("registration_number", customer["vehicle"])
        self.assertNotIn("customer", customer)
        self.assertEqual(customer["price_per_day"], "234.56")
        self.assertEqual(customer["total_amount"], "469.12")
        self.assertEqual(staff["vehicle"]["registration_number"], "TEST-3")
        self.assertEqual(set(staff["customer"]), {"id", "full_name", "email", "phone"})
        self.assertTrue(staff["confirmation_expired"])
        row.start_date = FUTURE
        self.assertFalse(AdminBookingResponse.model_validate(row).confirmation_expired)

    @patch.object(Query, "first", autospec=True, return_value=None)
    def test_customer_detail_eager_load_retains_ownership_constraint(self, first):
        with Session() as db, self.assertRaises(HTTPException) as failure:
            booking.get_my_booking(5, SimpleNamespace(id=2), db)
        self.assertEqual(failure.exception.status_code, 404)
        query = sql(first.call_args.args[0])
        self.assertIn("LEFT OUTER JOIN vehicles", query)
        self.assertIn("bookings.customer_id = 2", query)
        self.assertNotIn("vehicles_1.status =", query)

    @patch.object(booking, "rental_now", return_value=NOW)
    @patch.object(booking, "require_no_overlap")
    def test_expired_confirmation_rejected_future_confirmation_checked(self, overlap, _now):
        db = Mock()
        car = SimpleNamespace(id=3, is_available=True, status="available")
        row = SimpleNamespace(id=5, status="pending", start_date=PAST, end_date=FUTURE)
        with self.assertRaises(HTTPException) as failure:
            booking.transition_booking(db, row, car, "confirmed")
        self.assertEqual(failure.exception.status_code, 409)
        overlap.assert_not_called()
        db.commit.assert_not_called()
        self.assertEqual(booking.transition_booking(db, row, car, "cancelled").status, "cancelled")
        row.status = "pending"
        row.start_date = FUTURE
        row.end_date = datetime(2099, 1, 5)
        self.assertEqual(booking.transition_booking(db, row, car, "confirmed").status, "confirmed")
        overlap.assert_called_once_with(db, 3, FUTURE, row.end_date, 5)


class FleetAndAdminLists(unittest.TestCase):
    @patch.object(vehicle, "rental_now", return_value=NOW)
    @patch.object(Query, "first", autospec=True, return_value=(9,))
    def test_active_or_upcoming_confirmed_rental_blocks_deactivation(self, first, _now):
        with Session() as db, self.assertRaises(HTTPException) as failure:
            vehicle.require_no_protected_rentals(db, 7)
        self.assertEqual(failure.exception.status_code, 409)
        query = sql(first.call_args.args[0])
        self.assertIn("bookings.vehicle_id = 7", query)
        self.assertIn("bookings.status = 'active'", query)
        self.assertIn("bookings.status = 'confirmed' AND bookings.start_date >= '2099-01-02 12:00:00'", query)
        self.assertIn("FOR UPDATE", query)

    @patch.object(vehicle, "require_no_protected_rentals", side_effect=HTTPException(409, "Blocked"))
    @patch.object(vehicle, "lock_vehicle")
    def test_edit_and_deactivate_check_protected_rentals_before_write(self, lock, protected):
        db = Mock()
        car = SimpleNamespace(id=7, status="available", is_available=True)
        lock.return_value = car
        admin = SimpleNamespace(role="admin")
        for operation, args in (
            (vehicle.deactivate_vehicle, (7, admin, db)),
            (vehicle.update_vehicle, (7, vehicle.VehicleUpdate(status="inactive", is_available=False), admin, db)),
        ):
            with self.subTest(operation=operation.__name__), self.assertRaises(HTTPException):
                operation(*args)
        self.assertEqual(protected.call_count, 2)
        self.assertTrue(car.is_available)
        db.commit.assert_not_called()

    @patch.object(Query, "count", autospec=True, return_value=13)
    @patch.object(Query, "all", autospec=True, return_value=[])
    def test_paged_staff_queries_use_filters_and_stable_order(self, all_rows, count):
        admin = SimpleNamespace(role="admin")
        cases = (
            (booking.get_all_bookings, {"search": "sedan", "booking_status": "pending", "sort": "oldest"},
             ["LEFT OUTER JOIN users", "LEFT OUTER JOIN vehicles", "bookings.status = 'pending'",
              "ORDER BY bookings.created_at ASC, bookings.id ASC", "vehicles.name", "users.full_name"]),
            (vehicle.get_admin_vehicles, {"search": "sedan", "vehicle_status": "inactive", "sort": "price_desc"},
             ["vehicles.status = 'inactive'", "lower(vehicles.registration_number)", "ORDER BY vehicles.price_per_day DESC, vehicles.id ASC"]),
            (user.get_all_customers, {"search": "example", "active": False, "sort": "name_asc"},
             ["users.`role` = 'customer'", "users.is_active IS false", "lower(users.phone)",
              "ORDER BY users.full_name ASC, users.id ASC"]),
        )
        with Session() as db:
            for route, filters, expected in cases:
                with self.subTest(route=route.__name__):
                    result = route(admin=admin, db=db, page=2, page_size=12, **filters)
                    self.assertEqual((result["total"], result["total_pages"]), (13, 2))
                    query = sql(all_rows.call_args.args[0])
                    for fragment in expected:
                        self.assertIn(fragment, query)
                    self.assertIn("LIMIT 12, 12", query)
                    self.assertNotIn("ORDER BY", sql(count.call_args.args[0]))
                    self.assertEqual(route(admin=admin, db=db), [])

    def test_dashboard_sums_only_completed_value_as_decimal(self):
        db = Mock()
        source = db.query.return_value.filter.return_value
        source.scalar.return_value = Decimal("1000000000000.01")
        data = dashboard.get_dashboard_stats(SimpleNamespace(role="admin"), db)
        self.assertEqual(data["completed_rental_value"], "1000000000000.01")
        self.assertEqual(data["completed_rental_value"], data["total_revenue"])
        predicate = db.query.return_value.filter.call_args.args[0]
        self.assertEqual(predicate.right.value, "completed")
        source.scalar.return_value = None
        self.assertEqual(dashboard.get_dashboard_stats(None, db)["completed_rental_value"], "0.00")
