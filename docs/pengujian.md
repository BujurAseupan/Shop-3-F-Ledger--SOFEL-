# Hasil Pengujian Sistem SOFEL

Pengujian SOFEL per 14 Desember 2026: 64 test otomatis dan 73 skenario end-to-end lulus semua. Suite 57 test pertama dijalankan di PostgreSQL 18 lokal (database yang sama jenisnya dengan server demo); 7 test tambahan (reset data, hapus pengguna, ganti username) dijalankan di SQLite. Uji end-to-end diulang ke server demo online (Vercel + Neon PostgreSQL) dan lulus 73/73. Suite test juga lulus di SQLite, dan frontend (React + TypeScript) lolos pemeriksaan tipe dan build produksi. Semua pengujian otomatis dapat diulang dengan perintah di bagian akhir.

## Ringkasan

| Jenis pengujian | Alat | Jumlah | Lulus |
| --- | --- | --- | --- |
| Unit & integrasi (otomatis) | pytest + TestClient FastAPI, PostgreSQL 18 lokal dan SQLite | 64 test | 64/64 |
| End-to-end lewat HTTP ke server lokal | `scripts/e2e_test.py` (httpx) terhadap uvicorn + PostgreSQL 18 lokal | 73 skenario | 73/73 |
| End-to-end lewat HTTP ke server demo online | `scripts/e2e_test.py` terhadap https://shop-3-f-ledger-sofel.vercel.app (Vercel + Neon) | 73 skenario | 73/73 |
| Build frontend | `tsc` + `vite build` | 1 build | Lulus |
| Uji coba langsung bot Telegram | Telegram + Gemini asli, oleh pengembang | 6 skenario | Berjalan (sebelum revisi laci bersama) |

Cakupan kode (code coverage) pengujian otomatis: **83%** dari 2419 pernyataan di paket `app` (14 Des 2026, SQLite; tabel per modul di bawah dari pengukuran 13 Des).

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
| 29 | HPP per menu, batas nominal, buka ulang laci | hpp menu dipakai bila ada selain itu persen | Lulus |
| 30 | HPP per menu, batas nominal, buka ulang laci | belanja bahan tidak mengurangi laba dua kali | Lulus |
| 31 | HPP per menu, batas nominal, buka ulang laci | batas atas nominal | Lulus |
| 32 | HPP per menu, batas nominal, buka ulang laci | admin buka ulang shift untuk koreksi | Lulus |
| 33 | HPP per menu, batas nominal, buka ulang laci | skrip impor hpp | Lulus |
| 34 | HPP per menu, batas nominal, buka ulang laci | cara bayar per penjualan masuk nontunai dan laporan | Lulus |
| 35 | Rumus & alur tutup shift | rumus murni | Lulus |
| 36 | Rumus & alur tutup shift | tutup shift tanpa selisih | Lulus |
| 37 | Rumus & alur tutup shift | selisih tidak memblokir dan alasan menyusul | Lulus |
| 38 | Rumus & alur tutup shift | blind count karyawan tidak lihat laci seharusnya | Lulus |
| 39 | Rumus & alur tutup shift | void hanya saat shift buka | Lulus |
| 40 | Rumus & alur tutup shift | satu laci buka per lokasi dipakai bersama | Lulus |
| 41 | Rumus & alur tutup shift | void hanya oleh penginput atau admin | Lulus |
| 42 | Rumus & alur tutup shift | stok cup otomatis | Lulus |
| 43 | Bot Telegram | parser nominal dan menu | Lulus |
| 44 | Bot Telegram | chat belum terdaftar | Lulus |
| 45 | Bot Telegram | alur shift lengkap lewat bot | Lulus |
| 46 | Bot Telegram | batal tidak menyimpan | Lulus |
| 47 | Bot Telegram | chat bebas pakai gemini | Lulus |
| 48 | Bot Telegram | chat bebas cadangan tanpa gemini | Lulus |
| 49 | Bot Telegram | di luar jam akses ditolak | Lulus |
| 50 | Bot Telegram | laporan hanya admin | Lulus |
| 51 | Bot Telegram | webhook tolak secret salah | Lulus |
| 52 | Bot Telegram | webhook end to end | Lulus |
| 53 | Bot Telegram | admin tautkan karyawan lewat bot | Lulus |
| 54 | Bot Telegram | bot menolak nominal tidak wajar | Lulus |
| 55 | Bot Telegram | chat bebas buka jual qris void tutup tanpa perintah | Lulus |
| 56 | Bot Telegram | perintah jual dengan cara bayar dan void | Lulus |
| 57 | Bot Telegram | gemini buka dan bayar dipakai | Lulus |
| 58 | Reset data uji | reset hapus transaksi, akun dan menu tetap | Lulus |
| 59 | Reset data uji | reset semua mengosongkan master | Lulus |
| 60 | Reset data uji | CLI reset minta kata kunci dan tolak produksi | Lulus |
| 61 | Manajemen pengguna | hapus user tanpa riwayat permanen | Lulus |
| 62 | Manajemen pengguna | hapus user dengan riwayat diarsipkan (tidak bisa login, username bebas, rantai audit valid) | Lulus |
| 63 | Manajemen pengguna | tidak bisa hapus diri sendiri, karyawan tidak boleh hapus | Lulus |
| 64 | Manajemen pengguna | admin ganti username sendiri (bentrok 409, format salah 422, tercatat di audit) | Lulus |

### Cakupan kode per modul

| Modul | Pernyataan | Tidak tercakup | Cakupan |
| --- | --- | --- | --- |
| `app/audit.py` | 62 | 5 | 92% |
| `app/config.py` | 49 | 4 | 92% |
| `app/database.py` | 23 | 7 | 70% |
| `app/deps.py` | 37 | 0 | 100% |
| `app/enums.py` | 47 | 0 | 100% |
| `app/main.py` | 34 | 9 | 74% |
| `app/models.py` | 142 | 0 | 100% |
| `app/routers/audit_logs.py` | 18 | 1 | 94% |
| `app/routers/auth.py` | 55 | 6 | 89% |
| `app/routers/cups.py` | 55 | 18 | 67% |
| `app/routers/expenses.py` | 54 | 23 | 57% |
| `app/routers/jne.py` | 78 | 30 | 62% |
| `app/routers/menu.py` | 65 | 21 | 68% |
| `app/routers/reports.py` | 20 | 5 | 75% |
| `app/routers/sales.py` | 78 | 12 | 85% |
| `app/routers/settings.py` | 18 | 1 | 94% |
| `app/routers/shifts.py` | 113 | 8 | 93% |
| `app/routers/telegram.py` | 28 | 7 | 75% |
| `app/routers/users.py` | 48 | 10 | 79% |
| `app/schemas.py` | 242 | 0 | 100% |
| `app/security.py` | 20 | 2 | 90% |
| `app/seed.py` | 56 | 7 | 88% |
| `app/services/common.py` | 36 | 1 | 97% |
| `app/services/reports.py` | 130 | 10 | 92% |
| `app/services/settings_service.py` | 43 | 3 | 93% |
| `app/services/shift_calc.py` | 27 | 0 | 100% |
| `app/telegram/bot.py` | 391 | 59 | 85% |
| `app/telegram/client.py` | 23 | 23 | 0% |
| `app/telegram/gemini.py` | 30 | 1 | 97% |
| `app/telegram/link.py` | 21 | 21 | 0% |
| `app/telegram/parser.py` | 183 | 20 | 89% |
| `app/telegram/polling.py` | 33 | 33 | 0% |
| `app/telegram/set_webhook.py` | 12 | 12 | 0% |
| `app/timeutil.py` | 9 | 1 | 89% |
| **Total** | 2280 | 360 | **84%** |

Modul dengan cakupan rendah adalah skrip operasional (`polling.py`, `set_webhook.py`, `link.py`, `client.py`) yang memanggil server Telegram asli; modul ini diuji manual saat uji coba langsung.

## 2. Pengujian end-to-end lewat HTTP

Skrip `backend/scripts/e2e_test.py` menjalankan skenario bisnis lengkap terhadap server yang benar-benar berjalan (bukan TestClient) dengan database PostgreSQL dan jam sistem asli. Skrip yang sama dapat diarahkan ke server demo (Vercel).

Target: `http://localhost:8768` · Waktu: 2026-12-13 19:48 · Lulus **73/73** · Durasi 7.4 detik

| No | Kelompok | Skenario | Hasil |
| --- | --- | --- | --- |
| 1 | Autentikasi & otorisasi | Server hidup (GET /health) | Lulus |
| 2 | Autentikasi & otorisasi | Login admin dengan password benar | Lulus |
| 3 | Autentikasi & otorisasi | Login dengan password salah ditolak (401) | Lulus |
| 4 | Autentikasi & otorisasi | Akses tanpa token ditolak (401) | Lulus |
| 5 | Autentikasi & otorisasi | Token palsu ditolak (401) | Lulus |
| 6 | Autentikasi & otorisasi | Admin membuat akun karyawan e2e_kar1_166127 | Lulus |
| 7 | Autentikasi & otorisasi | Admin membuat akun karyawan e2e_kar2_166127 | Lulus |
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
| 28 | Shift, penjualan, tutup shift | Laci kedua di lokasi yang sama ditolak (409) | Lulus |
| 29 | Shift, penjualan, tutup shift | Karyawan kedua melihat laci hari ini yang sama (laci bersama) | Lulus |
| 30 | Shift, penjualan, tutup shift | Input tally 3 menu sekaligus | Lulus |
| 31 | Shift, penjualan, tutup shift | Subtotal dihitung server (5 × Rp12.000 = Rp60.000) | Lulus |
| 32 | Shift, penjualan, tutup shift | HPP snapshot 40% (Rp4.800 untuk harga Rp12.000) | Lulus |
| 33 | Shift, penjualan, tutup shift | Stok cup Matcha berkurang otomatis (5 + 1) | Lulus |
| 34 | Shift, penjualan, tutup shift | Karyawan kedua mencatat ke laci yang sama | Lulus |
| 35 | Shift, penjualan, tutup shift | Karyawan pertama tidak bisa void input karyawan kedua (403) | Lulus |
| 36 | Shift, penjualan, tutup shift | Rekap aktivitas memisahkan input per karyawan | Lulus |
| 37 | Shift, penjualan, tutup shift | Karyawan kedua void input sendiri | Lulus |
| 38 | Shift, penjualan, tutup shift | Void penjualan dengan alasan | Lulus |
| 39 | Shift, penjualan, tutup shift | Void tanpa alasan ditolak (422) | Lulus |
| 40 | Shift, penjualan, tutup shift | Stok cup kembali setelah void | Lulus |
| 41 | Shift, penjualan, tutup shift | Catat QRIS Rp30.000 | Lulus |
| 42 | Shift, penjualan, tutup shift | Penjualan dengan cara bayar QRIS tersimpan | Lulus |
| 43 | Shift, penjualan, tutup shift | Penjualan QRIS otomatis menambah nontunai (tidak masuk laci) | Lulus |
| 44 | Shift, penjualan, tutup shift | Catat uang JNE tunai Rp50.000 | Lulus |
| 45 | Shift, penjualan, tutup shift | Catat belanja es batu dari laci Rp10.000 | Lulus |
| 46 | Shift, penjualan, tutup shift | Karyawan tidak boleh pengeluaran kas utama (403) | Lulus |
| 47 | Shift, penjualan, tutup shift | Blind count: karyawan tidak melihat laci seharusnya | Lulus |
| 48 | Shift, penjualan, tutup shift | Ringkasan: penjualan Rp120.000, tunai Rp90.000 | Lulus |
| 49 | Shift, penjualan, tutup shift | Admin melihat laci sebelum setoran Rp230.000 | Lulus |
| 50 | Shift, penjualan, tutup shift | Tutup shift dengan selisih tidak diblokir | Lulus |
| 51 | Shift, penjualan, tutup shift | Laci seharusnya = 100rb + 90rb + 50rb − 200rb − 10rb = Rp30.000 | Lulus |
| 52 | Shift, penjualan, tutup shift | Selisih = 25rb − 30rb = −Rp5.000 dan ditandai perlu alasan | Lulus |
| 53 | Shift, penjualan, tutup shift | Alasan selisih bisa dilengkapi setelah tutup | Lulus |
| 54 | Shift, penjualan, tutup shift | Input ke shift yang sudah tutup ditolak (409) | Lulus |
| 55 | Shift, penjualan, tutup shift | Void data shift yang sudah tutup ditolak (409) | Lulus |
| 56 | Snapshot harga & HPP | Ubah harga menu tidak mengubah penjualan lama | Lulus |
| 57 | Snapshot harga & HPP | Pengaturan HPP di luar 0–100 ditolak (422) | Lulus |
| 58 | Ekspedisi JNE & kas utama | Komisi toko 20% dari uang JNE (Rp10.000 dari Rp50.000) | Lulus |
| 59 | Ekspedisi JNE & kas utama | Admin mencatat setoran titipan ke JNE | Lulus |
| 60 | Ekspedisi JNE & kas utama | Sisa kewajiban ke JNE berkurang sebesar setoran | Lulus |
| 61 | Ekspedisi JNE & kas utama | Admin mencatat gaji dari kas utama | Lulus |
| 62 | Ekspedisi JNE & kas utama | Laporan kas utama: saldo = masuk − keluar | Lulus |
| 63 | Laporan | Laporan harian memuat penjualan shift uji (≥ Rp120.000) | Lulus |
| 64 | Laporan | Laba kotor = penjualan − HPP | Lulus |
| 65 | Laporan | Laba bersih = laba FnB + laba ekspedisi − pengeluaran umum | Lulus |
| 66 | Laporan | Shift uji muncul dengan selisih −Rp5.000 | Lulus |
| 67 | Laporan | Menu terlaris terisi | Lulus |
| 68 | Laporan | Rentang laporan terbalik ditolak (422) | Lulus |
| 69 | Audit log | Login, buka/tutup shift, create, void tercatat | Lulus |
| 70 | Audit log | Login gagal tercatat | Lulus |
| 71 | Audit log | Setiap baris menyimpan hash baris sebelumnya | Lulus |
| 72 | Audit log | Verifikasi seluruh rantai hash valid | Lulus |
| 73 | Autentikasi & otorisasi | Akun yang dinonaktifkan langsung kehilangan akses (401) | Lulus |


### 2b. End-to-end ke server demo online

Skrip yang sama dijalankan dari laptop pengembang ke server demo `https://shop-3-f-ledger-sofel.vercel.app` (Vercel, fungsi di region Singapura, database Neon PostgreSQL Singapura) pada 13 Desember 2026 pukul 21:16 WIB: **73/73 lulus** dalam 29,8 detik. Karena uji dijalankan malam hari, jam akses karyawan dilebarkan sementara lewat menu Pengaturan lalu dikembalikan; perubahan itu tercatat di audit log. Rincian per skenario ada di [hasil-uji-e2e-vercel.md](hasil-uji-e2e-vercel.md). Setelah uji, data uji di server demo dikosongkan (setara `app.reset`) dan akun uji dihapus.

## 3. Uji coba langsung bot Telegram

Dilakukan pada 13 Desember 2026 sebelum revisi laci harian bersama, dengan bot @sofel_toko3f_bot, Gemini (`gemini-flash-lite-latest`, cadangan `gemini-3.1-flash-lite`) dan server lokal mode polling.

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
| Nominal tidak punya batas atas (salah ketik nol kebanyakan merusak laporan) | Maks Rp100 juta per transaksi di API dan bot; ditambah test |
| Shift yang sudah ditutup tidak bisa dikoreksi sama sekali | Admin bisa membuka ulang laci dengan alasan wajib, tercatat di audit log; ditambah test |
| Laba FnB mengurangi biaya bahan dua kali (lewat HPP dan lewat belanja bahan) | Belanja bahan baku, es batu, galon dicatat terpisah dan tidak mengurangi laba lagi; ditambah test |
| HPP pukul rata 40% jauh di bawah data resep mitra (52–68%) | HPP per menu dari data resep (diimpor dari CSV lokal, tidak masuk repo), sisanya tetap 40% |
| Dua karyawan dengan jadwal tumpang tindih memakai satu laci | Laci jadi sesi harian bersama; input tetap tercatat per karyawan dan direkap |
| Penjualan dan cara bayar dicatat terpisah sehingga membingungkan (input dua kali untuk nontunai) | Setiap penjualan punya pilihan cara bayar; nontunai otomatis dihitung dari penjualan |
| Buka/tutup laci dan void di Telegram hanya bisa lewat perintah | Chat biasa (Gemini + parser cadangan) mengenali buka/tutup laci, void, dan info; tetap dengan konfirmasi |
| Render meminta kartu kredit untuk paket gratis | Hosting demo dipindah ke Vercel (web + API satu project) dengan Neon; migrasi dan seed otomatis saat start |
| Fungsi Vercel default di AS (iad1) membuat migrasi ke Neon Singapura lambat | Region fungsi dipindah ke Singapura (sin1) |
| Akun karyawan hanya bisa dinonaktifkan, tidak bisa dihapus | Tombol Hapus: akun tanpa riwayat dihapus permanen, akun dengan riwayat diarsipkan (hilang dari daftar, tidak bisa login, username bebas) agar audit tetap utuh; ditambah test |
| Username admin tidak bisa diganti (hanya dari env saat seed) | Username bisa diubah di dialog Edit Pengguna, tercatat di audit log; ditambah test |
| Test CLI reset bergantung pada isi `backend/.env` (gagal di mesin tanpa JWT secret) | Test mengatur JWT secret sendiri |

## Cara mengulang pengujian

```powershell
cd backend
.venv\Scripts\Activate.ps1
pytest                                   # unit & integrasi (SQLite)
$env:SOFEL_TEST_ON_POSTGRES="1"; pytest  # di PostgreSQL (SOFEL_TEST_DATABASE_URL di .env)
pytest --cov=app --cov-report=term       # dengan cakupan kode
# end-to-end: jalankan server dulu (uvicorn app.main:app), lalu
python scripts/e2e_test.py --base http://localhost:8000 --password <password-admin> --out hasil.md
```
