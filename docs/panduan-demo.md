# Panduan Demo SOFEL

Urutan singkat untuk mendemokan SOFEL dari laptop. Total sekitar 15 menit.

## 1. Persiapan (10 menit sebelum demo)

1. Pastikan PostgreSQL menyala. Buka `services.msc`, cari `postgresql-x64-18`, dan pastikan
   statusnya *Running* (biasanya otomatis menyala saat laptop hidup).
2. Matikan XAMPP/Apache bila sedang jalan (opsional, cukup agar port tidak bentrok).
   Bila database masih berisi data coba-coba, kosongkan dulu (backend dan bot dalam keadaan mati):
   `cd backend` lalu `.venv\Scripts\python -m app.reset`, ketik `HAPUS`. Akun, menu, HPP, dan
   setting tetap; setelah itu isi stok awal cup lewat menu Stok Cup.
3. Di folder utama repo, jalankan:

   ```powershell
   powershell -ExecutionPolicy Bypass -File .\jalankan.ps1
   ```

   Dua jendela terbuka: backend (port 8000) dan frontend (port 5173). Biarkan keduanya terbuka.
4. Nyalakan bot Telegram di terminal ketiga:

   ```powershell
   cd backend
   .venv\Scripts\python -m app.telegram.polling
   ```

   Tunggu tulisan `Bot @sofel_toko3f_bot berjalan (polling)`.
5. Buka <http://localhost:5173> di browser dan pastikan halaman login muncul.

## 2. Akun untuk demo

| Peran | Username | Password |
| --- | --- | --- |
| Admin | `admin` | `SOFEL_ADMIN_PASSWORD` di `backend\.env` |
| Karyawan | `karyawan_uji` | atur sendiri sekali (lihat di bawah) |

Foto menu dan logo hanya tampil bila asetnya ada di laptop (`frontend/public/menu/` dan
`frontend/public/brand/`, tidak ada di repo). Tanpa aset, tampil ikon cup dan kotak "3F".

Mengatur password karyawan: login sebagai admin, buka **Pengguna**, edit `karyawan_uji`, isi
password baru (minimal 8 karakter), simpan. Bila akun belum ada, buat dengan tombol **Buat Pengguna Baru**
dan peran *karyawan*.

Untuk Telegram: HP admin sudah tertaut. HP karyawan kirim `/start` ke bot untuk melihat Chat ID,
lalu dari HP admin kirim `/tautkan karyawan_uji <chat_id>`.

## 3. Skenario demo web

Konsep yang perlu dijelaskan: **laci dipakai bersama per hari**. Karyawan yang datang pertama
membuka laci, karyawan berikutnya mencatat ke laci yang sama, dan siapa pun yang bertugas
menutupnya di akhir hari. Selisih jadi tanggung jawab bersama, tetapi setiap input tercatat
atas nama penginputnya.

Karyawan (login `karyawan_uji`):

1. **Buka laci**: menu **Laci Hari Ini**, pilih lokasi *toko*, isi modal awal (misal Rp100.000).
2. **Tally Penjualan**: tambah Matcha OG 5 dan Sie Teh L 12, pilih cara bayar **Tunai**, simpan.
   Lalu tambah Matcha OG 2, pilih **QRIS**, simpan. Kolom "Bayar" di riwayat menunjukkan cara
   bayarnya dan ringkasan nontunai bertambah otomatis (QRIS tidak masuk laci). Foto menu
   tampil bila aset ada di laptop.
3. **Penyesuaian Nontunai**: biasanya tidak perlu; jelaskan bahwa tab ini hanya untuk uang
   nontunai di luar penjualan (mis. selisih pencairan GoFood).
4. **Belanja Laci**: catat es batu Rp15.000.
5. **Uang JNE**: catat Rp50.000.
6. **Koreksi**: void satu baris penjualan dengan alasan (selama laci masih buka).
7. Tunjukkan kartu **Aktivitas per Karyawan** (bila sempat, login karyawan kedua di jendela
   samaran dan catat satu penjualan ke laci yang sama).
8. **Tutup laci**: isi setoran dan uang fisik akhir. Angka "laci seharusnya" tidak ditampilkan
   ke karyawan sebelum laci ditutup, jadi karyawan menghitung uang fisik dulu. Setelah ditutup,
   selisih muncul; isi alasan bila ada selisih.

Admin (logout, login `admin`):

1. **Dashboard & Laporan**: penjualan, laba kotor (HPP per menu dari data resep, sisanya 40%),
   komisi JNE, laba bersih. Belanja bahan tampil terpisah karena sudah terwakili HPP.
2. **Master Menu**: kolom HPP per cup (menu dengan data resep menampilkan nominal dan persentasenya dari harga).
3. **Semua Shift**: buka laci tadi, tunjukkan rincian, selisih, dan aktivitas per karyawan.
4. **Koreksi setelah tutup**: di detail laci, isi alasan lalu **Buka Ulang Laci**. Laci kembali
   buka, transaksi bisa di-void/ditambah, lalu ditutup lagi dari **Laci Hari Ini**.
5. **Ekspedisi JNE**: kewajiban setor ke JNE dan komisi 20%.
6. **Audit Log**: semua aksi tercatat (termasuk buka ulang beserta alasannya), lalu tekan
   **Verifikasi Rantai Hash** (hasilnya valid).

## 4. Skenario demo Telegram (dari HP karyawan, cukup chat biasa)

Tunjukkan bahwa karyawan tidak perlu hafal perintah. Setiap pesan dibalas dengan ringkasan dan
tombol ✅ Simpan / ❌ Batal; data baru tersimpan setelah ditekan Simpan.

1. `buka laci ya, modal 100rb` → ✅ Simpan. (Kalau laci sudah dibuka dari web, bot menjawab laci
   sudah buka; lanjut ke langkah 2.)
2. `laku matcha og 5 sama es teh gede 12` → bot menampilkan cara bayar **Tunai** → ✅ Simpan.
3. `matcha og 2 bayar qris` → tampil **QRIS** → ✅ Simpan.
4. `beli es batu 15rb` → ✅ Simpan.
5. `batalin matcha og tadi salah input` → bot menunjukkan baris yang akan di-void → ✅ Simpan.
6. `ringkasan dong` → angka laci berjalan; `stok cup berapa` → stok cup.
7. `tutup laci, sisa di laci 200rb setor 300rb` → tampil uang sisa dan setoran → ✅ Simpan →
   lihat selisihnya. (Kalau angkanya tidak disebut jelas, bot meminta ulang.)
8. Dari HP admin: `laporan` atau `/laporan`. Tunjukkan juga bahwa data dari Telegram muncul di web.

Perintah garis miring (`/buka`, `/jual`, `/void`, `/tutup`, ...) tetap bisa dipakai sebagai jalan
pintas; daftar lengkapnya muncul dengan `/bantuan`.

## 5. Kalau ada masalah

| Gejala | Penyebab dan solusi |
| --- | --- |
| Web tidak bisa dibuka / login gagal "Network Error" | Jendela backend atau frontend tertutup. Jalankan lagi `jalankan.ps1`. |
| `address already in use` / port 8000 atau 5173 terpakai | Server lama masih jalan. Tutup jendela lama, atau restart laptop. |
| Backend error koneksi database | PostgreSQL mati. Nyalakan service `postgresql-x64-18`. |
| Bot tidak membalas | Terminal bot tertutup, atau laptop tidak terhubung internet. Jalankan lagi perintah bot. |
| Bot membalas "belum terdaftar" | Chat ID belum ditautkan. Admin kirim `/tautkan <username> <chat_id>`. |
| Karyawan ditolak login "di luar jam akses" | Jam akses default 07.30–20.30. Ubah di menu **Pengaturan**, atau login sebagai admin. |
| "Laci toko sudah dibuka hari ini" | Laci dipakai bersama. Jangan buka baru; langsung catat ke laci yang ada. |
| Laci sudah ditutup tapi ada salah input | Admin buka ulang laci di **Semua Shift** dengan alasan, koreksi, lalu tutup lagi. |
| Nominal ditolak "di luar batas" | Maksimal Rp100 juta per transaksi. Cek jumlah nol. |
| Gemini tidak menebak / lambat | Kuota gratis atau internet. Bot tetap jalan dengan parser cadangan; pakai perintah `/jual`. |
| Login dikunci "terlalu banyak percobaan" | 5x salah password dalam 5 menit. Tunggu 5 menit. |
