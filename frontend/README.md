# Frontend SOFEL — Shop 3 F Ledger

Aplikasi web frontend untuk sistem pencatatan shift, penjualan FnB minuman, stok cup, kas, ekspedisi JNE, dan jejak audit **Toko 3 F (3 Fresh)**.

## Stack Teknologi

- **Core**: React + TypeScript + Vite
- **UI & Styling**: Tailwind CSS v4 + shadcn/ui (Radix UI) + `lucide-react`
- **Routing**: `react-router-dom`
- **Server State & HTTP**: `@tanstack/react-query` + `axios`
- **Form & Validasi**: `react-hook-form` + `@hookform/resolvers` + `zod`
- **Grafik Laporan**: `recharts`
- **Notifikasi**: `sonner`

## Menjalankan Secara Lokal

Pastikan backend FastAPI sudah berjalan di `http://localhost:8000` (lihat [README.md](../README.md) di root repository).

```powershell
cd frontend
npm install
Copy-Item .env.example .env
npm run dev
```

Aplikasi berjalan secara default di <http://localhost:5173>.

### Konfigurasi Environment (`.env`)

| Variabel | Default | Keterangan |
| --- | --- | --- |
| `VITE_API_BASE_URL` | `/api/v1` | Base URL REST API. Saat dev, `/api/v1` diteruskan Vite ke backend |
| `VITE_API_PROXY_TARGET` | `http://127.0.0.1:8000` | Alamat backend uvicorn untuk proxy dev (port 8080 sering dipakai Apache/XAMPP) |

## Build & Pemeriksaan Tipe

```powershell
cd frontend
npx tsc --noEmit
npm run build
npm run preview
```

## Ringkasan Fitur & Peran

- **Autentikasi (`/login`)**: Login form-urlencoded (`username`, `password`), validasi sesi lewat `GET /auth/me`, penanganan error 401/403 (termasuk jam akses karyawan)/429, serta modal **Ganti Password**.
- **Modul Karyawan (`/shift`, `/shift/riwayat`)**: Buka shift (`toko`/`cfd`), ringkasan shift dengan **blind count** (tidak menampilkan `laci_seharusnya` sebelum shift ditutup), 5 tab kerja (Tally Penjualan, Nontunai, Belanja Laci, Uang JNE, Stok Cup), koreksi **void-only** dengan alasan wajib, Tutup Shift + lengkapi alasan selisih, dan riwayat shift.
- **Modul Admin (`/admin/*`)**: Dashboard Laporan (Harian & Periode + Recharts + Arus Kas Utama), Semua Shift + Drawer Detail, Pengeluaran (termasuk Kas Utama & Gaji), Ekspedisi JNE (Kewajiban, Uang Masuk, Setoran ke JNE), Master Menu & Kategori, Stok Cup & Opname, Manajemen Pengguna, Pengaturan Global, dan Audit Log + Verifikasi Rantai Hash SHA-256.
