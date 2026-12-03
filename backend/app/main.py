from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from sqlalchemy.exc import OperationalError
from fastapi.middleware.cors import CORSMiddleware

from backend.app.config import settings
from backend.app.routers import auth, user, vehicle, booking, dashboard


app = FastAPI(
    title="Vehicle Rental Management API",
    version="1.0.0"
)


@app.exception_handler(RequestValidationError)
async def handle_validation_error(request: Request, error: RequestValidationError):
    details = [
        {"loc": item["loc"], "msg": item["msg"], "type": item["type"]}
        for item in error.errors()
    ]
    return JSONResponse({"detail": details}, status_code=422)


@app.exception_handler(OperationalError)
async def handle_database_error(request: Request, error: OperationalError):
    code = next(iter(getattr(error.orig, "args", ())), None)
    if code in (1205, 1213):
        return JSONResponse({"detail": "The record is busy. Please retry."},
                            status_code=503, headers={"Retry-After": "1"})
    return JSONResponse({"detail": "Database temporarily unavailable"}, status_code=503)


# CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# Routers
app.include_router(
    auth.router,
    prefix="/api"
)

app.include_router(
    user.router,
    prefix="/api"
)

app.include_router(
    vehicle.router,
    prefix="/api"
)

app.include_router(
    booking.router,
    prefix="/api"
)

app.include_router(
    dashboard.router,
    prefix="/api"
)

@app.get("/")
def root():
    return {
        "message": "Vehicle Rental Management API is running"
    }