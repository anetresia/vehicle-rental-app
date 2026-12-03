import os
import unittest
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
from decimal import Decimal
from threading import Barrier
from types import SimpleNamespace

from fastapi import HTTPException
from sqlalchemy import create_engine, inspect, text
from sqlalchemy.engine import make_url
from sqlalchemy.orm import Session

from backend.app.config import settings
from backend.app.database import Base
from backend.app.models.booking import Booking
from backend.app.models.user import User
from backend.app.models.vehicle import Vehicle
from backend.app.routers.booking import cancel_my_booking, update_booking_status
from backend.app.routers.vehicle import deactivate_vehicle, delete_vehicle


@unittest.skipUnless(os.getenv("RENTAL_APPROVE_DISPOSABLE_MYSQL") == "yes",
                     "Requires approval and a dedicated empty MySQL database")
class MySQLConcurrencyTests(unittest.TestCase):
    def test_overlapping_confirmation_and_fleet_history(self):
        url = make_url(os.environ["RENTAL_TEST_MYSQL_URL"])
        database = (url.database or "").casefold()
        if (url.drivername != "mysql+pymysql" or not database.startswith("rental_test_")
                or database == settings.DB_NAME.casefold()):
            self.fail("Expected a dedicated, explicitly approved rental_test_ MySQL database")
        engine = create_engine(url, hide_parameters=True)
        self.addCleanup(engine.dispose)
        if inspect(engine).get_table_names():
            self.fail("The disposable database must be empty")
        with engine.connect() as connection:
            if connection.execute(text("SELECT @@default_storage_engine")).scalar().lower() != "innodb":
                self.fail("The disposable database must default to InnoDB")
        Base.metadata.create_all(engine)
        with Session(engine, expire_on_commit=False) as db, db.begin():
            user = User(full_name="Test Customer", email="fixture@example.test", phone="0000000",
                        hashed_password="unused", role="customer")
            vehicle = Vehicle(name="Test Vehicle", brand="Test", model="1",
                              manufacturing_year=2020, registration_number="TEST-1",
                              category="car", transmission="manual", fuel_type="petrol",
                              seats=4, price_per_day=Decimal("100.00"), color="white")
            db.add_all([user, vehicle])
            db.flush()
            user_id, vehicle_id = user.id, vehicle.id
            bookings = [
                Booking(customer_id=user_id, vehicle_id=vehicle_id,
                        start_date=datetime(2099, 1, 1), end_date=datetime(2099, 1, 2),
                        number_of_days=1, price_per_day=Decimal("100.00"),
                        total_amount=Decimal("100.00"))
                for _ in range(2)
            ]
            db.add_all(bookings)
            db.flush()
            ids = [booking.id for booking in bookings]

        barrier = Barrier(2)

        def confirm(booking_id):
            with Session(engine) as db:
                # Establish each transaction before either writer proceeds.
                db.get(Booking, booking_id)
                barrier.wait(timeout=10)
                try:
                    update_booking_status(booking_id, "confirmed", SimpleNamespace(role="admin"), db)
                    return 200
                except HTTPException as error:
                    return error.status_code

        with ThreadPoolExecutor(max_workers=2) as pool:
            self.assertCountEqual(list(pool.map(confirm, ids)), [200, 409])

        with Session(engine) as db:
            confirmed = db.query(Booking).filter_by(status="confirmed").one()
            with self.assertRaises(HTTPException) as failure:
                cancel_my_booking(confirmed.id, SimpleNamespace(id=user_id + 1), db)
            self.assertEqual(failure.exception.status_code, 404)
            self.assertEqual(cancel_my_booking(confirmed.id, SimpleNamespace(id=user_id), db).status,
                             "cancelled")

        with Session(engine) as db:
            admin = SimpleNamespace(role="admin")
            self.assertEqual(deactivate_vehicle(vehicle_id, admin, db).status, "inactive")
            with self.assertRaises(HTTPException) as failure:
                delete_vehicle(vehicle_id, admin, db)
            self.assertEqual(failure.exception.status_code, 409)
