# Hasil Pengujian Sistem SOFEL

Pengujian backend SOFEL per 13 Desember 2026: 46 test otomatis dan 69 skenario end-to-end lulus semua, dijalankan di PostgreSQL 18 (database yang sama jenisnya dengan server demo). Suite test juga lulus di SQLite. Semua pengujian otomatis dapat diulang dengan perintah di bagian akhir.

## Ringkasan

| Jenis pengujian | Alat | Jumlah | Lulus |
| --- | --- | --- | --- |
| Unit & integrasi (otomatis) | pytest + TestClient FastAPI, PostgreSQL 18 lokal (juga lulus di SQLite) | 46 test | 46/46 |
| End-to-end lewat HTTP ke server asli | `scripts/e2e_test.py` (httpx) terhadap uvicorn + PostgreSQL 18 lokal | 69 skenario | 69/69 |
| Uji coba langsung bot Telegram | Telegram + Gemini asli, oleh pengembang | 6 skenario | Berjalan |

Cakupan kode (code coverage) pengujian otomatis: **83%** dari 2043 pernyataan di paket `app`.

## 1. Pengujian unit dan integrasi (pytest)

Suite dijalankan di database PostgreSQL khusus uji (`sofel_test`); setiap test membuat ulang semua tabel lalu mengisi data seed (45 menu, 4 jenis cup, admin) dan dua akun karyawan. Waktu sistem dipalsukan agar uji jam akses bisa diulang. Klien Telegram dan Gemini dipalsukan, sehingga tidak ada panggilan jaringan. Satu test memeriksa bahwa migrasi Alembic di PostgreSQL menghasilkan skema yang persis sama dengan model. Suite yang sama juga lulus di SQLite (dipakai bila PostgreSQL tidak tersedia).

| No | Kelompok | Test | Hasil |
| --- | --- | --- | --- |
| 1 | Audit log hash chain | rantai valid setelah aktivitas | Lulus |
| 2 | Audit log hash chain | edit diam diam ketahuan | Lulus |
| 3 | Audit log hash chain | hapus baris ketahuan | Lulus |
| 4 | Audit log hash chain | void tercatat dengan data lama dan baru | Lulus |
| 5 | Audit log hash chain | audit hanya admin | Lulus |
| 6 | Audit log hash chain | hash deterministik | Lulus |
| 7 | Autentikasi, otorisasi, keamanan | login benar dan salah | Lulus |
| 8 | Autentikasi, otorisasi, keamanan | tanpa token atau token palsu | Lulus |
| 9 | Autentikasi, otorisasi, keamanan | karyawan di luar jam akses | Lulus |
| 10 | Autentikasi, otorisasi, keamanan | token karyawan ditolak saat jam akses habis | Lulus |
| 11 | Autentikasi, otorisasi, keamanan | jam akses lewat tengah malam | Lulus |
| 12 | Autentikasi, otorisasi, keamanan | karyawan tidak bisa endpoint admin | Lulus |
| 13 | Autentikasi, otorisasi, keamanan | user nonaktif tidak bisa masuk | Lulus |
| 14 | Autentikasi, otorisasi, keamanan | setting tidak valid | Lulus |
| 15 | Autentikasi, otorisasi, keamanan | brute force dikunci sementara | Lulus |
| 16 | Autentikasi, otorisasi, keamanan | password tidak bocor di respons user | Lulus |
| 17 | Autentikasi, otorisasi, keamanan | audit tidak menyimpan hash password | Lulus |
| 18 | Klien Gemini | tanpa key langsung none | Lulus |
| 19 | Klien Gemini | sukses dan abaikan bagian thought | Lulus |
| 20 | Klien Gemini | model utama sibuk pakai cadangan | Lulus |
| 21 | Klien Gemini | semua gagal kembalikan none | Lulus |
| 22 | Laba, HPP, JNE, kas utama | rumus laba kotor | Lulus |
| 23 | Laba, HPP, JNE, kas utama | hpp 40 persen laba 60 persen | Lulus |
| 24 | Laba, HPP, JNE, kas utama | perubahan hpp tidak mengubah transaksi lama | Lulus |
| 25 | Laba, HPP, JNE, kas utama | harga berubah tidak mengubah transaksi lama | Lulus |
| 26 | Laba, HPP, JNE, kas utama | laba per lini dan kewajiban jne | Lulus |
| 27 | Migrasi database | migrasi sesuai model sqlite | Lulus |
| 28 | Migrasi database | migrasi sesuai model postgres | Lulus |
| 29 | Rumus & alur tutup shift | rumus murni | Lulus |
| 30 | Rumus & alur tutup shift | tutup shift tanpa selisih | Lulus |
| 31 | Rumus & alur tutup shift | selisih tidak memblokir dan alasan menyusul | Lulus |
| 32 | Rumus & alur tutup shift | blind count karyawan tidak lihat laci seharusnya | Lulus |
| 33 | Rumus & alur tutup shift | void hanya saat shift buka | Lulus |
| 34 | Rumus & alur tutup shift | satu shift buka per user dan per lokasi | Lulus |
| 35 | Rumus & alur tutup shift | karyawan tidak bisa akses shift orang lain | Lulus |
| 36 | Rumus & alur tutup shift | stok cup otomatis | Lulus |
| 37 | Bot Telegram | parser nominal dan menu | Lulus |
| 38 | Bot Telegram | chat belum terdaftar | Lulus |
| 39 | Bot Telegram | alur shift lengkap lewat bot | Lulus |
| 40 | Bot Telegram | batal tidak menyimpan | Lulus |
| 41 | Bot Telegram | chat bebas pakai gemini | Lulus |
| 42 | Bot Telegram | chat bebas cadangan tanpa gemini | Lulus |
| 43 | Bot Telegram | di luar jam akses ditolak | Lulus |
| 44 | Bot Telegram | laporan hanya admin | Lulus |
| 45 | Bot Telegram | webhook tolak secret salah | Lulus |
| 46 | Bot Telegram | webhook end to end | Lulus |

### Cakupan kode per modul

| Modul | Pernyataan | Tidak tercakup | Cakupan |
| --- | --- | --- | --- |
| `app/audit.py` | 62 | 5 | 92% |
| `app/config.py` | 49 | 4 | 92% |
| `app/database.py` | 23 | 7 | 70% |
| `app/deps.py` | 37 | 0 | 100% |
| `app/enums.py` | 42 | 0 | 100% |
| `app/main.py` | 34 | 9 | 74% |
| `app/models.py` | 140 | 0 | 100% |
| `app/routers/audit_logs.py` | 18 | 1 | 94% |
| `app/routers/auth.py` | 55 | 6 | 89% |
| `app/routers/cups.py` | 55 | 18 | 67% |
| `app/routers/expenses.py` | 54 | 23 | 57% |
| `app/routers/jne.py` | 78 | 30 | 62% |
| `app/routers/menu.py` | 60 | 25 | 58% |
| `app/routers/reports.py` | 20 | 5 | 75% |
| `app/routers/sales.py` | 76 | 12 | 84% |
| `app/routers/settings.py` | 18 | 1 | 94% |
| `app/routers/shifts.py` | 90 | 8 | 91% |
| `app/routers/telegram.py` | 28 | 7 | 75% |
| `app/routers/users.py` | 48 | 10 | 79% |
| `app/schemas.py` | 223 | 0 | 100% |
| `app/security.py` | 20 | 2 | 90% |
| `app/seed.py` | 56 | 7 | 88% |
| `app/services/common.py` | 37 | 2 | 95% |
| `app/services/reports.py` | 91 | 6 | 93% |
| `app/services/settings_service.py` | 43 | 3 | 93% |
| `app/services/shift_calc.py` | 27 | 0 | 100% |
| `app/telegram/bot.py` | 302 | 55 | 82% |
| `app/telegram/client.py` | 23 | 23 | 0% |
| `app/telegram/gemini.py` | 30 | 1 | 97% |
| `app/telegram/link.py` | 21 | 21 | 0% |
| `app/telegram/parser.py` | 129 | 15 | 88% |
| `app/telegram/polling.py` | 33 | 33 | 0% |
| `app/telegram/set_webhook.py` | 12 | 12 | 0% |
| `app/timeutil.py` | 9 | 1 | 89% |
| **Total** | 2043 | 352 | **83%** |

Modul dengan cakupan rendah adalah skrip operasional (`polling.py`, `set_webhook.py`, `link.py`, `client.py`) yang memanggil server Telegram asli; modul ini diuji manual saat uji coba langsung.

## 2. Pengujian end-to-end lewat HTTP

Skrip `backend/scripts/e2e_test.py` menjalankan skenario bisnis lengkap terhadap server yang benar-benar berjalan (bukan TestClient) dengan database PostgreSQL dan jam sistem asli. Skrip yang sama dapat diarahkan ke server demo di Render.

Target: `http://localhost:8768` · Waktu: 2026-12-13 14:00 · Lulus **69/69** · Durasi 7.3 detik

| No | Kelompok | Skenario | Hasil |
| --- | --- | --- | --- |
| 1 | Autentikasi & otorisasi | Server hidup (GET /health) | Lulus |
| 2 | Autentikasi & otorisasi | Login admin dengan password benar | Lulus |
| 3 | Autentikasi & otorisasi | Login dengan password salah ditolak (401) | Lulus |
| 4 | Autentikasi & otorisasi | Akses tanpa token ditolak (401) | Lulus |
| 5 | Autentikasi & otorisasi | Token palsu ditolak (401) | Lulus |
| 6 | Autentikasi & otorisasi | Admin membuat akun karyawan e2e_kar1_145214 | Lulus |
| 7 | Autentikasi & otorisasi | Admin membuat akun karyawan e2e_kar2_145214 | Lulus |
| 8 | Autentikasi & otorisasi | Password pendek (< 8) ditolak validasi (422) | Lulus |
| 9 | Autentikasi & otorisasi | Karyawan ditolak di endpoint admin /users (403) | Lulus |
| 10 | Autentikasi & otorisasi | Karyawan ditolak di endpoint admin /reports/harian (403) | Lulus |
| 11 | Autentikasi & otorisasi | Karyawan ditolak di endpoint admin /audit-logs/verify (403) | Lulus |
| 12 | Autentikasi & otorisasi | Karyawan ditolak di endpoint admin /jne/kewajiban (403) | Lulus |
| 13 | Autentikasi & otorisasi | Karyawan tidak bisa ubah pengaturan (403) | Lulus |
| 14 | Jam akses karyawan | Login karyawan di luar jam akses ditolak (403) | Lulus |
| 15 | Jam akses karyawan | Token karyawan yang sudah ada ikut ditolak di luar jam (403) | Lulus |
| 16 | Jam akses karyawan | Admin tetap bisa masuk di luar jam akses | Lulus |
| 17 | Jam akses karyawan | Setelah jam akses dikembalikan, karyawan bisa masuk lagi | Lulus |
| 18 | Master menu | Daftar menu aktif tersedia (hasil seed) | Lulus |
| 19 | Master menu | Admin menambah menu baru | Lulus |
| 20 | Master menu | Nama menu duplikat ditolak (409) | Lulus |
| 21 | Master menu | Harga 0 ditolak validasi (422) | Lulus |
| 22 | Stok cup | Admin mencatat stok awal | Lulus |
| 23 | Stok cup | Karyawan mencatat restok | Lulus |
| 24 | Stok cup | Karyawan tidak boleh koreksi stok (403) | Lulus |
| 25 | Stok cup | Mutasi 'terjual' manual ditolak (422) | Lulus |
| 26 | Stok cup | Stok = stok awal + restok | Lulus |
| 27 | Shift, penjualan, tutup shift | Karyawan membuka shift dengan modal Rp100.000 | Lulus |
| 28 | Shift, penjualan, tutup shift | Shift kedua untuk user yang sama ditolak (409) | Lulus |
| 29 | Shift, penjualan, tutup shift | Shift kedua di lokasi yang sama ditolak (409) | Lulus |
| 30 | Shift, penjualan, tutup shift | Karyawan lain tidak bisa melihat shift ini (403) | Lulus |
| 31 | Shift, penjualan, tutup shift | Input tally 3 menu sekaligus | Lulus |
| 32 | Shift, penjualan, tutup shift | Subtotal dihitung server (5 × Rp12.000 = Rp60.000) | Lulus |
| 33 | Shift, penjualan, tutup shift | HPP snapshot 40% (Rp4.800 untuk harga Rp12.000) | Lulus |
| 34 | Shift, penjualan, tutup shift | Stok cup Matcha berkurang otomatis (5 + 1) | Lulus |
| 35 | Shift, penjualan, tutup shift | Karyawan lain tidak bisa input ke shift ini (403) | Lulus |
| 36 | Shift, penjualan, tutup shift | Void penjualan dengan alasan | Lulus |
| 37 | Shift, penjualan, tutup shift | Void tanpa alasan ditolak (422) | Lulus |
| 38 | Shift, penjualan, tutup shift | Stok cup kembali setelah void | Lulus |
| 39 | Shift, penjualan, tutup shift | Catat QRIS Rp30.000 | Lulus |
| 40 | Shift, penjualan, tutup shift | Catat uang JNE tunai Rp50.000 | Lulus |
| 41 | Shift, penjualan, tutup shift | Catat belanja es batu dari laci Rp10.000 | Lulus |
| 42 | Shift, penjualan, tutup shift | Karyawan tidak boleh pengeluaran kas utama (403) | Lulus |
| 43 | Shift, penjualan, tutup shift | Blind count: karyawan tidak melihat laci seharusnya | Lulus |
| 44 | Shift, penjualan, tutup shift | Ringkasan: penjualan Rp120.000, tunai Rp90.000 | Lulus |
| 45 | Shift, penjualan, tutup shift | Admin melihat laci sebelum setoran Rp230.000 | Lulus |
| 46 | Shift, penjualan, tutup shift | Tutup shift dengan selisih tidak diblokir | Lulus |
| 47 | Shift, penjualan, tutup shift | Laci seharusnya = 100rb + 90rb + 50rb − 200rb − 10rb = Rp30.000 | Lulus |
| 48 | Shift, penjualan, tutup shift | Selisih = 25rb − 30rb = −Rp5.000 dan ditandai perlu alasan | Lulus |
| 49 | Shift, penjualan, tutup shift | Alasan selisih bisa dilengkapi setelah tutup | Lulus |
| 50 | Shift, penjualan, tutup shift | Input ke shift yang sudah tutup ditolak (409) | Lulus |
| 51 | Shift, penjualan, tutup shift | Void data shift yang sudah tutup ditolak (409) | Lulus |
| 52 | Snapshot harga & HPP | Ubah harga menu tidak mengubah penjualan lama | Lulus |
| 53 | Snapshot harga & HPP | Pengaturan HPP di luar 0–100 ditolak (422) | Lulus |
| 54 | Ekspedisi JNE & kas utama | Komisi toko 20% dari uang JNE (Rp10.000 dari Rp50.000) | Lulus |
| 55 | Ekspedisi JNE & kas utama | Admin mencatat setoran titipan ke JNE | Lulus |
| 56 | Ekspedisi JNE & kas utama | Sisa kewajiban ke JNE berkurang sebesar setoran | Lulus |
| 57 | Ekspedisi JNE & kas utama | Admin mencatat gaji dari kas utama | Lulus |
| 58 | Ekspedisi JNE & kas utama | Laporan kas utama: saldo = masuk − keluar | Lulus |
| 59 | Laporan | Laporan harian memuat penjualan shift uji (≥ Rp120.000) | Lulus |
| 60 | Laporan | Laba kotor = penjualan − HPP | Lulus |
| 61 | Laporan | Laba bersih = laba FnB + laba ekspedisi − pengeluaran umum | Lulus |
| 62 | Laporan | Shift uji muncul dengan selisih −Rp5.000 | Lulus |
| 63 | Laporan | Menu terlaris terisi | Lulus |
| 64 | Laporan | Rentang laporan terbalik ditolak (422) | Lulus |
| 65 | Audit log | Login, buka/tutup shift, create, void tercatat | Lulus |
| 66 | Audit log | Login gagal tercatat | Lulus |
| 67 | Audit log | Setiap baris menyimpan hash baris sebelumnya | Lulus |
| 68 | Audit log | Verifikasi seluruh rantai hash valid | Lulus |
| 69 | Autentikasi & otorisasi | Akun yang dinonaktifkan langsung kehilangan akses (401) | Lulus |


## 3. Uji coba langsung bot Telegram

Dilakukan pada 13 Desember 2026 dengan bot @sofel_toko3f_bot, Gemini (`gemini-flash-lite-latest`, cadangan `gemini-3.1-flash-lite`) dan server lokal mode polling.

| Skenario | Hasil |
| --- | --- |
| Kirim /start dari akun belum terdaftar → bot menampilkan Chat ID | Berjalan |
| Hubungkan Chat ID ke akun admin | Berjalan |
| /buka 100rb → konfirmasi → shift dibuka | Berjalan |
| Chat bebas penjualan dan belanja → Gemini memetakan ke menu → konfirmasi → tersimpan | Berjalan |
| Model Gemini utama sibuk (HTTP 503) → model cadangan / parser aturan dipakai | Berjalan (teramati saat uji) |
| Waktu respons Gemini lite | ± 1 detik per pesan (model non-lite ± 20 detik, tidak dipakai) |

## 4. Temuan dan perbaikan selama pengujian

| Temuan | Perbaikan |
| --- | --- |
| Login tidak membatasi percobaan password (rawan brute force) | Username dikunci 5 menit setelah 5 kali gagal (HTTP 429); ditambah test |
| Library HTTP mencatat URL berisi token bot Telegram di log | Logging URL httpx dimatikan; log lama dihapus |
| Model Gemini default lambat (± 20 detik) dan sesekali 503 | Pindah ke model lite (± 1 detik) dengan model cadangan dan parser aturan |
| Pencocokan menu terlalu longgar ('matcha oreo' terbaca 'Matcha OG') | Ambang kemiripan dinaikkan; ditambah test |
| Jam palsu di test tidak berlaku untuk bot | Waktu sistem dibaca lewat satu fungsi `timeutil.now_local` |

## Cara mengulang pengujian

```powershell
cd backend
.venv\Scripts\Activate.ps1
pytest                                   # unit & integrasi
pytest --cov=app --cov-report=term       # dengan cakupan kode
# end-to-end: jalankan server dulu (uvicorn app.main:app), lalu
python scripts/e2e_test.py --base http://localhost:8000 --password <password-admin> --out hasil.md
```
