"""Laba kotor (HPP snapshot), komisi JNE, laporan per lini, kas utama."""

from app.services.reports import hitung_laba_kotor

API = "/api/v1"


def test_rumus_laba_kotor():
    # harga 10.000, HPP 40% = 4.000 → laba 6.000/cup
    assert hitung_laba_kotor([(10_000, 4_000, 3), (5_000, 2_000, 2)]) == 18_000 + 6_000


def _shift_dengan_penjualan(client, h, menu, items):
    sid = client.post(f"{API}/shifts", json={"lokasi": "toko"}, headers=h).json()["id"]
    r = client.post(f"{API}/shifts/{sid}/sales", headers=h, json={"items": items})
    assert r.status_code == 201, r.text
    return sid, r.json()


def test_hpp_40_persen_laba_60_persen(client, kary_h, admin_h, menu):
    _, sales = _shift_dengan_penjualan(client, kary_h, menu, [
        {"menu_item_id": menu["Matcha OG"], "qty": 5},
        {"menu_item_id": menu["Sie Teh L"], "qty": 12},
    ])
    assert sales[0]["hpp_satuan"] == 4_800  # 40% × 12.000
    rep = client.get(f"{API}/reports/harian", params={"tanggal": "2026-12-13"}, headers=admin_h).json()
    # tanggal shift = hari ini di zona toko; ambil laporan dari tanggal shift sebenarnya
    tgl = client.get(f"{API}/shifts", headers=admin_h).json()[0]["tanggal"]
    rep = client.get(f"{API}/reports/harian", params={"tanggal": tgl}, headers=admin_h).json()
    assert rep["fnb"]["penjualan"] == 120_000
    assert rep["fnb"]["hpp"] == 48_000
    assert rep["fnb"]["laba_kotor"] == 72_000
    assert rep["fnb"]["menu_terlaris"][0]["nama"] == "Sie Teh L"
    kat = {k["kategori"]: k for k in rep["fnb"]["per_kategori"]}
    assert kat["Matcha"]["cup"] == 5 and kat["Sie Teh"]["cup"] == 12


def test_perubahan_hpp_tidak_mengubah_transaksi_lama(client, kary_h, admin_h, menu):
    sid, _ = _shift_dengan_penjualan(client, kary_h, menu, [{"menu_item_id": menu["Americano"], "qty": 1}])
    assert client.put(f"{API}/settings/hpp_persen", json={"value": "50"}, headers=admin_h).status_code == 200
    client.post(f"{API}/shifts/{sid}/sales", headers=kary_h,
                json={"items": [{"menu_item_id": menu["Americano"], "qty": 1}]})
    sales = client.get(f"{API}/shifts/{sid}/sales", headers=kary_h).json()
    assert [s["hpp_satuan"] for s in sales] == [4_000, 5_000]


def test_harga_berubah_tidak_mengubah_transaksi_lama(client, kary_h, admin_h, menu):
    sid, _ = _shift_dengan_penjualan(client, kary_h, menu, [{"menu_item_id": menu["Americano"], "qty": 2}])
    client.patch(f"{API}/menu/items/{menu['Americano']}", json={"harga": 12_000}, headers=admin_h)
    sales = client.get(f"{API}/shifts/{sid}/sales", headers=kary_h).json()
    assert sales[0]["subtotal"] == 20_000


def test_laba_per_lini_dan_kewajiban_jne(client, kary_h, admin_h, menu):
    sid, _ = _shift_dengan_penjualan(client, kary_h, menu, [{"menu_item_id": menu["Pure Matcha"], "qty": 10}])
    client.post(f"{API}/jne/deposits", headers=kary_h, json={"metode": "cash", "nominal": 50_000, "shift_id": sid})
    client.post(f"{API}/jne/deposits", headers=kary_h, json={"metode": "qris", "nominal": 25_000})
    client.post(f"{API}/expenses", headers=kary_h, json={
        "kategori": "galon", "nominal": 6_000, "sumber_dana": "laci", "shift_id": sid})
    client.post(f"{API}/expenses", headers=admin_h, json={
        "kategori": "gaji", "lini": "umum", "nominal": 20_000, "sumber_dana": "kas_utama"})
    # karyawan tidak boleh pengeluaran kas utama
    assert client.post(f"{API}/expenses", headers=kary_h, json={
        "kategori": "bahan_baku", "nominal": 1_000, "sumber_dana": "kas_utama"}).status_code == 403
    client.post(f"{API}/jne/remittances", headers=admin_h, json={"nominal": 15_000, "bukti": "TRF-001"})

    tgl = client.get(f"{API}/shifts/{sid}", headers=kary_h).json()["tanggal"]
    rep = client.get(f"{API}/reports/harian", params={"tanggal": tgl}, headers=admin_h).json()
    lini = rep["laba_per_lini"]
    # galon = belanja bahan, sudah terwakili HPP → tidak mengurangi laba lagi
    assert lini["fnb"] == {"laba_kotor": 60_000, "pengeluaran": 0, "laba": 60_000}
    assert rep["pengeluaran"]["belanja_bahan"] == 6_000
    assert lini["ekspedisi"] == {"komisi": 15_000, "pengeluaran": 0, "laba": 15_000}  # 20% × 75.000
    assert lini["umum"] == {"pengeluaran": 20_000}
    assert lini["laba_bersih"] == 60_000 + 15_000 - 20_000

    kw = client.get(f"{API}/jne/kewajiban", headers=admin_h).json()
    assert kw == {"uang_masuk": 75_000, "komisi_toko": 15_000, "titipan_jne": 60_000,
                  "sudah_disetor": 15_000, "sisa_kewajiban": 45_000}

    # tutup shift: laci = 0 + 100.000 + 50.000 − 6.000 − setoran 140.000 = 4.000
    r = client.post(f"{API}/shifts/{sid}/tutup", headers=kary_h,
                    json={"uang_fisik_akhir": 4_000, "setoran_tunai": 140_000})
    assert r.json()["ringkasan"]["selisih"] == 0
    kas = client.get(f"{API}/reports/kas-utama", headers=admin_h).json()
    assert kas["masuk"] == {"setoran_tunai_shift": 140_000, "nontunai_fnb": 0, "jne_qris": 25_000, "total": 165_000}
    assert kas["keluar"]["total"] == 20_000 + 15_000
    assert kas["saldo"] == 130_000
