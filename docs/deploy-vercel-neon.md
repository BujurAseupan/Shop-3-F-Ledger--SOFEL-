# Panduan deploy demo SOFEL: Vercel + Neon (gratis, tanpa kartu)

Hasil akhir: satu project Vercel berisi web SOFEL dan API sekaligus, misalnya
`https://sofel.vercel.app` (web), `https://sofel.vercel.app/api/v1/...` (API),
`https://sofel.vercel.app/docs` (Swagger). Database PostgreSQL tetap di Neon, dan bot Telegram
jalan lewat webhook tanpa laptop menyala.

Konfigurasinya ada di `vercel.json` (fitur *Services* Vercel): folder `frontend/` dibangun
sebagai web statis, folder `backend/` sebagai fungsi FastAPI, dan request `/api/*`, `/health`,
`/docs`, `/openapi.json` diteruskan ke backend.

> Jangan pernah menempel password, token, atau API key di chat atau di file yang di-commit.

## Langkah 1 — Database Neon

Project Neon `SOFEL Shop 3F Ledger` (region Singapore) sudah dibuat. Connection string ada di
Neon → **Connect** (pilih *Pooled connection*). Tabel dibuat otomatis oleh server saat start.

## Langkah 2 — Import repo ke Vercel

1. Buka <https://vercel.com/signup>, pilih paket **Hobby**, masuk dengan GitHub `BujurAseupan`.
2. **Add New → Project**, pilih repo `Shop-3-F-Ledger--SOFEL-`, izinkan akses bila diminta.
3. Biarkan *Root Directory* di akar repo (jangan pilih `backend` atau `frontend`); Vercel membaca
   `vercel.json` dan mengenali dua service: `web` dan `api`.
4. Buka **Environment Variables** dan isi (bisa tempel isi file `.env` sekaligus):

   | Variabel | Isi |
   | --- | --- |
   | `SOFEL_ENV` | `demo` |
   | `SOFEL_AUTO_MIGRATE` | `true` (migrasi + seed saat server start) |
   | `SOFEL_TIMEZONE` | `Asia/Jakarta` |
   | `SOFEL_JWT_SECRET` | string acak panjang (minimal 32 karakter) |
   | `SOFEL_DATABASE_URL` | connection string Neon |
   | `SOFEL_ADMIN_PASSWORD` | password admin demo (minimal 8 karakter) |
   | `SOFEL_TELEGRAM_BOT_TOKEN` | token dari @BotFather |
   | `SOFEL_GEMINI_API_KEY` | API key Google AI Studio |

5. Klik **Deploy**. Build pertama sekitar 2–4 menit.
6. Buka `https://<domain>/health` (harus `{"status":"ok","env":"demo"}`), lalu `https://<domain>/`
   dan login `admin` + password tadi. Foto menu dan logo **memang tidak tampil** di server
   (rahasia bisnis, tidak disimpan di GitHub).

Akun admin dibuat dari `SOFEL_ADMIN_PASSWORD` hanya saat database masih kosong. Mengubah variabel
itu belakangan tidak mengganti password; ganti lewat web (menu Pengguna).

## Langkah 3 — Bot Telegram

Saat instance produksi pertama kali start, server mendaftarkan webhook ke
`https://<domain produksi>/api/v1/telegram/webhook` (domain dari `VERCEL_PROJECT_PRODUCTION_URL`).

1. **Tutup** `python -m app.telegram.polling` di laptop; bot laptop dan bot server memakai token
   yang sama dan saling berebut (polling menghapus webhook).
2. Buka `https://<domain>/health` sekali agar server bangun dan webhook terdaftar.
3. Dari HP, kirim `/start` ke bot; bot membalas Chat ID. Di web, menu Pengguna (atau Swagger
   `PATCH /api/v1/users/{id}` dengan `{"telegram_chat_id": "<chat id>"}`), tautkan ke akun admin.
4. Kirim `/bantuan`. Bila dibalas, bot server sudah jalan.

Bila sempat menjalankan polling lagi di laptop, daftarkan ulang webhook dari laptop:
`python -m app.telegram.set_webhook https://<domain>/api/v1/telegram/webhook`
(dengan `.env` berisi token yang sama), atau **Redeploy** di Vercel.

## Langkah 4 — Data awal dan uji

Sama dengan panduan lama: akun karyawan lewat web, stok awal cup lewat menu Stok Cup, HPP per menu
lewat `scripts/impor_hpp.py` dari laptop dengan `SOFEL_DATABASE_URL` sementara diarahkan ke Neon.
Uji end-to-end dari laptop:

```powershell
cd backend
.venv\Scripts\Activate.ps1
python scripts/e2e_test.py --base https://<domain> --out ..\docs\hasil-uji-e2e-vercel.md
```

## Catatan paket gratis (Hobby)

- Tanpa kartu kredit. Untuk penggunaan **non-komersial**; cukup untuk demo capstone. Produksi toko
  nanti sebaiknya pindah ke VPS atau paket berbayar.
- Server tidak "tidur" lama seperti Render; instance yang sepi dimatikan dan request pertama
  berikutnya butuh beberapa detik (termasuk migrasi + seed yang aman diulang).
- Batas satu request 60 detik (diatur di `vercel.json`), cukup untuk panggilan Gemini.
- Neon free men-suspend database saat idle; bangun otomatis dalam hitungan detik.
- Setiap `git push` ke `main` memicu deploy produksi otomatis; branch lain jadi preview deploy
  yang memakai database yang sama, jadi hindari push branch eksperimen yang mengubah migrasi.
- `python -m app.reset` menolak jalan di server demo (`SOFEL_ENV=demo`).
