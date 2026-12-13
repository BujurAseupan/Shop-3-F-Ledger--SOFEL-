from datetime import date

from fastapi import APIRouter, HTTPException, Query, status

from app.deps import DB, AdminUser
from app.services.reports import laporan_kas_utama, laporan_periode
from app.timeutil import today_local

router = APIRouter(prefix="/reports", tags=["Laporan (admin)"])


@router.get("/harian", summary="Laporan satu hari")
def harian(db: DB, _: AdminUser, tanggal: date | None = Query(None, description="Default hari ini")):
    """Penjualan per kategori & lokasi, nontunai per metode, pengeluaran, JNE, laba per lini,
    menu terlaris, dan daftar shift beserta selisih laci."""
    t = tanggal or today_local()
    return laporan_periode(db, t, t)


@router.get("/periode", summary="Laporan rentang tanggal (mis. bulanan)")
def periode(db: DB, _: AdminUser, mulai: date, selesai: date, top_n: int = Query(10, ge=1, le=50)):
    """Sama dengan laporan harian ditambah rincian `per_hari`. Contoh bulanan:
    `mulai=2026-11-01&selesai=2026-11-30`."""
    if selesai < mulai:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "selesai harus >= mulai")
    if (selesai - mulai).days > 366:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Rentang maksimal 1 tahun")
    return laporan_periode(db, mulai, selesai, top_n)


@router.get("/kas-utama", summary="Arus kas utama (dipegang pemilik)")
def kas_utama(db: DB, _: AdminUser, mulai: date | None = None, selesai: date | None = None):
    return laporan_kas_utama(db, mulai, selesai)
