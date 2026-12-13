from fastapi import APIRouter, HTTPException, status
from sqlalchemy import select

from app import audit
from app.deps import DB, CurrentUser
from app.enums import CupMovementJenis
from app.models import CupStockMovement, MenuItem, NoncashPayment, Sale, Shift
from app.schemas import NoncashIn, NoncashOut, SaleOut, SalesTallyIn, VoidRequest
from app.services.common import ensure_shift_access, get_open_shift, get_or_404, void_record
from app.services.settings_service import get_int
from app.timeutil import today_local

router = APIRouter(tags=["Penjualan & nontunai"])


def hitung_hpp_satuan(harga: int, hpp_persen: int, hpp_menu: int | None = None) -> int:
    """HPP per cup: nilai HPP menu bila diisi, selain itu hpp_persen × harga (dibulatkan)."""
    if hpp_menu is not None:
        return hpp_menu
    return round(harga * hpp_persen / 100)


@router.post("/shifts/{shift_id}/sales", response_model=list[SaleOut], status_code=201,
             summary="Input tally penjualan (qty per menu) untuk shift")
def add_sales(db: DB, user: CurrentUser, shift_id: int, body: SalesTallyIn):
    """Contoh body: `{"items": [{"menu_item_id": 2, "qty": 5}, {"menu_item_id": 44, "qty": 12}], "metode_bayar": "tunai"}`.

    Penjualan nontunai (qris/gofood/grabfood) otomatis dihitung sebagai uang nontunai, jadi
    tidak perlu dicatat lagi di /noncash (endpoint itu untuk penyesuaian saja).

    Harga dan HPP (HPP menu bila diisi, selain itu hpp_persen) diambil saat ini lalu disimpan sebagai snapshot.
    Stok cup otomatis berkurang (mutasi 'terjual'). Input berulang untuk menu yang sama
    di shift yang sama akan menambah, bukan menimpa.
    """
    shift = get_open_shift(db, shift_id, user)
    hpp_persen = get_int(db, "hpp_persen")
    created: list[Sale] = []
    for line in body.items:
        item = db.get(MenuItem, line.menu_item_id)
        if item is None:
            raise HTTPException(status.HTTP_404_NOT_FOUND, f"Menu id {line.menu_item_id} tidak ditemukan")
        if not item.aktif:
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, f"Menu '{item.nama}' sedang nonaktif")
        hpp = hitung_hpp_satuan(item.harga, hpp_persen, item.hpp)
        sale = Sale(shift_id=shift.id, menu_item_id=item.id, qty=line.qty, harga_satuan=item.harga,
                    hpp_satuan=hpp, subtotal=item.harga * line.qty, created_by=user.id,
                    metode_bayar=line.metode_bayar or body.metode_bayar)
        db.add(sale)
        db.flush()
        if item.cup_type_id:
            db.add(CupStockMovement(cup_type_id=item.cup_type_id, tanggal=shift.tanggal,
                                    jenis=CupMovementJenis.terjual, qty=-line.qty, sale_id=sale.id,
                                    created_by=user.id))
        audit.record(db, user_id=user.id, aksi="create", tabel="sales", record_id=sale.id,
                     data_baru=audit.snapshot(sale))
        created.append(sale)
    db.commit()
    return created


@router.get("/shifts/{shift_id}/sales", response_model=list[SaleOut], summary="Daftar penjualan di shift")
def list_sales(db: DB, user: CurrentUser, shift_id: int, termasuk_void: bool = False):
    shift = get_or_404(db, Shift, shift_id, "Shift")
    ensure_shift_access(shift, user)
    q = select(Sale).where(Sale.shift_id == shift_id).order_by(Sale.id)
    if not termasuk_void:
        q = q.where(Sale.status == "aktif")
    return db.scalars(q).all()


@router.post("/sales/{sale_id}/void", response_model=SaleOut, summary="Void satu baris penjualan")
def void_sale(db: DB, user: CurrentUser, sale_id: int, body: VoidRequest):
    """Stok cup dikembalikan lewat mutasi 'koreksi' baru (mutasi lama tidak dihapus)."""
    sale = get_or_404(db, Sale, sale_id, "Penjualan")
    shift = get_or_404(db, Shift, sale.shift_id, "Shift")
    ensure_shift_access(shift, user)
    void_record(db, sale, user, body.alasan, "sales")
    item = db.get(MenuItem, sale.menu_item_id)
    if item.cup_type_id:
        db.add(CupStockMovement(cup_type_id=item.cup_type_id, tanggal=today_local(),
                                jenis=CupMovementJenis.koreksi, qty=sale.qty, sale_id=sale.id,
                                keterangan=f"Void penjualan #{sale.id}", created_by=user.id))
    db.commit()
    return sale


@router.post("/shifts/{shift_id}/noncash", response_model=NoncashOut, status_code=201,
             summary="Catat pembayaran nontunai (QRIS/GoFood/GrabFood)")
def add_noncash(db: DB, user: CurrentUser, shift_id: int, body: NoncashIn):
    """Penjualan tunai = total penjualan − nontunai, jadi cukup catat yang nontunai."""
    shift = get_open_shift(db, shift_id, user)
    p = NoncashPayment(shift_id=shift.id, metode=body.metode, nominal=body.nominal, created_by=user.id)
    db.add(p)
    db.flush()
    audit.record(db, user_id=user.id, aksi="create", tabel="noncash_payments", record_id=p.id,
                 data_baru=audit.snapshot(p))
    db.commit()
    return p


@router.get("/shifts/{shift_id}/noncash", response_model=list[NoncashOut], summary="Daftar nontunai di shift")
def list_noncash(db: DB, user: CurrentUser, shift_id: int, termasuk_void: bool = False):
    shift = get_or_404(db, Shift, shift_id, "Shift")
    ensure_shift_access(shift, user)
    q = select(NoncashPayment).where(NoncashPayment.shift_id == shift_id).order_by(NoncashPayment.id)
    if not termasuk_void:
        q = q.where(NoncashPayment.status == "aktif")
    return db.scalars(q).all()


@router.post("/noncash/{payment_id}/void", response_model=NoncashOut, summary="Void pembayaran nontunai")
def void_noncash(db: DB, user: CurrentUser, payment_id: int, body: VoidRequest):
    p = get_or_404(db, NoncashPayment, payment_id, "Pembayaran")
    void_record(db, p, user, body.alasan, "noncash_payments")
    db.commit()
    return p
