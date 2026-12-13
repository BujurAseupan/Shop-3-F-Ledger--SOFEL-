from datetime import date, datetime, timezone
from zoneinfo import ZoneInfo

from app.config import get_settings


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def now_local() -> datetime:
    """Waktu sekarang di zona toko (default Asia/Jakarta). Di-monkeypatch di test."""
    return datetime.now(ZoneInfo(get_settings().timezone))


def today_local() -> date:
    return now_local().date()
