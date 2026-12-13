from datetime import date

from fastapi import APIRouter, HTTPException, Query, status
from sqlalchemy import select

from app import audit
from app.deps import DB, CurrentUser
from app.enums import ExpenseKategori, Role, SumberDana
from app.models import Expense, Shift
from app.schemas import ExpenseIn, ExpenseOut, VoidRequest
from app.services.common import get_open_shift, get_or_404, void_record
from app.timeutil import today_local

router = APIRouter(prefix="/expenses", tags=["Pengeluaran"])


@router.post("", response_model=ExpenseOut, status_code=201, summary="Catat pengeluaran")
def create_expense(db: DB, user: CurrentUser, body: ExpenseIn):
    """- `sumber_dana=laci`: dibayar dari uang laci shift, `shift_id` wajib dan shift harus buka.
      Mengurangi laci seharusnya saat tutup shift.
    - `sumber_dana=kas_utama`: dibayar pemilik dari omzet gabungan (hanya admin).
    - Gaji = kategori `gaji` (lini `umum`, kas utama). Insentif/THR = `tak_terduga`.
    """
    shift: Shift | None = None
    if body.sumber_dana == SumberDana.laci:
        if body.shift_id is None:
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "shift_id wajib untuk pengeluaran dari laci")
        shift = get_open_shift(db, body.shift_id, user)
    else:
        if user.role != Role.admin:
            raise HTTPException(status.HTTP_403_FORBIDDEN, "Pengeluaran kas utama hanya oleh admin")
        if body.shift_id is not None:
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Pengeluaran kas utama tidak terikat shift")
    if body.kategori == ExpenseKategori.gaji and user.role != Role.admin:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Pengeluaran gaji hanya oleh admin")
    e = Expense(
        tanggal=body.tanggal or (shift.tanggal if shift else today_local()),
        shift_id=shift.id if shift else None,
        kategori=body.kategori, lini=body.lini, nominal=body.nominal,
        keterangan=body.keterangan, sumber_dana=body.sumber_dana, created_by=user.id,
    )
    db.add(e)
    db.flush()
    audit.record(db, user_id=user.id, aksi="create", tabel="expenses", record_id=e.id,
                 data_baru=audit.snapshot(e))
    db.commit()
    return e


@router.get("", response_model=list[ExpenseOut], summary="Daftar pengeluaran")
def list_expenses(db: DB, user: CurrentUser, mulai: date | None = None, selesai: date | None = None,
                  shift_id: int | None = None, kategori: ExpenseKategori | None = None,
                  sumber_dana: SumberDana | None = None, termasuk_void: bool = False,
                  limit: int = Query(100, le=500), offset: int = 0):
    """Karyawan hanya melihat pengeluaran yang ia catat."""
    q = select(Expense).order_by(Expense.tanggal.desc(), Expense.id.desc())
    if user.role != Role.admin:
        q = q.where(Expense.created_by == user.id)
    if mulai:
        q = q.where(Expense.tanggal >= mulai)
    if selesai:
        q = q.where(Expense.tanggal <= selesai)
    if shift_id:
        q = q.where(Expense.shift_id == shift_id)
    if kategori:
        q = q.where(Expense.kategori == kategori)
    if sumber_dana:
        q = q.where(Expense.sumber_dana == sumber_dana)
    if not termasuk_void:
        q = q.where(Expense.status == "aktif")
    return db.scalars(q.limit(limit).offset(offset)).all()


@router.post("/{expense_id}/void", response_model=ExpenseOut, summary="Void pengeluaran")
def void_expense(db: DB, user: CurrentUser, expense_id: int, body: VoidRequest):
    e = get_or_404(db, Expense, expense_id, "Pengeluaran")
    void_record(db, e, user, body.alasan, "expenses")
    db.commit()
    return e
