# SOFEL — Shop 3 F Ledger

Sistem pencatatan penjualan, stok cup, kas, dan rekonsiliasi untuk **Toko 3 F (3 Fresh)**:
lini FnB minuman dan agen ekspedisi JNE. Menggantikan laporan harian Excel dengan
pencatatan per shift, perhitungan selisih laci otomatis, dan jejak audit yang tidak bisa
diubah diam-diam.

Capstone Project Informatika UNSIL 2026.

| Folder | Isi |
| --- | --- |
| `backend/` | REST API (Python, FastAPI, SQLAlchemy, Alembic) |
| `frontend/` | (menyusul) |

## Menjalankan backend (Windows / PowerShell)

Butuh Python 3.11+ (sudah diuji di 3.13). Database dev memakai SQLite, jadi tidak perlu Docker.

```powershell
cd backend
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements-dev.txt
Copy-Item .env.example .env      # lalu isi SOFEL_ADMIN_PASSWORD dan SOFEL_JWT_SECRET
alembic upgrade head             # buat tabel
python -m app.seed               # isi pengaturan, jenis cup, 45 menu, akun admin
uvicorn app.main:app --reload
```

Buka dokumentasi API di <http://localhost:8000/docs> (Swagger) atau <http://localhost:8000/redoc>.
Klik **Authorize**, isi username/password admin dari `.env`.

Menjalankan test:

```powershell
cd backend
pytest
```

### Memakai PostgreSQL

Kode yang sama, cukup ganti env var:

```
SOFEL_DATABASE_URL=postgresql+psycopg://user:password@host:5432/sofel
```

URL `postgres://...` dari Render/Neon/Supabase juga diterima (variabel `DATABASE_URL` dibaca
otomatis). Di luar `SOFEL_ENV=dev`, `SOFEL_JWT_SECRET` wajib diganti atau server menolak start.

## Untuk tim frontend

- Base URL: `http://localhost:8000/api/v1`. Semua nominal dalam **rupiah bilangan bulat**.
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

## Rumus utama

- Penjualan tunai = Σ penjualan − Σ nontunai
- Laci seharusnya = modal awal + penjualan tunai + uang JNE tunai − setoran tunai − pengeluaran dari laci
- Selisih = uang fisik akhir − laci seharusnya
- Laba kotor FnB = Σ (harga − HPP) × qty; HPP = `hpp_persen` (default 40%) dari harga, disimpan per baris
- Komisi JNE = `komisi_jne_persen` (default 20%) × uang JNE; sisa kewajiban = titipan − setoran ke JNE
- Stok cup = stok awal + restok − terjual ± koreksi (terjual otomatis dari penjualan)

## Keamanan

- Password di-hash bcrypt, autentikasi JWT, peran `admin` dan `karyawan`.
- Karyawan hanya bisa memakai sistem pada jam akses (`jam_akses_mulai`–`jam_akses_selesai`,
  bisa melewati tengah malam). Admin tidak dibatasi.
- Karyawan hanya melihat dan mengisi shift miliknya. Selama shift buka, karyawan tidak diberi
  angka "laci seharusnya" (blind count) agar hitung uang fisik jujur.
- Data transaksi tidak pernah di-edit atau dihapus; koreksi = void + alasan.
- Setiap aksi (login, input, void, tutup shift, ubah menu/setting/user) tercatat di
  `audit_logs` dengan rantai hash SHA-256. `GET /audit-logs/verify` menunjukkan baris pertama
  yang diubah atau dihapus langsung di database.
