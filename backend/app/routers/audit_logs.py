from fastapi import APIRouter, Query
from sqlalchemy import select

from app import audit
from app.deps import DB, AdminUser
from app.models import AuditLog
from app.schemas import AuditOut, AuditVerify

router = APIRouter(prefix="/audit-logs", tags=["Audit log (admin)"])


@router.get("", response_model=list[AuditOut], summary="Daftar audit log, terbaru dulu")
def list_logs(db: DB, _: AdminUser, tabel: str | None = None, user_id: int | None = None,
              limit: int = Query(100, le=500), offset: int = 0):
    q = select(AuditLog).order_by(AuditLog.id.desc())
    if tabel:
        q = q.where(AuditLog.tabel == tabel)
    if user_id:
        q = q.where(AuditLog.user_id == user_id)
    return db.scalars(q.limit(limit).offset(offset)).all()


@router.get("/verify", response_model=AuditVerify, summary="Verifikasi rantai hash audit log")
def verify(db: DB, _: AdminUser):
    """`valid=false` berarti ada baris audit yang diubah/dihapus langsung di database."""
    return audit.verify_chain(db)
