/* ============================================================
   Lapisan data & komunikasi API Web Magang DPMPTSP
   ============================================================ */
(function () {
  const C = window.APP_CONFIG;
  const USE_LOCAL = !C.API_URL;
  const KEY = "magang_dpmptsp_records_v1";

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
    menu() {
      const b = document.getElementById("burger"), u = document.getElementById("menu");
      if (b && u) b.onclick = () => u.classList.toggle("buka");
    }
  };

  /* ---------- Penyimpanan Lokal (Fallback jika API_URL belum diisi) ---------- */
  const store = {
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
        jenis: f.jenis,
        nama: f.nama,
        url: f.data && f.data.length < 14500000 ? `data:${f.mime || "application/octet-stream"};base64,${f.data}` : ""
      }));
    }
  };

  async function remote(action, payload) {
    let r;
    try {
      r = await fetch(C.API_URL, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify(Object.assign({ action }, payload || {}))
      });
    } catch (e) { throw new Error("Tidak bisa terhubung ke server. Periksa koneksi internet atau konfigurasi API_URL."); }
    let j;
    try { j = await r.json(); } catch (e) { throw new Error("Respon server tidak valid."); }
    if (!j.ok) throw new Error(j.error || "Terjadi kesalahan di server.");
    return j.data;
  }

  const aman = (a) => ({
    kode: a.kode, tipe: a.tipe, status: a.status, nama: a.nama, nim: a.nim, jurusan: a.jurusan, instansi: a.instansi, bidang: a.bidang,
    tglMulai: a.tglMulai, tglSelesai: a.tglSelesai, dibuat: a.dibuat, diperbarui: a.diperbarui,
    jumlahAnggota: (a.anggota || []).length,
    dokumen: (a.dokumen || []).map((d) => ({ jenis: d.jenis, nama: d.nama })),
    dokumenKelulusan: (a.dokumenKelulusan || []).map((d) => ({ jenis: d.jenis, nama: d.nama, url: d.url || "" })),
    pesan: a.pesan || []
  });

  /* ---------- API PESERTA ---------- */
  const API = {
    STATUS,

    async kirim(form) {
      if (!USE_LOCAL) return remote("submit", { form });
      const all = store.load();
      const now = new Date().toISOString();
      const app = Object.assign({}, form, {
        kode: store.kode(all), status: "Menunggu Verifikasi", dibuat: now, diperbarui: now,
        dokumen: store.dok(form.dokumen), dokumenKelulusan: [], pesan: [], catatan: "", belumDibaca: true
      });
      all.push(app); store.save(all);
      return { kode: app.kode };
    },

    async cekStatus(kode) {
      kode = String(kode || "").trim().toUpperCase();
      if (!USE_LOCAL) return remote("status", { kode });
      const a = store.load().find((x) => x.kode === kode);
      if (!a) throw new Error("Kode tidak ditemukan. Periksa kembali penulisannya atau gunakan fitur pemulihan kode.");
      return aman(a);
    },

    async pulihkanKode(email, nim) {
      email = String(email || "").trim().toLowerCase();
      nim = String(nim || "").trim().toLowerCase();
      if (!USE_LOCAL) return remote("recover", { email, nim });
      const matches = store.load().filter((x) =>
        String(x.email || "").trim().toLowerCase() === email &&
        (String(x.nim || "").trim().toLowerCase() === nim ||
         (x.anggota || []).some((m) => String(m.nim || "").trim().toLowerCase() === nim))
      );
      if (!matches.length) throw new Error("Data tidak ditemukan. Pastikan Email dan NIM/NIS sesuai dengan saat pendaftaran.");
      return matches.map((m) => ({
        kode: m.kode,
        nama: m.nama,
        instansi: m.instansi,
        status: m.status,
        dibuat: m.dibuat
      }));
    },

    async perbaiki(kode, { pesan, dokumen }) {
      if (!USE_LOCAL) return remote("revise", { kode, pesan, dokumen });
      const all = store.load();
      const a = all.find((x) => x.kode === kode);
      if (!a) throw new Error("Kode tidak ditemukan.");
      const baru = store.dok(dokumen);
      baru.forEach((d) => {
        const i = a.dokumen.findIndex((x) => x.jenis === d.jenis);
        if (i >= 0) a.dokumen[i] = d; else a.dokumen.push(d);
      });
      a.pesan = a.pesan || [];
      a.pesan.push({ dari: "peserta", teks: pesan || "(Peserta mengirim perbaikan dokumen)", waktu: new Date().toISOString() });
      a.status = "Menunggu Verifikasi"; a.belumDibaca = true; a.diperbarui = new Date().toISOString();
      store.save(all);
      return aman(a);
    },

    async statistik() {
      if (!USE_LOCAL) return remote("stats");
      const all = store.load();
      const n = (s) => all.filter((a) => a.status === s).length;
      return { total: all.length, menunggu: n("Menunggu Verifikasi"), diterima: n("Diterima"), magang: n("Sedang Magang") };
    },

    /* ---------- API ADMIN ---------- */
    admin: {
      pw() { return sessionStorage.getItem("adm_pw") || ""; },
      keluar() { sessionStorage.removeItem("adm_pw"); },

      async masuk(pw) {
        if (!pw || !pw.trim()) throw new Error("Masukkan password admin.");
        if (!USE_LOCAL) {
          await remote("list", { pw });
        } else {
          const savedPw = localStorage.getItem("magang_admin_pw") || "admin123";
          if (pw !== savedPw) throw new Error("Password salah.");
        }
        sessionStorage.setItem("adm_pw", pw);
        return true;
      },
      async daftar() {
        if (!USE_LOCAL) return remote("list", { pw: this.pw() });
        if (!this.pw()) throw new Error("Sesi berakhir, silakan masuk lagi.");
        return store.load().sort((a, b) => (b.diperbarui || "").localeCompare(a.diperbarui || ""));
      },
      async ubah(kode, { status, catatan }) {
        if (!USE_LOCAL) return remote("update", { pw: this.pw(), kode, status, catatan });
        const all = store.load(); const a = all.find((x) => x.kode === kode);
        if (!a) throw new Error("Data tidak ditemukan.");
        if (status) a.status = status;
        if (catatan !== undefined) a.catatan = catatan;
        a.diperbarui = new Date().toISOString(); store.save(all);
        return a;
      },
      async unggahKelulusan(kode, dokumen, setSelesai) {
        if (!USE_LOCAL) return remote("uploadGraduation", { pw: this.pw(), kode, dokumen, setSelesai });
        const all = store.load(); const a = all.find((x) => x.kode === kode);
        if (!a) throw new Error("Data peserta tidak ditemukan.");
        a.dokumenKelulusan = a.dokumenKelulusan || [];
        const baru = store.dok(dokumen);
        baru.forEach((d) => {
          const idx = a.dokumenKelulusan.findIndex((x) => x.jenis === d.jenis);
          if (idx >= 0) a.dokumenKelulusan[idx] = d;
          else a.dokumenKelulusan.push(d);
        });
        if (setSelesai) a.status = "Selesai";
        a.pesan = a.pesan || [];
        a.pesan.push({
          dari: "admin",
          teks: "Admin telah mengunggah dokumen penyelesaian magang (" + baru.map((x) => x.jenis).join(", ") + "). Silakan unduh pada halaman Cek Status.",
          waktu: new Date().toISOString()
        });
        a.diperbarui = new Date().toISOString();
        store.save(all);
        return a;
      },
      async pesan(kode, teks, status) {
        if (!USE_LOCAL) return remote("message", { pw: this.pw(), kode, teks, status });
        const all = store.load(); const a = all.find((x) => x.kode === kode);
        if (!a) throw new Error("Data tidak ditemukan.");
        a.pesan = a.pesan || [];
        a.pesan.push({ dari: "admin", teks, waktu: new Date().toISOString() });
        if (status) a.status = status;
        a.diperbarui = new Date().toISOString(); store.save(all);
        return a;
      },
      async tandaiDibaca(kode) {
        if (!USE_LOCAL) return remote("read", { pw: this.pw(), kode });
        const all = store.load(); const a = all.find((x) => x.kode === kode);
        if (a) { a.belumDibaca = false; store.save(all); }
        return true;
      },
      async hapus(kodes) {
        if (!USE_LOCAL) return remote("delete", { pw: this.pw(), kodes });
        const all = store.load();
        const boleh = (a) => a.status === "Ditolak" || a.status === "Selesai";
        const sisa = all.filter((a) => !(kodes.includes(a.kode) && boleh(a)));
        store.save(sisa);
        return { dihapus: all.length - sisa.length };
      }
    }
  };


  /* ---------- Animasi Scroll & Transisi Pindah Tab / Halaman ---------- */
  U.animateTab = function (el) {
    if (!el) return;
    el.classList.remove("tab-animate-in");
    void el.offsetWidth; // trigger reflow agar animasi diputar ulang
    el.classList.add("tab-animate-in");
  };

  U.initAnimations = function () {
    // 1. Navbar efek saat scroll
    const nav = document.querySelector(".nav");
    if (nav) {
      const onScroll = () => nav.classList.toggle("scrolled", window.scrollY > 24);
      window.addEventListener("scroll", onScroll, { passive: true });
      onScroll();
    }

    // 2. Tandai elemen-elemen utama untuk animasi scroll reveal otomatis
    const targets = document.querySelectorAll(
      ".stats .stat, .judul, .kartu-langkah, .kartu-bidang, .kotak, .faq-item, .kontak-box, .cta-bawah .wrap, .panel, .ks"
    );
    targets.forEach((el, idx) => {
      if (!el.classList.contains("reveal")) {
        el.classList.add("reveal");
        // Beri jeda berurutan (stagger) untuk kartu dalam satu baris
        const parent = el.parentElement;
        if (parent && (parent.classList.contains("grid") || parent.classList.contains("langkah") || parent.classList.contains("grid-bidang") || parent.classList.contains("dua") || parent.classList.contains("kartu-stat"))) {
          const siblingIndex = Array.from(parent.children).indexOf(el);
          el.style.transitionDelay = `${Math.min(siblingIndex * 85, 420)}ms`;
        }
      }
    });

    if ("IntersectionObserver" in window) {
      const io = new IntersectionObserver((entries, observer) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            observer.unobserve(entry.target);
          }
        });
      }, { threshold: 0.12, rootMargin: "0px 0px -30px 0px" });

      document.querySelectorAll(".reveal").forEach((el) => io.observe(el));
    } else {
      document.querySelectorAll(".reveal").forEach((el) => el.classList.add("is-visible"));
    }

    // 3. Transisi halus saat pindah tab halaman (Beranda, Cek Status, Daftar Magang)
    document.querySelectorAll("a[href]").forEach((link) => {
      const href = link.getAttribute("href");
      if (!href || href.startsWith("#") || href.startsWith("mailto:") || href.startsWith("tel:") || link.target === "_blank") return;
      if (href.includes("#") && href.split("#")[0] === location.pathname.split("/").pop()) return;
      link.addEventListener("click", (e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        document.body.classList.add("page-leaving");
        setTimeout(() => { window.location.href = href; }, 200);
      });
    });
  };

  window.U = U;
  window.API = API;
  window.addEventListener("DOMContentLoaded", () => {
    U.menu();
    U.initAnimations();
    document.querySelectorAll("[data-nama-instansi]").forEach((e) => (e.textContent = C.NAMA_INSTANSI));
    document.querySelectorAll("[data-maks-mb]").forEach((e) => (e.textContent = C.MAKS_FILE_MB));
    if (C.LOGO_URL) {
      document.querySelectorAll("[data-logo-instansi]").forEach((img) => { img.src = C.LOGO_URL; });
    }
    const kp = C.KONTAK_PERSON;
    const teksKontak = document.getElementById("teks-kontak");
    const btnWa = document.getElementById("btn-wa-kontak");
    if (kp && teksKontak) {
      teksKontak.innerHTML = `<b>${U.esc(kp.nama)}</b> (${U.esc(kp.jabatan)}) &mdash; ${U.esc(kp.catatan)}`;
    }
    if (kp && btnWa) {
      const pesanAwal = encodeURIComponent("Halo " + kp.nama + ", saya ingin mengonfirmasi pendaftaran magang di " + C.NAMA_INSTANSI + ".");
      btnWa.href = `https://wa.me/${kp.whatsapp}?text=${pesanAwal}`;
      if (kp.nomorTampil) {
        btnWa.textContent = `Hubungi via WhatsApp (${kp.nomorTampil})`;
      }
    }
  });
})();
