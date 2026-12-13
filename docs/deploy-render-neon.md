# Panduan deploy demo SOFEL: Render + Neon (gratis)

Hasil akhir: web SOFEL online di `https://sofel-web.onrender.com`, API di
`https://sofel-api.onrender.com` (Swagger di `/docs`), database PostgreSQL di Neon, dan bot
Telegram yang menyala lewat webhook tanpa laptop menyala.
Perkiraan waktu: 20–30 menit. Paket free, tetapi **Render kini meminta kartu kredit** sebelum
membuat service (per Desember 2026). Panduan utama sekarang [deploy-vercel-neon.md](deploy-vercel-neon.md).

> Jangan pernah menempel password, token, atau API key di chat atau di file yang di-commit.
> Semua rahasia diisi langsung di dashboard Render.

## Langkah 1 — Buat database di Neon

1. Buka <https://neon.tech>, klik **Sign up**, masuk dengan akun GitHub.
2. Buat project baru: nama `sofel`, region **AWS Asia Pacific (Singapore)**, versi Postgres terbaru.
3. Setelah project jadi, buka **Dashboard → Connect**. Pilih database `neondb`, role bawaan,
   lalu salin **connection string** (bentuknya `postgresql://...neon.tech/neondb?sslmode=require...`).
   Simpan sementara di Notepad; jangan dikirim ke siapa pun.
4. (Opsional, untuk uji otomatis di Postgres) Di menu **Databases**, buat database kedua bernama
   `sofel_test`, lalu salin connection string-nya juga. Ini khusus test karena tabelnya dihapus-buat ulang.

## Langkah 2 — Deploy API ke Render

1. Buka <https://render.com>, **Get Started**, masuk dengan akun GitHub `BujurAseupan`.
   Izinkan Render membaca repo `Shop-3-F-Ledger--SOFEL-`.
2. Di dashboard: **New → Blueprint**. Pilih repo `Shop-3-F-Ledger--SOFEL-`, branch `main`.
   Render membaca file `render.yaml` dan menampilkan dua service: `sofel-api` (backend) dan
   `sofel-web` (frontend).
3. Render meminta nilai untuk variabel bertanda kosong. Isi:

   | Variabel | Isi |
   | --- | --- |
   | `SOFEL_DATABASE_URL` | connection string Neon dari Langkah 1.3 |
   | `SOFEL_ADMIN_PASSWORD` | password admin demo (minimal 8 karakter). Samakan dengan yang di `backend/.env` laptop supaya skrip uji bisa dipakai |
   | `SOFEL_TELEGRAM_BOT_TOKEN` | token bot dari @BotFather (sama dengan di `.env`) |
   | `SOFEL_GEMINI_API_KEY` | API key AI Studio (sama dengan di `.env`) |

   `SOFEL_JWT_SECRET` dibuat otomatis oleh Render.
4. Klik **Apply**. Build pertama sekitar 3–5 menit. Pantau di tab **Logs**; tunggu sampai muncul
   `Application startup complete` dan `Webhook Telegram terdaftar ke https://...`.
5. Buka `https://<nama-service>.onrender.com/docs`. Klik **Authorize**, login `admin` + password tadi.
6. Cek URL asli `sofel-api` di bagian atas halaman service. Bila **bukan**
   `https://sofel-api.onrender.com` (misal ada tambahan huruf karena nama sudah dipakai), buka
   service `sofel-web` → **Redirects/Rewrites**, ubah tujuan aturan `/api/*` menjadi
   `https://<url-api-anda>/api/*`, simpan. Tidak perlu deploy ulang.
7. Buka `https://sofel-web.onrender.com` (atau URL `sofel-web` yang tertera), login sebagai admin.
   Foto menu dan logo **memang tidak tampil** di server karena tidak disimpan di GitHub (rahasia
   bisnis); yang muncul ikon pengganti. Untuk demo dengan foto, pakai laptop.

## Langkah 3 — Hentikan bot di laptop

Bot di laptop (mode polling) dan bot di Render memakai token yang sama dan saling berebut.
Setelah Render jalan, **tutup jendela `python -m app.telegram.polling`** di laptop. Kalau
sempat terjalankan lagi, cukup klik **Manual Deploy → Restart** di Render agar webhook terdaftar ulang.

## Langkah 4 — Isi data awal di server demo

Database Neon masih kosong selain data seed (menu default, akun admin, setting):

1. **Telegram admin:** kirim `/start` ke bot; bot membalas Chat ID. Di Swagger demo:
   `GET /api/v1/users` (lihat id admin), lalu `PATCH /api/v1/users/{id}` dengan body
   `{"telegram_chat_id": "<chat id>"}`. Kirim `/bantuan`; bila dibalas, bot demo sudah jalan.
2. **Akun karyawan:** buat lewat web (menu Pengguna). Karyawan kirim `/start` ke bot, lalu admin
   menautkan dari HP admin dengan `/tautkan <username> <chat id>`.
3. **Stok awal cup:** isi lewat web, menu Stok Cup.
4. **HPP per menu (opsional):** dari laptop, arahkan sementara skrip ke Neon tanpa menyimpan
   apa pun ke file. Ganti `<connection string Neon>` di bawah, jalankan di PowerShell yang sama:

   ```powershell
   cd backend
   $env:SOFEL_DATABASE_URL="<connection string Neon>"
   .venv\Scripts\python scripts\impor_hpp.py "..\..\Bahan Mitra\hpp_per_menu.csv" --simpan
   Remove-Item Env:SOFEL_DATABASE_URL
   ```

## Langkah 5 — Uji server demo

Dari laptop:

```powershell
cd backend
.venv\Scripts\Activate.ps1
python scripts/e2e_test.py --base https://<nama-service>.onrender.com --out ..\docs\hasil-uji-e2e-render.md
```

Uji otomatis di PostgreSQL (butuh database `sofel_test` dari Langkah 1.4): tambahkan baris
`SOFEL_TEST_DATABASE_URL=<connection string sofel_test>` ke `backend/.env`, lalu

```powershell
$env:SOFEL_TEST_ON_POSTGRES="1"; pytest; Remove-Item Env:SOFEL_TEST_ON_POSTGRES
```

## Catatan paket gratis

- Render free **tidur setelah 15 menit tanpa request**. Request pertama setelah tidur butuh
  ±1 menit (pesan Telegram pertama akan terlambat dibalas, lalu normal). Sebelum demo/presentasi,
  buka `/health` dulu beberapa menit sebelumnya. Opsional: pasang pemantau gratis (mis. UptimeRobot)
  yang memanggil `/health` tiap 10 menit.
- Neon free juga men-suspend database saat idle; bangun otomatis dalam hitungan detik.
- Setiap `git push` ke `main` memicu deploy ulang otomatis; migrasi berjalan sendiri saat start.
- Frontend `sofel-web` meneruskan `/api/*` ke backend, jadi `SOFEL_CORS_ORIGINS` tidak perlu diubah.
  Saat backend sedang tidur, halaman login bisa butuh ±1 menit sebelum berhasil masuk.
- `python -m app.reset` sengaja menolak jalan di server demo (`SOFEL_ENV=demo`).
- Produksi nanti: kode sama, cukup ganti variabel (`SOFEL_ENV=prod`, database dan token produksi).
