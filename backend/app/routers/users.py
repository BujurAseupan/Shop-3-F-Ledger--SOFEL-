from fastapi import APIRouter, HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError

from app import audit
from app.database import Base
from app.deps import DB, AdminUser
from app.models import User
from app.timeutil import utcnow
from app.schemas import UserCreate, UserOut, UserUpdate
from app.security import hash_password

router = APIRouter(prefix="/users", tags=["User (admin)"])


def _get_user(db, user_id: int) -> User:
    user = db.get(User, user_id)
    if user is None or user.dihapus_at is not None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "User tidak ditemukan")
    return user


def _jumlah_riwayat(db, user_id: int) -> int:
    """Jumlah baris di tabel mana pun (transaksi, shift, audit log, dst.) yang menunjuk ke user ini."""
    total = 0
    for table in Base.metadata.sorted_tables:
        for fk in table.foreign_keys:
            if fk.column.table.name == "users" and fk.parent.table is table:
                total += db.scalar(select(func.count()).select_from(table).where(fk.parent == user_id))
    return total


@router.get("", response_model=list[UserOut], summary="Daftar user")
def list_users(db: DB, _: AdminUser):
    return db.scalars(select(User).where(User.dihapus_at.is_(None)).order_by(User.id)).all()


@router.post("", response_model=UserOut, status_code=201, summary="Buat user (karyawan/admin)")
def create_user(db: DB, admin: AdminUser, body: UserCreate):
    user = User(nama=body.nama, username=body.username, password_hash=hash_password(body.password),
                role=body.role, telegram_chat_id=body.telegram_chat_id or None)
    db.add(user)
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, "Username atau telegram_chat_id sudah dipakai")
    audit.record(db, user_id=admin.id, aksi="create", tabel="users", record_id=user.id,
                 data_baru=audit.snapshot(user))
    db.commit()
    return user


@router.patch("/{user_id}", response_model=UserOut,
              summary="Ubah user (nama, username, role, aktif, password, telegram_chat_id)")
def update_user(db: DB, admin: AdminUser, user_id: int, body: UserUpdate):
    user = _get_user(db, user_id)
    if user.id == admin.id and (body.aktif is False or (body.role and body.role != user.role)):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Tidak bisa menonaktifkan/menurunkan role diri sendiri")
    lama = audit.snapshot(user)
    data = body.model_dump(exclude_unset=True)
    if "password" in data:
        user.password_hash = hash_password(data.pop("password"))
    if data.get("username") is None:
        data.pop("username", None)
    for k, v in data.items():
        setattr(user, k, v if v != "" else None)
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, "Username atau telegram_chat_id sudah dipakai")
    baru = audit.snapshot(user)
    if "password" in body.model_fields_set:
        baru["password_diganti"] = True
    audit.record(db, user_id=admin.id, aksi="update", tabel="users", record_id=user.id,
                 data_lama=lama, data_baru=baru)
    db.commit()
    return user


@router.delete("/{user_id}", status_code=200, summary="Hapus user")
def delete_user(db: DB, admin: AdminUser, user_id: int):
    """Akun yang belum punya riwayat apa pun dihapus permanen. Akun yang sudah punya riwayat
    (shift, transaksi, audit log, termasuk catatan login) tidak dihapus barisnya supaya jejak audit
    tetap utuh: akun dinonaktifkan, disembunyikan dari daftar, tautan Telegram dilepas, dan
    username dibebaskan agar bisa dipakai akun baru. Keduanya tercatat di audit log."""
    user = _get_user(db, user_id)
    if user.id == admin.id:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Tidak bisa menghapus akun sendiri")
    lama = audit.snapshot(user)
    if _jumlah_riwayat(db, user.id) == 0:
        db.delete(user)
        db.flush()
        audit.record(db, user_id=admin.id, aksi="delete", tabel="users", record_id=lama["id"],
                     data_lama=lama)
        db.commit()
        return {"id": lama["id"], "mode": "permanen",
                "pesan": f"Akun @{lama['username']} dihapus permanen"}
    user.aktif = False
    user.telegram_chat_id = None
    user.dihapus_at = utcnow()
    user.username = f"~hapus{user.id}~{lama['username']}"[:50]
    db.flush()
    audit.record(db, user_id=admin.id, aksi="delete", tabel="users", record_id=user.id,
                 data_lama=lama, data_baru=audit.snapshot(user))
    db.commit()
    return {"id": user.id, "mode": "arsip",
            "pesan": f"Akun @{lama['username']} dihapus dari daftar; riwayat transaksi dan audit tetap disimpan"}
