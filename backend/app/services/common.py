from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app import audit
from app.enums import RecordStatus, Role, ShiftStatus
from app.models import Shift, User
from app.timeutil import utcnow


def get_or_404(db: Session, model, obj_id, label: str):
    obj = db.get(model, obj_id)
    if obj is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, f"{label} tidak ditemukan")
    return obj


def ensure_shift_access(shift: Shift, user: User) -> None:
    """Laci dipakai bersama per hari: semua karyawan aktif boleh melihat dan mengisi sesi
    laci mana pun. Siapa yang menginput tercatat di `created_by` tiap baris dan di audit log.
    (Fungsi dipertahankan sebagai satu titik bila aturan akses berubah lagi.)"""
    return None


def get_open_shift(db: Session, shift_id: int, user: User) -> Shift:
    """Shift yang masih buka dan boleh diisi oleh user ini."""
    shift = get_or_404(db, Shift, shift_id, "Shift")
    ensure_shift_access(shift, user)
    if shift.status != ShiftStatus.buka:
        raise HTTPException(status.HTTP_409_CONFLICT, "Shift sudah ditutup; data tidak bisa ditambah/dikoreksi")
    return shift


def void_record(db: Session, obj, user: User, alasan: str, tabel: str) -> None:
    """Koreksi lewat void: baris tetap ada, status jadi 'void', tercatat di audit log.

    Baris yang terikat ke shift hanya bisa di-void selama shift masih buka, supaya
    angka tutup shift yang sudah tersimpan tidak berubah diam-diam.
    """
    if obj.status == RecordStatus.void:
        raise HTTPException(status.HTTP_409_CONFLICT, "Data sudah di-void")
    if user.role != Role.admin and obj.created_by != user.id:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Hanya pembuat data atau admin yang bisa void")
    shift_id = getattr(obj, "shift_id", None)
    if shift_id is not None:
        shift = db.get(Shift, shift_id)
        if shift.status != ShiftStatus.buka:
            raise HTTPException(status.HTTP_409_CONFLICT, "Shift sudah ditutup; data tidak bisa di-void")
    lama = audit.snapshot(obj)
    obj.status = RecordStatus.void
    obj.void_reason = alasan
    obj.voided_by = user.id
    obj.voided_at = utcnow()
    db.flush()
    audit.record(db, user_id=user.id, aksi="void", tabel=tabel, record_id=obj.id,
                 data_lama=lama, data_baru=audit.snapshot(obj))
