(function () {
  const C = window.APP_CONFIG;
  const $ = (s) => document.querySelector(s);
  let data = [], tab = "semua", aktif = null;

  /* ---------- Login ---------- */
  if (API.DEMO) $("#demo-pw").textContent = C.DEMO_ADMIN_PASSWORD;

  $("#form-login").addEventListener("submit", async (e) => {
    e.preventDefault();
    const b = $("#l-btn"); b.disabled = true; b.textContent = "Memeriksa…";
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
    if (API.DEMO) $("#btn-contoh").classList.remove("hidden");
    await muat();
  }

  async function muat(notif) {
    try { data = await API.admin.daftar(); render(); if (notif) U.toast("Data diperbarui ✓"); }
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
        <td>${a.tipe === "kelompok" ? "👥 Kelompok" : "👤 Mandiri"}</td>
        <td>${U.tgl(a.diperbarui)}</td>
        <td>${U.badge(a.status)}</td>
      </tr>`).join("")
      : `<tr><td colspan="6" class="kosong">${tab === "kotak" ? "Kotak masuk kosong. Semua sudah dibaca 🎉" : "Belum ada data yang cocok."}</td></tr>`;

    document.querySelectorAll(".baris-data").forEach((r) => (r.onclick = () => buka(r.dataset.kode)));
  }

  document.querySelectorAll(".tab-a").forEach((b) => (b.onclick = () => {
    tab = b.dataset.tab;
    document.querySelectorAll(".tab-a").forEach((x) => x.classList.toggle("aktif", x === b));
    render();
  }));
  ["#cari", "#f-status", "#f-tipe"].forEach((s) => $(s).addEventListener("input", render));

  /* ---------- Detail ---------- */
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
      <li><span>📄 <b>${U.esc(d.jenis)}</b><br><small style="color:var(--abu)">${U.esc(d.nama)}</small></span>
      ${d.url ? `<a class="btn btn-kuning btn-kecil" href="${U.esc(d.url)}" target="_blank" rel="noopener" ${d.url.startsWith("data:") ? `download="${U.esc(d.nama)}"` : ""}>Buka</a>` : '<small style="color:var(--abu)">(pratinjau tidak tersedia)</small>'}</li>`).join("") || "<li>Tidak ada dokumen.</li>";
    const ang = (a.anggota || []).length ? `
      <h4 class="sub">Anggota Kelompok</h4>
      <table class="tabel-mini"><thead><tr><th>Nama</th><th>NIM/NIS</th><th>Jurusan</th></tr></thead><tbody>
      ${a.anggota.map((m) => `<tr><td>${U.esc(m.nama)}</td><td>${U.esc(m.nim)}</td><td>${U.esc(m.jurusan)}</td></tr>`).join("")}</tbody></table>` : "";
    const ps = (a.pesan || []).slice().reverse().map((p) => `
      <li class="${p.dari === "admin" ? "admin" : ""}"><span class="titik"></span><div><b>${p.dari === "admin" ? "Admin" : "Peserta"}</b><small>${U.tgl(p.waktu, true)}</small>${U.esc(p.teks)}</div></li>`).join("") || "<li><span class='titik'></span><div>Belum ada pesan.</div></li>";
    const wa = String(a.telp || "").replace(/\D/g, "").replace(/^0/, "62");

    $("#m-badan").innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
        <div><b style="font-size:18px">${U.esc(a.nama)}</b><br><small style="color:var(--abu)">${a.tipe === "kelompok" ? "Kelompok" : "Mandiri"} · masuk ${U.tgl(a.dibuat, true)}</small></div>
        ${U.badge(a.status)}
      </div>
      <dl class="ringkas" style="margin-top:14px">
        <div><dt>Instansi</dt><dd>${U.esc(a.instansi)}</dd></div>
        <div><dt>Jurusan / NIM</dt><dd>${U.esc(a.jurusan)} / ${U.esc(a.nim || "-")}</dd></div>
        <div><dt>Email</dt><dd><a href="mailto:${U.esc(a.email)}" style="color:var(--merah)">${U.esc(a.email)}</a></dd></div>
        <div><dt>WhatsApp</dt><dd>${U.esc(a.telp)} ${wa ? `<a href="https://wa.me/${wa}" target="_blank" rel="noopener" style="color:var(--hijau);font-weight:700">[Chat]</a>` : ""}</dd></div>
        <div><dt>Bidang</dt><dd>${U.esc(a.bidang || "-")}</dd></div>
        <div><dt>Rencana Magang</dt><dd>${U.tgl(a.tglMulai)} – ${U.tgl(a.tglSelesai)}</dd></div>
      </dl>
      ${ang}
      <h4 class="sub">Dokumen</h4><ul class="dok-list">${dok}</ul>

      <h4 class="sub">Keputusan</h4>
      <div class="aksi-status">
        <button class="btn btn-hijau btn-kecil" data-st="Diterima">✓ Terima</button>
        <button class="btn btn-merah btn-kecil" data-st="Ditolak">✕ Tolak</button>
        <button class="btn btn-kuning btn-kecil" data-st="Sedang Magang">▶ Sedang Magang</button>
        <button class="btn btn-abu btn-kecil" data-st="Selesai">■ Selesai</button>
        <button class="btn btn-abu btn-kecil" data-st="Menunggu Verifikasi">↺ Kembalikan ke Menunggu</button>
      </div>

      <h4 class="sub">Pesan / Minta Perbaikan ke Peserta</h4>
      <div id="a-galat" class="alert alert-err hidden"></div>
      <textarea id="a-pesan" placeholder="Tulis pesan. Contoh: Surat pengantar belum ditandatangani, mohon unggah ulang."></textarea>
      <div class="aksi-status">
        <button class="btn btn-merah btn-kecil" id="a-minta">⚠ Minta Perbaikan</button>
        <button class="btn btn-abu btn-kecil" id="a-kirim">Kirim Pesan Saja</button>
      </div>
      <ul class="timeline riwayat" style="margin-top:12px">${ps}</ul>

      <h4 class="sub">Catatan Internal <small style="font-weight:500;color:var(--abu)">(tidak terlihat peserta)</small></h4>
      <textarea id="a-catatan">${U.esc(a.catatan || "")}</textarea>
      <div class="aksi-status"><button class="btn btn-abu btn-kecil" id="a-simpan">Simpan Catatan</button></div>
      ${a.status === "Ditolak" || a.status === "Selesai" ? `
      <h4 class="sub">Hapus Data</h4>
      <p class="petunjuk" style="margin-bottom:8px">Pendaftaran ini sudah ${a.status === "Ditolak" ? "ditolak" : "selesai"}. Data (termasuk dokumen) bisa dihapus permanen, dan tidak bisa dikembalikan. Opsional, boleh dibiarkan sebagai arsip.</p>
      <button class="btn btn-merah btn-kecil" id="a-hapus">🗑 Hapus Data Ini</button>` : ""}`;
    if ($("#a-hapus")) $("#a-hapus").onclick = hapusSatu;

    document.querySelectorAll("[data-st]").forEach((b) => (b.onclick = () => ubahStatus(b.dataset.st)));
    $("#a-minta").onclick = () => kirimPesan(true);
    $("#a-kirim").onclick = () => kirimPesan(false);
    $("#a-simpan").onclick = simpanCatatan;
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
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") tutup(); });

  /* ---------- CSV & contoh ---------- */
  $("#btn-csv").onclick = () => {
    const kol = ["kode", "tipe", "status", "nama", "nim", "instansi", "jurusan", "email", "telp", "bidang", "tglMulai", "tglSelesai", "dibuat"];
    const esc = (v) => '"' + String(v == null ? "" : v).replace(/"/g, '""') + '"';
    const csv = "﻿" + [kol.join(",")].concat(data.map((a) => kol.map((k) => esc(a[k])).join(","))).join("\n");
    const l = document.createElement("a");
    l.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    l.download = "data-magang.csv"; l.click();
  };
  $("#btn-contoh").onclick = () => { API.admin.isiContoh(); muat(true); };

  // Sesi tersimpan? langsung masuk.
  if (API.admin.pw()) { API.admin.daftar().then(() => mulai()).catch(() => API.admin.keluar()); }
})();
