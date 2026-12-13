# Hasil uji end-to-end SOFEL

Target: `https://shop-3-f-ledger-sofel.vercel.app` · Waktu: 2026-12-13 21:16 · Lulus **73/73** · Durasi 29.8 detik

| No | Kelompok | Skenario | Hasil |
| --- | --- | --- | --- |
| 1 | Autentikasi & otorisasi | Server hidup (GET /health) | Lulus |
| 2 | Autentikasi & otorisasi | Login admin dengan password benar | Lulus |
| 3 | Autentikasi & otorisasi | Login dengan password salah ditolak (401) | Lulus |
| 4 | Autentikasi & otorisasi | Akses tanpa token ditolak (401) | Lulus |
| 5 | Autentikasi & otorisasi | Token palsu ditolak (401) | Lulus |
| 6 | Autentikasi & otorisasi | Admin membuat akun karyawan e2e_kar1_171378 | Lulus |
| 7 | Autentikasi & otorisasi | Admin membuat akun karyawan e2e_kar2_171378 | Lulus |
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
