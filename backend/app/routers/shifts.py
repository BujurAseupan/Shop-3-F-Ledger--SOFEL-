from datetime import date

from fastapi import APIRouter, HTTPException, Query, status
from sqlalchemy import select

from app import audit
from app.deps import DB, AdminUser, CurrentUser
from app.enums import Lokasi, Role, ShiftStatus
from app.models import Shift, User
from app.schemas import AktivitasKaryawan, ShiftAlasan, ShiftClose, ShiftCloseResult, ShiftOpen, ShiftOut, ShiftReopen, ShiftSummary
from app.services.common import ensure_shift_access, get_or_404
from app.services.reports import aktivitas_karyawan
from app.services.shift_calc import expected_drawer, hitung_selisih, shift_totals
from app.timeutil import today_local, utcnow

router = APIRouter(prefix="/shifts", tags=["Shift"])


def build_summary(db, shift: Shift, user: User) -> ShiftSummary:
    t = shift_totals(db, shift.id)
    tutup = shift.status == ShiftStatus.tutup
    # Blind count: selama shift buka, karyawan tidak diberi angka laci seharusnya
    # agar hitung uang fisik dilakukan jujur.
    show_expected = tutup or user.role == Role.admin
    laci = shift.laci_seharusnya if tutup else (expected_drawer(shift, t, 0) if show_expected else None)
    return ShiftSummary(
        shift_id=shift.id,
        status=shift.status,
        modal_awal=shift.modal_awal,
        penjualan=t.penjualan,
        nontunai=t.nontunai,
        penjualan_tunai=t.penjualan_tunai,
        jne_tunai=t.jne_tunai,
        pengeluaran_laci=t.pengeluaran_laci,
        setoran_tunai=shift.setoran_tunai,
        laci_seharusnya=laci,
        uang_fisik_akhir=shift.uang_fisik_akhir,
        selisih=shift.selisih,
        perlu_alasan=tutup and (shift.selisih or 0) != 0 and not shift.alasan_selisih,
    )


@router.post("", response_model=ShiftOut, status_code=201, summary="Buka shift")
def open_shift(db: DB, user: CurrentUser, body: ShiftOpen):
    """Buka sesi laci harian. Satu lokasi hanya boleh punya satu sesi buka (satu laci per
    lokasi). Karyawan mana pun boleh membuka; karyawan lain yang masuk belakangan cukup
    mencatat ke sesi yang sama, lalu siapa pun boleh menutupnya di akhir hari."""
    if db.scalar(select(Shift.id).where(Shift.lokasi == body.lokasi, Shift.status == ShiftStatus.buka)):
        raise HTTPException(status.HTTP_409_CONFLICT,
                            f"Laci {body.lokasi.value} sudah dibuka hari ini; langsung catat ke sesi itu")
    shift = Shift(user_id=user.id, lokasi=body.lokasi, modal_awal=body.modal_awal,
                  tanggal=today_local(), status=ShiftStatus.buka)
    db.add(shift)
    db.flush()
    audit.record(db, user_id=user.id, aksi="buka_shift", tabel="shifts", record_id=shift.id,
                 data_baru=audit.snapshot(shift))
    db.commit()
    return shift


@router.get("", response_model=list[ShiftOut], summary="Daftar shift")
def list_shifts(db: DB, user: CurrentUser, mulai: date | None = None, selesai: date | None = None,
                status_: ShiftStatus | None = Query(None, alias="status"), user_id: int | None = None,
                limit: int = Query(50, le=500), offset: int = 0):
    """Semua sesi laci (dipakai bersama). `user_id` = yang membuka sesi."""
    q = select(Shift).order_by(Shift.id.desc())
    if user_id:
        q = q.where(Shift.user_id == user_id)
    if mulai:
        q = q.where(Shift.tanggal >= mulai)
    if selesai:
        q = q.where(Shift.tanggal <= selesai)
    if status_:
        q = q.where(Shift.status == status_)
    return db.scalars(q.limit(limit).offset(offset)).all()


@router.get("/aktif", response_model=ShiftOut | None, summary="Sesi laci yang sedang buka (null bila tidak ada)")
def my_open_shift(db: DB, user: CurrentUser, lokasi: Lokasi | None = None):
    """Laci dipakai bersama: mengembalikan sesi buka di `lokasi` (default: toko dulu, lalu cfd)."""
    return find_open_shift(db, lokasi)


def find_open_shift(db, lokasi: Lokasi | None = None) -> Shift | None:
    q = select(Shift).where(Shift.status == ShiftStatus.buka)
    if lokasi:
        q = q.where(Shift.lokasi == lokasi)
    buka = sorted(db.scalars(q), key=lambda s: (s.lokasi != Lokasi.toko, s.id))
    return buka[0] if buka else None


@router.get("/{shift_id}/aktivitas", response_model=list[AktivitasKaryawan],
            summary="Rekap input per karyawan di satu sesi laci")
def shift_activity(db: DB, user: CurrentUser, shift_id: int):
    """Laci tanggung jawab bersama; rekap ini menunjukkan siapa menginput apa (baris aktif)."""
    get_or_404(db, Shift, shift_id, "Shift")
    return aktivitas_karyawan(db, shift_ids=[shift_id])


@router.get("/{shift_id}", response_model=ShiftOut, summary="Detail shift")
def get_shift(db: DB, user: CurrentUser, shift_id: int):
    shift = get_or_404(db, Shift, shift_id, "Shift")
    ensure_shift_access(shift, user)
    return shift


@router.get("/{shift_id}/ringkasan", response_model=ShiftSummary, summary="Ringkasan angka shift")
def shift_summary(db: DB, user: CurrentUser, shift_id: int):
    """Untuk admin, saat shift masih buka `laci_seharusnya` dihitung dengan setoran 0."""
    shift = get_or_404(db, Shift, shift_id, "Shift")
    ensure_shift_access(shift, user)
    return build_summary(db, shift, user)


@router.post("/{shift_id}/tutup", response_model=ShiftCloseResult, summary="Tutup shift + hitung selisih laci")
def close_shift(db: DB, user: CurrentUser, shift_id: int, body: ShiftClose):
    """Isi penjualan, nontunai, pengeluaran, dan uang JNE dulu, lalu tutup.

    Sistem menghitung `laci_seharusnya` dan `selisih = uang_fisik_akhir − laci_seharusnya`.
    Selisih **tidak memblokir** penutupan. Bila selisih ≠ 0 dan alasan kosong, respons
    `perlu_alasan=true`; alasan bisa dilengkapi lewat `PATCH /shifts/{id}/alasan`.
    """
    shift = get_or_404(db, Shift, shift_id, "Shift")
    ensure_shift_access(shift, user)
    if shift.status != ShiftStatus.buka:
        raise HTTPException(status.HTTP_409_CONFLICT, "Shift sudah ditutup")
    lama = audit.snapshot(shift)
    t = shift_totals(db, shift.id)
    laci_seharusnya = expected_drawer(shift, t, body.setoran_tunai)
    selisih = hitung_selisih(body.uang_fisik_akhir, laci_seharusnya)
    shift.uang_fisik_akhir = body.uang_fisik_akhir
    shift.setoran_tunai = body.setoran_tunai
    shift.laci_seharusnya = laci_seharusnya
    shift.selisih = selisih
    shift.alasan_selisih = body.alasan_selisih or None
    shift.ditutup_at = utcnow()
    shift.status = ShiftStatus.tutup
    db.flush()
    audit.record(db, user_id=user.id, aksi="tutup_shift", tabel="shifts", record_id=shift.id,
                 data_lama=lama, data_baru=audit.snapshot(shift))
    db.commit()
    return ShiftCloseResult(shift=ShiftOut.model_validate(shift), ringkasan=build_summary(db, shift, user))


@router.post("/{shift_id}/buka-ulang", response_model=ShiftOut, summary="Buka ulang shift yang sudah ditutup (admin)")
def reopen_shift(db: DB, admin: AdminUser, shift_id: int, body: ShiftReopen):
    """Untuk koreksi salah input setelah shift ditutup. Angka tutup (setoran, uang fisik,
    selisih) dikosongkan, admin lalu bisa void/menambah baris dan menutup ulang shift.
    Alasan dan nilai lama tercatat di audit log."""
    shift = get_or_404(db, Shift, shift_id, "Shift")
    if shift.status != ShiftStatus.tutup:
        raise HTTPException(status.HTTP_409_CONFLICT, "Shift masih buka")
    if db.scalar(select(Shift.id).where(Shift.lokasi == shift.lokasi, Shift.status == ShiftStatus.buka)):
        raise HTTPException(status.HTTP_409_CONFLICT,
                            f"Masih ada shift buka di lokasi {shift.lokasi.value}; tutup dulu")
    lama = audit.snapshot(shift)
    shift.status = ShiftStatus.buka
    shift.uang_fisik_akhir = shift.setoran_tunai = shift.laci_seharusnya = shift.selisih = None
    shift.alasan_selisih = None
    shift.ditutup_at = None
    db.flush()
    audit.record(db, user_id=admin.id, aksi="buka_ulang_shift", tabel="shifts", record_id=shift.id,
                 data_lama=lama, data_baru={**audit.snapshot(shift), "alasan_buka_ulang": body.alasan})
    db.commit()
    return shift


@router.patch("/{shift_id}/alasan", response_model=ShiftOut, summary="Lengkapi alasan selisih setelah tutup")
def set_reason(db: DB, user: CurrentUser, shift_id: int, body: ShiftAlasan):
    shift = get_or_404(db, Shift, shift_id, "Shift")
    ensure_shift_access(shift, user)
    if shift.status != ShiftStatus.tutup:
        raise HTTPException(status.HTTP_409_CONFLICT, "Shift belum ditutup")
    lama = audit.snapshot(shift)
    shift.alasan_selisih = body.alasan_selisih
    db.flush()
    audit.record(db, user_id=user.id, aksi="alasan_selisih", tabel="shifts", record_id=shift.id,
                 data_lama=lama, data_baru=audit.snapshot(shift))
    db.commit()
    return shift
