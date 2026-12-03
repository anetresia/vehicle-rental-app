from decimal import Decimal
from typing import Literal
from datetime import datetime

from pydantic import BaseModel, Field


VehicleStatus = Literal["available", "rented", "maintenance", "inactive"]


class VehicleCreate(BaseModel):
    name: str = Field(min_length=2, max_length=100)
    brand: str = Field(min_length=2, max_length=100)
    model: str = Field(min_length=1, max_length=100)

    manufacturing_year: int = Field(
        ge=1900,
        le=2100
    )

    registration_number: str = Field(
        min_length=2,
        max_length=50
    )

    category: str = Field(
        min_length=2,
        max_length=50
    )

    transmission: str = Field(
        min_length=2,
        max_length=20
    )

    fuel_type: str = Field(
        min_length=2,
        max_length=30
    )

    seats: int = Field(
        ge=1,
        le=100
    )

    price_per_day: Decimal = Field(
        gt=0, max_digits=14, decimal_places=2
    )

    image: str | None = Field(default=None, max_length=500)

    mileage: float | None = Field(
        default=None,
        ge=0
    )

    color: str = Field(
        min_length=2,
        max_length=50
    )

    is_available: bool = True
    status: VehicleStatus = "available"


class VehicleUpdate(BaseModel):
    name: str | None = Field(
        default=None,
        min_length=2,
        max_length=100
    )

    brand: str | None = Field(
        default=None,
        min_length=2,
        max_length=100
    )

    model: str | None = Field(
        default=None,
        min_length=1,
        max_length=100
    )

    manufacturing_year: int | None = Field(
        default=None,
        ge=1900,
        le=2100
    )

    registration_number: str | None = Field(
        default=None,
        min_length=2,
        max_length=50
    )

    category: str | None = Field(
        default=None,
        min_length=2,
        max_length=50
    )

    transmission: str | None = Field(
        default=None,
        min_length=2,
        max_length=20
    )

    fuel_type: str | None = Field(
        default=None,
        min_length=2,
        max_length=30
    )

    seats: int | None = Field(
        default=None,
        ge=1,
        le=100
    )

    price_per_day: Decimal | None = Field(
        default=None,
        gt=0, max_digits=14, decimal_places=2
    )

    image: str | None = Field(default=None, max_length=500)

    mileage: float | None = Field(
        default=None,
        ge=0
    )

    color: str | None = Field(
        default=None,
        min_length=2,
        max_length=50
    )

    is_available: bool | None = None
    status: VehicleStatus | None = None


class PublicVehicleResponse(BaseModel):
    id: int
    name: str
    brand: str
    model: str
    manufacturing_year: int
    category: str
    transmission: str
    fuel_type: str
    seats: int
    price_per_day: Decimal
    image: str | None
    mileage: float | None
    color: str
    is_available: bool
    status: str
    created_at: datetime

    model_config = {
        "from_attributes": True
    }

class VehicleResponse(PublicVehicleResponse):
    registration_number: str


class VehiclePage(BaseModel):
    items: list[PublicVehicleResponse]
    page: int
    page_size: int
    total: int
    total_pages: int


class RentalQuote(BaseModel):
    vehicle_id: int
    pickup_date: datetime
    return_date: datetime
    available: bool
    number_of_days: int
    price_per_day: Decimal
    currency: Literal["LKR"] = "LKR"
    total_amount: Decimal
