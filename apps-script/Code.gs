/**
 * BACKEND WEB MAGANG - Google Apps Script
 * Database = Google Sheets (lembar "Pendaftaran"), file = Google Drive.
 */

var NAMA_SHEET = "Pendaftaran";
var KOLOM = ["kode", "tipe", "status", "dibuat", "diperbarui", "nama", "nim", "instansi", "jurusan", "email", "telp",
  "bidang", "tglMulai", "tglSelesai", "anggota", "dokumen", "dokumenKelulusan", "pesan", "catatan", "belumDibaca"];
var JSON_KOLOM = ["anggota", "dokumen", "dokumenKelulusan", "pesan"];
var STATUS_VALID = ["Menunggu Verifikasi", "Perlu Perbaikan", "Diterima", "Ditolak", "Sedang Magang", "Selesai"];

function setup() {
  var props = PropertiesService.getScriptProperties();
  if (!props.getProperty("ADMIN_PASSWORD")) props.setProperty("ADMIN_PASSWORD", "GANTI-PASSWORD-INI");
  sheet_();
  folder_();
  Logger.log("Selesai. Ubah ADMIN_PASSWORD di Project Settings > Script Properties.");
}

function doGet() { return out_({ ok: true, data: "API magang aktif" }); }

function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(20000);
    var req = JSON.parse(e.postData.contents);
    var fn = ACTIONS[req.action];
    if (!fn) throw new Error("Aksi tidak dikenal.");
    return out_({ ok: true, data: fn(req) });
  } catch (err) {
    return out_({ ok: false, error: String(err.message || err) });
  } finally {
    try { lock.releaseLock(); } catch (x) {}
  }
}

var ACTIONS = {
  submit: function (r) {
    var f = r.form || {};
    ["tipe", "nama", "instansi", "email", "telp"].forEach(function (k) { if (!f[k]) throw new Error("Data belum lengkap."); });
    var now = new Date().toISOString();
    var app = {
      kode: kodeBaru_(), tipe: f.tipe === "kelompok" ? "kelompok" : "mandiri", status: "Menunggu Verifikasi",
      dibuat: now, diperbarui: now, nama: f.nama, nim: f.nim || "", instansi: f.instansi, jurusan: f.jurusan || "",
      email: f.email, telp: f.telp, bidang: f.bidang || "", tglMulai: f.tglMulai || "", tglSelesai: f.tglSelesai || "",
      anggota: f.anggota || [], dokumen: simpanFile_(f.dokumen, null), dokumenKelulusan: [], pesan: [], catatan: "", belumDibaca: true
    };
    tambah_(app);
    return { kode: app.kode };
  },

  status: function (r) {
    var a = cari_(String(r.kode || "").trim().toUpperCase());
    if (!a) throw new Error("Kode tidak ditemukan. Periksa kembali penulisannya.");
    return aman_(a.obj);
  },

  recover: function (r) {
    var email = String(r.email || "").trim().toLowerCase();
    var nim = String(r.nim || "").trim().toLowerCase();
    if (!email || !nim) throw new Error("Email dan NIM/NIS wajib diisi.");
    var all = semua_();
    var matches = all.filter(function (x) {
      var emailOk = String(x.email || "").trim().toLowerCase() === email;
      var nimOk = String(x.nim || "").trim().toLowerCase() === nim;
      var angOk = (x.anggota || []).some(function (m) {
        return String(m.nim || "").trim().toLowerCase() === nim;
      });
      return emailOk && (nimOk || angOk);
    });
    if (!matches.length) throw new Error("Data pendaftaran tidak ditemukan. Pastikan Email dan NIM/NIS sesuai.");
    return matches.map(function (m) {
      return { kode: m.kode, nama: m.nama, instansi: m.instansi, status: m.status, dibuat: m.dibuat };
    });
  },

  revise: function (r) {
    var a = cari_(String(r.kode || "").toUpperCase());
    if (!a) throw new Error("Kode tidak ditemukan.");
    var o = a.obj;
    simpanFile_(r.dokumen, o.kode).forEach(function (d) {
      var i = -1;
      for (var k = 0; k < o.dokumen.length; k++) if (o.dokumen[k].jenis === d.jenis) i = k;
      if (i >= 0) o.dokumen[i] = d; else o.dokumen.push(d);
    });
    o.pesan.push({ dari: "peserta", teks: r.pesan || "(Peserta mengirim perbaikan dokumen)", waktu: new Date().toISOString() });
    o.status = "Menunggu Verifikasi"; o.belumDibaca = true; o.diperbarui = new Date().toISOString();
    tulis_(a.baris, o);
    return aman_(o);
  },

  stats: function () {
    var all = semua_(), n = function (s) { return all.filter(function (a) { return a.status === s; }).length; };
    return { total: all.length, menunggu: n("Menunggu Verifikasi"), diterima: n("Diterima"), magang: n("Sedang Magang") };
  },

  list: function (r) { auth_(r); return semua_().reverse(); },

  update: function (r) {
    auth_(r);
    var a = cari_(r.kode); if (!a) throw new Error("Data tidak ditemukan.");
    if (r.status) {
      if (STATUS_VALID.indexOf(r.status) < 0) throw new Error("Status tidak valid.");
      a.obj.status = r.status;
    }
    if (r.catatan !== undefined) a.obj.catatan = String(r.catatan);
    a.obj.diperbarui = new Date().toISOString();
    tulis_(a.baris, a.obj);
    return a.obj;
  },

  uploadGraduation: function (r) {
    auth_(r);
    var a = cari_(r.kode); if (!a) throw new Error("Data peserta tidak ditemukan.");
    var o = a.obj;
    o.dokumenKelulusan = o.dokumenKelulusan || [];
    var baru = simpanFile_(r.dokumen, o.kode);
    baru.forEach(function (d) {
      var idx = -1;
      for (var k = 0; k < o.dokumenKelulusan.length; k++) {
        if (o.dokumenKelulusan[k].jenis === d.jenis) idx = k;
      }
      if (idx >= 0) o.dokumenKelulusan[idx] = d;
      else o.dokumenKelulusan.push(d);
    });
    if (r.setSelesai) o.status = "Selesai";
    o.pesan.push({
      dari: "admin",
      teks: "Admin telah mengunggah dokumen penyelesaian magang (" + baru.map(function (x) { return x.jenis; }).join(", ") + "). Silakan unduh melalui halaman Cek Status.",
      waktu: new Date().toISOString()
    });
    o.diperbarui = new Date().toISOString();
    tulis_(a.baris, o);
    try {
      MailApp.sendEmail(o.email, "Sertifikat & Surat Keterangan Selesai Magang - " + o.kode,
        "Halo " + o.nama + ",\n\nDokumen penyelesaian magang Anda telah tersedia. Silakan unduh melalui halaman Cek Status menggunakan kode pendaftaran: " + o.kode);
    } catch (x) {}
    return o;
  },

  message: function (r) {
    auth_(r);
    var a = cari_(r.kode); if (!a) throw new Error("Data tidak ditemukan.");
    a.obj.pesan.push({ dari: "admin", teks: String(r.teks || ""), waktu: new Date().toISOString() });
    if (r.status && STATUS_VALID.indexOf(r.status) >= 0) a.obj.status = r.status;
    a.obj.diperbarui = new Date().toISOString();
    tulis_(a.baris, a.obj);
    try {
      MailApp.sendEmail(a.obj.email, "Pesan terkait pendaftaran magang " + a.obj.kode,
        "Halo " + a.obj.nama + ",\n\nAdmin mengirim pesan:\n\n" + r.teks + "\n\nCek status & kirim perbaikan dengan kode: " + a.obj.kode);
    } catch (x) {}
    return a.obj;
  },

  "delete": function (r) {
    auth_(r);
    var n = 0;
    (r.kodes || []).forEach(function (kode) {
      var a = cari_(kode);
      if (!a || (a.obj.status !== "Ditolak" && a.obj.status !== "Selesai")) return;
      var semuaDok = (a.obj.dokumen || []).concat(a.obj.dokumenKelulusan || []);
      semuaDok.forEach(function (d) {
        var m = String(d.url || "").match(/[-\w]{25,}/);
        if (m) { try { DriveApp.getFileById(m[0]).setTrashed(true); } catch (e) {} }
      });
      sheet_().deleteRow(a.baris);
      n++;
    });
    return { dihapus: n };
  },

  read: function (r) {
    auth_(r);
    var a = cari_(r.kode); if (!a) return true;
    a.obj.belumDibaca = false; tulis_(a.baris, a.obj);
    return true;
  }
};

function out_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

function auth_(r) {
  var pw = PropertiesService.getScriptProperties().getProperty("ADMIN_PASSWORD");
  if (!pw || r.pw !== pw) throw new Error("Password salah.");
}

function sheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(NAMA_SHEET);
  if (!sh) { sh = ss.insertSheet(NAMA_SHEET); }
  if (sh.getLastRow() === 0) {
    sh.appendRow(KOLOM);
    sh.getRange(1, 1, 1, KOLOM.length).setFontWeight("bold").setBackground("#E6B31E");
    sh.setFrozenRows(1);
  }
  return sh;
}

function folder_() {
  var props = PropertiesService.getScriptProperties();
  var id = props.getProperty("FOLDER_ID");
  if (id) { try { return DriveApp.getFolderById(id); } catch (e) {} }
  var f = DriveApp.createFolder("Dokumen Magang");
  props.setProperty("FOLDER_ID", f.getId());
  return f;
}

function kodeBaru_() {
  var ch = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789", d = new Date(), k;
  var ym = String(d.getFullYear()).slice(2) + ("0" + (d.getMonth() + 1)).slice(-2);
  do {
    var s = ""; for (var i = 0; i < 5; i++) s += ch.charAt(Math.floor(Math.random() * ch.length));
    k = "MGN-" + ym + "-" + s;
  } while (cari_(k));
  return k;
}

function simpanFile_(list, kode) {
  var hasil = [];
  (list || []).forEach(function (f) {
    if (!f.data) return;
    var blob = Utilities.newBlob(Utilities.base64Decode(f.data), f.mime || "application/octet-stream", (kode ? kode + "_" : "") + f.jenis + "_" + f.nama);
    var file = folder_().createFile(blob);
    file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    // Gunakan tautan preview Google Drive agar langsung terbuka di browser tanpa memaksa download
    var previewUrl = "https://drive.google.com/file/d/" + file.getId() + "/preview";
    hasil.push({ jenis: f.jenis, nama: f.nama, url: previewUrl });
  });
  return hasil;
}

function keObj_(row) {
  var o = {};
  KOLOM.forEach(function (k, i) {
    var v = row[i];
    if (JSON_KOLOM.indexOf(k) >= 0) { try { v = v ? JSON.parse(v) : []; } catch (e) { v = []; } }
    else if (k === "belumDibaca") v = (v === true || v === "TRUE" || v === "true");
    else if (v instanceof Date) v = v.toISOString();
    else v = v === null || v === undefined ? "" : String(v);
    o[k] = v;
  });
  return o;
}

function keBaris_(o) {
  return KOLOM.map(function (k) {
    if (JSON_KOLOM.indexOf(k) >= 0) return JSON.stringify(o[k] || []);
    if (k === "belumDibaca") return !!o[k];
    return o[k] === undefined ? "" : o[k];
  });
}

function semua_() {
  var sh = sheet_(), n = sh.getLastRow();
  if (n < 2) return [];
  return sh.getRange(2, 1, n - 1, KOLOM.length).getValues().map(keObj_);
}

function cari_(kode) {
  var sh = sheet_(), n = sh.getLastRow();
  if (n < 2 || !kode) return null;
  var rows = sh.getRange(2, 1, n - 1, KOLOM.length).getValues();
  for (var i = 0; i < rows.length; i++) if (String(rows[i][0]) === kode) return { baris: i + 2, obj: keObj_(rows[i]) };
  return null;
}

function tambah_(o) { sheet_().appendRow(keBaris_(o)); }

function tulis_(baris, o) { sheet_().getRange(baris, 1, 1, KOLOM.length).setValues([keBaris_(o)]); }

function aman_(a) {
  return {
    kode: a.kode, tipe: a.tipe, status: a.status, nama: a.nama, instansi: a.instansi, bidang: a.bidang,
    tglMulai: a.tglMulai, tglSelesai: a.tglSelesai, dibuat: a.dibuat, diperbarui: a.diperbarui,
    jumlahAnggota: (a.anggota || []).length,
    dokumen: (a.dokumen || []).map(function (d) { return { jenis: d.jenis, nama: d.nama }; }),
    dokumenKelulusan: (a.dokumenKelulusan || []).map(function (d) { return { jenis: d.jenis, nama: d.nama, url: d.url || "" }; }),
    pesan: a.pesan || []
  };
}
