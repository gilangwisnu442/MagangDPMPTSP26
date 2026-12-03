-- Skema database Web Magang DPMPTSP (Neon / PostgreSQL).
-- Skema ini DIJALANKAN OTOMATIS oleh API (src/index.ts) saat pertama kali dipanggil.
-- File ini hanya dokumentasi / untuk dijalankan manual bila diperlukan.

CREATE TABLE IF NOT EXISTS pendaftaran (
  kode          text PRIMARY KEY,
  tipe          text NOT NULL CHECK (tipe IN ('mandiri','kelompok')),
  status        text NOT NULL DEFAULT 'Menunggu Verifikasi'
                CHECK (status IN ('Menunggu Verifikasi','Perlu Perbaikan','Diterima','Ditolak','Sedang Magang','Selesai')),
  nama          text NOT NULL,
  instansi      text NOT NULL,
  jurusan       text NOT NULL,
  nim           text,
  email         text NOT NULL,
  telp          text NOT NULL,
  bidang        text,
  tgl_mulai     date,
  tgl_selesai   date,
  anggota       jsonb NOT NULL DEFAULT '[]'::jsonb,
  catatan       text NOT NULL DEFAULT '',
  belum_dibaca  boolean NOT NULL DEFAULT true,
  dibuat        timestamptz NOT NULL DEFAULT now(),
  diperbarui    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS dokumen (
  id        uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kode      text NOT NULL REFERENCES pendaftaran(kode) ON DELETE CASCADE,
  kategori  text NOT NULL CHECK (kategori IN ('berkas','kelulusan')),
  jenis     text NOT NULL,
  nama      text NOT NULL,
  mime      text NOT NULL,
  ukuran    integer NOT NULL DEFAULT 0,
  isi       bytea NOT NULL,
  dibuat    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (kode, kategori, jenis)
);

CREATE TABLE IF NOT EXISTS pesan (
  id     bigserial PRIMARY KEY,
  kode   text NOT NULL REFERENCES pendaftaran(kode) ON DELETE CASCADE,
  dari   text NOT NULL CHECK (dari IN ('admin','peserta')),
  teks   text NOT NULL,
  waktu  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_pendaftaran_email  ON pendaftaran (lower(email));
CREATE INDEX IF NOT EXISTS idx_pendaftaran_status ON pendaftaran (status);
CREATE INDEX IF NOT EXISTS idx_pesan_kode         ON pesan (kode, waktu);
CREATE INDEX IF NOT EXISTS idx_dokumen_kode       ON dokumen (kode);
