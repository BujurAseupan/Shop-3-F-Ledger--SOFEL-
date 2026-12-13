from fastapi import APIRouter, HTTPException, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from app import audit
from app.deps import DB, AdminUser
from app.models import User
from app.schemas import UserCreate, UserOut, UserUpdate
from app.security import hash_password

router = APIRouter(prefix="/users", tags=["User (admin)"])


@router.get("", response_model=list[UserOut], summary="Daftar user")
def list_users(db: DB, _: AdminUser):
    return db.scalars(select(User).order_by(User.id)).all()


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
              summary="Ubah user (nama, role, aktif, password, telegram_chat_id)")
def update_user(db: DB, admin: AdminUser, user_id: int, body: UserUpdate):
    user = db.get(User, user_id)
    if user is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "User tidak ditemukan")
    if user.id == admin.id and (body.aktif is False or (body.role and body.role != user.role)):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Tidak bisa menonaktifkan/menurunkan role diri sendiri")
    lama = audit.snapshot(user)
    data = body.model_dump(exclude_unset=True)
    if "password" in data:
        user.password_hash = hash_password(data.pop("password"))
    for k, v in data.items():
        setattr(user, k, v if v != "" else None)
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, "telegram_chat_id sudah dipakai")
    baru = audit.snapshot(user)
    if "password" in body.model_fields_set:
        baru["password_diganti"] = True
    audit.record(db, user_id=admin.id, aksi="update", tabel="users", record_id=user.id,
                 data_lama=lama, data_baru=baru)
    db.commit()
    return user
