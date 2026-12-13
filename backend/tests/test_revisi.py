"""HPP per menu, laba tanpa biaya ganda, batas nominal, buka ulang shift, impor HPP."""

from sqlalchemy import select

from app.models import AuditLog, MenuItem
from scripts import impor_hpp

API = "/api/v1"


def _tgl(client, h):
    return client.get(f"{API}/shifts", headers=h).json()[0]["tanggal"]


def test_hpp_menu_dipakai_bila_ada_selain_itu_persen(client, kary_h, admin_h, menu):
    r = client.patch(f"{API}/menu/items/{menu['Matcha OG']}", json={"hpp": 7_100}, headers=admin_h)
    assert r.status_code == 200 and r.json()["hpp"] == 7_100
    sid = client.post(f"{API}/shifts", json={"lokasi": "toko"}, headers=kary_h).json()["id"]
    sales = client.post(f"{API}/shifts/{sid}/sales", headers=kary_h, json={"items": [
        {"menu_item_id": menu["Matcha OG"], "qty": 2}, {"menu_item_id": menu["Sie Teh L"], "qty": 1}]}).json()
    assert sales[0]["hpp_satuan"] == 7_100          # dari data resep
    assert sales[1]["hpp_satuan"] == 2_000          # 40% × 5.000
    # karyawan tidak melihat HPP menu, admin melihat
    k = {m["id"]: m for m in client.get(f"{API}/menu/items", headers=kary_h).json()}
    a = {m["id"]: m for m in client.get(f"{API}/menu/items", headers=admin_h).json()}
    assert k[menu["Matcha OG"]]["hpp"] is None and a[menu["Matcha OG"]]["hpp"] == 7_100
    # kembali ke persen
    client.patch(f"{API}/menu/items/{menu['Matcha OG']}", json={"hpp": None}, headers=admin_h)
    s2 = client.post(f"{API}/shifts/{sid}/sales", headers=kary_h,
                     json={"items": [{"menu_item_id": menu["Matcha OG"], "qty": 1}]}).json()
    assert s2[0]["hpp_satuan"] == 4_800


def test_belanja_bahan_tidak_mengurangi_laba_dua_kali(client, kary_h, admin_h, menu):
    sid = client.post(f"{API}/shifts", json={"lokasi": "toko"}, headers=kary_h).json()["id"]
    client.post(f"{API}/shifts/{sid}/sales", headers=kary_h,
                json={"items": [{"menu_item_id": menu["Matcha OG"], "qty": 10}]})  # 120.000, HPP 48.000
    for kat, nom in (("bahan_baku", 30_000), ("es_batu", 10_000), ("operasional", 5_000)):
        r = client.post(f"{API}/expenses", headers=kary_h, json={
            "kategori": kat, "lini": "fnb", "nominal": nom, "sumber_dana": "laci", "shift_id": sid})
        assert r.status_code == 201, r.text
    rep = client.get(f"{API}/reports/harian", params={"tanggal": _tgl(client, admin_h)}, headers=admin_h).json()
    assert rep["fnb"]["laba_kotor"] == 72_000
    assert rep["pengeluaran"]["total"] == 45_000
    assert rep["pengeluaran"]["belanja_bahan"] == 40_000
    assert rep["pengeluaran"]["biaya_operasional"] == 5_000
    assert rep["laba_per_lini"]["fnb"] == {"laba_kotor": 72_000, "pengeluaran": 5_000, "laba": 67_000}


def test_batas_atas_nominal(client, kary_h, admin_h, menu):
    r = client.post(f"{API}/shifts", json={"lokasi": "toko", "modal_awal": 1_000_000_000}, headers=kary_h)
    assert r.status_code == 422
    sid = client.post(f"{API}/shifts", json={"lokasi": "toko"}, headers=kary_h).json()["id"]
    r = client.post(f"{API}/shifts/{sid}/noncash", headers=kary_h, json={"metode": "qris", "nominal": 100_000_001})
    assert r.status_code == 422
    r = client.post(f"{API}/shifts/{sid}/tutup", headers=kary_h,
                    json={"uang_fisik_akhir": 10**12, "setoran_tunai": 0})
    assert r.status_code == 422
    r = client.patch(f"{API}/menu/items/{menu['Matcha OG']}", json={"harga": 10**10}, headers=admin_h)
    assert r.status_code == 422


def test_admin_buka_ulang_shift_untuk_koreksi(client, kary_h, admin_h, menu, db):
    sid = client.post(f"{API}/shifts", json={"lokasi": "toko", "modal_awal": 100_000}, headers=kary_h).json()["id"]
    sale = client.post(f"{API}/shifts/{sid}/sales", headers=kary_h,
                       json={"items": [{"menu_item_id": menu["Matcha OG"], "qty": 50}]}).json()[0]  # salah ketik
    r = client.post(f"{API}/shifts/{sid}/tutup", headers=kary_h, json={"uang_fisik_akhir": 160_000, "setoran_tunai": 0})
    assert r.json()["ringkasan"]["selisih"] == 160_000 - 700_000
    # karyawan tidak boleh, alasan wajib
    assert client.post(f"{API}/shifts/{sid}/buka-ulang", headers=kary_h, json={"alasan": "salah ketik"}).status_code == 403
    assert client.post(f"{API}/shifts/{sid}/buka-ulang", headers=admin_h, json={"alasan": ""}).status_code == 422
    r = client.post(f"{API}/shifts/{sid}/buka-ulang", headers=admin_h, json={"alasan": "qty salah ketik 50, harusnya 5"})
    assert r.status_code == 200 and r.json()["status"] == "buka" and r.json()["selisih"] is None
    # koreksi lalu tutup ulang
    assert client.post(f"{API}/sales/{sale['id']}/void", headers=admin_h, json={"alasan": "salah ketik"}).status_code == 200
    client.post(f"{API}/shifts/{sid}/sales", headers=admin_h, json={"items": [{"menu_item_id": menu["Matcha OG"], "qty": 5}]})
    r = client.post(f"{API}/shifts/{sid}/tutup", headers=admin_h, json={"uang_fisik_akhir": 160_000, "setoran_tunai": 0})
    assert r.json()["ringkasan"]["selisih"] == 0
    log = db.scalar(select(AuditLog).where(AuditLog.aksi == "buka_ulang_shift"))
    assert "harusnya 5" in log.data_baru
    assert client.get(f"{API}/audit-logs/verify", headers=admin_h).json()["valid"]


def test_skrip_impor_hpp(db, tmp_path, monkeypatch, capsys):
    csv = tmp_path / "hpp_per_menu.csv"
    csv.write_text("﻿nama_menu_sistem;harga_jual;hpp_per_cup;sumber_hpp\n"
                   "Matcha OG;12000;7100;mitra\nPure Matcha;10000;4000;asumsi_40\n"
                   "Menu Gaib;1;1;mitra\n", encoding="utf-8")
    monkeypatch.setattr(impor_hpp, "SessionLocal", lambda: _NoClose(db))
    assert impor_hpp.main([str(csv)]) == 0  # pratinjau
    og = db.scalar(select(MenuItem).where(MenuItem.nama == "Matcha OG"))
    assert og.hpp is None
    assert impor_hpp.main([str(csv), "--simpan"]) == 0
    db.refresh(og)
    assert og.hpp == 7_100
    assert db.scalar(select(MenuItem).where(MenuItem.nama == "Pure Matcha")).hpp is None
    assert "Menu Gaib" in capsys.readouterr().out


class _NoClose:
    def __init__(self, db):
        self.db = db

    def __enter__(self):
        return self.db

    def __exit__(self, *a):
        return False


def test_cara_bayar_per_penjualan_masuk_nontunai_dan_laporan(client, kary_h, admin_h, menu):
    sid = client.post(f"{API}/shifts", json={"lokasi": "toko", "modal_awal": 50_000}, headers=kary_h).json()["id"]
    r = client.post(f"{API}/shifts/{sid}/sales", headers=kary_h, json={
        "metode_bayar": "qris", "items": [{"menu_item_id": menu["Matcha OG"], "qty": 2},
                                          {"menu_item_id": menu["Sie Teh L"], "qty": 1, "metode_bayar": "tunai"}]})
    assert [s["metode_bayar"] for s in r.json()] == ["qris", "tunai"]
    client.post(f"{API}/shifts/{sid}/sales", headers=kary_h,
                json={"items": [{"menu_item_id": menu["Americano"], "qty": 1}]})  # default tunai
    ring = client.get(f"{API}/shifts/{sid}/ringkasan", headers=admin_h).json()
    assert ring["nontunai"] == 24_000
    assert ring["penjualan_tunai"] == ring["penjualan"] - 24_000
    assert ring["laci_seharusnya"] == 50_000 + ring["penjualan_tunai"]
    rep = client.get(f"{API}/reports/harian", params={"tanggal": _tgl(client, admin_h)}, headers=admin_h).json()
    assert rep["fnb"]["nontunai_per_metode"] == {"qris": 24_000}
    assert rep["fnb"]["penjualan_per_metode"]["qris"] == 24_000
    assert client.post(f"{API}/shifts/{sid}/sales", headers=kary_h, json={
        "metode_bayar": "dana", "items": [{"menu_item_id": menu["Americano"], "qty": 1}]}).status_code == 422
