# SOFEL — Shop 3 F Ledger

Sistem pencatatan penjualan, stok cup, kas, dan rekonsiliasi untuk **Toko 3 F (3 Fresh)**:
lini FnB minuman dan agen ekspedisi JNE. Menggantikan laporan harian Excel dengan
pencatatan laci harian, perhitungan selisih laci otomatis, dan jejak audit yang tidak bisa
diubah diam-diam.

Capstone Project Informatika UNSIL 2026.

**Demo online:** <https://shop-3-f-ledger-sofel.vercel.app> (web), `/docs` (Swagger API), bot
Telegram @sofel_toko3f_bot. Server demo di Vercel + Neon, uji end-to-end ke server ini lulus 73/73
([hasil](docs/hasil-uji-e2e-vercel.md)).

| Folder / file | Isi |
| --- | --- |
| `backend/` | REST API + bot Telegram (Python 3.13, FastAPI, SQLAlchemy, Alembic) |
| `backend/tests/` | 64 test otomatis (pytest), lulus di SQLite dan PostgreSQL |
| `backend/scripts/e2e_test.py` | Uji end-to-end lewat HTTP (73 skenario) |
| `backend/app/reset.py` | Kosongkan data uji (`python -m app.reset`), dengan konfirmasi |
| `backend/scripts/impor_hpp.py` | Impor HPP per menu dari CSV lokal (data resep, tidak disimpan di repo) |
| `docs/pengujian.md` | Hasil pengujian lengkap untuk laporan |
| `docs/hasil-uji-e2e-vercel.md` | Hasil uji end-to-end ke server demo Vercel (73/73) |
| `docs/deploy-vercel-neon.md` | Panduan deploy demo gratis (Vercel + Neon) |
| `vercel.json` | Konfigurasi Vercel (web + API dalam satu project) |
| `docs/deploy-render-neon.md`, `render.yaml` | Alternatif Render (butuh kartu kredit) |
| `frontend/` | Aplikasi web karyawan & admin (React, TypeScript, Vite, Tailwind) |
| `docs/panduan-demo.md` | Langkah demo untuk presentasi |
| `jalankan.ps1` | Menyiapkan dan menjalankan backend + frontend sekaligus (Windows) |

**Fitur utama:** laci harian yang dipakai bersama semua karyawan bertugas (modal awal, tutup
laci, selisih otomatis, rekap input per karyawan), tally penjualan per menu dengan snapshot
harga dan HPP (HPP per menu dari data resep, selain itu 40% dari harga), pembayaran nontunai, pengeluaran
per sumber dana (laci / kas utama), uang ekspedisi JNE dengan komisi 20% dan sisa kewajiban,
stok cup otomatis, laporan harian/periode per lini usaha, audit log berantai hash, manajemen
pengguna (admin bisa mengganti username/password dan menghapus akun; akun yang punya riwayat
diarsipkan sehingga jejak audit tetap utuh), dan bot Telegram dengan pemahaman chat bebas (Gemini).

**Arsitektur singkat:** satu backend FastAPI melayani web (REST, JSON) dan bot Telegram
(webhook) dengan aturan bisnis yang sama. Data di PostgreSQL (SQLite untuk dev). Setiap
perubahan data tercatat di `audit_logs`.

## Aset menu dan data resep (tidak ada di repo)

Foto menu, logo toko, dan data HPP resep adalah rahasia bisnis mitra, jadi **tidak disertakan
di repo** (sudah di `.gitignore`). Tanpa aset itu aplikasi tetap jalan: foto diganti ikon cup,
logo diganti kotak "3F", dan HPP memakai 40% dari harga. Bila punya asetnya:

- Foto menu: salin `<slug-menu>.webp` (mis. `matcha-og.webp`) ke `frontend/public/menu/`.
- Logo: salin `logo-3f-fresh.webp` ke `frontend/public/brand/`.
- HPP per menu: `cd backend` lalu `python scripts/impor_hpp.py <path-csv>` untuk pratinjau,
  tambah `--simpan` untuk menulis. Bisa juga diisi manual di menu **Master Menu**.

## Demo

Panduan langkah demi langkah untuk presentasi (persiapan, akun, skenario web dan Telegram,
dan solusi masalah umum) ada di [docs/panduan-demo.md](docs/panduan-demo.md).

## Menjalankan backend (Windows / PowerShell)

Butuh Python 3.11+ (diuji di 3.13), Node.js 20+ (diuji di 24), dan PostgreSQL (diuji di
PostgreSQL 18, installer resmi Windows). Tidak perlu Docker.

### Cara cepat (Windows)

```powershell
git clone https://github.com/BujurAseupan/Shop-3-F-Ledger--SOFEL-.git
cd Shop-3-F-Ledger--SOFEL-
powershell -ExecutionPolicy Bypass -File .\jalankan.ps1
```

Run pertama membuat `backend\.env` lalu berhenti. Isi `.env` itu (ganti `GANTI_PASSWORD` di 2 baris
dengan password user `postgres`, isi `SOFEL_ADMIN_PASSWORD`, ganti `SOFEL_JWT_SECRET` dengan string
acak), lalu jalankan perintah yang sama lagi. Skrip menyiapkan semuanya dan membuka dua jendela:
backend di <http://localhost:8000/docs> dan aplikasi web di <http://localhost:5173>. Login awal:
`admin` dengan password `SOFEL_ADMIN_PASSWORD`.

### Langkah manual

**Perhatikan folder di setiap blok.** Perintah backend dijalankan di folder `backend`, perintah
frontend di folder `frontend`. Pakai dua terminal.

Terminal 1, backend (mulai dari folder utama repo):

```powershell
cd backend
python -m venv .venv
.venv\Scripts\Activate.ps1      # bila ditolak: Set-ExecutionPolicy -Scope CurrentUser RemoteSigned
pip install -r requirements-dev.txt
Copy-Item .env.example .env
# Edit backend\.env: ganti GANTI_PASSWORD (2 baris) dengan password user postgres,
# isi SOFEL_ADMIN_PASSWORD, dan ganti SOFEL_JWT_SECRET dengan string acak.
python scripts/buat_db_lokal.py  # buat database sofel dan sofel_test
alembic upgrade head             # buat tabel
python -m app.seed               # isi pengaturan, jenis cup, 45 menu, akun admin
uvicorn app.main:app --port 8000 --reload
```

Terminal 2, frontend (mulai dari folder utama repo):

```powershell
cd frontend
npm install
Copy-Item .env.example .env
npm run dev                      # buka http://localhost:5173
```

Frontend meneruskan `/api` ke backend di port 8000 (lihat `frontend/.env`). Bila port 8000
terpakai, jalankan uvicorn di port lain dan ubah `VITE_API_PROXY_TARGET` di `frontend/.env`.
Port 8080 sering dipakai Apache/XAMPP di Windows, jadi sebaiknya hindari.

Tidak punya PostgreSQL? Set `SOFEL_DATABASE_URL=sqlite:///./sofel.db` di `.env` dan lewati
`buat_db_lokal.py`; semua fitur dan test juga jalan di SQLite. Setiap kali menarik versi baru
(`git pull`), jalankan lagi `pip install -r requirements-dev.txt` dan `alembic upgrade head`.

Buka dokumentasi API di <http://localhost:8000/docs> (Swagger) atau <http://localhost:8000/redoc>.
Klik **Authorize**, isi username/password admin dari `.env`.

Menjalankan test:

```powershell
cd backend
pytest                               # test unit & integrasi (SQLite in-memory, cepat)
$env:SOFEL_TEST_ON_POSTGRES="1"; pytest; Remove-Item Env:SOFEL_TEST_ON_POSTGRES   # di PostgreSQL (sofel_test)
pytest --cov=app --cov-report=term   # dengan cakupan kode (±83%)
python scripts/e2e_test.py --base http://localhost:8000   # uji end-to-end, server harus jalan
```

Rincian hasil ada di [docs/pengujian.md](docs/pengujian.md).

### Mengosongkan data uji (reset)

Sebelum demo atau sebelum dipakai sungguhan, hapus data hasil coba-coba (matikan backend dan bot dulu):

```powershell
cd backend
.venv\Scripts\python -m app.reset          # hapus transaksi; akun, menu, HPP, setting tetap
.venv\Scripts\python -m app.reset --all    # kosongkan semua lalu seed ulang (menu default + admin)
```

Yang dihapus pada mode biasa: laci, penjualan, nontunai, pengeluaran, uang dan setoran JNE,
mutasi stok cup, audit log, dan konfirmasi Telegram tertunda. Skrip menampilkan jumlah baris
lalu meminta Anda mengetik `HAPUS`; data yang terhapus tidak bisa dikembalikan. Setelah reset,
isi lagi stok awal cup lewat menu Stok Cup. Setelah `--all`, jalankan ulang `impor_hpp.py`
dan tautkan ulang Telegram. Skrip menolak jalan bila `SOFEL_ENV` bukan `dev`, kecuali diberi
`--izinkan-produksi`.

## Deploy demo (gratis)

Vercel (web + API + bot via webhook, tanpa kartu kredit) dan Neon (PostgreSQL). Ikuti
[docs/deploy-vercel-neon.md](docs/deploy-vercel-neon.md). Ringkasnya: import repo ini di Vercel
(root repo, `vercel.json` sudah mengatur dua service), isi env var `SOFEL_*` termasuk
`SOFEL_AUTO_MIGRATE=true`, lalu deploy. Migrasi, seed, dan pendaftaran webhook Telegram berjalan
otomatis saat server start. `SOFEL_ADMIN_PASSWORD` hanya dipakai saat akun admin pertama dibuat;
setelah itu ganti username/password admin lewat web (menu Pengguna dan menu Ganti Password). Alternatif Render ada di
[docs/deploy-render-neon.md](docs/deploy-render-neon.md), tetapi Render kini meminta kartu kredit.

### Memakai PostgreSQL

Kode yang sama, cukup ganti env var:

```
SOFEL_DATABASE_URL=postgresql+psycopg://user:password@host:5432/sofel
```

URL `postgres://...` dari Render/Neon/Supabase juga diterima (variabel `DATABASE_URL` dibaca
otomatis). Di luar `SOFEL_ENV=dev`, `SOFEL_JWT_SECRET` wajib diganti atau server menolak start.

## Untuk tim frontend

Dua cara mendapatkan API:

1. **Jalankan sendiri** di laptop dengan langkah "Menjalankan backend" di atas. Login awal:
   username `admin`, password sesuai `SOFEL_ADMIN_PASSWORD` di `.env` Anda. Buat akun karyawan
   uji lewat `POST /users`.
2. **Pakai server demo** (setelah di-deploy ke Vercel): base URL `https://<domain>/api/v1`;
   minta akun ke pengurus backend. Web di domain yang sama tidak butuh CORS; origin lain perlu
   ditambahkan ke `SOFEL_CORS_ORIGINS`.

Kontrak API selalu bisa dilihat di `/docs` (Swagger) atau diunduh dari `/openapi.json` untuk
generator klien.

- Base URL lokal: `http://localhost:8000/api/v1`. Semua nominal dalam **rupiah bilangan bulat**.
- Login: `POST /auth/login` (form `username`, `password`) → `access_token`. Kirim sebagai
  header `Authorization: Bearer <token>`. Respons login juga berisi `role` (`admin`/`karyawan`).
- CORS: tambahkan origin dev server frontend ke `SOFEL_CORS_ORIGINS` (default sudah
  `http://localhost:5173` dan `:3000`).
- Error memakai format FastAPI: `{"detail": "pesan"}`. 401 = belum login/token habis,
  403 = tidak berhak atau karyawan di luar jam akses, 409 = konflik (mis. shift sudah ditutup).

### Alur karyawan per shift

1. `POST /shifts` — buka shift dengan `modal_awal` (uang kembalian di laci).
2. Di akhir shift isi:
   - `POST /shifts/{id}/sales` — tally qty per menu (`GET /menu/items?aktif=true` untuk daftar menu).
   - `POST /shifts/{id}/noncash` — total QRIS / GoFood / GrabFood.
   - `POST /expenses` dengan `sumber_dana=laci` — belanja dari laci (es batu, galon, dll).
   - `POST /jne/deposits` — uang ekspedisi JNE (tunai wajib `shift_id`).
3. `POST /shifts/{id}/tutup` — isi `uang_fisik_akhir` (sisa uang di laci setelah setoran)
   dan `setoran_tunai`. Sistem menghitung selisih; selisih tidak memblokir. Bila
   `perlu_alasan=true`, lengkapi lewat `PATCH /shifts/{id}/alasan`.

Salah input? Pakai endpoint `.../void` dengan `alasan` selama shift masih buka. Data tidak
pernah dihapus.

### Endpoint admin

Laporan (`/reports/harian`, `/reports/periode`, `/reports/kas-utama`), manajemen user
(`/users`), menu (`/menu`), pengaturan (`/settings`), stok cup (`/cups`), setoran ke JNE dan
sisa kewajiban (`/jne/remittances`, `/jne/kewajiban`), audit log (`/audit-logs`,
`/audit-logs/verify`).

## Bot Telegram

Karyawan bisa input lewat Telegram dengan perintah atau chat biasa. Chat biasa dipahami oleh
Gemini (Google AI Studio). Gemini hanya mengubah teks menjadi data terstruktur; semua input
selalu ditampilkan dulu dengan tombol **Simpan / Batal** sebelum disimpan. Bila Gemini tidak
tersedia (key kosong, kuota habis, server sibuk), bot otomatis memakai parser berbasis aturan.
Aksi dari bot memakai fungsi API yang sama dengan web dan tercatat di audit log dengan
`sumber = telegram`.

Isi di `backend/.env`: `SOFEL_TELEGRAM_BOT_TOKEN` (dari @BotFather) dan `SOFEL_GEMINI_API_KEY`
(dari AI Studio). Secret webhook diturunkan otomatis dari `SOFEL_JWT_SECRET` bila
`SOFEL_TELEGRAM_WEBHOOK_SECRET` kosong.

Menjalankan di laptop (mode polling, tidak perlu URL publik):

```powershell
cd backend
python -m app.telegram.polling
```

Lalu kirim `/start` ke bot untuk melihat Chat ID, dan hubungkan ke akun SOFEL:

```powershell
python -m app.telegram.link admin 123456789
```

(atau lewat `PATCH /users/{id}` dengan field `telegram_chat_id`).

Saat deploy di Vercel atau Render, webhook didaftarkan otomatis (memakai
`VERCEL_PROJECT_PRODUCTION_URL` / `RENDER_EXTERNAL_URL`). Di hosting lain, isi `SOFEL_PUBLIC_URL` atau jalankan `python -m app.telegram.set_webhook https://domain/api/v1/telegram/webhook`.
Jangan menjalankan mode polling di laptop bila bot yang sama sudah di-deploy.

Semua aksi bisa lewat **chat biasa** (dipahami Gemini; bila Gemini gagal, parser aturan
dipakai). Perintah garis miring tetap ada sebagai jalan pintas. Semua input dikonfirmasi dulu
(✅ Simpan / ❌ Batal) sebelum disimpan.

| Aksi | Chat biasa | Perintah |
| --- | --- | --- |
| Buka laci | `buka laci modal 100rb` | `/buka 100rb` (tambah `cfd` untuk lokasi CFD) |
| Penjualan tunai | `laku matcha og 5 sama es teh gede 12` | `/jual matcha og 5, sie teh l 12` |
| Penjualan nontunai | `matcha og 2 qris`, `..., bayar gofood` | `/jual matcha og 2 qris` |
| Belanja dari laci | `beli es batu 15rb` | `/belanja es batu 15rb` |
| Uang JNE | `paket jne 50rb` | `/jne 50rb` atau `/jne qris 50rb` |
| Void input terakhir | `batalin americano tadi` | `/void americano` |
| Penyesuaian nontunai | `qris masuk 30rb` | `/nontunai qris 30rb` |
| Tutup laci | `tutup laci, sisa di laci 200rb setor 300rb` | `/tutup 200rb 300rb` (sisa laci, lalu setoran) |
| Info | `ringkasan dong`, `stok cup?` | `/ringkas`, `/stok`, `/laporan` (admin) |

Untuk tutup laci lewat chat, sisa laci dan setoran harus disebut jelas; bila tidak, bot meminta
ulang dan tidak menebak.

## Rumus utama

- Setiap penjualan punya cara bayar: tunai (masuk laci) atau QRIS / GoFood / GrabFood.
- Nontunai = Σ penjualan bercara bayar nontunai + Σ penyesuaian nontunai manual
- Penjualan tunai = Σ penjualan − nontunai
- Laci seharusnya = modal awal + penjualan tunai + uang JNE tunai − setoran tunai − pengeluaran dari laci
- Selisih = uang fisik akhir − laci seharusnya
- Laba kotor FnB = Σ (harga − HPP) × qty. HPP = HPP menu bila diisi (data resep), selain itu
  `hpp_persen` (default 40%) × harga; nilainya disimpan per baris penjualan saat transaksi.
- Laba FnB = laba kotor − biaya operasional FnB. Belanja bahan (bahan baku, es batu, galon)
  **tidak** dikurangkan lagi karena sudah terwakili HPP; laporan menampilkannya terpisah.
- Komisi JNE = `komisi_jne_persen` (default 20%) × uang JNE; sisa kewajiban = titipan − setoran ke JNE
- Stok cup = stok awal + restok − terjual ± koreksi (terjual otomatis dari penjualan)

## Keamanan

- Password di-hash bcrypt, autentikasi JWT, peran `admin` dan `karyawan`.
- Login dikunci sementara (5 menit) setelah 5 kali gagal untuk username yang sama.
- Webhook Telegram hanya menerima request dengan secret token yang benar; token bot dan API key
  hanya disimpan di environment variable, tidak pernah di repo atau log.
- Karyawan hanya bisa memakai sistem pada jam akses (default 07.30–20.30, bisa diubah di
  Pengaturan dan bisa melewati tengah malam). Admin tidak dibatasi.
- Laci dipakai bersama per hari: semua karyawan bertugas mencatat ke sesi laci yang sama dan
  siapa pun boleh menutupnya; selisih adalah tanggung jawab bersama. Setiap baris menyimpan
  siapa penginputnya (rekap aktivitas per karyawan), dan void hanya oleh penginput atau admin.
- Selama laci buka, angka "laci seharusnya" tidak ditampilkan ke karyawan. Rincian (penjualan,
  nontunai, belanja, JNE) tetap terlihat agar input bisa dicek, jadi ini bukan blind count
  penuh; tujuannya agar karyawan menghitung uang fisik dulu, bukan menyesuaikan dengan angka.
- Nominal per transaksi dibatasi maksimal Rp100 juta untuk mencegah salah ketik.
- Laci yang sudah ditutup hanya bisa dikoreksi admin lewat "buka ulang" dengan alasan wajib
  (tercatat di audit log), lalu void/tambah transaksi dan tutup lagi.
- Data transaksi tidak pernah di-edit atau dihapus; koreksi = void + alasan.
- Setiap aksi (login, input, void, tutup shift, ubah menu/setting/user) tercatat di
  `audit_logs` dengan rantai hash SHA-256. `GET /audit-logs/verify` menunjukkan baris pertama
  yang diubah atau dihapus langsung di database.
