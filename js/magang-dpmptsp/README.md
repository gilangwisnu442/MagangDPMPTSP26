# Web Magang DPMPTSP

Web pendaftaran magang dengan 2 peran: **peserta** dan **admin**. Dibuat dengan HTML, CSS, dan JavaScript biasa (tanpa framework). Database memakai **Google Sheets**, jadi admin bisa melihat dan mengedit data seperti Excel.

## Isi folder

| File | Fungsi |
|---|---|
| `index.html` | Beranda (hero, statistik, alur, persyaratan) + tombol Cek Status / Daftar |
| `daftar.html` | Formulir pendaftaran, pilihan **Mandiri** atau **Kelompok**, unggah dokumen, lalu muncul **kode** |
| `status.html` | Cek status dengan kode, lihat pesan admin, kirim perbaikan dokumen |
| `admin.html` | Login admin, daftar peserta, kotak masuk, terima/tolak, minta perbaikan, unduh CSV |
| `js/config.js` | **Satu-satunya file yang perlu diedit** (nama instansi, alamat API, bidang magang) |
| `apps-script/Code.gs` | Kode backend yang ditempel ke Google Apps Script |

## Cara 1: Coba dulu (Mode Demo), tanpa pasang apa pun

1. Buka `index.html` dengan klik dua kali (atau lewat Live Server di VS Code).
2. Coba daftar, simpan kodenya, lalu cek di halaman Cek Status.
3. Buka `admin.html`, password demo: **admin123**. Klik **+ Isi Data Contoh** bila ingin data awal.

Di mode ini data hanya tersimpan di browser yang dipakai. Cocok untuk uji coba, belum untuk dipakai sungguhan.

## Cara 2: Mode Asli (data masuk ke Google Sheets)

1. **Buat Google Sheet baru** (kosong), beri nama misalnya "Database Magang".
2. Menu **Extensions > Apps Script**. Hapus isi bawaan, tempel seluruh isi `apps-script/Code.gs`, lalu simpan.
3. Pilih fungsi **`setup`** di bagian atas editor, klik **Run**, dan setujui izin akses (Sheets, Drive, dan Gmail untuk email pemberitahuan).
4. Buka **Project Settings (ikon roda gigi) > Script Properties**, ubah `ADMIN_PASSWORD` menjadi password admin yang kuat.
5. Klik **Deploy > New deployment > Web app**:
   - Execute as: **Me**
   - Who has access: **Anyone**
   - Klik Deploy, lalu salin **Web app URL**.
6. Buka `js/config.js`, isi `API_URL: "URL-yang-tadi-disalin"`.
7. Selesai. Sekarang semua pendaftaran masuk ke lembar **Pendaftaran** di Google Sheet, dan file dokumen tersimpan di folder Drive **Dokumen Magang**.

Setelah mengubah `Code.gs` di kemudian hari, lakukan **Deploy > Manage deployments > Edit > New version**.

## Cara menayangkan online (gratis)

Unggah seluruh folder ini ke salah satu: **Netlify** (drag & drop folder), **GitHub Pages**, atau **Cloudflare Pages**. Bagikan alamat web ke calon peserta, dan simpan alamat `/admin.html` untuk petugas.

## Status peserta

`Menunggu Verifikasi` → `Perlu Perbaikan` (bila admin meminta revisi) → `Diterima` / `Ditolak` → `Sedang Magang` → `Selesai`

Bila peserta mengirim perbaikan, status otomatis kembali ke *Menunggu Verifikasi* dan muncul di **Kotak Masuk** admin.

## Catatan keamanan

- Ganti password admin sebelum dipakai sungguhan.
- Dokumen di Drive bisa dibuka oleh siapa pun yang memegang tautannya (diperlukan agar admin bisa membukanya dari panel). Tautan tidak ditampilkan ke peserta lain.
- Kode pendaftaran bersifat acak dan sulit ditebak, tetapi anggap sebagai "kunci" peserta.
