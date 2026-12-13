"""Audit log append-only dengan rantai hash (hash chain).

Setiap baris menyimpan prev_hash (hash baris sebelumnya) dan
hash = SHA-256(prev_hash | waktu | user | sumber | aksi | tabel | record_id | data_lama | data_baru).
Jika ada baris yang diubah atau dihapus langsung di database, verifikasi akan
menunjukkan baris pertama yang rantainya putus.
"""

import hashlib
import json
from contextvars import ContextVar
from datetime import date, datetime, timezone
from enum import Enum

from sqlalchemy import select, text
from sqlalchemy.orm import Session

from app.enums import AuditSumber
from app.models import AuditLog
from app.timeutil import utcnow

GENESIS_HASH = "0" * 64

# Sumber aksi untuk request yang sedang berjalan (web atau telegram).
current_source: ContextVar[AuditSumber] = ContextVar("audit_source", default=AuditSumber.web)


def _json_default(v):
    if isinstance(v, (datetime, date)):
        return v.isoformat()
    if isinstance(v, Enum):
        return v.value
    raise TypeError(f"Tidak bisa serialisasi {type(v)}")


def canonical_json(data: dict | None) -> str | None:
    if data is None:
        return None
    return json.dumps(data, default=_json_default, sort_keys=True, ensure_ascii=False, separators=(",", ":"))


def snapshot(obj, exclude: tuple[str, ...] = ("password_hash",)) -> dict:
    """Isi kolom sebuah objek model sebagai dict (untuk data_lama/data_baru)."""
    out = {}
    for col in obj.__table__.columns:
        if col.key in exclude:
            continue
        v = getattr(obj, col.key)
        if isinstance(v, Enum):
            v = v.value
        elif isinstance(v, (datetime, date)):
            v = v.isoformat()
        out[col.key] = v
    return out


def _waktu_str(w: datetime) -> str:
    # Normalisasi ke UTC naif: SQLite mengembalikan naif, Postgres mengembalikan aware.
    if w.tzinfo is not None:
        w = w.astimezone(timezone.utc).replace(tzinfo=None)
    return w.strftime("%Y-%m-%dT%H:%M:%S.%f")


def compute_hash(entry: AuditLog) -> str:
    sumber = entry.sumber.value if isinstance(entry.sumber, Enum) else entry.sumber
    parts = [
        entry.prev_hash,
        _waktu_str(entry.waktu),
        "" if entry.user_id is None else str(entry.user_id),
        sumber,
        entry.aksi,
        entry.tabel,
        entry.record_id or "",
        entry.data_lama or "",
        entry.data_baru or "",
    ]
    return hashlib.sha256("|".join(parts).encode()).hexdigest()


def record(
    db: Session,
    *,
    user_id: int | None,
    aksi: str,
    tabel: str,
    record_id: int | str | None = None,
    data_lama: dict | None = None,
    data_baru: dict | None = None,
    sumber: AuditSumber | None = None,
) -> AuditLog:
    """Tambahkan satu baris audit di transaksi yang sama dengan perubahan datanya."""
    if db.get_bind().dialect.name == "postgresql":
        # Serialkan penulis audit agar rantai tidak bercabang saat request bersamaan.
        db.execute(text("SELECT pg_advisory_xact_lock(727274)"))
    last_hash = db.scalar(select(AuditLog.hash).order_by(AuditLog.id.desc()).limit(1))
    entry = AuditLog(
        waktu=utcnow(),
        user_id=user_id,
        sumber=sumber or current_source.get(),
        aksi=aksi,
        tabel=tabel,
        record_id=None if record_id is None else str(record_id),
        data_lama=canonical_json(data_lama),
        data_baru=canonical_json(data_baru),
        prev_hash=last_hash or GENESIS_HASH,
    )
    entry.hash = compute_hash(entry)
    db.add(entry)
    db.flush()
    return entry


def verify_chain(db: Session) -> dict:
    """Periksa seluruh rantai. Mengembalikan status dan id baris pertama yang rusak."""
    prev = GENESIS_HASH
    checked = 0
    for entry in db.scalars(select(AuditLog).order_by(AuditLog.id)):
        if entry.prev_hash != prev:
            return {"valid": False, "checked": checked, "broken_at_id": entry.id,
                    "reason": "prev_hash tidak cocok (ada baris dihapus/disisipkan)"}
        if compute_hash(entry) != entry.hash:
            return {"valid": False, "checked": checked, "broken_at_id": entry.id,
                    "reason": "hash tidak cocok (isi baris diubah)"}
        prev = entry.hash
        checked += 1
    return {"valid": True, "checked": checked, "broken_at_id": None, "reason": None}
