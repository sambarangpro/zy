// alma3d.js — penampil jas almamater (blazer) 3D yang realistis untuk studio desain, gaya ghost mannequin (tanpa manekin).
// Butuh three.js r163 ke atas (diuji dengan r187). Tidak bergantung pada React/Vue. Dibuat dari pdh3d.js: cara pakainya sama.
//
//   const jas = await createAlma3D(document.getElementById('viewer'), { baseUrl: '/models/alma/' });
//   jas.setFabricColor('#1f2a44');            // semua bagian kain luar sekaligus (furing & kancing tidak ikut)
//   jas.setPartColor('Furing', '#6b1f2a');    // atau per bagian (lihat PARTS)
//   jas.tambahSaku({ jenis: 'tempel', sudut: 'siku' });   // lima jenis saku (info.saku.jenis), bisa ditaruh di mana saja di kedua sisi depan; setSaku([]) = tanpa saku, setSaku(null) = susunan awal
//   jas.ubahSaku(id, { lebar: 14, tinggi: 6.5, sudut: 'bulat', kunci: 'kancing', putar: 0, warna: { tutup: '#1f2a44' } }); jas.geserSaku(id, { pola: 'depan_kiri', x: 45, y: 60 }); jas.hapusSaku(id);
//   jas.clearDesign(); jas.drawLayer(gambar, { x, y, w, pola: 'depan_kiri', technique: 'bordir', colors: [...] }); jas.updateDesign();
//   await jas.setLabelLogo('tekstur/label_logo.png');   // label brand di furing punggung dalam, di bawah pita leher (bawaan: logo dari alma.json)
//   jas.setBis({ aktif: true, warna: '#c9c7c2', lebarCm: 1, lengan: 2, lenganLetakCm: 10, lenganJarakCm: 1 });   // bis (list) di tepi kerah, lapel, tepi depan & kelim depan, dan pita di lengan
//   jas.setBis({ sakuAtas: false, sakuBawah: true, bentukBawah: 'U' });   // bis saku atas (dada) & saku bawah terpisah; bentukAtas / bentukBawah: 'U' (sisi & bawah) atau 'atas'; saku bibir dada selalu garis mulut saku
//
// Kanvas desain memakai tata letak pola di alma.json: 150×150 cm, x ke kanan, y ke bawah. Kiri/kanan = sisi pemakai.

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export const PARTS = ['Badan', 'Lengan', 'Kerah', 'Saku', 'TutupSaku', 'Kancing', 'KancingBesi', 'Furing'];      // Kerah = kerah + lapel; Saku = kain saku & bibirnya; KancingBesi = kancing jepret di tutup saku
export const FABRIC_PARTS = ['Badan', 'Lengan', 'Kerah', 'Saku', 'TutupSaku'];                     // kain luar (setFabricColor); furing dan kancing diatur sendiri
const KAIN_SAKU = ['Saku', 'TutupSaku'];
export const SAKU_SUDUT = { bulat: 'Sudut bulat', miring: 'Sudut miring', siku: 'Sudut siku' };       // saku & tutupnya selalu bersudut sama
const BERSISI_DALAM = [];      // sisi dalam jas = furing (bagian sendiri)

// Perpindahan sudut pandang: kamera diputar mengelilingi sumbu Y lewat jalur terpendek (azimut), sudut naik dan jarak di-lerp.
// (Melerp vektor arah lurus lalu menormalkannya membuat kamera melintas lewat atas kepala baju saat depan <-> belakang.)
function orbitLerp(from, to, e, out = new THREE.Vector3()) {
  const rf = from.length() || 1, rt = to.length() || 1;
  const af = Math.atan2(from.x, from.z), at = Math.atan2(to.x, to.z);
  const ef = Math.asin(THREE.MathUtils.clamp(from.y / rf, -1, 1)), et = Math.asin(THREE.MathUtils.clamp(to.y / rt, -1, 1));
  let da = at - af; da -= Math.round(da / (2 * Math.PI)) * 2 * Math.PI;      // jalur terpendek, paling jauh setengah putaran
  const a = af + da * e, el = THREE.MathUtils.lerp(ef, et, e), r = THREE.MathUtils.lerp(rf, rt, e);
  return out.set(Math.sin(a) * Math.cos(el) * r, Math.sin(el) * r, Math.cos(a) * Math.cos(el) * r);
}

const VIEWS = {               // arah kamera (three: depan PDH menghadap +z, kiri pemakai = +x)
  depan: [0, 0.1, 1], belakang: [0, 0.1, -1], kiri: [1, 0.1, 0.16], kanan: [-1, 0.1, 0.16],   // lengan jas jatuh tegak
};

// Tekstur "serat kain" dibuat di browser (tanpa file tambahan). Satu tile dipakai pada dua skala:
// kecil (±8 cm, benang & serat, terlihat saat didekati) dan besar (±37 cm, belang halus, terlihat dari jauh).
//   R = belang serat (acak ke segala arah)      G = garis benang searah lusi (memanjang sejajar v)
//   B, A = kemiringan relief serat (untuk normal), 0,5 = rata
function makeFabricTexture(n = 512, seed = 20261217) {
  const N = n * n; let s = seed >>> 0;
  const rnd = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
  const layer = (nx, ny, out, w) => {          // value noise periodik, kisi nx × ny, dijumlahkan ke out
    const g = new Float32Array(nx * ny); for (let i = 0; i < g.length; i++) g[i] = rnd() - 0.5;
    for (let y = 0; y < n; y++) {
      const fy = (y / n) * ny, y0 = Math.floor(fy), ty = fy - y0, sy = ty * ty * (3 - 2 * ty), ya = (y0 % ny) * nx, yb = ((y0 + 1) % ny) * nx;
      for (let x = 0; x < n; x++) {
        const fx = (x / n) * nx, x0 = Math.floor(fx), tx = fx - x0, sx = tx * tx * (3 - 2 * tx), xa = x0 % nx, xb = (x0 + 1) % nx;
        out[y * n + x] += w * ((g[ya + xa] * (1 - sx) + g[ya + xb] * sx) * (1 - sy) + (g[yb + xa] * (1 - sx) + g[yb + xb] * sx) * sy);
      }
    }
  };
  const belang = new Float32Array(N), garis = new Float32Array(N);
  for (const [k, w] of [[6, 0.35], [12, 0.8], [24, 1.0], [48, 1.0], [96, 0.8], [192, 0.5]]) layer(k, k, belang, w);
  for (const [kx, ky, w] of [[96, 5, 0.6], [192, 8, 1.0], [256, 16, 0.7]]) layer(kx, ky, garis, w);
  const norm = (a) => { let m = 0, q = 0; for (let i = 0; i < N; i++) m += a[i]; m /= N; for (let i = 0; i < N; i++) { a[i] -= m; q += a[i] * a[i]; } q = Math.sqrt(q / N) || 1; for (let i = 0; i < N; i++) a[i] /= q; };
  norm(belang); norm(garis);                    // rata-rata 0, simpangan baku 1
  const px = new Uint8Array(N * 4), b8 = (v) => Math.max(0, Math.min(255, Math.round(127.5 + v * 127.5)));
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = y * n + x, xl = y * n + ((x + n - 1) % n), xr = y * n + ((x + 1) % n), yu = ((y + n - 1) % n) * n + x, yd = ((y + 1) % n) * n + x;
    const h = (j) => belang[j] * 0.7 + garis[j] * 0.6;                    // tinggi relief
    px[i * 4] = b8(belang[i] / 3.2); px[i * 4 + 1] = b8(garis[i] / 3.2);  // ±3,2 simpangan baku muat di 0..255
    px[i * 4 + 2] = b8(-(h(xr) - h(xl)) * 0.9); px[i * 4 + 3] = b8(-(h(yd) - h(yu)) * 0.9);
  }
  const t = new THREE.DataTexture(px, n, n, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.NoColorSpace;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.flipY = false;
  t.needsUpdate = true;
  return t;
}

// ---------- teknik cetak: sablon & bordir ----------
// Tiap gambar bisa diberi teknik; untuk bordir tiap warna gambar punya jenis tusukan dan arah benangnya sendiri.
export const TECHNIQUES = { sablon_dtf: 'Sablon DTF', sablon_plastisol: 'Sablon plastisol', bordir: 'Bordir langsung', bordir_3d: 'Bordir 3D (timbul)', bordir_tempel: 'Bordir tempel (emblem)' };
export const STITCHES = { arsir: 'Arsiran', tarik: 'Tarikan', kontur: 'Kontur (ikut bentuk)' };
// Tebal benang bordir (threadSize pada drawLayer). Angka = kelipatan benang halus (±0,4 mm per helai); boleh juga angka 0,9..2,1.
export const THREAD_SIZES = { halus: 'Halus', sedang: 'Sedang', tebal: 'Tebal' };
const UKURAN_BENANG = { halus: 1, sedang: 1.5, tebal: 2 };
const ukuranBenang = (v) => { const n = typeof v === 'number' ? v : UKURAN_BENANG[v] ?? 1.5; return Math.max(0.9, Math.min(2.1, n || 1.5)); };
const TIPE = { sablon_dtf: 1, sablon_plastisol: 2, arsir: 3, tarik: 4, kontur: 5, kain_tempel: 6, tepi_tempel: 7, satin_3d: 8 };      // satin_3d: warna yang dibordir 3D (tusukan satin melintang garis, otomatis)
const hex2rgb = (h) => { const n = parseInt(String(h || '').replace('#', ''), 16) || 0; return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const rgb2hex = (r, g, b) => '#' + ((1 << 24) | (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(b)).toString(16).slice(1);
const srcSize = (s) => [s.naturalWidth || s.videoWidth || s.width || 1, s.naturalHeight || s.videoHeight || s.height || 1];
const sstep = (x) => { const t = Math.max(0, Math.min(1, x)); return t * t * (3 - 2 * t); };

// Daftar warna sebuah gambar (paling banyak `max`), urut dari yang paling luas: [{ hex, share, stroke }].
export function analyzeColors(src, max = 8) {
  const [sw, sh] = srcSize(src), f = Math.min(1, 400 / Math.max(sw, sh));
  const w = Math.max(1, Math.round(sw * f)), h = Math.max(1, Math.round(sh * f));
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(src, 0, 0, w, h);
  const px = x.getImageData(0, 0, w, h).data, bins = new Map(); let total = 0;
  for (let i = 0; i < px.length; i += 4) {
    if (px[i + 3] < 128) continue; total++;
    const k = ((px[i] >> 3) << 10) | ((px[i + 1] >> 3) << 5) | (px[i + 2] >> 3), b = bins.get(k);
    if (b) { b[0]++; b[1] += px[i]; b[2] += px[i + 1]; b[3] += px[i + 2]; } else bins.set(k, [1, px[i], px[i + 1], px[i + 2]]);
  }
  if (!total) return [];
  const pal = [];
  for (const b of [...bins.values()].sort((p, q) => q[0] - p[0])) {
    if (pal.length && b[0] / total < 0.003) break;                 // sisanya hanya pinggiran halus antarwarna
    const c3 = [b[1] / b[0], b[2] / b[0], b[3] / b[0]];
    if (pal.some((p) => (p.c[0] - c3[0]) ** 2 + (p.c[1] - c3[1]) ** 2 + (p.c[2] - c3[2]) ** 2 < 52 * 52)) continue;
    pal.push({ c: c3, n: 0 }); if (pal.length >= max) break;
  }
  const lab = new Int8Array(w * h).fill(-1);
  for (let i = 0; i < px.length; i += 4) {
    if (px[i + 3] < 128) continue; let bj = 0, bd = 1e9;
    for (let j = 0; j < pal.length; j++) { const p = pal[j].c, d = (p[0] - px[i]) ** 2 + (p[1] - px[i + 1]) ** 2 + (p[2] - px[i + 2]) ** 2; if (d < bd) { bd = d; bj = j; } }
    pal[bj].n++; lab[i >> 2] = bj;
  }
  for (const p of pal) p.tepi = 0;                                  // keliling tiap warna, untuk memperkirakan lebar garisnya
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const l = lab[y * w + x]; if (l < 0) continue;
    if (x === 0 || lab[y * w + x - 1] !== l) pal[l].tepi++; if (x === w - 1 || lab[y * w + x + 1] !== l) pal[l].tepi++;
    if (y === 0 || lab[y * w + x - w] !== l) pal[l].tepi++; if (y === h - 1 || lab[y * w + x + w] !== l) pal[l].tepi++;
  }
  // stroke = perkiraan lebar garis warna itu sebagai bagian dari lebar gambar (kalikan lebar gambar di kain untuk mendapat cm)
  return pal.filter((p, j) => j === 0 || p.n / total >= 0.005).sort((p, q) => q.n - p.n).map((p) => ({ hex: rgb2hex(...p.c), share: p.n / total, stroke: (2 * p.n) / Math.max(1, p.tepi) / w }));
}

// Jarak (piksel) dari tiap piksel bernilai 1 ke piksel bernilai 0 terdekat; 0 di piksel bernilai 0.
function jarakDalam(mask, w, h) {
  const n = Math.max(w, h), INF = 1e20, f = new Float64Array(n), dd = new Float64Array(n), v = new Int32Array(n), z = new Float64Array(n + 1), g = new Float64Array(w * h);
  for (let i = 0; i < w * h; i++) g[i] = mask[i] ? INF : 0;
  const run = (len) => {
    let k = 0; v[0] = 0; z[0] = -INF; z[1] = INF;
    for (let q = 1; q < len; q++) {
      let s;
      for (;;) { const p = v[k]; s = ((f[q] + q * q) - (f[p] + p * p)) / (2 * q - 2 * p); if (s <= z[k] && k > 0) k--; else break; }
      k++; v[k] = q; z[k] = s; z[k + 1] = INF;
    }
    k = 0;
    for (let q = 0; q < len; q++) { while (z[k + 1] < q) k++; const p = v[k]; dd[q] = (q - p) * (q - p) + f[p]; }
  };
  for (let x = 0; x < w; x++) { for (let y = 0; y < h; y++) f[y] = g[y * w + x]; run(h); for (let y = 0; y < h; y++) g[y * w + x] = dd[y]; }
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) { const o = y * w; for (let x = 0; x < w; x++) f[x] = g[o + x]; run(w); for (let x = 0; x < w; x++) out[o + x] = Math.sqrt(Math.min(dd[x], 1e12)); }
  return out;
}

// Olah satu gambar menjadi bahan efek. Bagian berat (jarak ke tepi, relief) hanya dihitung ulang bila ukuran, teknik,
// daftar warna atau pilihan 3D berubah; jenis tusukan, arah benang, warna benang dan sudut putar cukup lewat atur() yang ringan.
function buatBahanFx(src, wPx, hPx, o) {
  const sc = Math.max(1, Math.min(4, Math.floor(448 / Math.max(wPx, hPx))));     // kerja di resolusi lebih halus untuk gambar kecil
  const mm = 1 / (o.pxPerMm * sc);                                               // mm per piksel kerja
  const tek = o.technique, tempel = tek === 'bordir_tempel', bordir = tek === 'bordir' || tek === 'bordir_3d' || tempel;
  const marginMm = o.marginMm, borderMm = o.borderMm, TUTUP = 5;                 // lekuk sempit di garis luar emblem ditutup (mm)
  const pad = Math.ceil(((tempel ? marginMm + TUTUP : 0) + 2.5) / mm) + 2;
  const iw = Math.max(1, Math.round(wPx * sc)), ih = Math.max(1, Math.round(hPx * sc)), W = iw + 2 * pad, H = ih + 2 * pad, N = W * H;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const cx = cv.getContext('2d', { willReadFrequently: true }); cx.imageSmoothingQuality = 'high'; cx.drawImage(src, pad, pad, iw, ih);
  const px = cx.getImageData(0, 0, W, H).data;                                   // melempar galat bila gambar lintas-asal tanpa CORS
  const sil = new Uint8Array(N), luar = new Uint8Array(N), a8 = new Uint8Array(N);
  for (let i = 0; i < N; i++) { a8[i] = px[i * 4 + 3]; sil[i] = a8[i] > 127 ? 1 : 0; }
  const toMm = (a) => { for (let i = 0; i < N; i++) a[i] = Math.max(0, a[i] - 0.5) * mm; return a; };
  // Garis tipis: poros (garis tengah) dari bagian mask yang lebarnya kurang dari `wt` piksel, lalu jarak tiap piksel ke poros itu.
  // Dipakai untuk menebalkan garis yang terlalu tipis untuk dibordir, dan menandai garis halus pada sablon.
  const keGarisTipis = (m, wt) => {
    const d = jarakDalam(m, W, H), k = Math.ceil((wt + 1) / 2), thr = (wt + 1) / 2, a = new Float32Array(N), b = new Float32Array(N);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let v = 0; for (let q = Math.max(0, x - k), e = Math.min(W - 1, x + k); q <= e; q++) { const t = d[y * W + q]; if (t > v) v = t; } a[y * W + x] = v; }
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let v = 0; for (let q = Math.max(0, y - k), e = Math.min(H - 1, y + k); q <= e; q++) { const t = a[q * W + x]; if (t > v) v = t; } b[y * W + x] = v; }
    const bukan = new Uint8Array(N).fill(1); let n = 0;
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
      const i = y * W + x, v = d[i]; if (!m[i] || b[i] >= thr) continue;
      if (v >= d[i - 1] && v >= d[i + 1] && v >= d[i - W] && v >= d[i + W]) { bukan[i] = 0; n++; }
    }
    return n ? jarakDalam(bukan, W, H) : null;
  };
  const kanvasMm = 1 / o.pxPerMm;                                                // mm per piksel kanvas desain
  let dSil = null, dOut = null, halus = null;
  const ukurSil = () => { for (let i = 0; i < N; i++) luar[i] = 1 - sil[i]; dSil = toMm(jarakDalam(sil, W, H)); dOut = toMm(jarakDalam(luar, W, H)); };
  if (!bordir) {                                                                 // sablon: garis yang lebih tipis dari ±1,6 piksel kanvas dibiarkan lembut (tidak ditegaskan), supaya tidak putus-putus
    const dt = keGarisTipis(sil, 1.6 * sc);
    if (dt) { halus = new Uint8Array(N); for (let i = 0; i < N; i++) if (dt[i] <= 1.6 * sc) halus[i] = 1; }
    ukurSil();
  }

  // warna -> nomor warna (label) per piksel
  const pal = bordir ? o.hexes.map(hex2rgb) : [];
  let lab = null, dReg = null;
  if (bordir) {
    lab = new Int8Array(N).fill(-1);
    for (let i = 0; i < N; i++) {
      if (!sil[i]) continue; let bj = 0, bd = 1e9;
      for (let j = 0; j < pal.length; j++) { const p = pal[j], d = (p[0] - px[i * 4]) ** 2 + (p[1] - px[i * 4 + 1]) ** 2 + (p[2] - px[i * 4 + 2]) ** 2; if (d < bd) { bd = d; bj = j; } }
      lab[i] = bj;
    }
    if (pal.length > 2) {                                                        // piksel peralihan di tepi halus (campuran dua warna) ikut salah satu dari dua warna tetangganya, bukan warna ketiga yang kebetulan mirip
      const err = new Float32Array(N), l2 = lab.slice(), ada = new Uint8Array(pal.length);
      for (let i = 0; i < N; i++) if (lab[i] >= 0) { const q = pal[lab[i]]; err[i] = Math.hypot(q[0] - px[i * 4], q[1] - px[i * 4 + 1], q[2] - px[i * 4 + 2]); }
      for (let y = 2; y < H - 2; y++) for (let x = 2; x < W - 2; x++) {
        const i = y * W + x, L = lab[i]; if (L < 0 || err[i] < 40) continue;
        ada.fill(0); let n = 0;
        for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const k = i + dy * W + dx, l = lab[k]; if (l >= 0 && l !== L && err[k] < 24 && !ada[l]) { ada[l] = 1; n++; } }
        if (n < 2) continue;
        const c0 = px[i * 4], c1 = px[i * 4 + 1], c2 = px[i * 4 + 2]; let best = -1, bd = err[i] * 0.5;
        for (let a = 0; a < pal.length; a++) if (ada[a]) for (let b = a + 1; b < pal.length; b++) if (ada[b]) {
          const A = pal[a], B = pal[b], v0 = B[0] - A[0], v1 = B[1] - A[1], v2 = B[2] - A[2];
          const t = Math.max(0, Math.min(1, ((c0 - A[0]) * v0 + (c1 - A[1]) * v1 + (c2 - A[2]) * v2) / (v0 * v0 + v1 * v1 + v2 * v2 || 1)));
          const dd = Math.hypot(c0 - A[0] - t * v0, c1 - A[1] - t * v1, c2 - A[2] - t * v2);
          if (dd < bd) { bd = dd; best = t < 0.5 ? a : b; }
        }
        if (best >= 0) l2[i] = best;
      }
      lab = l2;
    }
    if (pal.length > 1) {                                                        // buang bintik satu-dua piksel (sisa kompresi gambar)
      const l2 = lab.slice(), cnt = new Uint8Array(pal.length);
      for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
        const i = y * W + x; if (lab[i] < 0) continue; cnt.fill(0); let best = lab[i], bn = 0;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const l = lab[i + dy * W + dx]; if (l >= 0 && ++cnt[l] > bn) { bn = cnt[l]; best = l; } }
        if (cnt[lab[i]] < 3) l2[i] = best;
      }
      lab = l2;
    }
    {                                                                            // garis yang terlalu tipis untuk dibordir ditebalkan (seperti saat logo didigitasi): minimal ±1 mm
      const wt = Math.max(0.9, 1.35 * kanvasMm) / mm, m = new Uint8Array(N);
      for (let j = 0; j < pal.length; j++) {
        let ada = false; for (let i = 0; i < N; i++) { m[i] = lab[i] === j ? 1 : 0; ada ||= !!m[i]; }
        const dt = ada ? keGarisTipis(m, wt) : null; if (!dt) continue;
        for (let i = 0; i < N; i++) if (dt[i] <= (wt - 1) / 2) { lab[i] = j; sil[i] = 1; a8[i] = 255; }
      }
    }
    ukurSil();
    dReg = new Float32Array(N);
    if (pal.length === 1) dReg.set(dSil);
    else { const m = new Uint8Array(N); for (let j = 0; j < pal.length; j++) { let ada = false; for (let i = 0; i < N; i++) { m[i] = lab[i] === j ? 1 : 0; ada ||= !!m[i]; } if (!ada) continue; const d = toMm(jarakDalam(m, W, H)); for (let i = 0; i < N; i++) if (m[i]) dReg[i] = d[i]; } }
    for (let pass = Math.ceil(0.9 / mm) + 1; pass > 0; pass--) {                 // lebarkan label sedikit ke luar, menutup tepi halus gambar
      const l2 = lab.slice();
      for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const i = y * W + x; if (lab[i] >= 0) continue; const a = lab[i - 1], b = lab[i + 1], c = lab[i - W], d = lab[i + W]; l2[i] = a >= 0 ? a : b >= 0 ? b : c >= 0 ? c : d; }
      lab = l2;
    }
  }
  // bordir 3D: arah benang satin = melintang lebar garis. Diambil dari arah lereng jarak-ke-tepi (sudut ganda, jadi tidak berbalik
  // di poros garis), dihaluskan ±1 mm supaya berbelok perlahan di tikungan, lalu dibulatkan per 10° (seperti digitasi satin).
  let arahS = null;
  if (bordir && o.raised.some(Boolean)) {
    const c2 = new Float32Array(N), s2 = new Float32Array(N), t1 = new Float32Array(N), r = Math.max(1, Math.round(0.7 / mm)), lb = 2 * r + 1;
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
      const i = y * W + x, l = lab[i]; if (l < 0 || !o.raised[l]) continue;
      const gx = dReg[i + 1] - dReg[i - 1], gy = dReg[i + W] - dReg[i - W]; c2[i] = gx * gx - gy * gy; s2[i] = 2 * gx * gy;
    }
    for (const a of [c2, s2]) for (let pass = 0; pass < 3; pass++) {
      for (let y = 0; y < H; y++) { const o2 = y * W; let sum = 0; for (let x = -r; x <= r; x++) sum += a[o2 + Math.min(W - 1, Math.max(0, x))]; for (let x = 0; x < W; x++) { t1[o2 + x] = sum / lb; sum += a[o2 + Math.min(W - 1, x + r + 1)] - a[o2 + Math.max(0, x - r)]; } }
      for (let x = 0; x < W; x++) { let sum = 0; for (let y = -r; y <= r; y++) sum += t1[Math.min(H - 1, Math.max(0, y)) * W + x]; for (let y = 0; y < H; y++) { a[y * W + x] = sum / lb; sum += t1[Math.min(H - 1, y + r + 1) * W + x] - t1[Math.max(0, y - r) * W + x]; } }
    }
    const lang = Math.PI / 18; arahS = new Float32Array(N);
    for (let i = 0; i < N; i++) arahS[i] = Math.round((0.5 * Math.atan2(s2[i], c2[i])) / lang) * lang;      // arah di kanvas gambar (radian)
  }
  // emblem bordir tempel: garis luar gambar dilebarkan, lekuk sempit dan lubang ditutup
  let dP = null;
  if (tempel) {
    const dil = new Uint8Array(N), lim = marginMm + TUTUP;
    for (let i = 0; i < N; i++) dil[i] = sil[i] || dOut[i] <= lim ? 1 : 0;
    const seen = new Uint8Array(N), q = new Int32Array(N); let qa = 0, qb = 0;
    const push = (i) => { if (!dil[i] && !seen[i]) { seen[i] = 1; q[qb++] = i; } };
    for (let x = 0; x < W; x++) { push(x); push((H - 1) * W + x); } for (let y = 0; y < H; y++) { push(y * W); push(y * W + W - 1); }
    while (qa < qb) { const i = q[qa++], x = i % W; if (x > 0) push(i - 1); if (x < W - 1) push(i + 1); if (i >= W) push(i - W); if (i < N - W) push(i + W); }
    for (let i = 0; i < N; i++) if (!dil[i] && !seen[i]) dil[i] = 1;
    dP = toMm(jarakDalam(dil, W, H)); for (let i = 0; i < N; i++) dP[i] -= TUTUP;      // > 0 di dalam emblem
  }
  // relief (mm), jenis bidang, jarak ke tepi bidang
  const JENIS = { sablon: 1, logo: 2, kain: 3, tepi: 4 };
  const hgt = new Float32Array(N), jenis = new Uint8Array(N), dch = new Uint8Array(N), aA = new Uint8Array(N), dalam8 = new Uint8Array(N), cincin8 = new Uint8Array(N);
  const kubah = (x) => { const t = 1 - Math.min(1, Math.max(0, x)); return Math.sqrt(1 - t * t); }, jepit = (x) => Math.max(0, Math.min(1, x));
  for (let i = 0; i < N; i++) {
    const l = lab ? lab[i] : -1; let h = 0, t = 0, d = 0, cov = sil[i] ? 1 : jepit(1 - (dOut[i] - 1.0) / 0.8);
    if (tek === 'sablon_dtf') { h = 0.07 * sstep(dSil[i] / 0.2); t = sil[i] || dOut[i] <= 0.8 ? JENIS.sablon : 0; d = dSil[i]; }
    else if (tek === 'sablon_plastisol') { h = 0.3 * sstep(dSil[i] / 0.3); t = sil[i] || dOut[i] <= 0.8 ? JENIS.sablon : 0; d = dSil[i]; }
    else if (bordir) {
      const hb = sil[i] && l >= 0 ? 0.5 * sstep(dSil[i] / 0.45) * (0.7 + 0.3 * sstep(dReg[i] / 0.35)) + (o.raised[l] ? 1.8 * kubah(dReg[i] / 2.0) : 0) : 0;
      if (tempel) {
        const p = dP[i];
        h = (p > 0 ? 0.9 * sstep(p / 0.3) + 0.6 * Math.sin(Math.PI * jepit(p / borderMm)) : 0) + hb;
        cov = jepit((p + 1.8) / 0.8); dalam8[i] = Math.round(jepit(p / mm + 0.5) * 255); cincin8[i] = Math.round(jepit((borderMm - p) / mm + 0.5) * 255);
        if (sil[i] && l >= 0) { t = JENIS.logo; d = dReg[i]; } else if (p > -0.8) { t = p < borderMm ? JENIS.tepi : JENIS.kain; d = Math.max(0, t === JENIS.tepi ? p : Math.min(p - borderMm, dOut[i])); }
      } else { h = hb; if (l >= 0) { t = JENIS.logo; d = dReg[i]; } }
    }
    hgt[i] = h; jenis[i] = t; dch[i] = Math.max(0, Math.min(255, Math.round((d / 8) * 255))); aA[i] = Math.round(cov * 255);
  }
  // haluskan relief (±0,35 mm) lalu ambil lerengnya
  const sig = Math.max(0.8, 0.35 / mm), tmp = new Float32Array(N);
  for (let pass = Math.max(1, Math.round(2 * sig * sig)); pass > 0; pass--) {
    for (let y = 0; y < H; y++) { const o2 = y * W; tmp[o2] = hgt[o2]; tmp[o2 + W - 1] = hgt[o2 + W - 1]; for (let x = 1; x < W - 1; x++) tmp[o2 + x] = (hgt[o2 + x - 1] + 2 * hgt[o2 + x] + hgt[o2 + x + 1]) * 0.25; }
    for (let x = 0; x < W; x++) { hgt[x] = tmp[x]; hgt[N - W + x] = tmp[N - W + x]; }
    for (let y = 1; y < H - 1; y++) { const o2 = y * W; for (let x = 0; x < W; x++) hgt[o2 + x] = (tmp[o2 + x - W] + 2 * tmp[o2 + x] + tmp[o2 + x + W]) * 0.25; }
  }
  // Bayangan sekitar: bagian yang lebih rendah dari sekelilingnya (kain di kaki bordir timbul, tepi emblem) sedikit lebih gelap,
  // sebanding dengan beda tingginya. Tidak bergantung arah lampu, jadi timbulnya tetap terbaca dari depan dan pada garis tipis.
  const ao8 = new Uint8ClampedArray(N * 4);
  {
    const r = Math.max(1, Math.round(0.6 / mm)), a = Float32Array.from(hgt), b = new Float32Array(N), lebar = 2 * r + 1;
    for (let pass = 0; pass < 3; pass++) {
      for (let y = 0; y < H; y++) { const o2 = y * W; let sum = 0; for (let x = -r; x <= r; x++) sum += a[o2 + Math.min(W - 1, Math.max(0, x))]; for (let x = 0; x < W; x++) { b[o2 + x] = sum / lebar; sum += a[o2 + Math.min(W - 1, x + r + 1)] - a[o2 + Math.max(0, x - r)]; } }
      for (let x = 0; x < W; x++) { let sum = 0; for (let y = -r; y <= r; y++) sum += b[Math.min(H - 1, Math.max(0, y)) * W + x]; for (let y = 0; y < H; y++) { a[y * W + x] = sum / lebar; sum += b[Math.min(H - 1, y + r + 1) * W + x] - b[Math.max(0, y - r) * W + x]; } }
    }
    for (let i = 0; i < N; i++) { ao8[i * 4 + 2] = 255 * Math.min(1, Math.max(0, (a[i] - hgt[i]) * 1.1)); ao8[i * 4 + 3] = 255; }
  }
  const gx = new Float32Array(N), gy = new Float32Array(N), k2 = 1 / (2 * mm);
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const i = y * W + x; gx[i] = (hgt[i + 1] - hgt[i - 1]) * k2; gy[i] = (hgt[i + W] - hgt[i - W]) * k2; }

  const kanvas = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; };
  const bahan = { W, H, sc, pad, wPx, warnaKanvas: bordir ? kanvas() : null, A: kanvas(), B: kanvas(), S: kanvas(), versi: 0, kunci: '' };
  bahan.S.getContext('2d').putImageData(new ImageData(ao8, W, H), 0, 0);
  if (bordir) { bahan.tinggi = hgt; bahan.tinggiMaks = hgt.reduce((m, v) => (v > m ? v : m), 0); }      // tinggi relief (mm) untuk lapisan timbul (lihat bangunRelief)
  // Bagian ringan: warna benang, jenis tusukan dan arah per warna, warna emblem, sudut putar gambar.
  bahan.atur = (r) => {
    const kunci = JSON.stringify(r); if (kunci === bahan.kunci) return; bahan.kunci = kunci; bahan.versi++;
    const rr = (r.rot * Math.PI) / 180, cs = Math.cos(rr), sn = Math.sin(rr), A = new Uint8ClampedArray(N * 4), B = new Uint8ClampedArray(N * 4), col = bordir ? new Uint8ClampedArray(N * 4) : null;
    const arahK = (a0) => { let m = (a0 + rr) % Math.PI; if (m < 0) m += Math.PI; return Math.round((m / Math.PI) * 255) % 255; };      // arah satin (radian, kanvas gambar) + putaran gambar
    const sudut = (deg) => { const a = (-deg * Math.PI) / 180 + rr; let m = a % Math.PI; if (m < 0) m += Math.PI; return Math.round((m / Math.PI) * 255) % 255; };     // arah di layar: 0° mendatar, 45° naik ke kanan
    const sW = pal.map((_, j) => sudut(+r.angles[j] || 0)), kode = pal.map((_, j) => (o.raised[j] ? TIPE.satin_3d : TIPE[r.stitches[j]] || TIPE.arsir)), benang = pal.map((_, j) => hex2rgb(r.threads[j] || o.hexes[j]));
    const sKain = sudut(45), kain = hex2rgb(r.cloth), tepi = hex2rgb(r.border), kTepi = Math.round(borderMm * 50), kSablon = TIPE[tek];
    const tb = Math.max(-10, Math.min(10, Math.round((r.size - 1.5) / 0.06)));      // tebal benang, disimpan di kanal hijau di samping jenis (jenis × 24 ± 10)
    for (let i = 0; i < N; i++) {
      const j = i * 4, t = jenis[i], l = lab ? lab[i] : -1;
      A[j] = 128 - 56.1 * (gx[i] * cs - gy[i] * sn); A[j + 1] = 128 - 56.1 * (gx[i] * sn + gy[i] * cs); A[j + 2] = dch[i]; A[j + 3] = aA[i];
      if (t === JENIS.sablon) { B[j] = halus && halus[i] ? 255 : 0; B[j + 1] = kSablon * 24; B[j + 3] = 255; }      // kanal biru peta B dipakai untuk bayangan sekitar (lihat S)
      else if (t === JENIS.logo) { B[j] = arahS && o.raised[l] ? arahK(arahS[i]) : sW[l]; B[j + 1] = kode[l] * 24 + tb; B[j + 3] = 255; }
      else if (t) { B[j] = t === JENIS.kain ? sKain : kTepi; B[j + 1] = t === JENIS.kain ? TIPE.kain_tempel * 24 : TIPE.tepi_tempel * 24 + tb; B[j + 3] = 255; }
      if (!col) continue;
      if (tempel) {
        const c = cincin8[i] / 255, a = l >= 0 ? a8[i] / 255 : 0, u = l >= 0 ? benang[l] : kain;
        for (let q = 0; q < 3; q++) { const dasar = kain[q] + (tepi[q] - kain[q]) * c; col[j + q] = dasar + (u[q] - dasar) * a; }
        col[j + 3] = dalam8[i];
      } else if (l >= 0) { const u = benang[l]; col[j] = u[0]; col[j + 1] = u[1]; col[j + 2] = u[2]; col[j + 3] = a8[i]; }
    }
    bahan.A.getContext('2d').putImageData(new ImageData(A, W, H), 0, 0); bahan.B.getContext('2d').putImageData(new ImageData(B, W, H), 0, 0);
    if (col) bahan.warnaKanvas.getContext('2d').putImageData(new ImageData(col, W, H), 0, 0);
  };
  return bahan;
}

function patchShader(shader, u, defines) {
  Object.assign(shader.uniforms, u);
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\n#ifdef PDH_DESIGN\n\tvarying vec3 vRefPos;\n#endif\nvarying vec2 vBisS;\n#ifdef JAS_REKAT\n\tattribute vec4 rekat; varying vec4 vRekat;\n#endif')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\n#ifdef PDH_DESIGN\n\tvRefPos = transformed;\n#endif\n#ifdef JAS_REKAT\n\tvRekat = rekat;\n#endif\n#ifdef USE_UV1\n\tvBisS = uv1;\n#else\n\tvBisS = vec2( 0.0 );\n#endif');
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>
uniform sampler2D uDesign; uniform float uDesignOn;
uniform sampler2D uDetailMap; uniform float uDetailRepeat; uniform vec2 uDetailScale;
uniform float uInkFlatten; uniform float uInkRoughness; uniform float uAOStrength; uniform float uAODirect; uniform float uBounce;
uniform sampler2D uGrainMap; uniform vec2 uGrainRep; uniform float uGrain; uniform float uGrainBump; uniform float uFiberFloor;
float inkA = 0.0;
float kBis = 0.0;
uniform float uBisOn; uniform float uBisSaku; uniform float uBisW; uniform float uBisWS; uniform vec3 uBisCol; uniform vec4 uBisLengan;
varying vec2 vBisS;
float bisJahit( float e, float f, float s, float fs ) {	// benang jahitan putus-putus: e = jarak melintang ke garis jahitan (mm), s = posisi sepanjang garis (mm); langkah 3,2 mm, benang 2,4 mm
	fs = max( fs, 1e-3 ); float ph = fract( s / 3.2 ) * 3.2;
	float putus = mix( 0.75, smoothstep( 0.0, fs, ph ) * ( 1.0 - smoothstep( 2.4 - fs, 2.4, ph ) ), clamp( ( 1.4 - fs ) / 0.7, 0.0, 1.0 ) );      // jauh: rata-rata (tanpa kedip)
	return ( 1.0 - smoothstep( 0.2, 0.2 + f, abs( e ) ) ) * putus * clamp( 0.6 / f - 0.5, 0.0, 1.0 );
}
vec2 bisTepi( float d, float w, float on, float s ) {	// bis yang membungkus tepi kain: d = jarak ke tepi (mm), w = lebar bis, s = posisi sepanjang jalur (mm); kembali (tertutup, benang jahitan)
	float f = max( fwidth( d ), 0.03 ), k = ( 1.0 - smoothstep( w - 0.6 * f, w + 0.6 * f, d ) ) * on * step( d, 24.5 );
	return vec2( k, bisJahit( d - ( w - 1.5 ), f, s, fwidth( s ) ) * k );      // jahitan 1,5 mm dari tepi dalam bis
}
float kGrain = 0.0; vec2 kGrainN = vec2( 0.0 );
#ifdef PDH_DESIGN
	// teknik cetak (sablon / bordir). uFxA: rg = lereng relief, b = jarak ke tepi warna (0..8 mm). uFxB: r = arah benang, g = jenis, b = benih
	uniform sampler2D uFxA; uniform sampler2D uFxB; uniform float uFxOn; uniform float uFxMm;
	float fxK = 0.0, fxFlat = 0.0, fxRough = 0.6, fxSpec = 0.0, fxAniso = 0.0, fxThread = 0.0, fxAO = 0.0;
	vec2 fxN = vec2( 0.0 ), fxDir = vec2( 1.0, 0.0 );
	// acak tanpa sin(): sin() dari angka besar di GPU iPad/HP menghasilkan pola garis-garis (Hoskins, hash without sine)
	float fxHash( float p ) { p = fract( p * 0.1031 ); p *= p + 33.33; p *= p + p; return fract( p ); }
	float fxHash2( vec2 p ) { vec3 p3 = fract( vec3( p.xyx ) * 0.1031 ); p3 += dot( p3, p3.yzx + 33.33 ); return fract( ( p3.x + p3.y ) * p3.z ); }
	// pita reflektif: uRefBadan x = atas tumpukan dada, y = bawah tumpukan pinggang, z = tengah pita bahu (|x|), w = batas bawah pita bahu (cm, koordinat model)
	// uRefLengan x = bawah tumpukan 1, y = tengah tumpukan 2 (cm dari ujung lengan, di pola). uRefLebar: pita, tepi, ada tepi bawah, ada tepi atas
	uniform float uRefPart; uniform float uRefOn; uniform float uRefNight; uniform vec4 uRefBadan; uniform vec4 uRefLengan; uniform vec4 uRefLebar;
	uniform vec3 uRefTepiCol; uniform float uRefHem[ 64 ]; uniform vec4 uRefHemU;
	varying vec3 vRefPos;
	float refTape = 0.0, refTepi = 0.0;
	// t: cm dari tepi bawah tumpukan (tepi bawah + pita + tepi atas); hasil: pita, tepi stabilo, garis jahitan, garis bayangan tepi
	vec4 refKelas( float t, float along, float fwT ) {
		float eB = uRefLebar.y * uRefLebar.z, eT = uRefLebar.y * uRefLebar.w, w = uRefLebar.x, H = eB + w + eT, fw = clamp( fwT, 1e-4, 1.0 ) * 0.7;
		float dalam = smoothstep( - fw, fw, t ) * ( 1.0 - smoothstep( H - fw, H + fw, t ) );
		float pita = smoothstep( eB - fw, eB + fw, t ) * ( 1.0 - smoothstep( eB + w - fw, eB + w + fw, t ) );
		float d1 = min( abs( t - ( eB + 0.15 ) ), abs( t - ( eB + w - 0.15 ) ) );
		float d2 = min( eB > 0.01 ? abs( t - 0.15 ) : 9.0, eT > 0.01 ? abs( t - ( H - 0.15 ) ) : 9.0 );
		float lj = max( fw, 0.022 ), garis = ( 1.0 - smoothstep( lj, lj * 1.8, min( d1, d2 ) ) ) * clamp( 0.05 / fw - 0.4, 0.0, 1.0 );
		float fa = fract( along / 0.3 ), putus = smoothstep( 0.04, 0.14, fa ) * ( 1.0 - smoothstep( 0.72, 0.82, fa ) );
		float bayang = 1.0 - smoothstep( 0.0, 0.07, min( t, H - t ) );
		return vec4( pita, 1.0 - pita, garis * putus, bayang ) * dalam;
	}
	// pita potongan: uRefPot = tengah x, y (cm atlas), setengah panjang, 1 = tegak; uRefPotR = batas pola (x0, y0, x1, y1)
	uniform vec4 uRefPot[ 16 ]; uniform vec4 uRefPotR[ 16 ]; uniform float uRefN;
	vec4 refPotong( vec2 uc, vec2 fwUc, vec4 P, vec4 R ) {
		float H = uRefLebar.y * uRefLebar.z + uRefLebar.x + uRefLebar.y * uRefLebar.w;
		float along = mix( uc.x - P.x, uc.y - P.y, P.w ), t = mix( ( P.y + 0.5 * H ) - uc.y, uc.x - ( P.x - 0.5 * H ), P.w );
		float a = P.z - abs( along ), fa = clamp( mix( fwUc.x, fwUc.y, P.w ), 1e-4, 1.0 ) * 0.7;
		float diPola = step( R.x, uc.x ) * step( uc.x, R.z ) * step( R.y, uc.y ) * step( uc.y, R.w );
		vec4 k = refKelas( t, along, mix( fwUc.y, fwUc.x, P.w ) ) * smoothstep( - fa, fa, a ) * diPola;
		float ada = step( 0.001, k.x + k.y );
		float ujung = ( 1.0 - smoothstep( 0.022, 0.04, abs( a - 0.3 ) ) ) * step( 0.5, fract( t / 0.3 ) ) * clamp( 0.05 / fa - 0.4, 0.0, 1.0 );      // jahitan melintang di ujung
		k.z = max( k.z, ujung * ada ); k.w = max( k.w, ( 1.0 - smoothstep( 0.0, 0.07, a ) ) * ada );
		return k;
	}
	float refHem( float u, float i0, float u0, float u1 ) {
		float f = clamp( ( u - u0 ) / max( u1 - u0, 1e-3 ), 0.0, 1.0 ) * 31.0; int a = int( floor( f ) ); int b = min( a + 1, 31 );
		return mix( uRefHem[ int( i0 ) + a ], uRefHem[ int( i0 ) + b ], fract( f ) );
	}
#endif
uniform sampler2D uBayang;	// bayangan sentuh di kain sekitar saku (kanvas pola)
#ifdef JAS_SAKU
	#define DESAIN_ON ( uDesignOn * vColor.g )	// sisi dalam saku tidak menerima desain
#else
	#define DESAIN_ON uDesignOn
#endif
#if defined( JAS_BADAN ) || defined( JAS_SAKU )
	uniform highp sampler2D uGaris;	// rg = (jarak, posisi) mm ke garis jahitan terdekat; badan: di pola, saku: di ubin pustaka saku (vBisS = koordinat ubin)
	// empat titik kisi dibaca lalu diinterpolasi sendiri (jarak ke garis lurus = linear, jadi garisnya tajam walau kisinya kasar)
	bool petakJahit( ivec2 i, vec2 f, float mm, out vec4 g, out vec2 ds ) {	// satu petak kisi (4 titik): benar bila keempatnya milik garis yang sama
		vec2 a = texelFetch( uGaris, i, 0 ).rg, b = texelFetch( uGaris, i + ivec2( 1, 0 ), 0 ).rg, c = texelFetch( uGaris, i + ivec2( 0, 1 ), 0 ).rg, d = texelFetch( uGaris, i + ivec2( 1, 1 ), 0 ).rg;
		vec2 lo = min( min( a, b ), min( c, d ) ), hi = max( max( a, b ), max( c, d ) ), t = hi - lo;
		ds = vec2( mix( b.y - a.y, d.y - c.y, f.y ), mix( c.y - a.y, d.y - b.y, f.x ) ) / mm; g = vec4( mix( mix( a, b, f.x ), mix( c, d, f.x ), f.y ), vec2( mix( b.x - a.x, d.x - c.x, f.y ), mix( c.x - a.x, d.x - b.x, f.x ) ) / mm );
		if ( hi.x > 40.0 ) { ds = vec2( 0.0 ); g = vec4( 99.0, 0.0, 0.0, 0.0 ); }	// di luar jangkauan garis
		return hi.x > 40.0 || max( t.x, t.y ) <= 3.2 * mm;
	}
	vec4 garisJahit( vec2 uv, out vec2 ds ) {	// hasil: x = jarak (mm), y = posisi (mm), zw = arah menjauhi garis (per mm); ds = arah sepanjang garis
		vec2 sz = vec2( textureSize( uGaris, 0 ) ), p = uv * sz - 0.5, f = fract( p ); ivec2 i = ivec2( floor( p ) ); float mm = uFxMm / sz.x; vec4 g;
		if ( petakJahit( i, f, mm, g, ds ) ) return g;
		vec4 h = vec4( 99.0, 0.0, 0.0, 0.0 ); vec2 dh = vec2( 0.0 ), dk; float dekatnya = 1e3;	// persilangan atau sudut: diteruskan dari petak utuh di sebelahnya, benang yang paling dekat yang dipakai
		for ( int k = 0; k < 9; k ++ ) { ivec2 o = ivec2( k % 3, k / 3 ) - 1; if ( petakJahit( i + o, f - vec2( o ), mm, g, dk ) && g.x < 40.0 && abs( g.x ) < dekatnya ) { dekatnya = abs( g.x ); h = g; dh = dk; } }
		ds = dh; return h;
	}
#endif
#ifdef JAS_REKAT
	varying vec4 vRekat;	// jahitan perekat di tutup saku (mm): pusat di ubin, setengah lebar kotak, setengah tinggi + 64 x jarak kotak dari tengah tutup (per 0,25 mm)
#endif
#ifdef PDH_YOKE
	// garis jahitan mendatar di dada / punggung: x = aktif, y = v garis, z..w = batas u pola
	uniform vec4 uYokeF; uniform vec4 uYokeB; uniform vec3 uYokeColF; uniform vec3 uYokeColB; uniform float uYokeVMax;
	uniform sampler2D uSeamMap; uniform vec2 uSeamRep;
	float kTop = 0.0; float kSeam = 0.0; vec3 kTopCol = vec3( 1.0 ); vec2 kSeamUv = vec2( 0.0 );
#endif`)
    .replace('#include <map_fragment>', `#include <map_fragment>
#if defined( PDH_YOKE ) && defined( USE_NORMALMAP )
	{	// bagian badan di atas garis jahitan memakai warnanya sendiri
		vec2 yu = vNormalMapUv * PDH_UVK;
		float aw = max( fwidth( yu.y ), 1e-6 ) * 0.75, inV = step( yu.y, uYokeVMax );
		float mF = uYokeF.x * inV * step( uYokeF.z, yu.x ) * step( yu.x, uYokeF.w );
		float mB = uYokeB.x * inV * step( uYokeB.z, yu.x ) * step( yu.x, uYokeB.w );
		float dG = mix( yu.y - uYokeB.y, yu.y - uYokeF.y, step( 0.5, mF ) );
		kTop = max( mF, mB ) * ( 1.0 - smoothstep( - aw, aw, dG ) );
		kTopCol = mix( uYokeColB, uYokeColF, step( 0.5, mF ) );
		diffuseColor.rgb = mix( diffuseColor.rgb, kTopCol * PDH_YOKE_K, kTop );
		kSeam = max( mF, mB ) * step( abs( dG ) * uSeamRep.y, 0.49 );
		kSeamUv = vec2( yu.x * uSeamRep.x, clamp( dG * uSeamRep.y + 0.5, 0.0, 1.0 ) );
	}
#endif
#ifdef USE_NORMALMAP
	{	// serat kain: belang halus + garis benang, pada dua skala supaya terlihat dari jauh maupun dekat
		vec2 ku = vNormalMapUv * PDH_UVK;
		vec4 g1 = texture2D( uGrainMap, ku * uGrainRep.x );
		vec4 g2 = texture2D( uGrainMap, ku * uGrainRep.y + vec2( 0.37, 0.61 ) );
		diffuseColor.rgb = diffuseColor.rgb * ( 1.0 - uFiberFloor ) + uFiberFloor;      // serat kain memantulkan sedikit cahaya walau warnanya hitam
		float kl = dot( diffuseColor.rgb, vec3( 0.2126, 0.7152, 0.0722 ) );
		kGrain = uGrain * ( 1.6 - 1.1 * sqrt( kl ) )                                     // warna terang cepat terlihat kotor (dilemahkan), warna gelap butuh lebih kuat
			* ( ( g1.r - 0.5 ) * 0.26 + ( g1.g - 0.5 ) * 0.10 + ( g2.r - 0.5 ) * 0.07 + ( g2.g - 0.5 ) * 0.02 );
		kGrainN = ( ( g1.ba - 0.5 ) + ( g2.ba - 0.5 ) * 0.2 ) * uGrainBump * uGrain;
		diffuseColor.rgb *= 1.0 + kGrain;
	}
#endif
#if defined( PDH_DESIGN ) && defined( USE_NORMALMAP )
	vec4 dz = texture2D( uDesign, vNormalMapUv );
	inkA = dz.a * DESAIN_ON;
	{
		vec2 pm = vNormalMapUv * uFxMm;                          // posisi di pola (mm)
		vec2 pdx = dFdx( pm ), pdy = dFdy( pm );
		vec3 fa = texture2D( uFxA, vNormalMapUv ).rgb, fb = texture2D( uFxB, vNormalMapUv ).rgb;
		float dmm = fa.b * 8.0, ddx = dFdx( dmm ), ddy = dFdy( dmm );
		if ( uFxOn > 0.5 ) {
			float tipe = floor( fb.g * 10.625 + 0.5 );
			{	// bayangan sekitar (kanal biru peta B, dihaluskan sendiri karena peta B tidak difilter)
				ivec2 fs = textureSize( uFxB, 0 ), fm = fs - 1; vec2 fst = vNormalMapUv * vec2( fs ) - 0.5, ff = fract( fst ); ivec2 fi = ivec2( floor( fst ) );
				float o00 = texelFetch( uFxB, clamp( fi, ivec2( 0 ), fm ), 0 ).b, o10 = texelFetch( uFxB, clamp( fi + ivec2( 1, 0 ), ivec2( 0 ), fm ), 0 ).b;
				float o01 = texelFetch( uFxB, clamp( fi + ivec2( 0, 1 ), ivec2( 0 ), fm ), 0 ).b, o11 = texelFetch( uFxB, clamp( fi + ivec2( 1, 1 ), ivec2( 0 ), fm ), 0 ).b;
				fxAO = mix( mix( o00, o10, ff.x ), mix( o01, o11, ff.x ), ff.y ) * DESAIN_ON;
			}
			if ( tipe > 0.5 ) inkA = mix( smoothstep( 0.28, 0.72, dz.a ), dz.a, tipe < 2.5 ? step( 0.5, fb.r ) : 0.0 ) * DESAIN_ON;      // tepi gambar berteknik dibuat lebih tegas (kecuali garis halus pada sablon)
			fxK = inkA * step( 0.5, tipe );
			fxN = ( fa.rg - 0.50196 ) * ( DESAIN_ON / 0.22 );      // relief besar: tepi sablon, tebal bordir, emblem
			if ( tipe > 0.5 && tipe < 2.5 ) {                      // sablon: 1 = DTF (lapisan film halus), 2 = plastisol (lebih tebal, doff)
				bool dtf = tipe < 1.5;
				fxFlat = dtf ? 1.0 : 0.45; fxRough = dtf ? 0.34 : 0.8; fxSpec = dtf ? 1.0 : 0.35;
			} else if ( tipe > 2.5 ) {                             // benang bordir digambar per helai (jarak antarbenang ±0,4 mm)
				float det = pdx.x * pdy.y - pdx.y * pdy.x;
				vec2 gd = vec2( pdy.y * ddx - pdx.y * ddy, pdx.x * ddy - pdy.x * ddx ) / ( abs( det ) > 1e-12 ? det : 1e-12 );
				float gl = length( gd ); vec2 gn = gl > 0.05 ? gd / gl : vec2( 1.0, 0.0 );      // arah menjauh dari tepi warna
				bool tepiE = tipe > 6.5 && tipe < 7.5, satin = tipe > 7.5;
				float ang = fb.r * 3.14159265, seed = tepiE ? fb.r * 255.0 : fb.r * 186.0 + tipe * 17.0;      // tepi emblem: lebar tepi (mm × 50); lainnya: pengacak baris benang
				vec2 dT = vec2( cos( ang ), sin( ang ) ), dA = vec2( - dT.y, dT.x );
				{	// batas antarwarna dibuat tegas: di dekat batas, warna diambil dari sedikit lebih dalam di bidang warnanya sendiri
					float geser = tepiE ? max( 0.0, 0.5 - ( seed / 50.0 - dmm ) ) : max( 0.0, 0.5 - dmm );
					if ( geser > 0.0 && gl > 0.05 ) dz.rgb = textureGrad( uDesign, vNormalMapUv + ( tepiE ? - gn : gn ) * ( geser / uFxMm ), pdx / uFxMm, pdy / uFxMm ).rgb;
				}
				float sk = 1.5 + ( fb.g * 255.0 - tipe * 24.0 ) * 0.06;                                              // tebal benang: 1 = halus, 1,5 = sedang, 2 = tebal
				float pitch = 0.4 * sk, amp = 0.15 * sk, lang = 3.4 * ( 0.5 + 0.5 * sk ), sh = 0.3, ph = 0.0, sambung = 1.0;
				fxFlat = 1.0; fxRough = 0.86; fxSpec = 1.0; fxAniso = 0.6; fxThread = 1.0; sh = 0.42;
				if ( tipe < 3.5 ) { ph = dot( pm, dA ) / pitch; }                                                   // arsiran: tusukan pendek berselang-seling
				else if ( tipe < 4.5 ) { pitch = 0.36 * sk; lang = 0.0; fxRough = 0.8; fxAniso = 1.0; ph = dot( pm, dA ) / pitch; }      // tarikan: benang panjang mengilap
				else if ( tipe < 5.5 ) {                                                                          // kontur: benang sejajar garis tepi warna
					if ( dmm < 7.6 && gl > 0.05 ) { dA = gn; dT = vec2( - gn.y, gn.x ); lang = 0.0; fxAniso = 0.8; ph = dmm / pitch; }
					else { ph = dot( pm, dA ) / pitch; }
				}
				else if ( tipe < 6.5 ) { pitch = 0.55; amp = 0.05; lang = 0.0; sh = 0.08; fxRough = 0.92; fxSpec = 0.15; fxAniso = 0.0; fxThread = 0.0; ph = dot( pm, dA ) / pitch; }      // kain dasar emblem (twill)
				else if ( tepiE ) {                                                                               // tepi emblem: benang melintang tepi
					float ta = atan( gn.y, gn.x ) / 0.3927 + 0.5, tq = ( floor( ta ) ) * 0.3927;
					sambung = smoothstep( 0.0, 0.1, min( fract( ta ), 1.0 - fract( ta ) ) );          // di tikungan, sambungan antarkelompok benang dihaluskan
					dT = vec2( cos( tq ), sin( tq ) ); dA = vec2( - dT.y, dT.x ); pitch = 0.36 * sk; lang = 0.0; fxRough = 0.8; fxAniso = 1.0; ph = dot( pm, dA ) / pitch;
				}
				else { pitch = 0.4 * sk; lang = 0.0; fxRough = 0.84; fxAniso = 1.0; ph = dot( pm, dA ) / pitch; }      // bordir 3D: tusukan satin melintang lebar garis (arah per piksel dari bentuk garis, lihat arahS)
				ph += seed * 0.137;
				float fw = max( abs( dot( pdx, dA ) ), abs( dot( pdy, dA ) ) ) / pitch;      // benang per piksel layar
				float tepiV = smoothstep( 0.08, 0.4, dmm );                                  // tepat di batas warna helai benang dilebur, supaya dua arah benang tidak saling tindih
				if ( tepiE ) tepiV *= smoothstep( 0.12, 0.6, abs( dmm - seed / 50.0 ) ) * sambung;  // batas tepi emblem dengan kain dasarnya
				float dekat = 1.0 - smoothstep( 0.3, 0.75, fw );                             // dari jauh helai benang melebur ...
				float vis = dekat * tepiV;
				float vis2 = ( 1.0 - dekat ) * ( 1.0 - smoothstep( 0.25, 0.62, fw / 3.0 ) ) * tepiV * ( step( tipe, 5.5 ) + step( 7.5, tipe ) );      // ... dan berganti alur kelompok benang (tiga helai), supaya dari jarak biasa bordir tetap terlihat berbenang
				float row = floor( ph ), tt = fract( ph ), rnd = fxHash( row + seed );
				float prof = 0.5 - 0.5 * cos( 6.2831853 * tt ), dip = 0.0, sT = 0.0;
				float sA = amp * 3.14159265 * sin( 6.2831853 * tt ) / pitch;
				if ( lang > 0.0 ) {                                                          // lekuk kecil di tiap tusukan jarum
					float ss = fract( dot( pm, dT ) / lang + row * 0.3183 + rnd * 0.2 ), ee = min( ss, 1.0 - ss ) * lang;
					dip = exp( - ee * ee / 0.06 ); sT = ( ss < 0.5 ? 1.0 : - 1.0 ) * 3.67 * ee * dip;
				}
				float p2 = ph / 3.0 + 0.37, t2 = fract( p2 ), rnd2 = fxHash( floor( p2 ) + seed + 31.0 ), prof2 = 0.5 - 0.5 * cos( 6.2831853 * t2 );
				fxN -= ( ( dA * sA * ( 1.0 - 0.6 * dip ) + dT * sT ) * vis + dA * ( amp * 1.2 * 3.14159265 * sin( 6.2831853 * t2 ) / ( 3.0 * pitch ) ) * vis2 ) * fxK;
				{	// tiap helai berpilin (garis serat miring) dan sedikit berbulu: benang tidak licin seperti plastik
					float sp = dot( pm, dT ) / ( 0.75 * pitch ) - tt * 1.6 + rnd * 5.0, pil = sin( 6.2831853 * sp );
					float bulu = fxHash( floor( dot( pm, dT ) / 0.09 ) * 3.1 + row * 7.0 + seed ) - 0.5;
					float kS = vis * fxThread * ( 1.0 - smoothstep( 0.35, 0.8, fw * 2.2 ) );
					dz.rgb *= 1.0 + kS * ( 0.05 * pil + 0.035 * bulu );
					fxN -= dT * ( 0.32 * cos( 6.2831853 * sp ) * kS ) * fxK;
				}
				dz.rgb *= ( 1.0 - sh * 0.23 ) * ( 1.0 - vis - vis2 ) + ( 1.0 - sh * 0.73 + sh * prof ) * ( 0.96 + 0.08 * rnd ) * ( 1.0 - 0.22 * dip ) * vis + ( 1.0 - sh * 0.6 + sh * 0.74 * prof2 ) * ( 0.96 + 0.08 * rnd2 ) * vis2;
				{	// benang gelap: punggung tiap helai sedikit terang (kilau benang yang tersebar), supaya arsiran dan arah benang tetap terbaca pada hitam
					float gelap = 1.0 - smoothstep( 0.02, 0.25, dot( dz.rgb, vec3( 0.3333 ) ) );
					dz.rgb += vec3( 0.03 * prof * ( 0.85 + 0.3 * rnd ) * ( 1.0 - 0.5 * dip ) * vis + 0.03 * prof2 * vis2 ) * gelap * fxThread;
				}
				fxDir = dT;
			}
		}
	}
	diffuseColor.rgb = mix( diffuseColor.rgb, dz.rgb * ( 1.0 + 0.35 * kGrain * ( 1.0 - fxFlat * step( 0.001, fxK ) ) ), inkA );
	diffuseColor.rgb *= 1.0 - 0.8 * fxAO;
	// turunan layar (lebar 1 piksel dalam cm) dihitung di sini, di luar if & perulangan: di GPU iPad/iPhone (Metal) turunan di dalam
	// perulangan rusak di sambungan segitiga, sehingga tepi stabilo bocor membentuk jaring segitiga di kain sekitar pita
	vec2 refFwUc = fwidth( vNormalMapUv * uFxMm * 0.1 ); vec3 refFwPc = fwidth( vRefPos * 100.0 );
	if ( ( uRefOn > 0.5 || uRefN > 0.5 ) && uRefPart > 0.5 ) {	// pita reflektif + tepi stabilo, dijahit di atas kain dan desain
		float Scm = uFxMm * 0.1, eB = uRefLebar.y * uRefLebar.z, H = eB + uRefLebar.x + uRefLebar.y * uRefLebar.w;
		vec2 uc = vNormalMapUv * Scm; vec3 pc = vRefPos * 100.0;
		vec4 k = vec4( 0.0 );
		if ( uRefOn < 0.5 || uRefPart > 3.5 ) {
		} else if ( uRefPart < 1.5 ) {
			k = max( refKelas( pc.y - ( uRefBadan.x - H ), uc.x, refFwPc.y ), refKelas( pc.y - uRefBadan.y, uc.x, refFwPc.y ) );
			if ( uRefBadan.z > 0.0 ) {
				float batas = pc.z > 0.0 ? uRefBadan.w : uRefLengan.z, ke = pc.y - batas, fe = clamp( refFwPc.y, 1e-4, 1.0 ) * 0.7;
				vec4 kb = refKelas( abs( pc.x ) - ( uRefBadan.z - 0.5 * H ), pc.y, refFwPc.x ) * smoothstep( - fe, fe, ke );
				float ujung = ( 1.0 - smoothstep( 0.022, 0.04, abs( ke - 0.3 ) ) ) * step( 0.001, kb.x + kb.y ) * ( 1.0 - smoothstep( 0.0, 1.0, uRefLengan.w ) );
				kb.z = max( kb.z, ujung * step( 0.5, fract( pc.x / 0.3 ) ) * clamp( 0.05 / fe - 0.4, 0.0, 1.0 ) ); kb.w = max( kb.w, ( 1.0 - smoothstep( 0.0, 0.07, ke ) ) * ( 1.0 - uRefLengan.w ) * step( 0.001, kb.x + kb.y ) );
				k = max( k, kb );
			}
		} else {
			bool kiri = uRefPart < 2.5;
			float d = refHem( uc.x, kiri ? 0.0 : 32.0, kiri ? uRefHemU.x : uRefHemU.z, kiri ? uRefHemU.y : uRefHemU.w ) - uc.y;
			k = max( refKelas( d - uRefLengan.x, uc.x, length( refFwUc ) ), refKelas( d - ( uRefLengan.y - 0.5 * H ), uc.x, length( refFwUc ) ) );
		}
		for ( int i = 0; i < 16; i ++ ) {	// pita potongan
			if ( float( i ) >= uRefN ) break;
			k = max( k, refPotong( uc, refFwUc, uRefPot[ i ], uRefPotR[ i ] ) );
		}
		refTape = k.x; refTepi = k.y;
		float ref = refTape + refTepi;
		vec2 bp = floor( vNormalMapUv * uFxMm * 4.0 );                                       // butiran kaca ±0,25 mm
		vec3 cPita = vec3( 0.50, 0.505, 0.51 ) * ( 0.93 + 0.14 * fxHash2( bp ) );
		diffuseColor.rgb = mix( diffuseColor.rgb, cPita, refTape );
		diffuseColor.rgb = mix( diffuseColor.rgb, uRefTepiCol * ( 1.0 + 0.25 * kGrain ), refTepi );
		diffuseColor.rgb *= ( 1.0 - 0.35 * k.z ) * ( 1.0 - 0.3 * k.w );
		fxK *= 1.0 - ref; inkA *= 1.0 - ref; fxAO *= 1.0 - ref; fxN *= 1.0 - ref;      // desain di bawah pita tertutup: warna, relief dan benangnya
	}
#endif
#if ( defined( JAS_BADAN ) || defined( JAS_SAKU ) ) && defined( USE_NORMALMAP )
	{	// benang jahitan saku: tiap setik 2,6 mm digambar tajam (tinggi, kemiringan, bayangan) dari jarak ke garis jahitan
		vec2 pj = vNormalMapUv * uFxMm, jx = dFdx( pj ), jy = dFdy( pj ), dsG;
	#ifdef JAS_SAKU
		vec2 jv = vBisS * uFxMm, jex = vec2( dFdx( jv.x ), dFdy( jv.x ) ), jsx = vec2( dFdx( jv.y ), dFdy( jv.y ) );
		float jdet = jx.x * jy.y - jx.y * jy.x; jdet = abs( jdet ) > 1e-12 ? jdet : 1e-12;
		vec2 gx = vec2( jy.y * jex.x - jx.y * jex.y, jx.x * jex.y - jy.x * jex.x ) / jdet, gy = vec2( jy.y * jsx.x - jx.y * jsx.y, jx.x * jsx.y - jy.x * jsx.x ) / jdet;      // arah garis: ubin -> pola
		vec4 g = garisJahit( vBisS, dsG ); float e = g.x, st = g.y; vec2 ge = gx * g.z + gy * g.w, gs = gx * dsG.x + gy * dsG.y;
	#else
		vec4 g = garisJahit( vNormalMapUv, dsG ); float e = g.x, st = g.y; vec2 ge = g.zw, gs = dsG;
	#endif
		float fj = max( length( jx ), length( jy ) );      // mm per piksel layar
	#ifdef JAS_REKAT
		float ra = floor( vRekat.w / 64.0 ), rh = vRekat.w - 64.0 * ra; vec2 rb = vec2( vRekat.z, rh ), rp = jv - vRekat.xy; ra *= 0.25;      // perekat: setengah lebar & tinggi kotak, jarak kotak dari tengah tutup (0 = satu kotak)
		float fs = ra > 0.0 && rp.x < 0.0 ? - 1.0 : 1.0; vec2 p2 = vec2( rp.x * fs - ra, rp.y ), sp = vec2( p2.x < 0.0 ? - 1.0 : 1.0, p2.y < 0.0 ? - 1.0 : 1.0 ), qk = abs( p2 ) - rb, rt = normalize( rb + 1e-4 ); gx *= fs;
		for ( int ij = 0; ij < 3; ij ++ ) {	// garis jahitan tutup, lalu kotak dan silang jahitan perekat
			if ( ij > 0 ) {
				if ( vRekat.z < 1.0 ) break; float a, p;
				if ( ij == 1 ) { bool tegak = qk.x > qk.y; float L = 2.0 * ( tegak ? rb.y : rb.x ); e = tegak ? qk.x : qk.y; a = tegak ? p2.y + rb.y : p2.x + rb.x; ge = tegak ? sp.x * gx : sp.y * gy; gs = tegak ? gy : gx; p = L / floor( L / 3.3 + 0.5 ); st = a * 3.3 / p; if ( max( qk.x, qk.y ) > 6.0 ) e = 99.0; }
				else { float L = length( rb ); e = abs( p2.y ) * rt.x - abs( p2.x ) * rt.y; a = dot( abs( p2 ), rt ); ge = sp.y * rt.x * gy - sp.x * rt.y * gx; gs = sp.x * rt.x * gx + sp.y * rt.y * gy; p = L / ( floor( L / 3.3 ) + 0.5 ); st = ( a / p + 0.5 ) * 3.3; if ( a > L + 0.2 ) e = 99.0; }
			}
	#else
		{
	#endif
		float ae = abs( e );
		if ( ae < 6.0 && length( ge ) > 0.2 ) {
			ge = normalize( ge ); gs = gs / max( length( gs ), 1e-3 );
			float ph = ( fract( st / 3.3 ) - 0.5 ) * 3.3, lx = max( abs( ph ) - 0.98, 0.0 ), d = length( vec2( lx, e ) ), R = 0.34, t = 1.0 - d * d / ( R * R );
			float dekat = 1.0 - smoothstep( 0.22, 0.62, fj ), aa = clamp( fj, 0.04, 0.4 );
			float benang = ( 1.0 - smoothstep( R - 0.5 * aa, R + 0.5 * aa, d ) ) * dekat;
			float dh = - 0.30 * d / ( R * R * sqrt( max( t, 0.12 ) ) ) * benang;                                       // punggung benang membulat
			float lekuk = 0.26 * exp( - e * e / 1.7 ) * ( 1.0 - benang ), dl = 2.0 * e / 1.7 * lekuk;                    // kain tertarik turun di sepanjang jahitan
			vec2 nj = ( ge * e + gs * lx * sign( ph ) ) / max( d, 1e-3 ) * dh + ge * dl;
			float kj = 1.0 - fxK;
			fxN -= nj * kj;
			float pilin = 0.5 + 0.5 * sin( 6.2831853 * ( st / 0.62 + e / 0.5 ) ) , halus = 1.0 - smoothstep( 0.08, 0.22, fj );
			float bayang = ( 1.0 - smoothstep( R, R + 0.42, d ) ) * ( 1.0 - benang ) * dekat, lubang = ( 1.0 - smoothstep( 0.10, 0.34, length( vec2( abs( ph ) - 1.62, e ) ) ) ) * dekat;
			float jl = dot( diffuseColor.rgb, vec3( 0.2126, 0.7152, 0.0722 ) );
			diffuseColor.rgb *= 1.0 - kj * ( 0.30 * bayang + 0.35 * lubang + 0.10 * exp( - e * e / 1.2 ) * ( 1.0 - benang ) );
			diffuseColor.rgb = mix( diffuseColor.rgb, diffuseColor.rgb * mix( 1.55, 0.97, smoothstep( 0.02, 0.35, jl ) ) + 0.012, benang * kj );      // benang sewarna kain; pada kain gelap sedikit lebih terang
			diffuseColor.rgb *= 1.0 - 0.16 * ( 1.0 - pilin ) * benang * halus * kj;
			diffuseColor.rgb *= 1.0 - 0.17 * ( 1.0 - dekat ) * kj * ( 1.0 - smoothstep( 0.35 + 0.4 * fj, 0.5 + 0.9 * fj, ae ) ) * clamp( 1.1 / ( 0.4 + fj ), 0.0, 1.0 );      // dari jauh: garis halus
		}
		}
	}
#endif
#if ( defined( USE_COLOR ) || defined( USE_COLOR_ALPHA ) ) && ! defined( JAS_SAKU )
	{	// bis (list tepi): pita kain tambahan yang dijahit. Timbulnya = lapisan 3D sungguhan (bisBangun di JS); di sini warna bis & benang jahitan.
		// vColor.g = jarak ke tepi bis utama (kerah, lapel, tepi depan, kelim depan); pita bis saku: vColor.b = jarak ke tepi saku (x 25 mm)
		// vBisS = posisi sepanjang jalur bis (m): x utama, y saku; x + 10 = titik lapisan bis 3D (seluruhnya berwarna bis)
		float kulitB = step( 5.0, vBisS.x );
		vec2 sB = vec2( vBisS.x - 10.0 * kulitB, vBisS.y ) * 1000.0;
		float dU = vColor.g * 25.0;
		float dS = vColor.b * 25.0;
		vec2 b = max( bisTepi( dU, uBisW, uBisOn, sB.x ), bisTepi( dS, uBisWS, uBisSaku, sB.y ) );      // x = tertutup bis, y = benang jahitan
#if defined( PDH_DESIGN ) && defined( USE_NORMALMAP )
		if ( uRefPart > 4.5 && uBisLengan.x > 0.5 ) {	// bis lengan: 1-2 baris pita melingkar di lengan bawah. uBisLengan = baris, letak baris bawah & jarak antar-baris (cm dari ujung lengan, di pola), batas x pola lengan kanan | kiri
			vec2 ucL = vNormalMapUv * uFxMm * 0.1;
			bool kiriL = ucL.x > uBisLengan.w;
			float hL = ( refHem( ucL.x, kiriL ? 0.0 : 32.0, kiriL ? uRefHemU.x : uRefHemU.z, kiriL ? uRefHemU.y : uRefHemU.w ) - ucL.y ) * 10.0;      // mm dari ujung lengan
			float sL = ucL.x * 10.0, fL = max( fwidth( hL ), 0.03 ), fsL = fwidth( sL ), wL = uBisW;                                     // sL = mm melingkari lengan (di pola)
			for ( int i = 0; i < 2; i ++ ) {
				if ( float( i ) >= uBisLengan.x ) break;
				float t = hL - ( uBisLengan.y + float( i ) * ( uBisLengan.z + 0.1 * wL ) ) * 10.0;      // 0..wL di dalam pita i
				float k = smoothstep( - 0.6 * fL, 0.6 * fL, t ) * ( 1.0 - smoothstep( wL - 0.6 * fL, wL + 0.6 * fL, t ) );
				float j = max( bisJahit( t - 1.5, fL, sL, fsL ), bisJahit( t - ( wL - 1.5 ), fL, sL, fsL ) ) * k;      // pita lengan dijahit di kedua tepinya
				b = max( b, vec2( k, j ) );
			}
		}
#endif
		kBis = max( b.x, kulitB );
		vec3 cJ = mix( uBisCol * 1.5 + 0.06, uBisCol * 0.7 + 0.015, smoothstep( 0.12, 0.3, dot( uBisCol, vec3( 0.2126, 0.7152, 0.0722 ) ) ) );   // benang: sewarna bis; bis terang -> lebih gelap, bis gelap -> lebih terang
		diffuseColor.rgb = mix( diffuseColor.rgb, uBisCol * ( 1.0 + 0.35 * kGrain ), kBis );
		diffuseColor.rgb = mix( diffuseColor.rgb, cJ, b.y );
#ifdef PDH_DESIGN
		fxK *= 1.0 - kBis; inkA *= 1.0 - kBis; fxAO *= 1.0 - kBis; fxN *= 1.0 - kBis;      // desain di bawah bis tertutup
#endif
	}
#endif`)
    .replace('#include <color_fragment>', '')
    .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
	roughnessFactor = mix( roughnessFactor, uInkRoughness, inkA );
#ifdef PDH_DESIGN
	roughnessFactor = mix( roughnessFactor, fxRough, fxK );
	roughnessFactor = mix( roughnessFactor, 0.55, refTape );
	roughnessFactor = mix( roughnessFactor, 0.9, refTepi );
#endif`)
    .replace('#include <normal_fragment_maps>', `
#if defined( USE_NORMALMAP_TANGENTSPACE )
	vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;
	mapN.xy *= normalScale;
	#ifdef PDH_DETAIL
		vec3 kn = texture2D( uDetailMap, vNormalMapUv * uDetailRepeat ).xyz * 2.0 - 1.0;
		kn.xy *= uDetailScale * ( 1.0 - max( uInkFlatten * inkA, fxFlat * fxK ) );
		#ifdef PDH_DESIGN
			kn.xy *= 1.0 - 0.85 * refTape;      // pita reflektif: lapisan film, anyaman kain tidak terlihat
		#endif
		mapN = normalize( vec3( mapN.xy + kn.xy, mapN.z * kn.z ) );
	#endif
	#if defined( PDH_YOKE ) && defined( PDH_DETAIL )
		{	// relief jahitan sambung + tindas di sepanjang garis
			vec3 sn = texture2D( uSeamMap, kSeamUv ).xyz * 2.0 - 1.0;
			sn.xy *= normalScale * kSeam;
			mapN = normalize( vec3( mapN.xy + sn.xy, mapN.z * mix( 1.0, sn.z, kSeam ) ) );
		}
	#endif
	#ifdef PDH_DESIGN
		mapN.xy += kGrainN * ( 1.0 - 0.6 * inkA ) * ( 1.0 - fxFlat * fxK );
		mapN = normalize( vec3( mapN.xy + fxN * mapN.z, mapN.z ) );
	#else
		mapN.xy += kGrainN * ( 1.0 - 0.6 * inkA );
	#endif
	normal = normalize( tbn * mapN );
#endif`)
    .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
#ifdef USE_SHEEN
	#ifdef PDH_YOKE
		material.sheenColor = mix( material.sheenColor, ( kTopCol * 0.45 + 0.55 ) * 0.22 * PDH_YOKE_S, kTop );
	#endif
	material.sheenColor *= ( 1.0 - 0.8 * inkA );
	#ifdef PDH_DESIGN
		material.sheenColor = mix( material.sheenColor * ( 1.0 - refTape ), uRefTepiCol * 0.25, refTepi );
	#endif
	#ifdef PDH_DESIGN
		material.sheenColor = mix( material.sheenColor, diffuseColor.rgb * 0.5 + 0.045, fxThread * fxK );      // benang: kilap lembut selebar permukaan (seperti satin), mengikuti warna benang
	#endif
#endif
#ifdef PDH_DESIGN
	material.specularColor = mix( material.specularColor, vec3( mix( 0.045, 0.028, fxThread ) ), fxSpec * fxK );
	material.specularColor = mix( material.specularColor, vec3( 0.05 ), refTape );
	material.specularF90 = mix( material.specularF90, 1.0 - 0.9 * fxThread, fxSpec * fxK );      // benang tidak memantul seperti cermin di sudut miring (itu yang membuatnya tampak plastik)
#endif`)
    .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
#if defined( PDH_DESIGN ) && defined( USE_NORMALMAP_TANGENTSPACE ) && NUM_DIR_LIGHTS > 0
	if ( fxAniso * fxK > 0.001 ) {	// kilap benang: memanjang melintang arah benang, jadi tiap arah benang berkilau berbeda
		vec3 fxT = normalize( tbn[ 0 ] * fxDir.x + tbn[ 1 ] * fxDir.y ), fxV = normalize( vViewPosition );
		for ( int i = 0; i < NUM_DIR_LIGHTS; i ++ ) {
			vec3 fxL = directionalLights[ i ].direction, fxH = normalize( fxL + fxV );
			float th = dot( fxT, fxH );
			reflectedLight.directSpecular += directionalLights[ i ].color * ( max( material.diffuseColor * 0.8, vec3( 0.09 ) ) + 0.012 ) * ( pow( max( 1.0 - th * th, 0.0 ), 6.0 ) * saturate( dot( normal, fxL ) ) * 0.22 * fxAniso * fxK );      // kilap lebar & lembut, sedikit berwarna benang
		}
	}
	reflectedLight.indirectSpecular *= 1.0 - 0.9 * fxThread * fxK;      // pantulan lingkungan pada benang diredam: benang menyebar cahaya, tidak memantulkan bayangan ruangan
#endif
#ifdef PDH_DESIGN
	if ( refTape + refTepi > 0.001 ) {
		// pita reflektif memantulkan cahaya kembali ke arah datangnya: terang bila dilihat dari arah lampu (lampu kamera / kendaraan)
		float hadap = saturate( dot( normal, normalize( vViewPosition ) ) );
		reflectedLight.directDiffuse += refTape * vec3( 0.93, 0.95, 0.98 ) * pow( hadap, 3.0 ) * mix( 0.1, 2.6, uRefNight );
		// kain stabilo (fluoresen) tampak lebih menyala dari kain biasa di siang hari
		reflectedLight.directDiffuse += refTepi * uRefTepiCol * mix( 0.32, 0.02, uRefNight );
	}
#endif`)
    .replace('#include <aomap_fragment>', `#include <aomap_fragment>
	{	// cahaya pantul dari kain di bawahnya: permukaan yang menghadap ke bawah (sisi bawah lidah bahu, tutup saku, ujung kerah) tidak gelap total
		vec3 nW = inverseTransformDirection( normal, viewMatrix );
		reflectedLight.indirectDiffuse += material.diffuseColor * uBounce * smoothstep( 0.1, 0.9, - nW.y );
	}
#if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA )
	float aoV = vColor.r;
#ifdef JAS_BADAN
	aoV *= 1.0 - 0.62 * texture2D( uBayang, vNormalMapUv ).r;      // bayangan sentuh di sekitar saku
#endif
	float kAO = mix( 1.0, aoV, uAOStrength );
	reflectedLight.indirectDiffuse *= kAO;
	reflectedLight.indirectSpecular *= kAO;
	reflectedLight.directDiffuse *= mix( 1.0, kAO, uAODirect );
	reflectedLight.directSpecular *= mix( 1.0, kAO, uAODirect );
	#ifdef USE_SHEEN
		sheenSpecularIndirect *= kAO;
		sheenSpecularDirect *= mix( 1.0, kAO, uAODirect );
	#endif
#endif`);
  Object.assign(shader.defines ||= {}, defines);
}

export async function createAlma3D(container, options = {}) {
  const o = {
    baseUrl: './',
    draco: true,                         // pakai alma_draco.glb — butuh dekoder Draco
    dracoDecoderPath: 'https://www.gstatic.com/draco/versioned/decoders/1.5.7/',
    quality: 'auto',                     // 'auto' | '2k' | '4k'
    designSize: 2048,                    // resolusi kanvas desain (2048 = ±13,7 px/cm)
    shadows: 'auto',
    pan: true,                           // kanvas bisa digeser (klik kanan/Shift + seret, dua jari di HP, atau setDragMode('geser'))
    colors: {},                          // { Badan: '#ffffff', Kerah: '#1f2a44', Kancing: '#f1efe9', ... }
    saku: null,                          // susunan saku awal (daftar seperti getSaku()); null = info.saku.bawaan, [] = tanpa saku
    bis: null,                           // { aktif, sakuAtas, sakuBawah, warna: '#c9c7c2', lebarCm: 0.5..2 } (lihat setBis; bawaan abu-abu muda)
    weaveStrength: 0.5, aoStrength: 0.85,
    fabricGrain: 0.5,                    // 0..2: serat kain yang terlihat dari jarak biasa (belang halus & garis benang); 0 = polos
    labelLogo: 'auto',                   // logo di label: 'auto' = file dari alma.json (label.logo), false = label polos, atau URL gambar 5:6
    ...options,
  };
  const coarse = matchMedia('(pointer: coarse)').matches;
  const hi = o.quality === '4k' || (o.quality === 'auto' && !coarse);
  const shadows = o.shadows === 'auto' ? !coarse : !!o.shadows;
  const base = new URL(o.baseUrl, location.href);
  const url = (p) => new URL(p, base).href;
  const info = await (await fetch(url('alma.json'))).json();
  const S = info.atlas.sisi_cm;
  const pustaka = await (await fetch(url(info.saku.data))).json();      // pustaka saku: garis jahitan & letak ubin tiap lembar

  // --- renderer, scene, kamera ---
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, hi ? 2 : 1.5));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping ?? THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.85;
  renderer.shadowMap.enabled = shadows;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.domElement.style.cssText = 'display:block;width:100%;height:100%;touch-action:none';
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.34;      // cahaya pengisi lembut; bayangan hanya dari lampu utama yang jatuh pada bentuk kain
  const camera = new THREE.PerspectiveCamera(28, 1, 0.02, 20);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true; controls.dampingFactor = 0.08; controls.enablePan = o.pan !== false; controls.screenSpacePanning = true;
  controls.minDistance = 0.14; controls.maxDistance = 3.6;
  controls.minPolarAngle = 0.25; controls.maxPolarAngle = Math.PI - 0.35;

  // Lampu ikut arah kamera (seperti studio foto produk): sisi mana pun yang dilihat tetap terang.
  // Lampu utama datang dari kiri-atas-depan (menyamping), supaya lekukan, saku dan serat kain terbaca;
  // cahaya lingkungan hanya mengisi bayangan.
  scene.add(camera);
  const rig = new THREE.Object3D(); scene.add(rig);
  const key = new THREE.DirectionalLight(0xffffff, 2.5);
  key.position.set(-0.85, 0.8, 1.0).normalize().multiplyScalar(4);     // +z = ke arah kamera
  const rim = new THREE.DirectionalLight(0xffffff, 0.8);
  rim.position.set(1.4, 0.9, -3.2);            // dari belakang, memberi garis tepi
  const target = new THREE.Object3D(); scene.add(target);
  key.target = target; rim.target = target;
  rig.add(key, rim);
  if (shadows) {
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    Object.assign(key.shadow.camera, { left: -0.7, right: 0.7, top: 0.7, bottom: -0.7, near: 2.6, far: 5.4 });
    key.shadow.bias = -0.0004; key.shadow.normalBias = 0.004; key.shadow.radius = 3;   // bias kecil: lapisan yang terangkat beberapa mm (tutup saku, kerah) tetap menjatuhkan bayangan
  }

  // --- tekstur ---
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  const tl = new THREE.TextureLoader();
  const loadTex = (p, repeat) => new Promise((res, rej) => tl.load(url(p), (t) => {
    t.flipY = false; t.colorSpace = THREE.NoColorSpace; t.anisotropy = Math.min(8, maxAniso);
    if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat, repeat); }
    res(t);
  }, undefined, rej));
  const rep = S / info.tekstur.tile_cm;   // tile anyaman 1,2 cm diulang di seluruh atlas
  const GJ = info.pilihan?.garis_jahitan || {}, GT = info.tekstur.jahitan_garis;
  const loadImg = (p) => new Promise((res, rej) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => res(i); i.onerror = rej; i.src = url(p); });
  let [stitchN, weaveN, weaveInN, seamN, maskImg] = await Promise.all([

    loadTex(info.tekstur.jahitan_normal[hi ? '4k' : '2k']),
    loadTex(info.tekstur.tenun_normal), loadTex(info.tekstur.tenun_normal, rep), GT ? loadTex(GT.file) : null,
    loadImg(info.tekstur.masker_pola),
  ]);
  weaveN.wrapS = weaveN.wrapT = THREE.RepeatWrapping;
  if (seamN) { seamN.wrapS = THREE.RepeatWrapping; seamN.wrapT = THREE.ClampToEdgeWrapping; }

  const designCanvas = document.createElement('canvas');
  designCanvas.width = designCanvas.height = o.designSize;
  const designCtx = designCanvas.getContext('2d');
  const designTex = new THREE.CanvasTexture(designCanvas);
  designTex.flipY = false; designTex.colorSpace = THREE.SRGBColorSpace; designTex.anisotropy = Math.min(8, maxAniso);

  // peta efek teknik cetak: 1×1 piksel sampai ada gambar yang memakai teknik (lihat drawLayer)
  const fxKosong = (r, g, b) => { const t = new THREE.DataTexture(new Uint8Array([r, g, b, 255]), 1, 1, THREE.RGBAFormat, THREE.UnsignedByteType); t.colorSpace = THREE.NoColorSpace; t.needsUpdate = true; return t; };
  const fx = { A: null, B: null, texA: fxKosong(128, 128, 0), texB: fxKosong(0, 0, 0), ops: [], n: 0, sig: '', sigLama: '', cache: new WeakMap(), relief: [] };      // n = banyaknya layer berteknik
  const bisGeo = { grup: [], gen: 0, data: null, raf: 0, sig: '', dipakai: false, ms: {}, uji: null }, BIS_TINGGI_M = 0.002;      // lapisan bis 3D (lihat bisBangun)
  const relief = { grup: [], sig: '', gen: 0, timer: 0, segitiga: new WeakMap() };      // lapisan bordir timbul (lihat bangunRelief)
  const grainTex = makeFabricTexture(hi ? 512 : 256);
  grainTex.anisotropy = Math.min(8, maxAniso);
  const shared = {
    uGrainMap: { value: grainTex }, uGrainRep: { value: new THREE.Vector2(S / 8.0, S / 37.0) },
    uGrain: { value: o.fabricGrain }, uGrainBump: { value: 0.14 }, uFiberFloor: { value: 0.022 },
    uDesign: { value: designTex }, uDesignOn: { value: 1 },
    uFxA: { value: fx.texA }, uFxB: { value: fx.texB }, uFxOn: { value: 0 }, uFxMm: { value: S * 10 },
    uDetailMap: { value: weaveN }, uDetailRepeat: { value: rep }, uDetailScale: { value: new THREE.Vector2(o.weaveStrength, -o.weaveStrength) },
    uInkFlatten: { value: 0.6 }, uInkRoughness: { value: 0.62 },
    uAOStrength: { value: o.aoStrength }, uAODirect: { value: 0.3 }, uBounce: { value: 0.3 },
    uYokeF: { value: new THREE.Vector4(0, 0, 0, 0) }, uYokeB: { value: new THREE.Vector4(0, 0, 0, 0) },
    uYokeColF: { value: new THREE.Color(1, 1, 1) }, uYokeColB: { value: new THREE.Color(1, 1, 1) }, uYokeVMax: { value: (GJ.tinggi_pola_maks_cm || 0) / S },
    uSeamMap: { value: seamN }, uSeamRep: { value: new THREE.Vector2(GT ? S / GT.lebar_cm : 1, GT ? S / GT.tinggi_cm : 1) },
    uRefOn: { value: 0 }, uRefNight: { value: 0 }, uRefBadan: { value: new THREE.Vector4(-1e4, -1e4, -1, 0) }, uRefLengan: { value: new THREE.Vector4(-1e4, -1e4, 0, 0) },
    uRefPot: { value: Array.from({ length: 16 }, () => new THREE.Vector4()) }, uRefPotR: { value: Array.from({ length: 16 }, () => new THREE.Vector4()) }, uRefN: { value: 0 },
    uGaris: { value: null }, uBayang: { value: null },
    uBisOn: { value: 0 }, uBisSaku: { value: 0 }, uBisW: { value: 10 }, uBisWS: { value: 10 }, uBisCol: { value: new THREE.Color(0xc9c7c2) }, uBisLengan: { value: new THREE.Vector4(0, 10, 1, 41.4) },
    uRefLebar: { value: new THREE.Vector4(2, 1, 0, 0) }, uRefTepiCol: { value: new THREE.Color(1, 0.35, 0.08) }, uRefHem: { value: new Float32Array(64) }, uRefHemU: { value: new THREE.Vector4(0, 1, 0, 1) },
  };

  // garis jahitan saku (cm di bidang 150 x 150) -> kisi jarak & posisi (mm) untuk shader: benang digambar tajam di semua jarak pandang
  const GN = 1024;
  function tambahGaris(G, g) {
    const N = GN, mm = (S * 10) / N, W = 6, { D, best } = G, n = g.length / 2; let s0 = 0, T = 0;
    for (let i = 0; i < n - 1; i++) T += Math.hypot(g[2 * i + 2] - g[2 * i], g[2 * i + 3] - g[2 * i + 1]) * 10;
    const Z = 3.3 * Math.round(T / 3.3) - T, sisa = 2.1;      // jahitan mulai dan berakhir di lubang jarum: setik terakhirnya utuh
    for (let i = 0; i < n - 1; i++) {
      const x0 = g[2 * i] * 10, y0 = g[2 * i + 1] * 10, x1 = g[2 * i + 2] * 10, y1 = g[2 * i + 3] * 10, L = Math.hypot(x1 - x0, y1 - y0); if (L < 1e-6) continue;
      const tx = (x1 - x0) / L, ty = (y1 - y0) / L, awal = i === 0, akhir = i === n - 2, kZ = akhir ? L + Z : L;
      for (let py = Math.max(0, Math.floor((Math.min(y0, y1) - W) / mm)); py <= Math.min(N - 1, Math.ceil((Math.max(y0, y1) + W) / mm)); py++) for (let px = Math.max(0, Math.floor((Math.min(x0, x1) - W) / mm)); px <= Math.min(N - 1, Math.ceil((Math.max(x0, x1) + W) / mm)); px++) {
        const dx = (px + 0.5) * mm - x0, dy = (py + 0.5) * mm - y0, a = dx * tx + dy * ty, e = dx * ty - dy * tx, d = Math.hypot(e, a - Math.max(0, Math.min(L, a))), q = py * N + px;
        if ((awal && a < -sisa) || (akhir && a > kZ + sisa) || d > W || d >= best[q]) continue;      // di luar ujung garis: tanpa benang, garis lain di dekatnya tidak terpotong
        best[q] = d; D[2 * q] = (awal && a < 0) || (akhir && a > L) ? e : Math.sign(e || 1) * d; D[2 * q + 1] = s0 + Math.max(0, Math.min(kZ, a));
      }
      s0 += L;
    }
  }
  function buatGaris() {
    const G = { D: new Float32Array(GN * GN * 2).fill(99), best: new Float32Array(GN * GN).fill(1e9) };
    G.tex = new THREE.DataTexture(G.D, GN, GN, THREE.RGFormat, THREE.FloatType); G.tex.minFilter = G.tex.magFilter = THREE.NearestFilter; G.tex.colorSpace = THREE.NoColorSpace; G.tex.flipY = false; G.tex.needsUpdate = true; return G;
  }
  const garisBadan = buatGaris(), garisSaku = buatGaris(); shared.uGaris.value = garisBadan.tex;      // badan: jahitan kantong yang tembus ke kain; saku: diisi aturUbin()
  // bayangan sentuh kain di sekitar saku (digambar ulang tiap saku berubah)
  const bayangKanvas = document.createElement('canvas'); bayangKanvas.width = bayangKanvas.height = 512;
  const bayangTex = new THREE.CanvasTexture(bayangKanvas); bayangTex.flipY = false; bayangTex.colorSpace = THREE.NoColorSpace; shared.uBayang.value = bayangTex;

  // --- material per bagian ---
  const mats = {};      // mats[part] = { luar, dalam }
  function makeMat(part, side) {
    const outer = side === 'Luar';
    const m = new THREE.MeshPhysicalMaterial({
      color: 0xffffff, roughness: 0.94, metalness: 0,          // drill / twill doff
      specularIntensity: 0.16,
      sheen: 0.5, sheenRoughness: 0.85, sheenColor: new THREE.Color(0.2, 0.2, 0.2),   // sedikit kilap lembut kain tenun (warna diatur di setPartColor)
      vertexColors: true,
      normalMap: outer ? stitchN : weaveInN,
      normalScale: new THREE.Vector2(1, -1),        // tekstur dibuat dengan +Y = atas gambar
    });
    if (!outer) m.normalScale.set(0.6, -0.6);
    m.name = `${part}_${side}`;
    const defines = outer ? { PDH_DESIGN: '', PDH_DETAIL: '', PDH_UVK: '1.0' } : { PDH_UVK: (1 / rep).toFixed(8) };   // normal map sisi dalam diulang: kembalikan UV ke skala atlas
    defines.USE_UV1 = '';                                    // TEXCOORD_1 (uv1) = posisi sepanjang jalur bis -> jahitan putus-putus bis; di saku: koordinat ubin garis jahitan
    const saku = KAIN_SAKU.includes(part);
    if (part === 'Badan') defines.JAS_BADAN = ''; if (saku) defines.JAS_SAKU = ''; if (part === 'TutupSaku') defines.JAS_REKAT = '';
    const yoke = part === 'Badan' && !!seamN;                // hanya badan yang punya garis jahitan mendatar + warna bagian atas
    if (yoke) Object.assign(defines, { PDH_YOKE: '', PDH_YOKE_K: outer ? '1.0' : '0.88', PDH_YOKE_S: outer ? '1.0' : '0.8' });
    const kodePita = outer && part === 'Lengan' ? 5 : 0;      // jas: tanpa pita reflektif; 5 = kain luar lengan (bis lengan)
    m.onBeforeCompile = (sh) => { patchShader(sh, shared, defines); sh.uniforms.uRefPart = { value: kodePita }; if (saku) sh.uniforms.uGaris = { value: garisSaku.tex }; };
    m.customProgramCacheKey = () => `alma-${outer ? 'luar' : 'dalam'}${yoke ? '-garis' : ''}${part === 'Badan' || saku ? `-${part}` : ''}`;
    return m;
  }
  for (const p of FABRIC_PARTS) mats[p] = { luar: makeMat(p, 'Luar'), dalam: BERSISI_DALAM.includes(p) ? makeMat(p, 'Dalam') : null };
  // furing (seluruh sisi dalam jas + pita leher): tidak menerima desain, kain lebih licin dan sedikit berkilau, anyaman sangat halus
  mats.Furing = { luar: makeMat('Furing', 'Dalam'), dalam: null };
  Object.assign(mats.Furing.luar, { roughness: 0.6, sheen: 0.4, sheenRoughness: 0.5 }); mats.Furing.luar.normalScale.set(0.16, -0.16);
  const btnMat = new THREE.MeshPhysicalMaterial({ color: 0xf1efe9, roughness: 0.36, metalness: 0, clearcoat: 0.35, clearcoatRoughness: 0.3 });   // kancing plastik agak mengilap
  btnMat.name = 'Kancing_Luar';
  const btnHole = new THREE.MeshStandardMaterial({ color: 0x77756f, roughness: 0.9, metalness: 0 });                                             // lubang benang kancing
  mats.Kancing = { luar: btnMat, dalam: null };
  mats.KancingBesi = { luar: new THREE.MeshStandardMaterial({ color: 0xb4b5b8, roughness: 0.3, metalness: 1 }), dalam: null }; mats.KancingBesi.luar.name = 'KancingBesi_Luar';      // kancing jepret
  mats.Celah = { luar: new THREE.MeshStandardMaterial({ color: 0x14150f, roughness: 1, metalness: 0 }), dalam: null }; mats.Celah.luar.name = 'Celah_Luar';      // rongga di balik bibir saku
  mats.BisSaku = { luar: makeMat('BisSaku', 'Luar'), dalam: null };      // pita bis di tepi saku

  // --- model ---
  const loader = new GLTFLoader();
  if (o.draco) { const d = new DRACOLoader(); d.setDecoderPath(o.dracoDecoderPath); loader.setDRACOLoader(d); }
  const gantungOn = false;                 // jas: tampilan gantung belum ada
  let goyang = null, gantunganAktif = null, modeAyun = 'putar';
  const pakaiGantung = (inf) => gantungOn && !!inf.gantung;
  const muatGlb = (inf) => { const f = pakaiGantung(inf) ? inf.gantung : inf.model; return loader.loadAsync(url(o.draco ? f.glb_draco : f.glb)); };
  const [gltf, gltfSaku, dataPermukaan] = await Promise.all([muatGlb(info), loader.loadAsync(url(o.draco ? info.saku.glb_draco : info.saku.glb)), fetch(url(info.permukaan.berkas)).then((r) => r.arrayBuffer())]);
  const model = new THREE.Group();        // pembungkus: isi GLB diganti saat lengan diganti, geseran & label tetap
  const meshes = [];
  let isi = null;
  // --- saku: bentuk datar dari pustaka (saku.glb) ditekuk mengikuti permukaan jas, jadi bisa diletakkan di mana saja di kedua sisi depan ---
  // Satu entri = { id, jenis, ukuran, lebar, tinggi, sudut, tutup, kunci, putar, warna, pola, x, y (pusat saku, cm kanvas), pasangan (true = juga di sisi seberang, dicerminkan) }.
  // sudut = 'bulat' | 'miring' | 'siku' (berlaku untuk badan saku dan tutupnya sekaligus); tutup = 'ada' | 'tanpa'; lebar & tinggi (cm) = null berarti ukuran normal jenis itu.
  // kunci (pengunci tutup) = 'kancing' | 'perekat' (dari luar hanya tampak jahitan kotak bersilang) | 'besi' (kancing besi) | 'tanpa'. putar = kemiringan saku (derajat, ujung ke arah samping naik); null = bawaan jenisnya.
  // warna = null (ikut warna umum dari setPartColor) atau { saku, tutup, kancing, besi }: warna khusus saku ini; yang tidak diisi ikut warna umum.
  const JENIS = info.saku.jenis, jenisSaku = (id) => JENIS.find((j) => j.id === id), SELA = info.saku.sela_cm ?? 0.3;
  const daftar = [], wujud = new Map(), lembaran = new Map(), grupSaku = new THREE.Group(); let nomorSaku = 0;
  const BATAS_SAKU_ATAS = info.bis?.batas_saku_atas_cm ?? 40;      // pusat saku di atas garis ini (cm kanvas) = saku atas (dada), selebihnya saku bawah: masing-masing punya pengaturan bis sendiri
  const kelompokBis = (e) => (e.y < BATAS_SAKU_ATAS ? 'Atas' : 'Bawah');
  const LAWAN = { depan_kiri: 'depan_kanan', depan_kanan: 'depan_kiri' }, tengahPola = (p) => info.pola[p].garis_tengah_x_cm;
  const WARNA_SAKU = ['saku', 'tutup', 'kancing', 'besi'], KUNCI_WARNA = { Saku: 'saku', TutupSaku: 'tutup', Kancing: 'kancing', KancingBesi: 'besi' }, bahanSaku = new Map();
  const buatBahan = (part) => (part === 'Saku' || part === 'TutupSaku' ? makeMat(part, 'Luar') : mats[part].luar.clone());
  function bahanUntuk(e, part) {              // bahan bersama, atau salinan berwarna sendiri untuk saku ini
    const berbis = e.jenis === 'bobok' && part === 'Saku' && bis[`saku${kelompokBis(e)}`], k = KUNCI_WARNA[part], hex = berbis ? bis.warna : k && e.warna?.[k]; if (!hex) return mats[part].luar;      // saku bobok + bis saku: kedua bibirnya berwarna bis
    const nama = `${e.id}:${part}`; let m = bahanSaku.get(nama); if (!m) { m = buatBahan(part); bahanSaku.set(nama, m); } m.userData.dipakai = true;
    if (m.userData.hex !== hex) { m.userData.hex = hex; m.color.set(hex); if (KAIN_SAKU.includes(part)) m.sheenColor.copy(kilapKain(m.color)); } return m;
  }

  // peta permukaan badan (kisi 1 cm): posisi, normal halus, AO, dan jarak ke batas saku; dibaca dengan interpolasi kubik
  function buatPermukaan(P, buf) {
    const D = new Int16Array(buf), kp = 1 / P.skala.posisi, kn = 1 / P.skala.normal, ka = 1 / P.skala.ao, kb = 1 / P.skala.batas, L = P.langkah_cm, wx = [0, 0, 0, 0], wy = [0, 0, 0, 0], dx = [0, 0, 0, 0], dy = [0, 0, 0, 0];
    const bobot = (t, w, d) => { const t2 = t * t, t3 = t2 * t; w[0] = -0.5 * t + t2 - 0.5 * t3; w[1] = 1 - 2.5 * t2 + 1.5 * t3; w[2] = 0.5 * t + 2 * t2 - 1.5 * t3; w[3] = -0.5 * t2 + 0.5 * t3; d[0] = -0.5 + 2 * t - 1.5 * t2; d[1] = -5 * t + 4.5 * t2; d[2] = 0.5 + 4 * t - 4.5 * t2; d[3] = -t + 1.5 * t2; };
    return {
      // X, Y = cm kanvas -> h: 0-2 posisi, 3-5 normal, 6 AO, 7-9 arah kanan pola, 10-12 arah atas pola (belum dinormalkan)
      ambil(pn, X, Y, h) {
        const p = P.panel[pn], fx_ = (X - p.x0) / L, fy = (Y - p.y0) / L, i = Math.max(1, Math.min(p.nx - 3, Math.floor(fx_))), j = Math.max(1, Math.min(p.ny - 3, Math.floor(fy)));
        bobot(Math.max(-0.5, Math.min(1.5, fx_ - i)), wx, dx); bobot(Math.max(-0.5, Math.min(1.5, fy - j)), wy, dy); h.fill(0);
        for (let b = 0; b < 4; b++) for (let a = 0; a < 4; a++) {
          const q = p.awal + ((j + b - 1) * p.nx + i + a - 1) * 8, w = wx[a] * wy[b], u = dx[a] * wy[b], v = -wx[a] * dy[b];
          for (let e = 0; e < 3; e++) { const c = D[q + e]; h[e] += w * c; h[7 + e] += u * c; h[10 + e] += v * c; h[3 + e] += w * D[q + 3 + e]; }
          h[6] += w * D[q + 6];
        }
        for (let e = 0; e < 3; e++) { h[e] *= kp; h[7 + e] *= kp; h[10 + e] *= kp; h[3 + e] *= kn; } h[6] = Math.max(0, Math.min(1, h[6] * ka)); return h;
      },
      batas(pn, X, Y) {                      // cm sampai daerah terlarang: lapel, kancing & bis tepi depan, lubang lengan, jahitan sisi, kelim (negatif = melanggar)
        const p = P.panel[pn], fx_ = (X - p.x0) / L, fy = (Y - p.y0) / L, i = Math.floor(fx_), j = Math.floor(fy); if (i < 0 || j < 0 || i >= p.nx - 1 || j >= p.ny - 1) return -9;
        const u = fx_ - i, v = fy - j, g = (a, b) => D[p.awal + ((j + b) * p.nx + i + a) * 8 + 7]; return (g(0, 0) * (1 - u) * (1 - v) + g(1, 0) * u * (1 - v) + g(0, 1) * (1 - u) * v + g(1, 1) * u * v) * kb;
      },
    };
  }
  const _h = new Float64Array(13), jepit = (v, a, b) => Math.max(a, Math.min(b, v));
  // --- ukuran: bentuk dasar hanya direntang di bagian polosnya (zona lentur), jadi sudut, jahitan dan kancing tetap seukuran aslinya ---
  const LANDAI = 0.12, RL = 1 / (1 - LANDAI);
  const ramp = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t < LANDAI ? (t * t * RL) / (2 * LANDAI) : t > 1 - LANDAI ? 1 - ((1 - t) * (1 - t) * RL) / (2 * LANDAI) : (t - LANDAI / 2) * RL);
  const lereng = (t) => (t <= 0 || t >= 1 ? 0 : t < LANDAI ? (t * RL) / LANDAI : t > 1 - LANDAI ? ((1 - t) * RL) / LANDAI : RL);
  const keadaan = (e) => (e.tutup === 'tanpa' ? 'tanpa' : 'bertutup'), ukuranNormal = (e) => jenisSaku(e.jenis).ukuran[e.ukuran];
  const ukuranPakai = (e) => { const n = ukuranNormal(e); return [e.lebar ?? n.lebar_cm, e.tinggi ?? n.tinggi_cm]; };
  function lambung(P) {                       // segi banyak cembung terluar
    const Q = P.map((p) => [...p]).sort((a, b) => a[0] - b[0] || a[1] - b[1]), H = [], c = (o_, a, b) => (a[0] - o_[0]) * (b[1] - o_[1]) - (a[1] - o_[1]) * (b[0] - o_[0]);
    for (const q of [Q, [...Q].reverse()]) { const h = []; for (const p of q) { while (h.length > 1 && c(h[h.length - 2], h[h.length - 1], p) <= 0) h.pop(); h.push(p); } H.push(...h.slice(0, -1)); }
    return H;
  }
  const regangan = new Map();
  function regang(e) {
    const j = jenisSaku(e.jenis), [W, H] = ukuranPakai(e), kd = keadaan(e), kunci = [j.id, W, H, kd, e.sudut].join('|'); let R = regangan.get(kunci); if (R) return R;
    const { x: zx = [], y: zb, y0, t: zt, h: h0, naik = 0.5 } = j.lentur, [W0, H0, T0] = j.dasar, a = (W - W0) / 2, dH = H - H0, zy = kd === 'tanpa' && y0 ? y0 : zb;
    const dT = zt && kd !== 'tanpa' ? jepit(0.286 * dH, -0.8 * (zt[1] - zt[0]), 0.35 * T0) : 0, dB = zy ? dH - dT : 0, g = h0 == null ? 1 : jepit(Math.min(W / W0, H / H0), 0.45, 1.2), hb = (h0 ?? 0) / 100;
    const fx_ = (x) => { const q = Math.abs(x); let d = 0; for (const [p, r, w] of zx) d += w * ramp((q - p) / (r - p)); return x + Math.sign(x) * a * d; }, gx = (x) => { const q = Math.abs(x); let d = 0; for (const [p, r, w] of zx) d += (w * lereng((q - p) / (r - p))) / (r - p); return Math.max(1, 1 + a * d); };      // bagian yang dipadatkan: arah cahaya tetap, supaya kerutnya tidak menajam
    const fy = (y) => y - (1 - naik) * dH + (zy ? dB * ramp((y - zy[0]) / (zy[1] - zy[0])) : 0) + (dT ? dT * ramp((y - zt[0]) / (zt[1] - zt[0])) : 0), gy = (y) => Math.max(1, 1 + (zy ? (dB * lereng((y - zy[0]) / (zy[1] - zy[0]))) / (zy[1] - zy[0]) : 0) + (dT ? (dT * lereng((y - zt[0]) / (zt[1] - zt[0]))) / (zt[1] - zt[0]) : 0));
    const titik = (u, v) => [fx_(u), fy(v)], P = (L) => L.map(([u, v]) => titik(u, v));
    R = { kunci, W, H, T: kd === 'tanpa' || !T0 ? 0 : T0 + dT, tetap: Math.abs(a) < 1e-6 && Math.abs(dH) < 1e-6, titik, gx, gy, fh: (h) => (h > hb && g !== 1 ? hb + (h - hb) * g : h), dh: (h) => (h > hb ? g : 1), bentuk: P(j.bentuk[kd]), bayang: P(j.bayang_bentuk || j.bentuk[kd]), jahit: (j.jahit || []).map(P), area: j.area?.[kd] ? P(j.area[kd]) : null, lembar: new Map() };
    R.ruang = R.jahit.length ? lambung([...R.bentuk, ...R.jahit.flat()]) : R.bentuk; if (regangan.size > 60) regangan.delete(regangan.keys().next().value); regangan.set(kunci, R); return R;
  }
  function lembarRegang(nama, R) {            // lembar pustaka pada ukuran R
    if (nama.startsWith('bis|')) return lembarBis(nama, R);
    const B = lembaran.get(nama), kaku = pustaka.kaku[nama]; if (!B || R.tetap) return B; let Q = R.lembar.get(nama); if (Q) return Q;
    const { n } = B, pos = new Float32Array(n * 3), nrm = B.nrm.slice(), lok = new Float32Array(n * 2);
    if (kaku) {                                // kancing: hanya pindah tempat
      const dekat = new Uint8Array(n), alas = kaku.map(() => 1e9); for (let i = 0; i < n; i++) { let d = 1e9; kaku.forEach(([u, v], k) => { const q = Math.hypot(B.pos[3 * i] * 100 - u, B.pos[3 * i + 1] * 100 - v); if (q < d) { d = q; dekat[i] = k; } }); alas[dekat[i]] = Math.min(alas[dekat[i]], B.pos[3 * i + 2]); }
      const G = kaku.map(([u, v], k) => { const p = R.titik(u, v); return [(p[0] - u) / 100, (p[1] - v) / 100, R.fh(alas[k]) - alas[k]]; }); for (let i = 0; i < n; i++) { const d = G[dekat[i]]; for (let q = 0; q < 3; q++) pos[3 * i + q] = B.pos[3 * i + q] + d[q]; lok[2 * i] = B.lok[2 * i] + d[0]; lok[2 * i + 1] = B.lok[2 * i + 1] + d[1]; }
    } else for (let i = 0; i < n; i++) {
      const u = B.pos[3 * i] * 100, v = B.pos[3 * i + 1] * 100, h = B.pos[3 * i + 2], p = R.titik(u, v), l = R.titik(B.lok[2 * i] * 100, B.lok[2 * i + 1] * 100), a = R.dh(h);
      pos[3 * i] = p[0] / 100; pos[3 * i + 1] = p[1] / 100; pos[3 * i + 2] = R.fh(h); lok[2 * i] = l[0] / 100; lok[2 * i + 1] = l[1] / 100;
      const q0 = (nrm[3 * i] * a) / R.gx(u), q1 = (nrm[3 * i + 1] * a) / R.gy(v), k = 1 / (Math.hypot(q0, q1, nrm[3 * i + 2]) || 1); nrm[3 * i] = q0 * k; nrm[3 * i + 1] = q1 * k; nrm[3 * i + 2] *= k;
    }
    Q = { ...B, pos, nrm, lok }; R.lembar.set(nama, Q); return Q;
  }
  // --- bis di tepi saku: pita kain 2 mm seperti bis di tepi jas (bisKulit), dibuat di bentuk datar lembarnya lalu ikut ditekuk ke badan ---
  // tutup saku (no. 2 & 8) dan saku tempel tanpa tutup: 'U' = sisi & bawah, 'atas' = tepi atas saja; saku bibir dada: selalu satu garis di mulutnya; saku bobok: warna bibirnya (lihat bahanUntuk)
  // saku atas (dada) memakai bis.sakuAtas & bentukAtas, saku bawah memakai bis.sakuBawah & bentukBawah; saku yang digeser melewati batasnya langsung ikut kelompok barunya
  function bisPada(e, lembar) {                // lembar pita untuk saku ini: 'bis|lembar asal|letak|lebar mm'
    const g = kelompokBis(e); if (!bis[`saku${g}`] || e.jenis === 'bobok') return []; const cari = (part) => lembar.find((n) => { const B = lembaran.get(n); return B?.desain && B.part === part; }), asal = cari('TutupSaku') || cari('Saku');
    return asal ? [`bis|${asal}|${e.jenis === 'bibir' ? 'atas' : bis[`bentuk${g}`]}|${Math.min(bis.lebarCm, BIS_SAKU_MAKS_CM) * 10}`] : [];
  }
  function tepiLembar(A) {                     // sekali per lembar: titik las, kain utamanya (tanpa jahitan penguat di ujung mulut), dan tepi terbukanya: atas | sisi & bawah
    if (A.tepi) return A.tepi; const I = A.idx.array, peta = new Map(), w = new Int32Array(A.n), wakil = [];
    for (let i = 0; i < A.n; i++) { const k = `${Math.round(A.pos[3 * i] * 1e5)},${Math.round(A.pos[3 * i + 1] * 1e5)},${Math.round(A.pos[3 * i + 2] * 1e5)}`; let id = peta.get(k); if (id === undefined) { id = wakil.length; peta.set(k, id); wakil.push(i); } w[i] = id; }
    const nW = wakil.length, induk = Int32Array.from({ length: nW }, (_, i) => i), akar = (a) => { while (induk[a] !== a) a = induk[a] = induk[induk[a]]; return a; };
    for (let t = 0; t < I.length; t += 3) { const r = akar(w[I[t]]); induk[akar(w[I[t + 1]])] = r; induk[akar(w[I[t + 2]])] = r; }
    const jum = new Int32Array(nW); for (let t = 0; t < I.length; t += 3) jum[akar(w[I[t]])]++; let utama = 0; for (let i = 1; i < nW; i++) if (jum[i] > jum[utama]) utama = i;
    const L = [], sisi = new Map(); let yAtas = -1e9;
    for (let t = 0; t < I.length; t += 3) { if (akar(w[I[t]]) !== utama) continue; L.push(t); for (let c = 0; c < 3; c++) { const a = w[I[t + c]], b = w[I[t + ((c + 1) % 3)]]; yAtas = Math.max(yAtas, A.pos[3 * I[t + c] + 1]); if (a === b) continue; const k = a < b ? a * 1048576 + b : b * 1048576 + a; sisi.set(k, (sisi.get(k) || 0) + 1); } }
    const tepi = { atas: [], U: [] }, y = (id) => A.pos[3 * wakil[id] + 1];
    for (const [k, n] of sisi) if (n === 1) { const a = Math.floor(k / 1048576), b = k % 1048576; tepi[Math.min(y(a), y(b)) > yAtas - 2e-4 ? 'atas' : 'U'].push([a, b]); }
    const rantai = (E) => {                    // sisi-sisi yang bersambung diurutkan: panjang sepanjang tepi menerus, jadi jahitan putus-putusnya rata
      const T = new Map(), out = []; E.forEach(([a, b], i) => { for (const q of [a, b]) { if (!T.has(q)) T.set(q, []); T.get(q).push(i); } }); const pakai = new Uint8Array(E.length);
      for (const awal of [...[...T].filter(([, v]) => v.length === 1).map(([k]) => k), ...T.keys()]) { let q = awal, i; while ((i = T.get(q).find((z) => !pakai[z])) !== undefined) { pakai[i] = 1; const [a, b] = E[i], r = a === q ? b : a; out.push([q, r]); q = r; } }
      return out;
    };
    return (A.tepi = { w, wakil, nW, L, sisi, kain: Uint8Array.from({ length: nW }, (_, i) => (akar(i) === utama ? 1 : 0)), atas: rantai(tepi.atas), U: rantai(tepi.U) });
  }
  function aoBis(A) {                          // gelap-terang (AO) lembar untuk pita bisnya. Jahitan penguat di ujung mulut saku tertutup pita, jadi noda gelap di sekitarnya
    if (A.aoBis) return A.aoBis;               // diganti AO kain di tempat lain yang sama jauhnya dari tepi atas dan dari tepi sisi / bawah
    const { w, wakil, kain, atas, U } = tepiLembar(A), n = A.n, P = A.pos, ao = (A.aoBis = Float32Array.from({ length: n }, (_, i) => A.warna[4 * i])), J = [], dekat = [], jauh = [];
    for (let i = 0; i < n; i++) if (!kain[w[i]]) J.push(i); if (!J.length) return ao;
    const jarak = (i, E) => { let b = 1e9; for (const [p, q] of E) { const ax = P[3 * wakil[p]], ay = P[3 * wakil[p] + 1], dx = P[3 * wakil[q]] - ax, dy = P[3 * wakil[q] + 1] - ay, t = jepit(((P[3 * i] - ax) * dx + (P[3 * i + 1] - ay) * dy) / (dx * dx + dy * dy || 1e-12), 0, 1); b = Math.min(b, Math.hypot(P[3 * i] - ax - t * dx, P[3 * i + 1] - ay - t * dy)); } return b * 1000; };
    for (let i = 0; i < n; i++) { if (!kain[w[i]]) continue; let d = 1e9; for (const j of J) d = Math.min(d, Math.hypot(P[3 * i] - P[3 * j], P[3 * i + 1] - P[3 * j + 1])); if (d < 0.014) dekat.push(i); else if (d > 0.018) jauh.push([i, jarak(i, atas), jarak(i, U)]); }
    const acuan = (c, d) => { let s = 0, b = 0; for (const q of jauh) { const e = (q[c] - d) / 0.6; if (q[c] > q[3 - c] || e > 3 || e < -3) continue; const k = Math.exp(-0.5 * e * e); s += k * ao[q[0]]; b += k; } return b > 1e-6 ? s / b : 1; };
    for (const i of dekat) ao[i] = Math.max(ao[i], Math.min(acuan(1, jarak(i, atas)), acuan(2, jarak(i, U)))); return ao;
  }
  function lembarBis(nama, R) {
    let Q = R.lembar.get(nama); if (Q) return Q; const [, asal, letak, mm] = nama.split('|'), WS = +mm, A = lembaran.get(asal), B = lembarRegang(asal, R), { w, wakil, nW, L, sisi, [letak]: E } = tepiLembar(A), ao = aoBis(A), n = A.n;
    const Nw = new Float32Array(nW * 3); for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) Nw[3 * w[i] + c] += B.nrm[3 * i + c];
    for (let i = 0; i < nW; i++) { const l = Math.hypot(Nw[3 * i], Nw[3 * i + 1], Nw[3 * i + 2]) || 1; Nw[3 * i] /= l; Nw[3 * i + 1] /= l; Nw[3 * i + 2] /= l; }
    const S0 = new Float32Array(E.length), F = new Float32Array(n), T1 = new Float32Array(n * 2), K = new Float32Array(n * 4), at = (id, c) => B.pos[3 * wakil[id] + c]; let s0 = 0;
    E.forEach(([a, b], i) => { S0[i] = s0; s0 += Math.hypot(at(b, 0) - at(a, 0), at(b, 1) - at(a, 1)); });
    for (let i = 0; i < n; i++) {              // jarak tiap titik ke tepi yang diberi bis (mm) dan letaknya sepanjang tepi (m)
      const x = B.pos[3 * i], y = B.pos[3 * i + 1]; let best = 1e9;
      for (let q = 0; q < E.length; q++) { const ax = at(E[q][0], 0), ay = at(E[q][0], 1), dx = at(E[q][1], 0) - ax, dy = at(E[q][1], 1) - ay, l2 = dx * dx + dy * dy || 1e-12, t = jepit(((x - ax) * dx + (y - ay) * dy) / l2, 0, 1), d = Math.hypot(x - ax - t * dx, y - ay - t * dy); if (d < best) { best = d; T1[2 * i + 1] = S0[q] + t * Math.sqrt(l2); } }
      F[i] = best * 1000; K.set([ao[i], 1, F[i] / 25, F[i] / 25], 4 * i);
    }
    const G = bisKulit({ I: A.idx.array, w, P: B.pos, N: B.nrm, T: B.lok, T1, K, n }, [{ L: L.filter((t) => Math.min(F[A.idx.array[t]], F[A.idx.array[t + 1]], F[A.idx.array[t + 2]]) < WS + 0.5), bid: [{ no: 0, F, k: 1, c: -WS }] }], { Nw, tinggi: new Float32Array(nW).fill(BIS_TINGGI_M), sisi }, 0.001);
    const idx = Uint32Array.from(G ? G.idx : []), bal = idx.slice(); for (let i = 0; i < bal.length; i += 3) { const t = bal[i]; bal[i] = bal[i + 1]; bal[i + 1] = t; }
    Q = { n: G ? G.pos.length / 3 : 0, pos: Float32Array.from(G?.pos || []), nrm: Float32Array.from(G?.nor || []), lok: Float32Array.from(G?.uvA || []), warna: Float32Array.from(G?.col || []), st: Float32Array.from(G?.uv1A || []), ubin: null, idx: new THREE.BufferAttribute(idx, 1), bal: new THREE.BufferAttribute(bal, 1), part: 'BisSaku', desain: false };
    R.lembar.set(nama, Q); return Q;
  }
  // letak satu sisi: cermin, sudut supaya tepi atas saku mendatar di badan (+ putar), dan fungsi lokal (m) -> kanvas (cm)
  const seberang = ({ pola, x }) => ({ pola: LAWAN[pola], x: tengahPola(LAWAN[pola]) - (x - tengahPola(pola)) });      // letak cermin di sisi seberang
  function letakkan(e, lawan = false) {
    const { pola, x } = lawan ? seberang(e) : e, y = e.y, cermin = pola === 'depan_kanan', k = cermin ? -1 : 1; let a = 0, b = 0;
    for (const [i, j] of [[0, 0], [-4, 0], [4, 0], [0, -4], [0, 4]]) { permukaan.ambil(pola, x + i, y + j, _h); a -= _h[8]; b += _h[11]; }
    const th = Math.atan2(a, b) + (k * (e.putar || 0) * Math.PI) / 180, c = Math.cos(th), s = Math.sin(th);
    return { pola, x, y, cermin, th, c, s, k, X: (u, v) => x + 100 * (k * u * c - v * s), Y: (u, v) => y - 100 * (k * u * s + v * c) };
  }
  const syarat = (e, s) => !s || s.split(' ').every((q) => (q === 'bertutup' ? e.tutup !== 'tanpa' : q === 'tanpa' ? e.tutup === 'tanpa' : q === 'kancing' || q === 'besi' ? e.kunci === q : q === e.sudut));
  const keKanvas = (P, l) => P.map(([u, v]) => [l.X(u / 100, v / 100), l.Y(u / 100, v / 100)]), tapak = (e, l) => keKanvas(regang(e).bentuk, l);      // segi banyak cembung di kanvas (cm)
  const ruang = (e, l) => keKanvas(regang(e).ruang, l);      // tempat yang dipakai: tapak + jahitan kantong di badan
  function renggang(A, B) {                   // jarak pisah dua segi banyak cembung (negatif = bertumpuk)
    let m = -1e9;
    for (const [P, Q] of [[A, B], [B, A]]) {
      let cx = 0, cy = 0; for (const p of P) { cx += p[0] / P.length; cy += p[1] / P.length; }
      for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; let nx = (q[1] - p[1]) / l, ny = -(q[0] - p[0]) / l; if ((cx - p[0]) * nx + (cy - p[1]) * ny > 0) { nx = -nx; ny = -ny; } let d = 1e9; for (const r of Q) d = Math.min(d, (r[0] - p[0]) * nx + (r[1] - p[1]) * ny); m = Math.max(m, d); }
    }
    return m;
  }
  const sisiSisi = (e) => (e.pasangan ? [letakkan(e), letakkan(e, true)] : [letakkan(e)]);
  function sah(e, lain) {                     // di dalam batas badan dan tidak menabrak saku lain
    const L = sisiSisi(e), T = L.map((l) => ruang(e, l));
    for (let q = 0; q < L.length; q++) {
      const P = T[q]; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]))); for (let t = 0; t < n; t++) if (permukaan.batas(L[q].pola, a[0] + ((b[0] - a[0]) * t) / n, a[1] + ((b[1] - a[1]) * t) / n) < -0.12) return false; }
      for (const t of lain) if (t.pola === L[q].pola && renggang(P, t.poly) < SELA) return false;
    }
    return true;
  }
  const tapakLain = (e) => daftar.filter((d) => d.id !== e.id).flatMap((d) => sisiSisi(d).map((l) => ({ pola: l.pola, poly: ruang(d, l) })));
  function cariTempat(e, jauh = 8) {          // tempat sah terdekat dari (e.x, e.y); null bila tidak ada
    const lain = tapakLain(e); if (sah(e, lain)) return { x: e.x, y: e.y };
    for (let r = 0.4; r <= jauh; r = Math.max(r + 0.4, r * 1.18)) {
      const n = Math.min(40, Math.max(16, Math.round(r * 6)));
      for (let i = 0; i < n; i++) {
        const a = (2 * Math.PI * i) / n, ux = Math.cos(a), uy = Math.sin(a); if (!sah({ ...e, x: e.x + r * ux, y: e.y + r * uy }, lain)) continue;
        let lo = r / 1.18 - 0.4, hi = r; for (let q = 0; q < 4; q++) { const m = 0.5 * (lo + hi); if (m > 0 && sah({ ...e, x: e.x + m * ux, y: e.y + m * uy }, lain)) hi = m; else lo = m; }
        return { x: e.x + hi * ux, y: e.y + hi * uy };
      }
    }
    return null;
  }
  function rapikan(e) {                        // isi bagian yang kosong / tidak cocok dengan jenisnya
    const j = jenisSaku(e.jenis) || JENIS[0]; e.jenis = j.id; if (!LAWAN[e.pola]) e.pola = 'depan_kiri';
    if (!j.ukuran[e.ukuran]) e.ukuran = e.y < 48 ? 'kecil' : 'besar';
    if (!j.sudut.length) e.sudut = 'tetap'; else if (!j.sudut.includes(e.sudut)) e.sudut = j.sudut_bawaan;
    if (!j.tutup.length) e.tutup = 'tetap'; else if (!j.tutup.includes(e.tutup)) e.tutup = j.tutup_bawaan;
    if (!j.kunci.length) e.kunci = 'tetap'; else if (!j.kunci.includes(e.kunci)) e.kunci = j.kunci_bawaan;
    e.putar = e.putar == null || !Number.isFinite(+e.putar) ? j.putar_bawaan || 0 : jepit(Math.round(+e.putar * 2) / 2, -PUTAR_MAKS, PUTAR_MAKS);
    const w = Object.entries(e.warna || {}).filter(([k, v]) => WARNA_SAKU.includes(k) && v); e.warna = w.length ? Object.fromEntries(w) : null;
    for (const [k, n] of [['lebar', 'lebar_cm'], ['tinggi', 'tinggi_cm']]) { const b = j.batas[k], v = Number(e[k]), v1 = e[k] == null || !b || !Number.isFinite(v) ? null : Math.round(jepit(v, b[0], b[1]) * 10) / 10; e[k] = v1 == null || Math.abs(v1 - j.ukuran[e.ukuran][n]) < 0.049 ? null : v1; }
    e.pasangan = e.pasangan ?? j.pasangan_bawaan ?? true; return e;
  }
  const PUTAR_MAKS = info.saku.putar_maks ?? 10;
  function muatPustaka(root) {
    const V = new THREE.Vector3(); root.updateMatrixWorld(true);
    root.traverse((c) => {
      if (!c.isMesh) return; const g = c.geometry, n = g.attributes.position.count, A = (a, k) => { const o_ = new Float32Array(n * k), t = g.attributes[a], f = ['getX', 'getY', 'getZ', 'getW']; for (let i = 0; i < n; i++) for (let e = 0; e < k; e++) o_[i * k + e] = t[f[e]](i); return o_; };
      const pos = A('position', 3); if (c.matrixWorld.determinant() !== 1 || c.matrixWorld.elements[12]) for (let i = 0; i < n; i++) V.fromArray(pos, 3 * i).applyMatrix4(c.matrixWorld).toArray(pos, 3 * i);
      const nama = c.name || c.parent.name, ub = pustaka.lembar[nama]; if (ub === undefined) { console.warn('alma3d: lembar saku tidak dikenal', nama); return; }
      const uv = A('uv', 2), lok = new Float32Array(n * 2); for (let i = 0; i < n; i++) { lok[2 * i] = (uv[2 * i] - 0.5) * 1.5; lok[2 * i + 1] = (0.5 - uv[2 * i + 1]) * 1.5; }
      const idx = Uint32Array.from(g.index.array), bal = idx.slice(); for (let i = 0; i < bal.length; i += 3) { const t = bal[i]; bal[i] = bal[i + 1]; bal[i + 1] = t; }
      const warna = A('color', 4), part = (c.material.name || '').split('_')[0]; lembaran.set(nama, { n, pos, nrm: A('normal', 3), warna, lok, ubin: ub, idx: new THREE.BufferAttribute(idx, 1), bal: new THREE.BufferAttribute(bal, 1), part: part === 'Kepala' ? 'KancingBesi' : part, desain: warna[1] > 0.5 && KAIN_SAKU.includes(part) });
      c.material.dispose(); g.dispose();
    });
    model.add(grupSaku); grupSaku.name = 'Saku';
  }
  // bayangan sentuh di sekitar pengunci tutup: hanya ada di letak kancing / kancing besi yang terpasang (lembar bawaan sudah menyimpan bayangan kancing bawaannya)
  function aoTutup(e, nama, R) {
    const A = lembaran.get(nama), lembarKunci = jenisSaku(e.jenis).bagian.find(([n]) => /-(kancing|jepret)$/.test(n))?.[0], K = A?.part === 'TutupSaku' && A.desain && pustaka.kaku[lembarKunci]; if (!K) return null;
    const jarak = (P, T, i) => { let d = 9; for (const [u, v] of T) d = Math.min(d, Math.hypot(P[3 * i] * 100 - u, P[3 * i + 1] * 100 - v)); return d; };
    if (A.noda === undefined) { A.noda = false; for (let i = 0; i < A.n; i++) if (A.nrm[3 * i + 2] > 0.5 && A.warna[4 * i] < 0.85 && jarak(A.pos, K, i) < 0.6) { A.noda = true; break; } }
    const pakai = e.kunci === 'kancing' || e.kunci === 'besi'; if (pakai === A.noda) return null;
    const { pos } = lembarRegang(nama, R), T = K.map(([u, v]) => R.titik(u, v)), ao = new Float32Array(A.n), hal = (t) => { t = jepit(t, 0, 1); return t * t * (3 - 2 * t); };
    for (let i = 0; i < A.n; i++) { const w = A.warna[4 * i], d = A.nrm[3 * i + 2] > 0.3 ? jarak(pos, T, i) : 9; ao[i] = pakai ? w * (1 - 0.6 * (1 - hal((d - 0.15) / 0.95))) : w + (1 - w) * (1 - hal((d - 1.1) / 0.35)); } return ao;
  }
  function tekuk(mesh, B, l, ao) {             // lembar datar -> permukaan badan di letak l
    const g = mesh.geometry, P = g.attributes.position.array, N = g.attributes.normal.array, U = g.attributes.uv.array, C = g.attributes.color.array, h = _h, { c, s, k } = l;
    for (let i = 0; i < B.n; i++) {
      const u = B.pos[3 * i], v = B.pos[3 * i + 1], t = B.pos[3 * i + 2]; permukaan.ambil(l.pola, l.X(u, v), l.Y(u, v), h);
      const nl = 1 / (Math.hypot(h[3], h[4], h[5]) || 1), a = h[3] * nl, b = h[4] * nl, d = h[5] * nl, xl = 1 / (Math.hypot(h[7], h[8], h[9]) || 1), yl = 1 / (Math.hypot(h[10], h[11], h[12]) || 1);
      P[3 * i] = h[0] + a * t; P[3 * i + 1] = h[1] + b * t; P[3 * i + 2] = h[2] + d * t;
      const n0 = k * B.nrm[3 * i], n1 = B.nrm[3 * i + 1], q = B.nrm[3 * i + 2], m0 = (n0 * c - n1 * s) * xl, m1 = (n0 * s + n1 * c) * yl; let x = m0 * h[7] + m1 * h[10] + q * a, y = m0 * h[8] + m1 * h[11] + q * b, z = m0 * h[9] + m1 * h[12] + q * d; const r = 1 / (Math.hypot(x, y, z) || 1);
      N[3 * i] = x * r; N[3 * i + 1] = y * r; N[3 * i + 2] = z * r;
      const lu = B.lok[2 * i], lv = B.lok[2 * i + 1]; U[2 * i] = l.X(lu, lv) / S; U[2 * i + 1] = l.Y(lu, lv) / S; C[4 * i] = (ao ? ao[i] : B.warna[4 * i]) * h[6];
    }
    for (const a of ['position', 'normal', 'uv', 'color']) g.attributes[a].needsUpdate = true;
    g.boundingBox = null; g.computeBoundingSphere(); relief.segitiga.delete(g);
  }
  function lepasWujud(w) { for (const m of w.jala) { grupSaku.remove(m); m.geometry.dispose(); const i = meshes.indexOf(m); if (i >= 0) meshes.splice(i, 1); } }
  // garis jahitan saku disusun di satu bidang 150 x 150 cm sesuai ukuran tiap saku; disusun ulang hanya bila daftar atau ukurannya berubah
  function kotakRekat(e, R) {                 // cm di bingkai saku: tinggi pusat, setengah lebar & tinggi kotak, jarak pusat kotak dari tengah tutup (0 = satu kotak)
    const y = jenisSaku(e.jenis).tutup_y; if (e.kunci !== 'perekat' || !y || e.tutup === 'tanpa') return null; const a = R.titik(0, y[0])[1], T = R.titik(0, y[1])[1] - a, h = jepit((T - 2.15) / 2, 0.45, 1), w = Math.min(2, R.W / 2 - 1.9); return { v: a + 1.3 + h, w, h, s: R.W >= 15 ? R.W / 2 - 1.7 - w : 0 };
  }
  let sigUbin = '';
  function aturUbin(semua) {
    const U = [], ada = new Set(); for (const e of daftar) { const R = regang(e); for (const [n, s] of jenisSaku(e.jenis).bagian) { const u = pustaka.lembar[n], k = `${e.id}:${u}`; if (u == null || !syarat(e, s) || ada.has(k)) continue; ada.add(k); const [x0, x1, y0, y1] = pustaka.ubin[u].kotak, p = R.titik(x0, y0), q = R.titik(x1, y1), S0 = [Math.min(p[0], q[0]), Math.min(p[1], q[1])]; U.push({ k, u, R, S0, w: Math.abs(q[0] - p[0]) + 1.5, h: Math.abs(q[1] - p[1]) + 1.5 }); } }
    const sig = U.map((t) => t.k + t.R.kunci).join(';');
    if (sig !== sigUbin || semua) {
      sigUbin = sig; const T = new Map(); let x = 0, y = 2.5, b = 0; garisSaku.D.fill(99); garisSaku.best.fill(1e9); U.sort((p, q) => q.h - p.h);
      for (const t of U) { if (x + t.w > S) { x = 0; y += b; b = 0; } if (y + t.h > S) { console.warn('alma3d: terlalu banyak saku besar, sebagian jahitan tidak digambar'); break; } t.o = [x + 0.75 - t.S0[0], y + 0.75 - t.S0[1]]; x += t.w; b = Math.max(b, t.h); T.set(t.k, t.o); for (const g of pustaka.ubin[t.u].garis) { const L = new Array(g.length); for (let i = 0; i < g.length; i += 2) { const p = t.R.titik(g[i], g[i + 1]); L[i] = p[0] + t.o[0]; L[i + 1] = p[1] + t.o[1]; } tambahGaris(garisSaku, L); } }
      garisSaku.tex.needsUpdate = true; aturUbin.letak = T;
    }
    for (const w of wujud.values()) for (const m of w.jala) {
      const d = m.userData; if (d.part === 'BisSaku') continue; const o_ = d.ubin == null ? null : aturUbin.letak.get(`${d.saku}:${d.ubin}`), e = d.part === 'TutupSaku' ? daftar.find((q) => q.id === d.saku) : null, sg = `${d.regang.kunci}|${o_}|${e?.kunci}`; if (d.sigUbin === sg) continue; d.sigUbin = sg; const A = m.geometry.attributes.uv1;
      if (e) { const r = o_ && kotakRekat(e, d.regang), B = m.geometry.attributes.rekat, v = r ? [o_[0] * 10, (r.v + o_[1]) * 10, r.w * 10, r.h * 10 + 64 * Math.round(r.s * 40)] : [0, 0, 0, 0]; for (let i = 0; i < B.count; i++) B.array.set(v, 4 * i); B.needsUpdate = true; }
      const q = lembarRegang(m.name, d.regang).lok; if (!o_) A.array.fill(0.5 / S); else for (let i = 0; i < q.length; i += 2) { A.array[i] = (q[i] * 100 + o_[0]) / S; A.array[i + 1] = (q[i + 1] * 100 + o_[1]) / S; } A.needsUpdate = true;
    }
  }
  let sigGaris = '[]';
  function terapkanSaku(semua = false) {
    for (const m of bahanSaku.values()) m.userData.dipakai = false; const pakai = new Set(), kotor = [], letakBaru = [];
    for (const e of daftar) sisiSisi(e).forEach((l, q) => {
      const R = regang(e), lembar = jenisSaku(e.jenis).bagian.filter(([, s]) => syarat(e, s)).map(([n]) => n), sigT = `${R.kunci},${l.pola},${l.x.toFixed(3)},${l.y.toFixed(3)},${l.th.toFixed(5)}`; letakBaru.push([e, l]);
      for (const [ekor, L] of [['', lembar], ['b', bisPada(e, lembar)]]) {      // sakunya, lalu pita bisnya
        if (!L.length) continue; const kunci = `${e.id}${q ? 'c' : 'u'}${ekor}`, sigL = L.join() + l.cermin + (ekor && R.kunci); pakai.add(kunci); let w = wujud.get(kunci);
        if (w && w.sigL !== sigL) { lepasWujud(w); w = null; }
        if (!w) {
          w = { sigL, sigT: '', jala: [] }; wujud.set(kunci, w);
          for (const n of L) {
            const B = ekor ? lembarBis(n, R) : lembaran.get(n); if (!B) { console.warn('alma3d: lembar saku tidak ada', n); continue; } if (!B.n) continue;
            const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(B.n * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(B.n * 3), 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(B.n * 2), 2));
            g.setAttribute('uv1', new THREE.BufferAttribute(B.st || new Float32Array(B.n * 2), 2)); g.setAttribute('color', new THREE.BufferAttribute(B.warna.slice(), 4)); g.setIndex(l.cermin ? B.bal : B.idx); if (B.part === 'TutupSaku') g.setAttribute('rekat', new THREE.BufferAttribute(new Float32Array(B.n * 4), 4));
            const m = new THREE.Mesh(g, mats[B.part].luar); m.name = n; m.castShadow = shadows && !ekor; m.receiveShadow = shadows; Object.assign(m.userData, { part: B.part, outer: B.desain, saku: e.id, cermin: !!q, ubin: B.ubin, regang: R }); w.jala.push(m); grupSaku.add(m); meshes.push(m);
          }
        }
        for (const m of w.jala) m.material = bahanUntuk(e, m.userData.part);
        if (semua || w.sigT !== sigT) { w.sigT = sigT; for (const m of w.jala) { m.userData.regang = R; tekuk(m, lembarRegang(m.name, R), l, ekor ? null : aoTutup(e, m.name, R)); } kotor.push(kunci); }
      }
    });
    for (const [k, w] of wujud) if (!pakai.has(k)) { lepasWujud(w); wujud.delete(k); kotor.push(k); }
    for (const [k, m] of bahanSaku) if (!m.userData.dipakai) { m.dispose(); bahanSaku.delete(k); }
    aturUbin(semua);
    // jahitan kantong yang tembus ke badan (saku bobok, bobok bertutup)
    const gr = letakBaru.flatMap(([e, l]) => regang(e).jahit.map((j) => j.flatMap(([u, v]) => [l.X(u / 100, v / 100), l.Y(u / 100, v / 100)]))), sg = JSON.stringify(gr.map((g) => [...g.slice(0, 6), ...g.slice(-2)].map((v) => +v.toFixed(2))));
    if (sg !== sigGaris || semua) { sigGaris = sg; garisBadan.D.fill(99); garisBadan.best.fill(1e9); for (const g of gr) tambahGaris(garisBadan, g); garisBadan.tex.needsUpdate = true; }
    if (kotor.length) { gambarBayang(letakBaru); relief.gen++; }
    if (kotor.length && fx.relief.length) updateDesign(); else requestRender();      // bentuk saku berubah: bordir timbul di atasnya ikut dibangun ulang (selain itu kanvas desain tidak perlu diunggah lagi)
  }
  function gambarBayang(letakBaru) {           // bayangan sentuh di kain sekitar saku
    const x = bayangKanvas.getContext('2d'), k = bayangKanvas.width / S; x.shadowBlur = 0; x.globalAlpha = 1; x.fillStyle = '#000'; x.fillRect(0, 0, bayangKanvas.width, bayangKanvas.height); x.globalCompositeOperation = 'lighten';
    for (const [e, l] of letakBaru) { const [kuat, lebar] = jenisSaku(e.jenis).bayang; if (!kuat) continue; x.shadowColor = x.fillStyle = `rgb(${Math.round(255 * kuat)},0,0)`; x.shadowBlur = lebar * k * 2; x.beginPath(); keKanvas(regang(e).bayang, l).forEach(([a, b], i) => (i ? x.lineTo(a * k, b * k) : x.moveTo(a * k, b * k))); x.closePath(); x.fill(); }
    x.globalCompositeOperation = 'source-over'; x.shadowBlur = 0; bayangTex.needsUpdate = true;
  }
  const salin = (e) => ({ ...e, warna: e.warna && { ...e.warna } }), getSaku = () => daftar.map(salin);
  // seluruh susunan sekaligus; null = susunan awal jas (saku bibir dada kiri + dua saku bobok bertutup di bawah); [] = tanpa saku. Id susunan awal selalu 1, 2, ...: susunan yang sama tidak dibangun ulang
  function setSaku(list) { daftar.length = 0; (list || info.saku.bawaan).forEach((e, i) => daftar.push(rapikan({ ...e, id: e.id ?? (list ? ++nomorSaku : i + 1) }))); nomorSaku = Math.max(nomorSaku, 0, ...daftar.map((e) => +e.id || 0)); terapkanSaku(); return getSaku(); }
  // tanpa x, y: dicarikan tempat kosong (dada, bawah, tengah). Kembali id, atau null bila tidak ada tempat
  function tambahSaku(opt = {}) {
    const coba = (e, jauh) => { const p = cariTempat(e, jauh); if (!p) return null; Object.assign(e, p); daftar.push(e); terapkanSaku(); return e.id; }, id = ++nomorSaku;
    if (opt.x != null && opt.y != null) return coba(rapikan({ pola: 'depan_kiri', ...opt, id }), 30);
    for (const jauh of [1.6, 6]) for (const t of info.saku.tempat) for (const u of opt.ukuran ? [opt.ukuran] : [undefined, 'kecil']) for (const pola of opt.pola ? [opt.pola] : [t.pola, LAWAN[t.pola]]) { const h = coba(rapikan({ ...opt, id, pola, x: pola === t.pola ? t.x : seberang(t).x, y: t.y, ukuran: u }), jauh); if (h != null) return h; }
    return null;
  }
  // ganti jenis / sudut / tutup / kunci / ukuran / lebar / tinggi / putar / warna / sisi ('kiri' | 'kanan' | 'keduanya'). lebar: null, tinggi: null = kembali ke ukuran normal. warna: { saku: '#..' } menambah, { saku: null } = ikut warna umum lagi.
  // Bila tidak muat di tempatnya, digeser ke tempat sah terdekat; lebar & tinggi berhenti di ukuran terbesar yang masih muat. false = tidak ada tempat (tidak diubah)
  function ubahSaku(id, opt = {}) {
    const e = daftar.find((d) => d.id === id); if (!e) return false; const { sisi, ...lain } = opt, b = { ...e, ...lain, id }, ganti = opt.jenis && opt.jenis !== e.jenis; if (opt.warna) b.warna = { ...e.warna, ...opt.warna };
    if (ganti) for (const k of ['tutup', 'kunci', 'sudut', 'putar']) if (opt[k] == null) b[k] = null; if (ganti || opt.ukuran) { b.lebar = opt.lebar ?? null; b.tinggi = opt.tinggi ?? null; }
    if (sisi === 'keduanya') b.pasangan = true; else if (sisi) { b.pasangan = false; if (kiriKanan(b) !== sisi) Object.assign(b, seberang(b)); }
    rapikan(b); if (Object.keys(opt).every((k) => k === 'warna' || k === 'kunci')) { Object.assign(e, b); terapkanSaku(); return true; }      // letaknya tidak berubah
    if (!ganti && !sisi && !opt.ukuran && (opt.lebar != null || opt.tinggi != null)) {      // penggeser ukuran: tumbuh sampai mentok
      let p = cariTempat(b, 2.5);
      if (!p) { const [w0, h0] = ukuranPakai(e), [w1, h1] = ukuranPakai(b); let lo = 0, hi = 1, baik = null; for (let q = 0; q < 6; q++) { const t = 0.5 * (lo + hi), c = rapikan({ ...b, lebar: w0 + (w1 - w0) * t, tinggi: h0 + (h1 - h0) * t }), z = cariTempat(c, 2.5); if (z) { baik = [c, z]; lo = t; } else hi = t; } if (!baik) return false; Object.assign(b, baik[0]); p = baik[1]; }
      Object.assign(e, b, p); terapkanSaku(); return true;
    }
    let p = cariTempat(b, 14); if (!p && !opt.ukuran && b.ukuran === 'besar') { b.ukuran = 'kecil'; p = cariTempat(b, 14); } if (!p) return false;
    Object.assign(e, b, p); terapkanSaku(); return true;
  }
  // ukuran yang dipakai (cm): tinggi termasuk tutup; tampak = tinggi badan saku yang terlihat bila tanpa tutup; batas = [terkecil, terbesar] atau null bila tidak bisa diatur
  function ukuranSaku(id) {
    const e = daftar.find((d) => d.id === id); if (!e) return null; const j = jenisSaku(e.jenis), n = ukuranNormal(e), R = regang(e), kurang = e.tutup === 'tanpa' ? j.tanpa_kurang || 0 : 0;
    return { lebar: R.W, tinggi: R.H, tampak: Math.round((R.H - kurang) * 10) / 10, kurang, tutup: Math.round(R.T * 10) / 10, normal: { lebar: n.lebar_cm, tinggi: n.tinggi_cm }, khusus: e.lebar != null || e.tinggi != null, batas: j.batas };
  }
  // 'atas' (saku di dada) atau 'bawah': pengaturan bis mana yang dipakai saku ini (setBis sakuAtas / sakuBawah)
  function kelompokSaku(id) { const e = daftar.find((d) => d.id === id); return e ? kelompokBis(e).toLowerCase() : null; }
  // pindahkan pusat saku; { cermin: true } = x, y milik sisi pasangannya. Kembali letak yang dipakai (tempat sah terdekat) atau null
  function geserSaku(id, { pola, x, y, cermin = false }) {
    const e = daftar.find((d) => d.id === id); if (!e || (pola && !LAWAN[pola])) return null; const b = { ...e, pola: pola || e.pola, x, y };
    if (cermin && e.pasangan) Object.assign(b, seberang(b));
    const p = cariTempat(b, 8); if (!p) return null; Object.assign(e, { pola: b.pola }, p); terapkanSaku(); return salin(e);
  }
  function hapusSaku(id) { const i = daftar.findIndex((d) => d.id === id); if (i < 0) return false; daftar.splice(i, 1); terapkanSaku(); return true; }
  // letak tiap sisi di kanvas: pusat, sudut (derajat, searah jarum jam di kanvas), tapak (cm)
  function letakSaku(id) { const e = daftar.find((d) => d.id === id); return e ? sisiSisi(e).map((l, q) => ({ pola: l.pola, x: l.x, y: l.y, sudut: (-l.th * 180) / Math.PI, cermin: !!q, tapak: tapak(e, l), ruang: ruang(e, l) })) : []; }
  const kiriKanan = (l) => (l.pola === 'depan_kiri' ? 'kiri' : 'kanan');
  // area cetak yang sedang tersedia: kain saku & tutup saku yang tampil + area badan yang tidak tertutup saku
  function getAreaCetak() {
    const T = daftar.flatMap((e) => sisiSisi(e).map((l) => ({ e, l, poly: tapak(e, l) }))), koma = (v) => String(Math.round(v * 2) / 2).replace('.', ',');
    const badan = info.area_cetak.filter((z) => { const R = [[z.x_cm, z.y_cm], [z.x_cm + z.w_cm, z.y_cm], [z.x_cm + z.w_cm, z.y_cm + z.h_cm], [z.x_cm, z.y_cm + z.h_cm]]; return !T.some((t) => t.l.pola === z.pola && renggang(R, t.poly) < -0.6); });
    const pada = T.flatMap(({ e, l }) => {
      const a = regang(e).area; if (!a) return []; const u = [a[0][0], a[1][0]], v = [a[0][1], a[2][1]], w = u[1] - u[0], h = v[1] - v[0], cx = l.X((u[0] + u[1]) / 200, (v[0] + v[1]) / 200), cy = l.Y((u[0] + u[1]) / 200, (v[0] + v[1]) / 200); if (w < 5 || h < 2) return [];
      const daerah = l.y < 40 ? 'dada' : l.y < 52 ? 'tengah' : 'bawah', bagian = jenisSaku(e.jenis).area_di === 'tutup' ? 'tutup saku' : 'saku';
      return [{ id: `saku_${e.id}${l.pola}`, nama: `Di ${bagian} ${daerah} ${kiriKanan(l)} (${koma(w)}×${koma(h)} cm)`, pola: l.pola, saku: e.id, x_cm: cx - w / 2, y_cm: cy - h / 2, w_cm: w, h_cm: h, rot: Math.round((-l.th * 180) / Math.PI) }];
    });
    return [...badan, ...pada];
  }
  const permukaan = buatPermukaan(info.permukaan, dataPermukaan);
  function pasang(root) {
    meshes.length = 0;
    root.traverse((c) => {
      if (!c.isMesh) return;
      const [part, side] = (c.material.name || '').split('_');
      c.castShadow = c.receiveShadow = shadows;
      if (part === 'KancingLubang') { c.material.dispose(); c.material = btnHole; return; }
      if (!mats[part]) return;
      c.material.dispose();
      c.material = (side === 'Dalam' && mats[part].dalam) || mats[part].luar;
      c.userData.part = part; c.userData.outer = side !== 'Dalam';
      meshes.push(c);
    });
    if (isi) { model.remove(isi); isi.traverse((c) => { if (c.isMesh) c.geometry.dispose(); }); }
    isi = root; model.add(root); for (const w of wujud.values()) meshes.push(...w.jala);
    relief.grup = []; relief.gen++; bisGeo.grup = []; bisGeo.gen++; if (bisGeo.dipakai) bisJadwal();           // lapisan bordir timbul ikut mesh lama: dibangun ulang di updateDesign berikutnya
  }
  pasang(gltf.scene); muatPustaka(gltfSaku.scene);
  const box = new THREE.Box3().setFromObject(model);
  const center = box.getCenter(new THREE.Vector3()); let size = box.getSize(new THREE.Vector3());
  model.position.sub(center);
  scene.add(model);
  controls.target.set(0, 0, 0);

  // --- label brand 5 x 6 cm di dalam leher belakang (sama dengan label kaos) ---
  // pdh.glb tidak berisi label: mesh label dibuat dari kisi titik di pdh.json (koordinat model), lalu ditempel ke model.
  // Tepi atasnya dijahit tepat di bawah kaki kerah, sisanya menggantung tegak; terlihat lewat bukaan kerah dari depan atas.
  const LABEL_POLOS = 0xc8c7c2;
  let labelMesh = null, labelTex = null;
  const titikLabel = info.label?.titik;            // kisi label model biasa (lengan pendek memakai kisi yang sama)
  if (info.label?.titik) {
    const [nx, ny] = info.label.kisi, uv = new Float32Array(nx * ny * 2), idx = [];
    for (let r = 0; r < ny; r++) for (let c = 0; c < nx; c++) { const i = r * nx + c; uv[2 * i] = c / (nx - 1); uv[2 * i + 1] = 1 - r / (ny - 1); }
    for (let r = 0; r < ny - 1; r++) for (let c = 0; c < nx - 1; c++) { const a = r * nx + c; idx.push(a, a + nx, a + 1, a + 1, a + nx, a + nx + 1); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(info.label.titik), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    labelMesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: LABEL_POLOS, roughness: 0.8, metalness: 0, side: THREE.DoubleSide }));
    labelMesh.name = 'Label'; labelMesh.castShadow = labelMesh.receiveShadow = shadows;
    model.add(labelMesh);                         // ikut geseran model; tidak ikut pick() dan tidak berubah warna
  }
  // gambar 5:6 (label 5 x 6 cm) menutup seluruh label; src = URL (relatif ke baseUrl), kanvas/gambar, atau null = label polos
  async function setLabelLogo(src) {
    if (!labelMesh) return false;
    let tex = null;
    if (src) {
      if (typeof src === 'string') tex = await new THREE.TextureLoader().loadAsync(url(src));
      else { tex = new THREE.Texture(src); tex.needsUpdate = true; }
      tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = Math.min(8, maxAniso);
    }
    labelTex?.dispose(); labelTex = tex;
    const m = labelMesh.material; m.map = tex; m.color.set(tex ? 0xffffff : LABEL_POLOS); m.needsUpdate = true;
    requestRender();
    return !!tex;
  }
  // saat badan manekin tampil label disembunyikan (tertutup leher manekin), sama dengan kaos
  const syncLabel = () => { if (labelMesh) labelMesh.visible = !(mk.visible && mk.parts.badan && !gantunganAktif); };   // di gantungan manekin tidak dipakai
  const panLim = size.clone().multiplyScalar(0.5), panMin = panLim.clone().negate();      // titik pusat pandangan tidak bisa keluar dari PDH

  // --- manekin (opsional): file terpisah, baru dimuat saat pertama kali ditampilkan ---
  const MK_NODE = { badan: 'Mannequin_Body', kepala: 'Mannequin_Head', tiang: 'Mannequin_Stand' };
  const mk = { group: null, loading: null, visible: false, parts: { badan: true, kepala: true, tiang: true, ...o.mannequinParts } };
  const mkSkin = new THREE.MeshPhysicalMaterial({ color: 0xdcd9d2, roughness: 0.55, metalness: 0, clearcoat: 0.12, clearcoatRoughness: 0.6 });
  const mkSteel = new THREE.MeshStandardMaterial({ color: 0xb9babd, roughness: 0.32, metalness: 1 });
  function applyMannequinParts() {
    if (!mk.group) return;
    for (const [k, n] of Object.entries(MK_NODE)) { const ob = mk.group.getObjectByName(n); if (ob) ob.visible = !!mk.parts[k]; }
    syncLabel(); requestRender();
  }
  function loadMannequin() {
    mk.loading ??= (async () => {
      const m = info.manekin || { glb: 'manekin_pdh.glb', glb_draco: 'manekin_pdh_draco.glb' };
      const root = (await loader.loadAsync(url(o.draco ? m.glb_draco : m.glb))).scene;
      root.traverse((c) => {
        if (!c.isMesh) return;
        const stand = /Stand/.test(c.name) || /Stand/.test(c.parent?.name || '');
        c.material.dispose(); c.material = stand ? mkSteel : mkSkin;
        c.castShadow = c.receiveShadow = shadows;
      });
      root.position.copy(model.position);          // geseran sama dengan PDH -> posisi pas
      mk.group = root; root.visible = mk.visible && !gantunganAktif; scene.add(root); applyMannequinParts();
      return root;
    })();
    return mk.loading;
  }
  async function setMannequinVisible(on) {
    mk.visible = !!on;
    if (mk.visible) await loadMannequin();
    if (mk.group) mk.group.visible = mk.visible && !gantunganAktif;
    syncLabel(); requestRender();
  }

  // --- tampilan gantung (versi 5.4): gantungan kayu ZY CLOTHES + ayunan pegas ---
  // Dipasang tiap kali isi model berganti. Selama tergantung: seret kiri-kanan memutar gantungan di kaitnya (kamera diam),
  // setSwingMode('geser') = seret mendorong gantungan di rel; tombol pandangan memutar gantungannya; manekin tidak ditampilkan.
  const pusat = new THREE.Vector3();
  let jarakPas = 0;                                // > 0: jarak kamera dari opsi hangerFit (tergantung)               // titik pusat pandangan bawaan (tergantung: tengah baju + gantungan)
  const penampilAyun = { model, renderer, controls, camera, requestRender: () => requestRender() };
  async function aturGantung(inf) {
    goyang?.lepas(); goyang = null;
    gantunganAktif?.removeFromParent(); gantunganAktif = null;
    const G = pakaiGantung(inf) ? inf.gantung : null;
    if (labelMesh) {                                // label leher mengikuti bentuk model (biasa / tergantung)
      const t = (G && G.label_titik) || inf.label?.titik || titikLabel, P = labelMesh.geometry.attributes.position;
      if (t && t.length === P.array.length) { P.array.set(t); P.needsUpdate = true; labelMesh.geometry.computeVertexNormals(); labelMesh.geometry.computeBoundingSphere(); }
    }
    if (mk.group) mk.group.visible = mk.visible && !gantunganAktif;
    model.updateMatrixWorld(true);     // posisi model / gantungan baru: matriks dunia diperbarui sebelum diukur
    const b = new THREE.Box3().setFromObject(model); size = b.getSize(new THREE.Vector3());
    let ty = gantunganAktif ? (b.min.y + b.max.y) / 2 : 0;
    jarakPas = 0;
    const F = o.hangerFit;
    if (gantunganAktif && F && F.garmentHeight > 0) {
      // kain saja (tanpa gantungan): tinggi kerah-kelim menentukan skala, ujung kait menentukan letak
      const kain = new THREE.Box3();
      for (const c of model.children) if (c !== gantunganAktif) kain.expandByObject(c);
      const h = (kain.max.y - kain.min.y) / F.garmentHeight / 2;           // setengah tinggi pandangan (m)
      ty = F.garmentTop != null ? kain.max.y - (1 - 2 * F.garmentTop) * h : b.max.y - (1 - 2 * (F.top ?? 0.02)) * h;
      ty = Math.max(ty, b.max.y - 0.98 * h);                               // ujung kait tidak terpotong di tepi atas (sisa 1% tinggi kanvas)
      jarakPas = h / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    }
    const dy = ty - pusat.y;
    pusat.y += dy; controls.target.y += dy; camera.position.y += dy; controls.update();
    if (jarakPas) {                    // bingkai tetap: kamera lurus dari depan pada jarak itu
      viewAnim = null; controls.target.copy(pusat); camera.position.copy(pusat).add(new THREE.Vector3(0, 0, jarakPas)); controls.update();
    }
    panLim.copy(size).multiplyScalar(0.5).add(pusat); panMin.copy(size).multiplyScalar(-0.5).add(pusat);
    syncLabel(); requestRender();
  }

  // --- render sesuai kebutuhan ---
  // Lampu dan cahaya lingkungan diputar mengikuti arah kamera, jadi depan, samping dan belakang sama terangnya.
  function syncLights() {
    rig.quaternion.copy(camera.quaternion);
    if (scene.environmentRotation) scene.environmentRotation.y = Math.atan2(camera.position.x - controls.target.x, camera.position.z - controls.target.z);
  }
  let dirty = true, siap = false;      // siap: bahan sudah disiapkan kartu grafis (lihat compileAsync di akhir); sebelum itu tidak menggambar supaya halaman tidak macet
  const requestRender = () => { dirty = true; };
  controls.addEventListener('change', requestRender);
  let viewAnim = null;
  renderer.setAnimationLoop((t) => {
    if (viewAnim) viewAnim(t);
    controls.target.clamp(panMin, panLim);
    const moved = controls.update();
    if (siap && (dirty || moved || viewAnim)) { syncLights(); renderer.render(scene, camera); dirty = false; }
  });
  function resize() {
    const w = container.clientWidth || 1, h = container.clientHeight || 1;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); requestRender();
  }
  const ro = new ResizeObserver(resize); ro.observe(container); resize();
  if (o.mannequin) setMannequinVisible(true).catch((e) => console.warn('manekin gagal dimuat', e));
  const fitDist = () => jarakPas || (Math.max(size.y, size.x / camera.aspect) * (gantunganAktif ? 0.68 : 0.6)) / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  camera.position.set(0, size.y * 0.05, fitDist());
  controls.update();

  const SUDUT_GANTUNG = { depan: 0, belakang: Math.PI, kiri: -Math.PI / 2, kanan: Math.PI / 2 };

  function setView(name, ms = 650) {
    if (goyang) { goyang.putarKe(SUDUT_GANTUNG[name] ?? 0); name = 'depan'; }      // tergantung: gantungannya yang diputar, kamera ke depan
    const dir = new THREE.Vector3(...(jarakPas ? [0, 0, 1] : VIEWS[name] || VIEWS.depan)).normalize();
    const tFrom = controls.target.clone(), from = camera.position.clone().sub(tFrom), to = dir.multiplyScalar(fitDist());      // geseran kanvas ikut kembali ke tengah
    let t0 = null;
    viewAnim = (t) => {
      t0 ??= t; const k = Math.min(1, (t - t0) / ms), e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
      controls.target.copy(tFrom).lerp(pusat, e);
      orbitLerp(from, to, e, camera.position).add(controls.target);
      if (k >= 1) viewAnim = null;
    };
  }
  // sama dengan setView tetapi langsung, tanpa animasi: kamera sudah di tempatnya saat fungsi ini selesai,
  // jadi screenshot() boleh dipanggil tepat sesudahnya (untuk tangkapan 4 sisi)
  function setViewNow(name) {
    if (goyang) { goyang.putarLangsung(SUDUT_GANTUNG[name] ?? 0); name = 'depan'; }
    const dir = new THREE.Vector3(...(jarakPas ? [0, 0, 1] : VIEWS[name] || VIEWS.depan)).normalize();
    viewAnim = null; controls.target.copy(pusat); camera.position.copy(dir.multiplyScalar(fitDist())).add(pusat);
    controls.update(); camera.updateMatrixWorld(); requestRender();
  }

  // seret dengan satu jari / tombol kiri: 'putar' (bawaan) atau 'geser'
  let dragMode = 'putar';
  function setDragMode(mode) {
    dragMode = mode === 'geser' ? 'geser' : 'putar'; const g = dragMode === 'geser';
    controls.mouseButtons.LEFT = g ? THREE.MOUSE.PAN : THREE.MOUSE.ROTATE; controls.mouseButtons.RIGHT = g ? THREE.MOUSE.ROTATE : THREE.MOUSE.PAN;
    controls.touches.ONE = g ? THREE.TOUCH.PAN : THREE.TOUCH.ROTATE;
    if (goyang) goyang.bolehSeret = !g;              // mode geser kanvas: seretan tidak memutar gantungan
  }

  // --- warna ---
  const colors = {}, WHITE = new THREE.Color(1, 1, 1);
  // garis jahitan mendatar di dada / punggung; bagian badan di atasnya bisa punya warna sendiri
  const TOP_PARTS = {};                      // jas: tanpa garis jahitan mendatar / badan dua warna
  const seams = {};
  for (const sisi of ['depan', 'belakang']) seams[sisi] = { on: false, heightCm: GJ[sisi]?.turun_cm.bawaan ?? 12, color: null };
  function applySeams() {
    for (const [sisi, u, uc] of [['depan', shared.uYokeF, shared.uYokeColF], ['belakang', shared.uYokeB, shared.uYokeColB]]) {
      const g = GJ[sisi], s = seams[sisi]; if (!g) continue;
      u.value.set(s.on ? 1 : 0, (g.y_atas_pola_cm + s.heightCm) / S, g.x_cm[0] / S, g.x_cm[1] / S);
      uc.value.set(s.color || colors.Badan || '#ffffff');
    }
    requestRender();
  }
  const sisiGaris = (sisi) => (sisi === 'punggung' ? 'belakang' : sisi);
  function setSeam(sisi, opt = {}) {
    const s = seams[sisiGaris(sisi)], g = GJ[sisiGaris(sisi)]; if (!s || !g) return null;
    if ('on' in opt) s.on = !!opt.on;
    if (opt.heightCm != null && isFinite(+opt.heightCm)) s.heightCm = Math.max(g.turun_cm.min, Math.min(g.turun_cm.maks, +opt.heightCm));
    if ('color' in opt) s.color = opt.color || null;            // null = ikut warna Badan
    applySeams(); return getSeam(sisi);
  }
  function getSeam(sisi) {
    const k = sisiGaris(sisi), s = seams[k], g = GJ[k]; if (!s || !g) return null;
    return { on: s.on, heightCm: s.heightCm, color: s.color, yCm: g.y_atas_pola_cm + s.heightCm, minCm: g.turun_cm.min, maxCm: g.turun_cm.maks, pola: g.pola, part: g.bagian_warna };
  }
  const kilapKain = (c) => c.clone().lerp(WHITE, 0.55).multiplyScalar(0.22);   // kilap lembut: warna kain yang memucat
  function setPartColor(part, hex) {
    if (part === 'TutupKantong') { for (const p of KAIN_SAKU) setPartColor(p, hex); return; }      // nama bagian di versi 1.0 & 1.1: semua kain saku
    if (TOP_PARTS[part]) { setSeam(TOP_PARTS[part], { color: hex }); return; }
    const m = mats[part]; if (!m) return;
    colors[part] = hex;
    m.luar.color.set(hex);
    if (part !== 'Kancing' && part !== 'KancingBesi') {
      const fuzz = kilapKain(m.luar.color);
      m.luar.sheenColor.copy(fuzz);
      if (m.dalam) { m.dalam.color.set(hex).multiplyScalar(0.88); m.dalam.sheenColor.copy(fuzz).multiplyScalar(0.8); }   // sisi dalam sedikit lebih gelap
    }
    if (part === 'Badan') { mats.Celah.luar.color.set(hex).multiplyScalar(0.10); mats.BisSaku.luar.sheenColor.copy(m.luar.sheenColor); }
    if (part === 'Badan') applySeams();        // bagian atas yang tidak diberi warna sendiri ikut warna badan
    requestRender();
  }
  function setFabricColor(hex) {              // satu warna untuk semua kain luar; warna kain khusus per saku ikut dihapus, warna kancingnya tetap
    let ubah = false; for (const e of daftar) if (e.warna?.saku || e.warna?.tutup) { const w = Object.entries(e.warna).filter(([k]) => k === 'kancing' || k === 'besi'); e.warna = w.length ? Object.fromEntries(w) : null; ubah = true; }
    for (const p of FABRIC_PARTS) setPartColor(p, hex); if (ubah) terapkanSaku();
  }
  const getColors = () => { const c = { ...colors }; for (const [p, sisi] of Object.entries(TOP_PARTS)) c[p] = seams[sisi].color || colors.Badan; return c; };
  for (const p of PARTS) setPartColor(p, o.colors[p] || (KAIN_SAKU.includes(p) && (o.colors.TutupKantong || o.colors.Badan)) || (p === 'Kancing' ? '#f1efe9' : p === 'KancingBesi' ? '#b4b5b8' : p === 'Furing' ? '#f3f2ee' : '#f4f3f0'));      // bawaan: semua putih
  for (const [p, sisi] of Object.entries(TOP_PARTS)) setSeam(sisi, { ...(o.seams?.[sisi] || {}), ...(o.colors[p] ? { color: o.colors[p] } : {}), ...(sisi === 'belakang' && o.backSeam ? { on: true } : {}) });

  // --- bis (list): pita kain berwarna di tepi kerah & lapel, tepi depan, kelim depan sampai jahitan samping; tepi saku pilihan ---
  const BIS_KETIAK_CM = 39.0;              // ketiak: pola lengan mulai menyempit (kepala lengan) +-39,5 cm dari garis ujung lengan
  const BIS_SAKU_MAKS_CM = 1.0;            // saku bibir dada hanya 2,8 cm: bis saku paling lebar 1 cm
  const bis = { aktif: false, sakuAtas: false, sakuBawah: false, bentukAtas: 'U', bentukBawah: 'U', warna: '#c9c7c2', lebarCm: 1.0, lengan: 0, lenganLetakCm: 10, lenganJarakCm: 1.0 };   // bawaan bis abu-abu muda
       // lengan: 0 / 1 / 2 baris pita melingkar di lengan bawah; lenganLetakCm = tepi bawah baris bawah dari ujung lengan: 0 = tepat di bibir lengan (membungkus bibirnya) sampai baris teratas
       // menyentuh ketiak (BIS_KETIAK_CM; batas atas lenganLetakMaksCm di getBis ikut jumlah baris, lebar & jarak), lenganJarakCm = jarak antar-baris (0,5..3)
       // sakuAtas = bis saku di dada, sakuBawah = bis saku lainnya (batasnya BATAS_SAKU_ATAS, dilihat dari pusat saku); bentukAtas / bentukBawah (tutup saku & saku tempel): 'U' (sisi & bawah)
       // atau 'atas' (tepi atas saja); saku bibir dada selalu satu garis di mulutnya; saku bobok: kedua bibirnya berwarna bis
  function setBis(opt = {}) {
    if ('aktif' in opt) bis.aktif = !!opt.aktif;
    for (const g of ['Atas', 'Bawah']) {      // cara lama (versi 1.0-1.2): saku & sakuBentuk = kedua kelompok sekaligus; kunci khusus tiap kelompok menang
      if ('saku' in opt) bis[`saku${g}`] = !!opt.saku; if (`saku${g}` in opt) bis[`saku${g}`] = !!opt[`saku${g}`];
      for (const v of [opt.sakuBentuk, opt[`bentuk${g}`]]) if (v === 'U' || v === 'atas') bis[`bentuk${g}`] = v;
    }
    if (opt.warna) bis.warna = opt.warna;
    if ('lebarCm' in opt) bis.lebarCm = THREE.MathUtils.clamp(+opt.lebarCm || 1, 0.5, 2.0);
    if ('lengan' in opt) bis.lengan = THREE.MathUtils.clamp(Math.round(+opt.lengan || 0), 0, 2);
    if ('lenganLetakCm' in opt && opt.lenganLetakCm !== null && opt.lenganLetakCm !== '' && Number.isFinite(+opt.lenganLetakCm)) bis.lenganLetakCm = +opt.lenganLetakCm;
    if ('lenganJarakCm' in opt) bis.lenganJarakCm = THREE.MathUtils.clamp(+opt.lenganJarakCm || 1, 0.5, 3);
    bis.lenganLetakCm = THREE.MathUtils.clamp(bis.lenganLetakCm, 0, bisLetakMaks());      // 0 = bibir lengan; baris teratas paling tinggi menyentuh ketiak
    shared.uBisLengan.value.x = bis.lengan; shared.uBisLengan.value.y = bis.lenganLetakCm; shared.uBisLengan.value.z = bis.lenganJarakCm;
    shared.uBisOn.value = bis.aktif ? 1 : 0; shared.uBisSaku.value = bis.sakuAtas || bis.sakuBawah ? 1 : 0;
    shared.uBisW.value = bis.lebarCm * 10; shared.uBisWS.value = Math.min(bis.lebarCm, BIS_SAKU_MAKS_CM) * 10;
    shared.uBisCol.value.set(bis.warna);
    bisJadwal(); if (daftar.length) terapkanSaku(); requestRender(); return getBis();
  }
  function bisLetakMaks() { const n = Math.max(1, bis.lengan); return Math.max(0, Math.round((BIS_KETIAK_CM - n * bis.lebarCm - (n - 1) * bis.lenganJarakCm) * 10) / 10); }
  const getBis = () => ({ ...bis, saku: bis.sakuAtas || bis.sakuBawah, sakuBentuk: bis.bentukBawah, lebarSakuCm: Math.min(bis.lebarCm, BIS_SAKU_MAKS_CM), lenganLetakMaksCm: bisLetakMaks() });
  {      // garis ujung lengan di pola (cm atlas) -> tabel 2 x 32 untuk refHem di shader (cara yang sama dengan pita reflektif PDH)
    const H = shared.uRefHem.value, UL = shared.uRefHemU.value, garis = info.ujung_lengan || {};
    ['lengan_kiri', 'lengan_kanan'].forEach((id, k) => {
      const r = info.pola[id].rect_cm, q = garis[id] || [[r[0], r[1] + r[3]], [r[0] + r[2], r[1] + r[3]]];
      const u0 = q[0][0], u1 = q[q.length - 1][0]; if (k) { UL.z = u0; UL.w = u1; } else { UL.x = u0; UL.y = u1; }
      for (let i = 0, j = 0; i < 32; i++) {
        const x = u0 + ((u1 - u0) * i) / 31; while (j < q.length - 2 && q[j + 1][0] < x) j++;
        const a = q[j], b = q[j + 1], t = Math.max(0, Math.min(1, (x - a[0]) / (b[0] - a[0] || 1))); H[k * 32 + i] = a[1] + (b[1] - a[1]) * t;
      }
    });
    const rk = info.pola.lengan_kanan.rect_cm, rl = info.pola.lengan_kiri.rect_cm; shared.uBisLengan.value.w = (rk[0] + rk[2] + rl[0]) / 2;   // pemisah pola lengan kanan | kiri
  }
  setBis(o.bis || {});

  // --- bis timbul sungguhan: lapisan kain 3D (warna & benang jahitannya di blok bis shader) ---
  // Bis = kain tambahan yang dijahit, jadi tingginya dibuat sebagai bentuk 3D sungguhan, bukan efek cahaya:
  //  1. bagian permukaan kain yang tertutup bis dipotong tepat di garis lebar bis. Medan jarak per titik: warna titik G = bis utama
  //     (x 25 mm); lengan: jarak dari ujung lengan di pola (sama dengan shader); bis saku: lihat lembarBis() di mesin saku;
  //  2. potongan itu diangkat ±2 mm sepanjang normal yang dilas (titik berposisi sama dirata-rata, antar-mesh juga), jadi tepi lempeng
  //     kerah & lapel ikut terbungkus dan benar-benar menebal;
  //  3. garis potong diberi dinding melengkung (seperempat elips) sampai ke kain; tepi kain yang terbuka (tepi depan & kelim: kain
  //     luar dan furing) dibungkus setengah elips;
  //  4. bila dalam 4,5 mm di atasnya ada kain lain (bis kanan di bawah kain kiri, sisi bawah lapel), tingginya paling banyak setengah
  //     celah itu, supaya tidak menembus.
  // Titik lapisan ditandai uv1.x + 10 (shader: seluruhnya berwarna bis). Dibangun ulang setiap kali pengaturan bis berubah.
  const BIS_BIBIR_MM = 8;      // bis lengan di letak 0: ikut membungkus bibir lengan sampai 8 mm ke sisi dalam
  function bisJadwal() {
    const sig = [bis.aktif, bis.lebarCm, bis.lengan, bis.lenganLetakCm, bis.lenganJarakCm, bisGeo.gen].join('|');
    if (sig === bisGeo.sig) return;
    bisGeo.sig = sig; clearTimeout(bisGeo.raf); for (const m of bisGeo.grup) m.visible = false;      // selama digeser: bis rata dulu
    bisGeo.raf = setTimeout(() => { bisGeo.raf = 0; bisBangun(); requestRender(); }, bisGeo.data ? 90 : 0);
  }
  function bisSiapkanNanti() {      // data berat (las, celah) disiapkan saat peramban senggang, supaya menyalakan bis tidak tersendat
    const jalan = () => { if (!bisGeo.data || bisGeo.data.gen !== bisGeo.gen) bisSiapkan(); };
    if (window.requestIdleCallback) requestIdleCallback(jalan, { timeout: 4000 }); else setTimeout(jalan, 1500);
  }
  function bisSiapkan() {
    if (bisGeo.data && bisGeo.data.gen === bisGeo.gen) return bisGeo.data;
    const mulai = performance.now();
    const TU = 21, Hm = shared.uRefHem.value, UL = shared.uRefHemU.value, pisah = shared.uBisLengan.value.w;
    const refHemJs = (u, i0, u0, u1) => {
      const f = Math.min(1, Math.max(0, (u - u0) / Math.max(u1 - u0, 1e-3))) * 31, a = Math.floor(f), b = Math.min(a + 1, 31);
      return Hm[i0 + a] + (Hm[i0 + b] - Hm[i0 + a]) * (f - a);
    };
    const kain = meshes.filter((m) => m.userData.saku == null && m.userData.part !== 'Kancing' && m.geometry.index && m.geometry.attributes.color && m.geometry.attributes.uv);
    // medan jarak & segitiga calon per wilayah (lebar bis paling besar: utama 20 mm, lengan dari bibir lengan sampai ketiak)
    const sumber = [];
    for (const m of kain) {
      const A = m.geometry.attributes, n = A.position.count, C = A.color, I = m.geometry.index.array;
      const dU = new Float32Array(n);
      if (!C.isInterleavedBufferAttribute && C.itemSize === 4) {
        const ca = C.array, kc = (C.normalized ? (ca instanceof Uint16Array ? 1 / 65535 : ca instanceof Uint8Array ? 1 / 255 : 1) : 1) * 25;
        for (let i = 0; i < n; i++) dU[i] = ca[4 * i + 1] * kc;
      } else for (let i = 0; i < n; i++) dU[i] = C.getY(i) * 25;
      let hL = null;
      if (m.userData.part === 'Lengan' && m.userData.outer) {
        hL = new Float32Array(n);
        for (let i = 0; i < n; i++) {
          const x = A.uv.getX(i) * S, y = A.uv.getY(i) * S, kiri = x > pisah;
          hL[i] = (refHemJs(x, kiri ? 0 : 32, kiri ? UL.x : UL.z, kiri ? UL.y : UL.w) - y) * 10;      // mm dari ujung lengan
        }
      }
      const cU = [], cL = [];
      for (let t = 0; t < I.length; t += 3) {
        const a = I[t], b = I[t + 1], c = I[t + 2];
        if (Math.min(dU[a], dU[b], dU[c]) < TU) cU.push(t);
        if (hL && Math.max(hL[a], hL[b], hL[c]) > -BIS_BIBIR_MM - 2 && Math.min(hL[a], hL[b], hL[c]) < BIS_KETIAK_CM * 10 + 5) cL.push(t);
      }
      if (!(cU.length || cL.length)) continue;
      const larik = (at, k) => {      // atribut -> Float32Array datar (langsung dari larik mentah bila bisa)
        if (at && !at.isInterleavedBufferAttribute && at.itemSize === k) {
          const src = at.array; if (!at.normalized && src instanceof Float32Array) return src;
          const sk = !at.normalized ? 1 : src instanceof Uint16Array ? 1 / 65535 : src instanceof Uint8Array ? 1 / 255 : src instanceof Int16Array ? 1 / 32767 : src instanceof Int8Array ? 1 / 127 : 1;
          const a = new Float32Array(n * k); for (let i = 0; i < n * k; i++) a[i] = Math.max(src[i] * sk, -1); return a;
        }
        const a = new Float32Array(n * k); if (at) for (let i = 0; i < n; i++) for (let e = 0; e < k; e++) a[i * k + e] = e < at.itemSize ? at.getComponent(i, e) : 1; return a;
      };
      sumber.push({ m, A, I, n, dU, hL, cU, cL, P: larik(A.position, 3), N: larik(A.normal, 3), T: larik(A.uv, 2), T1: larik(A.uv1, 2), K: larik(C, 4) });
    }
    const tahap = {}; let tm = performance.now(); const catat = (k) => { const t = performance.now(); tahap[k] = Math.round(t - tm); tm = t; };
    catat('medan');
    // las titik kerja. 1) di dalam satu bagian: posisi yang persis sama
    const Pl = [], milik = []; let nW = 0;
    sumber.forEach((s, si) => {
      const P = s.P, las = new Map(); s.w = new Int32Array(s.n).fill(-1);
      for (const L of [s.cU, s.cL]) for (const t of L) for (let c = 0; c < 3; c++) {
        const i = s.I[t + c]; if (s.w[i] >= 0) continue;
        const x = P[3 * i], y = P[3 * i + 1], z = P[3 * i + 2], k = (Math.round(x * 1e5) + 150000) * 9e10 + (Math.round(y * 1e5) + 150000) * 300000 + (Math.round(z * 1e5) + 150000);
        let id = las.get(k); if (id === undefined) { id = nW++; las.set(k, id); Pl.push(x, y, z); milik.push(si); }
        s.w[i] = id;
      }
    });
    const Pw = new Float32Array(Pl);
    // sisi segitiga (id las): dipakai 1 segitiga = tepi kain terbuka
    const hitungSisi = () => {
      const sisi = new Map();
      for (const s of sumber) {
        const sudah = new Uint8Array(s.I.length / 3);
        for (const L of [s.cU, s.cL]) for (const t of L) {
          if (sudah[t / 3]) continue; sudah[t / 3] = 1;
          for (let c = 0; c < 3; c++) {
            const a = s.w[s.I[t + c]], b = s.w[s.I[t + ((c + 1) % 3)]]; if (a === b) continue;
            const k = a < b ? a * 1048576 + b : b * 1048576 + a; sisi.set(k, (sisi.get(k) || 0) + 1);
          }
        }
      }
      return sisi;
    };
    // 2) antar-bagian (kain luar & furing di tepi depan dan kelim, sisi atas & bawah lapel): titik tepinya dilas dengan toleransi, karena model Draco
    //    membulatkan posisi tiap bagian sendiri-sendiri (selisih sampai 0,09 mm). Tanpa ini sebagian titik terlas dan sebagian tidak: pinggir bis bergerigi
    {
      const tepi = new Set(); for (const [k, n] of hitungSisi()) if (n === 1) { tepi.add(Math.floor(k / 1048576)); tepi.add(k % 1048576); }
      const TOL = 0.00013, KOTAK = 0.0005, kisi = new Map(), kt = (x, y, z) => ((x + 4096) * 8192 + y + 4096) * 8192 + z + 4096, f = (v) => Math.floor(v / KOTAK), akar = Int32Array.from({ length: nW }, (_, i) => i);
      const cari = (a) => { while (akar[a] !== a) a = akar[a] = akar[akar[a]]; return a; };
      for (const id of tepi) { const k = kt(f(Pw[3 * id]), f(Pw[3 * id + 1]), f(Pw[3 * id + 2])); if (!kisi.has(k)) kisi.set(k, []); kisi.get(k).push(id); }
      for (const id of tepi) {
        const x = Pw[3 * id], y = Pw[3 * id + 1], z = Pw[3 * id + 2]; let dekat = -1, dm = TOL;
        for (let a = f(x - TOL); a <= f(x + TOL); a++) for (let b = f(y - TOL); b <= f(y + TOL); b++) for (let c = f(z - TOL); c <= f(z + TOL); c++) {
          const L = kisi.get(kt(a, b, c)); if (!L) continue;
          for (const q of L) { if (milik[q] === milik[id]) continue; const d = Math.hypot(Pw[3 * q] - x, Pw[3 * q + 1] - y, Pw[3 * q + 2] - z); if (d < dm) { dm = d; dekat = q; } }
        }
        if (dekat >= 0) { const r1 = cari(id), r2 = cari(dekat); if (r1 !== r2) akar[Math.max(r1, r2)] = Math.min(r1, r2); }
      }
      for (const s of sumber) for (let i = 0; i < s.n; i++) if (s.w[i] >= 0) s.w[i] = cari(s.w[i]);
    }
    // arah angkat = rata-rata normal yang BERBEDA di titik itu (salinan titik dengan normal sama dihitung sekali, supaya arahnya tidak condong ke satu sisi);
    // rata = titik lidah tumpang yang rata dengan kain badan (kanal A warna titik = 0, lihat alma_detail.py)
    const Nw = new Float32Array(3 * nW), rata = new Uint8Array(nW), pernah = Array(nW);
    for (const s of sumber) for (let i = 0; i < s.n; i++) {
      const id = s.w[i]; if (id < 0) continue; const x = s.N[3 * i], y = s.N[3 * i + 1], z = s.N[3 * i + 2], L = pernah[id]; if (s.K[4 * i + 3] < 0.5) rata[id] = 1;
      if (L) { let ada = false; for (let e = 0; e < L.length && !ada; e += 3) ada = L[e] * x + L[e + 1] * y + L[e + 2] * z > 0.985; if (ada) continue; L.push(x, y, z); } else pernah[id] = [x, y, z];
      Nw[3 * id] += x; Nw[3 * id + 1] += y; Nw[3 * id + 2] += z;
    }
    for (let id = 0; id < nW; id++) { const l = Math.hypot(Nw[3 * id], Nw[3 * id + 1], Nw[3 * id + 2]) || 1; Nw[3 * id] /= l; Nw[3 * id + 1] /= l; Nw[3 * id + 2] /= l; }
    catat('las');
    const sisi = hitungSisi(); catat('sisi');
    // celah di atas tiap titik: sinar sepanjang normal las sampai 4,5 mm ke semua kain (kisi sel 3 mm, hanya sel yang dilewati sinar)
    const SEL = 0.003, KASAR = 0.016, SINAR = 0.0045, sel = new Map(), kasar = new Set();
    const ci = (v) => Math.floor(v / SEL) + 1024, kk = (x, y, z) => (x * 2048 + y) * 2048 + z;
    const ck = (v) => Math.floor(v / KASAR) + 256, kkk = (x, y, z) => (x * 512 + y) * 512 + z;
    const kotak = (id) => {
      const x = Pw[3 * id], y = Pw[3 * id + 1], z = Pw[3 * id + 2], ex = x + Nw[3 * id] * SINAR, ey = y + Nw[3 * id + 1] * SINAR, ez = z + Nw[3 * id + 2] * SINAR;
      return [ci(Math.min(x, ex)), ci(Math.max(x, ex)), ci(Math.min(y, ey)), ci(Math.max(y, ey)), ci(Math.min(z, ez)), ci(Math.max(z, ez))];
    };
    for (let id = 0; id < nW; id++) {
      const b = kotak(id);
      for (let x = b[0]; x <= b[1]; x++) for (let y = b[2]; y <= b[3]; y++) for (let z = b[4]; z <= b[5]; z++) { const k = kk(x, y, z); if (!sel.has(k)) sel.set(k, []); }
      const X = ck(Pw[3 * id]), Y = ck(Pw[3 * id + 1]), Z = ck(Pw[3 * id + 2]);
      for (let a = -1; a <= 1; a++) for (let b_ = -1; b_ <= 1; b_++) for (let c = -1; c <= 1; c++) kasar.add(kkk(X + a, Y + b_, Z + c));
    }
    catat('sel');
    const pa = kain.map((m) => { if (m.userData.part === 'Furing') return null; const P = m.geometry.attributes.position; if (P.isInterleavedBufferAttribute || P.normalized) { const a = new Float32Array(P.count * 3); for (let i = 0; i < P.count; i++) { a[3 * i] = P.getX(i); a[3 * i + 1] = P.getY(i); a[3 * i + 2] = P.getZ(i); } return a; } return P.array; });
    const ratA = kain.map((m) => { const C = m.geometry.attributes.color; if (m.userData.part !== 'Badan' || C.itemSize < 4) return null; const a = new Uint8Array(C.count); for (let i = 0; i < C.count; i++) a[i] = C.getW(i) < 0.5 ? 1 : 0; return a; });
    kain.forEach((m, mi) => {
      if (m.userData.part === 'Furing') return;
      const I = m.geometry.index.array, p = pa[mi];
      for (let t = 0; t < I.length; t += 3) {
        const a = 3 * I[t], b = 3 * I[t + 1], c = 3 * I[t + 2];
        if (!kasar.has(kkk(ck((p[a] + p[b] + p[c]) / 3), ck((p[a + 1] + p[b + 1] + p[c + 1]) / 3), ck((p[a + 2] + p[b + 2] + p[c + 2]) / 3)))) continue;
        const x0 = ci(Math.min(p[a], p[b], p[c])), x1 = ci(Math.max(p[a], p[b], p[c])), y0 = ci(Math.min(p[a + 1], p[b + 1], p[c + 1])), y1 = ci(Math.max(p[a + 1], p[b + 1], p[c + 1]));
        const z0 = ci(Math.min(p[a + 2], p[b + 2], p[c + 2])), z1 = ci(Math.max(p[a + 2], p[b + 2], p[c + 2]));
        for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) { const L = sel.get(kk(x, y, z)); if (L) L.push(mi, t); }
      }
    });
    catat('segitiga');
    const tinggi = new Float32Array(nW);
    for (let id = 0; id < nW; id++) {
      const dx = Nw[3 * id], dy = Nw[3 * id + 1], dz = Nw[3 * id + 2], ox = Pw[3 * id], oy = Pw[3 * id + 1], oz = Pw[3 * id + 2], b = kotak(id); let best = SINAR;
      for (let x = b[0]; x <= b[1]; x++) for (let y = b[2]; y <= b[3]; y++) for (let z = b[4]; z <= b[5]; z++) {
        const L = sel.get(kk(x, y, z)); if (!L) continue;
        for (let q = 0; q < L.length; q += 2) {
          const p = pa[L[q]], I = kain[L[q]].geometry.index.array, t = L[q + 1], a = 3 * I[t], b_ = 3 * I[t + 1], c = 3 * I[t + 2];
          const e1x = p[b_] - p[a], e1y = p[b_ + 1] - p[a + 1], e1z = p[b_ + 2] - p[a + 2], e2x = p[c] - p[a], e2y = p[c + 1] - p[a + 1], e2z = p[c + 2] - p[a + 2];
          const px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x, det = e1x * px + e1y * py + e1z * pz; if (Math.abs(det) < 1e-14) continue;
          const inv = 1 / det, tx = ox - p[a], ty = oy - p[a + 1], tz = oz - p[a + 2], u = (tx * px + ty * py + tz * pz) * inv; if (u < 0 || u > 1) continue;
          const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x, v = (dx * qx + dy * qy + dz * qz) * inv; if (v < 0 || u + v > 1) continue;
          const tt = (e2x * qx + e2y * qy + e2z * qz) * inv; if (tt <= 0.00012 || tt >= best) continue;
          if (tt < 0.002 && (rata[id] || (ratA[L[q]] && ratA[L[q]][I[t]] && ratA[L[q]][I[t + 1]] && ratA[L[q]][I[t + 2]]))) continue;      // lidah tumpang yang rata & kain badan di bawahnya: satu kain, bukan penghalang
          best = tt;
        }
      }
      tinggi[id] = Math.min(BIS_TINGGI_M, Math.max(0.00008, 0.5 * best - 0.00015));      // 2 mm; di celah sempit setengah celah
    }
    catat('sinar');
    // peralihan tinggi dihaluskan (tanpa ini bis yang keluar dari bawah kain lain bergerigi): kikis 3 cincin tetangga, lalu rata-rata 4 kali
    {
      const jum = new Int32Array(nW + 1);
      for (const k of sisi.keys()) { jum[Math.floor(k / 1048576) + 1]++; jum[(k % 1048576) + 1]++; }
      for (let i = 0; i < nW; i++) jum[i + 1] += jum[i];
      const tet = new Int32Array(jum[nW]), isi = jum.slice(0, nW);
      for (const k of sisi.keys()) { const a = Math.floor(k / 1048576), b = k % 1048576; tet[isi[a]++] = b; tet[isi[b]++] = a; }
      const H0 = tinggi.slice(); let H = tinggi.slice(), H2 = new Float32Array(nW);
      for (let it = 0; it < 3; it++) { for (let i = 0; i < nW; i++) { let m = H[i]; for (let e = jum[i]; e < jum[i + 1]; e++) m = Math.min(m, H[tet[e]]); H2[i] = m; } [H, H2] = [H2, H]; }
      for (let it = 0; it < 4; it++) { for (let i = 0; i < nW; i++) { let s_ = 0; const n_ = jum[i + 1] - jum[i]; for (let e = jum[i]; e < jum[i + 1]; e++) s_ += H[tet[e]]; H2[i] = n_ ? 0.5 * H[i] + (0.5 * s_) / n_ : H[i]; } [H, H2] = [H2, H]; }
      for (let i = 0; i < nW; i++) tinggi[i] = Math.min(H[i], H0[i]);
    }
    catat('halus'); bisGeo.ms.tahap = tahap;
    bisGeo.ms.siap = Math.round(performance.now() - mulai);
    return (bisGeo.data = { gen: bisGeo.gen, sumber, Nw, tinggi, sisi });
  }
  // Satu lapisan bis dari lembar s = { I, w (nomor las), P, N, T (uv), T1 (uv1), K (warna), n }: wil = [{ L: segitiga calon, bid: bidang potong }],
  // D = { Nw: arah angkat, tinggi (m), sisi: pemakaian tiap sisi } per nomor las; uvMm = satuan uv per mm. Hasil larik atribut, atau null bila kosong.
  function bisKulit(s, wil, D, uvMm, uji = {}) {
    const KULIT = 10;
    const { I, w, P, N: Nn, T, T1, K, n: nV } = s, Nw = D.Nw, Ht = D.tinggi;
    const pos = [], nor = [], uvA = [], uv1A = [], col = [], bP = [], bQ = [], bH = [], idx = [], peta = new Map(), arahD = new Map(), arahT = new Map(), dinding = [], tutup = [];
    const buat = (tv, bw) => {      // titik lapisan di titik barisentrik bw pada segitiga tv, diangkat sepanjang normal las
      let px = 0, py = 0, pz = 0, nx = 0, ny = 0, nz = 0, qx = 0, qy = 0, qz = 0, h = 0, u = 0, v = 0, u1 = 0, v1 = 0, c0 = 0, c1 = 0, c2 = 0, c3 = 0;
      for (let c = 0; c < 3; c++) {
        const f = bw[c]; if (!f) continue; const i = tv[c], id = w[i], i3 = 3 * i, i2 = 2 * i, i4 = 4 * i;
        px += f * P[i3]; py += f * P[i3 + 1]; pz += f * P[i3 + 2]; nx += f * Nn[i3]; ny += f * Nn[i3 + 1]; nz += f * Nn[i3 + 2];
        qx += f * Nw[3 * id]; qy += f * Nw[3 * id + 1]; qz += f * Nw[3 * id + 2]; h += f * Ht[id];
        u += f * T[i2]; v += f * T[i2 + 1]; u1 += f * T1[i2]; v1 += f * T1[i2 + 1]; c0 += f * K[i4]; c1 += f * K[i4 + 1]; c2 += f * K[i4 + 2]; c3 += f * K[i4 + 3];
      }
      const lq = Math.hypot(qx, qy, qz) || 1, ln = Math.hypot(nx, ny, nz) || 1; qx /= lq; qy /= lq; qz /= lq;
      const r = pos.length / 3;
      pos.push(px + qx * h, py + qy * h, pz + qz * h); nor.push(nx / ln, ny / ln, nz / ln); uvA.push(u, v); uv1A.push(u1 + KULIT, v1); col.push(c0, c1, c2, c3);
      bP.push(px, py, pz); bQ.push(qx, qy, qz); bH.push(h);
      return r;
    };
    const gradien = (tv, f0, f1, f2) => {      // arah naik F di bidang segitiga: [x, y, z] dan [u, v] (satuan)
      const a3 = 3 * tv[0], b3 = 3 * tv[1], c3 = 3 * tv[2], ax = P[a3], ay = P[a3 + 1], az = P[a3 + 2];
      const e1x = P[b3] - ax, e1y = P[b3 + 1] - ay, e1z = P[b3 + 2] - az, e2x = P[c3] - ax, e2y = P[c3 + 1] - ay, e2z = P[c3 + 2] - az;
      const nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x, d1 = f1 - f0, d2 = f2 - f0;
      let gx = d1 * (e2y * nz - e2z * ny) + d2 * (ny * e1z - nz * e1y), gy = d1 * (e2z * nx - e2x * nz) + d2 * (nz * e1x - nx * e1z), gz = d1 * (e2x * ny - e2y * nx) + d2 * (nx * e1y - ny * e1x);
      const lg = Math.hypot(gx, gy, gz) || 1;
      const u0 = T[2 * tv[0]], v0 = T[2 * tv[0] + 1], a = T[2 * tv[1]] - u0, b = T[2 * tv[1] + 1] - v0, c = T[2 * tv[2]] - u0, d = T[2 * tv[2] + 1] - v0, det = a * d - b * c;
      let gu = 0, gv = 0; if (Math.abs(det) > 1e-14) { gu = (d1 * d - b * d2) / det; gv = (a * d2 - c * d1) / det; const l = Math.hypot(gu, gv) || 1; gu /= l; gv /= l; }
      return [gx / lg, gy / lg, gz / lg, gu, gv];
    };
    const tambah = (map, k, g) => { const a = map.get(k); if (a) for (let e = 0; e < 5; e++) a[e] += g[e]; else map.set(k, g); };
    const f = [[0, 0, 0], [0, 0, 0]];
    let unik = 0;
    for (const { L, bid } of wil) {
      const nb = bid.length;
      for (let li = 0; li < L.length; li++) {
        const t = L[li], tv = [I[t], I[t + 1], I[t + 2]];
        let luar = false;
        for (let bi = 0; bi < nb; bi++) {
          const B = bid[bi], fb = f[bi]; fb[0] = B.k * B.F[tv[0]] + B.c; fb[1] = B.k * B.F[tv[1]] + B.c; fb[2] = B.k * B.F[tv[2]] + B.c;
          if (fb[0] > 0 && fb[1] > 0 && fb[2] > 0) { luar = true; break; }
        }
        if (luar) continue;
        let poli = [{ w: [1, 0, 0], no: -1 }, { w: [0, 1, 0], no: -1 }, { w: [0, 0, 1], no: -1 }];
        for (let bi = 0; bi < nb && poli.length >= 3; bi++) {
          const fb = f[bi], baru = [];
          if (fb[0] <= 0 && fb[1] <= 0 && fb[2] <= 0) continue;
          for (let j = 0; j < poli.length; j++) {
            const a = poli[j], b = poli[(j + 1) % poli.length], fa = a.w[0] * fb[0] + a.w[1] * fb[1] + a.w[2] * fb[2], fc = b.w[0] * fb[0] + b.w[1] * fb[1] + b.w[2] * fb[2];
            if (fa <= 0) baru.push(a);
            if (fa <= 0 !== fc <= 0) { const s_ = fa / (fa - fc); baru.push({ w: [a.w[0] + (b.w[0] - a.w[0]) * s_, a.w[1] + (b.w[1] - a.w[1]) * s_, a.w[2] + (b.w[2] - a.w[2]) * s_], no: bid[bi].no, bi }); }
          }
          poli = baru;
        }
        if (poli.length < 3) continue;
        for (const q of poli) {      // kunci titik (angka): titik asli = indeks; titik potong di sisi segitiga = (bidang, sisi), dipakai bersama segitiga tetangga
          const z0 = q.w[0] === 0, z1 = q.w[1] === 0, z2 = q.w[2] === 0, nz = z0 + z1 + z2;
          if (nz === 2) q.key = tv[z0 ? (z1 ? 2 : 1) : 0];
          else if (nz === 1) { const c = z0 ? 0 : z1 ? 1 : 2, a = tv[(c + 1) % 3], b = tv[(c + 2) % 3]; q.key = ((q.no + 1) * nV + Math.min(a, b)) * nV + Math.max(a, b); }
          else q.key = -1 - unik++;
          q.r = peta.get(q.key); if (q.r === undefined) { q.r = buat(tv, q.w); peta.set(q.key, q.r); }
        }
        for (let j = 1; j + 1 < poli.length; j++) idx.push(poli[0].r, poli[j].r, poli[j + 1].r);
        for (let j = 0; j < poli.length; j++) {
          const a = poli[j], b = poli[(j + 1) % poli.length];
          if (a.no >= 0 && a.no === b.no) {      // garis potong = tepi dalam bis -> dinding
            if (uji.dinding === false) continue;
            const fb = f[a.bi], g = gradien(tv, fb[0], fb[1], fb[2]);
            dinding.push(a.key, b.key); tambah(arahD, a.key, g); tambah(arahD, b.key, g.slice());
            continue;
          }
          let c = -1; for (let e = 0; e < 3; e++) if (a.w[e] === 0 && b.w[e] === 0) c = e;
          if (c < 0 || uji.tutup === false) continue;
          const wa = w[tv[(c + 1) % 3]], wb = w[tv[(c + 2) % 3]]; if (wa === wb) continue;
          if (D.sisi.get(wa < wb ? wa * 1048576 + wb : wb * 1048576 + wa) !== 1) continue;      // tepi kain terbuka -> dibungkus
          const g = gradien(tv, c === 0 ? -1 : 0, c === 1 ? -1 : 0, c === 2 ? -1 : 0);
          tutup.push(a.key, b.key); tambah(arahT, a.key, g); tambah(arahT, b.key, g.slice());
        }
      }
    }
    // dinding & bungkus tepi: baris titik di sepanjang elips (lebar rl ke arah luar, tinggi h); baris 0 = titik lapisan itu sendiri
    const jalur = (ka, kb, map, baris, sudut, rlK, lift) => {
      const titik = (k, j) => {
        const kb_ = k * 8 + j; let v = baris.get(kb_); if (v !== undefined) return v;
        const r = peta.get(k), g = map.get(k), lg = Math.hypot(g[0], g[1], g[2]) || 1, lu = Math.hypot(g[3], g[4]) || 1;
        const h = Math.max(bH[r], 1e-5), rl = rlK * h + 0.0002, th = (sudut[j] * Math.PI) / 180, cs = Math.cos(th), sn = Math.sin(th);
        const gx = g[0] / lg, gy = g[1] / lg, gz = g[2] / lg, qx = bQ[3 * r], qy = bQ[3 * r + 1], qz = bQ[3 * r + 2], l = rl * cs, m = h * sn + (j === sudut.length - 1 ? lift : 0);
        const nx = (gx * cs) / rl + (qx * sn) / h, ny = (gy * cs) / rl + (qy * sn) / h, nz = (gz * cs) / rl + (qz * sn) / h, ln = Math.hypot(nx, ny, nz) || 1;
        v = pos.length / 3;
        pos.push(bP[3 * r] + gx * l + qx * m, bP[3 * r + 1] + gy * l + qy * m, bP[3 * r + 2] + gz * l + qz * m); nor.push(nx / ln, ny / ln, nz / ln);
        uvA.push(uvA[2 * r] + (g[3] / lu) * l * 1000 * uvMm, uvA[2 * r + 1] + (g[4] / lu) * l * 1000 * uvMm); uv1A.push(uv1A[2 * r], uv1A[2 * r + 1]);
        col.push(col[4 * r], col[4 * r + 1], col[4 * r + 2], col[4 * r + 3]);
        baris.set(kb_, v); return v;
      };
      let A0 = peta.get(ka), B0 = peta.get(kb);
      for (let j = 0; j < sudut.length; j++) {
        const A1 = titik(ka, j), B1 = titik(kb, j);
        const ex = pos[3 * B0] - pos[3 * A0], ey = pos[3 * B0 + 1] - pos[3 * A0 + 1], ez = pos[3 * B0 + 2] - pos[3 * A0 + 2];
        const fx = pos[3 * A1] - pos[3 * A0], fy = pos[3 * A1 + 1] - pos[3 * A0 + 1], fz = pos[3 * A1 + 2] - pos[3 * A0 + 2];
        const hadap = (ey * fz - ez * fy) * nor[3 * A1] + (ez * fx - ex * fz) * nor[3 * A1 + 1] + (ex * fy - ey * fx) * nor[3 * A1 + 2];
        if (hadap >= 0) idx.push(A0, B0, A1, B0, B1, A1); else idx.push(A0, A1, B0, B0, A1, B1);
        A0 = A1; B0 = B1;
      }
    };
    const bD = new Map(), bT = new Map(), SD = [60, 30, 0], ST = [60, 30, 0, -30, -60, -90];
    for (let j = 0; j < dinding.length; j += 2) jalur(dinding[j], dinding[j + 1], arahD, bD, SD, 0.4, 0.00003);
    for (let j = 0; j < tutup.length; j += 2) jalur(tutup[j], tutup[j + 1], arahT, bT, ST, 0.5, 0);
    // sudut pita: di titik garis potong yang jatuh di tepi kain terbuka, celah antara dinding dan bungkus tepi ditutup seperempat kubah (tanpa ini ada takik 1 mm)
    if (uji.sudut !== false) for (const [k, gD] of arahD) {
      const gT = arahT.get(k); if (!gT) continue; const r = peta.get(k), h = Math.max(bH[r], 1e-5), NF = 4, NT = ST.length, awal = pos.length / 3;
      const lD = Math.hypot(gD[0], gD[1], gD[2]) || 1, lT = Math.hypot(gT[0], gT[1], gT[2]) || 1, mD = Math.hypot(gD[3], gD[4]) || 1, mT = Math.hypot(gT[3], gT[4]) || 1, rD = 0.4 * h + 0.0002, rT = 0.5 * h + 0.0002;
      if ((gD[0] * gT[0] + gD[1] * gT[1] + gD[2] * gT[2]) / (lD * lT) < -0.7) continue;      // berlawanan arah: bukan sudut
      for (let a = 0; a <= NF; a++) {
        const ph = (a / NF) * 0.5 * Math.PI, cp = Math.cos(ph), sp = Math.sin(ph); let x = (cp * gD[0]) / lD + (sp * gT[0]) / lT, y = (cp * gD[1]) / lD + (sp * gT[1]) / lT, z = (cp * gD[2]) / lD + (sp * gT[2]) / lT;
        const l = Math.hypot(x, y, z) || 1, rl = 1 / Math.hypot(cp / rD, sp / rT); x /= l; y /= l; z /= l;
        for (let j = 0; j < NT; j++) {
          const th = (ST[j] * Math.PI) / 180, cs = Math.cos(th), sn = Math.sin(th), qx = bQ[3 * r], qy = bQ[3 * r + 1], qz = bQ[3 * r + 2], nx = (x * cs) / rl + (qx * sn) / h, ny = (y * cs) / rl + (qy * sn) / h, nz = (z * cs) / rl + (qz * sn) / h, ln = Math.hypot(nx, ny, nz) || 1;
          pos.push(bP[3 * r] + x * rl * cs + qx * h * sn, bP[3 * r + 1] + y * rl * cs + qy * h * sn, bP[3 * r + 2] + z * rl * cs + qz * h * sn); nor.push(nx / ln, ny / ln, nz / ln);
          uvA.push(uvA[2 * r] + ((cp * gD[3]) / mD + (sp * gT[3]) / mT) * rl * cs * 1000 * uvMm, uvA[2 * r + 1] + ((cp * gD[4]) / mD + (sp * gT[4]) / mT) * rl * cs * 1000 * uvMm); uv1A.push(uv1A[2 * r], uv1A[2 * r + 1]); col.push(col[4 * r], col[4 * r + 1], col[4 * r + 2], col[4 * r + 3]);
        }
      }
      const segi = (p, q, u) => {              // arah segitiga mengikuti normalnya
        const ax = pos[3 * q] - pos[3 * p], ay = pos[3 * q + 1] - pos[3 * p + 1], az = pos[3 * q + 2] - pos[3 * p + 2], bx = pos[3 * u] - pos[3 * p], by = pos[3 * u + 1] - pos[3 * p + 1], bz = pos[3 * u + 2] - pos[3 * p + 2];
        const d = (ay * bz - az * by) * nor[3 * u] + (az * bx - ax * bz) * nor[3 * u + 1] + (ax * by - ay * bx) * nor[3 * u + 2]; if (d >= 0) idx.push(p, q, u); else idx.push(p, u, q);
      };
      for (let a = 0; a < NF; a++) { const c0 = awal + a * NT, c1 = c0 + NT; segi(r, c0, c1); for (let j = 0; j < NT - 1; j++) { segi(c0 + j, c0 + j + 1, c1 + j); if (j < NT - 2) segi(c1 + j, c0 + j + 1, c1 + j + 1); } }
    }
    return idx.length ? { pos, nor, uvA, uv1A, col, idx } : null;
  }
  function bisBangun() {
    for (const m of bisGeo.grup) { m.parent?.remove(m); m.geometry.dispose(); }
    bisGeo.grup = [];
    if (!(bis.aktif || bis.lengan > 0) || !meshes.length) return;
    bisGeo.dipakai = true;
    const D = bisSiapkan(), mulai = performance.now(), W = bis.lebarCm * 10, UVMM = 1 / (S * 10);
    const uji = bisGeo.uji || {};
    for (const s of D.sumber) {
      const wil = [];      // bidang potong: F = k * medan + c, bis di F <= 0; nomor bidang dipakai di kunci titik potong
      if (bis.aktif && s.cU.length) wil.push({ L: s.cU, bid: [{ no: 0, F: s.dU, k: 1, c: -W }] });
      if (bis.lengan > 0 && s.hL) for (let r = 0; r < bis.lengan; r++) {
        const b0 = (bis.lenganLetakCm + r * (bis.lenganJarakCm + bis.lebarCm)) * 10, bawah = b0 < 0.5 ? b0 - BIS_BIBIR_MM : b0;      // di bibir lengan: terus membungkus bibir ke dalam
        wil.push({ L: s.cL, bid: [{ no: 2 + 2 * r, F: s.hL, k: -1, c: bawah }, { no: 3 + 2 * r, F: s.hL, k: 1, c: -(b0 + W) }] });
      }
      if (!wil.length) continue;
      const G = bisKulit(s, wil, D, UVMM, uji); if (!G) continue; const { pos, nor, uvA, uv1A, col, idx } = G;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvA, 2)); geo.setAttribute('uv1', new THREE.Float32BufferAttribute(uv1A, 2));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 4)); geo.setIndex(idx); geo.computeBoundingSphere();
      const lap = new THREE.Mesh(geo, s.m.material); lap.name = 'BisTimbul'; lap.castShadow = false; lap.receiveShadow = s.m.receiveShadow; lap.raycast = () => {};
      s.m.add(lap); bisGeo.grup.push(lap);
    }
    bisGeo.ms.bangun = Math.round(performance.now() - mulai);
  }

  // --- desain ---
  const pxPerCm = o.designSize / S;
  function siapkanFx() {                    // kanvas peta efek dibuat saat pertama kali dipakai
    if (fx.A) return;
    const buat = () => { const c = document.createElement('canvas'); c.width = c.height = o.designSize; return c; };
    fx.A = buat(); fx.B = buat(); fx.texA.dispose(); fx.texB.dispose();
    fx.texA = new THREE.CanvasTexture(fx.A); fx.texB = new THREE.CanvasTexture(fx.B);
    for (const t of [fx.texA, fx.texB]) { t.flipY = false; t.colorSpace = THREE.NoColorSpace; }
    fx.texA.anisotropy = Math.min(4, maxAniso);
    fx.texB.magFilter = fx.texB.minFilter = THREE.NearestFilter; fx.texB.generateMipmaps = false;
    shared.uFxA.value = fx.texA; shared.uFxB.value = fx.texB;
  }
  function updateDesign() {
    if (fx.sig !== fx.sigLama) {            // peta efek hanya digambar & diunggah ulang bila gambar bertekniknya berubah
      fx.sigLama = fx.sig;
      if (fx.n) siapkanFx();
      if (fx.A) {
        const a = fx.A.getContext('2d'), b = fx.B.getContext('2d'), n = o.designSize;
        a.globalCompositeOperation = b.globalCompositeOperation = 'source-over';
        a.fillStyle = 'rgb(128,128,0)'; a.fillRect(0, 0, n, n); b.fillStyle = '#000'; b.fillRect(0, 0, n, n);
        a.imageSmoothingEnabled = true; a.imageSmoothingQuality = 'high'; b.imageSmoothingEnabled = false;
        for (const op of fx.ops) op(a, b);
        fx.texA.needsUpdate = fx.texB.needsUpdate = true;
      }
      shared.uFxOn.value = fx.n ? 1 : 0;
    }
    const rs = fx.relief.map((r) => `${r.bahan.versi}:${r.x},${r.y},${Math.round(r.w)},${Math.round(r.h)},${r.rot}`).join(';') + '#' + relief.gen;
    if (rs !== relief.sig) {                   // bordir timbul dibangun ulang sesaat setelah desain berhenti berubah (tidak di setiap langkah geser)
      relief.sig = rs; clearTimeout(relief.timer); for (const m of relief.grup) m.visible = false;
      if (!fx.relief.some((r) => r.draft)) relief.timer = setTimeout(() => { bangunRelief(); requestRender(); }, 120);
    }
    designTex.needsUpdate = true; requestRender();
  }
  // Bordir timbul sungguhan: untuk tiap gambar bordir dibuat lapisan tipis yang mengikuti permukaan kain dan diangkat setinggi relief bordir
  // (emblem ±1,5 mm, bordir 3D sampai ±2,3 mm, bordir langsung ±0,5 mm), jadi dari samping bordir menonjol dari kain.
  // Lapisan memakai material & UV kain yang sama, jadi warna, benang dan efek tampil persis sama dengan desain di kain.
  function hapusRelief() { for (const m of relief.grup) { m.parent?.remove(m); m.geometry.dispose(); } relief.grup = []; }
  function segitigaUV(mesh) {                  // UV & kotak batas tiap segitiga, disimpan per geometri
    const g = mesh.geometry; let t = relief.segitiga.get(g); if (t) return t;
    const uv = g.attributes.uv, idx = g.index, n = idx ? idx.count / 3 : uv.count / 3, U = new Float32Array(n * 6), I = new Uint32Array(n * 3);
    for (let i = 0; i < n * 3; i++) { const v = idx ? idx.getX(i) : i; I[i] = v; U[i * 2] = uv.getX(v); U[i * 2 + 1] = uv.getY(v); }
    t = { n, U, I }; relief.segitiga.set(g, t); return t;
  }
  const PRIORITAS = { TutupSaku: 3, Saku: 2, Kerah: 2 };      // UV yang bertumpuk: lapisan paling luar yang dipakai
  function bangunRelief() {
    hapusRelief();
    const k = pxPerCm, N = o.designSize, MMuv = 1 / (S * 10), sumber = meshes.filter((m) => m.userData.outer && FABRIC_PARTS.includes(m.userData.part));
    for (const r of fx.relief) {
      const b = r.bahan, cs = Math.cos((r.rot * Math.PI) / 180), sn = Math.sin((r.rot * Math.PI) / 180), skala = b.sc / r.f;
      const tinggiDi = (X, Y) => {               // X, Y: piksel atlas -> tinggi relief (mm)
        if (r.rect && (X < r.rect[0] * k || Y < r.rect[1] * k || X > (r.rect[0] + r.rect[2]) * k || Y > (r.rect[1] + r.rect[3]) * k)) return 0;
        const dx = X - r.x * k, dy = Y - r.y * k, lx = dx * cs + dy * sn, ly = -dx * sn + dy * cs;
        const bx = (lx + r.w / 2) * skala + b.pad - 0.5, by = (ly + r.h / 2) * skala + b.pad - 0.5;
        if (bx < 0 || by < 0 || bx >= b.W - 1 || by >= b.H - 1) return 0;
        const x0 = bx | 0, y0 = by | 0, fx_ = bx - x0, fy = by - y0, i = y0 * b.W + x0, T = b.tinggi;
        return (T[i] * (1 - fx_) + T[i + 1] * fx_) * (1 - fy) + (T[i + b.W] * (1 - fx_) + T[i + b.W + 1] * fx_) * fy;
      };
      // kotak batas gambar di atlas (UV)
      const ox = -r.w / 2 - b.pad / skala, oy = -r.h / 2 - b.pad / skala, ew = b.W / skala, eh = b.H / skala;
      let u0 = 1, v0 = 1, u1 = 0, v1 = 0;
      for (const [lx, ly] of [[ox, oy], [ox + ew, oy], [ox, oy + eh], [ox + ew, oy + eh]]) {
        const X = r.x * k + lx * cs - ly * sn, Y = r.y * k + lx * sn + ly * cs;
        u0 = Math.min(u0, X / N); u1 = Math.max(u1, X / N); v0 = Math.min(v0, Y / N); v1 = Math.max(v1, Y / N);
      }
      if (r.rect) { u0 = Math.max(u0, r.rect[0] / S); v0 = Math.max(v0, r.rect[1] / S); u1 = Math.min(u1, (r.rect[0] + r.rect[2]) / S); v1 = Math.min(v1, (r.rect[1] + r.rect[3]) / S); }
      if (u1 <= u0 || v1 <= v0) continue;
      const lang = Math.max(0.45 * MMuv, Math.max(u1 - u0, v1 - v0) / 260), nx = Math.ceil((u1 - u0) / lang) + 1, ny = Math.ceil((v1 - v0) / lang) + 1;
      // segitiga sumber yang menyentuh kotak, dikelompokkan per sel (8 × 8 titik kisi)
      const SEL = 8, cx = Math.ceil(nx / SEL), cy = Math.ceil(ny / SEL), sel = Array.from({ length: cx * cy }, () => []);
      sumber.forEach((m, mi) => {
        const t = segitigaUV(m), U = t.U;
        for (let i = 0; i < t.n; i++) {
          const a = i * 6, mu = Math.min(U[a], U[a + 2], U[a + 4]), Mu = Math.max(U[a], U[a + 2], U[a + 4]), mv = Math.min(U[a + 1], U[a + 3], U[a + 5]), Mv = Math.max(U[a + 1], U[a + 3], U[a + 5]);
          if (Mu < u0 || mu > u1 || Mv < v0 || mv > v1) continue;
          const i0 = Math.max(0, Math.floor((mu - u0) / lang / SEL)), i1 = Math.min(cx - 1, Math.floor((Mu - u0) / lang / SEL)), j0 = Math.max(0, Math.floor((mv - v0) / lang / SEL)), j1 = Math.min(cy - 1, Math.floor((Mv - v0) / lang / SEL));
          for (let j = j0; j <= j1; j++) for (let q = i0; q <= i1; q++) sel[j * cx + q].push(mi, i);
        }
      });
      // tiap titik kisi: segitiga yang memuatnya (barisentrik) dan tingginya
      const NP = nx * ny, pem = new Int16Array(NP).fill(-1), tri = new Int32Array(NP), bw = new Float32Array(NP * 3), hh = new Float32Array(NP);
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
        const u = u0 + i * lang, v = v0 + j * lang, p = j * nx + i, hm = tinggiDi(u * N, v * N); hh[p] = hm;
        const L = sel[Math.min(cy - 1, (j / SEL) | 0) * cx + Math.min(cx - 1, (i / SEL) | 0)]; let best = -1;
        for (let q = 0; q < L.length; q += 2) {
          const mi = L[q], ti = L[q + 1], U = segitigaUV(sumber[mi]).U, a = ti * 6;
          const x1 = U[a + 2] - U[a], y1 = U[a + 3] - U[a + 1], x2 = U[a + 4] - U[a], y2 = U[a + 5] - U[a + 1], d = x1 * y2 - x2 * y1; if (Math.abs(d) < 1e-14) continue;
          const px_ = u - U[a], py = v - U[a + 1], l1 = (px_ * y2 - x2 * py) / d, l2 = (x1 * py - px_ * y1) / d, l0 = 1 - l1 - l2;
          if (l0 < -1e-5 || l1 < -1e-5 || l2 < -1e-5) continue;
          const pr = PRIORITAS[sumber[mi].userData.part] || 1; if (best >= 0 && pr <= best) continue;
          best = pr; pem[p] = mi; tri[p] = ti; bw[p * 3] = l0; bw[p * 3 + 1] = l1; bw[p * 3 + 2] = l2;
        }
        if (hm > 0 && pem[p] >= 0 && (shared.uRefOn.value || shared.uRefN.value)) {      // bordir yang tertutup pita reflektif tidak ditimbulkan
          const m = sumber[pem[p]], Pa = m.geometry.attributes.position, I = segitigaUV(m).I, t = tri[p] * 3, P = [0, 0, 0];
          for (let c = 0; c < 3; c++) for (let e = 0; e < 3; e++) P[e] += bw[p * 3 + c] * Pa.getComponent(I[t + c], e);
          if (diPita(m.userData.part, P, u * S, v * S)) hh[p] = 0;
        }
      }
      // satu mesh lapisan per mesh sumber
      sumber.forEach((m, mi) => {
        const g = m.geometry, A = g.attributes, I = segitigaUV(m).I, nomor = new Int32Array(NP).fill(-1), idx = [];
        const nama = Object.keys(A).filter((a) => a !== 'position' && a !== 'normal'), data = { position: [], normal: [] }; for (const a of nama) data[a] = [];
        const titik = (p) => {
          if (nomor[p] >= 0) return nomor[p];
          const t = tri[p] * 3, w = [bw[p * 3], bw[p * 3 + 1], bw[p * 3 + 2]], vs = [I[t], I[t + 1], I[t + 2]], P = [0, 0, 0], Nn = [0, 0, 0];
          for (let c = 0; c < 3; c++) for (let e = 0; e < 3; e++) { P[e] += w[c] * A.position.getComponent(vs[c], e); Nn[e] += w[c] * A.normal.getComponent(vs[c], e); }
          const nl = Math.hypot(...Nn) || 1, angkat = hh[p] * 0.001 + 0.00008;      // +0,08 mm: tepi lapisan tidak berkedip dengan kain di bawahnya
          for (let e = 0; e < 3; e++) { Nn[e] /= nl; data.position.push(P[e] + Nn[e] * angkat); data.normal.push(Nn[e]); }
          // sisi tegak bordir dibungkus benang: di lereng, UV digeser ke arah yang lebih tinggi (sampai ±0,7 mm), jadi sisinya berwarna benang, bukan warna kain
          const i_ = p % nx, j_ = (p / nx) | 0, gx = (hh[p + (i_ < nx - 1 ? 1 : 0)] - hh[p - (i_ > 0 ? 1 : 0)]) / (2 * lang / MMuv), gy = (hh[p + (j_ < ny - 1 ? nx : 0)] - hh[p - (j_ > 0 ? nx : 0)]) / (2 * lang / MMuv);
          const gl = Math.hypot(gx, gy), gs = gl > 1e-4 ? (Math.min(0.7, 0.7 * gl) * MMuv) / gl : 0;
          for (const a of nama) { const at = A[a]; for (let e = 0; e < at.itemSize; e++) { let s_ = 0; for (let c = 0; c < 3; c++) s_ += w[c] * at.getComponent(vs[c], e); if (a === 'uv') s_ += (e ? gy : gx) * gs; data[a].push(s_); } }
          return (nomor[p] = data.position.length / 3 - 1);
        };
        for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
          const p = j * nx + i, q = [p, p + 1, p + nx, p + nx + 1];
          if (q.some((x) => pem[x] !== mi) || Math.max(hh[q[0]], hh[q[1]], hh[q[2]], hh[q[3]]) < 0.03) continue;
          const [a, b_, c, d] = q.map(titik); idx.push(a, c, b_, b_, c, d);
        }
        if (!idx.length) return;
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(data.position, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(data.normal, 3));
        for (const a of nama) geo.setAttribute(a, new THREE.Float32BufferAttribute(data[a], A[a].itemSize));
        geo.setIndex(idx); geo.computeBoundingSphere();
        const lap = new THREE.Mesh(geo, m.material); lap.name = 'BordirTimbul'; lap.receiveShadow = m.receiveShadow; lap.castShadow = false; lap.visible = shared.uDesignOn.value > 0.5;
        m.add(lap); relief.grup.push(lap);
      });
    }
  }
  // Kosongkan kanvas desain beserta efek tekniknya. Panggil sebelum menggambar ulang semua layer dengan drawLayer().
  function clearDesign() { designCtx.clearRect(0, 0, o.designSize, o.designSize); fx.ops = []; fx.n = 0; fx.sig = ''; fx.relief = []; }
  // Gambar satu layer (gambar / kanvas teks) ke kanvas desain, lengkap dengan efek tekniknya.
  //   opt: { x, y, w, h (cm; h boleh kosong = ikut bentuk gambar), rot (derajat), pola (nama pola = batas potong),
  //          technique: salah satu kunci TECHNIQUES (kosong = gambar biasa tanpa efek),
  //          colors: [{ hex, stitch: 'arsir' | 'tarik' | 'kontur', angle: derajat, raised: bool, thread: hex }]  — untuk bordir, satu baris per warna gambar (lihat analyzeColors),
  //          threadSize: 'halus' | 'sedang' (bawaan) | 'tebal' — tebal helai benang bordir (lihat THREAD_SIZES),
  //          patch: { cloth: hex, border: hex, marginMm, borderMm }  — untuk bordir_tempel,
  //          draft: true selama ukuran sedang digeser (efek lama direntang; gambar ulang tanpa draft saat selesai) }
  // Mengembalikan true bila efek terpasang; false bila gambar digambar biasa.
  let fxNomor = 0;
  function drawLayer(src, opt = {}) {
    const [sw, sh] = srcSize(src), k = pxPerCm, w = (opt.w || 8) * k, h = opt.h ? opt.h * k : (w * sh) / sw, rot = +opt.rot || 0;
    const rect = opt.pola && info.pola[opt.pola] ? info.pola[opt.pola].rect_cm : null;
    const pasang = (ctx, gambar) => {
      ctx.save();
      if (rect) { ctx.beginPath(); ctx.rect(rect[0] * k, rect[1] * k, rect[2] * k, rect[3] * k); ctx.clip(); }
      ctx.translate((opt.x || 0) * k, (opt.y || 0) * k); ctx.rotate((rot * Math.PI) / 180); gambar(ctx); ctx.restore();
    };
    let bahan = null, f = 1;
    if (opt.technique && TECHNIQUES[opt.technique]) {
      const tek = opt.technique, bordir = tek !== 'sablon_dtf' && tek !== 'sablon_plastisol';
      let simpan = fx.cache.get(src);
      const warnaAuto = bordir && !(opt.colors && opt.colors.length) ? simpan?.warnaAuto || analyzeColors(src) : simpan?.warnaAuto;      // daftar warna tidak diberikan: ambil sendiri dari gambar
      if (bordir && !(opt.colors && opt.colors.length)) opt = { ...opt, colors: warnaAuto.length ? warnaAuto : [{ hex: '#000000' }] };
      const warna = bordir ? opt.colors.map((c) => ({ stitch: 'arsir', angle: 45, ...c })) : [], P = { cloth: '#17181a', border: '#c9a227', marginMm: 4, borderMm: 2.4, ...(opt.patch || {}) };
      const tebal = ukuranBenang(opt.threadSize);
      const berat = { technique: tek, hexes: warna.map((c) => c.hex), raised: warna.map((c) => !!(c.raised ?? tek === 'bordir_3d')), marginMm: +P.marginMm, borderMm: +P.borderMm };
      const kunci = JSON.stringify([Math.round(w), Math.round(h), berat]), kunciDraf = JSON.stringify(berat);
      const draf = opt.draft && simpan?.bahan && simpan.kunciDraf === kunciDraf && Math.abs(h / w - simpan.rasio) < 0.01;      // selama ukuran digeser: rentang bahan lama (cepat)
      if (!draf && (!simpan || simpan.kunci !== kunci)) {
        const baru = { kunci, kunciDraf, rasio: h / w, id: ++fxNomor, warnaAuto, bahan: null };
        try { baru.bahan = buatBahanFx(src, w, h, { pxPerMm: k / 10, ...berat }); } catch (e) { console.warn('alma3d: efek teknik dilewati untuk gambar ini', e); }
        fx.cache.set(src, simpan = baru);
      }
      bahan = simpan.bahan;
      if (bahan) {
        bahan.atur({ stitches: warna.map((c) => c.stitch), angles: warna.map((c) => +c.angle || 0), threads: warna.map((c) => c.thread || c.hex), cloth: P.cloth, border: P.border, rot, size: tebal });
        f = w / bahan.wPx; fx.n++; fx.sig += `${simpan.id}.${bahan.versi}:${opt.x},${opt.y},${Math.round(w)},${opt.pola || ''};`;
        if (bahan.tinggi && bahan.tinggiMaks > 0.05) fx.relief.push({ bahan, x: +opt.x || 0, y: +opt.y || 0, w, h, rot, f, rect, draft: !!opt.draft });
      }
    }
    if (!bahan) { pasang(designCtx, (c) => { c.imageSmoothingQuality = 'high'; c.drawImage(src, -w / 2, -h / 2, w, h); });      // 'high': gambar besar yang diperkecil tidak jadi bintik-bintik
    fx.sig += `-:${opt.x},${opt.y},${Math.round(w)},${Math.round(h)},${rot};`; }
    const tempel = (c, kanvas) => c.drawImage(kanvas, -w / 2 - (bahan.pad / bahan.sc) * f, -h / 2 - (bahan.pad / bahan.sc) * f, (bahan.W / bahan.sc) * f, (bahan.H / bahan.sc) * f);
    if (bahan) pasang(designCtx, (c) => { c.imageSmoothingQuality = 'high'; if (bahan.warnaKanvas) tempel(c, bahan.warnaKanvas); else c.drawImage(src, -w / 2, -h / 2, w, h); });
    fx.ops.push(bahan
      ? (a, b) => {
        pasang(a, (c) => tempel(c, bahan.A)); pasang(b, (c) => tempel(c, bahan.B));
        b.globalCompositeOperation = 'lighter'; pasang(b, (c) => tempel(c, bahan.S)); b.globalCompositeOperation = 'source-over';      // bayangan sekitar: hanya menambah kanal biru
      }
      : (a, b) => pasang(b, (c) => {                                  // gambar biasa menutup efek layer di bawahnya
        if ('filter' in c) { c.filter = 'brightness(0)'; c.drawImage(src, -w / 2, -h / 2, w, h); c.filter = 'none'; } else { c.fillStyle = '#000'; c.fillRect(-w / 2, -h / 2, w, h); }
      }));
    return !!bahan;
  }
  function panelAt(xCm, yCm) {
    for (const [id, p] of Object.entries(info.pola)) {
      const [x, y, w, h] = p.rect_cm;
      if (xCm >= x && xCm <= x + w && yCm >= y && yCm <= y + h) return id;
    }
    return null;
  }
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  // titik kain di bawah kursor; pada saku hasilnya memuat saku (id) & cermin (sisi pasangannya). { badan: true } = tembus saku, langsung ke badan
  function pick(clientX, clientY, { badan = false } = {}) {
    const r = renderer.domElement.getBoundingClientRect();
    ndc.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects(badan ? meshes.filter((m) => m.userData.saku == null) : meshes, false).find((h) => h.uv && (h.object.userData.saku != null || (h.object.userData.outer && h.object.userData.part !== 'Kancing')));
    if (!hit) return null;
    const xCm = hit.uv.x * S, yCm = hit.uv.y * S;
    const part = hit.object.userData.part, pola = panelAt(xCm, yCm), gs = part === 'Badan' ? getSeam(pola) : null;
    return { u: hit.uv.x, v: hit.uv.y, xCm, yCm, part, colorPart: gs && gs.on && yCm < gs.yCm ? gs.part : part, pola, point: hit.point, saku: hit.object.userData.saku ?? null, cermin: !!hit.object.userData.cermin };      // colorPart: bagian warna di titik itu (badan atas bila di atas garis jahitan)
  }
  function screenshot({ scale = 2, type = 'image/png' } = {}) {
    const w = container.clientWidth, h = container.clientHeight, pr = renderer.getPixelRatio();
    renderer.setPixelRatio(Math.min(4, pr * scale)); renderer.setSize(w, h, false);
    syncLights(); renderer.render(scene, camera);
    const data = renderer.domElement.toDataURL(type);
    renderer.setPixelRatio(pr); renderer.setSize(w, h, false); requestRender();
    return data;
  }
  function dispose() {
    goyang?.lepas(); goyang = null;
    renderer.setAnimationLoop(null); ro.disconnect(); controls.dispose();
    scene.traverse((c) => { if (c.isMesh) c.geometry.dispose(); });
    for (const m of Object.values(mats)) { m.luar.dispose(); m.dalam?.dispose(); } for (const m of bahanSaku.values()) m.dispose();
    [garisBadan.tex, garisSaku.tex, bayangTex, stitchN, seamN, weaveN, weaveInN, grainTex, designTex, fx.texA, fx.texB, labelTex, scene.environment].forEach((t) => t?.dispose());
    labelMesh?.material.dispose(); btnHole.dispose(); mkSkin.dispose(); mkSteel.dispose();
    pmrem.dispose(); renderer.dispose(); renderer.domElement.remove();
  }

  const diPita = () => false;      // jas: tanpa pita reflektif (bordir timbul selalu dibangun)

  await aturGantung(info);
  setSaku(o.saku);

  const api = {
    get info() { return info; }, PARTS, FABRIC_PARTS, renderer, scene, camera, controls, model,
    designCanvas, designCtx, get maskImage() { return maskImg; }, pxPerCm, cmToPx: (cm) => cm * pxPerCm,
    setPartColor, setFabricColor, getColors, setBis, getBis, _bis: bisGeo, getSaku, setSaku, tambahSaku, ubahSaku, geserSaku, hapusSaku, letakSaku, ukuranSaku, kelompokSaku, getAreaCetak, updateDesign, clearDesign, drawLayer, analyzeColors, TECHNIQUES, STITCHES, THREAD_SIZES, pick, panelAt, setView, setViewNow, setDragMode, getDragMode: () => dragMode, screenshot, requestRender, dispose,
    setDesignVisible(on) { shared.uDesignOn.value = on ? 1 : 0; for (const m of relief.grup) m.visible = !!on; requestRender(); },
    setWeaveStrength(v) { shared.uDetailScale.value.set(v, -v); requestRender(); },                    // anyaman kain saat didekati
    setFabricGrain(v) { shared.uGrain.value = Math.max(0, Math.min(2, +v || 0)); requestRender(); },   // serat kain dari jarak biasa
    lights: { key, rim, rig },                             // untuk penyetelan lanjut (mis. pdh.lights.key.intensity)
    setLabelLogo,                                          // async: URL / kanvas / gambar 5:6 untuk label leher; null = label polos
    get label() { return labelMesh; },                     // mesh label (null kalau alma.json tidak punya "label")
  };
  {                                                        // logo label bawaan (dari alma.json / opsi)
    const src = o.labelLogo === 'auto' ? info.label?.logo : o.labelLogo;
    if (src) await setLabelLogo(src).catch((e) => console.warn('alma3d: logo label tidak termuat', e));
  }
  await renderer.compileAsync(scene, camera);      // semua bahan disiapkan bersamaan di latar, bukan satu per satu saat gambar pertama
  siap = true; bisSiapkanNanti();
  return api;
}
