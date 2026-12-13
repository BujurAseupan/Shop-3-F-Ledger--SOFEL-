"""Pengaturan global yang bisa diubah admin (tabel settings)."""

from datetime import time

from sqlalchemy.orm import Session

from app.models import Setting
from app.timeutil import utcnow

DEFAULTS: dict[str, str] = {
    "hpp_persen": "40",
    "komisi_jne_persen": "20",
    "jam_akses_mulai": "06:00",
    "jam_akses_selesai": "23:00",
}

DESCRIPTIONS: dict[str, str] = {
    "hpp_persen": "HPP pukul rata sebagai persen harga jual (0-100)",
    "komisi_jne_persen": "Bagian toko dari uang ekspedisi JNE (0-100)",
    "jam_akses_mulai": "Jam paling awal karyawan boleh login/memakai API (HH:MM)",
    "jam_akses_selesai": "Jam paling akhir karyawan boleh login/memakai API (HH:MM)",
}


def parse_hhmm(v: str) -> time:
    h, m = v.split(":")
    return time(int(h), int(m))


def validate_value(key: str, value: str) -> str:
    if key not in DEFAULTS:
        raise ValueError(f"Setting '{key}' tidak dikenal")
    value = value.strip()
    if key in ("hpp_persen", "komisi_jne_persen"):
        n = int(value)
        if not 0 <= n <= 100:
            raise ValueError("Persen harus 0-100")
        return str(n)
    if key in ("jam_akses_mulai", "jam_akses_selesai"):
        return parse_hhmm(value).strftime("%H:%M")
    return value


def get_value(db: Session, key: str) -> str:
    row = db.get(Setting, key)
    return row.value if row else DEFAULTS[key]


def get_int(db: Session, key: str) -> int:
    return int(get_value(db, key))


def get_all(db: Session) -> dict[str, str]:
    return {k: get_value(db, k) for k in DEFAULTS}


def set_value(db: Session, key: str, value: str) -> tuple[str, str]:
    """Simpan setting; mengembalikan (nilai_lama, nilai_baru)."""
    value = validate_value(key, value)
    old = get_value(db, key)
    row = db.get(Setting, key)
    if row:
        row.value = value
        row.updated_at = utcnow()
    else:
        db.add(Setting(key=key, value=value))
    return old, value


def within_access_hours(db: Session, now_t: time) -> bool:
    mulai = parse_hhmm(get_value(db, "jam_akses_mulai"))
    selesai = parse_hhmm(get_value(db, "jam_akses_selesai"))
    if mulai <= selesai:
        return mulai <= now_t <= selesai
    # rentang melewati tengah malam, misal 16:00-02:00
    return now_t >= mulai or now_t <= selesai
