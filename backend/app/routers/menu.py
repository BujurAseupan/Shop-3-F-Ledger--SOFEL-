from fastapi import APIRouter, HTTPException, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from app import audit
from app.deps import DB, AdminUser, CurrentUser
from app.enums import Role
from app.models import CupType, MenuCategory, MenuItem
from app.schemas import CategoryIn, CategoryOut, MenuItemIn, MenuItemOut, MenuItemUpdate
from app.services.common import get_or_404

router = APIRouter(prefix="/menu", tags=["Menu"])


def _commit_or_409(db, msg: str):
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, msg)


@router.get("/categories", response_model=list[CategoryOut], summary="Daftar kategori menu")
def list_categories(db: DB, _: CurrentUser):
    return db.scalars(select(MenuCategory).order_by(MenuCategory.id)).all()


@router.post("/categories", response_model=CategoryOut, status_code=201, summary="Tambah kategori (admin)")
def create_category(db: DB, admin: AdminUser, body: CategoryIn):
    cat = MenuCategory(nama=body.nama)
    db.add(cat)
    _commit_or_409(db, "Nama kategori sudah ada")
    audit.record(db, user_id=admin.id, aksi="create", tabel="menu_categories", record_id=cat.id,
                 data_baru=audit.snapshot(cat))
    db.commit()
    return cat


@router.get("/items", response_model=list[MenuItemOut], summary="Daftar menu")
def list_items(db: DB, user: CurrentUser, aktif: bool | None = None, category_id: int | None = None):
    """`aktif=true` untuk form input penjualan (hanya menu yang masih dijual).
    Kolom `hpp` hanya diisi untuk admin."""
    q = select(MenuItem).order_by(MenuItem.category_id, MenuItem.id)
    if aktif is not None:
        q = q.where(MenuItem.aktif == aktif)
    if category_id is not None:
        q = q.where(MenuItem.category_id == category_id)
    items = [MenuItemOut.model_validate(i) for i in db.scalars(q)]
    if user.role != Role.admin:
        for i in items:
            i.hpp = None
    return items


def _check_refs(db, category_id, cup_type_id):
    if category_id is not None:
        get_or_404(db, MenuCategory, category_id, "Kategori")
    if cup_type_id is not None:
        get_or_404(db, CupType, cup_type_id, "Jenis cup")


@router.post("/items", response_model=MenuItemOut, status_code=201, summary="Tambah menu (admin)")
def create_item(db: DB, admin: AdminUser, body: MenuItemIn):
    _check_refs(db, body.category_id, body.cup_type_id)
    item = MenuItem(**body.model_dump())
    db.add(item)
    _commit_or_409(db, "Nama menu sudah ada")
    audit.record(db, user_id=admin.id, aksi="create", tabel="menu_items", record_id=item.id,
                 data_baru=audit.snapshot(item))
    db.commit()
    return item


@router.patch("/items/{item_id}", response_model=MenuItemOut, summary="Ubah menu: harga, HPP, nama, aktif (admin)")
def update_item(db: DB, admin: AdminUser, item_id: int, body: MenuItemUpdate):
    """Ubah harga aman: penjualan lama menyimpan harga saat itu. Menu tidak dihapus,
    cukup `aktif=false`."""
    item = get_or_404(db, MenuItem, item_id, "Menu")
    data = body.model_dump(exclude_unset=True)
    _check_refs(db, data.get("category_id"), data.get("cup_type_id"))
    lama = audit.snapshot(item)
    for k, v in data.items():
        setattr(item, k, v)
    _commit_or_409(db, "Nama menu sudah ada")
    audit.record(db, user_id=admin.id, aksi="update", tabel="menu_items", record_id=item.id,
                 data_lama=lama, data_baru=audit.snapshot(item))
    db.commit()
    return item
