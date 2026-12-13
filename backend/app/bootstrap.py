"""Migrasi + seed otomatis saat server start (dipakai di hosting serverless seperti Vercel).

Di Vercel tidak ada "start command" seperti di Render, jadi saat SOFEL_AUTO_MIGRATE=true
setiap instance baru menjalankan `alembic upgrade head` lalu seed. Keduanya aman diulang.
Di PostgreSQL dibungkus advisory lock supaya dua instance yang bangun bersamaan tidak
menjalankan migrasi berbarengan.
"""

import logging
from pathlib import Path

from sqlalchemy import text

from app.config import get_settings
from app.database import SessionLocal, engine

log = logging.getLogger("sofel")

BACKEND_DIR = Path(__file__).resolve().parents[1]
LOCK_ID = 727_274_001  # bilangan bebas, cukup unik untuk SOFEL


def _upgrade_head() -> None:
    from alembic import command
    from alembic.config import Config

    # Tanpa file ini: env.py tidak memanggil fileConfig, jadi logger aplikasi tidak dimatikan
    cfg = Config()
    cfg.set_main_option("script_location", str(BACKEND_DIR / "alembic"))
    cfg.set_main_option("path_separator", "os")
    command.upgrade(cfg, "head")


def _seed() -> None:
    from app.seed import seed

    s = get_settings()
    with SessionLocal() as db:
        baru = seed(db, s.admin_username, s.admin_password)
    if baru:
        log.warning("Seed menambahkan %d item", len(baru))


def run() -> None:
    s = get_settings()
    if not s.auto_migrate:
        return
    if s.is_sqlite:
        _upgrade_head()
        _seed()
        return
    with engine.connect() as conn:
        conn.execute(text("SELECT pg_advisory_lock(:id)"), {"id": LOCK_ID})
        try:
            _upgrade_head()
            _seed()
        finally:
            conn.execute(text("SELECT pg_advisory_unlock(:id)"), {"id": LOCK_ID})
            conn.commit()
