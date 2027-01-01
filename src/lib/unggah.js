// unggah.js: membaca file desain dari customer menjadi gambar siap pasang. PDF, AI (yang disimpan dengan opsi PDF), SVG, JPG, PNG, WebP.
// EPS, CDR, PSD, TIFF dan sejenisnya tidak bisa ditampilkan browser: hasilnya jenis 'cetak' (file tetap disimpan untuk bahan cetak, tanpa tampilan).
//
//   const h = await bacaDesain(file, { w_cm: 90, h_cm: 2 });      // { jenis, gambar, catatan }
//   if (h.gambar) lanyard.drawLayer(h.gambar, { pola: 'tali_luar', w: 90, h: 2 });

const PDFJS = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/legacy/build/';      // diunduh hanya saat ada file PDF
export const TERIMA = 'image/*,.pdf,.ai,.svg,.eps,.ps,.cdr,.psd,.tif,.tiff';
let pdfjs = null;
const muatPdfjs = () => (pdfjs ??= import(/* @vite-ignore */ PDFJS + 'pdf.min.mjs').then((m) => { m.GlobalWorkerOptions.workerSrc = PDFJS + 'pdf.worker.min.mjs'; return m; }).catch((e) => { pdfjs = null; throw e; }));
const muatGambar = (url) => new Promise((ok, gagal) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => gagal(new Error('gambar tidak terbaca')); i.src = url; });
const kanvas = (w, h) => Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(w)), height: Math.max(1, Math.round(h)) }), angka = (v) => (Math.round(v * 10) / 10).toLocaleString('id');

function kenali(b) {      // dari isi file, bukan dari namanya
  const t = new TextDecoder('latin1').decode(b);
  if (t.includes('%PDF-')) return 'pdf'; if (t.startsWith('%!PS') || (b[0] === 0xc5 && b[1] === 0xd0 && b[2] === 0xd3 && b[3] === 0xc6)) return 'EPS';
  if (t.startsWith('RIFF') && /^CDR/i.test(t.slice(8, 12))) return 'CDR'; if (t.startsWith('8BPS')) return 'PSD'; if (t.startsWith('II*\0') || t.startsWith('MM\0*')) return 'TIFF';
  return /<svg[\s>]/i.test(t) || /^\s*(<\?xml|<!DOCTYPE svg)/i.test(t.replace(/^\u00ef\u00bb\u00bf/, '')) ? 'svg' : 'gambar';
}

// Sumber = { w, h (ukuran asli, satuan bebas), info (tulisan ukuran), lukis(kanvas, skala, geserX, geserY) }
async function sumberPdf(berkas) {
  const m = await muatPdfjs(), dok = await m.getDocument({ data: new Uint8Array(await berkas.arrayBuffer()), isEvalSupported: false }).promise, hal = await dok.getPage(1), v = hal.getViewport({ scale: 1 });
  return { w: v.width, h: v.height, info: `${angka((v.width / 72) * 2.54)} × ${angka((v.height / 72) * 2.54)} cm`, tutup: () => dok.destroy(),
    lukis: (k, s, x, y) => hal.render({ canvasContext: k.getContext('2d'), viewport: hal.getViewport({ scale: s, offsetX: x, offsetY: y }), background: 'rgba(0,0,0,0)' }).promise };
}
async function sumberSvg(berkas) {      // ukuran ditulis ulang supaya tetap tajam saat dibesarkan
  const dok = new DOMParser().parseFromString(await berkas.text(), 'image/svg+xml'), a = dok.documentElement; if (a.nodeName.toLowerCase() !== 'svg') throw new Error('SVG rusak');
  const vb = (a.getAttribute('viewBox') || '').split(/[\s,]+/).map(Number), ada = vb.length === 4 && vb[2] > 0 && vb[3] > 0, pj = (n) => { const q = a.getAttribute(n) || ''; return /%/.test(q) ? 0 : parseFloat(q) || 0; }, w = pj('width') || (ada ? vb[2] : 300), h = pj('height') || (ada ? vb[3] : 150);
  if (!ada) a.setAttribute('viewBox', `0 0 ${w} ${h}`);
  return { w, h, info: `perbandingan ${angka(w / h)} : 1`, async lukis(k, s, x, y) {
    a.setAttribute('width', w * s); a.setAttribute('height', h * s); const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(dok)], { type: 'image/svg+xml' }));
    try { k.getContext('2d').drawImage(await muatGambar(url), x, y, w * s, h * s); } finally { URL.revokeObjectURL(url); }
  } };
}
async function sumberGambar(berkas) {
  const url = URL.createObjectURL(berkas); let i; try { i = await muatGambar(url); } finally { URL.revokeObjectURL(url); } const w = i.naturalWidth, h = i.naturalHeight;
  return { w, h, info: `${w} × ${h} piksel`, lukis(k, s, x, y) { const c = k.getContext('2d'); c.imageSmoothingQuality = 'high'; c.drawImage(i, x, y, w * s, h * s); } };
}

// penuh = true: hasil pas seukuran bidang (w_cm × h_cm). Perbandingan yang meleset tidak digepengkan, tetapi dipotong di tengah dan diberi catatan.
// penuh = false: gambar apa adanya (untuk logo).
export async function bacaDesain(berkas, { w_cm = 90, h_cm = 2, px = 80, penuh = true } = {}) {
  const jenis = kenali(new Uint8Array(await berkas.slice(0, 1040).arrayBuffer())), cetak = (n) => ({ jenis: 'cetak', gambar: null, catatan: `File ${n} tidak bisa ditampilkan di sini. File ini dipakai untuk bahan cetak; tambahkan PDF atau PNG supaya desainnya terlihat.` });
  if (/^[A-Z]/.test(jenis)) return cetak(jenis);
  let q; try { q = await (jenis === 'pdf' ? sumberPdf : jenis === 'svg' ? sumberSvg : sumberGambar)(berkas); } catch (e) {
    if (jenis === 'gambar') return cetak((berkas.name.match(/\.(\w+)$/)?.[1] || 'ini').toUpperCase());
    throw new Error(e?.name === 'PasswordException' ? 'File PDF ini terkunci kata sandi.' : `File ${jenis.toUpperCase()} tidak terbaca.`);
  }
  try {
    if (!penuh) { const s = 1600 / Math.max(q.w, q.h), k = kanvas(q.w * s, q.h * s); await q.lukis(k, s, 0, 0); return { jenis, gambar: k, catatan: '' }; }
    const W = Math.round(w_cm * px), H = Math.round(h_cm * px), k = kanvas(W, H), beda = q.w / q.h / (w_cm / h_cm), pas = Math.abs(Math.log(beda)) < 0.04, s = Math.max(W / q.w, H / q.h);
    await q.lukis(k, s, (W - q.w * s) / 2, (H - q.h * s) / 2);
    return { jenis, gambar: k, catatan: pas ? '' : `Ukuran file (${q.info}) tidak sama dengan ${angka(w_cm)} × ${angka(h_cm)} cm, jadi desain dipotong di tengah supaya tidak gepeng.` };
  } finally { q.tutup?.(); }
}
