"""Reset data uji: transaksi hilang, master tetap; --all mengosongkan semua."""

from sqlalchemy import func, select

from app import audit
from app.models import AuditLog, MenuItem, Sale, Shift, User
from app.reset import reset

API = "/api/v1"


def _isi_transaksi(client, kary_h, menu):
    sid = client.post(f"{API}/shifts", json={"lokasi": "toko", "modal_awal": 50_000}, headers=kary_h).json()["id"]
    client.post(f"{API}/shifts/{sid}/sales", headers=kary_h,
                json={"items": [{"menu_item_id": menu["Matcha OG"], "qty": 2}]})


def test_reset_hapus_transaksi_akun_dan_menu_tetap(client, db, kary_h, menu):
    _isi_transaksi(client, kary_h, menu)
    users, items = db.scalar(select(func.count(User.id))), db.scalar(select(func.count(MenuItem.id)))
    jumlah = reset(db)
    assert jumlah["sales"] == 1 and jumlah["shifts"] == 1
    assert db.scalar(select(func.count(Sale.id))) == 0 and db.scalar(select(func.count(Shift.id))) == 0
    assert db.scalar(select(func.count(User.id))) == users
    assert db.scalar(select(func.count(MenuItem.id))) == items
    log = db.scalars(select(AuditLog)).all()
    assert [a.aksi for a in log] == ["reset_data"]
    assert audit.verify_chain(db)["valid"]
    # sistem tetap bisa dipakai setelah reset
    _isi_transaksi(client, kary_h, menu)
    assert db.scalar(select(func.count(Sale.id))) == 1


def test_reset_semua_mengosongkan_master(db, menu):
    reset(db, semua=True)
    assert db.scalar(select(func.count(User.id))) == 0
    assert db.scalar(select(func.count(MenuItem.id))) == 0


def test_cli_reset_minta_kata_kunci_dan_tolak_produksi(monkeypatch, capsys):
    import app.reset as r
    from app.config import get_settings
    monkeypatch.setenv("SOFEL_ENV", "production")
    # Di luar mode dev JWT secret wajib diganti; jangan bergantung pada isi backend/.env
    monkeypatch.setenv("SOFEL_JWT_SECRET", "uji-" + "x" * 40)
    get_settings.cache_clear()
    try:
        assert r.main(["--konfirmasi", "HAPUS"]) == 2
        assert "Ditolak" in capsys.readouterr().out
    finally:
        monkeypatch.delenv("SOFEL_ENV")
        get_settings.cache_clear()
