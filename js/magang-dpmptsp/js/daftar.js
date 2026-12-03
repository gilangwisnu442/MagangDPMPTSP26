(function () {
  const C = window.APP_CONFIG;
  const MAKS = C.MAKS_FILE_MB * 1024 * 1024;
  const BERKAS = {
    mandiri: [
      { jenis: "Surat Pengantar", wajib: true },
      { jenis: "CV", wajib: false},
      { jenis: "Transkrip Nilai / Rapor", wajib: true },
      { jenis: "Pas Foto", wajib: true }
    ],
    kelompok: [
      { jenis: "Surat Pengantar Kelompok", wajib: true },
      { jenis: "CV Ketua", wajib: false},
      { jenis: "KTM / Kartu Pelajar Seluruh Anggota", wajib: true, ket: "Gabungkan semua anggota dalam 1 file PDF" },
      { jenis: "Proposal / Rencana Kegiatan", wajib: false }
    ]
  };

  let tipe = "mandiri";
  const $ = (s) => document.querySelector(s);
  const form = $("#form");

  $("#maks").textContent = C.MAKS_FILE_MB;
  // $("#bidang").innerHTML = '<option value="">-- Pilih bidang --</option>' + C.BIDANG.map((b) => `<option>${U.esc(b)}</option>`).join("");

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
        if (f.size > MAKS) { inp.value = ""; box.classList.remove("terisi"); ket.textContent = `❌ Ukuran file melebihi ${C.MAKS_FILE_MB} MB`; return; }
        box.classList.add("terisi"); ket.textContent = `✓ ${f.name} (${(f.size / 1024).toFixed(0)} KB)`;
      };
    });
  }

  function tambahAnggota() {
    const n = document.querySelectorAll(".anggota").length + 1;
    const d = document.createElement("div");
    d.className = "anggota";
    d.innerHTML = `
      <h4>Anggota ${n}</h4>
      <button type="button" class="hapus-anggota" title="Hapus">✕</button>
      <div class="baris tiga">
        <div class="field"><label>Nama Lengkap *</label><input type="text" class="a-nama"></div>
        <div class="field"><label>NIM / NIS *</label><input type="text" class="a-nim"></div>
        <div class="field"><label>Jurusan *</label><input type="text" class="a-jur"></div>
      </div>`;
    d.querySelector(".hapus-anggota").onclick = () => { d.remove(); document.querySelectorAll(".anggota h4").forEach((h, i) => (h.textContent = "Anggota " + (i + 1))); };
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

    // Validasi isian
    for (const el of form.querySelectorAll("[required]")) {
      if (!el.value.trim()) { el.focus(); return galat("Mohon lengkapi semua kolom bertanda *."); }
    }
    const email = form.email.value.trim();
    if (!/^\S+@\S+\.\S+$/.test(email)) return galat("Format email tidak valid.");
    if (!/^[0-9+\-\s]{8,16}$/.test(form.telp.value.trim())) return galat("Nomor WhatsApp tidak valid.");
    if (form.tglSelesai.value < form.tglMulai.value) return galat("Tanggal selesai tidak boleh sebelum tanggal mulai.");

    const anggota = [];
    if (tipe === "kelompok") {
      for (const a of document.querySelectorAll(".anggota")) {
        const nama = a.querySelector(".a-nama").value.trim(), nim = a.querySelector(".a-nim").value.trim(), jur = a.querySelector(".a-jur").value.trim();
        if (!nama || !nim || !jur) return galat("Lengkapi data semua anggota atau hapus anggota yang kosong.");
        anggota.push({ nama, nim, jurusan: jur });
      }
      if (!anggota.length) return galat("Kelompok minimal memiliki 1 anggota selain ketua.");
    }

    // Validasi dokumen
    const dokumen = [];
    const boxes = document.querySelectorAll(".berkas");
    for (let i = 0; i < boxes.length; i++) {
      const f = boxes[i].querySelector("input[type=file]").files[0], def = BERKAS[tipe][i];
      if (!f) { if (def.wajib) return galat(`Dokumen "${def.jenis}" wajib diunggah.`); continue; }
      dokumen.push({ jenis: def.jenis, nama: f.name, mime: f.type, file: f });
    }

    const btn = $("#kirim"); btn.disabled = true; btn.textContent = "Mengirim… mohon tunggu";
    try {
      for (const d of dokumen) { d.data = await U.fileKeBase64(d.file); delete d.file; }
      // const hasil = await API.kirim({
      //   tipe, nama: form.nama.value.trim(), instansi: form.instansi.value.trim(), jurusan: form.jurusan.value.trim(),
      //   nim: form.nim.value.trim(), email, telp: form.telp.value.trim(), bidang: form.bidang.value,
      //   tglMulai: form.tglMulai.value, tglSelesai: form.tglSelesai.value, anggota, dokumen
      // });
      
const hasil = await API.kirim({
  tipe,
  nama: form.nama.value.trim(),
  instansi: form.instansi.value.trim(),
  jurusan: form.jurusan.value.trim(),
  nim: form.nim.value.trim(),
  email,
  telp: form.telp.value.trim(),

  // bidang: form.bidang.value, // Dinonaktifkan karena input bidang belum digunakan.

  tglMulai: form.tglMulai.value,
  tglSelesai: form.tglSelesai.value,
  anggota,
  dokumen
});

      $("#kode-hasil").textContent = hasil.kode;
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
    (navigator.clipboard ? navigator.clipboard.writeText(k) : Promise.reject()).then(() => U.toast("Kode disalin ✓")).catch(() => U.toast("Salin manual: " + k));
  };

  setTipe("mandiri");
})();
