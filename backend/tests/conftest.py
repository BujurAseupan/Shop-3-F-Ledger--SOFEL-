import os

os.environ["SOFEL_ENV"] = "dev"
os.environ["SOFEL_DATABASE_URL"] = "sqlite://"
os.environ["SOFEL_ENFORCE_ACCESS_HOURS"] = "true"

from datetime import datetime  # noqa: E402
from zoneinfo import ZoneInfo  # noqa: E402

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy import create_engine, event, select  # noqa: E402
from sqlalchemy.orm import sessionmaker  # noqa: E402
from sqlalchemy.pool import StaticPool  # noqa: E402

from app import timeutil  # noqa: E402
from app.database import Base, get_db  # noqa: E402
from app.enums import Role  # noqa: E402
from app.main import app  # noqa: E402
from app.models import MenuItem, User  # noqa: E402
from app.security import hash_password  # noqa: E402
from app.seed import seed  # noqa: E402

ADMIN = ("admin", "admin12345")
KARYAWAN = ("budi", "budi12345")
KARYAWAN2 = ("sari", "sari12345")
JKT = ZoneInfo("Asia/Jakarta")


def _postgres_test_url() -> str | None:
    """Jalankan suite yang sama di PostgreSQL dengan: $env:SOFEL_TEST_ON_POSTGRES="1"; pytest
    URL diambil dari SOFEL_TEST_DATABASE_URL (env atau backend/.env). Pakai database KHUSUS uji:
    semua tabel dibuat ulang dan dihapus."""
    if os.environ.get("SOFEL_TEST_ON_POSTGRES") != "1":
        return None
    from dotenv import dotenv_values

    from app.config import Settings
    url = os.environ.get("SOFEL_TEST_DATABASE_URL") or dotenv_values(".env").get("SOFEL_TEST_DATABASE_URL")
    if not url:
        raise RuntimeError("SOFEL_TEST_DATABASE_URL belum diisi")
    return Settings.normalize_db_url(url)


PG_URL = _postgres_test_url()


@pytest.fixture
def engine():
    if PG_URL:
        eng = create_engine(PG_URL)
        Base.metadata.drop_all(eng)
    else:
        eng = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)

        @event.listens_for(eng, "connect")
        def _fk(conn, _):
            conn.execute("PRAGMA foreign_keys=ON")

    Base.metadata.create_all(eng)
    yield eng
    if PG_URL:
        Base.metadata.drop_all(eng)
    eng.dispose()


@pytest.fixture
def db(engine):
    Session = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)
    with Session() as s:
        seed(s, *ADMIN)
        for username, pw in (KARYAWAN, KARYAWAN2):
            s.add(User(nama=username.title(), username=username, password_hash=hash_password(pw),
                       role=Role.karyawan))
        s.commit()
        yield s


@pytest.fixture
def jam(monkeypatch):
    """Atur jam 'sekarang' untuk cek jam akses. Default 10:00 WIB."""
    state = {"now": datetime(2026, 12, 13, 10, 0, tzinfo=JKT)}
    monkeypatch.setattr(timeutil, "now_local", lambda: state["now"])

    def set_time(h: int, m: int = 0):
        state["now"] = state["now"].replace(hour=h, minute=m)

    return set_time


@pytest.fixture
def client(engine, db, jam):
    Session = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)

    def _get_db():
        with Session() as s:
            yield s

    app.dependency_overrides[get_db] = _get_db
    from app.routers.auth import reset_login_throttle
    reset_login_throttle()
    with TestClient(app) as c:
        yield c
    app.dependency_overrides.clear()


def login(client, creds) -> dict:
    r = client.post("/api/v1/auth/login", data={"username": creds[0], "password": creds[1]})
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


@pytest.fixture
def admin_h(client):
    return login(client, ADMIN)


@pytest.fixture
def kary_h(client):
    return login(client, KARYAWAN)


@pytest.fixture
def menu(db):
    """nama menu -> id"""
    return {m.nama: m.id for m in db.scalars(select(MenuItem))}
