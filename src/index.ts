import { Hono } from "hono";
import { cors } from "hono/cors";
import { Pool } from "pg";
import { attachDatabasePool } from "@neon/functions";
import { createHash, randomInt, timingSafeEqual } from "node:crypto";
import { SCHEMA_SQL } from "./schema";

/* ============================================================
   API Web Magang DPMPTSP (Neon Function + Postgres)
   Kontrak sama dengan js/api.js:
   POST /  {action, ...}  ->  {ok:true,data} | {ok:false,error}
   GET /file/:id          ->  isi dokumen
   ============================================================ */

const STATUS = ["Menunggu Verifikasi", "Perlu Perbaikan", "Diterima", "Ditolak", "Sedang Magang", "Selesai"];
const MAKS_FILE = (Number(process.env.MAKS_FILE_MB) || 10) * 1024 * 1024;
const MAKS_BODY = 80 * 1024 * 1024;

const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 5 });
attachDatabasePool(pool);

/* ---------- Migrasi otomatis (idempoten) ---------- */
let siap: Promise<void> | null = null;
function pastikanSkema() {
  if (!siap) {
    siap = (async () => {
      const c = await pool.connect();
      try {
        await c.query("BEGIN");
        await c.query("SELECT pg_advisory_xact_lock(727201)");
        await c.query(SCHEMA_SQL);
        await c.query("COMMIT");
      } catch (e) {
        await c.query("ROLLBACK").catch(() => {});
        throw e;
      } finally {
        c.release();
      }
    })().catch((e) => {
      siap = null; // coba lagi di request berikutnya
      throw e;
    });
  }
  return siap;
}

/* ---------- Utilitas ---------- */
class HttpError extends Error {
  constructor(public status: number, msg: string) { super(msg); }
}
const gagal = (status: number, msg: string): never => { throw new HttpError(status, msg); };

const str = (v: any, max: number) => String(v == null ? "" : v).trim().slice(0, max);
const wajib = (v: any, max: number, label: string) => {
  const s = str(v, max);
  if (!s) gagal(400, `${label} wajib diisi.`);
  return s;
};
const tglOk = (v: any, label: string) => {
  const s = str(v, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s) || isNaN(Date.parse(s))) gagal(400, `${label} tidak valid.`);
  return s;
};

function ip(c: any) {
  const x = c.req.header("x-forwarded-for") || c.req.header("x-real-ip") || "";
  return String(x).split(",")[0].trim() || "unknown";
}

/* Pembatas percobaan sederhana (per isolate) */
const percobaan = new Map<string, { n: number; sampai: number }>();
function batasi(kunci: string, maks: number, jendelaMs = 10 * 60 * 1000) {
  const now = Date.now();
  const e = percobaan.get(kunci);
  if (e && e.sampai > now && e.n >= maks) gagal(429, "Terlalu banyak percobaan. Coba lagi beberapa menit lagi.");
  return {
    catat() {
      const cur = percobaan.get(kunci);
      if (!cur || cur.sampai <= now) percobaan.set(kunci, { n: 1, sampai: now + jendelaMs });
      else cur.n++;
    },
    reset() { percobaan.delete(kunci); },
  };
}

function cekAdmin(c: any, pw: any) {
  const asli = process.env.ADMIN_PASSWORD;
  if (!asli) gagal(500, "Server belum dikonfigurasi (ADMIN_PASSWORD kosong).");
  const b = batasi("adm:" + ip(c), 8);
  const a = createHash("sha256").update(String(pw || "")).digest();
  const d = createHash("sha256").update(String(asli)).digest();
  if (!pw || !timingSafeEqual(a, d)) { b.catat(); gagal(401, "Password salah."); }
  b.reset();
}

/* ---------- Validasi & penyimpanan file ---------- */
const MIME: Record<string, string> = { pdf: "application/pdf", jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png" };

function siapkanFile(f: any) {
  const nama = wajib(f && f.nama, 200, "Nama file").replace(/[\\/\r\n]/g, "_");
  const jenis = wajib(f && f.jenis, 100, "Jenis dokumen");
  const ext = (nama.split(".").pop() || "").toLowerCase();
  if (!MIME[ext]) gagal(400, `Format file "${nama}" tidak didukung. Gunakan PDF, JPG, atau PNG.`);
  const data = String((f && f.data) || "");
  if (!data) gagal(400, `File "${nama}" kosong.`);
  const buf = Buffer.from(data, "base64");
  if (!buf.length) gagal(400, `File "${nama}" kosong.`);
  if (buf.length > MAKS_FILE) gagal(413, `Ukuran file "${nama}" melebihi batas ${Math.round(MAKS_FILE / 1048576)} MB.`);
  const h = buf.subarray(0, 4);
  const sah =
    (ext === "pdf" && h.toString("latin1") === "%PDF") ||
    ((ext === "jpg" || ext === "jpeg") && h[0] === 0xff && h[1] === 0xd8 && h[2] === 0xff) ||
    (ext === "png" && h[0] === 0x89 && h[1] === 0x50 && h[2] === 0x4e && h[3] === 0x47);
  if (!sah) gagal(400, `Isi file "${nama}" tidak sesuai dengan formatnya.`);
  return { jenis, nama, mime: MIME[ext], buf };
}

async function simpanDokumen(db: any, kode: string, kategori: string, daftar: any[]) {
  const hasil: string[] = [];
  for (const raw of daftar) {
    const f = siapkanFile(raw);
    await db.query(
      `INSERT INTO dokumen (kode, kategori, jenis, nama, mime, ukuran, isi)
       VALUES ($1,$2,$3,$4,$5,$6,$7)
       ON CONFLICT (kode, kategori, jenis)
       DO UPDATE SET nama = EXCLUDED.nama, mime = EXCLUDED.mime, ukuran = EXCLUDED.ukuran,
                     isi = EXCLUDED.isi, dibuat = now(), id = gen_random_uuid()`,
      [kode, kategori, f.jenis, f.nama, f.mime, f.buf.length, f.buf]
    );
    hasil.push(f.jenis);
  }
  return hasil;
}

async function transaksi<T>(fn: (db: any) => Promise<T>): Promise<T> {
  const c = await pool.connect();
  try {
    await c.query("BEGIN");
    const r = await fn(c);
    await c.query("COMMIT");
    return r;
  } catch (e) {
    await c.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    c.release();
  }
}

/* ---------- Pembacaan data ---------- */
const KOLOM = `kode, tipe, status, nama, instansi, jurusan, nim, email, telp, bidang,
  to_char(tgl_mulai,'YYYY-MM-DD') AS tgl_mulai, to_char(tgl_selesai,'YYYY-MM-DD') AS tgl_selesai,
  anggota, catatan, belum_dibaca, dibuat, diperbarui`;

async function muat(base: string, kodes: string[] | null) {
  const p = kodes
    ? await pool.query(`SELECT ${KOLOM} FROM pendaftaran WHERE kode = ANY($1) ORDER BY diperbarui DESC`, [kodes])
    : await pool.query(`SELECT ${KOLOM} FROM pendaftaran ORDER BY diperbarui DESC`);
  if (!p.rows.length) return [];
  const ks = p.rows.map((r: any) => r.kode);
  const d = await pool.query(`SELECT id, kode, kategori, jenis, nama FROM dokumen WHERE kode = ANY($1) ORDER BY dibuat`, [ks]);
  const m = await pool.query(`SELECT kode, dari, teks, waktu FROM pesan WHERE kode = ANY($1) ORDER BY waktu, id`, [ks]);
  const dok = new Map<string, any[]>(), pes = new Map<string, any[]>();
  for (const r of d.rows) (dok.get(r.kode) || dok.set(r.kode, []).get(r.kode)!).push(r);
  for (const r of m.rows) (pes.get(r.kode) || pes.set(r.kode, []).get(r.kode)!).push(r);
  const url = (x: any) => ({ jenis: x.jenis, nama: x.nama, url: `${base}/file/${x.id}` });
  return p.rows.map((r: any) => {
    const semua = dok.get(r.kode) || [];
    return {
      kode: r.kode, tipe: r.tipe, status: r.status, nama: r.nama, instansi: r.instansi, jurusan: r.jurusan,
      nim: r.nim || "", email: r.email, telp: r.telp, bidang: r.bidang || "",
      tglMulai: r.tgl_mulai, tglSelesai: r.tgl_selesai, anggota: r.anggota || [], catatan: r.catatan || "",
      belumDibaca: r.belum_dibaca, dibuat: r.dibuat.toISOString(), diperbarui: r.diperbarui.toISOString(),
      dokumen: semua.filter((x) => x.kategori === "berkas").map(url),
      dokumenKelulusan: semua.filter((x) => x.kategori === "kelulusan").map(url),
      pesan: (pes.get(r.kode) || []).map((x) => ({ dari: x.dari, teks: x.teks, waktu: x.waktu.toISOString() })),
    };
  });
}

/* Versi publik (peserta): tanpa email/telp/catatan, tanpa tautan berkas pribadi */
const aman = (a: any) => ({
  kode: a.kode, tipe: a.tipe, status: a.status, nama: a.nama, nim: a.nim, jurusan: a.jurusan, instansi: a.instansi,
  bidang: a.bidang, tglMulai: a.tglMulai, tglSelesai: a.tglSelesai, dibuat: a.dibuat, diperbarui: a.diperbarui,
  jumlahAnggota: (a.anggota || []).length,
  dokumen: a.dokumen.map((d: any) => ({ jenis: d.jenis, nama: d.nama })),
  dokumenKelulusan: a.dokumenKelulusan,
  pesan: a.pesan,
});

async function satu(base: string, kode: string) {
  const [a] = await muat(base, [kode]);
  if (!a) gagal(404, "Data tidak ditemukan.");
  return a;
}

const normKode = (k: any) => str(k, 30).toUpperCase();

/* ---------- Aksi ---------- */
const AKSI: Record<string, (c: any, b: any, base: string) => Promise<any>> = {
  async submit(_c, b) {
    const f = b.form || {};
    const tipe = f.tipe === "kelompok" ? "kelompok" : f.tipe === "mandiri" ? "mandiri" : gagal(400, "Jalur pendaftaran tidak valid.");
    const nama = wajib(f.nama, 150, "Nama"), instansi = wajib(f.instansi, 200, "Asal sekolah/universitas");
    const jurusan = wajib(f.jurusan, 150, "Jurusan"), nim = wajib(f.nim, 50, "NIM/NIS");
    const email = wajib(f.email, 200, "Email").toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(email)) gagal(400, "Format email tidak valid.");
    const telp = wajib(f.telp, 20, "Nomor WhatsApp");
    if (!/^[0-9+\-\s]{8,16}$/.test(telp)) gagal(400, "Nomor WhatsApp tidak valid.");
    const mulai = tglOk(f.tglMulai, "Tanggal mulai"), selesai = tglOk(f.tglSelesai, "Tanggal selesai");
    if (selesai < mulai) gagal(400, "Tanggal selesai tidak boleh sebelum tanggal mulai.");
    const bidang = str(f.bidang, 150);

    let anggota: any[] = [];
    if (tipe === "kelompok") {
      const arr = Array.isArray(f.anggota) ? f.anggota : [];
      if (!arr.length || arr.length > 30) gagal(400, "Kelompok harus memiliki 1 sampai 30 anggota selain ketua.");
      anggota = arr.map((m: any) => ({
        nama: wajib(m && m.nama, 150, "Nama anggota"), nim: wajib(m && m.nim, 50, "NIM anggota"),
        jurusan: wajib(m && m.jurusan, 150, "Jurusan anggota"),
      }));
    }
    const dok = Array.isArray(f.dokumen) ? f.dokumen : [];
    if (dok.length > 10) gagal(400, "Terlalu banyak dokumen.");
    if (!dok.length) gagal(400, "Dokumen persyaratan belum diunggah.");

    batasi("kirim:" + ip(_c), 20, 60 * 60 * 1000).catat();

    return transaksi(async (db) => {
      const ch = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
      const d = new Date();
      const ym = String(d.getFullYear()).slice(2) + String(d.getMonth() + 1).padStart(2, "0");
      for (let i = 0; i < 8; i++) {
        let s = ""; for (let j = 0; j < 5; j++) s += ch[randomInt(ch.length)];
        const kode = `MGN-${ym}-${s}`;
        const r = await db.query(
          `INSERT INTO pendaftaran (kode, tipe, nama, instansi, jurusan, nim, email, telp, bidang, tgl_mulai, tgl_selesai, anggota)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) ON CONFLICT (kode) DO NOTHING`,
          [kode, tipe, nama, instansi, jurusan, nim, email, telp, bidang, mulai, selesai, JSON.stringify(anggota)]
        );
        if (r.rowCount) { await simpanDokumen(db, kode, "berkas", dok); return { kode }; }
      }
      return gagal(500, "Gagal membuat kode pendaftaran. Coba lagi.");
    });
  },

  async status(c, b, base) {
    const kode = normKode(b.kode);
    const [a] = kode ? await muat(base, [kode]) : [];
    if (!a) gagal(404, "Kode tidak ditemukan. Periksa kembali penulisannya atau gunakan fitur pemulihan kode.");
    return aman(a);
  },

  async recover(c, b) {
    const lim = batasi("pulih:" + ip(c), 15);
    const email = str(b.email, 200).toLowerCase(), nim = str(b.nim, 50).toLowerCase();
    if (!email || !nim) gagal(400, "Email dan NIM/NIS wajib diisi.");
    const r = await pool.query(
      `SELECT kode, nama, instansi, status, dibuat FROM pendaftaran
       WHERE lower(email) = $1 AND (lower(nim) = $2 OR EXISTS (
         SELECT 1 FROM jsonb_array_elements(anggota) m WHERE lower(m->>'nim') = $2))
       ORDER BY dibuat DESC`, [email, nim]);
    if (!r.rows.length) { lim.catat(); gagal(404, "Data tidak ditemukan. Pastikan Email dan NIM/NIS sesuai dengan saat pendaftaran."); }
    return r.rows.map((x: any) => ({ kode: x.kode, nama: x.nama, instansi: x.instansi, status: x.status, dibuat: x.dibuat.toISOString() }));
  },

  async revise(c, b, base) {
    const kode = normKode(b.kode);
    const dok = Array.isArray(b.dokumen) ? b.dokumen : [];
    if (dok.length > 10) gagal(400, "Terlalu banyak dokumen.");
    batasi("revisi:" + ip(c), 30, 60 * 60 * 1000).catat();
    await transaksi(async (db) => {
      const r = await db.query("SELECT status FROM pendaftaran WHERE kode = $1 FOR UPDATE", [kode]);
      if (!r.rows.length) gagal(404, "Kode tidak ditemukan.");
      if (r.rows[0].status === "Ditolak" || r.rows[0].status === "Selesai") gagal(400, "Pendaftaran ini sudah ditutup, perbaikan tidak dapat dikirim.");
      await simpanDokumen(db, kode, "berkas", dok);
      await db.query("INSERT INTO pesan (kode, dari, teks) VALUES ($1,'peserta',$2)",
        [kode, str(b.pesan, 2000) || "(Peserta mengirim perbaikan dokumen)"]);
      await db.query("UPDATE pendaftaran SET status='Menunggu Verifikasi', belum_dibaca=true, diperbarui=now() WHERE kode=$1", [kode]);
    });
    return aman(await satu(base, kode));
  },

  async stats() {
    const r = await pool.query(
      `SELECT count(*)::int AS total,
              count(*) FILTER (WHERE status='Menunggu Verifikasi')::int AS menunggu,
              count(*) FILTER (WHERE status='Diterima')::int AS diterima,
              count(*) FILTER (WHERE status='Sedang Magang')::int AS magang
       FROM pendaftaran`);
    return r.rows[0];
  },

  /* ---------- Admin ---------- */
  async list(c, b, base) { cekAdmin(c, b.pw); return muat(base, null); },

  async update(c, b, base) {
    cekAdmin(c, b.pw);
    const kode = normKode(b.kode);
    if (b.status !== undefined && b.status !== "" && !STATUS.includes(b.status)) gagal(400, "Status tidak valid.");
    const r = await pool.query(
      `UPDATE pendaftaran SET status = COALESCE(NULLIF($2,''), status),
              catatan = COALESCE($3, catatan), diperbarui = now() WHERE kode = $1`,
      [kode, b.status || "", b.catatan === undefined ? null : str(b.catatan, 4000)]);
    if (!r.rowCount) gagal(404, "Data tidak ditemukan.");
    return satu(base, kode);
  },

  async uploadGraduation(c, b, base) {
    cekAdmin(c, b.pw);
    const kode = normKode(b.kode);
    const dok = Array.isArray(b.dokumen) ? b.dokumen : [];
    if (!dok.length || dok.length > 4) gagal(400, "Pilih 1 sampai 4 dokumen untuk diunggah.");
    await transaksi(async (db) => {
      const r = await db.query("SELECT 1 FROM pendaftaran WHERE kode = $1 FOR UPDATE", [kode]);
      if (!r.rows.length) gagal(404, "Data peserta tidak ditemukan.");
      const jenis = await simpanDokumen(db, kode, "kelulusan", dok);
      await db.query("INSERT INTO pesan (kode, dari, teks) VALUES ($1,'admin',$2)",
        [kode, "Admin telah mengunggah dokumen penyelesaian magang (" + jenis.join(", ") + "). Silakan unduh pada halaman Cek Status."]);
      await db.query("UPDATE pendaftaran SET status = CASE WHEN $2 THEN 'Selesai' ELSE status END, diperbarui = now() WHERE kode = $1",
        [kode, !!b.setSelesai]);
    });
    return satu(base, kode);
  },

  async message(c, b, base) {
    cekAdmin(c, b.pw);
    const kode = normKode(b.kode);
    const teks = wajib(b.teks, 2000, "Pesan");
    if (b.status && !STATUS.includes(b.status)) gagal(400, "Status tidak valid.");
    await transaksi(async (db) => {
      const r = await db.query("SELECT 1 FROM pendaftaran WHERE kode = $1 FOR UPDATE", [kode]);
      if (!r.rows.length) gagal(404, "Data tidak ditemukan.");
      await db.query("INSERT INTO pesan (kode, dari, teks) VALUES ($1,'admin',$2)", [kode, teks]);
      await db.query("UPDATE pendaftaran SET status = COALESCE(NULLIF($2,''), status), diperbarui = now() WHERE kode = $1", [kode, b.status || ""]);
    });
    return satu(base, kode);
  },

  async read(c, b) {
    cekAdmin(c, b.pw);
    await pool.query("UPDATE pendaftaran SET belum_dibaca = false WHERE kode = $1", [normKode(b.kode)]);
    return true;
  },

  async delete(c, b) {
    cekAdmin(c, b.pw);
    const kodes = (Array.isArray(b.kodes) ? b.kodes : []).map(normKode).filter(Boolean).slice(0, 500);
    if (!kodes.length) return { dihapus: 0 };
    const r = await pool.query("DELETE FROM pendaftaran WHERE kode = ANY($1) AND status IN ('Ditolak','Selesai')", [kodes]);
    return { dihapus: r.rowCount };
  },
};

/* ---------- Aplikasi ---------- */
const app = new Hono();

const origins = String(process.env.ALLOWED_ORIGIN || "*").split(",").map((s) => s.trim()).filter(Boolean);
app.use("*", cors({ origin: origins.includes("*") ? "*" : origins, allowMethods: ["GET", "POST", "OPTIONS"], allowHeaders: ["Content-Type"], maxAge: 86400 }));

app.get("/", (c) => c.json({ ok: true, layanan: "API Web Magang DPMPTSP" }));

app.post("/", async (c) => {
  try {
    if (Number(c.req.header("content-length") || 0) > MAKS_BODY) gagal(413, "Ukuran permintaan terlalu besar.");
    let b: any;
    try { b = JSON.parse(await c.req.text()); } catch { gagal(400, "Permintaan tidak valid."); }
    const fn = Object.prototype.hasOwnProperty.call(AKSI, b && b.action) ? AKSI[b.action] : null;
    if (!fn) gagal(400, "Aksi tidak dikenal.");
    await pastikanSkema();
    const base = process.env.PUBLIC_BASE_URL || new URL(c.req.url).origin;
    return c.json({ ok: true, data: await fn!(c, b, base) });
  } catch (e: any) {
    if (e instanceof HttpError) return c.json({ ok: false, error: e.message }, e.status as any);
    console.error("[api]", e);
    return c.json({ ok: false, error: "Terjadi kesalahan di server." }, 500);
  }
});

/* Dokumen diakses lewat tautan acak (UUID) yang hanya muncul di respons
   admin (berkas pendaftar) atau di halaman Cek Status peserta (sertifikat). */
app.get("/file/:id", async (c) => {
  const id = c.req.param("id");
  if (!/^[0-9a-f-]{36}$/i.test(id)) return c.text("Tidak ditemukan", 404);
  try {
    await pastikanSkema();
    const r = await pool.query("SELECT nama, mime, isi FROM dokumen WHERE id = $1", [id]);
    if (!r.rows.length) return c.text("Tidak ditemukan", 404);
    const { nama, mime, isi } = r.rows[0];
    return new Response(isi, {
      headers: {
        "Content-Type": mime,
        "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(nama)}`,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, max-age=300",
        "Access-Control-Allow-Origin": "*",
      },
    });
  } catch (e) {
    console.error("[file]", e);
    return c.text("Terjadi kesalahan di server.", 500);
  }
});

export default app;
