(function () {
  const C = window.APP_CONFIG;
  const MAKS = C.MAKS_FILE_MB * 1024 * 1024;
  const $ = (s) => document.querySelector(s);
  let data = [], tab = "semua", aktif = null;

  /* ---------- Login ---------- */
  $("#form-login").addEventListener("submit", async (e) => {
    e.preventDefault();
    const b = $("#l-btn"); b.disabled = true; b.textContent = "Memeriksa...";
    $("#l-galat").classList.add("hidden");
    try { await API.admin.masuk($("#pw").value); await mulai(); }
    catch (err) { $("#l-galat").textContent = err.message; $("#l-galat").classList.remove("hidden"); }
    finally { b.disabled = false; b.textContent = "Masuk"; }
  });

  $("#btn-keluar").onclick = () => { API.admin.keluar(); location.reload(); };
  $("#btn-muat").onclick = () => muat(true);

  async function mulai() {
    $("#layar-login").classList.add("hidden");
    $("#layar-admin").classList.remove("hidden");
    $("#f-status").innerHTML = '<option value="">Semua status</option>' + API.STATUS.map((s) => `<option>${s}</option>`).join("");
    await muat();
  }

  async function muat(notif) {
    try { data = await API.admin.daftar(); render(); if (notif) U.toast("Data diperbarui"); }
    catch (e) { U.toast(e.message); if (/Sesi|Password|salah/i.test(e.message)) { API.admin.keluar(); setTimeout(() => location.reload(), 1200); } }
  }

  /* ---------- Render ---------- */
  function hitung(s) { return data.filter((a) => a.status === s).length; }

  function render() {
    $("#kartu-stat").innerHTML = `
      <div class="ks"><b>${data.length}</b><span>Total Pendaftar</span></div>
      <div class="ks m"><b>${hitung("Menunggu Verifikasi")}</b><span>Menunggu Verifikasi</span></div>
      <div class="ks"><b>${hitung("Perlu Perbaikan")}</b><span>Perlu Perbaikan</span></div>
      <div class="ks h"><b>${hitung("Diterima")}</b><span>Diterima</span></div>
      <div class="ks b"><b>${hitung("Sedang Magang")}</b><span>Sedang Magang</span></div>`;
    const belum = data.filter((a) => a.belumDibaca).length;
    $("#jum-kotak").textContent = belum;
    $("#jum-kotak").classList.toggle("hidden", !belum);

    const isKelulusan = tab === "kelulusan";
    $("#panel-tabel-admin").classList.toggle("hidden", isKelulusan);
    $("#panel-kelulusan-admin").classList.toggle("hidden", !isKelulusan);

    const q = $("#cari").value.trim().toLowerCase(), fs = $("#f-status").value, ft = $("#f-tipe").value;
    let list = data.filter((a) =>
      (tab === "semua" || a.belumDibaca) &&
      (!fs || a.status === fs) && (!ft || a.tipe === ft) &&
      (!q || [a.kode, a.nama, a.instansi, a.jurusan, a.email].join(" ").toLowerCase().includes(q)));

    $("#isi-tabel").innerHTML = list.length ? list.map((a) => `
      <tr class="baris-data ${a.belumDibaca ? "baru" : ""}" data-kode="${U.esc(a.kode)}">
        <td><b>${a.belumDibaca ? '<span class="titik-baru"></span>' : ""}${U.esc(a.kode)}</b></td>
        <td>${U.esc(a.nama)}</td>
        <td>${U.esc(a.instansi)}</td>
        <td>${a.tipe === "kelompok" ? "Kelompok" : "Mandiri"}</td>
        <td>${U.tgl(a.diperbarui)}</td>
        <td>${U.badge(a.status)}</td>
      </tr>`).join("")
      : `<tr><td colspan="6" class="kosong">${tab === "kotak" ? "Kotak masuk kosong. Semua pesan sudah dibaca." : "Belum ada data pendaftar."}</td></tr>`;

    document.querySelectorAll(".baris-data").forEach((r) => (r.onclick = () => buka(r.dataset.kode)));

    renderKelulusan();
  }

  function renderKelulusan() {
    const sel = $("#k-kode");
    if (!sel) return;
    const kandidat = data.filter((a) => a.status !== "Ditolak");
    sel.innerHTML = kandidat.length
      ? '<option value="">-- Pilih peserta magang --</option>' + kandidat.map((a) =>
          `<option value="${U.esc(a.kode)}">${U.esc(a.kode)} - ${U.esc(a.nama)} (${U.esc(a.instansi)}) [${U.esc(a.status)}]</option>`
        ).join("")
      : '<option value="">Belum ada data peserta magang</option>';

    const terbit = data.filter((a) => (a.dokumenKelulusan && a.dokumenKelulusan.length > 0) || a.status === "Selesai");
    $("#tabel-kelulusan").innerHTML = terbit.length ? terbit.map((a) => {
      const doks = (a.dokumenKelulusan || []).map((d) =>
        d.url
          ? `<button type="button" class="btn-lihat-dok" data-jenis="${U.esc(d.jenis)}" data-nama="${U.esc(d.nama)}" data-url="${U.esc(d.url)}" style="background:none;border:0;padding:0;cursor:pointer;color:var(--hijau-tua);font:inherit;font-weight:700;text-decoration:underline;margin-right:12px">${U.esc(d.jenis)}</button>`
          : `<span style="margin-right:10px">${U.esc(d.jenis)}</span>`
      ).join("") || '<small style="color:var(--abu)">Belum diunggah</small>';
      return `
        <tr>
          <td><b>${U.esc(a.kode)}</b></td>
          <td>${U.esc(a.nama)}</td>
          <td>${U.esc(a.instansi)}</td>
          <td>${U.badge(a.status)}</td>
          <td>${doks}</td>
        </tr>`;
    }).join("") : '<tr><td colspan="5" class="kosong">Belum ada sertifikat atau surat keterangan keluar magang yang diterbitkan.</td></tr>';

    document.querySelectorAll("#tabel-kelulusan .btn-lihat-dok").forEach((btn) => {
      btn.onclick = () => bukaPratinjauDokumen(btn.dataset.jenis, btn.dataset.nama, btn.dataset.url);
    });
  }

  $("#form-kelulusan").addEventListener("submit", async (e) => {
    e.preventDefault();
    const g = $("#kelulusan-galat"), ok = $("#kelulusan-sukses");
    g.classList.add("hidden"); ok.classList.add("hidden");

    const kode = $("#k-kode").value;
    if (!kode) { g.textContent = "Pilih peserta magang terlebih dahulu."; return g.classList.remove("hidden"); }

    const fSertifikat = $("#k-sertifikat").files[0];
    const fSks = $("#k-sks").files[0];
    if (!fSertifikat && !fSks) {
      g.textContent = "Pilih minimal satu file (Sertifikat Magang atau Surat Keterangan Keluar Magang).";
      return g.classList.remove("hidden");
    }
    if ((fSertifikat && fSertifikat.size > MAKS) || (fSks && fSks.size > MAKS)) {
      g.textContent = `Ukuran file melebihi batas maksimal ${C.MAKS_FILE_MB} MB.`;
      return g.classList.remove("hidden");
    }

    const btn = $("#k-simpan");
    btn.disabled = true; btn.textContent = "Mengunggah...";
    try {
      const dokumen = [];
      if (fSertifikat) {
        dokumen.push({ jenis: "Sertifikat Magang", nama: fSertifikat.name, mime: fSertifikat.type, data: await U.fileKeBase64(fSertifikat) });
      }
      if (fSks) {
        dokumen.push({ jenis: "Surat Keterangan Keluar Magang", nama: fSks.name, mime: fSks.type, data: await U.fileKeBase64(fSks) });
      }
      const setSelesai = $("#k-set-selesai").checked;
      await API.admin.unggahKelulusan(kode, dokumen, setSelesai);
      $("#k-sertifikat").value = "";
      $("#k-sks").value = "";
      ok.textContent = "Dokumen berhasil diunggah dan kini dapat langsung dibuka/diunduh peserta melalui menu Cek Status.";
      ok.classList.remove("hidden");
      await muat(false);
      U.toast("Dokumen kelulusan berhasil diunggah");
    } catch (err) {
      g.textContent = err.message;
      g.classList.remove("hidden");
    } finally {
      btn.disabled = false; btn.textContent = "Unggah Dokumen Kelulusan";
    }
  });

  document.querySelectorAll(".tab-a").forEach((b) => (b.onclick = () => {
    tab = b.dataset.tab;
    document.querySelectorAll(".tab-a").forEach((x) => x.classList.toggle("aktif", x === b));
    render();
    if (window.U && U.animateTab) {
      U.animateTab(tab === "kelulusan" ? $("#panel-kelulusan-admin") : $("#panel-tabel-admin"));
    }
  }));
  ["#cari", "#f-status", "#f-tipe"].forEach((s) => $(s).addEventListener("input", render));

  /* ---------- Detail Modal ---------- */
  async function buka(kode) {
    aktif = data.find((a) => a.kode === kode);
    if (!aktif) return;
    isiModal();
    $("#modal").classList.remove("hidden");
    if (aktif.belumDibaca) {
      try { await API.admin.tandaiDibaca(kode); aktif.belumDibaca = false; render(); } catch (e) {}
    }
  }

  function isiModal() {
    const a = aktif;
    $("#m-judul").textContent = a.kode;
    const dok = (a.dokumen || []).map((d) => `
      <li><span><b>${U.esc(d.jenis)}</b><br><small style="color:var(--abu)">${U.esc(d.nama)}</small></span>
      ${d.url ? `<button type="button" class="btn btn-kuning btn-kecil btn-lihat-dok" data-jenis="${U.esc(d.jenis)}" data-nama="${U.esc(d.nama)}" data-url="${U.esc(d.url)}">Lihat Dokumen</button>` : '<small style="color:var(--abu)">(pratinjau tidak tersedia)</small>'}</li>`).join("") || "<li>Tidak ada dokumen.</li>";

    const dokKelulusan = (a.dokumenKelulusan || []).map((d) => `
      <li><span><b>${U.esc(d.jenis)}</b><br><small style="color:var(--abu)">${U.esc(d.nama)}</small></span>
      ${d.url ? `<button type="button" class="btn btn-hijau btn-kecil btn-lihat-dok" data-jenis="${U.esc(d.jenis)}" data-nama="${U.esc(d.nama)}" data-url="${U.esc(d.url)}">Lihat Dokumen</button>` : '<small style="color:var(--abu)">(terunggah)</small>'}</li>`).join("") || "<li>Belum ada sertifikat / surat keterangan keluar magang.</li>";

    const ang = (a.anggota || []).length ? `
      <h4 class="sub">Anggota Kelompok</h4>
      <table class="tabel-mini"><thead><tr><th>Nama</th><th>NIM/NIS</th><th>Jurusan</th></tr></thead><tbody>
      ${a.anggota.map((m) => `<tr><td>${U.esc(m.nama)}</td><td>${U.esc(m.nim)}</td><td>${U.esc(m.jurusan)}</td></tr>`).join("")}</tbody></table>` : "";
    const ps = (a.pesan || []).slice().reverse().map((p) => `
      <li class="${p.dari === "admin" ? "admin" : ""}"><span class="titik"></span><div><b>${p.dari === "admin" ? "Admin" : "Peserta"}</b><small>${U.tgl(p.waktu, true)}</small>${U.esc(p.teks)}</div></li>`).join("") || "<li><span class='titik'></span><div>Belum ada pesan.</div></li>";
    const wa = String(a.telp || "").replace(/\D/g, "").replace(/^0/, "62");

    $("#m-badan").innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
        <div><b style="font-size:18px">${U.esc(a.nama)}</b><br><small style="color:var(--abu)">${a.tipe === "kelompok" ? "Kelompok" : "Mandiri"} &middot; masuk ${U.tgl(a.dibuat, true)}</small></div>
        ${U.badge(a.status)}
      </div>
      <dl class="ringkas" style="margin-top:14px">
        <div><dt>Instansi</dt><dd>${U.esc(a.instansi)}</dd></div>
        <div><dt>Jurusan / NIM</dt><dd>${U.esc(a.jurusan)} / ${U.esc(a.nim || "-")}</dd></div>
        <div><dt>Email</dt><dd><a href="mailto:${U.esc(a.email)}" style="color:var(--merah)">${U.esc(a.email)}</a></dd></div>
        <div><dt>WhatsApp</dt><dd>${U.esc(a.telp)} ${wa ? `<a href="https://wa.me/${wa}" target="_blank" rel="noopener" style="color:var(--hijau);font-weight:700">[Chat]</a>` : ""}</dd></div>
        <div><dt>Bidang</dt><dd>${U.esc(a.bidang || "-")}</dd></div>
        <div><dt>Rencana Magang</dt><dd>${U.tgl(a.tglMulai)} &ndash; ${U.tgl(a.tglSelesai)}</dd></div>
      </dl>
      ${ang}
      <h4 class="sub">Dokumen Pendaftaran</h4><ul class="dok-list">${dok}</ul>

      <h4 class="sub">Sertifikat &amp; Surat Keterangan Keluar Magang</h4>
      <ul class="dok-list">${dokKelulusan}</ul>
      <div class="admin-upload-box">
        <b style="font-size:13.5px;color:var(--merah);display:block;margin-bottom:8px">Unggah / Perbarui Sertifikat &amp; Surat Keterangan Keluar Magang</b>
        <div id="m-kelulusan-galat" class="alert alert-err hidden"></div>
        <div class="baris">
          <div class="field" style="margin-bottom:8px">
            <label>Sertifikat Magang (PDF/JPG/PNG)</label>
            <input type="file" id="m-sertifikat" accept=".pdf,.jpg,.jpeg,.png">
          </div>
          <div class="field" style="margin-bottom:8px">
            <label>Surat Keterangan Keluar Magang (PDF/JPG/PNG)</label>
            <input type="file" id="m-sks" accept=".pdf,.jpg,.jpeg,.png">
          </div>
        </div>
        <label style="display:flex;align-items:center;gap:8px;font-size:13px;margin-bottom:10px;cursor:pointer">
          <input type="checkbox" id="m-set-selesai" checked style="width:auto">
          Otomatis ubah status menjadi <b>Selesai</b>
        </label>
        <button type="button" class="btn btn-hijau btn-kecil" id="m-unggah-kelulusan">Unggah Dokumen Peserta Ini</button>
      </div>

      <h4 class="sub">Keputusan</h4>
      <div class="aksi-status">
        <button class="btn btn-hijau btn-kecil" data-st="Diterima">Terima</button>
        <button class="btn btn-merah btn-kecil" data-st="Ditolak">Tolak</button>
        <button class="btn btn-kuning btn-kecil" data-st="Sedang Magang">Sedang Magang</button>
        <button class="btn btn-abu btn-kecil" data-st="Selesai">Selesai</button>
        <button class="btn btn-abu btn-kecil" data-st="Menunggu Verifikasi">Kembalikan ke Menunggu</button>
      </div>

      <h4 class="sub">Pesan / Minta Perbaikan ke Peserta</h4>
      <div id="a-galat" class="alert alert-err hidden"></div>
      <textarea id="a-pesan" placeholder="Tulis pesan. Contoh: Surat pengantar belum ditandatangani, mohon unggah ulang."></textarea>
      <div class="aksi-status">
        <button class="btn btn-merah btn-kecil" id="a-minta">Minta Perbaikan</button>
        <button class="btn btn-abu btn-kecil" id="a-kirim">Kirim Pesan Saja</button>
      </div>
      <ul class="timeline riwayat" style="margin-top:12px">${ps}</ul>

      <h4 class="sub">Catatan Internal <small style="font-weight:500;color:var(--abu)">(tidak terlihat peserta)</small></h4>
      <textarea id="a-catatan">${U.esc(a.catatan || "")}</textarea>
      <div class="aksi-status"><button class="btn btn-abu btn-kecil" id="a-simpan">Simpan Catatan</button></div>
      ${a.status === "Ditolak" || a.status === "Selesai" ? `
      <h4 class="sub">Hapus Data</h4>
      <p class="petunjuk" style="margin-bottom:8px">Pendaftaran ini sudah ${a.status === "Ditolak" ? "ditolak" : "selesai"}. Data (termasuk dokumen) bisa dihapus permanen, dan tidak bisa dikembalikan.</p>
      <button class="btn btn-merah btn-kecil" id="a-hapus">Hapus Data Ini</button>` : ""}`;
    if ($("#a-hapus")) $("#a-hapus").onclick = hapusSatu;

    document.querySelectorAll("[data-st]").forEach((b) => (b.onclick = () => ubahStatus(b.dataset.st)));
    $("#a-minta").onclick = () => kirimPesan(true);
    $("#a-kirim").onclick = () => kirimPesan(false);
    $("#a-simpan").onclick = simpanCatatan;
    document.querySelectorAll("#m-badan .btn-lihat-dok").forEach((btn) => {
      btn.onclick = () => bukaPratinjauDokumen(btn.dataset.jenis, btn.dataset.nama, btn.dataset.url);
    });
    if ($("#m-unggah-kelulusan")) {
      $("#m-unggah-kelulusan").onclick = async () => {
        const g = $("#m-kelulusan-galat");
        g.classList.add("hidden");
        const f1 = $("#m-sertifikat").files[0];
        const f2 = $("#m-sks").files[0];
        if (!f1 && !f2) {
          g.textContent = "Pilih minimal satu file (Sertifikat Magang atau Surat Keterangan Keluar Magang).";
          return g.classList.remove("hidden");
        }
        if ((f1 && f1.size > MAKS) || (f2 && f2.size > MAKS)) {
          g.textContent = `Ukuran file melebihi batas maksimal ${C.MAKS_FILE_MB} MB.`;
          return g.classList.remove("hidden");
        }
        const btn = $("#m-unggah-kelulusan");
        btn.disabled = true; btn.textContent = "Mengunggah...";
        try {
          const dokumen = [];
          if (f1) dokumen.push({ jenis: "Sertifikat Magang", nama: f1.name, mime: f1.type, data: await U.fileKeBase64(f1) });
          if (f2) dokumen.push({ jenis: "Surat Keterangan Keluar Magang", nama: f2.name, mime: f2.type, data: await U.fileKeBase64(f2) });
          const hasil = await API.admin.unggahKelulusan(aktif.kode, dokumen, $("#m-set-selesai").checked);
          Object.assign(aktif, hasil || {});
          render();
          isiModal();
          U.toast("Dokumen kelulusan peserta berhasil diunggah");
        } catch (err) {
          g.textContent = err.message;
          g.classList.remove("hidden");
        } finally {
          btn.disabled = false; btn.textContent = "Unggah Dokumen Peserta Ini";
        }
      };
    }
  }

  async function aksi(fn, ok) {
    try { const hasil = await fn(); Object.assign(aktif, hasil || {}); render(); isiModal(); U.toast(ok); }
    catch (e) { const g = $("#a-galat"); if (g) { g.textContent = e.message; g.classList.remove("hidden"); } else U.toast(e.message); }
  }

  function ubahStatus(st) {
    if (st === "Ditolak" && !confirm("Tolak pendaftaran ini?")) return;
    aksi(() => API.admin.ubah(aktif.kode, { status: st }), "Status diubah: " + st);
  }
  function kirimPesan(perbaikan) {
    const t = $("#a-pesan").value.trim();
    if (!t) { const g = $("#a-galat"); g.textContent = "Tulis pesan terlebih dahulu."; return g.classList.remove("hidden"); }
    aksi(() => API.admin.pesan(aktif.kode, t, perbaikan ? "Perlu Perbaikan" : undefined), perbaikan ? "Permintaan perbaikan terkirim" : "Pesan terkirim");
  }
  function simpanCatatan() { aksi(() => API.admin.ubah(aktif.kode, { catatan: $("#a-catatan").value }), "Catatan disimpan"); }

  async function hapusSatu() {
    if (!confirm(`Hapus permanen data ${aktif.nama} (${aktif.kode})?\nTindakan ini tidak bisa dibatalkan.`)) return;
    try {
      await API.admin.hapus([aktif.kode]);
      tutup(); await muat(); U.toast("Data dihapus");
    } catch (e) { U.toast(e.message); }
  }

  $("#btn-hapus-massal").onclick = async () => {
    const target = data.filter((a) => a.status === "Ditolak" || a.status === "Selesai");
    if (!target.length) return U.toast("Tidak ada data Ditolak / Selesai untuk dibersihkan.");
    const d = target.filter((a) => a.status === "Ditolak").length, s = target.length - d;
    if (!confirm(`Hapus permanen ${target.length} data? (${d} ditolak, ${s} selesai)\n\nSaran: unduh CSV dulu sebagai arsip.\nTindakan ini tidak bisa dibatalkan.`)) return;
    try {
      const h = await API.admin.hapus(target.map((a) => a.kode));
      await muat(); U.toast(`${h.dihapus} data dihapus`);
    } catch (e) { U.toast(e.message); }
  };

  const tutup = () => $("#modal").classList.add("hidden");
  $("#m-tutup").onclick = tutup;
  $("#modal").addEventListener("click", (e) => { if (e.target.id === "modal") tutup(); });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      if (!$("#modal-dokumen").classList.contains("hidden")) tutupPratinjauDokumen();
      else tutup();
    }
  });

  /* ---------- Pratinjau Dokumen Langsung (Tanpa Auto-Download) ---------- */
  let activeBlobUrl = null;

  function toPreviewUrl(url) {
    if (!url) return "";
    // Jika Google Drive URL, ubah ke mode /preview agar langsung tampil di iframe tanpa mengunduh
    const driveMatch = String(url).match(/\/file\/d\/([-\w]{25,})/) || String(url).match(/[?&]id=([-\w]{25,})/);
    if (driveMatch) {
      return `https://drive.google.com/file/d/${driveMatch[1]}/preview`;
    }
    // Jika Data URL (base64), konversi ke Blob URL agar browser menampilkannya langsung (PDF/Gambar) tanpa download
    if (String(url).startsWith("data:")) {
      try {
        const parts = url.split(",");
        const mimeMatch = parts[0].match(/:(.*?);/);
        const mime = mimeMatch ? mimeMatch[1] : "application/pdf";
        const bin = atob(parts[1]);
        const len = bin.length;
        const arr = new Uint8Array(len);
        for (let i = 0; i < len; i++) arr[i] = bin.charCodeAt(i);
        const blob = new Blob([arr], { type: mime });
        if (activeBlobUrl) URL.revokeObjectURL(activeBlobUrl);
        activeBlobUrl = URL.createObjectURL(blob);
        return activeBlobUrl;
      } catch (e) {
        return url;
      }
    }
    return url;
  }

  function isImageDoc(nama, url) {
    return /\.(jpg|jpeg|png|gif|webp)$/i.test(nama || "") || /^data:image\//i.test(url || "");
  }

  function bukaPratinjauDokumen(jenis, nama, url) {
    if (!url) return U.toast("File pratinjau tidak tersedia.");
    const previewUrl = toPreviewUrl(url);
    $("#md-judul").textContent = `${jenis} - ${nama}`;
    const tabBaru = $("#md-tab-baru");
    tabBaru.href = previewUrl;

    const viewer = $("#md-viewer");
    if (isImageDoc(nama, url)) {
      viewer.innerHTML = `<img src="${U.esc(previewUrl)}" alt="${U.esc(nama)}" style="max-width:100%;max-height:100%;object-fit:contain">`;
    } else {
      viewer.innerHTML = `<iframe src="${U.esc(previewUrl)}" style="width:100%;height:100%;border:0" title="${U.esc(nama)}"></iframe>`;
    }
    $("#modal-dokumen").classList.remove("hidden");
  }

  function tutupPratinjauDokumen() {
    $("#modal-dokumen").classList.add("hidden");
    $("#md-viewer").innerHTML = "";
    if (activeBlobUrl) {
      URL.revokeObjectURL(activeBlobUrl);
      activeBlobUrl = null;
    }
  }

  if ($("#md-tutup")) $("#md-tutup").onclick = tutupPratinjauDokumen;
  if ($("#modal-dokumen")) {
    $("#modal-dokumen").addEventListener("click", (e) => {
      if (e.target.id === "modal-dokumen") tutupPratinjauDokumen();
    });
  }


  /* ---------- CSV ---------- */
  $("#btn-csv").onclick = () => {
    const kol = ["kode", "tipe", "status", "nama", "nim", "instansi", "jurusan", "email", "telp", "bidang", "tglMulai", "tglSelesai", "dibuat"];
    const esc = (v) => '"' + String(v == null ? "" : v).replace(/"/g, '""') + '"';
    const csv = "\uFEFF" + [kol.join(",")].concat(data.map((a) => kol.map((k) => esc(a[k])).join(","))).join("\n");
    const l = document.createElement("a");
    l.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    l.download = "data-magang.csv"; l.click();
  };

  if (API.admin.pw()) { API.admin.daftar().then(() => mulai()).catch(() => API.admin.keluar()); }
})();
