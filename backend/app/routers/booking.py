from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import or_
from sqlalchemy.orm import Session, joinedload

from backend.app.auth.security import get_current_user, require_admin
from backend.app.database import get_db
from backend.app.models.booking import Booking
from backend.app.models.user import User
from backend.app.models.vehicle import Vehicle
from backend.app.pagination import Page, PageNumber, PageSize, list_or_page
from backend.app.rental import (
    BLOCKING_STATUSES, TRANSITIONS, commit_rental_change, lock_vehicle,
    overlapping_reservations, rental_now, rental_terms, require_bookable,
)
from backend.app.schemas.booking import (
    AdminBookingResponse, BookingCreate, BookingResponse, CustomerBookingResponse,
)

router = APIRouter(
    prefix="/bookings",
    tags=["Bookings"]
)


def require_no_overlap(db, vehicle_id, start, end, booking_id=None):
    query = db.query(Booking.id).filter(*overlapping_reservations(vehicle_id, start, end))
    if booking_id is not None:
        query = query.filter(Booking.id != booking_id)
    if query.with_for_update().first() is not None:
        raise HTTPException(409, "Vehicle is already booked for these dates")


def lock_booking(db, booking_id, customer_id=None):
    query = db.query(Booking).filter(Booking.id == booking_id)
    if customer_id is not None:
        query = query.filter(Booking.customer_id == customer_id)
    reference = query.with_entities(Booking.vehicle_id).first()
    if reference is None:
        raise HTTPException(404, "Booking not found")
    vehicle = lock_vehicle(db, reference.vehicle_id)
    booking = query.populate_existing().with_for_update().first()
    if booking is None:
        raise HTTPException(404, "Booking not found")
    return booking, vehicle


def transition_booking(db, booking, vehicle, next_status):
    if booking.status == next_status and next_status in TRANSITIONS:
        return booking
    if next_status not in TRANSITIONS.get(booking.status, set()):
        raise HTTPException(409, "Invalid booking status transition")
    if next_status == "confirmed" and booking.start_date < rental_now():
        raise HTTPException(409, "Pickup has already passed. Cancel this expired request.")
    if next_status in BLOCKING_STATUSES:
        require_bookable(vehicle)
        require_no_overlap(db, vehicle.id, booking.start_date, booking.end_date, booking.id)
    booking.status = next_status
    commit_rental_change(db)
    db.refresh(booking)
    return booking


# =========================
# CUSTOMER - CREATE BOOKING
# =========================
@router.post(
    "",
    response_model=BookingResponse,
    status_code=status.HTTP_201_CREATED
)
def create_booking(
    booking_data: BookingCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    # Only customers can create bookings
    if current_user.role != "customer":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only customers can create bookings"
        )

    vehicle = lock_vehicle(db, booking_data.vehicle_id)
    require_bookable(vehicle)
    start, end, number_of_days, price_per_day, total_amount = rental_terms(
        booking_data.start_date, booking_data.end_date, vehicle.price_per_day
    )
    require_no_overlap(db, vehicle.id, start, end)

    if (booking_data.quoted_price_per_day is not None
            and booking_data.quoted_price_per_day != price_per_day):
        raise HTTPException(409, "The daily price has changed. Review the updated quote.")

    new_booking = Booking(
        customer_id=current_user.id,
        vehicle_id=vehicle.id,
        start_date=start,
        end_date=end,
        number_of_days=number_of_days,
        price_per_day=price_per_day,
        total_amount=total_amount,
        status="pending"
    )

    db.add(new_booking)
    commit_rental_change(db)
    db.refresh(new_booking)

    return new_booking


# =========================
# CUSTOMER - MY BOOKINGS
# =========================
@router.get(
    "/my",
    response_model=list[CustomerBookingResponse]
)
def get_my_bookings(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    bookings = db.query(Booking).options(joinedload(Booking.vehicle)).filter(
        Booking.customer_id == current_user.id
    ).order_by(Booking.created_at.desc(), Booking.id.desc()).all()

    return bookings


# =========================
# CUSTOMER - MY BOOKING DETAIL
# =========================
@router.get(
    "/my/{booking_id}",
    response_model=CustomerBookingResponse
)
def get_my_booking(
    booking_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    booking = db.query(Booking).options(joinedload(Booking.vehicle)).filter(
        Booking.id == booking_id,
        Booking.customer_id == current_user.id
    ).first()

    if booking is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Booking not found"
        )

    return booking


# =========================
# CUSTOMER - CANCEL BOOKING
# =========================
@router.patch(
    "/my/{booking_id}/cancel",
    response_model=BookingResponse
)
def cancel_my_booking(
    booking_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    booking, vehicle = lock_booking(db, booking_id, current_user.id)
    return transition_booking(db, booking, vehicle, "cancelled")


# =========================
# ADMIN - GET ALL BOOKINGS
# =========================
@router.get("/admin/all", response_model=list[AdminBookingResponse] | Page[AdminBookingResponse])
def get_all_bookings(
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
    search: str | None = None,
    booking_status: Literal["pending", "confirmed", "active", "completed", "cancelled"] | None = None,
    sort: Literal["newest", "oldest"] = "newest",
    page: PageNumber = None,
    page_size: PageSize = None,
):
    query = db.query(Booking).options(joinedload(Booking.customer), joinedload(Booking.vehicle))
    if search and (term := search.strip()):
        pattern = f"%{term}%"
        matches = [
            Booking.customer.has(or_(User.full_name.ilike(pattern), User.email.ilike(pattern))),
            Booking.vehicle.has(or_(Vehicle.name.ilike(pattern), Vehicle.registration_number.ilike(pattern))),
        ]
        reference = term.removeprefix("#")
        if reference.isascii() and reference.isdecimal() and len(reference) <= 10:
            matches.append(Booking.id == int(reference))
        query = query.filter(or_(*matches))
    if booking_status:
        query = query.filter(Booking.status == booking_status)
    order = ((Booking.created_at.asc(), Booking.id.asc()) if sort == "oldest"
             else (Booking.created_at.desc(), Booking.id.desc()))
    return list_or_page(query, order, page, page_size)


# =========================
# ADMIN - GET BOOKING DETAIL
# =========================
@router.get(
    "/admin/{booking_id}",
    response_model=AdminBookingResponse
)
def get_booking_by_admin(
    booking_id: int,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db)
):
    booking = (db.query(Booking)
               .options(joinedload(Booking.customer), joinedload(Booking.vehicle))
               .filter(Booking.id == booking_id).first())

    if booking is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Booking not found"
        )

    return booking


# =========================
# ADMIN - UPDATE BOOKING STATUS
# =========================
@router.patch(
    "/admin/{booking_id}/status",
    response_model=BookingResponse
)
def update_booking_status(
    booking_id: int,
    booking_status: str,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db)
):
    booking_status = booking_status.lower()
    if booking_status not in TRANSITIONS:
        raise HTTPException(422, "Invalid booking status")
    booking, vehicle = lock_booking(db, booking_id)
    return transition_booking(db, booking, vehicle, booking_status)
