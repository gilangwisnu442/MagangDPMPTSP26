/* ============================================================
   PENGATURAN WEB MAGANG
   Cukup ubah file ini untuk menyesuaikan, tidak perlu coding.
   ============================================================ */
window.APP_CONFIG = {
  // Nama instansi yang tampil di judul & header
  NAMA_INSTANSI: "DPMPTSP Kabupaten Banyumas",
  NAMA_SINGKAT: "DPMPTSP Banyumas",

  // Alamat "Web App" dari Google Apps Script (lihat README.md langkah 3).
  // Kalau DIKOSONGKAN -> web jalan dalam MODE DEMO (data tersimpan di browser saja).
  API_URL: "",

  // Password admin untuk MODE DEMO saja.
  // Untuk mode asli, password diatur di Google Apps Script (Script Properties).
  DEMO_ADMIN_PASSWORD: "admin123",

  // Batas ukuran tiap file yang diunggah (MB)
  MAKS_FILE_MB: 5,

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
