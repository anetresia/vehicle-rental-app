from datetime import datetime, timedelta, timezone
from decimal import Decimal, ROUND_HALF_UP
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from fastapi import HTTPException
from sqlalchemy.exc import IntegrityError

from backend.app.models.booking import Booking
from backend.app.models.vehicle import Vehicle

try:
    RENTAL_ZONE = ZoneInfo("Asia/Colombo")
except ZoneInfoNotFoundError:
    # Windows installations may lack IANA data. Colombo has used this
    # offset since 2006, and new reservations are always future-dated.
    RENTAL_ZONE = timezone(timedelta(hours=5, minutes=30))

CENT = Decimal("0.01")
MAX_MONEY = Decimal("999999999999.99")
BLOCKING_STATUSES = ("confirmed", "active")
TRANSITIONS = {
    "pending": {"confirmed", "cancelled"},
    "confirmed": {"active", "cancelled"},
    "active": {"completed"},
    "completed": set(),
    "cancelled": set(),
}


def rental_now():
    return datetime.now(RENTAL_ZONE).replace(tzinfo=None)


def rental_window(start, end, *, now=None):
    if start.microsecond or end.microsecond:
        raise HTTPException(422, "Rental dates must use whole seconds")
    start = rental_instant(start)
    end = rental_instant(end)
    now = now or datetime.now(timezone.utc)
    if start < now or end <= start:
        raise HTTPException(422, "Rental dates must be future-dated with end after start")

    duration = end - start
    days = duration.days + bool(duration.seconds or duration.microseconds)
    # Persist Colombo wall time to preserve the existing DATETIME contract.
    # Existing rows are neither rewritten nor assigned a new UTC offset.
    try:
        local_start = start.astimezone(RENTAL_ZONE).replace(tzinfo=None)
        local_end = end.astimezone(RENTAL_ZONE).replace(tzinfo=None)
    except (OverflowError, ValueError):
        raise HTTPException(422, "Rental date is outside the supported range") from None
    return local_start, local_end, days


def rental_price(rate, days):
    daily_rate = Decimal(str(rate)).quantize(CENT, rounding=ROUND_HALF_UP)
    total = daily_rate * days
    if daily_rate <= 0 or total > MAX_MONEY:
        raise HTTPException(422, "Rental amount is outside the supported range")
    return daily_rate, total


def rental_terms(start, end, rate, *, now=None):
    start, end, days = rental_window(start, end, now=now)
    daily_rate, total = rental_price(rate, days)
    return start, end, days, daily_rate, total


def overlapping_reservations(vehicle_id, start, end):
    return (
        Booking.vehicle_id == vehicle_id,
        Booking.status.in_(BLOCKING_STATUSES),
        Booking.start_date < end,
        Booking.end_date > start,
    )


def rental_instant(value):
    if value.tzinfo is None:
        value = value.replace(tzinfo=RENTAL_ZONE)
    try:
        return value.astimezone(timezone.utc)
    except (OverflowError, ValueError):
        raise HTTPException(422, "Rental date is outside the supported range") from None


def lock_vehicle(db, vehicle_id):
    vehicle = (db.query(Vehicle).filter(Vehicle.id == vehicle_id)
               .populate_existing().with_for_update().first())
    if vehicle is None:
        raise HTTPException(404, "Vehicle not found")
    return vehicle


def require_bookable(vehicle):
    if not vehicle.is_available or vehicle.status != "available":
        raise HTTPException(409, "Vehicle is not available")


def commit_rental_change(db, conflict="The change conflicts with existing records"):
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, conflict) from None
