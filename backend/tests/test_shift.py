"""Rumus tutup shift dan alur shift (buka → input → tutup)."""

from app.services.shift_calc import hitung_laci_seharusnya, hitung_penjualan_tunai, hitung_selisih

API = "/api/v1"


def test_rumus_murni():
    tunai = hitung_penjualan_tunai(penjualan=120_000, nontunai=30_000)
    assert tunai == 90_000
    laci = hitung_laci_seharusnya(modal_awal=100_000, penjualan_tunai=tunai, jne_tunai=50_000,
                                  setoran_tunai=200_000, pengeluaran_laci=10_000)
    assert laci == 30_000
    assert hitung_selisih(30_000, laci) == 0
    assert hitung_selisih(25_000, laci) == -5_000
    assert hitung_selisih(32_000, laci) == 2_000


def _isi_shift(client, h, menu, modal=100_000):
    r = client.post(f"{API}/shifts", json={"lokasi": "toko", "modal_awal": modal}, headers=h)
    assert r.status_code == 201, r.text
    sid = r.json()["id"]
    r = client.post(f"{API}/shifts/{sid}/sales", headers=h, json={"items": [
        {"menu_item_id": menu["Matcha OG"], "qty": 5},   # 5 × 12.000 = 60.000
        {"menu_item_id": menu["Sie Teh L"], "qty": 12},  # 12 × 5.000 = 60.000
    ]})
    assert r.status_code == 201, r.text
    assert client.post(f"{API}/shifts/{sid}/noncash", headers=h,
                       json={"metode": "qris", "nominal": 30_000}).status_code == 201
    assert client.post(f"{API}/jne/deposits", headers=h,
                       json={"metode": "cash", "nominal": 50_000, "shift_id": sid}).status_code == 201
    assert client.post(f"{API}/expenses", headers=h, json={
        "kategori": "es_batu", "lini": "fnb", "nominal": 10_000, "sumber_dana": "laci", "shift_id": sid,
    }).status_code == 201
    return sid


def test_tutup_shift_tanpa_selisih(client, kary_h, menu):
    sid = _isi_shift(client, kary_h, menu)
    r = client.post(f"{API}/shifts/{sid}/tutup", headers=kary_h,
                    json={"uang_fisik_akhir": 30_000, "setoran_tunai": 200_000})
    assert r.status_code == 200, r.text
    ring = r.json()["ringkasan"]
    assert ring["penjualan"] == 120_000
    assert ring["penjualan_tunai"] == 90_000
    assert ring["jne_tunai"] == 50_000
    assert ring["pengeluaran_laci"] == 10_000
    assert ring["laci_seharusnya"] == 30_000
    assert ring["selisih"] == 0
    assert ring["perlu_alasan"] is False
    assert r.json()["shift"]["status"] == "tutup"


def test_selisih_tidak_memblokir_dan_alasan_menyusul(client, kary_h, menu):
    sid = _isi_shift(client, kary_h, menu)
    r = client.post(f"{API}/shifts/{sid}/tutup", headers=kary_h,
                    json={"uang_fisik_akhir": 25_000, "setoran_tunai": 200_000})
    assert r.status_code == 200
    assert r.json()["ringkasan"]["selisih"] == -5_000
    assert r.json()["ringkasan"]["perlu_alasan"] is True

    r = client.patch(f"{API}/shifts/{sid}/alasan", headers=kary_h,
                     json={"alasan_selisih": "Kembalian salah ke pembeli"})
    assert r.status_code == 200
    r = client.get(f"{API}/shifts/{sid}/ringkasan", headers=kary_h)
    assert r.json()["perlu_alasan"] is False


def test_blind_count_karyawan_tidak_lihat_laci_seharusnya(client, kary_h, admin_h, menu):
    sid = _isi_shift(client, kary_h, menu)
    assert client.get(f"{API}/shifts/{sid}/ringkasan", headers=kary_h).json()["laci_seharusnya"] is None
    # admin melihat posisi laci sebelum setoran: 100.000 + 90.000 + 50.000 − 10.000
    assert client.get(f"{API}/shifts/{sid}/ringkasan", headers=admin_h).json()["laci_seharusnya"] == 230_000


def test_void_hanya_saat_shift_buka(client, kary_h, menu):
    sid = _isi_shift(client, kary_h, menu)
    sales = client.get(f"{API}/shifts/{sid}/sales", headers=kary_h).json()
    r = client.post(f"{API}/sales/{sales[0]['id']}/void", headers=kary_h, json={"alasan": "Salah input"})
    assert r.status_code == 200 and r.json()["status"] == "void"
    assert client.get(f"{API}/shifts/{sid}/ringkasan", headers=kary_h).json()["penjualan"] == 60_000
    # void dua kali ditolak
    assert client.post(f"{API}/sales/{sales[0]['id']}/void", headers=kary_h,
                       json={"alasan": "lagi"}).status_code == 409

    client.post(f"{API}/shifts/{sid}/tutup", headers=kary_h,
                json={"uang_fisik_akhir": 0, "setoran_tunai": 0})
    r = client.post(f"{API}/sales/{sales[1]['id']}/void", headers=kary_h, json={"alasan": "Telat"})
    assert r.status_code == 409
    # input baru ke shift tutup juga ditolak
    r = client.post(f"{API}/shifts/{sid}/sales", headers=kary_h,
                    json={"items": [{"menu_item_id": menu["Americano"], "qty": 1}]})
    assert r.status_code == 409


def test_satu_laci_buka_per_lokasi_dipakai_bersama(client, kary_h, admin_h, menu):
    from tests.conftest import KARYAWAN2, login

    sid = client.post(f"{API}/shifts", json={"lokasi": "toko", "modal_awal": 100_000}, headers=kary_h).json()["id"]
    h2 = login(client, KARYAWAN2)
    # karyawan kedua tidak membuka laci baru di lokasi yang sama...
    r = client.post(f"{API}/shifts", json={"lokasi": "toko"}, headers=h2)
    assert r.status_code == 409 and "sudah dibuka" in r.json()["detail"]
    # ...tapi melihat sesi yang sama dan mencatat ke sana
    assert client.get(f"{API}/shifts/aktif", headers=h2).json()["id"] == sid
    client.post(f"{API}/shifts/{sid}/sales", headers=kary_h, json={"items": [{"menu_item_id": menu["Americano"], "qty": 2}]})
    r = client.post(f"{API}/shifts/{sid}/sales", headers=h2, json={"items": [{"menu_item_id": menu["Americano"], "qty": 3}]})
    assert r.status_code == 201
    # lokasi lain tetap boleh punya laci sendiri
    assert client.post(f"{API}/shifts", json={"lokasi": "cfd"}, headers=h2).status_code == 201
    # rekap per karyawan
    akt = {a["nama"]: a for a in client.get(f"{API}/shifts/{sid}/aktivitas", headers=admin_h).json()}
    assert len(akt) == 2 and sorted(a["cup_terjual"] for a in akt.values()) == [2, 3]
    # siapa pun boleh menutup; selisih untuk laci, bukan per orang
    harga = client.get(f"{API}/menu/items", headers=h2).json()
    americano = next(m["harga"] for m in harga if m["id"] == menu["Americano"])
    r = client.post(f"{API}/shifts/{sid}/tutup", headers=h2,
                    json={"uang_fisik_akhir": 100_000 + 5 * americano, "setoran_tunai": 0})
    assert r.status_code == 200 and r.json()["ringkasan"]["selisih"] == 0
    tgl = r.json()["shift"]["tanggal"]
    rep = client.get(f"{API}/reports/harian", params={"tanggal": tgl}, headers=admin_h).json()
    assert {a["cup_terjual"] for a in rep["aktivitas_karyawan"]} == {2, 3}


def test_void_hanya_oleh_penginput_atau_admin(client, kary_h, menu):
    from tests.conftest import KARYAWAN2, login

    sid = client.post(f"{API}/shifts", json={"lokasi": "toko"}, headers=kary_h).json()["id"]
    sale = client.post(f"{API}/shifts/{sid}/sales", headers=kary_h,
                       json={"items": [{"menu_item_id": menu["Americano"], "qty": 1}]}).json()[0]
    h2 = login(client, KARYAWAN2)
    r = client.post(f"{API}/sales/{sale['id']}/void", headers=h2, json={"alasan": "bukan punya saya"})
    assert r.status_code == 403


def test_stok_cup_otomatis(client, admin_h, kary_h, menu, db):
    from app.models import CupType

    matcha = db.query(CupType).filter_by(nama="Matcha").one().id
    r = client.post(f"{API}/cups/movements", headers=admin_h,
                    json={"cup_type_id": matcha, "jenis": "stok_awal", "qty": 100})
    assert r.status_code == 201
    # karyawan tidak boleh stok_awal, tapi boleh restok
    assert client.post(f"{API}/cups/movements", headers=kary_h,
                       json={"cup_type_id": matcha, "jenis": "stok_awal", "qty": 5}).status_code == 403
    assert client.post(f"{API}/cups/movements", headers=kary_h,
                       json={"cup_type_id": matcha, "jenis": "restok", "qty": 20}).status_code == 201

    def stok():
        rows = client.get(f"{API}/cups/stock", headers=kary_h).json()
        return next(r["stok"] for r in rows if r["cup_type_id"] == matcha)

    assert stok() == 120
    sid = client.post(f"{API}/shifts", json={"lokasi": "toko"}, headers=kary_h).json()["id"]
    sale = client.post(f"{API}/shifts/{sid}/sales", headers=kary_h,
                       json={"items": [{"menu_item_id": menu["Matcha OG"], "qty": 7}]}).json()[0]
    assert stok() == 113
    client.post(f"{API}/sales/{sale['id']}/void", headers=kary_h, json={"alasan": "Salah menu"})
    assert stok() == 120
