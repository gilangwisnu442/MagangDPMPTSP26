/* ============================================================
   PENGATURAN WEB MAGANG
   Cukup ubah file ini untuk menyesuaikan, tidak perlu coding.
   ============================================================ */
window.APP_CONFIG = {
  // Nama instansi yang tampil di judul & header
  NAMA_INSTANSI: "DPMPTSP Kabupaten Banyumas",
  NAMA_SINGKAT: "DPMPTSP Banyumas",

  // Logo resmi DPMPTSP Banyumas
  LOGO_URL: "assets/logo-dpmptsp.png",

  // Alamat API (Neon Function) setelah `neon deploy`, contoh:
  // "https://br-xxxx-magang.compute.c-5.ap-southeast-1.aws.neon.tech"
  // Kosong = mode lokal (data hanya di browser, untuk uji coba).
  API_URL: "https://br-falling-brook-bil7r3im-magang.compute.c-5.ap-southeast-1.aws.neon.tech",

  // Batas ukuran tiap file yang diunggah (MB)
  MAKS_FILE_MB: 10,

  // Ketentuan periode & batas pengajuan magang
  PERIODE_MAGANG: {
    statusBuka: "Dibuka Sepanjang Tahun",
    keterangan: "Pendaftaran dibuka sepanjang tahun menyesuaikan ketersediaan kuota penempatan kantor.",
    minimalHariSebelumMulai: 0
  },

  // Kontak Person Konfirmasi Peserta Magang
  KONTAK_PERSON: {
    nama: "Mbak Reni",
    jabatan: "Koordinator Magang DPMPTSP",
    whatsapp: "6285740312889",
    nomorTampil: "+62 857-4031-2889",
    catatan: "Konfirmasi berkas & jadwal penempatan (+62 857-4031-2889)"
  },

  // Pilihan bidang penempatan magang (silakan ubah sesuai bidang di kantor)
  BIDANG: [
    "Sekretariat / Umum & Kepegawaian",
    "Bidang Penanaman Modal",
    "Bidang Pelayanan Perizinan",
    "Bidang Pengaduan, Data & Informasi",
    "Bidang Pengendalian & Evaluasi",
    "Tidak ada preferensi"
  ]
};
