from typing import Literal
from urllib.parse import urlsplit

from pydantic import PositiveInt, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    DB_USER: str
    DB_PASSWORD: str
    DB_HOST: str
    DB_PORT: int
    DB_NAME: str

    JWT_SECRET_KEY: str
    JWT_ALGORITHM: Literal["HS256", "HS384", "HS512"]
    ACCESS_TOKEN_EXPIRE_MINUTES: PositiveInt

    CORS_ALLOWED_ORIGINS: str = ""

    @field_validator("CORS_ALLOWED_ORIGINS")
    @classmethod
    def validate_cors_origins(cls, value: str) -> str:
        origins = []
        for entry in value.split(","):
            origin = entry.strip().rstrip("/")
            if not origin:
                continue
            parsed = urlsplit(origin)
            if (
                parsed.scheme != "https"
                or not parsed.hostname
                or "*" in parsed.netloc
                or parsed.username is not None
                or parsed.password is not None
                or any(character.isspace() for character in origin)
                or origin != f"https://{parsed.netloc}"
            ):
                raise ValueError("Enter exact HTTPS frontend origins separated by commas")
            origins.append(origin)
        return ",".join(dict.fromkeys(origins))

    @property
    def cors_origins(self) -> list[str]:
        if self.CORS_ALLOWED_ORIGINS:
            return self.CORS_ALLOWED_ORIGINS.split(",")
        return ["http://localhost:5173", "http://127.0.0.1:5173"]

    model_config = SettingsConfigDict(
    env_file="backend/.env",
    env_file_encoding="utf-8"
)


settings = Settings()