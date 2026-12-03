import os

from pydantic import ValidationError
from sqlalchemy.exc import SQLAlchemyError

from backend.app.auth.security import hash_password
from backend.app.database import SessionLocal
from backend.app.models import booking, vehicle  # Register SQLAlchemy relationships.
from backend.app.models.user import User
from backend.app.schemas.user import UserCreate


def create_admin():
    try:
        admin = UserCreate(
            email=os.getenv("RENTAL_ADMIN_EMAIL", ""),
            password=os.getenv("RENTAL_ADMIN_PASSWORD", ""),
            full_name=os.getenv("RENTAL_ADMIN_NAME", ""),
            phone=os.getenv("RENTAL_ADMIN_PHONE", ""),
        )
    except ValidationError:
        raise SystemExit("Set valid RENTAL_ADMIN_EMAIL, RENTAL_ADMIN_PASSWORD, "
                         "RENTAL_ADMIN_NAME and RENTAL_ADMIN_PHONE values.") from None
    if len(admin.password) < 8:
        raise SystemExit("The provisioning password must contain at least 8 characters.")

    try:
        with SessionLocal.begin() as db:
            if db.query(User.id).filter(User.email == admin.email).first() is not None:
                raise SystemExit("An account already exists for the requested email.")
            db.add(User(email=admin.email, full_name=admin.full_name, phone=admin.phone,
                        hashed_password=hash_password(admin.password), role="admin", is_active=True))
    except SQLAlchemyError:
        raise SystemExit("Admin provisioning failed. No account was overwritten.") from None
    print("Administrator created.")


if __name__ == "__main__":
    create_admin()
