(function () {
  const C = window.APP_CONFIG;
  const MAKS = C.MAKS_FILE_MB * 1024 * 1024;
  const BERKAS = {
    mandiri: [
      { jenis: "Surat Pengantar", wajib: true },
      { jenis: "CV", wajib: false },
      { jenis: "Transkrip Nilai / Rapor", wajib: true },
      { jenis: "Pas Foto", wajib: true }
    ],
    kelompok: [
      { jenis: "Surat Pengantar Kelompok", wajib: true },
      { jenis: "CV Ketua", wajib: false },
      { jenis: "KTM / Kartu Pelajar Seluruh Anggota", wajib: true, ket: "Gabungkan semua anggota dalam 1 file PDF" },
      { jenis: "Proposal / Rencana Kegiatan", wajib: false }
    ]
  };

  let tipe = "mandiri";
  const $ = (s) => document.querySelector(s);
  const form = $("#form");

  if ($("#maks")) $("#maks").textContent = C.MAKS_FILE_MB;

  function renderBerkas() {
    $("#daftar-berkas").innerHTML = BERKAS[tipe].map((b, i) => `
      <div class="berkas" data-i="${i}">
        <div class="nama">${U.esc(b.jenis)} ${b.wajib ? "<em>*</em>" : "<small>(opsional)</small>"}</div>
        ${b.ket ? `<div class="info">${U.esc(b.ket)}</div>` : ""}
        <input type="file" accept=".pdf,.jpg,.jpeg,.png">
        <div class="info ket-file"></div>
      </div>`).join("");
    document.querySelectorAll(".berkas input[type=file]").forEach((inp) => {
      inp.onchange = () => {
        const box = inp.closest(".berkas"), ket = box.querySelector(".ket-file"), f = inp.files[0];
        if (!f) { box.classList.remove("terisi"); ket.textContent = ""; return; }
        if (f.size > MAKS) {
          inp.value = "";
          box.classList.remove("terisi");
          ket.style.color = "var(--merah)";
          ket.textContent = `Ukuran file melebihi batas maksimal ${C.MAKS_FILE_MB} MB`;
          return;
        }
        ket.style.color = "var(--hijau-tua)";
        box.classList.add("terisi");
        ket.textContent = `Siap diunggah: ${f.name} (${(f.size / (1024 * 1024)).toFixed(2)} MB)`;
      };
    });
  }

  function tambahAnggota() {
    const n = document.querySelectorAll(".anggota").length + 1;
    const d = document.createElement("div");
    d.className = "anggota";
    d.innerHTML = `
      <h4>Anggota ${n}</h4>
      <button type="button" class="hapus-anggota" title="Hapus">&times;</button>
      <div class="baris tiga">
        <div class="field"><label>Nama Lengkap *</label><input type="text" class="a-nama"></div>
        <div class="field"><label>NIM / NIS *</label><input type="text" class="a-nim"></div>
        <div class="field"><label>Jurusan *</label><input type="text" class="a-jur"></div>
      </div>`;
    d.querySelector(".hapus-anggota").onclick = () => {
      d.remove();
      document.querySelectorAll(".anggota h4").forEach((h, i) => (h.textContent = "Anggota " + (i + 1)));
    };
    $("#daftar-anggota").appendChild(d);
  }

  function setTipe(t) {
    tipe = t;
    document.querySelectorAll(".tab").forEach((b) => b.classList.toggle("aktif", b.dataset.tipe === t));
    $("#blok-anggota").classList.toggle("hidden", t !== "kelompok");
    $("#leg-data").textContent = t === "kelompok" ? "Data Ketua Kelompok" : "Data Pendaftar";
    $("#ket-ketua").textContent = t === "kelompok" ? "(Ketua) " : "";
    if (t === "kelompok" && !document.querySelector(".anggota")) tambahAnggota();
    renderBerkas();
    if (window.U && U.animateTab) {
      U.animateTab($("#form"));
      if (t === "kelompok") U.animateTab($("#blok-anggota"));
    }
  }

  document.querySelectorAll(".tab").forEach((b) => (b.onclick = () => setTipe(b.dataset.tipe)));
  $("#tambah-anggota").onclick = tambahAnggota;

  function galat(msg) {
    const g = $("#galat"); g.textContent = msg; g.classList.remove("hidden");
    g.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    $("#galat").classList.add("hidden");

    for (const el of form.querySelectorAll("[required]")) {
      if (!el.value.trim()) { el.focus(); return galat("Mohon lengkapi semua kolom bertanda *."); }
    }
    const email = form.email.value.trim();
    if (!/^\S+@\S+\.\S+$/.test(email)) return galat("Format email tidak valid.");
    if (!/^[0-9+\-\s]{8,16}$/.test(form.telp.value.trim())) return galat("Nomor WhatsApp tidak valid.");
    if (form.tglSelesai.value < form.tglMulai.value) return galat("Tanggal selesai tidak boleh sebelum tanggal mulai.");
    const minHari = (C.PERIODE_MAGANG && Number(C.PERIODE_MAGANG.minimalHariSebelumMulai)) || 0;
    if (minHari > 0 && form.tglMulai.value) {
      const hariIni = new Date();
      hariIni.setHours(0, 0, 0, 0);
      const batasMinimal = new Date(hariIni);
      batasMinimal.setDate(hariIni.getDate() + minHari);
      const mulai = new Date(form.tglMulai.value + "T00:00:00");
      if (mulai < batasMinimal) {
        return galat(`Pengajuan magang wajib dilakukan minimal H-${minHari} sebelum tanggal mulai (${U.tgl(batasMinimal.toISOString())} atau setelahnya).`);
      }
    }

    const anggota = [];
    if (tipe === "kelompok") {
      for (const a of document.querySelectorAll(".anggota")) {
        const nama = a.querySelector(".a-nama").value.trim(), nim = a.querySelector(".a-nim").value.trim(), jur = a.querySelector(".a-jur").value.trim();
        if (!nama || !nim || !jur) return galat("Lengkapi data semua anggota atau hapus anggota yang kosong.");
        anggota.push({ nama, nim, jurusan: jur });
      }
      if (!anggota.length) return galat("Kelompok minimal memiliki 1 anggota selain ketua.");
    }

    const dokumen = [];
    const boxes = document.querySelectorAll(".berkas");
    for (let i = 0; i < boxes.length; i++) {
      const f = boxes[i].querySelector("input[type=file]").files[0], def = BERKAS[tipe][i];
      if (!f) { if (def.wajib) return galat(`Dokumen "${def.jenis}" wajib diunggah.`); continue; }
      dokumen.push({ jenis: def.jenis, nama: f.name, mime: f.type, file: f });
    }

    const btn = $("#kirim"); btn.disabled = true; btn.textContent = "Mengirim... mohon tunggu";
    try {
      for (const d of dokumen) { d.data = await U.fileKeBase64(d.file); delete d.file; }
      const hasil = await API.kirim({
        tipe,
        nama: form.nama.value.trim(),
        instansi: form.instansi.value.trim(),
        jurusan: form.jurusan.value.trim(),
        nim: form.nim.value.trim(),
        email,
        telp: form.telp.value.trim(),
        tglMulai: form.tglMulai.value,
        tglSelesai: form.tglSelesai.value,
        anggota,
        dokumen
      });

      const waktuAjuan = new Date().toISOString();
      const jalurTeks = tipe === "kelompok" ? `Kelompok (${anggota.length + 1} orang)` : "Mandiri";
      $("#kode-hasil").textContent = hasil.kode;
      $("#bukti-ringkas").innerHTML = `
        <div><dt>Nama ${tipe === "kelompok" ? "Ketua Kelompok" : "Lengkap"}</dt><dd>${U.esc(form.nama.value.trim())}</dd></div>
        <div><dt>NIM / NIS</dt><dd>${U.esc(form.nim.value.trim())}</dd></div>
        <div><dt>Asal Sekolah / Universitas</dt><dd>${U.esc(form.instansi.value.trim())}</dd></div>
        <div><dt>Jurusan / Program Studi</dt><dd>${U.esc(form.jurusan.value.trim())}</dd></div>
        <div><dt>Jalur Pendaftaran</dt><dd>${U.esc(jalurTeks)}</dd></div>
        <div><dt>Tanggal Pengajuan</dt><dd>${U.tgl(waktuAjuan, true)}</dd></div>
        <div><dt>Rencana Periode Magang</dt><dd>${U.tgl(form.tglMulai.value)} &ndash; ${U.tgl(form.tglSelesai.value)}</dd></div>
        <div><dt>Status Awal</dt><dd>Menunggu Verifikasi</dd></div>
      `;
      $("#ke-status").href = "status.html?kode=" + encodeURIComponent(hasil.kode);
      $("#panel-form").classList.add("hidden");
      $("#panel-sukses").classList.remove("hidden");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      galat(err.message || "Gagal mengirim. Coba lagi.");
      btn.disabled = false; btn.textContent = "Kirim Pendaftaran";
    }
  });

  $("#salin").onclick = () => {
    const k = $("#kode-hasil").textContent;
    (navigator.clipboard ? navigator.clipboard.writeText(k) : Promise.reject())
      .then(() => U.toast("Kode pendaftaran berhasil disalin"))
      .catch(() => U.toast("Salin manual: " + k));
  };

  if ($("#cetak-bukti")) {
    $("#cetak-bukti").onclick = () => window.print();
  }

  setTipe("mandiri");
})();
