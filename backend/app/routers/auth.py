from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy import select

from app import audit
from app.deps import DB, CurrentUser, check_access_hours
from app.models import User
from app.schemas import PasswordChange, Token, UserOut
from app.security import create_access_token, hash_password, verify_password

router = APIRouter(prefix="/auth", tags=["Auth"])


@router.post("/login", response_model=Token, summary="Login (username + password) → JWT")
def login(db: DB, form: Annotated[OAuth2PasswordRequestForm, Depends()]):
    """Kirim sebagai form `application/x-www-form-urlencoded` dengan field `username` dan `password`.
    Karyawan ditolak (403) bila di luar jam akses."""
    user = db.scalar(select(User).where(User.username == form.username))
    if user is None or not user.aktif or not verify_password(form.password, user.password_hash):
        audit.record(db, user_id=user.id if user else None, aksi="login_gagal", tabel="users",
                     record_id=user.id if user else None, data_baru={"username": form.username})
        db.commit()
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Username atau password salah")
    check_access_hours(db, user)
    audit.record(db, user_id=user.id, aksi="login", tabel="users", record_id=user.id)
    db.commit()
    token, expires_in = create_access_token(user.id, user.role.value)
    return Token(access_token=token, expires_in=expires_in, role=user.role)


@router.get("/me", response_model=UserOut, summary="Profil user yang sedang login")
def me(user: CurrentUser):
    return user


@router.post("/ganti-password", status_code=204, summary="Ganti password sendiri")
def change_password(db: DB, user: CurrentUser, body: PasswordChange):
    if not verify_password(body.password_lama, user.password_hash):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Password lama salah")
    user.password_hash = hash_password(body.password_baru)
    audit.record(db, user_id=user.id, aksi="ganti_password", tabel="users", record_id=user.id)
    db.commit()
