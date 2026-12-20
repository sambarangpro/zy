# Rancangan fitur "Coba di Badan" (Google Virtual Try-On)

Status: rancangan, belum dikerjakan. Disusun 20 Desember 2026.

## 1. Tujuan

Pelanggan yang sudah mendesain seragam di Studio bisa melihat **dirinya sendiri memakai desain itu** dari satu foto. Hasilnya bisa disimpan atau dikirim ke ZY lewat WhatsApp, supaya pelanggan lebih yakin sebelum memesan.

## 2. Alur pelanggan

1. Di Studio ada satu tombol **"Coba di badan"** di baris tombol atas, dekat tombol unduh. Tombol ini tidak dibuat ganda di tempat lain.
2. Muncul penjelasan singkat dan persetujuan. Pelanggan harus mencentang persetujuan sebelum lanjut:
   - foto dikirim ke Google untuk diproses;
   - foto tidak disimpan oleh ZY;
   - hasilnya gambaran AI, bukan hasil jahitan.
3. Pelanggan mengambil foto (kamera HP) atau memilih foto dari galeri. Ada panduan pose: badan tegak menghadap kamera, terlihat dari kepala sampai pinggang atau lutut, cahaya terang, dan memakai baju yang tidak terlalu tebal.
4. Gambar diproses sekitar 10–20 detik, dengan tulisan "Sedang memakaikan desain…".
5. Hasil tampil dengan label kecil **"Gambaran AI, bukan hasil jahitan"**. Ada tiga tombol:
   - **Simpan foto**
   - **Kirim ke ZY (WhatsApp)**, dengan pesan berisi nama model dan ringkasan desain
   - **Coba lagi**, dengan keterangan sisa kesempatan hari ini

## 3. Cara kerja teknis

### Di browser (Studio)

- **Gambar baju** diambil dari tampak depan desain dengan fungsi yang sudah ada, `renderSides()` (dipakai juga untuk unduhan dan SPK). Hasilnya sama persis dengan yang dilihat pelanggan, lengkap dengan warna, logo, bordir, dan sablon. Ukurannya ±1024 px, format JPEG.
- **Foto pelanggan** diperkecil dulu menjadi maks. 1024 px, format JPEG, supaya cepat terkirim dan hemat kuota internet.
- Kedua gambar dikirim ke `POST /api/coba-baju` di situs Vercel (zy-livid.vercel.app). Situs GitHub Pages juga memanggil alamat Vercel yang sama.

### Di server (Vercel Function)

- Berkas baru `api/coba-baju.ts` di proyek yang sama. Vercel menjalankannya otomatis, jadi tidak perlu server terpisah.
- Tugas server:
  1. Memastikan permintaan datang dari situs ZY (zy-livid.vercel.app dan sambarangpro.github.io).
  2. Memeriksa ukuran gambar (maks. ±2 MB per gambar).
  3. Memeriksa batas pemakaian (lihat bagian 5).
  4. Memanggil Google Vertex AI, model `virtual-try-on-001`, dengan foto orang dan foto baju sebagai masukan.
  5. Mengirim hasil gambar kembali ke browser. **Tidak ada foto yang disimpan.**
- Kunci Google (service account) disimpan di **Environment Variables Vercel**, tidak pernah di kode atau di aplikasi yang dibuka pelanggan.
- Pemanggilan Google dipisah di satu fungsi saja. Kalau Google mengganti modelnya (ada laporan rencana penggantian ke model gambar Gemini), cukup bagian itu yang diubah.

### Uji coba

- Server diuji di **alamat pratinjau Vercel** (tiap cabang atau commit mendapat alamat uji) sebelum dibuka di situs utama.
- Tombol "Coba di badan" bisa disembunyikan dari pelanggan dulu, lalu dinyalakan dari Dasbor Admin setelah siap.

## 4. Biaya

- Harga Google: **US$0,06 per gambar, ±Rp1.000.** Harga ini perlu dicek lagi di kalkulator harga Google Cloud.
- Contoh: 300 kali coba per bulan ≈ Rp300 ribu per bulan.
- Biaya Vercel untuk fungsi kecil seperti ini biasanya masih masuk paket gratis.

## 5. Pengaman biaya dan penyalahgunaan

- **Batas per pelanggan:** misalnya 3 kali per hari per perangkat.
- **Batas total per hari:** misalnya 100 gambar per hari (±Rp100 ribu). Lewat dari itu, tombol menampilkan "Coba lagi besok".
- Penghitung batas butuh penyimpanan kecil. Pilihannya Upstash Redis atau Vercel KV, keduanya ada paket gratis.
- **Peringatan anggaran di Google Cloud:** email otomatis bila tagihan bulanan mendekati batas yang Bapak tentukan.
- Pilihan tambahan: pelanggan mengisi nomor WhatsApp sebelum mencoba. Ini mengurangi penyalahgunaan sekaligus memberi ZY kontak calon pembeli.

## 6. Privasi

- Persetujuan wajib dicentang sebelum foto dikirim.
- Foto tidak disimpan di server ZY, dan tidak dicatat di log.
- Ketentuan penggunaan data di Google Cloud (apakah foto dipakai untuk melatih AI dan berapa lama disimpan) perlu dicek dan ditulis singkat di kebijakan privasi situs.

## 7. Yang perlu Bapak siapkan

Langkah-langkah ini memakai akun dan pembayaran Bapak, jadi **Bapak sendiri yang mengklik**. Saya hanya memandu langkah demi langkah dan tidak memegang kunci atau data kartu.

1. Buat atau masuk ke akun **Google Cloud** dan aktifkan pembayaran. Akun baru biasanya mendapat kredit gratis untuk uji coba.
2. Buat project (misalnya "zy-coba-baju") dan aktifkan **Vertex AI API**.
3. Pasang **peringatan anggaran**, misalnya Rp300 ribu per bulan.
4. Buat **service account** dengan izin Vertex AI User, lalu unduh kuncinya (berkas JSON).
5. Di dasbor **Vercel**, masukkan isi kunci itu ke Environment Variables proyek zy.
6. Bila memakai batas harian: buat database gratis Upstash Redis dan hubungkan ke Vercel.

## 8. Urutan kerja

1. Bapak menyiapkan akun (bagian 7).
2. Saya membuat `api/coba-baju.ts` dan mengujinya di alamat pratinjau Vercel dengan foto uji.
3. Saya membuat tombol, layar persetujuan, kamera, dan layar hasil di Studio, termasuk tampilan HP dan iPad.
4. Uji bersama di HP Bapak, dengan tombol masih tersembunyi dari pelanggan.
5. Tombol dinyalakan untuk umum dari Dasbor Admin.

## 9. Keputusan yang perlu Bapak ambil

- Batas per pelanggan per hari (usul: 3) dan batas total per hari (usul: 100).
- Apakah pelanggan wajib mengisi nomor WhatsApp sebelum mencoba?
- Apakah fitur ini untuk semua model (kaos, raglan, PDH) atau dicoba di satu model dulu?
- Untuk penjualan ke konveksi lain: biaya Google ditanggung tiap konveksi lewat akunnya sendiri, atau termasuk harga langganan?

## 10. Risiko

- **Logo bisa sedikit berubah bentuk** dan ukuran badan tidak diukur. Karena itu ada label "gambaran AI".
- **Model Google bisa diganti atau dihentikan.** Pemanggilannya sudah dipisah supaya mudah dipindah ke model lain.
- **Tagihan membengkak bila disalahgunakan.** Dicegah dengan batas harian dan peringatan anggaran.
- **Foto orang lain diunggah tanpa izin.** Persetujuan dan ketentuan penggunaan menjadi pegangan, dan foto tidak disimpan.
