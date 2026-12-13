from typing import Annotated

import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import get_db
from app.enums import Role
from app.models import User
from app.security import decode_token
from app.services.settings_service import within_access_hours
from app.timeutil import now_local

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/v1/auth/login")

DB = Annotated[Session, Depends(get_db)]


def check_access_hours(db: Session, user: User) -> None:
    """Karyawan hanya boleh memakai sistem di jam akses (setting). Admin bebas."""
    if user.role != Role.karyawan or not get_settings().enforce_access_hours:
        return
    if not within_access_hours(db, now_local().time()):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Di luar jam akses karyawan")


def get_current_user(db: DB, token: Annotated[str, Depends(oauth2_scheme)]) -> User:
    unauthorized = HTTPException(
        status.HTTP_401_UNAUTHORIZED,
        "Token tidak valid atau kedaluwarsa",
        headers={"WWW-Authenticate": "Bearer"},
    )
    try:
        payload = decode_token(token)
        user_id = int(payload["sub"])
    except (jwt.PyJWTError, KeyError, ValueError):
        raise unauthorized
    user = db.get(User, user_id)
    if user is None or not user.aktif:
        raise unauthorized
    check_access_hours(db, user)
    return user


CurrentUser = Annotated[User, Depends(get_current_user)]


def require_admin(user: CurrentUser) -> User:
    if user.role != Role.admin:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Hanya admin")
    return user


AdminUser = Annotated[User, Depends(require_admin)]
