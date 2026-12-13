"""Konfigurasi aplikasi dari environment variable (prefix SOFEL_).

Kode yang sama dipakai untuk dev (SQLite), demo (Render + Neon/Supabase),
dan produksi; yang berbeda hanya isi env var.
"""

import hashlib
from functools import lru_cache

from pydantic import AliasChoices, Field, field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

DEFAULT_SECRET = "ganti-dengan-string-acak-panjang"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_prefix="SOFEL_", extra="ignore")

    env: str = "dev"
    database_url: str = Field(
        default="sqlite:///./sofel.db",
        validation_alias=AliasChoices("SOFEL_DATABASE_URL", "DATABASE_URL"),
    )
    jwt_secret: str = DEFAULT_SECRET
    jwt_algorithm: str = "HS256"
    jwt_expire_minutes: int = 720
    timezone: str = "Asia/Jakarta"
    cors_origins: str = "http://localhost:5173,http://localhost:3000"
    admin_username: str = "admin"
    admin_password: str | None = None
    enforce_access_hours: bool = True
    # true = jalankan migrasi + seed saat server start (untuk hosting tanpa start command, mis. Vercel)
    auto_migrate: bool = False

    # Bot Telegram & Gemini (opsional; kosong = fitur nonaktif)
    telegram_bot_token: str | None = None
    telegram_webhook_secret: str | None = None
    gemini_api_key: str | None = None
    gemini_model: str = "gemini-flash-lite-latest"
    gemini_fallback_model: str | None = "gemini-3.1-flash-lite"

    @field_validator("database_url")
    @classmethod
    def normalize_db_url(cls, v: str) -> str:
        # Render/Heroku/Neon memberi "postgres://"; SQLAlchemy + psycopg3 butuh "postgresql+psycopg://"
        if v.startswith("postgres://"):
            v = "postgresql+psycopg://" + v[len("postgres://"):]
        elif v.startswith("postgresql://"):
            v = "postgresql+psycopg://" + v[len("postgresql://"):]
        return v

    @model_validator(mode="after")
    def check_secret(self):
        if self.env != "dev" and self.jwt_secret == DEFAULT_SECRET:
            raise ValueError("SOFEL_JWT_SECRET wajib diganti di luar mode dev")
        return self

    public_url: str | None = Field(
        default=None,
        validation_alias=AliasChoices("SOFEL_PUBLIC_URL", "RENDER_EXTERNAL_URL",
                                      "VERCEL_PROJECT_PRODUCTION_URL"),
        description="URL publik server; bila ada, webhook Telegram didaftarkan otomatis saat start")

    @field_validator("public_url")
    @classmethod
    def add_scheme(cls, v: str | None) -> str | None:
        # Vercel memberi domain tanpa skema, mis. "sofel.vercel.app"
        if v and "://" not in v:
            v = "https://" + v
        return v

    @property
    def telegram_secret_token(self) -> str:
        """Secret untuk header webhook Telegram (hanya boleh A-Z a-z 0-9 _ -), diturunkan
        dari SOFEL_TELEGRAM_WEBHOOK_SECRET atau, bila kosong, dari SOFEL_JWT_SECRET."""
        raw = self.telegram_webhook_secret or self.jwt_secret
        return hashlib.sha256(f"telegram:{raw}".encode()).hexdigest()

    @property
    def is_sqlite(self) -> bool:
        return self.database_url.startswith("sqlite")

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
