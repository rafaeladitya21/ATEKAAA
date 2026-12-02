/* =====================================================================
   Toko ATK — kasir & pencatatan pendapatan
   Satu file, tanpa framework. Halaman dipilih lewat hash (#kasir, dst).
   ===================================================================== */
'use strict';

// ---------- Utilitas ----------
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ribuan = (n) => String(Math.round(Math.abs(Number(n) || 0))).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
const rp = (n) => (Number(n) < 0 ? '−' : '') + 'Rp ' + ribuan(n);
const angka = (s) => parseInt(String(s ?? '').replace(/[^\d]/g, ''), 10) || 0;
function rpSingkat(n) {
  n = Number(n) || 0;
  const neg = n < 0 ? '−' : '';
  const a = Math.abs(n);
  if (a >= 1e9) return neg + 'Rp ' + (a / 1e9).toFixed(1).replace('.', ',').replace(',0', '') + 'M';
  if (a >= 1e6) return neg + 'Rp ' + (a / 1e6).toFixed(a >= 1e7 ? 1 : 2).replace('.', ',').replace(/,?0+$/, '') + 'jt';
  if (a >= 1e3) return neg + 'Rp ' + Math.round(a / 1e3) + 'rb';
  return neg + 'Rp ' + a;
}
const persen = (a, b) => (b ? Math.round((a / b) * 100) : 0);
const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
function tanggalPanjang(ymd) {
  const [y, m, d] = ymd.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return `${HARI[dt.getDay()]}, ${d} ${BULAN[m - 1]} ${y}`;
}
const jam = (waktu) => String(waktu).slice(11, 16).replace(':', '.');
const inisial = (nama) => String(nama || '?').trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase();

async function api(aksi, data = null, params = {}) {
  const qs = new URLSearchParams({ aksi, ...params }).toString();
  const opt = data === null ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-ATK': '1' }, body: JSON.stringify(data) };
  let res;
  try {
    res = await fetch('api.php?' + qs, opt);
  } catch (e) {
    throw new Error('Tidak bisa terhubung ke server. Pastikan Apache di XAMPP menyala.');
  }
  if (res.status === 401) { location.href = 'login.php'; throw new Error('Sesi berakhir. Silakan masuk lagi.'); }
  let json;
  try { json = await res.json(); } catch (e) { throw new Error('Server mengirim jawaban yang tidak dikenali.'); }
  if (!json.ok) throw new Error(json.error || 'Terjadi kesalahan.');
  return json;
}

// ---------- Ikon garis ----------
const svg = (d, size = 18, sw = 2) => `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const IK = {
  beranda: '<path d="M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/>',
  kasir: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 9h10M7 13h4M15 13h2M7 16h4M15 16h2"/>',
  keuangan: '<path d="M3 3v18h18"/><path d="M7 15l4-4 3 3 5-6"/>',
  produk: '<path d="M21 8l-9-5-9 5v8l9 5 9-5z"/><path d="M3 8l9 5 9-5M12 13v8"/>',
  pengaturan: '<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>',
  tambah: '<path d="M12 5v14M5 12h14"/>',
  kurang: '<path d="M5 12h14"/>',
  cari: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
  unduh: '<path d="M12 3v12M7 10l5 5 5-5M4 21h16"/>',
  unggah: '<path d="M12 21V9M7 14l5-5 5 5M4 3h16"/>',
  tas: '<path d="M4 7h16l-1.5 13h-13z"/><path d="M8 7a4 4 0 0 1 8 0"/>',
  uang: '<rect x="2" y="6" width="20" height="13" rx="2"/><circle cx="12" cy="12.5" r="2.5"/>',
  naik: '<path d="M3 17l6-6 4 4 8-8"/><path d="M15 7h6v6"/>',
  turun: '<path d="M3 7l6 6 4-4 8 8"/><path d="M15 17h6v-6"/>',
  struk: '<path d="M6 2h12v20l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6"/>',
  kalender: '<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M3 9h18M8 2v4M16 2v4"/>',
  titik3: '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
  tutup: '<path d="M6 6l12 12M18 6L6 18"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M14 6l4 4"/>',
  hapus: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 8h.01M11 12h1v4h1"/>',
  kunci: '<rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
  kalkulator: '<rect x="5" y="2.5" width="14" height="19" rx="2.5"/><path d="M8.5 6.5h7"/><path d="M8.5 11h.01M12 11h.01M15.5 11h.01M8.5 14.5h.01M12 14.5h.01M15.5 14.5h.01M8.5 18h.01M12 18h.01M15.5 18h.01"/>',
  printer: '<path d="M6 9V3h12v6"/><rect x="3" y="9" width="18" height="8" rx="2"/><path d="M7 14h10v7H7z"/>',
  tabel: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M3 15h18M9 4v16"/>',
  kamera: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
  cek: '<path d="M5 12l5 5 9-10"/>',
  keluar: '<path d="M15 4h4a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-4"/><path d="M10 17l-5-5 5-5M5 12h11"/>',
  bulan: '<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>',
  kembali: '<path d="M15 5l-7 7 7 7"/>',
  kanan: '<path d="M9 5l7 7-7 7"/>',
  alarm: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2 2M5 3L2 6M19 3l3 3"/>',
  awas: '<circle cx="12" cy="12" r="9"/><path d="M12 8v5M12 17h.01"/>',
  catatan: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 8h6M9 12h6M9 16h3"/>',
  scan: '<path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M7 8v8M10 8v8M13 8v8M17 8v8"/>',
  matahari: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
};
const ikon = (n, size, sw) => svg(IK[n] || '', size, sw);
/** Ikon tren ↗ / ↘ sejajar teks, untuk perbandingan persen. */
const ikonTren = (naik) => `<span class="ikon-tren">${ikon(naik ? 'naik' : 'turun', 14, 2.2)}</span>`;

// Ilustrasi barang (garis, 64×64). f1 = isian kertas, f2 = abu, f3 = solid.
const ILUS = {
  buku: '<rect x="20" y="10" width="30" height="46" rx="3" class="f2"/><rect x="17" y="7" width="30" height="46" rx="3" class="f1"/><path d="M23 7v46"/><rect x="28" y="16" width="14" height="9" rx="1.5"/><path d="M13 14h7M13 24h7M13 34h7M13 44h7"/>',
  pulpen: '<g transform="rotate(40 32 32)"><rect x="27" y="4" width="10" height="40" rx="3" class="f1"/><path d="M27 15h10"/><rect x="27" y="4" width="10" height="11" rx="3" class="f3"/><path d="M37 8h3v16"/><path d="M27 44l5 12 5-12" class="f2"/><path d="M32 56v3"/></g>',
  pensil: '<g transform="rotate(40 32 32)"><rect x="27" y="4" width="10" height="7" rx="2" class="f2"/><path d="M27 11h10v3H27z" class="f3"/><rect x="27" y="14" width="10" height="30" class="f1"/><path d="M30.5 14v30M33.5 14v30"/><path d="M27 44l5 12 5-12z" class="f1"/><path d="M30.6 52.5L32 56l1.4-3.5z" class="f3"/></g>',
  rim: '<path d="M8 28l24-11 24 11-24 11z" class="f1"/><path d="M8 28v14l24 11V39z" class="f2"/><path d="M56 28v14L32 53V39z" class="f1"/><path d="M38 41.5l12-5.5v6l-12 5.5z" class="f3"/><path d="M14 33.5l12 5.5" stroke-opacity=".5"/>',
  lembar: '<rect x="14" y="12" width="28" height="38" rx="2" class="f2" transform="rotate(-10 28 31)"/><rect x="22" y="12" width="28" height="38" rx="2" class="f1"/><path d="M27 21h18M27 27h18M27 33h18M27 39h11"/>',
  map: '<rect x="16" y="20" width="22" height="26" rx="1" class="f1"/><path d="M20 28h14M20 33h14M20 38h9"/><rect x="9" y="14" width="46" height="38" rx="4" class="f2" fill-opacity=".45"/><path d="M9 25h46"/><circle cx="32" cy="25" r="3.5" class="f1"/>',
  amplop: '<rect x="14" y="14" width="44" height="30" rx="3" class="f2"/><rect x="8" y="20" width="44" height="30" rx="3" class="f1"/><path d="M8 23l22 15 22-15"/><path d="M8 48l16-12M52 48L36 36"/>',
  penghapus: '<path d="M10 34l18-12 26 10-18 12z" class="f1"/><path d="M10 34v8l26 10v-8z" class="f1"/><path d="M36 44v8l18-12v-8z" class="f2"/><path d="M24 25l26 10v8L24 33z" class="f3" fill-opacity=".85"/><path d="M24 33v9" stroke-opacity=".6"/>',
  printer: '<path d="M22 22V8h20v14" class="f1"/><path d="M26 13h12M26 17h8"/><rect x="10" y="26" width="44" height="22" rx="3" class="f2"/><path d="M14 26v-5h36v5"/><path d="M16 34h18"/><circle cx="46" cy="34" r="2" class="f3"/><path d="M14 48v6h36v-6" class="f1"/><path d="M20 51h24"/>',
  laminating: '<rect x="5" y="13" width="54" height="38" rx="6" stroke-dasharray="3 3"/><rect x="10" y="18" width="44" height="28" rx="4" class="f1"/><rect x="15" y="24" width="12" height="15" rx="1.5" class="f2"/><circle cx="21" cy="29" r="2.5" class="f1"/><path d="M32 26h16M32 31h16M32 36h10"/><path d="M44 18l10 10" stroke-opacity=".35"/>',
  tinta: '<rect x="20" y="24" width="24" height="32" rx="5" class="f1"/><rect x="25" y="12" width="14" height="12" rx="2" class="f3"/><path d="M20 34h24"/><rect x="26" y="39" width="12" height="11" rx="1.5" class="f2"/>',
  penggaris: '<g transform="rotate(-30 32 32)"><rect x="4" y="24" width="56" height="16" rx="2" class="f1"/><path d="M10 24v7M16 24v4M22 24v7M28 24v4M34 24v7M40 24v4M46 24v7M52 24v4"/></g>',
  spidol: '<g transform="rotate(40 32 32)"><rect x="25" y="14" width="14" height="32" rx="3" class="f1"/><rect x="25" y="4" width="14" height="14" rx="3" class="f3"/><path d="M25 30h14"/><path d="M28 46h8l-2 8h-4z" class="f2"/></g>',
  lem: '<rect x="23" y="22" width="18" height="34" rx="4" class="f1"/><rect x="23" y="9" width="18" height="13" rx="4" class="f3"/><rect x="27" y="32" width="10" height="14" rx="1.5" class="f2"/>',
  kotak: '<path d="M12 22l20-10 20 10v22l-20 10-20-10z" class="f1"/><path d="M12 22l20 10 20-10M32 32v22"/><path d="M22 17l20 10" stroke-opacity=".5"/>',
};
function jenisIlustrasi(p) {
  const n = String(p.nama || '').toLowerCase();
  const k = String(p.kategori || '').toLowerCase();
  const cek = [
    [/fotokopi|foto copy|print|cetak|scan/, 'printer'], [/laminat/, 'laminating'], [/pensil/, 'pensil'],
    [/spidol|stabilo|marker|highlighter/, 'spidol'], [/pulpen|bolpoin|bolpen|\bpen\b|gel/, 'pulpen'], [/penghapus|hapus|eraser/, 'penghapus'],
    [/penggaris|mistar/, 'penggaris'], [/\blem\b|glue/, 'lem'], [/tinta|ink|toner/, 'tinta'], [/rim/, 'rim'],
    [/hvs|kertas|folio|kwarto/, 'lembar'], [/buku|notes|nota/, 'buku'], [/amplop/, 'amplop'], [/map|stopmap|ordner|folder/, 'map'],
  ];
  for (const [re, j] of cek) if (re.test(n)) return j;
  if (/jasa/.test(k)) return 'printer';
  if (/buku|kertas/.test(k)) return 'buku';
  if (/map|amplop/.test(k)) return 'map';
  if (/tulis/.test(k)) return 'pulpen';
  return 'kotak';
}
// Ikon garis sederhana per jenis barang (kasir, mengikuti desain Alviera)
const IKON_KASIR = {
  book: '<path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3zM5 17a3 3 0 0 1 3-3h11"/>',
  sketch: '<path d="M4 5h16v14H4zM4 15l4-4 4 4 3-3 5 5"/>',
  gift: '<path d="M4 10h16v10H4zM3 7h18v3H3zM12 7v13M12 7c-2-4-6-3-5 0M12 7c2-4 6-3 5 0"/>',
  mail: '<path d="M3 6h18v12H3zM3 7l9 6 9-6"/>',
  pen: '<path d="M4 20l4-1 11-11-3-3L5 16zM14 6l3 3"/>',
  print: '<path d="M6 9V3h12v6"/><rect x="3" y="9" width="18" height="8" rx="2"/><path d="M7 14h10v7H7z"/>',
  box: '<path d="M21 8l-9-5-9 5v8l9 5 9-5z"/><path d="M3 8l9 5 9-5M12 13v8"/>',
};
function ikonKasir(p) {
  if (p.foto) return `<img src="${esc(p.foto)}" alt="" loading="lazy">`;
  const n = String(p.nama || '').toLowerCase();
  let k;
  if (/kado|hadiah|gift/.test(n)) k = 'gift';
  else if (/gambar|sketsa|kanvas/.test(n)) k = 'sketch';
  else {
    const j = jenisIlustrasi(p);
    k = { buku: 'book', rim: 'book', lembar: 'book', map: 'book', amplop: 'mail', pulpen: 'pen', pensil: 'pen', spidol: 'pen',
      penghapus: 'pen', penggaris: 'pen', printer: 'print', laminating: 'print', tinta: 'print' }[j] || 'box';
  }
  return svg(IKON_KASIR[k], 28, 1.8);
}
// Harga gaya desain: "Rp" kecil, ribuan tebal, ".500" kecil
function hargaKasir(n) {
  n = Math.round(Number(n) || 0);
  if (n < 1000) return `<small class="rp">Rp</small>${n}`;
  return `<small class="rp">Rp</small>${ribuan(Math.floor(n / 1000))}<small class="ekor">.${String(n % 1000).padStart(3, '0')}</small>`;
}
const kategoriPendek = (nama) => String(nama || '').split(/s*&s*/)[0];
function gambarBarang(p) {
  if (p.foto) return `<img src="${esc(p.foto)}" alt="" loading="lazy">`;
  return `<svg aria-hidden="true" viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ILUS[jenisIlustrasi(p)]}</svg>`;
}

// ---------- Status global ----------
const S = {
  info: null,
  halaman: null,
  modeGrafik: 'minggu',
  modePerforma: 'bulan',
  keuBulan: null,
  produkFilter: 'semua',
  produkCari: '',
  kasir: null,
};

// ---------- Toast & modal ----------
let toastTimer;
function toast(pesan, gagal = false) {
  const t = $('#toast');
  t.textContent = pesan;
  t.className = 'toast tampil' + (gagal ? ' gagal' : '');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (t.className = 'toast' + (gagal ? ' gagal' : '')), gagal ? 5000 : 3200);
}

function modal({ judul, isi, kaki = '', lebar = false, kelas = '', onBuka }) {
  const root = $('#modal-root');
  const latar = document.createElement('div');
  latar.className = 'modal-latar';
  latar.innerHTML = `<div class="modal${lebar ? ' lebar' : ''}${kelas ? ' ' + kelas : ''}" role="dialog" aria-modal="true" aria-label="${esc(judul)}">
    <div class="modal-kepala"><h2>${esc(judul)}</h2><button type="button" class="btn btn-ikon" data-tutup aria-label="Tutup">${ikon('tutup')}</button></div>
    <div class="kolom" data-isi>${isi}</div>
    ${kaki ? `<div class="modal-kaki">${kaki}</div>` : ''}
  </div>`;
  const sebelum = document.activeElement;
  const tutup = () => {
    latar.remove();
    document.removeEventListener('keydown', onKey);
    if (sebelum && sebelum.focus) sebelum.focus();
  };
  // Esc hanya menutup jendela paling atas (mis. kalkulator di atas form barang)
  const onKey = (e) => { if (e.key === 'Escape' && root.lastElementChild === latar) tutup(); };
  latar.addEventListener('mousedown', (e) => { if (e.target === latar) tutup(); });
  latar.addEventListener('click', (e) => { if (e.target.closest('[data-tutup]')) tutup(); });
  document.addEventListener('keydown', onKey);
  root.appendChild(latar);
  const el = $('.modal', latar);
  const m = { el, tutup };
  if (onBuka) onBuka(m);
  const fokus = $('input:not([type=hidden]):not([type=file]):not([type=checkbox]), select, textarea', el) || $('[data-tutup]', el);
  setTimeout(() => fokus && fokus.focus(), 30);
  return m;
}

function konfirmasi({ judul, pesan, tombol = 'Ya, lanjutkan' }) {
  return new Promise((resolve) => {
    let jawab = false;
    const m = modal({
      judul,
      isi: `<p style="margin:0;line-height:1.6" class="muted">${pesan}</p>`,
      kaki: `<button type="button" class="btn" data-tutup>Batal</button><button type="button" class="btn btn-hitam" data-ya>${esc(tombol)}</button>`,
      onBuka: (m) => $('[data-ya]', m.el).addEventListener('click', () => { jawab = true; m.tutup(); }),
    });
    const obs = new MutationObserver(() => { if (!m.el.isConnected) { obs.disconnect(); resolve(jawab); } });
    obs.observe($('#modal-root'), { childList: true });
  });
}

// Konfirmasi hapus: wajib isi kode hapus. `jalankan(kode)` memanggil API; bila kode salah, jendela tetap terbuka.
function konfirmasiHapus({ judul, pesan, tombol = 'Hapus', jalankan }) {
  return new Promise((resolve) => {
    let hasil = null;
    const m = modal({
      judul,
      isi: `<p style="margin:0;line-height:1.6" class="muted">${pesan}</p>
        <label class="label">Kode hapus<input class="field num" type="password" inputmode="numeric" autocomplete="off" maxlength="12" data-kode placeholder="Masukkan kode"></label>
        <div data-galat role="alert" style="font-size:13px;font-weight:700;min-height:18px"></div>`,
      kaki: `<button type="button" class="btn" data-tutup>Batal</button><button type="button" class="btn btn-hitam" data-ya>${esc(tombol)}</button>`,
      onBuka: (m) => {
        const inp = $('[data-kode]', m.el), ya = $('[data-ya]', m.el), galat = $('[data-galat]', m.el);
        const kirim = async () => {
          const kode = inp.value.trim();
          if (!kode) { galat.textContent = 'Masukkan kode hapus.'; return inp.focus(); }
          ya.disabled = true;
          galat.textContent = '';
          try {
            hasil = await jalankan(kode);
            m.tutup();
          } catch (err) {
            galat.textContent = err.message;
            inp.select();
            inp.focus();
          } finally { ya.disabled = false; }
        };
        ya.addEventListener('click', kirim);
        inp.addEventListener('keydown', (e) => e.key === 'Enter' && kirim());
      },
    });
    const obs = new MutationObserver(() => { if (!m.el.isConnected) { obs.disconnect(); resolve(hasil); } });
    obs.observe($('#modal-root'), { childList: true });
  });
}

// Input uang: tampil "Rp 50.000", nilai dibaca dengan angka()
function pasangUang(input, onUbah) {
  const fmt = () => {
    const n = angka(input.value);
    input.value = input.value.trim() === '' || (n === 0 && !/\d/.test(input.value)) ? '' : 'Rp ' + ribuan(n);
    if (onUbah) onUbah(n);
  };
  input.setAttribute('inputmode', 'numeric');
  input.setAttribute('autocomplete', 'off');
  input.addEventListener('input', fmt);
  input.addEventListener('focus', () => setTimeout(() => input.setSelectionRange(input.value.length, input.value.length), 0));
}
const nilaiUang = (n) => (n ? 'Rp ' + ribuan(n) : '');
// Input uang tanpa awalan "Rp" (awalan sudah tertulis di sebelah kolom): tampil "50.000"
function pasangAngka(input, onUbah) {
  input.setAttribute('inputmode', 'numeric');
  input.setAttribute('autocomplete', 'off');
  input.addEventListener('input', () => {
    const n = angka(input.value);
    input.value = n ? ribuan(n) : '';
    if (onUbah) onUbah(n);
  });
}

// ---------- Kalkulator harga ----------
// Hitung ekspresi sederhana (angka, + − × ÷, kurung) tanpa eval.
function hitungEkspresi(teks) {
  const s = String(teks).replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-').replace(/\s+/g, '');
  if (!s) return 0;
  if (!/^[0-9+\-*/().]+$/.test(s)) return NaN;
  let i = 0;
  const lihat = () => s[i];
  const angkaNext = () => {
    if (lihat() === '(') { i++; const v = jumlah(); if (lihat() === ')') i++; return v; }
    if (lihat() === '-') { i++; return -angkaNext(); }
    const m = s.slice(i).match(/^\d+(\.\d+)?/);
    if (!m) return NaN;
    i += m[0].length;
    return parseFloat(m[0]);
  };
  const kali = () => {
    let v = angkaNext();
    while (lihat() === '*' || lihat() === '/') { const op = s[i++]; const b = angkaNext(); v = op === '*' ? v * b : v / b; }
    return v;
  };
  const jumlah = () => {
    let v = kali();
    while (lihat() === '+' || lihat() === '-') { const op = s[i++]; const b = kali(); v = op === '+' ? v + b : v - b; }
    return v;
  };
  const hasil = jumlah();
  return i === s.length && isFinite(hasil) ? hasil : NaN;
}

// Pembulatan ke atas ke "harga cantik" sesuai besar harga
function hargaCantik(n) {
  const langkah = n < 1000 ? 50 : n < 10000 ? 100 : n < 100000 ? 500 : 1000;
  return Math.ceil(n / langkah) * langkah;
}

/**
 * Saran harga jual otomatis: muncul begitu harga beli diisi, ketuk untuk memakai.
 * opsi: { satuan: () => 'pcs', setelah: elemen tempat saran disisipkan (default: setelah kolom harga jual) }
 */
function pasangSaranJual(inputBeli, inputJual, opsi = {}) {
  const kotak = document.createElement('div');
  kotak.className = 'saran-jual';
  const acuan = opsi.setelah || inputJual.closest('.grid2') || inputJual.closest('label');
  acuan.insertAdjacentElement('afterend', kotak);
  const gambar = () => {
    const beli = opsi.beli ? opsi.beli() : angka(inputBeli.value);
    if (!beli) { kotak.hidden = true; return; }
    kotak.hidden = false;
    const jualSekarang = angka(inputJual.value);
    const satuan = (opsi.satuan && opsi.satuan()) || 'pcs';
    const pilihan = [[20, '+20%'], [25, '+25%'], [30, '+30%'], [50, '+50%'], [100, '×2']].map(([p, l]) => {
      const harga = hargaCantik(beli * (1 + p / 100));
      return { l, harga, untung: harga - beli };
    });
    kotak.innerHTML = `<div class="saran-judul">Saran harga jual <span class="muted">· ketuk untuk memakai</span></div>
      <div class="saran-daftar">${pilihan.map((x) => `<button type="button" class="saran${x.harga === jualSekarang ? ' dipilih' : ''}" data-harga="${x.harga}" aria-pressed="${x.harga === jualSekarang}">
        <span class="saran-label">${x.l}</span><strong class="num">${rp(x.harga)}</strong><span class="saran-untung num">untung ${rp(x.untung)}/${esc(satuan)}</span></button>`).join('')}</div>`;
  };
  kotak.addEventListener('click', (e) => {
    const b = e.target.closest('[data-harga]');
    if (!b) return;
    inputJual.value = b.dataset.harga;
    inputJual.dispatchEvent(new Event('input', { bubbles: true }));
    gambar();
  });
  inputBeli.addEventListener('input', gambar);
  inputJual.addEventListener('input', () => setTimeout(gambar, 0));
  gambar();
  return gambar;
}

/**
 * Tambahkan tombol kalkulator di samping kolom harga.
 * opsi: { mode: 'beli' | 'jual', beli: () => harga beli (untuk mode jual), satuan: () => 'pcs', selesai: () => {} }
 */
function pasangKalkulator(input, opsi = {}) {
  const bungkus = document.createElement('span');
  bungkus.className = 'dengan-kalk';
  input.parentNode.insertBefore(bungkus, input);
  bungkus.appendChild(input);
  const tombol = document.createElement('button');
  tombol.type = 'button';
  tombol.className = 'btn btn-ikon';
  tombol.setAttribute('aria-label', opsi.mode === 'jual' ? 'Kalkulator harga jual' : 'Kalkulator harga beli');
  tombol.title = 'Kalkulator';
  tombol.innerHTML = ikon('kalkulator', 20);
  bungkus.appendChild(tombol);
  tombol.addEventListener('click', () => modalKalkulator(input, opsi));
}

function modalKalkulator(input, opsi) {
  const jual = opsi.mode === 'jual';
  const beli = jual && opsi.beli ? opsi.beli() : 0;
  const satuan = (opsi.satuan && opsi.satuan()) || 'pcs';
  let ekspresi = angka(input.value) ? String(angka(input.value)) : '';
  let bulat = Number(localStorage.getItem('atk-bulat') || 0);

  const tombolAngka = ['7', '8', '9', '÷', '4', '5', '6', '×', '1', '2', '3', '−', '0', '000', '.', '+'];
  modal({
    judul: jual ? 'Kalkulator harga jual' : 'Kalkulator harga beli',
    isi: `
      ${jual ? `<div class="kolom" style="gap:8px">
          <div class="antara"><span style="font-size:13px;font-weight: 700">Untung dari harga beli</span><span class="muted" style="font-size:12px">${beli ? 'Harga beli ' + rp(beli) : 'Isi harga beli dulu'}</span></div>
          <div class="kalk-cepat">${[10, 20, 25, 30, 50, 100].map((p) => `<button type="button" class="btn" data-markup="${p}"${beli ? '' : ' disabled'}>${p === 100 ? '×2' : '+' + p + '%'}</button>`).join('')}</div>
        </div>`
      : `<div class="info" style="padding:10px 14px;font-size:13px">${ikon('info', 18)}<span class="muted">Beli per pak/dus? Ketik <strong class="tegas">harga pak ÷ isi</strong>, mis. 30000 ÷ 12 = harga per ${esc(satuan)}.</span></div>`}
      <div class="kalk-layar">
        <div class="kalk-ekspresi" data-ekspresi></div>
        <div class="kalk-hasil num" data-hasil></div>
        <div class="muted" style="font-size:12px;min-height:16px" data-info></div>
      </div>
      <div class="kalk-tombol">
        ${tombolAngka.map((t) => `<button type="button" class="btn${'÷×−+'.includes(t) ? ' op' : ''}" data-t="${t}">${t}</button>`).join('')}
        <button type="button" class="btn op" data-aksi="hapus-semua">C</button>
        <button type="button" class="btn op" data-aksi="mundur" aria-label="Hapus satu">⌫</button>
        <button type="button" class="btn op" data-t="(">(</button>
        <button type="button" class="btn op" data-t=")">)</button>
      </div>
      ${jual ? `<div class="kolom" style="gap:8px">
          <span style="font-size:13px;font-weight: 700">Bulatkan ke atas</span>
          <div class="seg" role="group" aria-label="Pembulatan">${[[0, 'Tidak'], [100, 'Rp 100'], [500, 'Rp 500'], [1000, 'Rp 1.000']].map(([v, l]) => `<button type="button" data-bulat="${v}" aria-pressed="${bulat === v}">${l}</button>`).join('')}</div>
        </div>` : ''}`,
    kaki: `<button type="button" class="btn" data-tutup>Batal</button><button type="button" class="btn btn-hitam" data-pakai>Pakai harga ini</button>`,
    onBuka: (m) => {
      const hasilAkhir = () => {
        const v = hitungEkspresi(ekspresi);
        if (!isFinite(v)) return NaN;
        let n = Math.round(v);
        if (jual && bulat) n = Math.ceil(n / bulat) * bulat;
        return Math.max(0, n);
      };
      const gambar = () => {
        $('[data-ekspresi]', m.el).textContent = ekspresi || '0';
        const n = hasilAkhir();
        $('[data-hasil]', m.el).textContent = isFinite(n) ? rp(n) : 'Belum lengkap';
        let info = '';
        if (isFinite(n) && jual && beli && n) {
          const u = n - beli;
          info = `Untung ${rp(u)} per ${satuan} · ${Math.round((u / beli) * 100)}%${u < 0 ? ' (rugi!)' : ''}`;
        } else if (isFinite(n) && !jual && /[÷/]/.test(ekspresi)) {
          info = `= harga per ${satuan}`;
        }
        $('[data-info]', m.el).textContent = info;
        $('[data-pakai]', m.el).disabled = !isFinite(n);
      };
      m.el.addEventListener('click', (e) => {
        const t = e.target.closest('[data-t]');
        if (t) { ekspresi += t.dataset.t; return gambar(); }
        const a = e.target.closest('[data-aksi]');
        if (a) { ekspresi = a.dataset.aksi === 'mundur' ? ekspresi.slice(0, -1) : ''; return gambar(); }
        const mk = e.target.closest('[data-markup]');
        if (mk) { const p = Number(mk.dataset.markup); ekspresi = p === 100 ? `${beli}×2` : `${beli}×${(1 + p / 100).toFixed(2).replace(/0+$/, '').replace(/\.$/, '')}`; return gambar(); }
        const b = e.target.closest('[data-bulat]');
        if (b) {
          bulat = Number(b.dataset.bulat);
          localStorage.setItem('atk-bulat', String(bulat));
          $$('[data-bulat]', m.el).forEach((x) => x.setAttribute('aria-pressed', x === b));
          return gambar();
        }
        if (e.target.closest('[data-pakai]')) {
          const n = hasilAkhir();
          if (!isFinite(n)) return;
          input.value = n ? String(n) : '';
          input.dispatchEvent(new Event('input', { bubbles: true }));
          m.tutup();
          if (opsi.selesai) opsi.selesai(n);
        }
      });
      // Keyboard laptop: angka & operator langsung bisa diketik
      m.el.addEventListener('keydown', (e) => {
        if (e.target.closest('input, select, textarea')) return;
        const peta = { '*': '×', '/': '÷', '-': '−', x: '×' };
        if (/^[0-9.+()]$/.test(e.key) || peta[e.key]) { ekspresi += peta[e.key] || e.key; gambar(); e.preventDefault(); }
        else if (e.key === 'Backspace') { ekspresi = ekspresi.slice(0, -1); gambar(); e.preventDefault(); }
        else if (e.key === 'Enter' || e.key === '=') { $('[data-pakai]', m.el).click(); e.preventDefault(); }
      });
      gambar();
      setTimeout(() => m.el.focus(), 40);
    },
  });
}

// Perkecil foto di browser sebelum dikirim (hemat ruang, cepat di HP)
function bacaFoto(file, maks = 480) {
  return new Promise((resolve, reject) => {
    if (!file || !/^image\//.test(file.type)) return reject(new Error('Pilih file gambar (JPG/PNG).'));
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const r = Math.min(1, maks / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * r);
      c.height = Math.round(img.height * r);
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL('image/jpeg', 0.85));
    };
    img.onerror = () => reject(new Error('Gambar tidak bisa dibaca.'));
    img.src = url;
  });
}

// Logo: potong ruang kosong di sekelilingnya, simpan PNG agar latar transparan tetap terjaga
function bacaLogo(file, maks = 900) {
  return new Promise((resolve, reject) => {
    if (!file || !/^image\//.test(file.type)) return reject(new Error('Pilih file gambar (PNG/JPG).'));
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const W = img.width, H = img.height;
      const c = document.createElement('canvas');
      c.width = W; c.height = H;
      const x = c.getContext('2d');
      x.drawImage(img, 0, 0);
      URL.revokeObjectURL(url);
      // batas isi: piksel yang tidak transparan dan berbeda dari warna pojok kiri atas
      const p = x.getImageData(0, 0, W, H).data;
      const bg = [p[0], p[1], p[2], p[3]];
      let x0 = W, y0 = H, x1 = -1, y1 = -1;
      for (let y = 0; y < H; y++) for (let i = 0; i < W; i++) {
        const k = (y * W + i) * 4;
        const beda = p[k + 3] > 20 && (bg[3] < 20 || Math.abs(p[k] - bg[0]) + Math.abs(p[k + 1] - bg[1]) + Math.abs(p[k + 2] - bg[2]) > 40);
        if (beda) { if (i < x0) x0 = i; if (i > x1) x1 = i; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      }
      if (x1 < 0) { x0 = 0; y0 = 0; x1 = W - 1; y1 = H - 1; }
      const pad = Math.round(Math.max(x1 - x0, y1 - y0) * 0.02);
      x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad); x1 = Math.min(W - 1, x1 + pad); y1 = Math.min(H - 1, y1 + pad);
      const cw = x1 - x0 + 1, ch = y1 - y0 + 1;
      const r = Math.min(1, maks / Math.max(cw, ch));
      const o = document.createElement('canvas');
      o.width = Math.round(cw * r); o.height = Math.round(ch * r);
      const ox = o.getContext('2d');
      ox.imageSmoothingQuality = 'high';
      ox.drawImage(c, x0, y0, cw, ch, 0, 0, o.width, o.height);
      resolve(o.toDataURL('image/png'));
    };
    img.onerror = () => reject(new Error('Gambar tidak bisa dibaca.'));
    img.src = url;
  });
}

const layarHP = () => matchMedia('(max-width: 900px)').matches || matchMedia('(pointer: coarse)').matches;

function cetakStruk(id) {
  if (layarHP()) { window.open('struk.php?id=' + encodeURIComponent(id) + '&cetak=1', '_blank'); return; }
  const f = $('#cetak');
  f.src = 'struk.php?id=' + encodeURIComponent(id) + '&cetak=1&bingkai=1&t=' + Date.now();
}

// ---------- Kerangka: sidebar & menu bawah ----------
// Pengaturan tidak ada di daftar menu; dibuka lewat tombol gerigi.
const MENU = [
  ['beranda', 'Beranda'], ['kasir', 'Kasir'], ['keuangan', 'Keuangan'], ['produk', 'Produk & Stok'],
];

function renderKerangka() {
  const info = S.info;
  const p = info.pengaturan;
  const menipis = TAMPIL_MENIPIS ? info.menipis : 0;
  $('[data-menu]').innerHTML = MENU.map(([k, l]) => `<a href="#${k}"${S.halaman === k ? ' aria-current="page"' : ''}>${ikon(k)}<span>${esc(l)}</span>${k === 'produk' && menipis ? `<span class="jml" aria-label="${menipis} barang perlu belanja">${menipis}</span>` : ''}</a>`).join('');
  $('[data-bottomnav]').innerHTML = MENU.map(([k, l]) => `<a href="#${k}"${S.halaman === k ? ' aria-current="page"' : ''}>${ikon(k, 20)}<span>${esc(k === 'produk' ? 'Produk' : l)}</span>${k === 'produk' && menipis ? `<span class="titik">${menipis}</span>` : ''}</a>`).join('');
  renderAlat();

  $$('[data-nama-toko]').forEach((e) => (e.textContent = p.nama_toko || 'Toko ATK'));
  const u = info.pengguna || {};
  $$('[data-nama-pemilik]').forEach((e) => (e.textContent = u.nama || ''));
  $$('[data-peran]').forEach((e) => (e.textContent = u.peran === 'superadmin' ? 'Super admin' : 'Pemilik toko'));
  $$('[data-inisial]').forEach((e) => (e.textContent = inisial(u.nama)));
  // Menu samping & bar atas selalu gelap: pakai logo versi putih bila ada,
  // kalau tidak ada pakai logo biasa di dalam kartu putih.
  const logoMenu = p.logo_putih || p.logo;
  $$('[data-logo]').forEach((e) => {
    e.classList.toggle('ada', !!logoMenu);
    e.innerHTML = logoMenu ? `<img src="${esc(logoMenu)}" alt="Logo ${esc(p.nama_toko)}">` : 'LOGO';
  });
  $$('.brand').forEach((e) => {
    e.classList.toggle('punya-logo', !!logoMenu);
    e.classList.toggle('logo-putih', !!p.logo_putih);
  });
  // Bar atas HP berlatar terang: logo biasa di mode terang, logo putih di mode gelap.
  const logoTerang = p.logo || p.logo_putih, logoGelap = p.logo_putih || p.logo;
  $$('[data-logo-atas]').forEach((e) => {
    e.classList.toggle('ada', !!logoTerang);
    e.innerHTML = logoTerang
      ? `<img class="lg-terang" src="${esc(logoTerang)}" alt="Logo ${esc(p.nama_toko)}"><img class="lg-gelap" src="${esc(logoGelap)}" alt="">`
      : 'LOGO';
  });
  $$('.topbar').forEach((e) => e.classList.toggle('punya-logo', !!logoTerang));
  document.title = `${p.nama_toko || 'Toko ATK'} — Kasir & Pendapatan`;
}

// ---------- Tombol gerigi (Pengaturan) & mode gelap/terang ----------
const temaGelap = () => document.documentElement.getAttribute('data-tema') === 'gelap';
function aturTema(gelap) {
  if (gelap) document.documentElement.setAttribute('data-tema', 'gelap');
  else document.documentElement.removeAttribute('data-tema');
  try { localStorage.setItem('atk-tema', gelap ? 'gelap' : 'terang'); } catch (e) { /* abaikan */ }
  renderAlat();
}
function renderAlat() {
  const gelap = temaGelap();
  const html = `<a href="#pengaturan" class="alat-btn" aria-label="Pengaturan" title="Pengaturan"${S.halaman === 'pengaturan' ? ' aria-current="page"' : ''}>${ikon('pengaturan', 20)}</a>
    <button type="button" class="alat-btn" data-tema-toggle aria-label="${gelap ? 'Ganti ke mode terang' : 'Ganti ke mode gelap'}" title="${gelap ? 'Mode terang' : 'Mode gelap'}">${ikon(gelap ? 'matahari' : 'bulan', 20)}</button>`;
  $$('[data-alat]').forEach((e) => (e.innerHTML = html));
}
document.addEventListener('click', (e) => {
  if (e.target.closest('[data-tema-toggle]')) aturTema(!temaGelap());
});

// ---------- Kepala halaman (desain Alviera) ----------
// Di HP setiap halaman punya kepala sendiri: logo kecil + judul. Di laptop logo ada di menu samping.
const LOGO_KECIL = 'assets/logo-alviera.png';
function kepalaApp({ judul, sub = '', kanan = '' }) {
  const nama = esc(S.info?.pengaturan?.nama_toko || 'Toko');
  return `<header class="kepala kepala-app">
    <img class="logo-app" src="${LOGO_KECIL}" alt="Logo ${nama}" width="40" height="40">
    <div class="kepala-teks"><h1 class="judul">${judul}</h1>${sub ? `<div class="sub">${sub}</div>` : ''}</div>
    ${kanan ? `<div class="kepala-kanan">${kanan}</div>` : ''}
  </header>`;
}
// Halaman turunan (riwayat, catat pengeluaran, pengaturan): tombol kembali + judul
function kepalaAnak({ judul, kembali, labelKembali = 'Kembali', sub = '' }) {
  return `<header class="kepala kepala-anak">
    <a class="tombol-kembali" href="${kembali}" aria-label="${esc(labelKembali)}">${ikon('kembali', 24, 2.2)}</a>
    <div class="kepala-teks"><h1 class="judul">${judul}</h1>${sub ? `<div class="sub">${sub}</div>` : ''}</div>
  </header>`;
}
const namaBulanIni = () => BULAN[Number(S.info.hari_ini.slice(5, 7)) - 1];

async function segarkanInfo() {
  S.info = await api('init');
  renderKerangka();
}

// Tampilan "stok menipis" sementara dimatikan (permintaan pemilik). Ubah ke true untuk menampilkan lagi.
const TAMPIL_MENIPIS = true;
// Batas stok menipis: sama rata untuk semua barang (stok ≤ 3).
const BATAS_MENIPIS = 3;

// ---------- Grafik batang ----------
function skalaRapi(maks) {
  if (maks <= 0) return { atas: 4, langkah: 1 };
  const kasar = maks / 4;
  const p = Math.pow(10, Math.floor(Math.log10(kasar)));
  const langkah = [1, 2, 2.5, 5, 10].map((k) => k * p).find((s) => s >= kasar);
  return { atas: langkah * 4, langkah };
}

/**
 * data: [{label, judul, pendapatan, untung, aktif, nanti}]
 * mode 'tumpuk': batang pendapatan (abu) berisi untung (hitam)
 * mode 'ganda' : dua batang bersebelahan (pendapatan abu, untung bersih hitam)
 */
function grafikBatang(data, { mode: modeAwal = 'tumpuk', labelUntung = 'Untung', jarangLabel = false, seri = false } = {}) {
  const maks = Math.max(1, ...data.map((d) => Math.max(d.pendapatan, d.untung)));
  const { atas, langkah } = skalaRapi(maks);
  const mode = modeAwal;
  const n = data.length;
  // Banyak titik (mis. harian 31 hari): tiap hari tetap 2 balok, grafik bisa digeser ke samping.
  const gulir = seri && n > 14;
  const gap = gulir ? 6 : n > 14 ? 3 : n > 8 ? 10 : 18;
  const kol = gulir ? `repeat(${n}, 34px)` : `repeat(${n}, minmax(0, 1fr))`;
  const garis = [4, 3, 2, 1, 0].map((i) => `<div><span>${i ? rpSingkat(langkah * i).replace('Rp ', '') : '0'}</span></div>`).join('');
  const batang = data.map((d, i) => {
    const pH = Math.max(0, (d.pendapatan / atas) * 100);
    const uPos = Math.max(0, d.untung);
    const kelas = ['kol', d.aktif ? 'aktif' : '', d.nanti ? 'nanti' : '', i === 0 ? 'ujung-kiri' : '', i === n - 1 ? 'ujung-kanan' : ''].join(' ');
    const lengkap = `<span class="tip lengkap"><b>${esc(d.judul)}</b>Pendapatan ${rp(d.pendapatan)}<br>${esc(labelUntung)} ${rp(d.untung)}</span>`;
    const ringkas = d.aktif && d.pendapatan ? `<span class="tip ringkas">${rpSingkat(d.pendapatan)}</span>` : '';
    const aria = `${d.judul}: pendapatan ${rp(d.pendapatan)}, ${labelUntung.toLowerCase()} ${rp(d.untung)}`;
    if (seri && (d.nanti || (!d.pendapatan && d.untung <= 0))) return `<div class="${kelas}"${d.nanti ? '' : ` tabindex="0" role="img" aria-label="${esc(aria)}"`}></div>`;
    if (mode === 'ganda') {
      const tinggi = Math.max(pH, (uPos / atas) * 100);
      const dasar = Math.max(d.pendapatan, uPos, 1);
      return `<div class="${kelas}" tabindex="0" role="img" aria-label="${esc(aria)}">
        <div style="position:relative;height:${tinggi}%;width:100%;display:flex;gap:4px;align-items:flex-end;justify-content:center">
          <div class="btg ganda" style="height:${(d.pendapatan / dasar) * 100}%"></div>
          <div class="btg ganda hitam" style="height:${(uPos / dasar) * 100}%"></div>
          ${ringkas}${lengkap}
        </div></div>`;
    }
    const uH = d.pendapatan ? Math.min(100, (uPos / d.pendapatan) * 100) : 0;
    return `<div class="${kelas}" tabindex="0" role="img" aria-label="${esc(aria)}">
      <div style="position:relative;height:${pH}%;width:100%;display:flex;justify-content:center">
        <div class="btg" style="height:100%">${uH ? `<div class="dalam" style="height:${uH}%"></div>` : ''}</div>
        ${ringkas}${lengkap}
      </div></div>`;
  }).join('');
  const label = data.map((d, i) => {
    const tampil = gulir || !jarangLabel || i === 0 || (i + 1) % 5 === 0;
    return `<span class="${d.aktif ? 'aktif' : ''}">${tampil ? esc(d.label) : ''}</span>`;
  }).join('');
  if (gulir) {
    const angka = [4, 3, 2, 1, 0].map((i) => `<span>${i ? rpSingkat(langkah * i).replace('Rp ', '') : '0'}</span>`).join('');
    const garisSaja = [0, 1, 2, 3, 4].map(() => '<div></div>').join('');
    return `<div class="grafik-geser">
      <div class="tip-melayang" aria-hidden="true"></div>
      <div class="sumbu-y">${angka}</div>
      <div class="gulir" data-gulir>
        <div style="position:relative;width:max-content;min-width:100%">
          <div class="grafik-garis">${garisSaja}</div>
          <div class="grafik seri" style="--gap:${gap}px;grid-template-columns:${kol};grid-template-rows:100%">${batang}</div>
        </div>
        <div class="grafik-label" style="--gap:${gap}px;grid-template-columns:${kol};width:max-content">${label}</div>
      </div>
    </div>`;
  }
  return `<div style="position:relative;padding-left:40px">
      <div class="grafik-garis sumbu">${garis}</div>
      <div class="grafik${seri ? ' seri' : ''}" style="--gap:${gap}px;grid-template-columns:${kol};grid-template-rows:100%">${batang}</div>
    </div>
    <div class="grafik-label${jarangLabel ? ' jarang' : ''}" style="--gap:${gap}px;grid-template-columns:${kol};padding-left:40px">${label}</div>`;
}

/** Kurva halus monoton (tidak melewati titik / tidak turun di bawah 0) untuk titik [[x,y],...]. */
function jalurHalus(t) {
  if (t.length < 2) return t.length ? `M${t[0][0]},${t[0][1]}` : '';
  const n = t.length, d = [], m = [];
  for (let i = 0; i < n - 1; i++) d.push((t[i + 1][1] - t[i][1]) / (t[i + 1][0] - t[i][0]));
  m[0] = d[0]; m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) { m[i] = 0; m[i + 1] = 0; continue; }
    const a = m[i] / d[i], b = m[i + 1] / d[i], s = a * a + b * b;
    if (s > 9) { const k = 3 / Math.sqrt(s); m[i] = k * a * d[i]; m[i + 1] = k * b * d[i]; }
  }
  let p = `M${t[0][0]},${t[0][1]}`;
  for (let i = 0; i < n - 1; i++) {
    const h = (t[i + 1][0] - t[i][0]) / 3;
    p += ` C${t[i][0] + h},${t[i][1] + m[i] * h} ${t[i + 1][0] - h},${t[i + 1][1] - m[i + 1] * h} ${t[i + 1][0]},${t[i + 1][1]}`;
  }
  return p;
}

/**
 * Grafik kurva: pendapatan (garis + area lembut) dan untung (garis), dengan titik & tooltip saat disorot.
 * data: [{label, judul, pendapatan, untung, aktif, nanti}]
 */
let nomorKurva = 0;
function grafikKurva(data, { labelUntung = 'Untung', jarangLabel = false } = {}) {
  const maks = Math.max(1, ...data.map((d) => Math.max(d.pendapatan, d.untung)));
  const { atas, langkah } = skalaRapi(maks);
  const n = data.length;
  const id = 'kv' + ++nomorKurva;
  const X = (i) => ((i + 0.5) / n) * 1000;
  const Y = (v) => 1000 - (Math.max(0, v) / atas) * 1000;
  const persenY = (v) => (Math.max(0, v) / atas) * 100;
  const ada = data.map((d, i) => [d, i]).filter(([d]) => !d.nanti);
  const tP = ada.map(([d, i]) => [X(i), Y(d.pendapatan)]);
  const tU = ada.map(([d, i]) => [X(i), Y(d.untung)]);
  const garisP = jalurHalus(tP), garisU = jalurHalus(tU);
  const area = (g, t) => (t.length ? `${g} L${t[t.length - 1][0]},1000 L${t[0][0]},1000 Z` : '');
  const garis = [4, 3, 2, 1, 0].map((i) => `<div><span>${i ? rpSingkat(langkah * i).replace('Rp ', '') : '0'}</span></div>`).join('');
  const kolom = data.map((d, i) => {
    const kelas = ['kv-kol', d.aktif ? 'aktif' : '', d.nanti ? 'nanti' : '', i === 0 ? 'ujung-kiri' : '', i === n - 1 ? 'ujung-kanan' : ''].join(' ');
    const aria = `${d.judul}: pendapatan ${rp(d.pendapatan)}, ${labelUntung.toLowerCase()} ${rp(d.untung)}`;
    const puncak = Math.max(persenY(d.pendapatan), persenY(d.untung));
    if (d.nanti) return `<div class="${kelas}"></div>`;
    return `<div class="${kelas}" tabindex="0" role="img" aria-label="${esc(aria)}">
      <i class="kv-titik p" style="bottom:${persenY(d.pendapatan)}%"></i>
      <i class="kv-titik u" style="bottom:${persenY(d.untung)}%"></i>
      ${d.aktif && d.pendapatan ? `<span class="tip ringkas" style="bottom:calc(${puncak}% + 14px)">${rpSingkat(d.pendapatan)}</span>` : ''}
      <span class="tip lengkap" style="bottom:calc(${puncak}% + 14px)"><b>${esc(d.judul)}</b><span class="kv-baris"><i class="p"></i>Pendapatan ${rp(d.pendapatan)}</span><span class="kv-baris"><i class="u"></i>${esc(labelUntung)} ${rp(d.untung)}</span></span>
    </div>`;
  }).join('');
  const label = data.map((d, i) => {
    const tampil = !jarangLabel || d.aktif || i === 0 || (i + 1) % 5 === 0;
    return `<span class="${d.aktif ? 'aktif' : ''}">${tampil ? esc(d.label) : ''}</span>`;
  }).join('');
  const kol = `repeat(${n}, minmax(0, 1fr))`;
  return `<div class="kurva-bungkus">
      <div class="grafik-garis sumbu">${garis}</div>
      <div class="kurva">
        <svg class="kv-svg" viewBox="0 0 1000 1000" preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <linearGradient id="${id}p" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--seri-p);stop-opacity:.22"/><stop offset="1" style="stop-color:var(--seri-p);stop-opacity:0"/></linearGradient>
          </defs>
          <path d="${area(garisP, tP)}" fill="url(#${id}p)"/>
          <path class="kv-garis u" d="${garisU}"/>
          <path class="kv-garis p" d="${garisP}"/>
        </svg>
        <div class="kv-kolom" style="grid-template-columns:${kol}">${kolom}</div>
      </div>
    </div>
    <div class="grafik-label" style="--gap:0px;grid-template-columns:${kol};padding-left:40px">${label}</div>`;
}

/** Tooltip grafik geser: ditaruh di luar area gulir agar tidak terpotong, posisinya dijaga tetap di dalam kartu. */
function tampilTipGeser(kol) {
  const wadah = kol.closest('.grafik-geser');
  const tip = wadah && wadah.querySelector('.tip-melayang');
  const isi = kol.querySelector('.tip.lengkap');
  if (!tip || !isi) return;
  tip.innerHTML = isi.innerHTML;
  tip.classList.add('tampil');
  const w = wadah.getBoundingClientRect();
  const k = (kol.firstElementChild || kol).getBoundingClientRect();
  const lebar = tip.offsetWidth;
  let kiri = k.left - w.left + k.width / 2 - lebar / 2;
  kiri = Math.max(0, Math.min(kiri, w.width - lebar));
  tip.style.left = kiri + 'px';
  tip.style.top = Math.max(0, k.top - w.top - tip.offsetHeight - 8) + 'px';
}
function sembunyiTipGeser(kol) {
  const tip = kol.closest('.grafik-geser')?.querySelector('.tip-melayang');
  if (tip) tip.classList.remove('tampil');
}
['mouseover', 'focusin'].forEach((ev) => document.addEventListener(ev, (e) => {
  const kol = e.target.closest?.('.gulir .kol');
  if (kol) tampilTipGeser(kol);
}));
['mouseout', 'focusout'].forEach((ev) => document.addEventListener(ev, (e) => {
  const kol = e.target.closest?.('.gulir .kol');
  if (kol && !kol.contains(e.relatedTarget)) sembunyiTipGeser(kol);
}));
document.addEventListener('scroll', (e) => {
  if (e.target.classList?.contains('gulir')) e.target.closest('.grafik-geser')?.querySelector('.tip-melayang')?.classList.remove('tampil');
}, true);

/** Geser grafik harian supaya hari ini terlihat (dipanggil setelah grafik dipasang). */
function gulirKeAktif(akar) {
  $$('[data-gulir]', akar).forEach((g) => {
    const a = g.querySelector('.kol.aktif');
    g.scrollLeft = a ? a.offsetLeft - g.clientWidth / 2 + a.offsetWidth / 2 : g.scrollWidth;
  });
}

/** Grafik balok pendapatan & untung (warna seri). */
function grafikPilihan(data, opsi = {}) {
  return grafikBatang(data, { ...opsi, mode: 'ganda', seri: true });
}

// ---------- Halaman: Beranda ----------
async function halamanBeranda(view) {
  const d = await api('beranda', null, { mode: S.modeGrafik });
  const p = S.info.pengaturan;
  const hi = d.hari_ini;
  const kem = d.kemarin;
  let banding = 'Belum ada data kemarin';
  if (kem.pendapatan > 0) {
    const ch = Math.round(((hi.pendapatan - kem.pendapatan) / kem.pendapatan) * 100);
    banding = `${ikonTren(ch >= 0)}${Math.abs(ch)}% dari kemarin`;
  }
  const margin = persen(hi.untung, hi.pendapatan);
  const rata = hi.n ? Math.round(hi.pendapatan / hi.n) : 0;
  const judulGrafik = { minggu: 'Pendapatan 7 hari terakhir', bulan: `Pendapatan ${BULAN[Number(S.info.hari_ini.slice(5, 7)) - 1]}`, tahun: `Pendapatan tahun ${S.info.hari_ini.slice(0, 4)}` };

  const hariIni = S.info.hari_ini;
  const [th, bl, tg] = hariIni.split('-').map(Number);
  const tglPendek = `${HARI[new Date(th, bl - 1, tg).getDay()]}, ${tg} ${BULAN[bl - 1].slice(0, 3)} ${th}`;
  const menipis = TAMPIL_MENIPIS ? d.menipis : [];

  view.innerHTML = `
  ${kepalaApp({
    judul: `Halo, ${esc(String(S.info.pengguna?.nama || '').split(' ')[0])}`,
    sub: `Alviera · ${tglPendek}`,
  })}

  <div class="beranda-grid">
    <div class="kolom beranda-utama">
      <section aria-label="Ringkasan hari ini" class="card kartu-ringkas">
        <div class="kolom" style="gap:4px">
          <span class="label-ringkas">Pendapatan hari ini</span>
          <span class="angka-besar num">${rp(hi.pendapatan)}</span>
          <span class="muted">${ribuan(hi.n)} transaksi · untung kotor ${rp(hi.untung)}</span>
        </div>
        <a href="#kasir" class="btn btn-hitam btn-besar">${ikon('tambah', 22, 2.4)}Buka kasir</a>
      </section>

      <a href="#pengeluaran" class="btn btn-garis btn-besar">${ikon('catatan', 20)}Catat pengeluaran</a>

      ${d.tutup_hari_ini ? '' : `<section aria-label="Pengingat" class="card kartu-pengingat">
        <div class="ic">${ikon('alarm', 22, 2.2)}</div>
        <div class="kolom" style="gap:8px;flex:1">
          <div class="kolom" style="gap:2px">
            <strong style="font-size:15px">Buku hari ini belum ditutup</strong>
            <span class="muted-2">Cocokkan uang di laci sebelum toko tutup.</span>
          </div>
          <button type="button" class="btn" style="align-self:flex-start" data-tutupbuku="${hariIni}">Tutup buku</button>
        </div>
      </section>`}

      ${menipis.length ? `<details class="card kartu-menipis">
        <summary class="antara">
          <h2 class="judul-kartu">Stok menipis</h2>
          <span style="display:flex;align-items:center;gap:8px"><span class="badge b-warn">${ribuan(menipis.length)} barang</span><span class="panah">${ikon('kanan', 18, 2.4)}</span></span>
        </summary>
        <div class="kolom" style="gap:12px;margin-top:12px">
          <div class="daftar-menipis kolom" style="gap:12px">
          ${menipis.map((m, i) => `${i ? '<div class="garis-tipis"></div>' : ''}<div class="antara">
            <span style="font-size:15px;font-weight: 400;line-height:1.35">${esc(m.nama)}</span>
            <span class="badge-stok ${m.stok <= 1 ? 'b-bahaya' : 'b-warn'}">${ikon('awas', 14, 2.4)}Sisa ${ribuan(m.stok)} ${esc(m.satuan)}</span>
          </div>`).join('')}
          </div>
          <button type="button" class="btn btn-lembut" data-belanja>Catat belanja stok</button>
        </div>
      </details>` : ''}

      <a href="#riwayat" class="baris-tautan">
        <span class="kolom" style="gap:2px"><strong>Riwayat transaksi</strong><span class="muted-2">Lihat rincian atau batalkan transaksi</span></span>
        ${ikon('kanan', 20, 2.2)}
      </a>
      <a href="#keuangan" class="baris-tautan">
        <span class="kolom" style="gap:2px"><strong>Laporan lengkap</strong><span class="muted-2">Pendapatan ${namaBulanIni()} ${rp(d.bulan.pendapatan)}</span></span>
        ${ikon('kanan', 20, 2.2)}
      </a>
      <div class="baris-tautan hanya-hp" style="justify-content:space-between">
        <a href="#pengaturan" style="display:flex;align-items:center;gap:10px;color:inherit;text-decoration:none;font-weight: 700;flex:1;min-height:44px">${ikon('pengaturan', 20)}Pengaturan</a>
        <div class="alat alat-hp" data-alat></div>
      </div>
    </div>

    <div class="kolom beranda-samping">
      <section class="card pad kolom" style="gap:20px">
        <div class="antara" style="align-items:flex-start;flex-wrap:wrap">
          <div><h2 class="judul-kartu" data-judul-grafik>${judulGrafik[S.modeGrafik]}</h2>
            <div class="legenda" style="margin-top:10px"><span><i class="seri-p"></i>Pendapatan</span><span><i class="seri-u"></i>Untung</span></div></div>
          <div class="seg kecil" role="group" aria-label="Rentang grafik">
            ${['minggu', 'bulan', 'tahun'].map((m) => `<button type="button" data-mode="${m}" aria-pressed="${S.modeGrafik === m}">${m[0].toUpperCase() + m.slice(1)}</button>`).join('')}
          </div>
        </div>
        <div data-grafik>${grafikPilihan(d.grafik, { jarangLabel: S.modeGrafik === 'bulan' })}</div>
      </section>

      <section class="card pad kolom">
        <div class="antara"><h2 class="judul-kartu">Paling laku hari ini</h2><span class="muted" style="font-size:13px">Pendapatan</span></div>
        ${d.top.length ? `<ol class="peringkat">${d.top.map((t, i) => `
          <li><span class="no${i === 0 ? ' satu' : ''}">${i + 1}</span>
          <div style="flex:1;min-width:0"><div style="font-weight: 700">${esc(t.nama)}</div><div class="muted" style="font-size:12px">${ribuan(t.qty)} ${t.satuan === 'lbr' ? 'lembar' : esc(t.satuan)}${Number(t.is_jasa) ? '' : ' terjual'}</div></div>
          <strong class="num">${rp(t.pendapatan)}</strong></li>`).join('')}</ol>`
        : `<div class="kosong">Belum ada penjualan hari ini.<br><a href="#kasir">Buka kasir</a></div>`}
      </section>
    </div>
  </div>`;
  renderAlat();
  gulirKeAktif(view);

  view.onclick = async (e) => {
    const tb = e.target.closest('[data-tutupbuku]');
    if (tb) return modalTutupBuku(tb.dataset.tutupbuku);
    const mBtn = e.target.closest('[data-mode]');
    if (mBtn) {
      S.modeGrafik = mBtn.dataset.mode;
      $$('[data-mode]', view).forEach((b) => b.setAttribute('aria-pressed', b === mBtn));
      $('[data-judul-grafik]', view).textContent = judulGrafik[S.modeGrafik];
      try {
        const g = await api('grafik', null, { mode: S.modeGrafik });
        $('[data-grafik]', view).innerHTML = grafikPilihan(g.grafik, { jarangLabel: S.modeGrafik === 'bulan' });
        gulirKeAktif(view);
      } catch (err) { toast(err.message, true); }
      return;
    }
    const st = e.target.closest('[data-struk]');
    if (st) return cetakStruk(st.dataset.struk);
    const ht = e.target.closest('[data-hapustrx]');
    if (ht) {
      const t = d.terakhir.find((x) => x.id === Number(ht.dataset.hapustrx));
      const r = await konfirmasiHapus({
        judul: 'Hapus transaksi?',
        pesan: `Nota <strong class="tegas">${esc(t?.no_nota || '')}</strong> (${rp(t?.total || 0)}) akan dihapus permanen. Stok barangnya dikembalikan dan laporan dihitung ulang.`,
        tombol: 'Hapus transaksi',
        jalankan: (kode) => api('hapus_transaksi', { id: Number(ht.dataset.hapustrx), kode }),
      });
      if (r) { toast('Transaksi dihapus'); render(); }
      return;
    }
    if (e.target.closest('[data-belanja]')) {
      const pr = await api('produk');
      modalBelanja(pr.produk, d.menipis[0]?.id, () => render());
    }
  };
}

// ---------- Halaman: Kasir ----------
const KERANJANG = 'atk-keranjang';
function simpanKeranjang() {
  const k = S.kasir;
  sessionStorage.setItem(KERANJANG, JSON.stringify({ items: k.items, diskon: k.diskon, metode: k.metode }));
}
function muatKeranjang() {
  try { return JSON.parse(sessionStorage.getItem(KERANJANG)) || null; } catch (e) { return null; }
}

// ---------- Satuan kemasan (mis. 1 pak = 8 pcs) ----------
// Stok & harga barang selalu per satuan kecil; kemasan hanya cara menjual/membeli.
const punyaKemasan = (p) => !!p && !p.is_jasa && !!p.satuan_besar && p.isi_besar > 1;
// Kemasan yang juga dijual utuh di kasir (harga_jual_besar diisi); 0 = hanya eceran
const jualKemasan = (p) => punyaKemasan(p) && p.harga_jual_besar > 0;
const hargaKemasan = (p) => p.harga_jual_besar || p.harga_jual * p.isi_besar;
function teksStok(p) {
  const dasar = `${ribuan(p.stok)} ${p.satuan}`;
  if (!punyaKemasan(p) || p.stok < p.isi_besar) return dasar;
  const n = Math.floor(p.stok / p.isi_besar), sisa = p.stok % p.isi_besar;
  return `${dasar} (${ribuan(n)} ${p.satuan_besar}${sisa ? ` + ${sisa} ${p.satuan}` : ''})`;
}
// Baris nota untuk barang p, per satuan kecil (besar=false) atau per kemasan (besar=true)
function barisNota(p, besar, qty) {
  const isi = besar ? p.isi_besar : 1;
  return {
    key: (besar ? 'b' : 'p') + p.id, produk_id: p.id, besar, isi, nama: p.nama,
    harga_jual: besar ? hargaKemasan(p) : p.harga_jual, harga_beli: p.harga_beli * isi,
    qty, stok: p.stok, is_jasa: p.is_jasa, satuan: besar ? p.satuan_besar : p.satuan,
  };
}
// Jumlah satuan kecil barang pid yang sudah ada di nota (pcs + pak digabung)
const stokTerpakai = (pid, kecuali) => S.kasir.items.filter((i) => i.produk_id === pid && i !== kecuali).reduce((a, i) => a + i.qty * (i.isi || 1), 0);

async function halamanKasir(view) {
  const d = await api('kasir');
  const lama = muatKeranjang();
  const peta = new Map(d.produk.map((p) => [p.id, p]));
  const items = (lama?.items || []).filter((i) => !i.produk_id || (peta.has(i.produk_id) && (!i.besar || jualKemasan(peta.get(i.produk_id)))))
    .map((i) => (i.produk_id ? barisNota(peta.get(i.produk_id), !!i.besar, i.qty) : i));
  S.kasir = {
    produk: d.produk, sering: d.sering, nota: d.nota_berikut,
    filter: S.kasir?.filter && S.kasir.filter !== 'sering' ? S.kasir.filter : 'semua', cari: '',
    items, diskon: lama?.diskon || null, metode: lama?.metode || 'tunai', uang: 0, sibuk: false,
  };
  const kat = S.info.kategori;

  document.body.classList.remove('kasir-nota');
  view.innerHTML = `
  <div class="kasir">
    <div class="kasir-kiri">
      <header class="kepala kepala-kasir" style="gap:12px">
        <div><h1 class="judul">Kasir</h1><div class="sub">Ketuk barang untuk menambah ke nota.</div></div>
      </header>
      <div class="kasir-cari">
        <div class="kasir-cari-baris">
          <img class="logo-app" src="${LOGO_KECIL}" alt="Logo ${esc(S.info.pengaturan.nama_toko || '')}" width="36" height="36">
          <label class="cari">
            <input type="search" data-cari aria-label="Cari barang atau scan barcode" placeholder="Cari barang…" autocomplete="off" enterkeyhint="search">${ikon('cari', 18)}</label>
          <button type="button" class="btn btn-ikon tombol-scan" data-scan aria-label="Scan barcode">${ikon('scan', 22)}</button>
        </div>
        <div class="chips tab-kategori" role="group" aria-label="Filter kategori">
          <button type="button" class="chip" data-f="semua">Semua <span class="jml-tab">${ribuan(S.kasir.produk.length)}</span></button>
          ${kat.filter((k) => k.jumlah > 0).map((k) => `<button type="button" class="chip" data-f="${k.id}">${esc(kategoriPendek(k.nama))}</button>`).join('')}
        </div>
      </div>
      <div class="produk-grid" data-grid></div>
      <p class="muted-2 hanya-hp" style="text-align:center;font-size:13px;margin:4px 0 0">Ketuk barang untuk menambah ke nota</p>
    </div>
    <aside class="card nota" aria-label="Nota" data-nota></aside>
  </div>
  <div class="bar-keranjang" data-lihat-nota></div>`;

  renderGridKasir();
  renderNota();

  const cari = $('[data-cari]', view);
  cari.addEventListener('input', () => { S.kasir.cari = cari.value; renderGridKasir(); });
  cari.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const q = cari.value.trim();
    if (!q) return;
    const persis = S.kasir.produk.find((p) => p.barcode && p.barcode === q);
    const hasil = persis ? [persis] : produkTersaring();
    if (hasil.length === 1) {
      pilihProduk(hasil[0]);
      cari.value = '';
      S.kasir.cari = '';
      renderGridKasir();
    } else if (!hasil.length) {
      toast(`Barang "${q}" tidak ditemukan`, true);
      cari.select();
    }
  });

  view.onclick = (e) => {
    const f = e.target.closest('[data-f]');
    if (f) { S.kasir.filter = f.dataset.f; renderGridKasir(); return; }
    const pb = e.target.closest('[data-pid]');
    if (pb) { pilihProduk(S.kasir.produk.find((p) => p.id === Number(pb.dataset.pid)), true); return; }
    if (e.target.closest('[data-manual]')) return modalManual();
    if (e.target.closest('[data-bayar]')) return bukaNota(true);
    if (e.target.closest('[data-scan]')) return scanBarcode(cari);
  };
}

function produkTersaring() {
  const k = S.kasir;
  const q = k.cari.trim().toLowerCase();
  return k.produk.filter((p) => {
    if (q) return p.nama.toLowerCase().includes(q) || (p.barcode || '') === q || (p.kategori || '').toLowerCase().includes(q);
    if (k.filter === 'semua') return true;
    if (k.filter === 'sering') return k.sering.includes(p.id);
    return String(p.kategori_id) === k.filter;
  }).sort((a, b) => (k.filter === 'sering' ? k.sering.indexOf(a.id) - k.sering.indexOf(b.id) : 0));
}

function renderGridKasir() {
  const k = S.kasir;
  $$('[data-f]').forEach((b) => b.setAttribute('aria-pressed', !k.cari && b.dataset.f === k.filter));
  const jumlahDiNota = new Map();
  k.items.filter((i) => i.produk_id).forEach((i) => jumlahDiNota.set(i.produk_id, (jumlahDiNota.get(i.produk_id) || 0) + i.qty * (i.isi || 1)));
  const daftar = produkTersaring();
  $('[data-grid]').innerHTML = daftar.map((p) => {
    const habis = !p.is_jasa && p.stok <= 0;
    const tipis = !p.is_jasa && !habis && p.stok <= BATAS_MENIPIS;
    const qty = jumlahDiNota.get(p.id);
    const sub = p.is_jasa ? (p.satuan === 'lbr' ? 'Isi jumlah lembar' : 'Jasa') : habis ? 'Stok habis' : tipis ? `Sisa ${ribuan(p.stok)} ${esc(p.satuan)}` : `Stok ${ribuan(p.stok)}`;
    return `<button type="button" class="prod${p.is_jasa ? ' jasa' : ''}${habis ? ' habis' : ''}${qty ? ' dipilih' : ''}" data-pid="${p.id}" ${habis ? 'aria-disabled="true"' : ''} aria-label="${esc(p.nama)}, ${rp(p.harga_jual)}${qty ? `, ${qty} di nota` : ''}">
      <span class="thumb">${ikonKasir(p)}${qty ? `<span class="di-nota">${ribuan(qty)}</span>` : ''}</span>
      <span class="prod-info">
        <span class="prod-nama">${esc(p.nama)}</span>
        <span class="prod-harga num">${p.harga_jual > 0 ? hargaKasir(p.harga_jual) : '<small>Harga belum diisi</small>'}</span>
        <span class="prod-meta">
          <span class="pil-kat">${esc(kategoriPendek(p.kategori) || (p.is_jasa ? 'Jasa' : 'Barang'))}</span>
          <span class="prod-sub${habis ? ' teks-bahaya' : tipis ? ' teks-warn' : ''}">${sub}</span>
        </span>
      </span>
    </button>`;
  }).join('') + `<button type="button" class="prod manual" data-manual>${ikon('tambah', 22)}<span style="font-size:14px;font-weight: 700">Barang lain (isi manual)</span></button>`;
}

// lembar=false. pakaiSheet=true: buka sheet "Pilih jumlah" (ketuk barang). false: langsung +1 (scan barcode / Enter).
function pilihProduk(p, pakaiSheet = false) {
  if (!p) return;
  const k = S.kasir;
  const ada = k.items.find((i) => i.produk_id === p.id && !i.besar);
  if (!(p.harga_jual > 0)) return modalHargaCepat(p);
  if (!p.is_jasa && p.stok <= 0) return toast(`${p.nama} habis. Catat belanja stok dulu.`, true);
  if (p.is_jasa && p.satuan === 'lbr') return modalJumlah(p, ada ? ada.qty : 0, true);
  if (pakaiSheet) return sheetPilihJumlah(p);
  if (!p.is_jasa && stokTerpakai(p.id) + 1 > p.stok) return toast(`Stok ${p.nama} tinggal ${p.stok} ${p.satuan}`, true);
  if (ada) ada.qty++;
  else k.items.push(barisNota(p, false, 1));
  keranjangBerubah();
}

// Sheet "Pilih jumlah" (desain Alviera)
function sheetPilihJumlah(p) {
  const k = S.kasir;
  const ada = k.items.find((i) => i.produk_id === p.id && !i.besar);
  const maks = p.is_jasa ? Infinity : p.stok - stokTerpakai(p.id, ada);
  let qty = ada ? ada.qty : 1;
  const tipis = !p.is_jasa && p.stok <= BATAS_MENIPIS;
  const stokTeks = p.is_jasa ? 'Jasa' : tipis ? `Sisa ${ribuan(p.stok)} ${esc(p.satuan)}` : `Stok ${ribuan(p.stok)}`;
  modal({
    judul: 'Pilih jumlah',
    kelas: 'sheet-pilih',
    isi: `<div class="sp-gambar">${ikonKasir(p)}</div>
      <div class="kolom" style="gap:4px">
        <span class="sp-nama">${esc(p.nama)}</span>
        ${p.barcode ? `<span class="muted-2" style="font-size:13px">Kode ${esc(p.barcode)}</span>` : ''}
        <span class="prod-harga num" style="margin-top:6px">${hargaKasir(p.harga_jual)}${p.satuan !== 'pcs' ? `<small class="ekor">/${esc(p.satuan)}</small>` : ''}</span>
        <span class="prod-meta"><span class="pil-kat">${esc(kategoriPendek(p.kategori) || 'Barang')}</span><span class="prod-sub${tipis ? ' teks-warn' : ''}">${stokTeks}</span></span>
      </div>
      <div class="sp-stepper">
        <button type="button" class="qty" data-kurang aria-label="Kurangi jumlah">${ikon('kurang', 20, 2.4)}</button>
        <span class="num" data-n aria-live="polite">${qty}</span>
        <button type="button" class="qty" data-tambah aria-label="Tambah jumlah">${ikon('tambah', 20, 2.4)}</button>
      </div>
      <button type="button" class="btn btn-hitam btn-besar" data-simpan-jml>Simpan</button>`,
    onBuka: (m) => {
      const n = $('[data-n]', m.el), simpan = $('[data-simpan-jml]', m.el);
      const upd = () => {
        n.textContent = qty;
        simpan.textContent = qty === 0 ? 'Hapus dari nota' : 'Simpan';
        simpan.classList.toggle('btn-bahaya', qty === 0);
        $('[data-kurang]', m.el).disabled = qty <= (ada ? 0 : 1);
      };
      $('[data-kurang]', m.el).addEventListener('click', () => { qty = Math.max(0, qty - 1); upd(); });
      $('[data-tambah]', m.el).addEventListener('click', () => {
        if (qty + 1 > maks) return toast(`Stok ${p.nama} tinggal ${p.stok} ${p.satuan}`, true);
        qty++; upd();
      });
      simpan.addEventListener('click', () => {
        if (qty === 0) k.items = k.items.filter((i) => i !== ada);
        else if (ada) ada.qty = qty;
        else k.items.push(barisNota(p, false, qty));
        m.tutup();
        keranjangBerubah();
      });
      upd();
    },
  });
}

// Barang belum punya harga jual: isi langsung dari kasir (tersimpan ke barang), lalu masuk nota.
function modalHargaCepat(p) {
  const saran = p.harga_beli > 0 ? Math.ceil((p.harga_beli * 1.3) / 500) * 500 : 0;
  modal({
    judul: 'Isi harga jual',
    isi: `<div style="font-weight:700">${esc(p.nama)}</div>
      <div class="muted" style="font-size:13px;margin-top:-6px">Harga jual barang ini belum diisi. Isi sekarang, nanti otomatis tersimpan ke barang.${p.harga_beli > 0 ? ` Harga beli ${rp(p.harga_beli)}/${esc(p.satuan)}.` : ''}</div>
      <label class="label">Harga jual per ${esc(p.satuan)}<input class="field input-uang" data-jualcepat placeholder="Rp 0"></label>
      ${saran ? `<button type="button" class="btn btn-kecil" style="align-self:flex-start" data-saran="${saran}">Pakai saran ${rp(saran)} (untung ±30%)</button>` : ''}`,
    kaki: `<button type="button" class="btn" data-tutup>Batal</button><button type="button" class="btn btn-hitam" data-ok>Simpan &amp; masukkan nota</button>`,
    onBuka: (m) => {
      const inp = $('[data-jualcepat]', m.el);
      pasangUang(inp);
      const sb = $('[data-saran]', m.el);
      if (sb) sb.addEventListener('click', () => { inp.value = nilaiUang(Number(sb.dataset.saran)); inp.focus(); });
      const ok = async () => {
        const harga = angka(inp.value);
        if (harga <= 0) return toast('Isi harga jualnya dulu', true);
        if (p.harga_beli > 0 && harga < p.harga_beli) toast('Catatan: harga jual lebih kecil dari harga beli');
        try {
          await api('atur_harga_jual', { id: p.id, harga_jual: harga });
          p.harga_jual = harga;
          m.tutup();
          pilihProduk(p);
          toast(`Harga ${p.nama} disimpan`);
        } catch (err) { toast(err.message, true); }
      };
      $('[data-ok]', m.el).addEventListener('click', ok);
      inp.addEventListener('keydown', (e) => e.key === 'Enter' && ok());
      setTimeout(() => inp.focus(), 40);
    },
  });
}

function keranjangBerubah() {
  simpanKeranjang();
  renderGridKasir();
  renderNota();
}

function modalJumlah(p, awal, lembar) {
  const item = S.kasir.items.find((i) => (p.key ? i.key === p.key : i.produk_id === p.id && !i.besar));
  const nama = p.nama;
  modal({
    judul: nama,
    isi: `<label class="label">${lembar ? 'Jumlah lembar' : 'Jumlah'}<input class="field input-uang" type="number" min="0" inputmode="numeric" data-qty value="${awal || ''}" placeholder="0"></label>
      <div class="cepat">${(lembar ? [10, 20, 50, 100] : [1, 2, 5, 10]).map((n) => `<button type="button" class="btn" data-n="${n}">${n}</button>`).join('')}</div>
      <div class="antara"><span class="muted">${rp(p.harga_jual)} × <span data-x>${awal || 0}</span></span><strong class="num" style="font-size:20px" data-sub>${rp((awal || 0) * p.harga_jual)}</strong></div>`,
    kaki: `${item ? '<button type="button" class="btn" data-hapus>Hapus dari nota</button>' : '<button type="button" class="btn" data-tutup>Batal</button>'}<button type="button" class="btn btn-hitam" data-ok>Simpan</button>`,
    onBuka: (m) => {
      const inp = $('[data-qty]', m.el);
      const upd = () => {
        const n = Math.max(0, parseInt(inp.value, 10) || 0);
        $('[data-x]', m.el).textContent = n;
        $('[data-sub]', m.el).textContent = rp(n * p.harga_jual);
      };
      inp.addEventListener('input', upd);
      $$('[data-n]', m.el).forEach((b) => b.addEventListener('click', () => { inp.value = b.dataset.n; upd(); inp.focus(); }));
      const ok = () => {
        const n = Math.max(0, parseInt(inp.value, 10) || 0);
        const stok = item ? item.stok : p.stok;
        const jasa = item ? item.is_jasa : p.is_jasa;
        const pid = item ? item.produk_id : p.id;
        const isi = item ? item.isi || 1 : 1;
        if (!jasa && pid && n * isi + stokTerpakai(pid, item) > stok) return toast(`Stok ${nama} tinggal ${stok}`, true);
        const k = S.kasir;
        if (n === 0) k.items = k.items.filter((i) => i !== item);
        else if (item) item.qty = n;
        else k.items.push(barisNota(p, false, n));
        m.tutup();
        keranjangBerubah();
      };
      $('[data-ok]', m.el).addEventListener('click', ok);
      inp.addEventListener('keydown', (e) => e.key === 'Enter' && ok());
      const h = $('[data-hapus]', m.el);
      if (h) h.addEventListener('click', () => { S.kasir.items = S.kasir.items.filter((i) => i !== item); m.tutup(); keranjangBerubah(); });
      setTimeout(() => inp.select(), 40);
    },
  });
}

function modalManual() {
  modal({
    judul: 'Barang lain (isi manual)',
    isi: `<label class="label">Nama barang<input class="field" data-nama placeholder="Mis. Sampul plastik" maxlength="120"></label>
      <div class="grid2">
        <label class="label">Harga jual<input class="field" data-jual placeholder="Rp 0"></label>
        <label class="label">Jumlah<input class="field" type="number" min="1" inputmode="numeric" data-qty value="1"></label>
      </div>
      <label class="label">Harga beli / modal <span class="ket">Boleh kosong — dipakai untuk menghitung untung.</span><input class="field" data-beli placeholder="Rp 0"></label>`,
    kaki: `<button type="button" class="btn" data-tutup>Batal</button><button type="button" class="btn btn-hitam" data-ok>Tambah ke nota</button>`,
    onBuka: (m) => {
      pasangUang($('[data-jual]', m.el));
      pasangUang($('[data-beli]', m.el));
      pasangKalkulator($('[data-jual]', m.el), { mode: 'jual', beli: () => angka($('[data-beli]', m.el).value) });
      pasangKalkulator($('[data-beli]', m.el), { mode: 'beli' });
      pasangSaranJual($('[data-beli]', m.el), $('[data-jual]', m.el), { setelah: $('[data-beli]', m.el).closest('label') });
      const ok = () => {
        const nama = $('[data-nama]', m.el).value.trim();
        const jual = angka($('[data-jual]', m.el).value);
        const qty = Math.max(1, parseInt($('[data-qty]', m.el).value, 10) || 1);
        if (!nama) return toast('Isi nama barang', true);
        if (!jual) return toast('Isi harga jual', true);
        S.kasir.items.push({ key: 'm' + Date.now(), produk_id: null, nama, harga_jual: jual, harga_beli: angka($('[data-beli]', m.el).value), qty, stok: 0, is_jasa: 1, satuan: 'pcs' });
        m.tutup();
        keranjangBerubah();
      };
      $('[data-ok]', m.el).addEventListener('click', ok);
      $$('input', m.el).forEach((i) => i.addEventListener('keydown', (e) => e.key === 'Enter' && ok()));
    },
  });
}

function hitungNota() {
  const k = S.kasir;
  const subtotal = k.items.reduce((a, i) => a + i.qty * i.harga_jual, 0);
  const modalTotal = k.items.reduce((a, i) => a + i.qty * i.harga_beli, 0);
  let diskon = 0;
  if (k.diskon) diskon = k.diskon.mode === 'persen' ? Math.round((subtotal * Math.min(100, k.diskon.nilai)) / 100) : k.diskon.nilai;
  diskon = Math.min(diskon, subtotal);
  const total = subtotal - diskon;
  return { subtotal, diskon, total, untung: total - modalTotal, jumlah: k.items.reduce((a, i) => a + i.qty, 0) };
}

function pilihanUang(total) {
  if (total <= 0) return [];
  const daftar = [total];
  for (const r of [5000, 10000, 20000]) {
    const v = Math.ceil(total / r) * r;
    if (v > total && v !== 50000 && v !== 100000) { daftar.push(v); break; }
  }
  for (const v of [50000, 100000, 150000, 200000, 500000, 1000000]) if (v > total) daftar.push(v);
  const unik = [...new Set(daftar)];
  return unik.slice(0, 4);
}

function renderNota() {
  const k = S.kasir;
  const n = hitungNota();
  const el = $('[data-nota]');
  if (!el) return;
  const noNota = String(k.nota).padStart(3, '0');
  el.innerHTML = `
    <div class="nota-kepala">
      <button type="button" class="tombol-kembali hanya-hp" data-tutup-nota aria-label="Kembali ke kasir">${ikon('kembali', 24, 2.2)}</button>
      <h2>Nota #${noNota}</h2>
      <span class="muted-2 hanya-hp" style="font-size:13px">${ribuan(n.jumlah)} item</span>
      ${k.items.length ? '<button type="button" class="btn btn-kecil" data-kosongkan>Kosongkan</button>' : ''}</div>
    ${k.items.length ? `<div class="kolom nota-daftar" style="gap:14px">${k.items.map((i, idx) => {
      const p = i.produk_id ? k.produk.find((x) => x.id === i.produk_id) : null;
      const satuanTeks = i.satuan === 'lbr' ? 'lembar' : i.satuan;
      return `
      <div class="nota-item">
        <div class="nm">${esc(i.nama)}</div>
        <strong class="nota-sub num">${rp(i.qty * i.harga_jual)}</strong>
        <div class="muted" style="font-size:12px">${rp(i.harga_jual)}${i.produk_id && (i.besar || i.satuan !== 'pcs') ? ` / ${esc(satuanTeks)}` : ''}${i.besar ? ` (isi ${i.isi} ${esc(p?.satuan || '')})` : ''}</div>
        <div class="qty-wrap">
          <button type="button" class="qty" data-min="${idx}" aria-label="Kurangi ${esc(i.nama)}">−</button>
          <button type="button" class="qty-angka num" data-ubahqty="${idx}" aria-label="Ubah jumlah ${esc(i.nama)}">${ribuan(i.qty)}</button>
          <button type="button" class="qty" data-plus="${idx}" aria-label="Tambah ${esc(i.nama)}">+</button>
        </div>
        ${jualKemasan(p) ? `<div class="seg" role="group" aria-label="Satuan ${esc(i.nama)}" style="grid-column:1/-1;justify-self:start;padding:3px">
          <button type="button" data-ganti="${idx}" data-ke="0" aria-pressed="${!i.besar}" style="min-height:30px;padding:0 12px">per ${esc(p.satuan)}</button>
          <button type="button" data-ganti="${idx}" data-ke="1" aria-pressed="${!!i.besar}" style="min-height:30px;padding:0 12px">per ${esc(p.satuan_besar)} (${p.isi_besar})</button>
        </div>` : ''}
      </div>`;
    }).join('')}</div>`
    : `<div class="kosong">Nota masih kosong.<br>Ketuk barang atau scan barcode.</div>`}
    <button type="button" class="btn btn-garis hanya-hp" data-tutup-nota>+ Tambah barang lain</button>

    <div class="nota-rinci">
      <div class="antara"><span class="muted">Subtotal (${ribuan(n.jumlah)} item)</span><span class="num" data-subtotal>${rp(n.subtotal)}</span></div>
      <div class="antara" style="min-height:36px"><span class="muted">Diskon</span>
        ${k.diskon ? `<span style="display:flex;align-items:center;gap:6px">
          <span class="seg" style="padding:3px"><button type="button" data-dmode="rp" aria-pressed="${k.diskon.mode === 'rp'}" style="min-height:30px;padding:0 10px">Rp</button><button type="button" data-dmode="persen" aria-pressed="${k.diskon.mode === 'persen'}" style="min-height:30px;padding:0 10px">%</button></span>
          <input class="field" data-diskon style="width:110px;min-height:40px;text-align:right" aria-label="Nilai diskon" value="${k.diskon.mode === 'rp' ? nilaiUang(k.diskon.nilai) : k.diskon.nilai || ''}" placeholder="${k.diskon.mode === 'rp' ? 'Rp 0' : '0'}">
          <button type="button" class="btn btn-kecil btn-ikon" style="width:36px" data-hapusdiskon aria-label="Hapus diskon">${ikon('tutup', 14)}</button></span>`
        : '<button type="button" class="btn-teks" data-tambahdiskon>+ Tambah</button>'}</div>
      ${k.diskon ? `<div class="antara"><span class="muted">Potongan</span><span class="num" data-diskonrp>−${rp(n.diskon)}</span></div>` : ''}
      <div class="antara" style="align-items:baseline;margin-top:6px"><span style="font-weight:700">Total</span><span class="total-besar num" data-total>${rp(n.total)}</span></div>
      <div class="antara"><span class="muted">Perkiraan untung</span><span class="badge b-soft num" data-untung>${rp(n.untung)}</span></div>
    </div>

    <div class="kolom" style="gap:10px">
      <h3 class="judul-kartu" style="font-size:16px;margin:0">Cara bayar</h3>
      <div class="pilih-grid" style="--kol:2" role="radiogroup" aria-label="Cara bayar">
        <button type="button" class="pilihan" role="radio" data-metode="tunai" aria-checked="${k.metode === 'tunai'}">Tunai</button>
        <button type="button" class="pilihan" role="radio" data-metode="qris" aria-checked="${k.metode === 'qris'}">QRIS / Transfer</button>
      </div>
      ${k.metode === 'tunai' ? `
        <label for="uang" style="font-size:13px;font-weight: 700;margin-top:4px">Uang diterima</label>
        <input id="uang" class="field input-uang num" data-uang placeholder="Rp 0" value="${nilaiUang(k.uang)}">
        <div class="cepat" data-cepat></div>
        <div class="kembalian" data-kembalian></div>`
      : `${S.info.pengaturan.qris ? `<button type="button" class="qris-kasir" data-qris>
          <img src="${esc(S.info.pengaturan.qris)}" alt="">
          <span class="kolom" style="gap:4px"><strong>Tampilkan QRIS ke pembeli</strong><span class="muted" style="font-size:12px">Ketuk untuk memperbesar, lalu minta pembeli scan & bayar <strong class="tegas num" data-qristotal>${rp(n.total)}</strong></span></span>
        </button>` : `<div class="muted" style="font-size:12px">Gambar QRIS toko belum diatur — unggah di <a href="#pengaturan">Pengaturan</a>.</div>`}
        <div class="info" style="padding:12px 16px;font-size:13px">${ikon('info', 18)}<span class="muted">Pastikan uang sudah masuk ke QRIS / rekening sebelum menyimpan.</span></div>`}
    </div>

    <div class="nota-kaki">
      <button type="button" class="btn btn-besar" data-simpan-saja>Simpan saja</button>
      <button type="button" class="btn btn-hitam btn-besar" data-simpan>${ikon('printer', 18)}Simpan &amp; cetak</button>
    </div>`;

  updateBayar();

  el.onclick = (e) => {
    const t = e.target;
    if (t.closest('[data-tutup-nota]')) return bukaNota(false);
    const idx = (a) => Number(t.closest(`[${a}]`).getAttribute(a));
    if (t.closest('[data-plus]')) {
      const it = k.items[idx('data-plus')];
      if (it.produk_id && !it.is_jasa && stokTerpakai(it.produk_id) + (it.isi || 1) > it.stok) return toast(`Stok ${it.nama} tinggal ${it.stok}`, true);
      it.qty++;
      return keranjangBerubah();
    }
    const gt = t.closest('[data-ganti]');
    if (gt) {
      const it = k.items[Number(gt.dataset.ganti)];
      const keBesar = gt.dataset.ke === '1';
      if (!!it.besar === keBesar) return;
      const p = k.produk.find((x) => x.id === it.produk_id);
      // pcs → pak: jadi 1 pak; pak → pcs: dipecah (2 pak isi 8 → 16 pcs)
      const baru = barisNota(p, keBesar, keBesar ? 1 : it.qty * it.isi);
      if (stokTerpakai(p.id, it) + baru.qty * baru.isi > p.stok) return toast(`Stok ${p.nama} tinggal ${p.stok} ${p.satuan}`, true);
      const sama = k.items.find((x) => x !== it && x.key === baru.key);
      if (sama) { sama.qty += baru.qty; k.items = k.items.filter((x) => x !== it); }
      else k.items[k.items.indexOf(it)] = baru;
      return keranjangBerubah();
    }
    if (t.closest('[data-min]')) {
      const i = idx('data-min');
      k.items[i].qty--;
      if (k.items[i].qty <= 0) k.items.splice(i, 1);
      return keranjangBerubah();
    }
    if (t.closest('[data-ubahqty]')) {
      const it = k.items[idx('data-ubahqty')];
      return modalJumlah(it, it.qty, it.satuan === 'lbr');
    }
    if (t.closest('[data-kosongkan]')) {
      k.items = []; k.diskon = null; k.uang = 0;
      return keranjangBerubah();
    }
    if (t.closest('[data-tambahdiskon]')) { k.diskon = { mode: 'rp', nilai: 0 }; renderNota(); $('[data-diskon]', el).focus(); return; }
    if (t.closest('[data-hapusdiskon]')) { k.diskon = null; simpanKeranjang(); return renderNota(); }
    const dm = t.closest('[data-dmode]');
    if (dm) { k.diskon = { mode: dm.dataset.dmode, nilai: 0 }; simpanKeranjang(); renderNota(); $('[data-diskon]', el).focus(); return; }
    const mt = t.closest('[data-metode]');
    if (mt) { k.metode = mt.dataset.metode; simpanKeranjang(); return renderNota(); }
    const cp = t.closest('[data-uangcepat]');
    if (cp) { k.uang = Number(cp.dataset.uangcepat); $('[data-uang]', el).value = nilaiUang(k.uang); return updateBayar(); }
    if (t.closest('[data-qris]')) return modalQris(hitungNota().total);
    if (t.closest('[data-simpan]')) return simpanTransaksi(true);
    if (t.closest('[data-simpan-saja]')) return simpanTransaksi(false);
  };

  const uang = $('[data-uang]', el);
  if (uang) {
    pasangUang(uang, (v) => { k.uang = v; updateBayar(); });
    uang.addEventListener('keydown', (e) => e.key === 'Enter' && simpanTransaksi(true));
  }
  const dsk = $('[data-diskon]', el);
  if (dsk) {
    if (k.diskon.mode === 'rp') pasangUang(dsk, (v) => { k.diskon.nilai = v; simpanKeranjang(); updateBayar(); });
    else dsk.addEventListener('input', () => { dsk.value = dsk.value.replace(/[^\d]/g, '').slice(0, 3); k.diskon.nilai = Math.min(100, angka(dsk.value)); simpanKeranjang(); updateBayar(); });
  }
}

// QRIS toko diperbesar untuk di-scan pembeli, dengan total yang harus dibayar
function modalQris(total) {
  const p = S.info.pengaturan;
  modal({
    judul: 'Bayar dengan QRIS',
    isi: `<div style="text-align:center"><div class="muted" style="font-size:13px">Total yang harus dibayar</div><div class="total-besar num" style="font-size:34px">${rp(total)}</div></div>
      <div class="qris-besar"><img src="${esc(p.qris)}" alt="QRIS ${esc(p.nama_toko)}"></div>
      <div class="muted" style="font-size:12px;text-align:center">Pembeli scan dengan aplikasi bank / e-wallet, masukkan nominal di atas, lalu tunjukkan bukti berhasil.</div>`,
    kaki: `<button type="button" class="btn btn-hitam" data-tutup>Selesai</button>`,
  });
}

// Perbarui angka yang bergantung pada uang/diskon tanpa menggambar ulang nota (agar input tetap fokus)
function updateBayar() {
  const k = S.kasir;
  const el = $('[data-nota]');
  if (!el) return;
  const n = hitungNota();
  const set = (sel, v) => { const x = $(sel, el); if (x) x.textContent = v; };
  set('[data-total]', rp(n.total));
  set('[data-untung]', rp(n.untung));
  set('[data-diskonrp]', '−' + rp(n.diskon));
  set('[data-qristotal]', rp(n.total));
  const cepat = $('[data-cepat]', el);
  if (cepat) {
    cepat.innerHTML = pilihanUang(n.total).map((v, i) => `<button type="button" class="btn" data-uangcepat="${v}" aria-pressed="${k.uang === v}">${i === 0 ? 'Pas' : v >= 1000 ? (v % 1000 === 0 ? v / 1000 + 'rb' : rpSingkat(v).replace('Rp ', '')) : v}</button>`).join('');
  }
  const kb = $('[data-kembalian]', el);
  let bisa = k.items.length > 0 && n.total >= 0;
  if (kb) {
    const kembali = k.uang - n.total;
    if (!k.uang) {
      kb.className = 'kembalian';
      kb.innerHTML = `<span style="font-weight: 700">Kembalian</span><span class="muted">Isi uang diterima</span>`;
      bisa = false;
    } else if (kembali < 0) {
      kb.className = 'kembalian kurang';
      kb.innerHTML = `<span style="font-weight: 700">Uang kurang</span><span style="font-size:20px;font-weight: 700" class="num">${rp(-kembali)}</span>`;
      bisa = false;
    } else {
      kb.className = 'kembalian';
      kb.innerHTML = `<span style="font-weight: 700">Kembalian</span><span style="font-size:20px;font-weight: 700" class="num">${rp(kembali)}</span>`;
    }
  }
  if (!k.items.length) bisa = false;
  $('[data-simpan]', el).disabled = !bisa || k.sibuk;
  $('[data-simpan-saja]', el).disabled = !bisa || k.sibuk;

  const ln = $('[data-lihat-nota]');
  if (ln) {
    // Bar bawah kasir (HP): gambar barang di nota + tombol pembayaran
    const dipilih = k.items.slice(0, 6).map((i) => {
      const p = i.produk_id ? k.produk.find((x) => x.id === i.produk_id) : null;
      return `<span class="thumb thumb-kecil">${p ? gambarBarang(p) : ikon('tambah', 18)}<span class="jml-thumb">${ribuan(i.qty)}</span></span>`;
    }).join('');
    ln.innerHTML = `${k.items.length ? `<div class="bar-isi"><div class="bar-thumbs">${dipilih}</div><span class="muted-2" style="font-size:13px;white-space:nowrap">${ribuan(n.jumlah)} item</span></div>` : ''}
      <div class="bar-tombol">
        <button type="button" class="btn btn-ikon" data-bayar aria-label="Lihat nota" ${k.items.length ? '' : 'disabled'}>${ikon('struk', 22)}</button>
        <button type="button" class="btn ${k.items.length ? 'btn-hitam' : 'btn-mati'}" data-bayar ${k.items.length ? '' : 'disabled'}>${k.items.length ? `Pembayaran ${rp(n.total)}` : 'Pilih barang dulu'}</button>
      </div>`;
  }
}

async function simpanTransaksi(cetak) {
  const k = S.kasir;
  if (k.sibuk || !k.items.length) return;
  const n = hitungNota();
  if (k.metode === 'tunai' && k.uang < n.total) return toast('Uang diterima kurang dari total', true);
  k.sibuk = true;
  updateBayar();
  // Di HP, cetak lewat bingkai tersembunyi sering tidak jalan: buka struk di tab baru.
  // Tab dibuka sekarang (saat tombol ditekan) agar tidak diblokir browser.
  const tabStruk = cetak && layarHP() ? window.open('about:blank', '_blank') : null;
  try {
    const r = await api('simpan_transaksi', {
      items: k.items.map((i) => ({ produk_id: i.produk_id, besar: !!i.besar, nama: i.nama, qty: i.qty, harga_jual: i.harga_jual, harga_beli: i.harga_beli })),
      diskon: n.diskon,
      metode_bayar: k.metode,
      uang_diterima: k.metode === 'tunai' ? k.uang : n.total,
    });
    if (tabStruk) tabStruk.location.href = 'struk.php?id=' + encodeURIComponent(r.id) + '&cetak=1';
    else if (cetak) cetakStruk(r.id);
    toast(`Tersimpan · Nota ${r.no_nota}`);
    sessionStorage.removeItem(KERANJANG);
    const filter = k.filter;
    const ringkas = { id: r.id, no: r.no_nota, total: n.total, metode: k.metode, kembalian: r.kembalian, cetak, jumlah: n.jumlah };
    S.kasir = { filter };
    S.info.menipis = r.menipis;
    segarkanInfo().catch(() => {});
    await halamanKasir($('#view'));
    layarTransaksiTersimpan(ringkas);
  } catch (e) {
    if (tabStruk) tabStruk.close();
    k.sibuk = false;
    updateBayar();
    toast(e.message, true);
  }
}

// HP: nota tampil sebagai layar sendiri (desain Alviera). Laptop: nota selalu di samping.
function bukaNota(buka) {
  const sedang = document.body.classList.contains('kasir-nota');
  if (buka && !sedang) {
    document.body.classList.add('kasir-nota');
    history.pushState({ nota: 1 }, '', location.hash);
    window.scrollTo(0, 0);
  } else if (!buka && sedang) {
    if (history.state && history.state.nota) history.back();
    else document.body.classList.remove('kasir-nota');
  }
}
window.addEventListener('popstate', () => {
  if (document.body.classList.contains('kasir-nota')) { document.body.classList.remove('kasir-nota'); window.scrollTo(0, 0); }
});

function layarTransaksiTersimpan(t) {
  const m = modal({
    judul: 'Transaksi tersimpan',
    kelas: 'modal-penuh',
    isi: `<div class="layar-selesai" style="padding:8px 0 0">
        <div class="lingkar-cek">${ikon('cek', 44, 2.4)}</div>
        <p class="muted-2" style="margin:0">Nota ${esc(t.no)} · ${ribuan(t.jumlah)} item</p>
        <div class="kotak-abu daftar-baris" style="width:100%">
          <div><span class="muted-2">Total</span><strong class="num">${rp(t.total)}</strong></div>
          <div><span class="muted-2">Cara bayar</span><strong>${t.metode === 'qris' ? 'QRIS / Transfer' : 'Tunai'}</strong></div>
          <div><span class="muted-2">Struk</span><strong>${t.cetak ? 'Dicetak' : 'Tidak dicetak'}</strong></div>
          ${t.metode === 'tunai' ? `<div class="garis-tipis"></div><div><span style="font-weight:700">Kembalian</span><strong class="num" style="font-size:24px">${rp(t.kembalian)}</strong></div>` : ''}
        </div>
        <button type="button" class="btn btn-hitam btn-besar lebar-penuh" data-tutup>Transaksi baru</button>
        ${t.cetak ? '' : `<button type="button" class="btn lebar-penuh" data-cetak>${ikon('printer', 18)}Cetak struk</button>`}
        <div class="grid2 lebar-penuh" style="gap:8px">
          <a href="#riwayat" class="btn" data-pergi>Lihat riwayat</a>
          <a href="#beranda" class="btn" data-pergi>Ke beranda</a>
        </div>
      </div>`,
    onBuka: (m) => {
      const c = $('[data-cetak]', m.el);
      if (c) c.addEventListener('click', () => cetakStruk(t.id));
      $$('[data-pergi]', m.el).forEach((a) => a.addEventListener('click', () => m.tutup()));
    },
  });
  return m;
}

// Tombol scan: kamera HP bila browser mendukung (BarcodeDetector), kalau tidak fokus ke kolom cari
// (scanner barcode USB/Bluetooth mengetik ke kolom itu lalu menekan Enter).
async function scanBarcode(input) {
  const kirim = (kode) => {
    input.value = kode;
    S.kasir.cari = kode;
    renderGridKasir();
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
  };
  if (!('BarcodeDetector' in window) || !navigator.mediaDevices?.getUserMedia) {
    input.focus();
    return toast('Arahkan scanner barcode ke kemasan, atau ketik nama barang');
  }
  let stream, jalan = true;
  const m = modal({
    judul: 'Scan barcode',
    isi: `<div class="layar-scan"><video playsinline muted></video><div class="bingkai-scan"><span></span></div></div>
      <p class="muted-2" style="margin:0;text-align:center">Arahkan kamera ke barcode di kemasan barang.</p>`,
    kaki: '<button type="button" class="btn" data-tutup>Batal</button>',
  });
  const berhenti = () => { jalan = false; stream?.getTracks().forEach((tr) => tr.stop()); };
  new MutationObserver((_, o) => { if (!m.el.isConnected) { berhenti(); o.disconnect(); } }).observe($('#modal-root'), { childList: true });
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
    const video = $('video', m.el);
    video.srcObject = stream;
    await video.play();
    const det = new BarcodeDetector();
    while (jalan) {
      const hasil = await det.detect(video).catch(() => []);
      if (hasil.length) { berhenti(); m.tutup(); return kirim(hasil[0].rawValue); }
      await new Promise((ok) => setTimeout(ok, 250));
    }
  } catch (e) {
    berhenti();
    m.tutup();
    input.focus();
    toast('Kamera tidak bisa dibuka. Ketik atau pakai scanner barcode.', true);
  }
}

// ---------- Halaman: Keuangan ----------
const KATEGORI_PENGELUARAN = ['Listrik', 'Air', 'Internet', 'Sewa', 'Transport', 'Gaji', 'Perawatan', 'Kebersihan', 'Lainnya'];

async function halamanKeuangan(view, sub) {
  const bulanIni = S.info.hari_ini.slice(0, 7);
  const pilih = S.keuBulan || bulanIni;
  // Rekap hari ini selalu dari bulan berjalan, walau yang dipilih bulan lain
  const [d, dIni, perf] = await Promise.all([
    api('keuangan', null, { bulan: pilih }),
    pilih === bulanIni ? null : api('keuangan', null, { bulan: bulanIni }),
    S.modePerforma === 'bulan' ? null : api('performa', null, { bulan: pilih, mode: S.modePerforma }),
  ]);
  let grafikPerf = perf ? perf.grafik : d.grafik;
  const judulPerforma = () => ({ hari: `Performa harian ${d.nama_bulan}`, minggu: 'Performa 8 minggu', bulan: 'Performa 6 bulan' })[S.modePerforma];
  const opsiPerf = () => ({ labelUntung: 'Untung bersih', jarangLabel: S.modePerforma === 'hari' });
  S.keuBulan = d.bulan;
  const hari = ((dIni || d).rekap || []).find((r) => r.tanggal === S.info.hari_ini)
    || { tanggal: S.info.hari_ini, transaksi: 0, pendapatan: 0, untung: 0, pengeluaran: 0, tutup: null };
  const labelBulan = (d.bulan_list.find((b) => b.nilai === d.bulan) || {}).label || d.nama_bulan;
  let banding = `Belum ada data ${d.nama_bulan_lalu} untuk dibandingkan`;
  if (d.untung_bersih_lalu !== null) {
    const l = d.untung_bersih_lalu;
    const ch = l !== 0 ? Math.round(((d.untung_bersih - l) / Math.abs(l)) * 100) : 0;
    banding = `${ikonTren(ch >= 0)}${Math.abs(ch)}% dari ${d.nama_bulan_lalu}`;
  }
  const tutup = hari.tutup;
  const adaData = d.transaksi > 0 || d.pengeluaran.length > 0 || d.bulan === bulanIni;

  view.innerHTML = `
  ${kepalaApp({ judul: 'Keuangan', sub: 'Uang masuk, keluar, dan untung', kanan: `<button type="button" class="btn btn-kecil" data-unduh aria-haspopup="menu">${ikon('unduh', 18)}Unduh</button>` })}

  <div class="keu-grid">
    <div class="kolom">
      <section class="card kartu-isi kolom" style="gap:12px" aria-label="Rekap hari ini">
        <div class="antara" style="align-items:flex-start">
          <div class="kolom" style="gap:2px"><h2 class="judul-kartu">Rekap hari ini</h2><span class="muted-2" style="font-size:13px">${tanggalPanjang(S.info.hari_ini)}</span></div>
          <span class="badge ${tutup ? 'b-soft' : 'b-warn'}">${tutup ? 'Sudah ditutup' : 'Belum ditutup'}</span>
        </div>
        <div class="angka-grid">
          <div><span>Transaksi</span><strong class="num">${ribuan(hari.transaksi)}</strong></div>
          <div><span>Pendapatan</span><strong class="num">${rp(hari.pendapatan)}</strong></div>
          <div><span>Untung kotor</span><strong class="num">${rp(hari.untung)}</strong></div>
          <div><span>Pengeluaran</span><strong class="num">${rp(hari.pengeluaran)}</strong></div>
        </div>
        ${tutup
          ? `<div class="kotak-abu antara" style="padding:12px 14px">
              <span style="display:flex;gap:8px;align-items:center;font-weight: 700">${ikon(tutup.selisih === 0 ? 'cek' : 'awas', 18, 2.4)}${tutup.selisih === 0 ? 'Buku ditutup · kas cocok' : `Buku ditutup · selisih ${tutup.selisih > 0 ? '+' : '−'}${rp(Math.abs(tutup.selisih))}`}</span>
              <button type="button" class="btn-teks" data-tutupbuku="${hari.tanggal}">Ubah</button></div>`
          : `<button type="button" class="btn btn-hitam btn-besar" data-tutupbuku="${hari.tanggal}">Tutup buku hari ini</button>`}
      </section>

      <button type="button" class="btn btn-garis btn-besar pilih-bulan" data-pilihbulan aria-label="Pilih bulan laporan, sekarang ${esc(labelBulan)}">
        <span style="display:flex;align-items:center;gap:10px">${ikon('kalender', 20)}${esc(labelBulan)}</span>${svg('<path d="M6 9l6 6 6-6"/>', 20, 2.2)}
      </button>

      ${adaData ? `
      <section class="card kartu-ringkas" style="gap:4px">
        <span class="label-ringkas">Untung bersih ${esc(d.nama_bulan)}</span>
        <span class="angka-besar num">${rp(d.untung_bersih)}</span>
        <span class="muted-2">${banding}</span>
      </section>

      <section class="card kartu-isi kolom" style="gap:12px">
        <h2 class="judul-kartu">Rincian bulan ini</h2>
        <div class="daftar-baris">
          <div><span>Pendapatan <span class="muted-2">(${ribuan(d.transaksi)} transaksi)</span></span><strong class="num">${rp(d.pendapatan)}</strong></div>
          <div><span>Modal barang terjual</span><span class="num teks-bahaya" style="font-weight: 700">− ${rp(d.modal)}</span></div>
          <div><span>Biaya operasional</span><span class="num teks-bahaya" style="font-weight: 700">− ${rp(d.operasional)}</span></div>
          <div class="garis-tipis"></div>
          <div><strong>Untung bersih</strong><strong class="num" style="font-size:18px">${rp(d.untung_bersih)}</strong></div>
        </div>
      </section>` : `
      <div class="card kosong-kartu" role="status">
        ${ikon('kalender', 40, 1.8)}
        <strong style="font-size:17px">Belum ada data ${esc(labelBulan)}</strong>
        <span class="muted-2">Pilih bulan lain untuk melihat laporan.</span>
        <button type="button" class="btn btn-hitam" data-bulanini>Lihat ${esc(BULAN[Number(bulanIni.slice(5, 7)) - 1])} ${bulanIni.slice(0, 4)}</button>
      </div>`}
    </div>

    <div class="kolom">
      ${adaData ? `
      <section class="card kartu-isi kolom" style="gap:16px">
        <div class="antara" style="align-items:flex-start;flex-wrap:wrap;gap:10px">
          <div><h2 class="judul-kartu" data-judul-performa>${judulPerforma()}</h2>
            <div class="legenda" style="margin-top:10px"><span><i class="seri-p"></i>Pendapatan</span><span><i class="seri-u"></i>Untung bersih</span></div></div>
          <div class="seg kecil" role="group" aria-label="Rentang performa">
            ${[['hari', 'Harian'], ['minggu', 'Mingguan'], ['bulan', 'Bulanan']].map(([m, l]) => `<button type="button" data-performa="${m}" aria-pressed="${S.modePerforma === m}">${l}</button>`).join('')}
          </div>
        </div>
        <div data-grafik>${grafikPilihan(grafikPerf, opsiPerf())}</div>
        <div class="kotak-abu kolom" style="gap:4px;font-size:13px">
          <strong>Belanja stok bulan ini: ${rp(d.belanja_stok)}</strong>
          <span class="muted-2">Tidak dihitung lagi sebagai biaya, karena sudah masuk lewat modal barang terjual.</span>
        </div>
      </section>

      <section class="card kartu-isi kolom" style="gap:12px">
        <div class="antara"><h2 class="judul-kartu">Pengeluaran ${esc(d.nama_bulan)}</h2>${d.pengeluaran.length ? `<button type="button" class="btn-teks" data-rincian>Rincian (${d.pengeluaran.length})</button>` : ''}</div>
        ${d.per_kategori.length
          ? `<div class="daftar-baris">${d.per_kategori.map((p) => `<div><span class="muted-2">${esc(p.kategori)}</span><strong class="num">${rp(p.jumlah)}</strong></div>`).join('')}</div>`
          : '<p class="muted-2" style="margin:0">Belum ada pengeluaran yang dicatat.</p>'}
        <a href="#pengeluaran" class="btn btn-lembut">${ikon('tambah', 18, 2.4)}Catat pengeluaran</a>
      </section>` : ''}
    </div>
  </div>

  ${d.rekap.length ? `<section class="card rekap">
    <div class="rekap-kepala">
      <h2 class="judul-kartu">Rekap harian ${esc(d.nama_bulan)}</h2>
      <span class="muted-2">Tutup buku tiap malam, cocokkan uang di laci.</span>
    </div>
    <ul class="rekap-daftar">${d.rekap.map((r) => {
      const kosong = !r.transaksi && !r.pengeluaran;
      let status;
      if (r.tutup) {
        status = r.tutup.selisih === 0
          ? `<button type="button" class="rekap-status ok" data-tutupbuku="${r.tanggal}" aria-label="Cocok, ubah tutup buku ${esc(r.label)}">${ikon('cek', 12, 3)}Cocok</button>`
          : `<button type="button" class="rekap-status beda" data-tutupbuku="${r.tanggal}">Selisih ${r.tutup.selisih > 0 ? '+' : '−'}${rp(Math.abs(r.tutup.selisih))}</button>`;
      } else {
        status = `<button type="button" class="rekap-status buka" data-tutupbuku="${r.tanggal}">Tutup buku ${ikon('kanan', 12, 2.6)}</button>`;
      }
      const rincian = kosong ? 'Tidak ada transaksi'
        : [`${ribuan(r.transaksi)} transaksi`, `untung ${rp(r.untung)}`, r.pengeluaran ? `keluar ${rp(r.pengeluaran)}` : ''].filter(Boolean).join(' · ');
      return `<li class="${kosong ? 'sepi' : ''}">
        <div class="rekap-kiri">
          <span class="rekap-tgl">${esc(r.label)}${r.tanggal === S.info.hari_ini ? ' <span class="muted">· hari ini</span>' : ''}</span>
          <span class="rekap-rinci">${rincian}</span>
        </div>
        <div class="rekap-kanan">
          <span class="rekap-uang num">${kosong ? '—' : rp(r.pendapatan)}</span>
          ${status}
        </div>
      </li>`;
    }).join('')}</ul>
  </section>` : ''}`;

  if (sub === 'pengeluaran') history.replaceState(null, '', '#pengeluaran');
  gulirKeAktif(view);

  view.onclick = async (e) => {
    const pf = e.target.closest('[data-performa]');
    if (pf) {
      S.modePerforma = pf.dataset.performa;
      $$('[data-performa]', view).forEach((b) => b.setAttribute('aria-pressed', b === pf));
      $('[data-judul-performa]', view).textContent = judulPerforma();
      try {
        grafikPerf = S.modePerforma === 'bulan' ? d.grafik : (await api('performa', null, { bulan: d.bulan, mode: S.modePerforma })).grafik;
        $('[data-grafik]', view).innerHTML = grafikPilihan(grafikPerf, opsiPerf());
        gulirKeAktif(view);
      } catch (err) { toast(err.message, true); }
      return;
    }
    const un = e.target.closest('[data-unduh]');
    if (un) return menuPop(un, [
      [ikon('tabel', 18), 'Excel (.xlsx)', () => (location.href = `laporan.php?bulan=${d.bulan}&format=xlsx`)],
      [ikon('printer', 18), 'PDF (cetak / simpan)', () => window.open(`laporan.php?bulan=${d.bulan}&format=pdf`, '_blank')],
    ]);
    const tb = e.target.closest('[data-tutupbuku]');
    if (tb) return modalTutupBuku(tb.dataset.tutupbuku);
    if (e.target.closest('[data-rincian]')) return modalRincianPengeluaran(d);
    if (e.target.closest('[data-bulanini]')) { S.keuBulan = bulanIni; return render(); }
    if (e.target.closest('[data-pilihbulan]')) {
      const m = modal({
        judul: 'Pilih bulan',
        isi: `<div class="kolom" style="gap:8px" role="radiogroup" aria-label="Bulan">${d.bulan_list.map((b) => `<button type="button" class="pilihan pilihan-baris" role="radio" data-bln="${b.nilai}" aria-checked="${b.nilai === d.bulan}">
          <span>${esc(b.label)}</span>${b.nilai === bulanIni ? '<small>Bulan berjalan</small>' : ''}</button>`).join('')}</div>`,
      });
      m.el.addEventListener('click', (ev) => {
        const b = ev.target.closest('[data-bln]');
        if (!b) return;
        S.keuBulan = b.dataset.bln;
        m.tutup();
        render();
      });
    }
  };
}

function menuPop(tombol, pilihan) {
  $$('.popmenu').forEach((m) => m.remove());
  const r = tombol.getBoundingClientRect();
  const m = document.createElement('div');
  m.className = 'popmenu';
  m.setAttribute('role', 'menu');
  m.innerHTML = pilihan.map(([ik, l], i) => `<button type="button" role="menuitem" data-i="${i}">${ik}${esc(l)}</button>`).join('');
  document.body.appendChild(m);
  const lebar = m.offsetWidth;
  m.style.top = r.bottom + window.scrollY + 6 + 'px';
  m.style.left = Math.max(8, Math.min(r.right + window.scrollX - lebar, window.innerWidth - lebar - 8)) + 'px';
  const tutup = (e) => {
    if (e && m.contains(e.target)) return;
    m.remove();
    document.removeEventListener('mousedown', tutup);
  };
  m.addEventListener('click', (e) => {
    const b = e.target.closest('[data-i]');
    if (!b) return;
    m.remove();
    document.removeEventListener('mousedown', tutup);
    pilihan[Number(b.dataset.i)][2]();
  });
  setTimeout(() => document.addEventListener('mousedown', tutup), 0);
  $('button', m).focus();
}

async function modalTutupBuku(tanggal) {
  let d;
  try { d = await api('kas_hari', null, { tanggal }); } catch (e) { return toast(e.message, true); }
  modal({
    judul: 'Tutup buku · ' + tanggalPanjang(tanggal),
    isi: `<div class="daftar-baris kotak-abu">
        <div><span class="muted">Penjualan tunai (kas sistem)</span><strong class="num">${rp(d.tunai)}</strong></div>
        <div><span class="muted">QRIS / transfer (tidak di laci)</span><span class="num">${rp(d.qris)}</span></div>
      </div>
      <label class="label">Uang tunai fisik dari penjualan hari itu
        <span class="ket">Hitung uang di laci, lalu kurangi uang modal/kembalian awal yang memang sudah ada sebelum toko buka.</span>
        <input class="field input-uang" data-fisik placeholder="Rp 0" value="${d.tutup ? nilaiUang(d.tutup.kas_fisik) : ''}"></label>
      <div class="kembalian" data-hasil></div>`,
    kaki: `<button type="button" class="btn" data-tutup>Batal</button><button type="button" class="btn btn-hitam" data-ok>Simpan tutup buku</button>`,
    onBuka: (m) => {
      const inp = $('[data-fisik]', m.el);
      const hasil = $('[data-hasil]', m.el);
      const upd = (v) => {
        if (!inp.value) { hasil.className = 'kembalian'; hasil.innerHTML = '<span class="muted">Isi uang fisik untuk melihat selisih</span>'; return; }
        const s = v - d.tunai;
        hasil.className = 'kembalian' + (s !== 0 ? ' kurang' : '');
        hasil.innerHTML = s === 0 ? `<span style="font-weight: 700">Cocok</span><strong>${ikon('cek', 20, 2.5)}</strong>`
          : `<span style="font-weight: 700">Selisih (${s > 0 ? 'lebih' : 'kurang'})</span><span class="num" style="font-size:20px;font-weight: 700">${s > 0 ? '+' : '−'}${rp(Math.abs(s))}</span>`;
      };
      pasangUang(inp, upd);
      upd(angka(inp.value));
      const ok = async () => {
        if (!inp.value) return toast('Isi uang fisik dulu', true);
        try {
          const r = await api('tutup_buku', { tanggal, kas_fisik: angka(inp.value) });
          m.tutup();
          toast(r.selisih === 0 ? 'Buku ditutup · kas cocok' : `Buku ditutup · selisih ${rp(r.selisih)}`);
          render();
        } catch (e) { toast(e.message, true); }
      };
      $('[data-ok]', m.el).addEventListener('click', ok);
      inp.addEventListener('keydown', (e) => e.key === 'Enter' && ok());
    },
  });
}

function modalRincianPengeluaran(d) {
  const m = modal({
    judul: `Pengeluaran ${d.nama_bulan}`,
    lebar: true,
    isi: `<div class="tabel-wrap" style="margin:0 -8px"><table class="t kartu-hp"><thead><tr><th>Tanggal</th><th>Kategori</th><th>Catatan</th><th class="kanan">Jumlah</th><th><span class="sr">Hapus</span></th></tr></thead>
      <tbody>${d.pengeluaran.map((p) => `<tr><td class="num" data-label="Tanggal">${esc(p.tanggal.slice(8, 10) + '/' + p.tanggal.slice(5, 7))}</td><td class="utama" style="font-weight:700">${esc(p.kategori)}</td><td class="muted pecah" data-label="Catatan">${esc(p.catatan || '—')}</td>
        <td class="kanan num" style="font-weight:700" data-label="Jumlah">${rp(p.jumlah)}</td>
        <td class="aksi-hp"><button type="button" class="btn btn-kecil btn-ikon" style="width:36px" data-hapus="${p.id}" aria-label="Hapus pengeluaran ${esc(p.kategori)} ${rp(p.jumlah)}">${ikon('hapus', 16)}</button></td></tr>`).join('')}</tbody></table></div>`,
  });
  m.el.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-hapus]');
    if (!b) return;
    const r = await konfirmasiHapus({
      judul: 'Hapus pengeluaran?',
      pesan: 'Catatan pengeluaran ini akan dihapus dan untung bersih dihitung ulang.',
      jalankan: (kode) => api('hapus_pengeluaran', { id: Number(b.dataset.hapus), kode }),
    });
    if (!r) return;
    b.closest('tr').remove();
    toast('Pengeluaran dihapus');
    render();
  });
}

// ---------- Halaman: Produk & Stok ----------
async function halamanProduk(view, sub) {
  const d = await api('produk');
  // Filter di halaman Produk sudah dihapus: selalu tampilkan semua barang.
  S.produkFilter = 'semua';
  if (sub === 'menipis') history.replaceState(null, '', '#produk');
  const r = d.ringkasan;

  view.innerHTML = `
  ${kepalaApp({ judul: 'Produk &amp; stok', sub: 'Stok terpantau, jualan tetap lancar' })}

  <div class="produk-atas">
    <section class="card kartu-ringkas" style="gap:6px" aria-label="Ringkasan stok">
      <span class="label-ringkas">Nilai stok (harga beli)</span>
      <span class="angka-besar num">${rp(r.nilai_stok)}</span>
      <div class="chips-info">
        <span class="badge b-soft">${ribuan(r.jenis)} jenis barang</span>
        ${TAMPIL_MENIPIS ? `<span class="badge b-warn">${ribuan(r.perlu_belanja)} stok menipis</span>` : ''}
      </div>
    </section>
    <div class="kolom" style="gap:10px">
      <button type="button" class="btn btn-hitam btn-besar" data-tambah>${ikon('tambah', 20, 2.4)}Tambah barang</button>
      <div class="pilih-grid" style="--kol:2;gap:10px">
        <button type="button" class="btn btn-garis" style="min-height:48px" data-opname>Stok opname</button>
        <button type="button" class="btn btn-garis" style="min-height:48px" data-belanja>Catat belanja stok</button>
      </div>
    </div>
  </div>

  <div class="kolom" style="gap:12px">
    <label class="cari cari-besar">${ikon('cari', 18)}<input type="search" data-cari aria-label="Cari barang" placeholder="Cari barang atau barcode" value="${esc(S.produkCari)}"></label>
  </div>

  <div class="antara"><h2 class="judul-kartu">Daftar barang</h2><span class="muted-2" style="font-size:13px" data-jumlah></span></div>
  <div data-tabel></div>`;

  const gambarTabel = () => {
    $$('[data-f]', view).forEach((b) => b.setAttribute('aria-pressed', b.dataset.f === S.produkFilter));
    const q = S.produkCari.trim().toLowerCase();
    const daftar = d.produk.filter((p) => {
      if (q && !(p.nama.toLowerCase().includes(q) || (p.barcode || '').includes(q))) return false;
      if (S.produkFilter === 'semua') return true;
      if (S.produkFilter === 'menipis') return !p.is_jasa && p.stok <= BATAS_MENIPIS;
      return String(p.kategori_id) === S.produkFilter;
    });
    $('[data-jumlah]', view).textContent = `${ribuan(daftar.length)} ditampilkan`;
    $('[data-tabel]', view).innerHTML = daftar.length ? `<ul class="daftar-produk">${daftar.map((p) => {
      const u = p.harga_jual - p.harga_beli;
      const pc = p.harga_beli ? Math.round((u / p.harga_beli) * 100) : 100;
      const habis = !p.is_jasa && p.stok <= 0;
      const tipis = !p.is_jasa && !habis && p.stok <= BATAS_MENIPIS;
      const kelasStok = habis ? 'b-bahaya' : tipis && TAMPIL_MENIPIS ? 'b-warn' : 'b-soft';
      return `<li class="card kartu-produk">
        <div class="kp-atas">
          <span class="thumb">${ikonKasir(p)}</span>
          <div class="kolom" style="gap:2px;min-width:0">
            <span class="kp-nama">${esc(p.nama)}</span>
            <span class="muted-2" style="font-size:13px">${esc(p.kategori || 'Tanpa kategori')}</span>
          </div>
        </div>
        <div class="kp-harga">
          <div><span>Harga beli</span><strong class="num">${rp(p.harga_beli)}</strong></div>
          <div><span>Harga jual</span><strong class="num">${p.harga_jual > 0 ? rp(p.harga_jual) : '—'}</strong></div>
          <div><span>Untung</span><strong class="num${u < 0 ? ' teks-bahaya' : ''}">${pc}%</strong></div>
        </div>
        <div class="kp-bawah">
          ${p.is_jasa ? '<span class="badge b-soft">Jasa · tanpa stok</span>'
            : `<span class="badge ${kelasStok}">${habis ? ikon('awas', 14, 2.4) + 'Stok habis' : `${tipis && TAMPIL_MENIPIS ? ikon('awas', 14, 2.4) : ''}Stok ${ribuan(p.stok)} ${esc(p.satuan)}`}</span>`}
          <span style="margin-left:auto"></span>
          ${habis ? `<button type="button" class="btn btn-kecil btn-hitam" data-belanja="${p.id}">Belanja</button>` : ''}
          <button type="button" class="btn btn-kecil" data-menu="${p.id}" aria-label="Ubah stok atau data ${esc(p.nama)}" aria-haspopup="menu">Ubah stok</button>
        </div>
      </li>`;
    }).join('')}</ul>`
      : `<div class="card kosong-kartu" role="status">
          ${ikon('cari', 40, 1.8)}
          <strong style="font-size:17px">${S.produkFilter === 'menipis' && !q ? 'Tidak ada stok yang menipis' : 'Tidak ada barang yang cocok'}</strong>
          <span class="muted-2">Ubah kata pencarian atau filter, atau tambahkan barang baru.</span>
          <button type="button" class="btn btn-hitam" data-tambah>Tambah barang</button>
        </div>`;
  };
  gambarTabel();

  const cari = $('[data-cari]', view);
  cari.addEventListener('input', () => { S.produkCari = cari.value; gambarTabel(); });

  const muatUlang = async () => { await segarkanInfo(); render(); };
  view.onclick = (e) => {
    const f = e.target.closest('[data-f]');
    if (f) { S.produkFilter = f.dataset.f; return gambarTabel(); }
    if (e.target.closest('[data-tambah]')) return modalProduk(null, muatUlang);
    if (e.target.closest('[data-opname]')) return modalOpname(d.produk, muatUlang);
    const bl = e.target.closest('[data-belanja]');
    if (bl) return modalBelanja(d.produk, Number(bl.dataset.belanja) || null, muatUlang);
    const mn = e.target.closest('[data-menu]');
    if (mn) {
      const p = d.produk.find((x) => x.id === Number(mn.dataset.menu));
      const pil = [];
      if (!p.is_jasa) pil.push([ikon('tabel', 18), 'Ubah stok', () => modalOpname([p], muatUlang)]);
      pil.push([ikon('edit', 18), 'Ubah barang', () => modalProduk(p, muatUlang)]);
      if (!p.is_jasa) pil.push([ikon('tas', 18), 'Catat belanja stok', () => modalBelanja(d.produk, p.id, muatUlang)]);
      pil.push([ikon('hapus', 18), 'Hapus barang', async () => {
        const r = await konfirmasiHapus({
          judul: `Hapus "${p.nama}"?`,
          pesan: 'Barang tidak akan muncul lagi di kasir dan daftar stok. Riwayat penjualannya tetap tersimpan di laporan.',
          tombol: 'Hapus barang',
          jalankan: (kode) => api('hapus_produk', { id: p.id, kode }),
        });
        if (r) { toast('Barang dihapus'); muatUlang(); }
      }]);
      return menuPop(mn, pil);
    }
  };
}

// Satuan umum untuk toko ATK (tetap bisa diketik bebas di kolom satuan)
const SATUAN_ATK = ['pcs', 'buah', 'lbr', 'rim', 'pak', 'box', 'dus', 'lusin', 'kodi', 'gross', 'set', 'pasang', 'buku', 'bendel', 'batang', 'botol', 'tube', 'roll', 'meter'];

function modalProduk(p, selesai) {
  const baru = !p;
  p = p || { nama: '', kategori_id: S.info.kategori[0]?.id, satuan: 'pcs', harga_beli: 0, harga_jual: 0, stok: 0, stok_min: 5, is_jasa: 0, barcode: '', foto: null };
  let foto = p.foto || null;
  let fotoBaru;
  modal({
    judul: baru ? 'Tambah barang' : 'Ubah barang',
    lebar: true,
    isi: `<form class="kolom" data-fp style="gap:14px" autocomplete="off">
      <div class="foto-pilih">
        <span class="thumb" data-prev></span>
        <div class="kolom" style="gap:6px">
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <label class="btn btn-kecil" style="cursor:pointer">${ikon('kamera', 16)}Pilih foto<input type="file" accept="image/*" data-file class="sr"></label>
            <button type="button" class="btn btn-kecil" data-carifoto>${ikon('cari', 16)}Cari foto di Google</button>
            <button type="button" class="btn btn-kecil" data-hapusfoto>Pakai ilustrasi</button>
          </div>
          <span class="muted" style="font-size:12px">Cari foto di Google, simpan gambarnya, lalu pilih lewat “Pilih foto”. Boleh kosong — otomatis pakai ikon.</span>
        </div>
      </div>
      <label class="label">Nama barang<input class="field" name="nama" required maxlength="120" value="${esc(p.nama)}" placeholder="Mis. Buku tulis 58 lembar"></label>
      <div class="grid2">
        <label class="label">Kategori<select class="field" name="kategori_id">${S.info.kategori.map((k) => `<option value="${k.id}"${k.id === p.kategori_id ? ' selected' : ''}>${esc(k.nama)}</option>`).join('')}<option value="">Tanpa kategori</option></select></label>
        <label class="label">Satuan <span class="ket">Pilih di bawah atau ketik sendiri</span><input class="field" name="satuan" list="satuan-list" maxlength="20" value="${esc(p.satuan)}" placeholder="pcs">
          <datalist id="satuan-list">${SATUAN_ATK.map((s) => `<option>${s}</option>`).join('')}</datalist></label>
      </div>
      <div class="chips" data-satuanpilih style="flex-wrap:wrap;margin:0;padding:0;overflow:visible" role="group" aria-label="Pilihan satuan">${SATUAN_ATK.map((s) => `<button type="button" class="chip" data-satuan="${s}" aria-pressed="${s === p.satuan}">${s}</button>`).join('')}</div>
      <label style="display:flex;gap:10px;align-items:center;min-height:44px;font-weight: 700"><input type="checkbox" name="is_jasa" class="centang"${p.is_jasa ? ' checked' : ''}>Barang jasa (fotokopi, print, laminating) — tanpa stok</label>
      <div class="grid2">
        <label class="label">Harga beli / modal<input class="field" name="harga_beli" value="${nilaiUang(p.harga_beli)}" placeholder="Rp 0"></label>
        <label class="label">Harga jual<input class="field" name="harga_jual" value="${nilaiUang(p.harga_jual)}" placeholder="Rp 0" required></label>
      </div>
      <div class="kembalian" data-untung style="padding:12px 16px"></div>
      <div class="kolom" data-kemasanbox style="gap:12px;border:1px dashed var(--putus);border-radius:16px;padding:14px">
        <label style="display:flex;gap:10px;align-items:center;min-height:40px;font-weight: 700"><input type="checkbox" class="centang" data-adakemasan${punyaKemasan(p) ? ' checked' : ''}><span>Dibeli per kemasan, dijual eceran per <span data-nmkecil></span> <span class="ket muted" style="font-weight:400">— mis. beli 1 pak isi 8, jual per pcs</span></span></label>
        <div class="kolom" data-kemasanisi style="gap:12px">
          <div class="chips" data-kemasanpilih style="flex-wrap:wrap;margin:0;padding:0;overflow:visible" role="group" aria-label="Pilihan kemasan">${['pak', 'box', 'dus', 'lusin', 'rim', 'kodi', 'gross', 'set'].map((s) => `<button type="button" class="chip" data-kemasan="${s}">${s}</button>`).join('')}</div>
          <div class="grid2">
            <label class="label">Nama kemasan<input class="field" name="satuan_besar" maxlength="20" value="${esc(p.satuan_besar || 'pak')}" placeholder="pak"></label>
            <label class="label"><span>Isi 1 <span data-nmkemasan></span> = berapa <span data-nmkecil></span>?</span><input class="field" type="number" min="2" inputmode="numeric" name="isi_besar" value="${p.isi_besar > 1 ? p.isi_besar : ''}" placeholder="mis. 8"></label>
          </div>
          <div class="grid2">
            <label class="label"><span>Harga beli per <span data-nmkemasan></span> <span class="ket">modal per <span data-nmkecil></span> dihitung otomatis</span></span><input class="field" name="harga_beli_besar" value="${punyaKemasan(p) ? nilaiUang(p.harga_beli * p.isi_besar) : ''}" placeholder="Rp 0"></label>
            <label class="label"><span>Stok dalam <span data-nmkemasan></span> <span class="ket">opsional, mengisi stok otomatis</span></span><input class="field" type="number" min="0" inputmode="numeric" name="stok_besar" placeholder="mis. 5"></label>
          </div>
          <div class="kembalian" data-infokemasan style="padding:12px 16px"></div>
          <label style="display:flex;gap:10px;align-items:center;min-height:40px;font-weight: 700"><input type="checkbox" class="centang" data-jualkemasan${p.harga_jual_besar > 0 ? ' checked' : ''}><span>Juga dijual utuh per <span data-nmkemasan></span> di kasir</span></label>
          <label class="label" data-jualkemasanbox><span>Harga jual per <span data-nmkemasan></span> <span class="ket" data-saranbesar></span></span><input class="field" name="harga_jual_besar" value="${nilaiUang(p.harga_jual_besar)}" placeholder="Rp 0"></label>
        </div>
      </div>
      <div class="kolom" data-stokbox>
        <label class="label"><span>${baru ? 'Stok awal' : 'Stok sekarang'} <span class="ket">dalam <span data-nmkecil></span></span></span><input class="field" type="number" inputmode="numeric" name="stok" value="${p.stok}"></label>
        <input type="hidden" name="stok_min" value="${p.stok_min}">
      </div>
      <label class="label">Barcode <span class="ket">Boleh kosong. Klik kolom lalu scan.</span><input class="field" name="barcode" maxlength="64" value="${esc(p.barcode || '')}" placeholder="—"></label>
    </form>`,
    kaki: `<button type="button" class="btn" data-tutup>Batal</button><button type="button" class="btn btn-hitam" data-ok>${baru ? 'Tambah barang' : 'Simpan perubahan'}</button>`,
    onBuka: (m) => {
      const f = $('[data-fp]', m.el);
      // Modal per satuan yang tepat (boleh desimal, mis. 916,67). Layar menampilkan rupiah bulat;
      // nilai tepat dipakai selama angka di layar tidak diubah manual.
      let beliTepat = p.harga_beli || 0;
      pasangUang(f.harga_beli, upd);
      pasangUang(f.harga_jual, upd);
      pasangKalkulator(f.harga_beli, { mode: 'beli', satuan: () => f.satuan.value });
      pasangKalkulator(f.harga_jual, { mode: 'jual', beli: () => angka(f.harga_beli.value), satuan: () => f.satuan.value });
      pasangSaranJual(f.harga_beli, f.harga_jual, { satuan: () => f.satuan.value });
      function prev() {
        $('[data-prev]', m.el).innerHTML = gambarBarang({ nama: f.nama.value, kategori: f.kategori_id.selectedOptions[0]?.textContent, foto: fotoBaru || foto });
        $('[data-hapusfoto]', m.el).style.display = fotoBaru || foto ? '' : 'none';
      }
      function upd() {
        const b = angka(f.harga_beli.value), j = angka(f.harga_jual.value);
        const u = j - b;
        $('[data-untung]', m.el).innerHTML = j ? `<span class="muted">Untung per ${esc(f.satuan.value || 'pcs')}</span><strong class="num">${rp(u)}${b ? ` · ${Math.round((u / b) * 100)}%` : ''}</strong>` : '<span class="muted">Isi harga untuk melihat untung per barang</span>';
        $('[data-stokbox]', m.el).style.display = f.is_jasa.checked ? 'none' : '';
        // Kemasan (mis. 1 pak = 8 pcs)
        const kecil = f.satuan.value.trim() || 'pcs';
        const kem = f.satuan_besar.value.trim() || 'kemasan';
        const ada = $('[data-adakemasan]', m.el).checked;
        $('[data-kemasanbox]', m.el).style.display = f.is_jasa.checked ? 'none' : '';
        $('[data-kemasanisi]', m.el).style.display = ada ? '' : 'none';
        $$('[data-nmkecil]', m.el).forEach((x) => { x.textContent = kecil; });
        $$('[data-nmkemasan]', m.el).forEach((x) => { x.textContent = kem; });
        $$('[data-kemasan]', m.el).forEach((x) => x.setAttribute('aria-pressed', x.dataset.kemasan === f.satuan_besar.value.trim()));
        const isi = parseInt(f.isi_besar.value, 10) || 0;
        const jualKem = $('[data-jualkemasan]', m.el).checked;
        $('[data-jualkemasanbox]', m.el).style.display = jualKem ? '' : 'none';
        $('[data-saranbesar]', m.el).textContent = isi > 1 && j ? `Kosongkan = ${rp(j * isi)} (${isi} × ${rp(j)})` : '';
        f.harga_jual_besar.placeholder = isi > 1 && j ? rp(j * isi) : 'Rp 0';
        const sb = parseInt(f.stok_besar.value, 10);
        $('[data-infokemasan]', m.el).innerHTML = isi > 1
          ? `<span class="muted">1 ${esc(kem)} = ${isi} ${esc(kecil)} · modal ${rp(b)}/${esc(kecil)}${j ? ` · bila habis diecer: ${rp(j * isi)} per ${esc(kem)}` : ''}${sb >= 0 && f.stok_besar.value !== '' ? ` · stok ${ribuan(sb)} ${esc(kem)} = ${ribuan(sb * isi)} ${esc(kecil)}` : ''}</span><strong class="num">${j ? `Untung ${rp((j - b) * isi)}/${esc(kem)}` : ''}</strong>`
          : `<span class="muted">Isi berapa ${esc(kecil)} dalam 1 ${esc(kem)}. Stok dihitung per ${esc(kecil)}, jadi 1 ${esc(kem)} bisa dipecah dan dijual eceran.</span>`;
      }
      // Harga beli per pak → modal per pcs; stok dalam pak → stok pcs
      const dariBeliKemasan = () => {
        const isi = parseInt(f.isi_besar.value, 10) || 0;
        const hb = angka(f.harga_beli_besar.value);
        if (isi > 1 && hb) { beliTepat = hb / isi; f.harga_beli.value = nilaiUang(Math.round(beliTepat)); f.harga_beli.dispatchEvent(new Event('input', { bubbles: true })); }
      };
      const dariStokKemasan = () => {
        const isi = parseInt(f.isi_besar.value, 10) || 0;
        if (isi > 1 && f.stok_besar.value !== '') f.stok.value = (parseInt(f.stok_besar.value, 10) || 0) * isi;
      };
      f.nama.addEventListener('input', prev);
      f.kategori_id.addEventListener('change', () => {
        prev();
        if (/jasa/i.test(f.kategori_id.selectedOptions[0]?.textContent || '')) { f.is_jasa.checked = true; upd(); }
      });
      f.is_jasa.addEventListener('change', upd);
      const tandaiSatuan = () => $$('[data-satuan]', m.el).forEach((b) => b.setAttribute('aria-pressed', b.dataset.satuan === f.satuan.value.trim()));
      f.satuan.addEventListener('input', () => { upd(); tandaiSatuan(); });
      $('[data-satuanpilih]', m.el).addEventListener('click', (e) => {
        const b = e.target.closest('[data-satuan]');
        if (!b) return;
        f.satuan.value = b.dataset.satuan;
        tandaiSatuan();
        upd();
      });
      pasangUang(f.harga_jual_besar, upd);
      pasangUang(f.harga_beli_besar, () => { dariBeliKemasan(); upd(); });
      f.stok_besar.addEventListener('input', () => { dariStokKemasan(); upd(); });
      f.satuan_besar.addEventListener('input', upd);
      f.isi_besar.addEventListener('input', () => { dariBeliKemasan(); dariStokKemasan(); upd(); });
      $('[data-jualkemasan]', m.el).addEventListener('change', (e) => { upd(); if (e.target.checked) f.harga_jual_besar.focus(); });
      $('[data-adakemasan]', m.el).addEventListener('change', (e) => { upd(); if (e.target.checked) f.isi_besar.focus(); });
      $('[data-kemasanpilih]', m.el).addEventListener('click', (e) => {
        const b = e.target.closest('[data-kemasan]');
        if (!b) return;
        f.satuan_besar.value = b.dataset.kemasan;
        upd();
      });
      upd();
      f.barcode.addEventListener('keydown', (e) => e.key === 'Enter' && e.preventDefault());
      $('[data-file]', m.el).addEventListener('change', async (e) => {
        try { fotoBaru = await bacaFoto(e.target.files[0]); prev(); } catch (err) { toast(err.message, true); }
      });
      $('[data-hapusfoto]', m.el).addEventListener('click', () => { fotoBaru = ''; foto = null; prev(); });
      $('[data-carifoto]', m.el).addEventListener('click', () => {
        const nama = $('[data-fp]', m.el).nama.value.trim();
        if (!nama) return toast('Isi nama barang dulu', true);
        window.open('https://www.google.com/search?tbm=isch&q=' + encodeURIComponent(nama), '_blank', 'noopener');
      });
      prev();
      upd();
      $('[data-ok]', m.el).addEventListener('click', async () => {
        if (!f.nama.value.trim()) return toast('Isi nama barang', true);
        if (!angka(f.harga_jual.value)) return toast('Isi harga jual', true);
        const data = {
          id: p.id || 0, nama: f.nama.value, kategori_id: f.kategori_id.value, satuan: f.satuan.value,
          harga_beli: Math.round(beliTepat) === angka(f.harga_beli.value) ? beliTepat : angka(f.harga_beli.value), harga_jual: angka(f.harga_jual.value),
          stok: parseInt(f.stok.value, 10) || 0, stok_min: parseInt(f.stok_min.value, 10) || 0,
          is_jasa: f.is_jasa.checked ? 1 : 0, barcode: f.barcode.value,
        };
        if ($('[data-adakemasan]', m.el).checked && !f.is_jasa.checked) {
          const isi = parseInt(f.isi_besar.value, 10) || 0;
          if (isi < 2) { f.isi_besar.focus(); return toast(`Isi 1 ${f.satuan_besar.value || 'kemasan'} minimal 2`, true); }
          const jualKem = $('[data-jualkemasan]', m.el).checked;
          Object.assign(data, {
            satuan_besar: f.satuan_besar.value.trim() || 'pak', isi_besar: isi,
            // 0 = tidak dijual utuh per kemasan (hanya eceran)
            harga_jual_besar: jualKem ? angka(f.harga_jual_besar.value) || data.harga_jual * isi : 0,
          });
        }
        if (fotoBaru !== undefined) data.foto = fotoBaru;
        try {
          await api('simpan_produk', data);
          m.tutup();
          toast(baru ? 'Barang ditambahkan' : 'Perubahan disimpan');
          selesai && selesai();
        } catch (err) { toast(err.message, true); }
      });
    },
  });
}

// Stok opname: isi hasil hitung fisik semua barang sekaligus
function modalOpname(produk, selesai) {
  const fisik = produk.filter((p) => !p.is_jasa);
  if (!fisik.length) return toast('Belum ada barang yang punya stok', true);
  modal({
    judul: 'Stok opname',
    lebar: true,
    isi: `<p class="muted" style="margin:0;font-size:13px;line-height:1.6">Hitung barang di rak/gudang, lalu isi jumlahnya. Tekan Enter untuk pindah ke barang berikutnya.</p>
      <label class="cari">${ikon('cari', 16)}<input type="search" data-saring placeholder="Cari barang…" aria-label="Cari barang"></label>
      <div class="kolom" style="gap:0" data-daftar>${fisik.map((p) => `
        <label class="opname-baris" data-nama="${esc(p.nama.toLowerCase())}">
          <span class="thumb">${gambarBarang(p)}</span>
          <span style="flex:1;min-width:0"><span style="display:block;font-weight: 700">${esc(p.nama)}</span><span class="muted" style="font-size:12px">Sebelumnya ${ribuan(p.stok)} ${esc(p.satuan)}</span></span>
          <input class="field num" type="number" min="0" inputmode="numeric" data-id="${p.id}" data-awal="${p.stok}" value="${p.stok || ''}" placeholder="0" aria-label="Stok ${esc(p.nama)}" style="width:96px;text-align:right;font-weight:700">
          <span class="muted" style="width:40px;font-size:12px">${esc(p.satuan)}</span>
        </label>`).join('')}</div>
      <div class="kembalian" data-ringkas></div>`,
    kaki: `<button type="button" class="btn" data-tutup>Batal</button><button type="button" class="btn btn-hitam" data-ok>Simpan stok</button>`,
    onBuka: (m) => {
      const inputs = $$('[data-id]', m.el);
      const upd = () => {
        const terisi = inputs.filter((i) => i.value !== '').length;
        const berubah = inputs.filter((i) => (parseInt(i.value, 10) || 0) !== Number(i.dataset.awal)).length;
        $('[data-ringkas]', m.el).innerHTML = `<span class="muted">${terisi} dari ${inputs.length} barang terisi</span><strong>${berubah} berubah</strong>`;
      };
      inputs.forEach((inp, i) => {
        inp.addEventListener('input', upd);
        inp.addEventListener('focus', () => inp.select());
        inp.addEventListener('keydown', (e) => {
          if (e.key !== 'Enter') return;
          e.preventDefault();
          const lanjut = inputs.slice(i + 1).find((x) => x.closest('.opname-baris').style.display !== 'none');
          if (lanjut) lanjut.focus(); else $('[data-ok]', m.el).focus();
        });
      });
      $('[data-saring]', m.el).addEventListener('input', (e) => {
        const q = e.target.value.trim().toLowerCase();
        $$('.opname-baris', m.el).forEach((b) => (b.style.display = !q || b.dataset.nama.includes(q) ? '' : 'none'));
      });
      upd();
      setTimeout(() => inputs[0].focus(), 40);
      $('[data-ok]', m.el).addEventListener('click', async () => {
        const items = inputs.filter((i) => (parseInt(i.value, 10) || 0) !== Number(i.dataset.awal)).map((i) => ({ id: Number(i.dataset.id), stok: parseInt(i.value, 10) || 0 }));
        if (!items.length) { m.tutup(); return toast('Tidak ada stok yang berubah'); }
        try {
          const r = await api('stok_opname', { items });
          m.tutup();
          toast(`Stok ${r.diubah} barang disimpan`);
          selesai && selesai();
        } catch (err) { toast(err.message, true); }
      });
    },
  });
}

function modalBelanja(produk, pilihId, selesai) {
  const fisik = produk.filter((p) => !p.is_jasa);
  if (!fisik.length) return toast('Belum ada barang yang punya stok', true);
  modal({
    judul: 'Catat belanja stok',
    isi: `<label class="label">Barang<select class="field" data-pid>${fisik.map((p) => `<option value="${p.id}"${p.id === pilihId ? ' selected' : ''}>${esc(p.nama)} (stok ${ribuan(p.stok)})</option>`).join('')}</select></label>
      <div class="kolom" data-belibox style="gap:8px"><span style="font-size:13px;font-weight: 700">Beli per</span>
        <div class="seg" role="group" aria-label="Beli per" style="display:grid;grid-template-columns:1fr 1fr"><button type="button" data-per="0"></button><button type="button" data-per="1"></button></div></div>
      <div class="grid2">
        <label class="label"><span>Jumlah dibeli <span class="ket" data-satqty></span></span><input class="field" type="number" min="1" inputmode="numeric" data-qty placeholder="0"></label>
        <label class="label"><span>Harga beli baru <span class="ket" data-satharga>per satuan</span></span><input class="field" data-harga placeholder="Rp 0"></label>
      </div>
      <label class="label"><span>Harga jual <span class="ket" data-satjual>Ubah bila ikut naik/turun</span></span><input class="field" data-jual placeholder="Rp 0"></label>
      <div class="kembalian" data-ringkas></div>
      <div class="muted" style="font-size:12px">Stok bertambah otomatis dan belanja tercatat sebagai pengeluaran modal (terlihat di Keuangan).</div>`,
    kaki: `<button type="button" class="btn" data-tutup>Batal</button><button type="button" class="btn btn-hitam" data-ok>Simpan belanja</button>`,
    onBuka: (m) => {
      const sel = $('[data-pid]', m.el), qty = $('[data-qty]', m.el), harga = $('[data-harga]', m.el), jual = $('[data-jual]', m.el);
      let perBesar = false; // true = jumlah & harga beli per kemasan (mis. per pak)
      const barang = () => fisik.find((x) => x.id === Number(sel.value));
      const isiKemasan = () => (perBesar ? barang().isi_besar : 1);
      const beliPerKecil = () => angka(harga.value) / isiKemasan(); // boleh desimal; tampil dibulatkan oleh rp()
      const label = () => {
        const p = barang();
        const ada = punyaKemasan(p);
        if (!ada) perBesar = false;
        $('[data-belibox]', m.el).style.display = ada ? '' : 'none';
        if (ada) {
          $('[data-per="0"]', m.el).textContent = p.satuan;
          $('[data-per="1"]', m.el).textContent = `${p.satuan_besar} (isi ${p.isi_besar})`;
          $$('[data-per]', m.el).forEach((b) => b.setAttribute('aria-pressed', (b.dataset.per === '1') === perBesar));
        }
        const sat = perBesar ? p.satuan_besar : p.satuan;
        $('[data-satqty]', m.el).textContent = `(${sat})`;
        $('[data-satharga]', m.el).textContent = `per ${sat}`;
        $('[data-satjual]', m.el).textContent = `per ${p.satuan} · ubah bila ikut naik/turun`;
      };
      const isi = () => {
        const p = barang();
        label();
        harga.value = nilaiUang(p.harga_beli * isiKemasan());
        jual.value = nilaiUang(p.harga_jual);
        upd();
      };
      const upd = () => {
        const p = barang();
        const n = parseInt(qty.value, 10) || 0;
        const q = n * isiKemasan();
        $('[data-ringkas]', m.el).innerHTML = `<span class="muted">Total belanja · +${ribuan(q)} ${esc(p.satuan)} → stok jadi ${ribuan(p.stok + q)} ${esc(p.satuan)}${perBesar ? ` · modal ${rp(beliPerKecil())}/${esc(p.satuan)}` : ''}</span><strong class="num">${rp(n * angka(harga.value))}</strong>`;
      };
      pasangUang(harga, upd);
      pasangUang(jual);
      const satuanPilih = () => barang()?.satuan || 'pcs';
      pasangKalkulator(harga, { mode: 'beli', satuan: () => (perBesar ? barang().satuan_besar : satuanPilih()) });
      pasangKalkulator(jual, { mode: 'jual', beli: beliPerKecil, satuan: satuanPilih });
      const saranBelanja = pasangSaranJual(harga, jual, { satuan: satuanPilih, beli: beliPerKecil, setelah: jual.closest('label') });
      $('[data-belibox]', m.el).addEventListener('click', (e) => {
        const b = e.target.closest('[data-per]');
        if (!b || (b.dataset.per === '1') === perBesar) return;
        const hKecil = beliPerKecil();
        perBesar = b.dataset.per === '1';
        if (hKecil) harga.value = nilaiUang(hKecil * isiKemasan());
        label();
        upd();
        saranBelanja();
      });
      sel.addEventListener('change', () => setTimeout(saranBelanja, 0));
      sel.addEventListener('change', isi);
      qty.addEventListener('input', upd);
      isi();
      setTimeout(() => qty.focus(), 40);
      $('[data-ok]', m.el).addEventListener('click', async () => {
        const p = fisik.find((x) => x.id === Number(sel.value));
        try {
          const tambah = (parseInt(qty.value, 10) || 0) * isiKemasan();
          // Harga di layar dibulatkan; bila tidak diubah, kirim modal tepat (desimal) milik barang
          const tepat = p.harga_beli * isiKemasan();
          const hargaKirim = Math.round(tepat) === angka(harga.value) ? tepat : angka(harga.value);
          await api('belanja_stok', { produk_id: p.id, qty: parseInt(qty.value, 10) || 0, per_besar: perBesar, harga_beli: hargaKirim, harga_jual: angka(jual.value) !== p.harga_jual ? angka(jual.value) : 0 });
          m.tutup();
          toast(`Stok ${p.nama} bertambah ${ribuan(tambah)} ${p.satuan}`);
          selesai && selesai();
        } catch (err) { toast(err.message, true); }
      });
    },
  });
}

// ---------- Halaman: Pengaturan ----------
async function halamanPengaturan(view) {
  await segarkanInfo();
  const p = S.info.pengaturan;
  const saya = S.info.pengguna;
  const admin = saya.peran === 'superadmin';
  const akun = admin ? (await api('pengguna_daftar')).pengguna : [];
  let logoBaru = {};

  view.innerHTML = `
  ${kepalaAnak({ judul: 'Pengaturan', kembali: '#beranda', labelKembali: 'Kembali ke beranda', sub: 'Akun, profil toko, kategori, struk, dan cadangan data.' })}

  <div class="baris">
    <section class="card pad lebar1 kolom">
      <div class="antara">
        <h2 class="judul-kartu">Akun saya</h2>
        <a class="btn btn-kecil" href="login.php?keluar=1">${ikon('keluar', 16)}Keluar</a>
      </div>
      <div style="display:flex;align-items:center;gap:12px">
        <span class="avatar" style="background:var(--utama);color:var(--utama-teks);width:44px;height:44px">${esc(inisial(saya.nama))}</span>
        <div><div style="font-weight:700">${esc(saya.nama)}</div><div class="muted" style="font-size:13px">@${esc(saya.username)} · ${admin ? 'Super admin' : 'Pemilik toko'}</div></div>
      </div>
      <form class="kolom pemisah" style="gap:12px" data-gantipw autocomplete="off">
        <strong style="font-size:13px">Ganti password</strong>
        <input type="text" name="username" value="${esc(saya.username)}" autocomplete="username" hidden>
        <label class="label">Password lama<input class="field" type="password" name="lama" autocomplete="current-password" required></label>
        <div class="grid2">
          <label class="label">Password baru<input class="field" type="password" name="baru" autocomplete="new-password" minlength="6" required></label>
          <label class="label">Ulangi password baru<input class="field" type="password" name="ulang" autocomplete="new-password" minlength="6" required></label>
        </div>
        <button type="submit" class="btn btn-hitam">Simpan password</button>
      </form>
    </section>

    ${admin ? `<section class="card pad lebar1 kolom">
      <h2 class="judul-kartu">Kelola akun</h2>
      <p class="muted" style="margin:0;font-size:13px;line-height:1.6">Atur ulang password bila ada yang lupa. Hanya super admin yang bisa melihat bagian ini.</p>
      <div class="kolom" style="gap:0">${akun.map((a) => `
        <div class="opname-baris">
          <span class="avatar" style="background:var(--isian);color:var(--teks)">${esc(inisial(a.nama))}</span>
          <span style="flex:1;min-width:0"><span style="display:block;font-weight: 700">${esc(a.nama)}</span><span class="muted" style="font-size:12px">@${esc(a.username)} · ${a.peran === 'superadmin' ? 'Super admin' : 'Pemilik'}</span></span>
          <button type="button" class="btn btn-kecil" data-aturpw="${a.id}" data-nama="${esc(a.nama)}">${ikon('kunci', 16)}Atur password</button>
        </div>`).join('')}</div>
    </section>` : ''}
  </div>

  <div class="baris">
    <section class="card pad lebar1 kolom">
      <h2 class="judul-kartu">Profil toko</h2>
      ${[['logo', 'Logo', 'Untuk struk & latar terang'], ['logo_putih', 'Logo versi putih', 'Untuk menu samping yang hitam · boleh kosong']].map(([k, judul, ket]) => `
      <div class="label">${judul} <span class="ket">${ket}</span>
        <div class="foto-pilih">
          <div class="logo logo-prev${k === 'logo_putih' ? ' gelap' : ''}" data-logoprev="${k}"></div>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <label class="btn btn-kecil" style="cursor:pointer">${ikon('unggah', 16)}Ganti<input type="file" accept="image/*" class="sr" data-logofile="${k}"></label>
            <button type="button" class="btn btn-kecil" data-logohapus="${k}">Hapus</button>
          </div>
        </div></div>`).join('')}
      <label class="label">Nama toko<input class="field" data-k="nama_toko" maxlength="60" value="${esc(p.nama_toko)}"></label>
      <label class="label">Alamat / no. HP <span class="ket">Tampil di struk, boleh kosong</span><input class="field" data-k="alamat_toko" maxlength="120" value="${esc(p.alamat_toko)}"></label>
      <button type="button" class="btn btn-hitam" data-simpanprofil>Simpan profil</button>
    </section>

    <section class="card pad lebar1 kolom">
      <h2 class="judul-kartu">Pembayaran QRIS</h2>
      <div class="label">Gambar QRIS toko <span class="ket">Tampil di kasir saat pembeli bayar pakai QRIS. Foto/screenshot boleh, pinggiran hitam dipotong otomatis.</span>
        <div class="foto-pilih" style="align-items:flex-start">
          <div class="logo logo-prev qris-prev" data-logoprev="qris"></div>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <label class="btn btn-kecil" style="cursor:pointer">${ikon('unggah', 16)}Ganti<input type="file" accept="image/*" class="sr" data-logofile="qris"></label>
            <button type="button" class="btn btn-kecil" data-logohapus="qris">Hapus</button>
          </div>
        </div></div>
      <button type="button" class="btn btn-hitam" data-simpanqris>Simpan QRIS</button>
    </section>

    <section class="card pad lebar1 kolom">
      <h2 class="judul-kartu">Struk</h2>
      <div class="label">Ukuran kertas struk printer
        <div class="seg" style="display:grid;grid-template-columns:1fr 1fr" role="group" aria-label="Ukuran struk">
          <button type="button" data-struk="58" aria-pressed="${p.ukuran_struk !== '80'}">58 mm</button>
          <button type="button" data-struk="80" aria-pressed="${p.ukuran_struk === '80'}">80 mm</button>
        </div></div>
      <label class="label">Tulisan di bawah struk<input class="field" data-k="catatan_struk" maxlength="120" value="${esc(p.catatan_struk)}"></label>
      <div style="display:flex;gap:10px;flex-wrap:wrap">
        <button type="button" class="btn btn-hitam" style="flex:1" data-simpanstruk>Simpan</button>
        <a class="btn" style="flex:1" href="struk.php?contoh=1" target="_blank" rel="noopener">${ikon('struk', 16)}Lihat contoh struk</a>
      </div>
    </section>
  </div>

  <div class="baris">
    <section class="card pad lebar1 kolom">
      <h2 class="judul-kartu">Kategori barang</h2>
      <div class="kolom" style="gap:8px" data-katlist>${S.info.kategori.map((k) => `
        <div style="display:flex;gap:8px;align-items:center">
          <input class="field" data-katnama="${k.id}" value="${esc(k.nama)}" aria-label="Nama kategori ${esc(k.nama)}" maxlength="80">
          <span class="badge b-soft" style="flex:none">${k.jumlah} barang</span>
          <button type="button" class="btn btn-ikon" data-kathapus="${k.id}" aria-label="Hapus kategori ${esc(k.nama)}"${k.jumlah ? ' disabled title="Masih dipakai barang"' : ''}>${ikon('hapus', 16)}</button>
        </div>`).join('')}</div>
      <form style="display:flex;gap:8px" data-katbaru><input class="field" name="nama" placeholder="Kategori baru…" maxlength="80" aria-label="Nama kategori baru"><button type="submit" class="btn btn-hitam">${ikon('tambah', 16, 2.5)}Tambah</button></form>
      <div class="muted" style="font-size:12px">Ubah nama langsung di kolomnya, perubahan tersimpan saat Anda pindah kolom.</div>
    </section>

    <section class="card pad lebar1 kolom">
      <h2 class="judul-kartu">Cadangan &amp; pemulihan data</h2>
      <p class="muted" style="margin:0;line-height:1.6">Simpan file cadangan secara rutin (mis. seminggu sekali) ke flashdisk atau Google Drive. File berisi semua barang, transaksi, pengeluaran, dan foto.</p>
      <a class="btn btn-hitam" href="api.php?aksi=backup">${ikon('unduh', 16)}Unduh cadangan (.json)</a>
      ${admin ? `<label class="btn" style="cursor:pointer">${ikon('unggah', 16)}Pulihkan dari file cadangan<input type="file" accept=".json,application/json" class="sr" data-restore></label>
      <div class="pemisah kolom" style="gap:10px">
        <strong style="font-size:13px">Mulai pakai sungguhan</strong>
        <p class="muted" style="margin:0;font-size:13px;line-height:1.6">Hapus data contoh lalu isi barang toko Anda sendiri. Nama toko, logo, dan akun login tetap disimpan.</p>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button type="button" class="btn" style="flex:1;border-style:dashed" data-reset="kosong">Hapus semua data</button>
          <button type="button" class="btn" style="flex:1" data-reset="contoh">Isi ulang data contoh</button>
        </div>
      </div>` : '<p class="muted" style="margin:0;font-size:12px">Memulihkan atau menghapus data hanya bisa dilakukan super admin.</p>'}
    </section>
  </div>

  <div class="baris">
    <section class="card pad kolom" style="flex:1 1 100%;min-width:0">
      <div class="antara" style="flex-wrap:wrap;gap:12px">
        <div><h2 class="judul-kartu">Log aktivitas</h2><div class="muted" style="font-size:13px;margin-top:4px">Semua perubahan data tercatat di sini: siapa, kapan, dan apa yang diubah.</div></div>
        <input class="field" style="max-width:280px" type="search" placeholder="Cari di log… (mis. nama barang)" data-logcari aria-label="Cari di log aktivitas">
      </div>
      <div class="log-daftar" data-loglist><div class="muted" style="font-size:13px">Memuat log…</div></div>
      <button type="button" class="btn" data-logmore hidden>Muat log yang lebih lama</button>
    </section>
  </div>`;

  // ----- Log aktivitas -----
  let logData = [];
  const tglLog = (w) => {
    const d = new Date(w.replace(' ', 'T'));
    const hari = (x) => x.toISOString().slice(0, 10);
    const ini = new Date();
    const kmrn = new Date(Date.now() - 864e5);
    if (w.slice(0, 10) === S.info.hari_ini) return 'Hari ini';
    if (w.slice(0, 10) === hari(new Date(kmrn.getTime() - kmrn.getTimezoneOffset() * 6e4))) return 'Kemarin';
    return d.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: d.getFullYear() !== ini.getFullYear() ? 'numeric' : undefined });
  };
  const gambarLog = () => {
    const q = ($('[data-logcari]', view).value || '').trim().toLowerCase();
    const rows = q ? logData.filter((r) => `${r.label} ${r.pengguna} ${r.detail || ''}`.toLowerCase().includes(q)) : logData;
    const box = $('[data-loglist]', view);
    if (!rows.length) { box.innerHTML = `<div class="muted" style="font-size:13px">${q ? 'Tidak ada log yang cocok.' : 'Belum ada aktivitas tercatat. Log mulai terisi sejak fitur ini dipasang.'}</div>`; return; }
    let grup = '';
    box.innerHTML = rows.map((r) => {
      const g = tglLog(r.waktu);
      const kepala = g !== grup ? `<div class="log-tgl">${esc(grup = g)}</div>` : '';
      return `${kepala}<div class="log-baris">
        <span class="log-jam num">${esc(r.waktu.slice(11, 16))}</span>
        <div style="min-width:0;flex:1">
          <div class="log-atas"><span class="badge b-soft log-jenis j-${esc(r.jenis)}">${esc(r.label)}</span><span class="muted" style="font-size:12px">${esc(r.pengguna)}</span></div>
          ${r.detail ? `<div class="log-detail">${esc(r.detail)}</div>` : ''}
        </div>
      </div>`;
    }).join('');
  };
  const muatLog = async (lanjut = false) => {
    try {
      const sebelum = lanjut && logData.length ? logData[logData.length - 1].id : 0;
      const r = await api('log_aktivitas', null, sebelum ? { sebelum } : {});
      logData = lanjut ? logData.concat(r.log) : r.log;
      $('[data-logmore]', view).hidden = r.habis;
      gambarLog();
    } catch (err) { $('[data-loglist]', view).innerHTML = `<div class="muted" style="font-size:13px">${esc(err.message)}</div>`; }
  };
  $('[data-logcari]', view).addEventListener('input', gambarLog);
  muatLog();

  const prevLogo = () => {
    $$('[data-logoprev]', view).forEach((el) => {
      const k = el.dataset.logoprev;
      const src = logoBaru[k] !== undefined ? logoBaru[k] : p[k];
      el.classList.toggle('ada', !!src);
      el.innerHTML = src ? `<img src="${esc(src)}" alt="">` : k === 'qris' ? 'QRIS' : 'LOGO';
    });
  };
  prevLogo();

  const nilai = (k) => $(`[data-k="${k}"]`, view).value;
  const simpan = async (data, pesan) => {
    try {
      S.info = await api('simpan_pengaturan', data);
      renderKerangka();
      toast(pesan);
    } catch (e) { toast(e.message, true); }
  };

  $$('[data-logofile]', view).forEach((inp) => inp.addEventListener('change', async (e) => {
    try {
      const qris = inp.dataset.logofile === 'qris';
      logoBaru[inp.dataset.logofile] = await bacaLogo(e.target.files[0], qris ? 1400 : 900);
      prevLogo();
      toast(qris ? 'QRIS siap — klik "Simpan QRIS"' : 'Logo siap — klik "Simpan profil"');
    } catch (err) { toast(err.message, true); }
  }));

  view.onclick = async (e) => {
    const t = e.target;
    if (t.closest('[data-logmore]')) return muatLog(true);
    const lh = t.closest('[data-logohapus]');
    if (lh) { logoBaru[lh.dataset.logohapus] = ''; prevLogo(); return; }
    if (t.closest('[data-simpanprofil]')) {
      if (!nilai('nama_toko').trim()) return toast('Nama toko tidak boleh kosong', true);
      const { qris, ...logo } = logoBaru;
      const data = { nama_toko: nilai('nama_toko'), alamat_toko: nilai('alamat_toko'), ...logo };
      await simpan(data, 'Profil toko disimpan');
      logoBaru = qris !== undefined ? { qris } : {};
      return;
    }
    if (t.closest('[data-simpanqris]')) {
      if (logoBaru.qris === undefined) return toast('Pilih gambar QRIS dulu (tombol Ganti)', true);
      await simpan({ qris: logoBaru.qris }, logoBaru.qris ? 'QRIS disimpan' : 'QRIS dihapus');
      delete logoBaru.qris;
      return;
    }
    const sb = t.closest('[data-struk]');
    if (sb) { $$('[data-struk]', view).forEach((b) => b.setAttribute('aria-pressed', b === sb)); return; }
    if (t.closest('[data-simpanstruk]')) {
      const uk = $('[data-struk][aria-pressed="true"]', view).dataset.struk;
      return simpan({ ukuran_struk: uk, catatan_struk: nilai('catatan_struk') }, 'Pengaturan struk disimpan');
    }
    const kh = t.closest('[data-kathapus]');
    if (kh) {
      const r = await konfirmasiHapus({
        judul: 'Hapus kategori?',
        pesan: 'Kategori ini akan dihapus.',
        jalankan: (kode) => api('kategori_hapus', { id: Number(kh.dataset.kathapus), kode }),
      });
      if (r) { S.info = r; renderKerangka(); render(); toast('Kategori dihapus'); }
      return;
    }
    const rs = t.closest('[data-reset]');
    if (rs) {
      const kosong = rs.dataset.reset === 'kosong';
      const r = await konfirmasiHapus({
        judul: kosong ? 'Hapus semua data?' : 'Isi ulang data contoh?',
        pesan: (kosong ? 'Semua barang, transaksi, pengeluaran, dan tutup buku akan dihapus permanen.' : 'Semua data sekarang akan diganti dengan data contoh.') + ' <strong class="tegas">Unduh cadangan dulu bila masih diperlukan.</strong>',
        tombol: kosong ? 'Ya, hapus semua' : 'Ya, ganti data',
        jalankan: (kode) => api('reset_data', { mode: rs.dataset.reset, kode }),
      });
      if (!r) return;
      S.info = r;
      sessionStorage.removeItem(KERANJANG);
      renderKerangka();
      toast(kosong ? 'Data dikosongkan. Silakan tambah barang Anda.' : 'Data contoh dimuat ulang');
      location.hash = kosong ? '#produk' : '#beranda';
    }
  };

  view.onchange = async (e) => {
    const kn = e.target.closest('[data-katnama]');
    if (!kn) return;
    if (!kn.value.trim()) return toast('Nama kategori tidak boleh kosong', true);
    try { S.info = await api('kategori_simpan', { id: Number(kn.dataset.katnama), nama: kn.value }); toast('Nama kategori disimpan'); } catch (err) { toast(err.message, true); }
  };

  $('[data-katbaru]', view).addEventListener('submit', async (e) => {
    e.preventDefault();
    const nama = e.target.nama.value.trim();
    if (!nama) return;
    try { S.info = await api('kategori_simpan', { nama }); toast('Kategori ditambahkan'); render(); } catch (err) { toast(err.message, true); }
  });

  $('[data-gantipw]', view).addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target;
    if (f.baru.value !== f.ulang.value) return toast('Password baru dan ulangannya tidak sama', true);
    try {
      await api('ganti_password', { lama: f.lama.value, baru: f.baru.value });
      f.reset();
      toast('Password berhasil diganti');
    } catch (err) { toast(err.message, true); }
  });

  $$('[data-aturpw]', view).forEach((b) => b.addEventListener('click', () => {
    modal({
      judul: `Atur password · ${b.dataset.nama}`,
      isi: `<label class="label">Password baru <span class="ket">Minimal 6 karakter. Beri tahu langsung ke pemilik akun.</span><input class="field" type="text" data-pwbaru autocomplete="off" minlength="6"></label>`,
      kaki: `<button type="button" class="btn" data-tutup>Batal</button><button type="button" class="btn btn-hitam" data-ok>Simpan password</button>`,
      onBuka: (m) => {
        const simpanPw = async () => {
          try {
            await api('pengguna_atur_password', { id: Number(b.dataset.aturpw), baru: $('[data-pwbaru]', m.el).value });
            m.tutup();
            toast(`Password ${b.dataset.nama} diperbarui`);
          } catch (err) { toast(err.message, true); }
        };
        $('[data-ok]', m.el).addEventListener('click', simpanPw);
        $('[data-pwbaru]', m.el).addEventListener('keydown', (e) => e.key === 'Enter' && simpanPw());
      },
    });
  }));

  const restore = $('[data-restore]', view);
  if (restore) restore.addEventListener('change', async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    const ok = await konfirmasi({ judul: 'Pulihkan data?', pesan: `Semua data sekarang akan diganti dengan isi file <strong class="tegas">${esc(file.name)}</strong>.`, tombol: 'Pulihkan' });
    if (!ok) return;
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch('api.php?aksi=restore', { method: 'POST', body: fd, headers: { 'X-ATK': '1' } });
      const j = await res.json();
      if (!j.ok) throw new Error(j.error);
      S.info = j;
      sessionStorage.removeItem(KERANJANG);
      renderKerangka();
      toast('Data berhasil dipulihkan');
      render();
    } catch (err) { toast(err.message, true); }
  });
}

// ---------- Halaman: Riwayat transaksi ----------
const RENTANG_RIWAYAT = [['hari', 'Hari ini'], ['kemarin', 'Kemarin'], ['7', '7 hari'], ['semua', 'Semua']];
const ALASAN_BATAL = ['Salah input', 'Pembeli batal', 'Barang dikembalikan', 'Lainnya'];

function tanggalTrx(waktu) {
  const [y, m, d] = String(waktu).slice(0, 10).split('-').map(Number);
  return `${HARI[new Date(y, m - 1, d).getDay()]}, ${d} ${BULAN[m - 1].slice(0, 3)}`;
}
const judulTrx = (t) => {
  const it = t.item || [];
  if (!it.length) return `Nota ${t.no_nota}`;
  const a = `${it[0].nama} ×${ribuan(it[0].qty)}`;
  return it.length > 1 ? `${a} +${it.length - 1} lainnya` : a;
};
const caraBayar = (m) => (m === 'qris' ? 'QRIS / Transfer' : 'Tunai');

async function halamanRiwayat(view) {
  S.riwayatRentang = S.riwayatRentang || 'hari';
  const d = await api('riwayat', null, { rentang: S.riwayatRentang });
  const label = Object.fromEntries(RENTANG_RIWAYAT)[S.riwayatRentang];
  const total = d.transaksi.reduce((a, t) => a + Number(t.total), 0);

  view.innerHTML = `
  ${kepalaAnak({ judul: 'Riwayat transaksi', kembali: '#beranda', labelKembali: 'Kembali ke beranda' })}
  <div class="isi-sempit kolom">
    <div class="pilih-grid" style="--kol:4" role="group" aria-label="Periode">
      ${RENTANG_RIWAYAT.map(([k, l]) => `<button type="button" class="pilihan" data-rentang="${k}" aria-pressed="${S.riwayatRentang === k}">${l}</button>`).join('')}
    </div>
    <div class="card kartu-total">
      <div class="kolom" style="gap:2px"><span class="muted">Total ${S.riwayatRentang === 'semua' ? 'semua transaksi' : esc(label.toLowerCase())}</span><span class="muted" style="font-size:13px">${ribuan(d.transaksi.length)} transaksi</span></div>
      <span class="angka-sedang num">${rp(total)}</span>
    </div>
    ${d.transaksi.length ? `<p class="muted-2" style="margin:0">Ketuk transaksi untuk melihat rincian, cetak ulang struk, atau membatalkannya.</p>
    <ul class="daftar-trx">${d.transaksi.map((t) => `<li>
      <button type="button" class="trx" data-trx="${t.id}" aria-label="Rincian transaksi ${esc(judulTrx(t))}, ${rp(t.total)}">
        <span class="kolom" style="gap:4px;min-width:0">
          <span class="trx-judul">${esc(judulTrx(t))}</span>
          <span class="muted-2">${tanggalTrx(t.waktu)} · ${jam(t.waktu)} · ${caraBayar(t.metode_bayar)}</span>
        </span>
        <span class="trx-total num">${rp(t.total)}</span>
      </button></li>`).join('')}</ul>`
    : `<div class="card kosong-kartu" role="status">
        ${ikon('struk', 44, 1.6)}
        <strong style="font-size:17px">${S.riwayatRentang === 'hari' ? 'Belum ada transaksi hari ini' : `Belum ada transaksi ${S.riwayatRentang === 'semua' ? '' : esc(label.toLowerCase())}`}</strong>
        <span class="muted-2">Transaksi yang disimpan di kasir akan muncul di sini.</span>
        <a href="#kasir" class="btn btn-hitam" style="margin-top:4px">Buka kasir</a>
      </div>`}
  </div>`;

  view.onclick = (e) => {
    const r = e.target.closest('[data-rentang]');
    if (r) { S.riwayatRentang = r.dataset.rentang; return render(); }
    const b = e.target.closest('[data-trx]');
    if (b) modalRincianTrx(d.transaksi.find((t) => t.id === Number(b.dataset.trx)));
  };
}

function modalRincianTrx(t) {
  if (!t) return;
  const subtotal = t.item.reduce((a, i) => a + i.qty * i.harga_jual, 0);
  modal({
    judul: 'Rincian transaksi',
    isi: `<span class="muted-2">Nota ${esc(t.no_nota)} · ${tanggalTrx(t.waktu)} ${t.waktu.slice(0, 4)} · ${jam(t.waktu)} · ${caraBayar(t.metode_bayar)}</span>
      <div class="kotak-abu daftar-baris">
        ${t.item.map((i) => `<div><span>${esc(i.nama)} ×${ribuan(i.qty)}${Number(i.isi) > 1 && i.satuan ? ' ' + esc(i.satuan) : ''}</span><strong class="num">${rp(i.qty * i.harga_jual)}</strong></div>`).join('')}
        ${Number(t.diskon) ? `<div><span class="muted">Subtotal</span><span class="num">${rp(subtotal)}</span></div><div><span class="muted">Diskon</span><span class="num">−${rp(t.diskon)}</span></div>` : ''}
      </div>
      <div class="antara" style="align-items:baseline"><strong style="font-size:16px">Total</strong><span class="angka-sedang num">${rp(t.total)}</span></div>
      <button type="button" class="btn" data-cetak>${ikon('printer', 18)}Cetak ulang struk</button>
      <button type="button" class="btn btn-bahaya-garis" data-batal>Batalkan transaksi</button>`,
    onBuka: (m) => {
      $('[data-cetak]', m.el).addEventListener('click', () => cetakStruk(t.id));
      $('[data-batal]', m.el).addEventListener('click', () => { m.tutup(); modalBatalTrx(t); });
    },
  });
}

// Batalkan = hapus transaksi, stok barang dikembalikan. Tetap wajib kode hapus.
function modalBatalTrx(t) {
  let alasan = ALASAN_BATAL[0];
  const kembali = t.item.filter((i) => i.produk_id);
  modal({
    judul: 'Batalkan transaksi ini?',
    isi: `<p class="muted-2" style="margin:0;line-height:1.5">Transaksi ${rp(t.total)} (${tanggalTrx(t.waktu)}, ${jam(t.waktu)}) akan dibatalkan. Pendapatan dikurangi dan barang masuk lagi ke stok.</p>
      ${kembali.length ? `<div class="kotak-info kolom" style="gap:4px"><strong style="font-size:14px">Stok yang dikembalikan</strong>
        ${kembali.map((i) => `<span>${esc(i.nama)} +${ribuan(i.qty * (Number(i.isi) || 1))}</span>`).join('')}</div>` : ''}
      <strong style="font-size:15px">Alasan dibatalkan</strong>
      <div class="pilih-grid" style="--kol:2" role="radiogroup" aria-label="Alasan dibatalkan">
        ${ALASAN_BATAL.map((a, i) => `<button type="button" class="pilihan" role="radio" data-alasan="${esc(a)}" aria-checked="${i === 0}">${esc(a)}</button>`).join('')}
      </div>
      <label class="label">Kode hapus<input class="field num" type="password" inputmode="numeric" autocomplete="off" maxlength="12" data-kode placeholder="Masukkan kode"></label>
      <div data-galat role="alert" style="font-size:13px;font-weight:700;color:var(--bahaya);min-height:18px"></div>`,
    kaki: `<button type="button" class="btn" data-tutup>Jangan batalkan</button><button type="button" class="btn btn-bahaya" data-ya>Ya, batalkan</button>`,
    onBuka: (m) => {
      const inp = $('[data-kode]', m.el), ya = $('[data-ya]', m.el), galat = $('[data-galat]', m.el);
      m.el.addEventListener('click', (e) => {
        const a = e.target.closest('[data-alasan]');
        if (!a) return;
        alasan = a.dataset.alasan;
        $('[data-alasan]', m.el).forEach((b) => b.setAttribute('aria-checked', b === a));
      });
      const kirim = async () => {
        const kode = inp.value.trim();
        if (!kode) { galat.textContent = 'Masukkan kode hapus.'; return inp.focus(); }
        ya.disabled = true;
        galat.textContent = '';
        try {
          await api('hapus_transaksi', { id: t.id, kode, alasan });
          m.tutup();
          toast('Transaksi dibatalkan · stok dikembalikan');
          segarkanInfo().catch(() => {});
          render();
        } catch (err) {
          galat.textContent = err.message;
          inp.select();
        } finally { ya.disabled = false; }
      };
      ya.addEventListener('click', kirim);
      inp.addEventListener('keydown', (e) => e.key === 'Enter' && kirim());
    },
  });
}

// ---------- Halaman: Catat pengeluaran ----------
async function halamanPengeluaran(view) {
  const hari = S.info.hari_ini;
  const kemarin = (() => { const [y, m, d] = hari.split('-').map(Number); const x = new Date(y, m - 1, d - 1); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; })();
  const pendek = (ymd) => { const [, m, d] = ymd.split('-').map(Number); return `${d} ${BULAN[m - 1].slice(0, 3)}`; };
  const f = { kategori: '', tanggal: hari, pilihTgl: 'hari' };

  const gambarForm = () => {
    view.innerHTML = `
    ${kepalaAnak({ judul: 'Catat pengeluaran', kembali: '#keuangan', labelKembali: 'Kembali ke keuangan' })}
    <form class="isi-sempit kolom" data-form-peng novalidate style="gap:18px">
      <p class="muted-2" style="margin:0;font-size:15px;line-height:1.5">Catat biaya toko supaya untung bersih tetap akurat.</p>
      <div class="kolom" style="gap:8px">
        <label for="kategori" class="label-kuat">Kategori</label>
        <input id="kategori" class="field" list="daftar-kat" maxlength="60" autocomplete="off" placeholder="Misal: Listrik, Air, Transport" value="${esc(f.kategori)}">
        <datalist id="daftar-kat">${KATEGORI_PENGELUARAN.map((k) => `<option value="${esc(k)}">`).join('')}</datalist>
      </div>
      <div class="kolom" style="gap:8px">
        <label for="jumlah" class="label-kuat">Jumlah</label>
        <div class="uang-besar" data-kotak-jumlah><span>Rp</span><input id="jumlah" inputmode="numeric" placeholder="0" autocomplete="off" aria-describedby="jumlah-hint"></div>
        <span id="jumlah-hint" class="muted-2" style="font-size:13px" data-hint>Isi sesuai nominal di bukti pembayaran</span>
      </div>
      <div class="kolom" style="gap:8px">
        <span id="tgl-label" class="label-kuat">Tanggal</span>
        <div class="pilih-grid" style="--kol:3" role="radiogroup" aria-labelledby="tgl-label">
          <button type="button" class="pilihan" role="radio" data-tgl="hari" aria-checked="true">Hari ini<small>${pendek(hari)}</small></button>
          <button type="button" class="pilihan" role="radio" data-tgl="kemarin" aria-checked="false">Kemarin<small>${pendek(kemarin)}</small></button>
          <button type="button" class="pilihan" role="radio" data-tgl="pilih" aria-checked="false">Pilih tanggal</button>
        </div>
        <input class="field" type="date" data-tgl-isi value="${hari}" max="${hari}" aria-label="Tanggal pengeluaran" hidden>
      </div>
      <div class="kolom" style="gap:8px">
        <label for="catatan" class="label-kuat">Catatan <span class="muted-2" style="font-weight: 400">(opsional)</span></label>
        <textarea id="catatan" class="field" rows="3" maxlength="255" placeholder="Misal: token listrik 100 kWh"></textarea>
      </div>
      <div class="kotak-abu" style="display:flex;gap:10px">
        ${ikon('info', 20, 2.2)}
        <div class="kolom" style="gap:4px"><strong style="font-size:14px">Hanya untuk biaya operasional</strong>
          <span class="muted-2" style="line-height:1.45">Listrik, toner, plastik, transport, dan biaya toko lainnya. Pembelian barang dagangan dicatat lewat <a href="#produk" style="font-weight: 700">Belanja stok</a>.</span></div>
      </div>
      <div class="kaki-tetap">
        <a href="#keuangan" class="btn btn-besar">Batal</a>
        <button type="submit" class="btn btn-hitam btn-besar" style="flex:1">Simpan pengeluaran</button>
      </div>
    </form>`;

    const form = $('[data-form-peng]', view);
    const jumlah = $('#jumlah', view);
    const tglIsi = $('[data-tgl-isi]', view);
    pasangAngka(jumlah, () => tandaiGalat(false));
    const tandaiGalat = (salah) => {
      $('[data-kotak-jumlah]', view).classList.toggle('salah', salah);
      jumlah.setAttribute('aria-invalid', salah);
      const h = $('[data-hint]', view);
      h.textContent = salah ? 'Isi jumlah pengeluaran dulu' : 'Isi sesuai nominal di bukti pembayaran';
      h.classList.toggle('teks-bahaya', salah);
      h.setAttribute('role', salah ? 'alert' : 'note');
    };
    view.onclick = (e) => {
      const t = e.target.closest('[data-tgl]');
      if (t) {
        f.pilihTgl = t.dataset.tgl;
        $('[data-tgl]', view).forEach((b) => b.setAttribute('aria-checked', b === t));
        tglIsi.hidden = f.pilihTgl !== 'pilih';
        if (!tglIsi.hidden) tglIsi.focus();
      }
    };
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const kat = $('#kategori', view);
      f.kategori = kat.value.trim();
      kat.setAttribute('aria-invalid', !f.kategori);
      if (!f.kategori) { toast('Isi kategori pengeluaran dulu', true); return kat.focus(); }
      const nilai = angka(jumlah.value);
      if (!nilai) { tandaiGalat(true); return jumlah.focus(); }
      f.tanggal = f.pilihTgl === 'hari' ? hari : f.pilihTgl === 'kemarin' ? kemarin : (tglIsi.value || hari);
      const tombol = $('[type=submit]', form);
      tombol.disabled = true;
      try {
        await api('simpan_pengeluaran', { kategori: f.kategori, jumlah: nilai, catatan: $('#catatan', view).value, tanggal: f.tanggal });
        S.keuBulan = f.tanggal.slice(0, 7);
        const keu = await api('keuangan', null, { bulan: S.keuBulan }).catch(() => null);
        gambarSelesai(nilai, keu);
      } catch (err) { toast(err.message, true); tombol.disabled = false; }
    });
  };

  const gambarSelesai = (nilai, keu) => {
    const [y, m, d] = f.tanggal.split('-').map(Number);
    view.innerHTML = `
    ${kepalaAnak({ judul: 'Catat pengeluaran', kembali: '#keuangan', labelKembali: 'Kembali ke keuangan' })}
    <div class="isi-sempit layar-selesai" role="status">
      <div class="lingkar-cek">${ikon('cek', 44, 2.4)}</div>
      <h2>Pengeluaran tersimpan</h2>
      <p class="muted-2">${esc(f.kategori)} · ${rp(nilai)} · ${d} ${BULAN[m - 1].slice(0, 3)} ${y}</p>
      ${keu ? `<div class="card antara" style="width:100%;padding:16px;align-items:baseline"><span class="muted-2">Untung bersih ${esc(keu.nama_bulan)}</span><strong class="num" style="font-size:20px">${rp(keu.untung_bersih)}</strong></div>` : ''}
      <button type="button" class="btn btn-hitam btn-besar lebar-penuh" data-lagi>Catat lagi</button>
      <a href="#keuangan" style="min-height:48px;display:flex;align-items:center;font-weight: 700;text-decoration:none">Kembali ke keuangan</a>
    </div>`;
    view.onclick = (e) => { if (e.target.closest('[data-lagi]')) { f.tanggal = hari; f.pilihTgl = 'hari'; gambarForm(); } };
  };

  gambarForm();
}

// ---------- Router ----------
const HALAMAN = { beranda: halamanBeranda, kasir: halamanKasir, keuangan: halamanKeuangan, produk: halamanProduk, pengaturan: halamanPengaturan, riwayat: halamanRiwayat, pengeluaran: halamanPengeluaran };

async function render() {
  if (location.hash === '#keuangan/pengeluaran') { history.replaceState(null, '', '#pengeluaran'); }
  const [nama, sub] = (location.hash.replace('#', '') || 'beranda').split('/');
  const h = HALAMAN[nama] ? nama : 'beranda';
  const view = $('#view');
  const ganti = S.halaman !== h;
  S.halaman = h;
  document.body.dataset.halaman = h;
  document.body.classList.remove('kasir-nota');
  $$('.popmenu').forEach((m) => m.remove());
  view.onclick = null;
  view.onchange = null;
  if (S.info) renderKerangka();
  try {
    if (!S.info) await segarkanInfo();
    if (ganti) view.innerHTML = '<div class="memuat">Memuat…</div>';
    await HALAMAN[h](view, sub);
    renderAlat();
    if (ganti) window.scrollTo(0, 0);
  } catch (e) {
    view.innerHTML = `<div class="card pad kolom" style="max-width:640px">
      <h1 class="judul" style="font-size:22px">Belum bisa memuat data</h1>
      <p class="muted" style="margin:0;line-height:1.6">${esc(e.message)}</p>
      <div><button type="button" class="btn btn-hitam" onclick="location.reload()">Coba lagi</button></div></div>`;
  }
}

// ---------- Layar pembuka (desain Alviera) — tampil sekali setiap aplikasi dibuka ----------
function layarSambut() {
  try { if (sessionStorage.getItem('atk-sambut')) return; sessionStorage.setItem('atk-sambut', '1'); } catch (e) { return; }
  const el = document.createElement('a');
  el.className = 'sambut';
  el.href = location.hash || '#beranda';
  el.setAttribute('aria-label', 'Masuk ke aplikasi ATK Alviera');
  el.innerHTML = `<div class="sambut-tengah">
      <div class="sambut-logo"><div class="w-ring"></div><img class="w-logo" src="${LOGO_KECIL}" alt=""></div>
      <div class="sambut-teks">
        <span class="w-1">Selamat datang di</span>
        <h1 class="w-2">ATK Alviera</h1>
        <div class="w-line"></div>
        <span class="w-3">Alat tulis &amp; fotocopy</span>
      </div>
    </div>
    <div class="sambut-bawah">
      <span class="w-btn sambut-tombol">Masuk ${svg('<path d="M5 12h14M13 6l6 6-6 6"/>', 20, 2.2)}</span>
      <span class="w-hint">Ketuk di mana saja untuk masuk</span>
    </div>`;
  el.addEventListener('click', (e) => { e.preventDefault(); el.classList.add('keluar'); setTimeout(() => el.remove(), 250); });
  document.body.appendChild(el);
}
layarSambut();

window.addEventListener('hashchange', render);
render();
