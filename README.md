# Web Magang DPMPTSP

Sistem pendaftaran dan pemantauan magang untuk **peserta** dan **admin** DPMPTSP Kabupaten Banyumas.
Frontend: HTML, CSS, JavaScript. Backend: **Neon** (PostgreSQL + Neon Function, Hono).

## Struktur

| File | Fungsi |
|---|---|
| `index.html` | Beranda (statistik, alur, persyaratan, kontak person) |
| `daftar.html` | Formulir pendaftaran Mandiri / Kelompok + unggah dokumen (maks. 10 MB per file) |
| `status.html` | Cek status, pemulihan kode, kirim perbaikan, unduh Sertifikat / Surat Keterangan |
| `admin.html` | Panel admin: kelola pendaftar, kotak masuk, unggah Sertifikat & Surat Keterangan, unduh CSV |
| `js/config.js` | Pengaturan instansi, kontak, dan **`API_URL`** |
| `js/api.js` | Lapisan komunikasi ke API (tidak perlu diubah) |
| `neon.ts` | Konfigurasi Neon Function |
| `src/index.ts` | Backend API (semua aksi: daftar, status, admin, file) |
| `src/schema.ts`, `db/schema.sql` | Skema database (dibuat otomatis saat API pertama dipanggil) |

## Database (Neon)

Tabel: `pendaftaran` (data peserta & anggota), `dokumen` (berkas & sertifikat, disimpan sebagai `bytea`), `pesan` (riwayat pesan admin/peserta).
Hanya PDF/JPG/PNG yang diterima dan isi file diperiksa di server. Tautan dokumen berupa UUID acak.

## Deploy backend

1. Pasang [Neon CLI](https://neon.com/docs) dan login (`neon auth`).
2. Di folder ini: `npm install`
3. `cp .env.example .env`, lalu isi `ADMIN_PASSWORD` (dan `ALLOWED_ORIGIN` = domain web Anda).
4. `neon link` dan pilih project **magang-dpmptsp** (region `aws-ap-southeast-1`).
5. `neon deploy --env .env` -> mencetak `invocation_url`.
6. Isi `API_URL` di `js/config.js` dengan URL tersebut, lalu perbarui nomor WhatsApp `KONTAK_PERSON`.
7. Unggah folder web (HTML/CSS/JS) ke hosting statis (Vercel, Netlify, GitHub Pages, dll.).

Cek cepat: buka `invocation_url` di browser, harus tampil `{"ok":true,...}`.

## Catatan

- Selama `API_URL` kosong, web memakai penyimpanan lokal browser (hanya untuk uji coba).
- Password admin default mode lokal (`admin123`) tidak berlaku saat memakai Neon.
- Jika dokumen makin banyak, pindahkan file ke Neon Object Storage agar database tetap ringan.
