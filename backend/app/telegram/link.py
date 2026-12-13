"""Hubungkan akun SOFEL dengan chat Telegram (alternatif PATCH /users/{id} di Swagger).

    python -m app.telegram.link <username> <chat_id>

Chat ID didapat dengan mengirim /start ke bot.
"""

import sys

from sqlalchemy import select

from app import audit
from app.database import SessionLocal
from app.models import User


def main():
    if len(sys.argv) != 3 or not sys.argv[2].lstrip("-").isdigit():
        raise SystemExit("Pakai: python -m app.telegram.link <username> <chat_id>")
    username, chat_id = sys.argv[1], sys.argv[2]
    with SessionLocal() as db:
        user = db.scalar(select(User).where(User.username == username))
        if user is None:
            raise SystemExit(f"User '{username}' tidak ditemukan")
        lama = audit.snapshot(user)
        user.telegram_chat_id = chat_id
        db.flush()
        audit.record(db, user_id=None, aksi="link_telegram", tabel="users", record_id=user.id,
                     data_lama=lama, data_baru=audit.snapshot(user))
        db.commit()
    print(f"Akun {username} terhubung ke chat {chat_id}.")


if __name__ == "__main__":
    main()
