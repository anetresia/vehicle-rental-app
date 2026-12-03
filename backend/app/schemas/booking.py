from decimal import Decimal
from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field, computed_field

from backend.app.rental import rental_now


class BookingCreate(BaseModel):
    vehicle_id: int
    start_date: datetime
    end_date: datetime
    quoted_price_per_day: Decimal | None = Field(default=None, gt=0, max_digits=14, decimal_places=2)


class BookingUpdate(BaseModel):
    status: str | None = None


class BookingResponse(BaseModel):
    id: int
    customer_id: int
    vehicle_id: int
    start_date: datetime
    end_date: datetime
    number_of_days: int
    price_per_day: Decimal
    total_amount: Decimal
    status: str
    created_at: datetime

    model_config = {
        "from_attributes": True
    }

class BookingVehicle(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    brand: str
    model: str
    category: str
    transmission: str | None = None
    fuel_type: str | None = None
    seats: int | None = None
    image: str | None = None


class CustomerBookingResponse(BookingResponse):
    vehicle: BookingVehicle | None = None


class AdminBookingCustomer(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    full_name: str
    email: str
    phone: str


class AdminBookingVehicle(BookingVehicle):
    registration_number: str


class AdminBookingResponse(BookingResponse):
    vehicle: AdminBookingVehicle | None = None
    customer: AdminBookingCustomer | None = None

    @computed_field
    @property
    def confirmation_expired(self) -> bool:
        return self.status == "pending" and self.start_date < rental_now()
