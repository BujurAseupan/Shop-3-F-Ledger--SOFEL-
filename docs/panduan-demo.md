# Panduan Demo SOFEL

Urutan singkat untuk mendemokan SOFEL dari laptop. Total sekitar 15 menit.

## 1. Persiapan (10 menit sebelum demo)

1. Pastikan PostgreSQL menyala. Buka `services.msc`, cari `postgresql-x64-18`, dan pastikan
   statusnya *Running* (biasanya otomatis menyala saat laptop hidup).
2. Matikan XAMPP/Apache bila sedang jalan (opsional, cukup agar port tidak bentrok).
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
2. **Tally Penjualan**: tambah beberapa menu, misal Matcha OG 5 dan Sie Teh L 12. Foto menu
   tampil bila aset ada di laptop.
3. **Nontunai**: catat QRIS Rp30.000.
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

## 4. Skenario demo Telegram (dari HP karyawan)

1. `/buka 100rb` lalu tekan ✅ Simpan. (Kalau laci sudah dibuka dari web, bot menjawab laci
   sudah buka; langsung lanjut ke langkah 2.)
2. `/jual matcha og 5, sie teh l 12` lalu ✅ Simpan.
3. Chat biasa: `tadi laku americano 2 sama es teh kecil 3, beli es batu 15rb`. Bot (Gemini)
   menebak isinya dan meminta konfirmasi. Tekan ✅ Simpan.
4. `/ringkas` untuk ringkasan laci, `/stok` untuk stok cup.
5. `/tutup 200rb 30rb`: angka pertama = **uang fisik yang tersisa di laci** setelah setoran,
   angka kedua = **setoran** ke pemilik. Lihat selisihnya.
6. Dari HP admin: `/laporan`. Tunjukkan juga bahwa data dari Telegram muncul di web.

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
