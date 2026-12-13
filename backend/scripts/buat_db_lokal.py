"""Buat database `sofel` dan `sofel_test` di PostgreSQL lokal bila belum ada.

    python scripts/buat_db_lokal.py

URL dibaca dari SOFEL_DATABASE_URL dan SOFEL_TEST_DATABASE_URL di backend/.env.
"""

import sys

import psycopg
from dotenv import dotenv_values
from sqlalchemy.engine import make_url


def main():
    env = dotenv_values(".env")
    for key in ("SOFEL_DATABASE_URL", "SOFEL_TEST_DATABASE_URL"):
        raw = env.get(key)
        if not raw or not raw.startswith("postgresql"):
            print(f"Lewati {key}: bukan URL PostgreSQL")
            continue
        url = make_url(raw)
        if "GANTI_PASSWORD" in raw:
            sys.exit(f"{key} masih berisi GANTI_PASSWORD; isi password postgres dulu di .env")
        admin = url.set(drivername="postgresql", database="postgres").render_as_string(hide_password=False)
        with psycopg.connect(admin, autocommit=True) as conn:
            exists = conn.execute("SELECT 1 FROM pg_database WHERE datname = %s", (url.database,)).fetchone()
            if exists:
                print(f"Database {url.database} sudah ada")
            else:
                conn.execute(f'CREATE DATABASE "{url.database}"')
                print(f"Database {url.database} dibuat")


if __name__ == "__main__":
    main()
