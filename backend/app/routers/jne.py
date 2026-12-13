from datetime import date

from fastapi import APIRouter, HTTPException, Query, status
from sqlalchemy import select

from app import audit
from app.deps import DB, AdminUser, CurrentUser
from app.enums import DepositMetode, Role
from app.models import ExpeditionDeposit, JneRemittance
from app.schemas import DepositIn, DepositOut, JneKewajiban, RemittanceIn, RemittanceOut, VoidRequest
from app.services.common import get_open_shift, get_or_404, void_record
from app.services.reports import jne_kewajiban
from app.services.settings_service import get_int
from app.timeutil import today_local

router = APIRouter(prefix="/jne", tags=["Ekspedisi JNE"])


def hitung_komisi(nominal: int, persen: int) -> int:
    return round(nominal * persen / 100)


@router.post("/deposits", response_model=DepositOut, status_code=201, summary="Catat uang ekspedisi JNE masuk")
def create_deposit(db: DB, user: CurrentUser, body: DepositIn):
    """Komisi toko (default 20%) disimpan sebagai snapshot. Metode `cash` masuk laci,
    jadi wajib `shift_id` dari shift yang masih buka."""
    shift = None
    if body.metode == DepositMetode.cash:
        if body.shift_id is None:
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "shift_id wajib untuk uang JNE tunai")
        shift = get_open_shift(db, body.shift_id, user)
    elif body.shift_id is not None:
        shift = get_open_shift(db, body.shift_id, user)
    persen = get_int(db, "komisi_jne_persen")
    d = ExpeditionDeposit(
        shift_id=shift.id if shift else None,
        tanggal=body.tanggal or (shift.tanggal if shift else today_local()),
        ekspedisi="JNE", metode=body.metode, nominal=body.nominal,
        komisi_persen=persen, komisi=hitung_komisi(body.nominal, persen), created_by=user.id,
    )
    db.add(d)
    db.flush()
    audit.record(db, user_id=user.id, aksi="create", tabel="expedition_deposits", record_id=d.id,
                 data_baru=audit.snapshot(d))
    db.commit()
    return d


@router.get("/deposits", response_model=list[DepositOut], summary="Daftar uang JNE masuk")
def list_deposits(db: DB, user: CurrentUser, mulai: date | None = None, selesai: date | None = None,
                  shift_id: int | None = None, termasuk_void: bool = False,
                  limit: int = Query(100, le=500), offset: int = 0):
    q = select(ExpeditionDeposit).order_by(ExpeditionDeposit.tanggal.desc(), ExpeditionDeposit.id.desc())
    if user.role != Role.admin:
        q = q.where(ExpeditionDeposit.created_by == user.id)
    if mulai:
        q = q.where(ExpeditionDeposit.tanggal >= mulai)
    if selesai:
        q = q.where(ExpeditionDeposit.tanggal <= selesai)
    if shift_id:
        q = q.where(ExpeditionDeposit.shift_id == shift_id)
    if not termasuk_void:
        q = q.where(ExpeditionDeposit.status == "aktif")
    return db.scalars(q.limit(limit).offset(offset)).all()


@router.post("/deposits/{deposit_id}/void", response_model=DepositOut, summary="Void uang JNE masuk")
def void_deposit(db: DB, user: CurrentUser, deposit_id: int, body: VoidRequest):
    d = get_or_404(db, ExpeditionDeposit, deposit_id, "Setoran JNE")
    void_record(db, d, user, body.alasan, "expedition_deposits")
    db.commit()
    return d


@router.post("/remittances", response_model=RemittanceOut, status_code=201,
             summary="Catat setoran titipan ke JNE (admin)")
def create_remittance(db: DB, admin: AdminUser, body: RemittanceIn):
    r = JneRemittance(tanggal=body.tanggal or today_local(), nominal=body.nominal, bukti=body.bukti,
                      created_by=admin.id)
    db.add(r)
    db.flush()
    audit.record(db, user_id=admin.id, aksi="create", tabel="jne_remittances", record_id=r.id,
                 data_baru=audit.snapshot(r))
    db.commit()
    return r


@router.get("/remittances", response_model=list[RemittanceOut], summary="Daftar setoran ke JNE (admin)")
def list_remittances(db: DB, _: AdminUser, mulai: date | None = None, selesai: date | None = None,
                     termasuk_void: bool = False):
    q = select(JneRemittance).order_by(JneRemittance.tanggal.desc(), JneRemittance.id.desc())
    if mulai:
        q = q.where(JneRemittance.tanggal >= mulai)
    if selesai:
        q = q.where(JneRemittance.tanggal <= selesai)
    if not termasuk_void:
        q = q.where(JneRemittance.status == "aktif")
    return db.scalars(q).all()


@router.post("/remittances/{remittance_id}/void", response_model=RemittanceOut,
             summary="Void setoran ke JNE (admin)")
def void_remittance(db: DB, admin: AdminUser, remittance_id: int, body: VoidRequest):
    r = get_or_404(db, JneRemittance, remittance_id, "Setoran ke JNE")
    void_record(db, r, admin, body.alasan, "jne_remittances")
    db.commit()
    return r


@router.get("/kewajiban", response_model=JneKewajiban, summary="Sisa kewajiban titipan ke JNE (admin)")
def kewajiban(db: DB, _: AdminUser, sampai: date | None = None):
    """sisa = Σ(uang JNE masuk − komisi) − Σ setoran ke JNE, sampai tanggal tertentu (default semua)."""
    return jne_kewajiban(db, sampai)
