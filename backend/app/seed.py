"""Isi data awal: pengaturan, jenis cup, kategori, 45 menu (dari Excel Rincian HARIAN Nov 26,
nama sudah dirapikan), dan akun admin pertama.

Jalankan setelah migrasi:  python -m app.seed
Aman dijalankan berulang (data yang sudah ada dilewati).
"""

import sys

from sqlalchemy import select

from app import audit
from app.config import get_settings
from app.database import SessionLocal
from app.enums import Role
from app.models import CupType, MenuCategory, MenuItem, Setting, User
from app.security import hash_password
from app.services.settings_service import DEFAULTS

CUP_TYPES = ["Matcha", "Teh 18", "Teh 22", "Kopi"]

# (kategori, jenis cup, [(nama, harga)])
MENU = [
    ("Matcha", "Matcha", [
        ("Pure Matcha", 10000), ("Matcha OG", 12000), ("Matcha Honey", 15000),
        ("Matcha Cloud", 15000), ("Matcha Caramel", 15000), ("Matcha Strawberry Cream", 16000),
        ("Matcha Coconut", 15000), ("Matcha Cookies", 16000), ("Matcha Ube Cream", 16000),
        ("Matcha Chocolate", 16000), ("Matcha Vanilla", 16000), ("Matcha Blueberry Selai", 16000),
        ("Matcha Red Velvet", 18000), ("Matcha Coffee Latte", 16000), ("Matcha Palm Sugar", 16000),
        ("Matcha Butterscotch Latte", 16000), ("Cloud Grape Matcha", 16000),
        ("Matcha Pistachio Cloud", 18000), ("Lime Usucha", 14000), ("Matcha Sereal", 16000),
    ]),
    ("Coffee/Non-coffee", "Kopi", [
        ("Coffee Latte", 15000), ("Palm Sugar", 15000), ("Butterscotch", 15000),
        ("Salted Caramel", 15000), ("Americano", 10000), ("Spanish Latte", 15000),
        ("Vanilla Latte", 15000), ("Coffee Mocca", 16000), ("Oreo Coffee", 16000),
        ("Coffee Milo", 16000), ("Thai Tea", 10000), ("Cookies n Cream", 13000),
        ("Chocolate Milk", 12000), ("Strawberry Milk", 12000), ("Taro Milk", 12000),
        ("Milo Dino", 12000), ("Grape Milk", 12000), ("Choco Grape Milk", 15000),
        ("Choco Berry Milk", 15000), ("Choco Taro Milk", 15000), ("Choco Palm Sugar Milk", 15000),
        ("Vanilla Creamy Latte", 12000),
    ]),
]
SIE_TEH = [  # (nama, harga, jenis cup)
    ("Sie Teh R", 3000, "Teh 18"),
    ("Sie Teh L", 5000, "Teh 22"),
    ("Lemon Tea", 8000, "Teh 22"),  # asumsi: pakai cup Teh 22; ubah lewat PATCH /menu/items bila beda
]


def _get_or_create(db, model, **kw):
    obj = db.scalar(select(model).filter_by(**kw))
    if obj is None:
        obj = model(**kw)
        db.add(obj)
        db.flush()
    return obj


def seed(db, admin_username: str, admin_password: str | None) -> list[str]:
    log = []
    for k, v in DEFAULTS.items():
        if db.get(Setting, k) is None:
            db.add(Setting(key=k, value=v))
            log.append(f"setting {k}={v}")

    cups = {n: _get_or_create(db, CupType, nama=n) for n in CUP_TYPES}

    def add_item(cat, cup, nama, harga):
        if db.scalar(select(MenuItem.id).where(MenuItem.nama == nama)) is None:
            db.add(MenuItem(category_id=cat.id, cup_type_id=cup.id, nama=nama, harga=harga))
            log.append(f"menu {nama}")

    for cat_name, cup_name, items in MENU:
        cat = _get_or_create(db, MenuCategory, nama=cat_name)
        for nama, harga in items:
            add_item(cat, cups[cup_name], nama, harga)
    teh = _get_or_create(db, MenuCategory, nama="Sie Teh")
    for nama, harga, cup_name in SIE_TEH:
        add_item(teh, cups[cup_name], nama, harga)

    admin = db.scalar(select(User).where(User.username == admin_username))
    if admin is None:
        if not admin_password:
            raise SystemExit("Set SOFEL_ADMIN_PASSWORD di .env untuk membuat akun admin pertama")
        admin = User(nama="Admin", username=admin_username, password_hash=hash_password(admin_password),
                     role=Role.admin)
        db.add(admin)
        db.flush()
        audit.record(db, user_id=None, aksi="seed_admin", tabel="users", record_id=admin.id,
                     data_baru=audit.snapshot(admin))
        log.append(f"admin {admin_username}")
    db.commit()
    return log


def main():
    s = get_settings()
    with SessionLocal() as db:
        log = seed(db, s.admin_username, s.admin_password)
    print("\n".join(log) if log else "Tidak ada yang perlu ditambahkan.")
    print(f"Selesai: {len(log)} item baru.", file=sys.stderr)


if __name__ == "__main__":
    main()
