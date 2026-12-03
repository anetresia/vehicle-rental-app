
from fastapi import APIRouter, Depends, HTTPException, Request, status
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy.orm import Session

from backend.app.auth.security import (
    create_access_token,
    hash_password,
    verify_password,
    password_hash,
)
from backend.app.auth.throttle import login_throttle
from backend.app.rental import commit_rental_change
from backend.app.database import get_db
from backend.app.models.user import User
from backend.app.schemas.auth import TokenResponse
from backend.app.schemas.user import UserCreate, UserResponse


DUMMY_PASSWORD_HASH = hash_password("login timing placeholder")


router = APIRouter(
    prefix="/auth",
    tags=["Authentication"]
)


# =========================
# REGISTER CUSTOMER
# =========================
@router.post(
    "/register",
    response_model=UserResponse,
    status_code=status.HTTP_201_CREATED
)
def register(
    user_data: UserCreate,
    db: Session = Depends(get_db)
):
    # Email already registered-aa check pannrom
    existing_user = db.query(User).filter(
        User.email == user_data.email
    ).first()

    if existing_user:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Email already registered"
        )

    # New customer create pannrom
    new_user = User(
        full_name=user_data.full_name,
        email=user_data.email,
        phone=user_data.phone,
        hashed_password=hash_password(user_data.password),
        role="customer",
        is_active=True,
    )

    db.add(new_user)
    commit_rental_change(db, "Email already registered")
    db.refresh(new_user)

    return new_user


# =========================
# LOGIN
# =========================
@router.post(
    "/login",
    response_model=TokenResponse
)
def login(
    request: Request,
    form_data: OAuth2PasswordRequestForm = Depends(),
    db: Session = Depends(get_db)
):
    username = form_data.username.strip()
    source = request.client.host if request.client else "unknown"
    login_throttle.check(source, username.casefold()[:150])
    if len(username) > 150 or len(form_data.password) > 128:
        raise HTTPException(401, "Invalid email or password")
    user = db.query(User).filter(User.email == username).first()
    if user is None:
        password_hash.verify(form_data.password, DUMMY_PASSWORD_HASH)
    elif verify_password(form_data.password, user.hashed_password):
        if not user.is_active:
            raise HTTPException(403, "Account is inactive")
        return {"access_token": create_access_token(user.id, user.role), "token_type": "bearer"}
    raise HTTPException(401, "Invalid email or password")
