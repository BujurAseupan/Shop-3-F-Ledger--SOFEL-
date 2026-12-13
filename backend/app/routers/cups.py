from fastapi import APIRouter, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError

from app import audit
from app.deps import DB, AdminUser, CurrentUser
from app.enums import CupMovementJenis, Role
from app.models import CupStockMovement, CupType
from app.schemas import CupMovementIn, CupMovementOut, CupStockOut, CupTypeIn, CupTypeOut
from app.services.common import get_or_404
from app.timeutil import today_local

router = APIRouter(prefix="/cups", tags=["Stok cup"])


@router.get("/types", response_model=list[CupTypeOut], summary="Daftar jenis cup")
def list_types(db: DB, _: CurrentUser):
    return db.scalars(select(CupType).order_by(CupType.id)).all()


@router.post("/types", response_model=CupTypeOut, status_code=201, summary="Tambah jenis cup (admin)")
def create_type(db: DB, admin: AdminUser, body: CupTypeIn):
    ct = CupType(nama=body.nama)
    db.add(ct)
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, "Jenis cup sudah ada")
    audit.record(db, user_id=admin.id, aksi="create", tabel="cup_types", record_id=ct.id,
                 data_baru=audit.snapshot(ct))
    db.commit()
    return ct


def current_stock(db) -> list[CupStockOut]:
    rows = db.execute(
        select(CupType.id, CupType.nama, func.coalesce(func.sum(CupStockMovement.qty), 0))
        .outerjoin(CupStockMovement, CupStockMovement.cup_type_id == CupType.id)
        .group_by(CupType.id, CupType.nama)
        .order_by(CupType.id)
    ).all()
    return [CupStockOut(cup_type_id=i, nama=n, stok=int(s)) for i, n, s in rows]


@router.get("/stock", response_model=list[CupStockOut], summary="Stok cup saat ini per jenis")
def stock(db: DB, _: CurrentUser):
    """Stok = Σ mutasi (stok_awal + restok − terjual ± koreksi)."""
    return current_stock(db)


@router.get("/movements", response_model=list[CupMovementOut], summary="Riwayat mutasi stok cup")
def list_movements(db: DB, _: CurrentUser, cup_type_id: int | None = None,
                   limit: int = Query(100, le=500), offset: int = 0):
    q = select(CupStockMovement).order_by(CupStockMovement.id.desc())
    if cup_type_id:
        q = q.where(CupStockMovement.cup_type_id == cup_type_id)
    return db.scalars(q.limit(limit).offset(offset)).all()


@router.post("/movements", response_model=CupMovementOut, status_code=201,
             summary="Catat stok awal / restok / koreksi")
def create_movement(db: DB, user: CurrentUser, body: CupMovementIn):
    """`restok` boleh oleh karyawan (qty > 0). `stok_awal` dan `koreksi` hanya admin.
    Koreksi stok dicatat sebagai mutasi baru (bukan mengedit), misal hasil opname."""
    if body.jenis == CupMovementJenis.terjual:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "'terjual' dibuat otomatis dari penjualan")
    if body.jenis in (CupMovementJenis.stok_awal, CupMovementJenis.restok) and body.qty <= 0:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "qty harus > 0")
    if body.jenis == CupMovementJenis.koreksi and body.qty == 0:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "qty koreksi tidak boleh 0")
    if body.jenis != CupMovementJenis.restok and user.role != Role.admin:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Hanya admin yang bisa mencatat stok awal/koreksi")
    get_or_404(db, CupType, body.cup_type_id, "Jenis cup")
    mv = CupStockMovement(cup_type_id=body.cup_type_id, jenis=body.jenis, qty=body.qty,
                          tanggal=body.tanggal or today_local(), keterangan=body.keterangan,
                          created_by=user.id)
    db.add(mv)
    db.flush()
    audit.record(db, user_id=user.id, aksi="create", tabel="cup_stock_movements", record_id=mv.id,
                 data_baru=audit.snapshot(mv))
    db.commit()
    return mv
