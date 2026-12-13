"""Uji end-to-end lewat HTTP terhadap server SOFEL yang sedang berjalan (lokal atau Render).

    python scripts/e2e_test.py --base http://localhost:8000 --admin admin --password <pw> [--out hasil.md]

Membuat dua akun karyawan baru (nama unik), lalu menjalankan skenario lengkap:
login & role, jam akses, master menu, stok cup, shift (buka → input → tutup),
rumus selisih, void, JNE, kas utama, laporan, dan verifikasi audit log.
Data uji tetap tersimpan (sesuai aturan tanpa hapus); jalankan di database demo/uji.
"""

import argparse
import os
import sys
import time
from datetime import datetime

import httpx

RESULTS: list[tuple[str, str, bool, str]] = []


def check(group: str, name: str, cond: bool, detail: str = ""):
    RESULTS.append((group, name, bool(cond), detail))
    print(("  PASS " if cond else "  FAIL ") + f"[{group}] {name}" + (f" — {detail}" if detail and not cond else ""))


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    ap = argparse.ArgumentParser()
    ap.add_argument("--base", default="http://localhost:8000")
    ap.add_argument("--admin", default="admin")
    ap.add_argument("--password", default=None,
                    help="Password admin; default diambil dari SOFEL_ADMIN_PASSWORD di backend/.env")
    ap.add_argument("--out", default=None, help="Tulis hasil sebagai tabel Markdown")
    a = ap.parse_args()
    if not a.password:
        from dotenv import dotenv_values
        a.password = os.environ.get("SOFEL_ADMIN_PASSWORD") or dotenv_values(".env").get("SOFEL_ADMIN_PASSWORD")
        if not a.password:
            raise SystemExit("Isi --password atau SOFEL_ADMIN_PASSWORD di backend/.env")

    c = httpx.Client(base_url=a.base.rstrip("/") + "/api/v1", timeout=60)
    sfx = str(int(time.time()))[-6:]
    t0 = time.time()

    def login(u, p):
        return c.post("/auth/login", data={"username": u, "password": p})

    def H(tok):
        return {"Authorization": f"Bearer {tok}"}

    # ---------- 1. Auth & role ----------
    g = "Autentikasi & otorisasi"
    r = httpx.get(a.base.rstrip("/") + "/health", timeout=60)
    check(g, "Server hidup (GET /health)", r.status_code == 200)
    r = login(a.admin, a.password)
    check(g, "Login admin dengan password benar", r.status_code == 200 and r.json()["role"] == "admin")
    A = H(r.json()["access_token"])
    check(g, "Login dengan password salah ditolak (401)", login(a.admin, "salah-total").status_code == 401)
    check(g, "Akses tanpa token ditolak (401)", c.get("/auth/me").status_code == 401)
    check(g, "Token palsu ditolak (401)", c.get("/auth/me", headers=H("x.y.z")).status_code == 401)

    k1, k2 = f"e2e_kar1_{sfx}", f"e2e_kar2_{sfx}"
    pw = "rahasia123"
    for u in (k1, k2):
        r = c.post("/users", headers=A, json={"nama": u, "username": u, "password": pw, "role": "karyawan"})
        check(g, f"Admin membuat akun karyawan {u}", r.status_code == 201, r.text)
    check(g, "Password pendek (< 8) ditolak validasi (422)",
          c.post("/users", headers=A, json={"nama": "x", "username": f"x{sfx}", "password": "123"}).status_code == 422)
    K1 = H(login(k1, pw).json()["access_token"])
    K2 = H(login(k2, pw).json()["access_token"])
    for path in ("/users", "/reports/harian", "/audit-logs/verify", "/jne/kewajiban"):
        check(g, f"Karyawan ditolak di endpoint admin {path} (403)", c.get(path, headers=K1).status_code == 403)
    check(g, "Karyawan tidak bisa ubah pengaturan (403)",
          c.put("/settings/hpp_persen", headers=K1, json={"value": "10"}).status_code == 403)

    # ---------- 2. Jam akses ----------
    g = "Jam akses karyawan"
    sett = {s["key"]: s["value"] for s in c.get("/settings", headers=A).json()}
    now = datetime.now()
    jam_lain = f"{(now.hour + 2) % 24:02d}:00", f"{(now.hour + 3) % 24:02d}:00"
    c.put("/settings/jam_akses_mulai", headers=A, json={"value": jam_lain[0]})
    c.put("/settings/jam_akses_selesai", headers=A, json={"value": jam_lain[1]})
    # Catatan: server memakai zona Asia/Jakarta; uji ini mengasumsikan mesin penguji juga WIB.
    check(g, "Login karyawan di luar jam akses ditolak (403)", login(k1, pw).status_code == 403)
    check(g, "Token karyawan yang sudah ada ikut ditolak di luar jam (403)", c.get("/auth/me", headers=K1).status_code == 403)
    check(g, "Admin tetap bisa masuk di luar jam akses", login(a.admin, a.password).status_code == 200)
    c.put("/settings/jam_akses_mulai", headers=A, json={"value": sett["jam_akses_mulai"]})
    c.put("/settings/jam_akses_selesai", headers=A, json={"value": sett["jam_akses_selesai"]})
    check(g, "Setelah jam akses dikembalikan, karyawan bisa masuk lagi", c.get("/auth/me", headers=K1).status_code == 200)

    # ---------- 3. Menu ----------
    g = "Master menu"
    items = c.get("/menu/items", headers=K1, params={"aktif": "true"}).json()
    check(g, "Daftar menu aktif tersedia (hasil seed)", len(items) >= 45, f"{len(items)} menu")
    menu = {m["nama"]: m for m in items}
    cats = {x["nama"]: x["id"] for x in c.get("/menu/categories", headers=K1).json()}
    cups = {x["nama"]: x["id"] for x in c.get("/cups/types", headers=K1).json()}
    r = c.post("/menu/items", headers=A, json={"category_id": cats["Matcha"], "cup_type_id": cups["Matcha"],
                                              "nama": f"Matcha Uji {sfx}", "harga": 20000})
    check(g, "Admin menambah menu baru", r.status_code == 201, r.text)
    uji_id = r.json()["id"]
    check(g, "Nama menu duplikat ditolak (409)", c.post("/menu/items", headers=A, json={
        "category_id": cats["Matcha"], "nama": f"Matcha Uji {sfx}", "harga": 1}).status_code == 409)
    check(g, "Harga 0 ditolak validasi (422)", c.post("/menu/items", headers=A, json={
        "category_id": cats["Matcha"], "nama": f"Gratis {sfx}", "harga": 0}).status_code == 422)

    # ---------- 4. Stok cup ----------
    g = "Stok cup"

    def stok(nama):
        return next(x["stok"] for x in c.get("/cups/stock", headers=A).json() if x["nama"] == nama)

    s0 = stok("Matcha")
    check(g, "Admin mencatat stok awal", c.post("/cups/movements", headers=A, json={
        "cup_type_id": cups["Matcha"], "jenis": "stok_awal", "qty": 100}).status_code == 201)
    check(g, "Karyawan mencatat restok", c.post("/cups/movements", headers=K1, json={
        "cup_type_id": cups["Matcha"], "jenis": "restok", "qty": 20}).status_code == 201)
    check(g, "Karyawan tidak boleh koreksi stok (403)", c.post("/cups/movements", headers=K1, json={
        "cup_type_id": cups["Matcha"], "jenis": "koreksi", "qty": -5}).status_code == 403)
    check(g, "Mutasi 'terjual' manual ditolak (422)", c.post("/cups/movements", headers=A, json={
        "cup_type_id": cups["Matcha"], "jenis": "terjual", "qty": -1}).status_code == 422)
    check(g, "Stok = stok awal + restok", stok("Matcha") == s0 + 120, f"{stok('Matcha')} vs {s0 + 120}")

    # ---------- 5. Shift & penjualan ----------
    g = "Shift, penjualan, tutup shift"
    # pastikan tidak ada shift buka yang tersisa di lokasi uji dari run sebelumnya
    for s in c.get("/shifts", headers=A, params={"status": "buka"}).json():
        c.post(f"/shifts/{s['id']}/tutup", headers=A, json={"uang_fisik_akhir": 0, "setoran_tunai": 0,
                                                            "alasan_selisih": "Ditutup otomatis oleh skrip uji"})
    r = c.post("/shifts", headers=K1, json={"lokasi": "toko", "modal_awal": 100_000})
    check(g, "Karyawan membuka shift dengan modal Rp100.000", r.status_code == 201, r.text)
    sid = r.json()["id"]
    check(g, "Laci kedua di lokasi yang sama ditolak (409)",
          c.post("/shifts", headers=K2, json={"lokasi": "toko"}).status_code == 409)
    check(g, "Karyawan kedua melihat laci hari ini yang sama (laci bersama)",
          c.get("/shifts/aktif", headers=K2).json()["id"] == sid)

    r = c.post(f"/shifts/{sid}/sales", headers=K1, json={"items": [
        {"menu_item_id": menu["Matcha OG"]["id"], "qty": 5},
        {"menu_item_id": menu["Sie Teh L"]["id"], "qty": 12},
        {"menu_item_id": uji_id, "qty": 1},
    ]})
    check(g, "Input tally 3 menu sekaligus", r.status_code == 201 and len(r.json()) == 3, r.text)
    sales = r.json()
    check(g, "Subtotal dihitung server (5 × Rp12.000 = Rp60.000)", sales[0]["subtotal"] == 60_000)
    check(g, "HPP snapshot 40% (Rp4.800 untuk harga Rp12.000)", sales[0]["hpp_satuan"] == 4_800)
    check(g, "Stok cup Matcha berkurang otomatis (5 + 1)", stok("Matcha") == s0 + 114)
    r = c.post(f"/shifts/{sid}/sales", headers=K2, json={"items": [{"menu_item_id": uji_id, "qty": 1}]})
    check(g, "Karyawan kedua mencatat ke laci yang sama", r.status_code == 201, r.text)
    k2_sale = r.json()[0]["id"]
    check(g, "Karyawan pertama tidak bisa void input karyawan kedua (403)",
          c.post(f"/sales/{k2_sale}/void", headers=K1, json={"alasan": "bukan input saya"}).status_code == 403)
    akt = c.get(f"/shifts/{sid}/aktivitas", headers=A).json()
    check(g, "Rekap aktivitas memisahkan input per karyawan", len(akt) == 2, akt)
    check(g, "Karyawan kedua void input sendiri", c.post(f"/sales/{k2_sale}/void", headers=K2,
                                                       json={"alasan": "uji laci bersama"}).status_code == 200)

    r = c.post(f"/sales/{sales[2]['id']}/void", headers=K1, json={"alasan": "Salah pilih menu"})
    check(g, "Void penjualan dengan alasan", r.status_code == 200 and r.json()["status"] == "void")
    check(g, "Void tanpa alasan ditolak (422)",
          c.post(f"/sales/{sales[1]['id']}/void", headers=K1, json={"alasan": ""}).status_code == 422)
    check(g, "Stok cup kembali setelah void", stok("Matcha") == s0 + 115)

    check(g, "Catat QRIS Rp30.000", c.post(f"/shifts/{sid}/noncash", headers=K1,
                                           json={"metode": "qris", "nominal": 30_000}).status_code == 201)
    nt0 = c.get(f"/shifts/{sid}/ringkasan", headers=K1).json()["nontunai"]
    r = c.post(f"/shifts/{sid}/sales", headers=K1, json={
        "metode_bayar": "qris", "items": [{"menu_item_id": menu["Matcha OG"]["id"], "qty": 1}]})
    check(g, "Penjualan dengan cara bayar QRIS tersimpan", r.status_code == 201 and
          r.json()[0]["metode_bayar"] == "qris", r.text)
    check(g, "Penjualan QRIS otomatis menambah nontunai (tidak masuk laci)",
          c.get(f"/shifts/{sid}/ringkasan", headers=K1).json()["nontunai"] == nt0 + 12_000)
    c.post(f"/sales/{r.json()[0]['id']}/void", headers=K1, json={"alasan": "uji cara bayar"})
    check(g, "Catat uang JNE tunai Rp50.000", c.post("/jne/deposits", headers=K1, json={
        "metode": "cash", "nominal": 50_000, "shift_id": sid}).status_code == 201)
    check(g, "Catat belanja es batu dari laci Rp10.000", c.post("/expenses", headers=K1, json={
        "kategori": "es_batu", "nominal": 10_000, "sumber_dana": "laci", "shift_id": sid}).status_code == 201)
    check(g, "Karyawan tidak boleh pengeluaran kas utama (403)", c.post("/expenses", headers=K1, json={
        "kategori": "bahan_baku", "nominal": 1_000, "sumber_dana": "kas_utama"}).status_code == 403)

    ring = c.get(f"/shifts/{sid}/ringkasan", headers=K1).json()
    check(g, "Blind count: karyawan tidak melihat laci seharusnya", ring["laci_seharusnya"] is None)
    check(g, "Ringkasan: penjualan Rp120.000, tunai Rp90.000",
          ring["penjualan"] == 120_000 and ring["penjualan_tunai"] == 90_000, str(ring))
    ra = c.get(f"/shifts/{sid}/ringkasan", headers=A).json()
    check(g, "Admin melihat laci sebelum setoran Rp230.000", ra["laci_seharusnya"] == 230_000, str(ra))

    r = c.post(f"/shifts/{sid}/tutup", headers=K1, json={"uang_fisik_akhir": 25_000, "setoran_tunai": 200_000})
    out = r.json()
    check(g, "Tutup shift dengan selisih tidak diblokir", r.status_code == 200, r.text)
    check(g, "Laci seharusnya = 100rb + 90rb + 50rb − 200rb − 10rb = Rp30.000",
          out["ringkasan"]["laci_seharusnya"] == 30_000)
    check(g, "Selisih = 25rb − 30rb = −Rp5.000 dan ditandai perlu alasan",
          out["ringkasan"]["selisih"] == -5_000 and out["ringkasan"]["perlu_alasan"] is True)
    check(g, "Alasan selisih bisa dilengkapi setelah tutup", c.patch(f"/shifts/{sid}/alasan", headers=K1, json={
        "alasan_selisih": "Kembalian kurang ke pembeli"}).status_code == 200)
    check(g, "Input ke shift yang sudah tutup ditolak (409)", c.post(f"/shifts/{sid}/sales", headers=K1, json={
        "items": [{"menu_item_id": uji_id, "qty": 1}]}).status_code == 409)
    check(g, "Void data shift yang sudah tutup ditolak (409)", c.post(
        f"/sales/{sales[0]['id']}/void", headers=A, json={"alasan": "coba"}).status_code == 409)

    # ---------- 6. Harga & HPP snapshot ----------
    g = "Snapshot harga & HPP"
    tgl = c.get(f"/shifts/{sid}", headers=A).json()["tanggal"]
    c.patch(f"/menu/items/{menu['Matcha OG']['id']}", headers=A, json={"harga": 13_000})
    s_after = c.get(f"/shifts/{sid}/sales", headers=K1).json()
    check(g, "Ubah harga menu tidak mengubah penjualan lama", s_after[0]["subtotal"] == 60_000)
    c.patch(f"/menu/items/{menu['Matcha OG']['id']}", headers=A, json={"harga": 12_000})
    check(g, "Pengaturan HPP di luar 0–100 ditolak (422)",
          c.put("/settings/hpp_persen", headers=A, json={"value": "150"}).status_code == 422)

    # ---------- 7. JNE & kas ----------
    g = "Ekspedisi JNE & kas utama"
    kw0 = c.get("/jne/kewajiban", headers=A).json()
    check(g, "Komisi toko 20% dari uang JNE (Rp10.000 dari Rp50.000)",
          kw0["komisi_toko"] >= 10_000 and kw0["titipan_jne"] == kw0["uang_masuk"] - kw0["komisi_toko"])
    check(g, "Admin mencatat setoran titipan ke JNE", c.post("/jne/remittances", headers=A, json={
        "nominal": 40_000, "bukti": f"TRF-E2E-{sfx}"}).status_code == 201)
    kw1 = c.get("/jne/kewajiban", headers=A).json()
    check(g, "Sisa kewajiban ke JNE berkurang sebesar setoran", kw1["sisa_kewajiban"] == kw0["sisa_kewajiban"] - 40_000)
    check(g, "Admin mencatat gaji dari kas utama", c.post("/expenses", headers=A, json={
        "kategori": "gaji", "lini": "umum", "nominal": 50_000, "sumber_dana": "kas_utama",
        "keterangan": "Uji gaji"}).status_code == 201)
    kas = c.get("/reports/kas-utama", headers=A).json()
    check(g, "Laporan kas utama: saldo = masuk − keluar", kas["saldo"] == kas["masuk"]["total"] - kas["keluar"]["total"])

    # ---------- 8. Laporan ----------
    g = "Laporan"
    rep = c.get("/reports/harian", headers=A, params={"tanggal": tgl}).json()
    check(g, "Laporan harian memuat penjualan shift uji (≥ Rp120.000)", rep["fnb"]["penjualan"] >= 120_000)
    check(g, "Laba kotor = penjualan − HPP", rep["fnb"]["laba_kotor"] == rep["fnb"]["penjualan"] - rep["fnb"]["hpp"])
    lpl = rep["laba_per_lini"]
    check(g, "Laba bersih = laba FnB + laba ekspedisi − pengeluaran umum",
          lpl["laba_bersih"] == lpl["fnb"]["laba"] + lpl["ekspedisi"]["laba"] - lpl["umum"]["pengeluaran"])
    check(g, "Shift uji muncul dengan selisih −Rp5.000",
          any(s["id"] == sid and s["selisih"] == -5_000 for s in rep["shifts"]))
    check(g, "Menu terlaris terisi", len(rep["fnb"]["menu_terlaris"]) > 0)
    check(g, "Rentang laporan terbalik ditolak (422)", c.get("/reports/periode", headers=A, params={
        "mulai": "2026-12-31", "selesai": "2026-12-01"}).status_code == 422)

    # ---------- 9. Audit log ----------
    g = "Audit log"
    logs = c.get("/audit-logs", headers=A, params={"limit": 500}).json()
    aksi = {x["aksi"] for x in logs}
    check(g, "Login, buka/tutup shift, create, void tercatat",
          {"login", "buka_shift", "tutup_shift", "create", "void"} <= aksi, str(aksi))
    check(g, "Login gagal tercatat", "login_gagal" in aksi)
    asc = sorted(logs, key=lambda x: x["id"])
    check(g, "Setiap baris menyimpan hash baris sebelumnya",
          all(b["prev_hash"] == x["hash"] for x, b in zip(asc, asc[1:])))
    v = c.get("/audit-logs/verify", headers=A).json()
    check(g, "Verifikasi seluruh rantai hash valid", v["valid"] is True, str(v))

    # ---------- 10. Nonaktif ----------
    g = "Autentikasi & otorisasi"
    uid = next(u["id"] for u in c.get("/users", headers=A).json() if u["username"] == k2)
    c.patch(f"/users/{uid}", headers=A, json={"aktif": False})
    check(g, "Akun yang dinonaktifkan langsung kehilangan akses (401)", c.get("/auth/me", headers=K2).status_code == 401)

    dur = time.time() - t0
    ok = sum(1 for r in RESULTS if r[2])
    print(f"\n{ok}/{len(RESULTS)} skenario lulus dalam {dur:.1f} detik")
    if a.out:
        with open(a.out, "w", encoding="utf-8") as f:
            f.write(f"# Hasil uji end-to-end SOFEL\n\nTarget: `{a.base}` · Waktu: {datetime.now():%Y-%m-%d %H:%M} · "
                    f"Lulus **{ok}/{len(RESULTS)}** · Durasi {dur:.1f} detik\n\n")
            f.write("| No | Kelompok | Skenario | Hasil |\n| --- | --- | --- | --- |\n")
            for i, (grp, name, passed, _) in enumerate(RESULTS, 1):
                f.write(f"| {i} | {grp} | {name} | {'Lulus' if passed else 'GAGAL'} |\n")
    sys.exit(0 if ok == len(RESULTS) else 1)


if __name__ == "__main__":
    main()
