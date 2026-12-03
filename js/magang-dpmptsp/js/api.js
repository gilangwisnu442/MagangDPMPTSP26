/* ============================================================
   Lapisan data. Satu antarmuka, dua mode:
   - MODE DEMO  : API_URL kosong  -> data disimpan di browser (localStorage)
   - MODE ASLI  : API_URL terisi  -> data disimpan di Google Sheets via Apps Script
   ============================================================ */
(function () {
  const C = window.APP_CONFIG;
  const DEMO = !C.API_URL;
  const KEY = "magang_demo_data_v1";

  const STATUS = ["Menunggu Verifikasi", "Perlu Perbaikan", "Diterima", "Ditolak", "Sedang Magang", "Selesai"];

  /* ---------- Utilitas umum ---------- */
  const U = {
    esc(s) {
      return String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
    },
    tgl(iso, denganJam) {
      if (!iso) return "-";
      const d = new Date(iso);
      if (isNaN(d)) return iso;
      const opt = { day: "numeric", month: "short", year: "numeric" };
      if (denganJam) { opt.hour = "2-digit"; opt.minute = "2-digit"; }
      return d.toLocaleDateString("id-ID", opt);
    },
    badgeKelas(st) {
      return ({
        "Menunggu Verifikasi": "b-menunggu", "Perlu Perbaikan": "b-perbaikan", "Diterima": "b-diterima",
        "Ditolak": "b-ditolak", "Sedang Magang": "b-magang", "Selesai": "b-selesai"
      })[st] || "b-menunggu";
    },
    badge(st) { return `<span class="badge ${U.badgeKelas(st)}">${U.esc(st)}</span>`; },
    fileKeBase64(file) {
      return new Promise((res, rej) => {
        const r = new FileReader();
        r.onload = () => res(String(r.result).split(",")[1] || "");
        r.onerror = () => rej(new Error("Gagal membaca file " + file.name));
        r.readAsDataURL(file);
      });
    },
    toast(msg) {
      const t = document.createElement("div");
      t.className = "toast"; t.textContent = msg;
      document.body.appendChild(t);
      setTimeout(() => t.remove(), 2600);
    },
    // Aktifkan menu burger di HP
    menu() {
      const b = document.getElementById("burger"), u = document.getElementById("menu");
      if (b && u) b.onclick = () => u.classList.toggle("buka");
    }
  };

  /* ---------- MODE DEMO (localStorage) ---------- */
  const demo = {
    load() { try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch (e) { return []; } },
    save(a) { localStorage.setItem(KEY, JSON.stringify(a)); },
    kode(ada) {
      const ch = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
      const d = new Date();
      const ym = String(d.getFullYear()).slice(2) + String(d.getMonth() + 1).padStart(2, "0");
      let k;
      do {
        let s = ""; for (let i = 0; i < 5; i++) s += ch[Math.floor(Math.random() * ch.length)];
        k = `MGN-${ym}-${s}`;
      } while (ada.some((a) => a.kode === k));
      return k;
    },
    dok(list) {
      return (list || []).map((f) => ({
        jenis: f.jenis, nama: f.nama,
        url: f.data && f.data.length < 400000 ? `data:${f.mime || "application/octet-stream"};base64,${f.data}` : ""
      }));
    }
  };

  async function remote(action, payload) {
    let r;
    try {
      r = await fetch(C.API_URL, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" }, // hindari preflight CORS
        body: JSON.stringify(Object.assign({ action }, payload || {}))
      });
    } catch (e) { throw new Error("Tidak bisa terhubung ke server. Cek koneksi internet / API_URL."); }
    let j;
    try { j = await r.json(); } catch (e) { throw new Error("Respon server tidak valid."); }
    if (!j.ok) throw new Error(j.error || "Terjadi kesalahan di server.");
    return j.data;
  }

  const aman = (a) => ({
    kode: a.kode, tipe: a.tipe, status: a.status, nama: a.nama, instansi: a.instansi, bidang: a.bidang,
    tglMulai: a.tglMulai, tglSelesai: a.tglSelesai, dibuat: a.dibuat, diperbarui: a.diperbarui,
    jumlahAnggota: (a.anggota || []).length,
    dokumen: (a.dokumen || []).map((d) => ({ jenis: d.jenis, nama: d.nama })),
    pesan: a.pesan || []
  });

  /* ---------- API PESERTA ---------- */
  const API = {
    DEMO, STATUS,

    async kirim(form) {
      if (!DEMO) return remote("submit", { form });
      const all = demo.load();
      const now = new Date().toISOString();
      const app = Object.assign({}, form, {
        kode: demo.kode(all), status: "Menunggu Verifikasi", dibuat: now, diperbarui: now,
        dokumen: demo.dok(form.dokumen), pesan: [], catatan: "", belumDibaca: true
      });
      all.push(app); demo.save(all);
      return { kode: app.kode };
    },

    async cekStatus(kode) {
      kode = String(kode || "").trim().toUpperCase();
      if (!DEMO) return remote("status", { kode });
      const a = demo.load().find((x) => x.kode === kode);
      if (!a) throw new Error("Kode tidak ditemukan. Periksa kembali penulisannya.");
      return aman(a);
    },

    async perbaiki(kode, { pesan, dokumen }) {
      if (!DEMO) return remote("revise", { kode, pesan, dokumen });
      const all = demo.load();
      const a = all.find((x) => x.kode === kode);
      if (!a) throw new Error("Kode tidak ditemukan.");
      const baru = demo.dok(dokumen);
      baru.forEach((d) => {
        const i = a.dokumen.findIndex((x) => x.jenis === d.jenis);
        if (i >= 0) a.dokumen[i] = d; else a.dokumen.push(d);
      });
      a.pesan = a.pesan || [];
      a.pesan.push({ dari: "peserta", teks: pesan || "(Peserta mengirim perbaikan dokumen)", waktu: new Date().toISOString() });
      a.status = "Menunggu Verifikasi"; a.belumDibaca = true; a.diperbarui = new Date().toISOString();
      demo.save(all);
      return aman(a);
    },

    async statistik() {
      if (!DEMO) return remote("stats");
      const all = demo.load();
      const n = (s) => all.filter((a) => a.status === s).length;
      return { total: all.length, menunggu: n("Menunggu Verifikasi"), diterima: n("Diterima"), magang: n("Sedang Magang") };
    },

    /* ---------- API ADMIN ---------- */
    admin: {
      pw() { return sessionStorage.getItem("adm_pw") || ""; },
      keluar() { sessionStorage.removeItem("adm_pw"); },

      async masuk(pw) {
        if (!DEMO) { await remote("list", { pw }); }
        else if (pw !== C.DEMO_ADMIN_PASSWORD) throw new Error("Password salah.");
        sessionStorage.setItem("adm_pw", pw);
        return true;
      },
      async daftar() {
        if (!DEMO) return remote("list", { pw: this.pw() });
        if (this.pw() !== C.DEMO_ADMIN_PASSWORD) throw new Error("Sesi berakhir, silakan masuk lagi.");
        return demo.load().sort((a, b) => (b.diperbarui || "").localeCompare(a.diperbarui || ""));
      },
      async ubah(kode, { status, catatan }) {
        if (!DEMO) return remote("update", { pw: this.pw(), kode, status, catatan });
        const all = demo.load(); const a = all.find((x) => x.kode === kode);
        if (!a) throw new Error("Data tidak ditemukan.");
        if (status) a.status = status;
        if (catatan !== undefined) a.catatan = catatan;
        a.diperbarui = new Date().toISOString(); demo.save(all);
        return a;
      },
      async pesan(kode, teks, status) {
        if (!DEMO) return remote("message", { pw: this.pw(), kode, teks, status });
        const all = demo.load(); const a = all.find((x) => x.kode === kode);
        if (!a) throw new Error("Data tidak ditemukan.");
        a.pesan = a.pesan || [];
        a.pesan.push({ dari: "admin", teks, waktu: new Date().toISOString() });
        if (status) a.status = status;
        a.diperbarui = new Date().toISOString(); demo.save(all);
        return a;
      },
      async tandaiDibaca(kode) {
        if (!DEMO) return remote("read", { pw: this.pw(), kode });
        const all = demo.load(); const a = all.find((x) => x.kode === kode);
        if (a) { a.belumDibaca = false; demo.save(all); }
        return true;
      },
      // Hapus permanen. Hanya data berstatus Ditolak / Selesai yang boleh dihapus.
      async hapus(kodes) {
        if (!DEMO) return remote("delete", { pw: this.pw(), kodes });
        const all = demo.load();
        const boleh = (a) => a.status === "Ditolak" || a.status === "Selesai";
        const sisa = all.filter((a) => !(kodes.includes(a.kode) && boleh(a)));
        demo.save(sisa);
        return { dihapus: all.length - sisa.length };
      },
      // Hanya MODE DEMO: isi data contoh supaya admin bisa langsung dicoba
      isiContoh() {
        if (!DEMO) return;
        const now = Date.now(), hari = 86400000;
        const iso = (d) => new Date(now - d * hari).toISOString();
        const contoh = [
          { tipe: "mandiri", nama: "Rina Kusuma", instansi: "Universitas Jenderal Soedirman", jurusan: "Administrasi Negara", email: "rina@example.com", telp: "081234567890", bidang: C.BIDANG[2], tglMulai: "2026-11-02", tglSelesai: "2027-01-30", status: "Menunggu Verifikasi", d: 0, baru: true },
          { tipe: "kelompok", nama: "Dimas Prakoso", instansi: "SMK Negeri 1 Purwokerto", jurusan: "Perkantoran", email: "dimas@example.com", telp: "085712345678", bidang: C.BIDANG[0], tglMulai: "2026-11-09", tglSelesai: "2026-12-19", status: "Perlu Perbaikan", d: 2, anggota: [{ nama: "Dimas Prakoso", nim: "2210001", jurusan: "Perkantoran" }, { nama: "Sari Wulandari", nim: "2210002", jurusan: "Perkantoran" }, { nama: "Bayu Aji", nim: "2210003", jurusan: "Perkantoran" }] },
          { tipe: "mandiri", nama: "Anisa Putri", instansi: "Universitas Muhammadiyah Purwokerto", jurusan: "Manajemen", email: "anisa@example.com", telp: "081311112222", bidang: C.BIDANG[1], tglMulai: "2026-10-05", tglSelesai: "2026-12-05", status: "Sedang Magang", d: 14 },
          { tipe: "mandiri", nama: "Fajar Nugroho", instansi: "Politeknik Negeri Cilacap", jurusan: "Teknik Informatika", email: "fajar@example.com", telp: "082122223333", bidang: C.BIDANG[3], tglMulai: "2026-11-16", tglSelesai: "2027-02-13", status: "Diterima", d: 6 },
          { tipe: "mandiri", nama: "Tiara Lestari", instansi: "IAIN Purwokerto", jurusan: "Ekonomi Syariah", email: "tiara@example.com", telp: "087733334444", bidang: C.BIDANG[5], tglMulai: "2026-10-26", tglSelesai: "2026-12-26", status: "Ditolak", d: 9 }
        ];
        const all = demo.load();
        contoh.forEach((c) => {
          const k = demo.kode(all);
          all.push({
            kode: k, tipe: c.tipe, status: c.status, nama: c.nama, instansi: c.instansi, jurusan: c.jurusan, email: c.email,
            telp: c.telp, bidang: c.bidang, tglMulai: c.tglMulai, tglSelesai: c.tglSelesai, anggota: c.anggota || [],
            dibuat: iso(c.d + 1), diperbarui: iso(c.d),
            dokumen: [{ jenis: "Surat Pengantar", nama: "surat-pengantar.pdf", url: "" }, { jenis: "CV", nama: "cv.pdf", url: "" }],
            pesan: c.status === "Perlu Perbaikan" ? [{ dari: "admin", teks: "Surat pengantar belum ditandatangani pimpinan sekolah. Mohon unggah ulang.", waktu: iso(1) }] : [],
            catatan: "", belumDibaca: !!c.baru
          });
        });
        demo.save(all);
      },
      resetDemo() { if (DEMO) localStorage.removeItem(KEY); }
    }
  };

  window.U = U;
  window.API = API;
  window.addEventListener("DOMContentLoaded", () => {
    U.menu();
    document.querySelectorAll("[data-nama-instansi]").forEach((e) => (e.textContent = C.NAMA_INSTANSI));
    if (DEMO && document.getElementById("demo-banner")) document.getElementById("demo-banner").classList.remove("hidden");
  });
})();
