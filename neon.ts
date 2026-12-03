import { defineConfig } from "@neon/config/v1";

// Backend API Web Magang DPMPTSP (Hono + Postgres) yang berjalan di Neon Functions.
// Deploy:  neon deploy --env .env
export default defineConfig({
  functions: {
    magang: {
      name: "API Magang DPMPTSP",
      source: "src/index.ts",
      env: {
        // Password panel admin (wajib). Isi di file .env, jangan di-commit.
        ADMIN_PASSWORD: { value: process.env.ADMIN_PASSWORD, required: true },
        // Domain web yang boleh memanggil API, pisahkan dengan koma. "*" = semua.
        ALLOWED_ORIGIN: { value: process.env.ALLOWED_ORIGIN ?? "*", required: false },
        // Batas ukuran tiap file (MB), samakan dengan MAKS_FILE_MB di js/config.js
        MAKS_FILE_MB: { value: process.env.MAKS_FILE_MB ?? "10", required: false },
      },
    },
  },
});
