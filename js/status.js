(function () {
  const C = window.APP_CONFIG;
  const MAKS = C.MAKS_FILE_MB * 1024 * 1024;
  const $ = (s) => document.querySelector(s);
  let kodeAktif = "";

  const ARTI = {
    "Menunggu Verifikasi": "Dokumen Anda sudah kami terima dan sedang menunggu diperiksa oleh admin. Mohon cek berkala.",
    "Perlu Perbaikan": "Ada dokumen atau data yang perlu diperbaiki. Baca pesan admin di bawah lalu kirim perbaikan.",
    "Diterima": "Selamat! Pendaftaran magang Anda diterima. Pantau pesan admin untuk informasi penempatan selanjutnya.",
    "Ditolak": "Mohon maaf, pendaftaran Anda belum dapat kami terima. Lihat pesan admin bila ada keterangan.",
    "Sedang Magang": "Anda sedang menjalani masa magang di DPMPTSP.",
    "Selesai": "Masa magang telah selesai. Terima kasih atas kontribusi Anda. Buka atau unduh Sertifikat Magang dan Surat Keterangan Keluar Magang di bawah ini apabila sudah diunggah oleh admin."
  };

  function galat(msg) {
    const g = $("#galat");
    g.textContent = msg;
    g.classList.remove("hidden");
    $("#hasil").classList.add("hidden");
  }

  function tampil(a) {
    kodeAktif = a.kode;
    $("#galat").classList.add("hidden");
    $("#h-kode").textContent = a.kode;
    $("#h-badge").innerHTML = U.badge(a.status);
    $("#h-arti").textContent = ARTI[a.status] || "";
    $("#h-ringkas").innerHTML = `
      <div><dt>Nama ${a.tipe === "kelompok" ? "Ketua Kelompok" : "Lengkap"}</dt><dd>${U.esc(a.nama)}</dd></div>
      <div><dt>NIM / NIS</dt><dd>${U.esc(a.nim || "-")}</dd></div>
      <div><dt>Asal Sekolah / Universitas</dt><dd>${U.esc(a.instansi)}</dd></div>
      <div><dt>Jurusan / Program Studi</dt><dd>${U.esc(a.jurusan || "-")}</dd></div>
      <div><dt>Jalur Pendaftaran</dt><dd>${a.tipe === "kelompok" ? "Kelompok (" + (a.jumlahAnggota + 1) + " orang)" : "Mandiri"}</dd></div>
      <div><dt>Tanggal Pengajuan</dt><dd>${U.tgl(a.dibuat, true)}</dd></div>
      <div><dt>Rencana Magang</dt><dd>${U.tgl(a.tglMulai)} &ndash; ${U.tgl(a.tglSelesai)}</dd></div>
      <div><dt>Terakhir Diperbarui</dt><dd>${U.tgl(a.diperbarui, true)}</dd></div>`;

    $("#h-dok").innerHTML = (a.dokumen || []).map((d) =>
      `<li><span><b>${U.esc(d.jenis)}</b><br><small style="color:var(--abu)">${U.esc(d.nama)}</small></span><span class="badge b-diterima">Terkirim</span></li>`
    ).join("") || "<li>Belum ada dokumen.</li>";

    // Dokumen Kelulusan (Sertifikat Magang & Surat Keterangan Keluar Magang)
    const dokLulus = a.dokumenKelulusan || [];
    $("#blok-kelulusan").classList.toggle("hidden", dokLulus.length === 0);
    if (dokLulus.length > 0) {
      $("#h-kelulusan").innerHTML = dokLulus.map((d) => `
        <li>
          <span><b>${U.esc(d.jenis)}</b><br><small style="color:var(--abu)">${U.esc(d.nama)}</small></span>
          ${d.url ? `
            <div style="display:flex;gap:8px;flex-wrap:wrap">
              <button type="button" class="btn btn-kuning btn-kecil btn-buka-dok" data-jenis="${U.esc(d.jenis)}" data-nama="${U.esc(d.nama)}" data-url="${U.esc(d.url)}">Buka Dokumen</button>
              <a class="btn btn-hijau btn-kecil" href="${U.esc(toDownloadUrl(d.url))}" target="_blank" rel="noopener" ${d.url.startsWith("data:") ? `download="${U.esc(d.nama)}"` : ""}>Unduh</a>
            </div>` : '<span class="badge b-selesai">Tersedia</span>'}
        </li>`).join("");
      document.querySelectorAll("#h-kelulusan .btn-buka-dok").forEach((btn) => {
        btn.onclick = () => bukaPratinjauDokumen(btn.dataset.jenis, btn.dataset.nama, btn.dataset.url);
      });
    }

    const ps = (a.pesan || []).slice().reverse();
    $("#h-pesan").innerHTML = ps.length
      ? ps.map((p) => `<li class="${p.dari === "admin" ? "admin" : ""}"><span class="titik"></span><div><b>${p.dari === "admin" ? "Admin" : "Anda"}</b><small>${U.tgl(p.waktu, true)}</small>${U.esc(p.teks)}</div></li>`).join("")
      : '<li><span class="titik"></span><div>Belum ada pesan.</div></li>';

    const perlu = a.status === "Perlu Perbaikan";
    $("#blok-perbaikan").classList.toggle("hidden", !perlu);
    if (perlu) {
      const jenis = (a.dokumen || []).map((d) => d.jenis);
      $("#p-jenis").innerHTML = jenis.map((j) => `<option>${U.esc(j)}</option>`).join("") + "<option>Dokumen lainnya</option>";
    }
    $("#hasil").classList.remove("hidden");
    if (window.U && U.animateTab) U.animateTab($("#hasil"));
  }

  async function cari(kode) {
    $("#galat").classList.add("hidden");
    if (!kode.trim()) return galat("Masukkan kode pendaftaran terlebih dahulu.");
    const btn = $("#cari"); btn.disabled = true; btn.textContent = "Mencari...";
    try { tampil(await API.cekStatus(kode)); }
    catch (e) { galat(e.message); }
    finally { btn.disabled = false; btn.textContent = "Cek Status"; }
  }

  $("#form-kode").addEventListener("submit", (e) => { e.preventDefault(); cari($("#kode").value); });

  // Pemulihan Kode Pendaftaran Mandiri
  $("#toggle-lupa-kode").onclick = () => {
    const p = $("#panel-lupa-kode");
    p.classList.toggle("hidden");
    if (!p.classList.contains("hidden") && window.U && U.animateTab) U.animateTab(p);
  };

  $("#form-pulihkan").addEventListener("submit", async (e) => {
    e.preventDefault();
    const out = $("#pulih-hasil");
    out.classList.add("hidden");
    const btn = $("#btn-pulihkan");
    btn.disabled = true; btn.textContent = "Mencari data...";
    try {
      const hasil = await API.pulihkanKode($("#pulih-email").value, $("#pulih-nim").value);
      out.innerHTML = hasil.map((item) => `
        <div class="alert alert-ok" style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:8px">
          <div>
            <b>${U.esc(item.nama)}</b> (${U.esc(item.instansi)})<br>
            Kode Pendaftaran: <b style="font-size:15px;letter-spacing:1px">${U.esc(item.kode)}</b> &middot; ${U.badge(item.status)}
          </div>
          <button type="button" class="btn btn-merah btn-kecil btn-gunakan-kode" data-kode="${U.esc(item.kode)}">Gunakan &amp; Cek Status</button>
        </div>`).join("");
      out.classList.remove("hidden");
      out.querySelectorAll(".btn-gunakan-kode").forEach((b) => {
        b.onclick = () => {
          $("#kode").value = b.dataset.kode;
          $("#panel-lupa-kode").classList.add("hidden");
          cari(b.dataset.kode);
        };
      });
    } catch (err) {
      out.innerHTML = `<div class="alert alert-err" style="margin-bottom:0">${U.esc(err.message)}</div>`;
      out.classList.remove("hidden");
    } finally {
      btn.disabled = false; btn.textContent = "Temukan Kode Pendaftaran";
    }
  });

  $("#form-perbaikan").addEventListener("submit", async (e) => {
    e.preventDefault();
    const pg = $("#p-galat"); pg.classList.add("hidden");
    const f = $("#p-file").files[0], pesan = $("#p-pesan").value.trim();
    if (!f && !pesan) { pg.textContent = "Pilih file perbaikan atau tulis pesan untuk admin."; return pg.classList.remove("hidden"); }
    if (f && f.size > MAKS) { pg.textContent = `Ukuran file melebihi batas maksimal ${C.MAKS_FILE_MB} MB.`; return pg.classList.remove("hidden"); }
    const btn = $("#p-kirim"); btn.disabled = true; btn.textContent = "Mengirim...";
    try {
      const dokumen = [];
      if (f) dokumen.push({ jenis: $("#p-jenis").value, nama: f.name, mime: f.type, data: await U.fileKeBase64(f) });
      const a = await API.perbaiki(kodeAktif, { pesan, dokumen });
      $("#p-file").value = ""; $("#p-pesan").value = "";
      tampil(a); U.toast("Perbaikan dokumen terkirim");
    } catch (err) { pg.textContent = err.message; pg.classList.remove("hidden"); }
    finally { btn.disabled = false; btn.textContent = "Kirim Perbaikan"; }
  });


  /* ---------- Pratinjau & Buka Dokumen Langsung ---------- */
  let activeBlobUrl = null;

  function toPreviewUrl(url) {
    if (!url) return "";
    const driveMatch = String(url).match(/\/file\/d\/([-\w]{25,})/) || String(url).match(/[?&]id=([-\w]{25,})/);
    if (driveMatch) {
      return `https://drive.google.com/file/d/${driveMatch[1]}/preview`;
    }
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

  function toDownloadUrl(url) {
    if (!url) return "";
    const driveMatch = String(url).match(/\/file\/d\/([-\w]{25,})/) || String(url).match(/[?&]id=([-\w]{25,})/);
    if (driveMatch) {
      return `https://drive.google.com/uc?export=download&id=${driveMatch[1]}`;
    }
    return toPreviewUrl(url);
  }

  function isImageDoc(nama, url) {
    return /\.(jpg|jpeg|png|gif|webp)$/i.test(nama || "") || /^data:image\//i.test(url || "");
  }

  function bukaPratinjauDokumen(jenis, nama, url) {
    if (!url) return U.toast("File dokumen tidak tersedia.");
    const previewUrl = toPreviewUrl(url);
    $("#md-judul").textContent = `${jenis} - ${nama}`;
    $("#md-tab-baru").href = previewUrl;
    const btnUnduh = $("#md-unduh");
    btnUnduh.href = toDownloadUrl(url);
    btnUnduh.setAttribute("download", nama || "dokumen");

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
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && $("#modal-dokumen") && !$("#modal-dokumen").classList.contains("hidden")) {
      tutupPratinjauDokumen();
    }
  });

  if ($("#cetak-bukti-status")) {
    $("#cetak-bukti-status").onclick = () => window.print();
  }

  const awal = new URLSearchParams(location.search).get("kode");
  if (awal) { $("#kode").value = awal; cari(awal); }
})();
