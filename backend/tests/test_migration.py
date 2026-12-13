"""Migrasi Alembic harus menghasilkan skema yang sama dengan model (SQLite, dan PostgreSQL bila aktif)."""

from pathlib import Path

import pytest
from alembic import command
from alembic.autogenerate import compare_metadata
from alembic.config import Config
from alembic.migration import MigrationContext
from sqlalchemy import create_engine, text

from app.database import Base
from tests.conftest import PG_URL

BACKEND = Path(__file__).resolve().parent.parent


def _upgrade_and_diff(url: str):
    cfg = Config(str(BACKEND / "alembic.ini"))
    cfg.set_main_option("script_location", str(BACKEND / "alembic"))
    cfg.set_main_option("sqlalchemy.url", url.replace("%", "%%"))
    command.upgrade(cfg, "head")
    eng = create_engine(url)
    with eng.connect() as conn:
        diff = compare_metadata(MigrationContext.configure(conn), Base.metadata)
    eng.dispose()
    return diff


def test_migrasi_sesuai_model_sqlite(tmp_path):
    assert _upgrade_and_diff(f"sqlite:///{(tmp_path / 'm.db').as_posix()}") == []


@pytest.mark.skipif(not PG_URL, reason="aktifkan dengan SOFEL_TEST_ON_POSTGRES=1")
def test_migrasi_sesuai_model_postgres():
    eng = create_engine(PG_URL)
    with eng.begin() as conn:
        conn.execute(text("DROP SCHEMA public CASCADE; CREATE SCHEMA public"))
    eng.dispose()
    try:
        assert _upgrade_and_diff(PG_URL) == []
    finally:
        eng = create_engine(PG_URL)
        with eng.begin() as conn:
            conn.execute(text("DROP SCHEMA public CASCADE; CREATE SCHEMA public"))
        eng.dispose()
