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

Mengatur password karyawan: login sebagai admin, buka **Pengguna**, edit `karyawan_uji`, isi
password baru (minimal 8 karakter), simpan. Bila akun belum ada, buat dengan tombol **Buat Pengguna Baru**
dan peran *karyawan*.

Untuk Telegram: HP admin sudah tertaut. HP karyawan kirim `/start` ke bot untuk melihat Chat ID,
lalu dari HP admin kirim `/tautkan karyawan_uji <chat_id>`.

## 3. Skenario demo web

Karyawan (login `karyawan_uji`):

1. **Buka shift**: pilih lokasi *toko*, isi modal awal laci (misal Rp100.000).
2. **Tally Penjualan**: tambah beberapa menu, misal Matcha OG 5 dan Sie Teh L 12.
3. **Nontunai**: catat QRIS Rp30.000.
4. **Belanja Laci**: catat es batu Rp15.000.
5. **Uang JNE**: catat Rp50.000.
6. **Stok Cup**: tunjukkan pemakaian cup terhitung otomatis dari penjualan.
7. **Tutup shift**: isi setoran dan uang fisik akhir. Tunjukkan bahwa karyawan baru melihat
   *selisih* setelah menutup (blind count), lalu isi alasan bila ada selisih.

Admin (logout, login `admin`):

1. **Dashboard & Laporan**: penjualan, laba kotor (HPP 40%), komisi JNE, laba bersih hari ini.
2. **Semua Shift**: buka shift tadi, tunjukkan rincian dan selisihnya.
3. **Ekspedisi JNE**: kewajiban setor ke JNE dan komisi 20%.
4. **Audit Log**: tunjukkan semua aksi tercatat, lalu tekan **Verifikasi Rantai Hash**
   (hasilnya valid). Jelaskan bahwa data lama tidak bisa diubah diam-diam.
5. (Opsional) Koreksi: void satu baris penjualan dengan alasan, lalu tunjukkan jejaknya di audit log.

## 4. Skenario demo Telegram (dari HP karyawan)

1. `/buka 100rb` lalu tekan ✅ Simpan.
2. `/jual matcha og 5, sie teh l 12` lalu ✅ Simpan.
3. Chat biasa: `tadi laku americano 2 sama es teh kecil 3, beli es batu 15rb`. Bot (Gemini)
   menebak isinya dan meminta konfirmasi. Tekan ✅ Simpan.
4. `/ringkas` untuk ringkasan shift, `/stok` untuk stok cup.
5. `/tutup 30rb 200rb` (setoran 30 ribu, uang fisik akhir 200 ribu), lalu lihat selisih.
6. Dari HP admin: `/laporan`. Tunjukkan juga bahwa data dari Telegram muncul di web.

## 5. Kalau ada masalah

| Gejala | Penyebab dan solusi |
| --- | --- |
| Web tidak bisa dibuka / login gagal "Network Error" | Jendela backend atau frontend tertutup. Jalankan lagi `jalankan.ps1`. |
| `address already in use` / port 8000 atau 5173 terpakai | Server lama masih jalan. Tutup jendela lama, atau restart laptop. |
| Backend error koneksi database | PostgreSQL mati. Nyalakan service `postgresql-x64-18`. |
| Bot tidak membalas | Terminal bot tertutup, atau laptop tidak terhubung internet. Jalankan lagi perintah bot. |
| Bot membalas "belum terdaftar" | Chat ID belum ditautkan. Admin kirim `/tautkan <username> <chat_id>`. |
| Karyawan ditolak login "di luar jam akses" | Jam akses default 06:00–23:00. Ubah di menu **Pengaturan**, atau login sebagai admin. |
| Gemini tidak menebak / lambat | Kuota gratis atau internet. Bot tetap jalan dengan parser cadangan; pakai perintah `/jual`. |
| Login dikunci "terlalu banyak percobaan" | 5x salah password dalam 5 menit. Tunggu 5 menit. |
