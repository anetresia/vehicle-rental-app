from datetime import datetime
from decimal import Decimal
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy import and_, exists, or_
from sqlalchemy.orm import Session

from backend.app.auth.security import require_admin
from backend.app.database import get_db
from backend.app.rental import (
    RENTAL_ZONE, commit_rental_change, lock_vehicle, overlapping_reservations,
    rental_now, rental_price, rental_window,
)
from backend.app.models.booking import Booking
from backend.app.models.user import User
from backend.app.models.vehicle import Vehicle
from backend.app.pagination import Page, PageNumber, PageSize, list_or_page
from backend.app.schemas.vehicle import (
    PublicVehicleResponse,
    RentalQuote,
    VehicleCreate,
    VehiclePage,
    VehicleResponse,
    VehicleUpdate,
)


router = APIRouter(
    prefix="/vehicles",
    tags=["Vehicles"]
)


# =========================
# GET ALL VEHICLES
# Search + Filter
# =========================
@router.get(
    "",
    response_model=list[PublicVehicleResponse] | VehiclePage
)
def get_vehicles(
    search: str | None = None,
    category: str | None = None,
    brand: str | None = None,
    transmission: str | None = None,
    fuel_type: str | None = None,
    max_price: Annotated[Decimal | None, Query(gt=0)] = None,
    available_only: bool = False,
    pickup_date: datetime | None = None,
    return_date: datetime | None = None,
    sort: Literal["price_asc", "price_desc", "newest"] | None = None,
    page: Annotated[int | None, Query(ge=1, le=1_000_000)] = None,
    page_size: Annotated[int | None, Query(ge=1, le=100)] = None,
    db: Session = Depends(get_db)
):
    if (pickup_date is None) != (return_date is None):
        raise HTTPException(422, "Supply both pickup and return dates")

    query = db.query(Vehicle)

    if search:
        query = query.filter(
            Vehicle.name.ilike(f"%{search}%")
            | Vehicle.brand.ilike(f"%{search}%")
            | Vehicle.model.ilike(f"%{search}%")
        )

    if category:
        query = query.filter(
            Vehicle.category == category
        )

    if brand:
        query = query.filter(
            Vehicle.brand == brand
        )

    if transmission:
        query = query.filter(
            Vehicle.transmission == transmission
        )

    if fuel_type:
        query = query.filter(
            Vehicle.fuel_type == fuel_type
        )

    if max_price is not None:
        query = query.filter(
            Vehicle.price_per_day <= max_price
        )

    if available_only or pickup_date is not None:
        query = query.filter(
            Vehicle.is_available.is_(True),
            Vehicle.status == "available"
        )

    if pickup_date is not None:
        start, end, _ = rental_window(pickup_date, return_date)
        query = query.filter(~exists().where(*overlapping_reservations(Vehicle.id, start, end)))

    orders = {
        "price_asc": (Vehicle.price_per_day.asc(), Vehicle.id.asc()),
        "price_desc": (Vehicle.price_per_day.desc(), Vehicle.id.asc()),
        "newest": (Vehicle.created_at.desc(), Vehicle.id.desc()),
    }
    if page is None and page_size is None:
        return query.order_by(*orders[sort]).all() if sort else query.all()

    page = page or 1
    page_size = page_size or 12
    total = query.count()
    items = (query.order_by(*orders[sort or "newest"])
             .offset((page - 1) * page_size).limit(page_size).all())
    return {
        "items": items,
        "page": page,
        "page_size": page_size,
        "total": total,
        "total_pages": (total + page_size - 1) // page_size,
    }


@router.get("/admin", response_model=list[VehicleResponse] | Page[VehicleResponse])
def get_admin_vehicles(
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
    search: str | None = None,
    vehicle_status: Literal["available", "rented", "maintenance", "inactive"] | None = None,
    sort: Literal["newest", "price_asc", "price_desc"] = "newest",
    page: PageNumber = None,
    page_size: PageSize = None,
):
    query = db.query(Vehicle)
    if search and (term := search.strip()):
        pattern = f"%{term}%"
        query = query.filter(or_(Vehicle.name.ilike(pattern), Vehicle.brand.ilike(pattern),
                                 Vehicle.model.ilike(pattern), Vehicle.registration_number.ilike(pattern)))
    if vehicle_status:
        query = query.filter(Vehicle.status == vehicle_status)
    order = {
        "newest": (Vehicle.created_at.desc(), Vehicle.id.desc()),
        "price_asc": (Vehicle.price_per_day.asc(), Vehicle.id.asc()),
        "price_desc": (Vehicle.price_per_day.desc(), Vehicle.id.asc()),
    }
    return list_or_page(query, order[sort], page, page_size)


def require_no_protected_rentals(db, vehicle_id):
    # Caller holds the vehicle lock. The locking read sees the latest booking
    # status even if the request already opened a repeatable-read snapshot.
    protected = db.query(Booking.id).filter(
        Booking.vehicle_id == vehicle_id,
        or_(Booking.status == "active",
            and_(Booking.status == "confirmed", Booking.start_date >= rental_now())),
    ).with_for_update().first()
    if protected is not None:
        raise HTTPException(409, "This vehicle has an upcoming confirmed reservation or an active rental.")


def validate_availability(status_value, is_available):
    if is_available and status_value != "available":
        raise HTTPException(422, "Only vehicles with available status can be bookable")


# =========================
# GET ONE VEHICLE
# =========================
@router.get(
    "/{vehicle_id}",
    response_model=PublicVehicleResponse
)
def get_vehicle(
    vehicle_id: int,
    db: Session = Depends(get_db)
):
    vehicle = db.query(Vehicle).filter(
        Vehicle.id == vehicle_id
    ).first()

    if vehicle is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Vehicle not found"
        )

    return vehicle


@router.get("/{vehicle_id}/quote", response_model=RentalQuote)
def get_rental_quote(
    vehicle_id: int,
    response: Response,
    pickup_date: datetime,
    return_date: datetime,
    db: Session = Depends(get_db),
):
    start, end, days = rental_window(pickup_date, return_date)
    overlap = exists().where(*overlapping_reservations(Vehicle.id, start, end))
    result = db.query(Vehicle, overlap).filter(Vehicle.id == vehicle_id).first()
    if result is None:
        raise HTTPException(404, "Vehicle not found")
    vehicle, blocked = result
    rate, total = rental_price(vehicle.price_per_day, days)
    response.headers["Cache-Control"] = "no-store"
    return RentalQuote(
        vehicle_id=vehicle.id,
        pickup_date=start.replace(tzinfo=RENTAL_ZONE),
        return_date=end.replace(tzinfo=RENTAL_ZONE),
        available=vehicle.is_available and vehicle.status == "available" and not blocked,
        number_of_days=days,
        price_per_day=rate,
        total_amount=total,
    )


# =========================
# ADMIN - CREATE VEHICLE
# =========================
@router.post(
    "",
    response_model=VehicleResponse,
    status_code=status.HTTP_201_CREATED
)
def create_vehicle(
    vehicle_data: VehicleCreate,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db)
):
    existing_vehicle = db.query(Vehicle).filter(
        Vehicle.registration_number
        == vehicle_data.registration_number
    ).first()

    if existing_vehicle:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Registration number already exists"
        )

    validate_availability(vehicle_data.status, vehicle_data.is_available)
    new_vehicle = Vehicle(
        **vehicle_data.model_dump()
    )

    db.add(new_vehicle)
    commit_rental_change(db)
    db.refresh(new_vehicle)

    return new_vehicle


# =========================
# ADMIN - UPDATE VEHICLE
# =========================
@router.patch(
    "/{vehicle_id}",
    response_model=VehicleResponse
)
def update_vehicle(
    vehicle_id: int,
    vehicle_data: VehicleUpdate,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db)
):
    vehicle = lock_vehicle(db, vehicle_id)

    update_data = vehicle_data.model_dump(
        exclude_unset=True
    )

    if any(value is None for field, value in update_data.items() if field not in {"image", "mileage"}):
        raise HTTPException(422, "Required vehicle fields cannot be null")
    if {"status", "is_available"} & update_data.keys():
        next_status = update_data.get("status", vehicle.status)
        next_available = update_data.get("is_available", vehicle.is_available)
        validate_availability(next_status, next_available)
        was_bookable = vehicle.is_available and vehicle.status == "available"
        if (next_status == "inactive" and vehicle.status != "inactive"
                or was_bookable and not next_available):
            require_no_protected_rentals(db, vehicle.id)

    if "registration_number" in update_data:
        existing_vehicle = db.query(Vehicle).filter(
            Vehicle.registration_number
            == update_data["registration_number"],
            Vehicle.id != vehicle_id
        ).first()

        if existing_vehicle:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Registration number already exists"
            )

    for field, value in update_data.items():
        setattr(vehicle, field, value)

    commit_rental_change(db)
    db.refresh(vehicle)

    return vehicle


# =========================
# ADMIN - DEACTIVATE VEHICLE
# =========================
@router.patch(
    "/{vehicle_id}/deactivate",
    response_model=VehicleResponse
)
def deactivate_vehicle(
    vehicle_id: int,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db)
):
    vehicle = lock_vehicle(db, vehicle_id)

    require_no_protected_rentals(db, vehicle.id)
    vehicle.is_available = False
    vehicle.status = "inactive"

    commit_rental_change(db)
    db.refresh(vehicle)

    return vehicle


# =========================
# ADMIN - DELETE VEHICLE
# =========================
@router.delete(
    "/{vehicle_id}",
    status_code=status.HTTP_204_NO_CONTENT
)
def delete_vehicle(
    vehicle_id: int,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db)
):
    vehicle = lock_vehicle(db, vehicle_id)

    history = db.query(Booking.id).filter(
        Booking.vehicle_id == vehicle.id
    ).with_for_update().first()
    if history is not None:
        raise HTTPException(409, "Vehicle has booking history. Deactivate it instead.")
    db.delete(vehicle)
    commit_rental_change(db)

    return None