from fastapi import APIRouter, HTTPException, status

from app import audit
from app.deps import DB, AdminUser, CurrentUser
from app.schemas import SettingItem, SettingUpdate
from app.services import settings_service as svc

router = APIRouter(prefix="/settings", tags=["Pengaturan"])


@router.get("", response_model=list[SettingItem], summary="Semua pengaturan global")
def list_settings(db: DB, _: CurrentUser):
    return [SettingItem(key=k, value=v, keterangan=svc.DESCRIPTIONS[k]) for k, v in svc.get_all(db).items()]


@router.put("/{key}", response_model=SettingItem, summary="Ubah satu pengaturan (admin)")
def update_setting(db: DB, admin: AdminUser, key: str, body: SettingUpdate):
    """Contoh: `hpp_persen` = 40, `komisi_jne_persen` = 20, `jam_akses_mulai` = 06:00.
    Perubahan persen hanya berlaku untuk transaksi baru (transaksi lama menyimpan snapshot)."""
    try:
        old, new = svc.set_value(db, key, body.value)
    except (ValueError, KeyError) as e:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, str(e))
    audit.record(db, user_id=admin.id, aksi="update", tabel="settings", record_id=key,
                 data_lama={"value": old}, data_baru={"value": new})
    db.commit()
    return SettingItem(key=key, value=new, keterangan=svc.DESCRIPTIONS[key])
