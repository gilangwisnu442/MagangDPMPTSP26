(function () {
  const C = window.APP_CONFIG;
  const MAKS = C.MAKS_FILE_MB * 1024 * 1024;
  const $ = (s) => document.querySelector(s);
  let kodeAktif = "";

  const ARTI = {
    "Menunggu Verifikasi": "Dokumenmu sudah kami terima dan sedang menunggu diperiksa oleh admin. Mohon cek berkala.",
    "Perlu Perbaikan": "Ada dokumen atau data yang perlu diperbaiki. Baca pesan admin di bawah lalu kirim perbaikan.",
    "Diterima": "Selamat! Pendaftaran magangmu diterima. Pantau pesan admin untuk informasi selanjutnya.",
    "Ditolak": "Mohon maaf, pendaftaranmu belum dapat kami terima. Lihat pesan admin bila ada keterangan.",
    "Sedang Magang": "Kamu sedang menjalani masa magang. Semangat!",
    "Selesai": "Masa magang telah selesai. Terima kasih atas kontribusimu."
  };

  function galat(msg) { const g = $("#galat"); g.textContent = msg; g.classList.remove("hidden"); $("#hasil").classList.add("hidden"); }

  function tampil(a) {
    kodeAktif = a.kode;
    $("#galat").classList.add("hidden");
    $("#h-kode").textContent = a.kode;
    $("#h-badge").innerHTML = U.badge(a.status);
    $("#h-arti").textContent = ARTI[a.status] || "";
    $("#h-ringkas").innerHTML = `
      <div><dt>Nama</dt><dd>${U.esc(a.nama)}</dd></div>
      <div><dt>Jalur</dt><dd>${a.tipe === "kelompok" ? "Kelompok (" + (a.jumlahAnggota + 1) + " orang)" : "Mandiri"}</dd></div>
      <div><dt>Asal Instansi</dt><dd>${U.esc(a.instansi)}</dd></div>
      <div><dt>Bidang</dt><dd>${U.esc(a.bidang || "-")}</dd></div>
      <div><dt>Rencana Magang</dt><dd>${U.tgl(a.tglMulai)} – ${U.tgl(a.tglSelesai)}</dd></div>
      <div><dt>Terakhir Diperbarui</dt><dd>${U.tgl(a.diperbarui, true)}</dd></div>`;
    $("#h-dok").innerHTML = (a.dokumen || []).map((d) => `<li><span>📄 <b>${U.esc(d.jenis)}</b><br><small style="color:var(--abu)">${U.esc(d.nama)}</small></span><span class="badge b-diterima">Terkirim</span></li>`).join("") || '<li>Belum ada dokumen.</li>';
    const ps = (a.pesan || []).slice().reverse();
    $("#h-pesan").innerHTML = ps.length
      ? ps.map((p) => `<li class="${p.dari === "admin" ? "admin" : ""}"><span class="titik"></span><div><b>${p.dari === "admin" ? "Admin" : "Kamu"}</b><small>${U.tgl(p.waktu, true)}</small>${U.esc(p.teks)}</div></li>`).join("")
      : '<li><span class="titik"></span><div>Belum ada pesan.</div></li>';

    // Form perbaikan hanya muncul saat diminta
    const perlu = a.status === "Perlu Perbaikan";
    $("#blok-perbaikan").classList.toggle("hidden", !perlu);
    if (perlu) {
      const jenis = (a.dokumen || []).map((d) => d.jenis);
      $("#p-jenis").innerHTML = jenis.map((j) => `<option>${U.esc(j)}</option>`).join("") + "<option>Dokumen lainnya</option>";
    }
    $("#hasil").classList.remove("hidden");
  }

  async function cari(kode) {
    $("#galat").classList.add("hidden");
    if (!kode.trim()) return galat("Masukkan kode pendaftaran terlebih dahulu.");
    const btn = $("#cari"); btn.disabled = true; btn.textContent = "Mencari…";
    try { tampil(await API.cekStatus(kode)); }
    catch (e) { galat(e.message); }
    finally { btn.disabled = false; btn.textContent = "Cek Status"; }
  }

  $("#form-kode").addEventListener("submit", (e) => { e.preventDefault(); cari($("#kode").value); });

  $("#form-perbaikan").addEventListener("submit", async (e) => {
    e.preventDefault();
    const pg = $("#p-galat"); pg.classList.add("hidden");
    const f = $("#p-file").files[0], pesan = $("#p-pesan").value.trim();
    if (!f && !pesan) { pg.textContent = "Pilih file perbaikan atau tulis pesan untuk admin."; return pg.classList.remove("hidden"); }
    if (f && f.size > MAKS) { pg.textContent = `Ukuran file melebihi ${C.MAKS_FILE_MB} MB.`; return pg.classList.remove("hidden"); }
    const btn = $("#p-kirim"); btn.disabled = true; btn.textContent = "Mengirim…";
    try {
      const dokumen = [];
      if (f) dokumen.push({ jenis: $("#p-jenis").value, nama: f.name, mime: f.type, data: await U.fileKeBase64(f) });
      const a = await API.perbaiki(kodeAktif, { pesan, dokumen });
      $("#p-file").value = ""; $("#p-pesan").value = "";
      tampil(a); U.toast("Perbaikan terkirim ✓");
    } catch (err) { pg.textContent = err.message; pg.classList.remove("hidden"); }
    finally { btn.disabled = false; btn.textContent = "Kirim Perbaikan"; }
  });

  const awal = new URLSearchParams(location.search).get("kode");
  if (awal) { $("#kode").value = awal; cari(awal); }
})();
