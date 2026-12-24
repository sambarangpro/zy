// pdh3d.js — penampil PDH (kemeja seragam; lengan panjang, pendek, atau panjang digulung) 3D yang realistis untuk studio desain.
// Butuh three.js r163 ke atas (diuji dengan r187). Tidak bergantung pada React/Vue.
// Cara pakainya sama dengan kaos3d.js, alma3d.js dan rompi3d.js, jadi komponen penampil di situs bisa dipakai untuk semuanya.
//
//   const pdh = await createPDH3D(document.getElementById('viewer'), { baseUrl: '/models/pdh/' });
//   pdh.setFabricColor('#b9a888');         // semua bagian kain sekaligus
//   pdh.setPartColor('Kerah', '#1f2a44');  // atau per bagian (lihat PARTS)
//   pdh.setKain('ripstop');                // jenis kain seluruh PDH: 'drill' (bawaan) | 'ripstop' (kotak-kotak 0,5 cm); daftarnya di pdh.kainPilihan
//   pdh.tambahSaku({ jenis: 'kargo', sudut: 'bulat' });   // jenis saku ada di info.saku.jenis; bisa ditaruh di mana saja di depan, belakang & lengan. setSaku([]) = tanpa saku, setSaku(null) = dua saku dada bawaan
//   pdh.ubahSaku(id, { lebar: 14, tinggi: 17, sudut: 'siku', kunci: 'perekat', warna: { tutup: '#1f2a44' } }); pdh.geserSaku(id, { pola: 'depan', x: 40, y: 62 }); pdh.hapusSaku(id);
//   pdh.setBis({ on: true, placements: { dada: true, lengan: true }, widthCm: 2.5, color: '#2f3340' });   // bis kain timbul; setReflective(...) = pita reflektif, letaknya sama
//   const ctx = pdh.designCtx;             // gambar desain di kanvas atlas (lihat pdh.info.pola)
//   ...; pdh.updateDesign();
//   // atau, dengan efek teknik sablon / bordir (lihat TECHNIQUES, STITCHES):
//   pdh.clearDesign(); pdh.drawLayer(gambar, { x, y, w, pola: 'depan', technique: 'bordir', colors: [...] }); pdh.updateDesign();
//   await pdh.setLabelLogo('tekstur/label_logo.png');   // label brand di dalam leher belakang (bawaan: logo dari pdh.json)
//   await pdh.setSleeve('gulung');         // pilihan lengan (lihat pdh.SLEEVES): 'panjang' | 'pendek' | 'gulung'; sesudahnya pakai pdh.info yang baru
//   await pdh.setKerah('shanghai'); await pdh.setTinggiKerah(3);      // pilihan kerah (lihat pdh.kerahPilihan): 'kemeja' | 'shanghai' (tinggi 2 sampai 3 cm)
//   pdh.setLidahBahu(false);                      // lidah bahu dilepas bersama kancingnya (bawaan: terpasang); true = dipasang lagi
//   pdh.setLidahPunggung({ sisi: 'kanan' });      // lidah kain kecil di punggung, seperti lidah bahu: 'tanpa' (bawaan) | 'kiri' | 'kanan' | 'keduanya'; arah, letak, ukuran dan pengunci bisa diatur
//   pdh.setVentilasi({ jenis: 'utuh', utuh: { y: 24 } });      // ventilasi punggung: 'tanpa' (bawaan) | 'utuh' (mendatar, 1 lubang) | 'lurus' (2 lubang) | 'lancip' | 'tegak' (kiri & kanan)
//
// Kanvas desain memakai tata letak pola di pdh.json: 150×150 cm, x ke kanan, y ke bawah. Kiri/kanan = sisi pemakai.

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buatGantungan } from './gantungan.js';
import { pasangGoyang } from './goyang.js';

export const PARTS = ['Badan', 'LenganKanan', 'LenganKiri', 'TaliLengan', 'Kerah', 'Manset', 'Saku', 'TutupSaku', 'LidahBahu', 'LidahPunggung', 'Kancing', 'Ritsleting', 'Kepala'];      // TaliLengan = tali pengait lengan yang digulung; LidahPunggung = lidah kecil di punggung (setLidahPunggung); Ritsleting = pita & gigi ritsleting saku; Kepala = logam saku (kepala ritsleting, kancing besi)
export const FABRIC_PARTS = ['Badan', 'LenganKanan', 'LenganKiri', 'TaliLengan', 'Kerah', 'Manset', 'Saku', 'TutupSaku', 'LidahBahu', 'LidahPunggung'];      // semua kain (setFabricColor)
const KAIN_SAKU = ['Saku', 'TutupSaku', 'LidahPunggung'], IKUT = { TaliLengan: 'LenganKiri', Ritsleting: 'Badan', LidahPunggung: 'LidahBahu' };      // IKUT: warnanya mengikuti bagian lain sampai diberi warna sendiri (setPartColor(bagian, null) = ikut lagi)
// Pita reflektif (scotchlite) yang dijahit melingkar / melintang, dengan tepi kain stabilo di atas dan/atau bawahnya (lihat setReflective). Letaknya juga dipakai bis kain (lihat setBis).
export const REFLECTIVE = {
  placements: [
    { id: 'dada', nama: 'Melingkar dada (di bawah saku)' },
    { id: 'pinggang', nama: 'Melingkar pinggang' },
    { id: 'lengan', nama: 'Melingkar lengan' },
    { id: 'bahu', nama: 'Melintang bahu' },
  ],
  widthCm: { min: 1, max: 5, step: 0.5 },                       // lebar pita reflektif
  edgePositions: [{ id: 'tanpa', nama: 'Tanpa' }, { id: 'atas', nama: 'Atas saja' }, { id: 'bawah', nama: 'Bawah saja' }, { id: 'keduanya', nama: 'Atas & bawah' }],
  edgeColors: [{ id: 'oranye', nama: 'Oranye stabilo', hex: '#ff5a14' }, { id: 'hijau', nama: 'Hijau stabilo', hex: '#a6ff1c' }],
  edgeWidthCm: { min: 0, max: 3, step: 0.5 },                   // lebar tepi stabilo (0 = tidak tampil)
  orientations: [{ id: 'mendatar', nama: 'Mendatar' }, { id: 'tegak', nama: 'Tegak' }],     // arah pita potongan (pieces)
  lengthCm: { min: 1, max: null, step: 0.5 },                   // panjang pita potongan: tanpa batas atas (pita terpotong sendiri di batas polanya)
  maxPieces: 16,
};
const BERSISI_DALAM = ['Badan', 'LenganKanan', 'LenganKiri'];      // bagian yang punya material sisi dalam

// ---------- kain ripstop ----------
// Ubin anyaman kotak-kotak, dibuat sekali saat pertama dipakai: anyaman polos dari benang tipis, dan tiap `kotak` mm satu benang tebal yang timbul, ke dua arah.
//   R, G = kemiringan permukaan (+Y = atas gambar; Z dihitung dari keduanya)   B = punggung benang tebal   A = alur gelap di sisinya & sela antarbenang
// Benang tegak (lusi) lebih menonjol dengan alur gelap di satu sisi, benang mendatar (pakan) lebih tipis, persilangannya paling terang: seperti kain aslinya.
function buatTenunKotak(kotak, n, seed = 20261223) {
  const K = n / 128, T = kotak * K, mm = T / n, TAU = 2 * Math.PI, N = n * n, F = (k) => new Float32Array(k); let s = seed >>> 0; const acak = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296), gauss = (q, l) => Math.exp(-((q / l) ** 2));
  // satu arah: tiap piksel melintang = benang ke berapa (i), tebal atau tipis, dan penampangnya; t[benang * n + piksel] = tebal-tipis di sepanjang benang (rata-rata 0)
  const arah = (tipis, lebar, hTebal, hTipis, alas, kanan, kiri) => {
    const m = tipis + 1, w = (kotak - lebar) / tipis, o = { i: new Int32Array(n), besar: F(n), h: F(n), alas: F(n), g: F(n), ayun: F(n), alur: F(n), t: F(m * K * n) };
    for (let p = 0; p < n; p++) {
      const x = (p + 0.5) * mm, k = Math.floor(x / kotak + 0.5), q = x - k * kotak, besar = Math.abs(q) <= lebar / 2; let d, i = (k % K) * m;
      if (besar) d = q / (lebar / 2); else { const a = (q < 0 ? q + kotak : q) - lebar / 2, b = Math.min(tipis - 1, Math.floor(a / w)); i = (((q < 0 ? k - 1 : k) + K) % K) * m + 1 + b; d = ((a - b * w) / w) * 2 - 1; }
      const c = 0.5 + 0.5 * Math.cos(Math.PI * d); o.i[p] = i; o.besar[p] = besar ? 1 : 0; o.h[p] = (besar ? hTebal : hTipis) * c; o.alas[p] = besar ? alas : 0; o.g[p] = besar ? Math.pow(c, 1.3) : 0; o.ayun[p] = 0.03 * Math.cos((Math.PI / 2) * d);
      o.alur[p] = q > 0 ? kanan * gauss(q - lebar / 2 - 0.05, 0.13) : kiri * gauss(q + lebar / 2 + 0.05, 0.11);
    }
    for (let b = 0; b < m * K; b++) {          // jumlah tiga gelombang, dihitung dengan rotasi (tanpa cos per piksel)
      const r = (acak() - 0.5) * 1.2, t = o.t.subarray(b * n, b * n + n).fill(r);
      for (const [c0, c1, a] of [[1, 3, 0.5], [4, 6, 0.45], [12, 14, 0.45]]) { const c = c0 + Math.floor(acak() * c1), f = acak() * TAU, ca = Math.cos((TAU * c) / n), sa = Math.sin((TAU * c) / n); let x = a * Math.cos(f), y = a * Math.sin(f); for (let p = 0; p < n; p++) { t[p] += x; const z = x * ca - y * sa; y = x * sa + y * ca; x = z; } }
    }
    return o;
  };
  const bintik = F(4096); for (let i = 0; i < 4096; i++) bintik[i] = acak() - 0.5;      // acak per tusukan benang
  const U = arah(13, 0.4, 0.13, 0.065, 0.05, 1, 0.3), V = arah(11, 0.4, 0.1, 0.06, 0.03, 0.62, 0.15), H = F(N), px = new Uint8Array(4 * N), { i: ui, besar: ub, h: uh, alas: ua, g: ug, ayun: uy, alur: ur, t: ut } = U, vt = V.t; let rb = 0, ra = 0;
  for (let y = 0; y < n; y++) {
    const tv = V.i[y] * n, ganjil = V.i[y] & 1, vb = V.besar[y], vh = V.h[y], va = V.alas[y], vg = V.g[y], vy = V.ayun[y], vr = V.alur[y];
    for (let x = 0, p = y * n; x < n; x++, p++) {
      const i = ui[x], nu = ut[i * n + y], nv = vt[tv + x], sisi = (i & 1) === ganjil ? 1 : -1, b = bintik[(i * 61 + V.i[y] * 17) & 4095];      // sisi 1: benang tegak lewat di atas
      const hu = uh[x] * (1 + 0.1 * nu) + sisi * vy + ua[x] + 0.01, hv = vh * (1 + 0.1 * nv) - sisi * uy[x] + va, h = (hu > hv ? hu : hv) + 0.045 * b; H[p] = h;
      let B = 0; if (ub[x] > 0) B = ug[x] * (hu >= hv ? 0.95 : 0.5) * (1 + 0.35 * nu + 0.5 * b); if (vb > 0) { const q = vg * (hv > hu ? 0.9 : 0.35) * (1 + 0.4 * nv + 0.5 * b); if (q > B) B = q; if (ub[x] > 0) B += 0.25 * ug[x] * vg; }
      let A = ur[x] * (1 + 0.18 * nu); if (vr > A) A = vr; if (h < 0.07) A += 0.5 * (1 - h / 0.07); A += 0.55 * (b + 0.5) - 0.03 * nu; if (A < 0) A = 0; if (B > 1) B = 1; if (A > 1) A = 1;
      px[4 * p + 2] = B * 255 + 0.5; px[4 * p + 3] = A * 255 + 0.5; rb += B; ra += A;
    }
  }
  const k = 0.5 / mm, akhir = n - 1;
  for (let y = 0; y < n; y++) {
    const atas = (y ? y - 1 : akhir) * n, bawah = (y < akhir ? y + 1 : 0) * n, c = y * n;
    for (let x = 0; x < n; x++) { const sx = (H[c + (x < akhir ? x + 1 : 0)] - H[c + (x ? x - 1 : akhir)]) * k, sy = (H[bawah + x] - H[atas + x]) * k, l = 127.5 / Math.sqrt(sx * sx + sy * sy + 1), q = 4 * (c + x); px[q] = 128 - sx * l; px[q + 1] = 128 + sy * l; }
  }
  return { px, n, ubinMm: T, rata: [rb / N, ra / N] };
}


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
  depan: [0, 0.1, 1], belakang: [0, 0.1, -1], kiri: [1, 0.1, 0.16], kanan: [-1, 0.1, 0.16],   // lengan panjang jatuh hampir tegak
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
    .replace('#include <common>', '#include <common>\n#ifdef PDH_SAKU\n\tvarying vec2 vJahit; attribute vec4 rekat; varying vec4 vRekat;\n#endif')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\n#ifdef PDH_SAKU\n\tvJahit = uv1; vRekat = rekat;\n#endif');
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>
uniform sampler2D uDesign; uniform float uDesignOn; uniform float uBagian; uniform float uFxMm;	// uBagian: 1 = badan (garis jahitan mendatar), 0 = kain lain: satu shader untuk semua kain luar
uniform sampler2D uDetailMap; uniform float uDetailRepeat; uniform vec2 uDetailScale;
uniform float uKain; uniform vec2 uKainRata; uniform vec2 uKainGeser; vec4 kTenun = vec4( 0.5, 0.5, 1.0, 1.0 ); float kTutupKain = 0.0;	// uKain: 0 = drill, 1 = ripstop; uKainGeser: mm, tiap bagian dipotong dari tempat lain di kainnya
	// kain ripstop: warna c dengan benang tebal (t.b) dan alur gelapnya (t.a); rata-ratanya tetap c. Seperti kain aslinya, garisnya tampak lebih terang di warna gelap & sedang (g = 1), lebih gelap di warna terang.
	// jauh (0..1) = dilihat dari jarak biasa: garisnya diperkuat supaya kotaknya tetap terbaca, dan di warna gelap & sedang alurnya dilemahkan supaya tidak meniadakan benang di sebelahnya
	vec3 kotakKain( vec3 c, vec4 t, vec2 rata, float jauh ) {
		float l = dot( c, vec3( 0.2126, 0.7152, 0.0722 ) ), g = 1.0 - smoothstep( 0.31, 0.34, l );
		vec3 terang = mix( c * 0.06, c * mix( 0.8, 0.5, smoothstep( 0.02, 0.2, l ) ) + 0.02, g ) * ( 1.0 + mix( 0.9, 1.7, g * smoothstep( 0.03, 0.12, l ) ) * jauh );
		vec3 gelap = c * ( mix( 0.6, 0.34, smoothstep( 0.25, 0.7, l ) ) * ( 1.0 + 0.9 * jauh ) * ( 1.0 - 0.8 * jauh * g ) );
		return c + terang * ( t.b - rata.x ) - gelap * ( t.a - rata.y );
	}
uniform float uInkFlatten; uniform float uInkRoughness; uniform float uAOStrength; uniform float uAODirect; uniform float uBounce;
uniform sampler2D uGrainMap; uniform vec2 uGrainRep; uniform float uGrain; uniform float uGrainBump; uniform float uFiberFloor;
float inkA = 0.0;
float kGrain = 0.0; vec2 kGrainN = vec2( 0.0 );
#ifdef PDH_DESIGN
	// teknik cetak (sablon / bordir). uFxA: rg = lereng relief, b = jarak ke tepi warna (0..8 mm). uFxB: r = arah benang, g = jenis, b = benih
	uniform sampler2D uFxA; uniform sampler2D uFxB; uniform float uFxOn;
	float fxK = 0.0, fxFlat = 0.0, fxRough = 0.6, fxSpec = 0.0, fxAniso = 0.0, fxThread = 0.0, fxAO = 0.0;
	vec2 fxN = vec2( 0.0 ), fxDir = vec2( 1.0, 0.0 );
	// acak tanpa sin(): sin() dari angka besar di GPU iPad/HP menghasilkan pola garis-garis (Hoskins, hash without sine)
	float fxHash( float p ) { p = fract( p * 0.1031 ); p *= p + 33.33; p *= p + p; return fract( p ); }
#endif
#ifdef PDH_SAKU
	#define DESAIN_ON ( uDesignOn * vColor.g )	// sisi dalam saku & sisi lipat tidak menerima desain
	varying vec2 vJahit; varying vec4 vRekat;	// vJahit: koordinat ubin pustaka saku. vRekat: jahitan perekat di tutup saku (mm): pusat di ubin, setengah lebar kotak, setengah tinggi + 64 x jarak kotak dari tengah tutup (per 0,25 mm)
#else
	#define DESAIN_ON uDesignOn
#endif
#ifdef PDH_GARIS
	uniform sampler2D uBayang;	// bayangan sentuh di kain sekitar saku (kanvas pola)
#endif
#if defined( PDH_GARIS ) || defined( PDH_SAKU )
	uniform highp sampler2D uGaris;	// rg = (jarak, posisi) mm ke garis jahitan saku terdekat; badan & lengan: di pola, saku: di ubin pustaka saku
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
#ifdef PDH_YOKE
	// garis jahitan mendatar di dada / punggung: x = aktif (2 = menyatu dengan tepi ventilasi), y = v garis, z..w = batas u pola
	uniform vec4 uYokeF; uniform vec4 uYokeB; uniform vec3 uYokeColF; uniform vec3 uYokeColB; uniform float uYokeVMax;
	uniform sampler2D uSeamMap; uniform vec2 uSeamRep;
	float kTop = 0.0; float kSeam = 0.0; vec3 kTopCol = vec3( 1.0 ); vec2 kSeamUv = vec2( 0.0 );
#endif`)
    .replace('#include <map_fragment>', `#include <map_fragment>
#if defined( PDH_YOKE ) && defined( USE_NORMALMAP )
	{	// bagian badan di atas garis jahitan memakai warnanya sendiri
		vec2 yu = vNormalMapUv * PDH_UVK;
		float aw = max( fwidth( yu.y ), 1e-6 ) * 0.75, inV = step( yu.y, uYokeVMax );
		float mF = uBagian * uYokeF.x * inV * step( uYokeF.z, yu.x ) * step( yu.x, uYokeF.w );
		float mB = uBagian * min( uYokeB.x, 1.0 ) * inV * step( uYokeB.z, yu.x ) * step( yu.x, uYokeB.w );
		float dG = mix( yu.y - uYokeB.y, yu.y - uYokeF.y, step( 0.5, mF ) );
	#if defined( PDH_DESIGN ) && defined( USE_COLOR_ALPHA )
		if ( uYokeB.x > 1.5 && mB > 0.5 ) dG = vColor.a > 0.5 ? 1.0 : - 1.0;	// garis jahitan menyatu dengan ventilasi: batas warnanya tepat di tepi kain yang terangkat (alpha 0 = kain di atas tepi), tanpa relief jahitan sendiri
	#endif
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
#endif
#ifdef USE_NORMALMAP
	vec2 kainMm = vNormalMapUv * PDH_UVK * uFxMm; float kainPx = max( length( dFdx( kainMm ) ), length( dFdy( kainMm ) ) );	// mm per titik layar; turunan layar selalu dihitung di luar if (GPU iPad)
	kTenun = texture2D( uDetailMap, ( vNormalMapUv * PDH_UVK + uKainGeser * uKain / uFxMm ) * uDetailRepeat );
	#ifdef PDH_DESIGN
		kTutupKain = max( uInkFlatten * inkA, fxFlat * fxK * ( 1.0 - 0.3 * uKain * ( 1.0 - fxThread ) ) );	// tertutup tinta atau benang; kotak ripstop masih membayang di balik sablon
	#endif
	diffuseColor.rgb += ( kotakKain( diffuseColor.rgb, kTenun, uKainRata, smoothstep( 0.3, 1.2, kainPx ) ) - diffuseColor.rgb ) * ( uKain * ( 1.0 - kTutupKain ) );
#endif
#if ( defined( PDH_GARIS ) || defined( PDH_SAKU ) ) && defined( USE_NORMALMAP )
	{	// benang jahitan saku: tiap setik 2,6 mm digambar tajam (tinggi, kemiringan, bayangan) dari jarak ke garis jahitan
		vec2 pj = vNormalMapUv * uFxMm, jx = dFdx( pj ), jy = dFdy( pj ), dsG; float ujung = 1.0;
	#ifdef PDH_SAKU
		vec2 jv = vJahit * uFxMm, jex = vec2( dFdx( jv.x ), dFdy( jv.x ) ), jsx = vec2( dFdx( jv.y ), dFdy( jv.y ) );
		float jdet = jx.x * jy.y - jx.y * jy.x; jdet = abs( jdet ) > 1e-12 ? jdet : 1e-12;
		vec2 gx = vec2( jy.y * jex.x - jx.y * jex.y, jx.x * jex.y - jy.x * jex.x ) / jdet, gy = vec2( jy.y * jsx.x - jx.y * jsx.y, jx.x * jsx.y - jy.x * jsx.x ) / jdet;      // arah garis: ubin -> pola
		vec4 g = garisJahit( vJahit, dsG ); float e = g.x, st = g.y; vec2 ge = gx * g.z + gy * g.w, gs = gx * dsG.x + gy * dsG.y;
	#else
		vec4 g = garisJahit( vNormalMapUv, dsG ); float e = g.x, st = g.y; vec2 ge = g.zw, gs = dsG;
		if ( st < - 500.0 ) { st += 1000.0; ujung = clamp( 1.0 + st / 1.2, 0.0, 1.0 ); }	// jahitan tepi ventilasi: posisi dari ujung terdekat, negatif = sesudah ujungnya
	#endif
		float fj = max( length( jx ), length( jy ) );      // mm per piksel layar
	#ifdef PDH_SAKU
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
			float ph = ujung < 1.0 ? st - 1.65 : ( fract( st / 3.3 ) - 0.5 ) * 3.3, lx = max( abs( ph ) - 0.98, 0.0 ), d = length( vec2( lx, e ) ), R = 0.34, t = 1.0 - d * d / ( R * R );
			float dekat = 1.0 - smoothstep( 0.22, 0.62, fj ), aa = clamp( fj, 0.04, 0.4 );
			float benang = ( 1.0 - smoothstep( R - 0.5 * aa, R + 0.5 * aa, d ) ) * dekat;
			float dh = - 0.30 * d / ( R * R * sqrt( max( t, 0.12 ) ) ) * benang;                                       // punggung benang membulat
			float lekuk = 0.26 * exp( - e * e / 1.7 ) * ( 1.0 - benang ), dl = 2.0 * e / 1.7 * lekuk;                    // kain tertarik turun di sepanjang jahitan
			vec2 nj = ( ge * e + gs * lx * sign( ph ) ) / max( d, 1e-3 ) * dh + ge * dl;
			float kj = ( 1.0 - fxK ) * ujung;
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
#endif`)
    .replace('#include <color_fragment>', '')
    .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
	roughnessFactor = mix( roughnessFactor, uInkRoughness, inkA );
#ifdef PDH_DESIGN
	roughnessFactor = mix( roughnessFactor, fxRough, fxK );
#endif`)
    .replace('#include <normal_fragment_maps>', `
#if defined( USE_NORMALMAP_TANGENTSPACE )
	vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;
	mapN.xy *= normalScale;
	#ifdef PDH_DETAIL
		vec3 kn = kTenun.xyz * 2.0 - 1.0; kn.z = mix( kn.z, sqrt( max( 1.0 - dot( kn.xy, kn.xy ), 0.05 ) ), uKain );
		kn.xy *= uDetailScale * ( 1.0 - kTutupKain );
		mapN = normalize( vec3( mapN.xy + kn.xy, mapN.z * kn.z ) );
	#endif
	#ifdef PDH_KOTAK
		if ( uKain > 0.5 ) { vec2 kd = kTenun.xy * 2.0 - 1.0; mapN = vec3( kd * normalScale, sqrt( max( 1.0 - dot( kd, kd ), 0.05 ) ) ); }	// sisi dalam: anyaman ripstop yang sama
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
		material.sheenColor = mix( material.sheenColor, diffuseColor.rgb * 0.5 + 0.045, fxThread * fxK );      // benang: kilap lembut selebar permukaan (seperti satin), mengikuti warna benang
	#endif
#endif
#ifdef PDH_DESIGN
	material.specularColor = mix( material.specularColor, vec3( mix( 0.045, 0.028, fxThread ) ), fxSpec * fxK );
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
#endif`)
    .replace('#include <aomap_fragment>', `#include <aomap_fragment>
	{	// cahaya pantul dari kain di bawahnya: permukaan yang menghadap ke bawah (sisi bawah lidah bahu, tutup saku, ujung kerah) tidak gelap total
		vec3 nW = inverseTransformDirection( normal, viewMatrix );
		reflectedLight.indirectDiffuse += material.diffuseColor * uBounce * smoothstep( 0.1, 0.9, - nW.y );
	}
#if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA )
	float aoV = vColor.r;
#ifdef PDH_GARIS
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

export async function createPDH3D(container, options = {}) {
  const o = {
    baseUrl: './',
    draco: true,                         // pakai pdh_draco.glb — butuh dekoder Draco
    dracoDecoderPath: 'https://www.gstatic.com/draco/versioned/decoders/1.5.7/',
    quality: 'auto',                     // 'auto' | '2k' | '4k'
    designSize: 2048,                    // resolusi kanvas desain (2048 = ±13,7 px/cm)
    shadows: 'auto',
    pan: true,                           // kanvas bisa digeser (klik kanan/Shift + seret, dua jari di HP, atau setDragMode('geser'))
    backSeam: false,                     // true = tampilkan garis jahitan mendatar di punggung (sama dengan seams.belakang.on)
    seams: {},                           // { depan: { on, heightCm, color }, belakang: { on, heightCm, color } } — garis jahitan mendatar + warna bagian atas
    colors: {},                          // { Badan: '#ffffff', Kerah: '#1f2a44', Kancing: '#f1efe9', ... }
    weaveStrength: 0.5, aoStrength: 0.85,
    fabricGrain: 0.5,                    // 0..2: serat kain yang terlihat dari jarak biasa (belang halus & garis benang); 0 = polos
    mannequin: false,                    // tampilkan manekin (manekin_pdh.glb, file terpisah) sejak awal
    mannequinParts: {},                  // { badan: true, kepala: true, tiang: true }
    labelLogo: 'auto',                   // logo di label leher: 'auto' = file dari pdh.json (label.logo), false = label polos, atau URL gambar 5:6
    sleeve: null,                        // lengan awal: 'panjang' | 'pendek' | 'gulung' (daftar di pdh.json -> lengan.pilihan); null = panjang
    kain: null,                          // jenis kain awal: 'drill' (bawaan) | 'ripstop' (lihat setKain)
    saku: null,                          // susunan saku awal (daftar seperti getSaku()); null = dua saku dada bawaan, [] = tanpa saku
    bis: null,                           // bis kain awal, bentuknya sama dengan setBis(...)
    ventilasi: null,                     // ventilasi punggung awal, bentuknya sama dengan setVentilasi(...); null = tanpa
    lidahBahu: true,                     // lidah bahu: true = terpasang, false = tanpa (lihat setLidahBahu)
    lidahPunggung: null,                 // lidah punggung awal, bentuknya sama dengan setLidahPunggung(...); null = tanpa
    kerah: null,                         // kerah awal: 'kemeja' (bawaan) | 'shanghai' (lihat setKerah)
    tinggiKerah: null,                   // tinggi awal kerah Shanghai (cm, 2..3); null = 2,5
    reflective: null,                    // pita reflektif awal (melingkar dan/atau potongan), bentuknya sama dengan setReflective(...)
    hanger: false,                       // tampilan gantung (pop-up etalase): 'auto' = lengan panjang tergantung di gantungan ZY; false (bawaan sejak 5.6, kanvas desain) = tidak pernah
    hangerButtons: false,                // tombol uji 'Putar di kait | Geser di rel' di atas kanvas (situs biasanya membuat tombolnya sendiri)
    hangerFit: null,                     // bingkai tetap saat tergantung (versi 5.5): { garmentHeight, garmentTop | top } — tinggi kain (kerah-kelim) dan letak kerah, atau ujung kait,
                                         //   sebagai bagian tinggi kanvas (0..1, dari atas); kamera lurus dari depan. null = bingkai otomatis
    ...options,
  };
  const coarse = matchMedia('(pointer: coarse)').matches;
  const hi = o.quality === '4k' || (o.quality === 'auto' && !coarse);
  const shadows = o.shadows === 'auto' ? !coarse : !!o.shadows;
  const base = new URL(o.baseUrl, location.href);
  const url = (p) => new URL(p, base).href;
  const tunda = (p) => { p.catch(() => {}); return p; };      // kegagalannya dilaporkan di tempat hasilnya ditunggu
  const ambil = async (p, bentuk) => { const q = await fetch(url(p)); if (!q.ok) throw new Error(`pdh3d: ${p} tidak termuat (${q.status})`); return q[bentuk](); };
  const jsonAwal = { pendek: 'pdh_pd.json', gulung: 'pdh_gl.json' }[o.sleeve], infoAwal = jsonAwal ? tunda(ambil(jsonAwal, 'json')) : null;      // data lengan awal diminta bersamaan dengan pdh.json
  let info = await ambil('pdh.json', 'json');
  // pilihan lengan: tiap lengan punya JSON, GLB, normal map jahitan, masker pola dan peta permukaan sendiri (kerah & pustaka saku sama; badan kerah Shanghai: lihat KERAH)
  const LENGAN = info.lengan?.pilihan || [{ id: info.lengan?.id || 'panjang', nama: 'Panjang', json: 'pdh.json' }];
  const infoLengan = { [info.lengan?.id || 'panjang']: info };
  async function muatInfo(id) {
    if (!infoLengan[id]) {
      const e = LENGAN.find((l) => l.id === id); if (!e) throw new Error(`pdh3d: lengan "${id}" tidak ada (pilihan: ${LENGAN.map((l) => l.id).join(', ')})`);
      infoLengan[id] = await (infoAwal && e.json === jsonAwal ? infoAwal : ambil(e.json, 'json'));
    }
    return infoLengan[id];
  }
  if (o.sleeve && o.sleeve !== (info.lengan?.id || 'panjang')) info = await muatInfo(o.sleeve);
  let lengan = info.lengan?.id || o.sleeve || 'panjang';
  const S = info.atlas.sisi_cm;
  // Semua berkas diminta sekaligus di sini. Sambil diunduh dan dibuka, shader kain disusun di kartu grafis (lihat "pemanasan").
  const loader = new GLTFLoader();
  if (o.draco) { const d = new DRACOLoader(); d.setDecoderPath(o.dracoDecoderPath); d.preload(); loader.setDRACOLoader(d); }
  let gantungOn = o.hanger !== false;
  const pakaiGantung = (inf) => gantungOn && !!inf.gantung;      // model gantung (etalase) memakai dua saku bawaan yang menyatu dengan badannya
  // kerah Shanghai: badannya tertutup sampai leher, jadi tiap lengan punya model, peta jahitan dan peta permukaan sendiri untuknya. Pola, masker, warna, saku dan desain tidak berubah. Tampilan gantung selalu memakai kerah kemeja
  const KERAH = info.kerah?.pilihan || [{ id: 'kemeja', nama: 'Kerah kemeja' }]; let kerah = KERAH.some((k) => k.id === o.kerah) ? o.kerah : info.kerah?.bawaan || KERAH[0].id, dataKerah = null, janjiKerah = null;
  const modelKerah = (inf, id = kerah) => (pakaiGantung(inf) ? null : (inf.kerah?.pilihan || []).find((k) => k.id === id && k.model) || null), petaPermukaan = (inf, id) => (modelKerah(inf, id) || inf).permukaan;
  function siapkanKerah(inf, id) {              // kain kerahnya (satu berkas untuk semua lengan) baru dimuat saat pertama kali dipakai
    const B = modelKerah(inf, id)?.bentuk; if (!B) return null;
    return (janjiKerah ??= tunda(ambil(B.berkas, 'arrayBuffer').then((b) => {
      const n = B.titik, t = B.tinggi_cm.length; let q = 0; const ambilan = (k) => { const v = new Int16Array(b, q, k); q += 2 * k; return v; }; dataKerah = { n, P: ambilan(3 * n * t), N: ambilan(3 * n * t), A: ambilan(n), T: ambilan(n * t), W: ambilan(n * t), F: new Uint16Array(b, q, 3 * B.segitiga) };
    }).catch((e) => { janjiKerah = null; throw e; })));
  }
  const muatGlb = (inf, id) => { const f = pakaiGantung(inf) ? inf.gantung : (modelKerah(inf, id) || inf).model; return loader.loadAsync(url(o.draco ? f.glb_draco : f.glb)); };
  let janjiSaku = null, pustaka = null; const mintaSaku = () => (janjiSaku ??= tunda(Promise.all([loader.loadAsync(url(o.draco ? info.saku.glb_draco : info.saku.glb)), ambil(info.saku.data, 'json')])));      // pustaka saku: lembar 3D, garis jahitan & letak ubin
  const berkas = tunda(Promise.all([muatGlb(info), ambil(petaPermukaan(info).berkas, 'arrayBuffer'), pakaiGantung(info) ? null : mintaSaku(), siapkanKerah(info)]));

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
  let GJ = info.pilihan?.garis_jahitan || {}; const GT = info.tekstur.jahitan_garis;
  const loadImg = (p) => new Promise((res, rej) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => res(i); i.onerror = rej; i.src = url(p); });
  const teksturSiap = [], texAwal = (p, repeat) => {      // tekstur langsung jadi, gambarnya menyusul
    let t; teksturSiap.push(tunda(new Promise((res, rej) => { t = tl.load(url(p), res, undefined, rej); })));
    t.flipY = false; t.colorSpace = THREE.NoColorSpace; t.anisotropy = Math.min(8, maxAniso);
    if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat, repeat); } return t;
  };
  const petaJahitan = (inf, id) => ((pakaiGantung(inf) && inf.gantung.jahitan_normal) || modelKerah(inf, id)?.jahitan_normal || inf.tekstur.jahitan_normal)[hi ? '4k' : '2k'];
  let stitchN = texAwal(petaJahitan(info)), maskImg = null; const weaveN = texAwal(info.tekstur.tenun_normal), weaveInN = texAwal(info.tekstur.tenun_normal, rep), seamN = GT ? texAwal(GT.file) : null;
  teksturSiap.push(tunda(loadImg(info.tekstur.masker_pola).then((i) => { maskImg = i; })));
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
  const relief = { grup: [], sig: '', gen: 0, timer: 0, segitiga: new WeakMap() };      // lapisan bordir timbul (lihat bangunRelief)
  const shared = {
    uGrainMap: { value: null }, uGrainRep: { value: new THREE.Vector2(S / 8.0, S / 37.0) },
    uGrain: { value: o.fabricGrain }, uGrainBump: { value: 0.14 }, uFiberFloor: { value: 0.022 },
    uDesign: { value: designTex }, uDesignOn: { value: 1 },
    uFxA: { value: fx.texA }, uFxB: { value: fx.texB }, uFxOn: { value: 0 }, uFxMm: { value: S * 10 },
    uDetailMap: { value: weaveN }, uDetailRepeat: { value: rep }, uDetailScale: { value: new THREE.Vector2(o.weaveStrength, -o.weaveStrength) },
    uInkFlatten: { value: 0.6 }, uInkRoughness: { value: 0.62 },
    uAOStrength: { value: o.aoStrength }, uAODirect: { value: 0.3 }, uBounce: { value: 0.3 },
    uYokeF: { value: new THREE.Vector4(0, 0, 0, 0) }, uYokeB: { value: new THREE.Vector4(0, 0, 0, 0) },
    uYokeColF: { value: new THREE.Color(1, 1, 1) }, uYokeColB: { value: new THREE.Color(1, 1, 1) }, uYokeVMax: { value: (GJ.tinggi_pola_maks_cm || 0) / S },
    uSeamMap: { value: seamN }, uSeamRep: { value: new THREE.Vector2(GT ? S / GT.lebar_cm : 1, GT ? S / GT.tinggi_cm : 1) },
    uKain: { value: 0 }, uKainRata: { value: new THREE.Vector2() },      // jenis kain, lihat setKain
    uGaris: { value: null }, uBayang: { value: null }, uTutup: { value: null }, uRefNight: { value: 0 },      // jahitan & bayangan saku di badan, daerah yang tertutup saku (dibaca bahan pita), cahaya malam
  };

  // garis jahitan saku (cm di bidang 150 x 150) -> kisi jarak & posisi (mm) untuk shader: benang digambar tajam di semua jarak pandang
  const GN = 1024;
  function tambahGaris(G, g) {                // g.rapi: ujung garisnya terlihat (jahitan tepi ventilasi): posisinya dihitung dari ujung terdekat, lekuknya memudar sesudah setik terakhir
    const N = GN, mm = (S * 10) / N, W = 6, { D, best } = G, n = g.length / 2; let s0 = 0, T = 0;
    for (let i = 0; i < n - 1; i++) T += Math.hypot(g[2 * i + 2] - g[2 * i], g[2 * i + 3] - g[2 * i + 1]) * 10;
    const rapi = !!g.rapi, skala = (3.3 * (2 * Math.round(T / 6.6 - 0.5) + 1)) / T, dariUjung = (p) => { const u = Math.min(p, T - p); return -1000 + (u > 0 ? u * skala : u); };
    const Z = rapi ? 0 : 3.3 * Math.round(T / 3.3) - T, sisa = rapi ? 4.5 : 2.1;      // jahitan mulai dan berakhir di lubang jarum: setik terakhirnya utuh
    for (let i = 0; i < n - 1; i++) {
      const x0 = g[2 * i] * 10, y0 = g[2 * i + 1] * 10, x1 = g[2 * i + 2] * 10, y1 = g[2 * i + 3] * 10, L = Math.hypot(x1 - x0, y1 - y0); if (L < 1e-6) continue;
      const tx = (x1 - x0) / L, ty = (y1 - y0) / L, awal = i === 0, akhir = i === n - 2, kZ = akhir ? L + Z : L;
      for (let py = Math.max(0, Math.floor((Math.min(y0, y1) - W) / mm)); py <= Math.min(N - 1, Math.ceil((Math.max(y0, y1) + W) / mm)); py++) for (let px = Math.max(0, Math.floor((Math.min(x0, x1) - W) / mm)); px <= Math.min(N - 1, Math.ceil((Math.max(x0, x1) + W) / mm)); px++) {
        const dx = (px + 0.5) * mm - x0, dy = (py + 0.5) * mm - y0, a = dx * tx + dy * ty, e = dx * ty - dy * tx, d = Math.hypot(e, a - Math.max(0, Math.min(L, a))), q = py * N + px;
        if ((awal && a < -sisa) || (akhir && a > kZ + sisa) || d > W || d >= best[q]) continue;      // di luar ujung garis: tanpa benang, garis lain di dekatnya tidak terpotong
        best[q] = d; D[2 * q] = (awal && a < 0) || (akhir && a > L) ? e : Math.sign(e || 1) * d; D[2 * q + 1] = rapi ? dariUjung(s0 + Math.max(awal ? -9 : 0, Math.min(akhir ? L + 9 : L, a))) : s0 + Math.max(0, Math.min(kZ, a));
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
  const kanvasSaku = (n) => { const c = document.createElement('canvas'); c.width = c.height = n; const x = c.getContext('2d'), t = new THREE.CanvasTexture(c); x.fillStyle = '#000'; x.fillRect(0, 0, n, n); t.flipY = false; t.colorSpace = THREE.NoColorSpace; return [c, t]; };
  const [bayangKanvas, bayangTex] = kanvasSaku(512), [tutupKanvas, tutupTex] = kanvasSaku(1024); shared.uBayang.value = bayangTex; shared.uTutup.value = tutupTex;

  // --- jenis kain: 'drill' (bawaan) atau 'ripstop' (kotak-kotak), untuk seluruh PDH: badan, lengan, kerah, manset, lidah bahu, tali lengan, saku, tutup saku dan bis kain ---
  // Warna, desain dan bordir tidak berubah. Anyaman kotaknya dibuat di sini saat pertama dipakai (tidak ada berkas tambahan) dan shadernya sama, jadi menggantinya langsung jadi.
  const KAIN = info.kain, tenunKotak = new Map(); let kain = KAIN.pilihan.find((k) => k.id === KAIN.bawaan);
  function setKain(id = KAIN.bawaan) {
    const k = KAIN.pilihan.find((q) => q.id === id); if (!k || k === kain) return kain.id; kain = k; let t = null;
    if (k.kotak_cm && !(t = tenunKotak.get(k.id))) {
      t = buatTenunKotak(k.kotak_cm * 10, hi ? 1024 : 512); const x = (t.tex = new THREE.DataTexture(t.px, t.n, t.n, THREE.RGBAFormat, THREE.UnsignedByteType)); x.wrapS = x.wrapT = THREE.RepeatWrapping; x.colorSpace = THREE.NoColorSpace; x.flipY = false;
      x.magFilter = THREE.LinearFilter; x.minFilter = THREE.LinearMipmapLinearFilter; x.generateMipmaps = true; x.anisotropy = Math.min(8, maxAniso); x.needsUpdate = true; tenunKotak.set(k.id, t);
    }
    shared.uDetailMap.value = t ? t.tex : weaveN; shared.uDetailRepeat.value = t ? (S * 10) / t.ubinMm : rep; shared.uKain.value = t ? 1 : 0; if (t) shared.uKainRata.value.set(...t.rata); requestRender(); return kain.id;
  }
  const getKain = () => kain.id;

  // --- material per bagian ---
  const mats = {};      // mats[part] = { luar, dalam }
  const GESER_KAIN = { Saku: [1.7, 2.2], TutupSaku: [3.4, 1.1], LenganKanan: [2.6, 3.1], LenganKiri: [0.8, 1.9], TaliLengan: [2.2, 0.7], Kerah: [2.1, 0.9], Manset: [1.4, 3.3], LidahBahu: [1.2, 2.8], LidahPunggung: [2.5, 1.6] };      // mm: kotak ripstop saku, kerah dst. tidak persis segaris dengan badan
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
    const saku = KAIN_SAKU.includes(part);                   // hanya tiga shader kain: 'luar', 'saku' dan 'dalam', supaya sedikit yang disusun kartu grafis
    const defines = outer ? { PDH_DESIGN: '', PDH_DETAIL: '', PDH_UVK: '1.0' } : { PDH_KOTAK: '', PDH_UVK: (1 / rep).toFixed(8) };   // normal map sisi dalam diulang: kembalikan UV ke skala atlas
    if (saku) Object.assign(defines, { PDH_SAKU: '', USE_UV1: '' }); else if (outer) defines.PDH_GARIS = '';      // SAKU: jahitan dari ubin pustaka saku (uv1) + jahitan perekat; GARIS: jahitan kantong yang tembus ke badan + bayangan sentuh saku
    if (!saku && seamN) Object.assign(defines, { PDH_YOKE: '', PDH_YOKE_K: outer ? '1.0' : '0.88', PDH_YOKE_S: outer ? '1.0' : '0.8' });      // garis jahitan mendatar + warna bagian atas: hanya di badan (uBagian)
    Object.assign(m.defines, defines);                       // sejak awal di bahannya: kalau baru ditambahkan saat disusun, three.js mengira shadernya berubah dan menyusunnya dua kali
    m.onBeforeCompile = (sh) => {
      patchShader(sh, shared, defines); sh.uniforms.uBagian = { value: part === 'Badan' ? 1 : 0 }; sh.uniforms.uKainGeser = { value: new THREE.Vector2(...(GESER_KAIN[part] || [0, 0])) };
      if (saku) sh.uniforms.uGaris = { value: garisSaku.tex };
    };
    m.customProgramCacheKey = () => `pdh-${saku ? 'saku' : outer ? 'luar' : 'dalam'}`;
    return m;
  }
  for (const p of FABRIC_PARTS) mats[p] = { luar: makeMat(p, 'Luar'), dalam: BERSISI_DALAM.includes(p) ? makeMat(p, 'Dalam') : null };
  const btnMat = new THREE.MeshPhysicalMaterial({ color: 0xf1efe9, roughness: 0.36, metalness: 0, clearcoat: 0.35, clearcoatRoughness: 0.3 });   // kancing plastik agak mengilap
  btnMat.name = 'Kancing_Luar';
  const btnHole = new THREE.MeshStandardMaterial({ color: 0x77756f, roughness: 0.9, metalness: 0 });                                             // lubang benang kancing
  mats.Kancing = { luar: btnMat, dalam: null }; mats.KancingLubang = { luar: btnHole, dalam: null };
  // ritsleting saku: pita sedikit lebih gelap, gigi sedikit lebih terang dan mengilap, celah antar-gigi gelap (AO di warna vertex merah)
  const matRits = (nama, kasar) => {
    const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: kasar, metalness: 0, vertexColors: true }); m.name = nama;
    m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', 'diffuseColor.rgb *= 0.12 + 0.88 * vColor.r * vColor.r;'); }; m.customProgramCacheKey = () => 'pdh-ritsleting'; return m;
  };
  mats.Ritsleting = { luar: matRits('Ritsleting_Luar', 0.85), dalam: null }; mats.Gigi = { luar: matRits('Gigi_Luar', 0.38), dalam: null };
  mats.Kepala = { luar: new THREE.MeshStandardMaterial({ color: 0xb4b5b8, roughness: 0.3, metalness: 1 }), dalam: null }; mats.Kepala.luar.name = 'Kepala_Luar';      // logam: kepala ritsleting, kancing besi
  mats.Celah = { luar: new THREE.MeshStandardMaterial({ color: 0x14150f, roughness: 1, metalness: 0 }), dalam: null }; mats.Celah.luar.name = 'Celah_Luar';      // rongga di balik bibir saku
  const matsGantung = { Saku: makeMat('SakuGantung', 'Luar'), TutupSaku: makeMat('TutupSakuGantung', 'Luar') };      // saku bawaan yang menyatu dengan model gantung: jahitannya dari peta jahitan, bukan dari pustaka saku

  // --- pemanasan: shader disusun di kartu grafis mulai sekarang, bersamaan dengan pengunduhan dan pembukaan model ---
  // Jala kosong ini hanya contoh susunan datanya (sama dengan model), tidak pernah digambar. Tampilan gantung menyusun shadernya sendiri (lihat goyang.js).
  const contoh = new THREE.BufferGeometry(), pemanas = new THREE.Group(); let tPita = 0;
  for (const [n, k] of [['position', 3], ['normal', 3], ['uv', 2], ['uv1', 2], ['color', 4], ['rekat', 4]]) contoh.setAttribute(n, new THREE.BufferAttribute(new Float32Array(3 * k), k));
  const contohLabel = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, map: new THREE.Texture() }); contohLabel.map.colorSpace = THREE.SRGBColorSpace;
  if (!pakaiGantung(info)) for (const m of [mats.Badan.luar, mats.Saku.luar, mats.Badan.dalam, btnMat, btnHole, contohLabel]) pemanas.add(new THREE.Mesh(contoh, m));
  const susun = tunda(renderer.compileAsync(pemanas, camera, scene));
  const grainTex = makeFabricTexture(hi ? 512 : 256); grainTex.anisotropy = Math.min(8, maxAniso); shared.uGrainMap.value = grainTex;      // sambil menunggu: tekstur serat kain

  // --- model ---
  let goyang = null, gantunganAktif = null, modeAyun = 'putar';
  const [gltf, dataPermukaan, dataSaku] = await berkas; await Promise.all(teksturSiap);
  const model = new THREE.Group();        // pembungkus: isi GLB diganti saat lengan diganti, geseran & label tetap
  const meshes = [];
  let isi = null;
  // --- pilihan kerah (versi 6.1): 'kemeja' (bawaan) atau 'shanghai' = kerah tegak tanpa lipatan yang tingginya bisa diatur ---
  // Kain kerah Shanghai satu berkas untuk semua lengan: tiga bentuk (2, 2,5 dan 3 cm) dengan susunan titik yang sama. Tinggi di antaranya dihitung di sini, jadi penggesernya langsung terlihat tanpa memuat apa pun.
  let jalaKerah = null, tinggiMau = Number.isFinite(+(o.tinggiKerah ?? NaN)) ? +o.tinggiKerah : null;      // tinggiMau: pilihan pengguna (cm), diingat walau kerahnya sedang diganti; null = tinggi bawaan
  const tinggiPas = (k) => { const t = k?.tinggi; return t ? Math.round(Math.min(t.maks_cm, Math.max(t.min_cm, Math.round((tinggiMau ?? t.bawaan_cm) / t.langkah_cm) * t.langkah_cm)) * 100) / 100 : null; };
  function isiKerah(g, k, inf) {
    const B = k.bentuk, D = dataKerah, T = B.tinggi_cm, cm = tinggiPas(k), n = D.n; let q = 0; while (q < T.length - 2 && cm > T[q + 1]) q++;
    const f = Math.min(1, Math.max(0, (cm - T[q]) / (T[q + 1] - T[q]))), e0 = 1 - f, a = q * n, b = a + n, [X, Y, W, H] = inf.pola[B.pola].rect_cm, xc = X + W / 2, yb = Y + H, K = B.skala, { position: P, normal: N, uv: U, color: C } = Object.fromEntries(Object.entries(g.attributes).map(([m, v]) => [m, v.array]));
    for (let i = 0; i < n; i++) {
      let l = 0; for (let e = 0; e < 3; e++) { const u = 3 * (a + i) + e, v = 3 * (b + i) + e, m = D.N[u] * e0 + D.N[v] * f; P[3 * i + e] = B.nol_m[e] + (D.P[u] * e0 + D.P[v] * f) / K.posisi; N[3 * i + e] = m; l += m * m; }
      l = 1 / (Math.sqrt(l) || 1); for (let e = 0; e < 3; e++) N[3 * i + e] *= l;
      U[2 * i] = (xc - D.A[i] / K.pola_cm) / S; U[2 * i + 1] = (yb - (D.T[a + i] * e0 + D.T[b + i] * f) / K.pola_cm) / S; C[4 * i] = (D.W[a + i] * e0 + D.W[b + i] * f) / K.ao;
    }
    for (const v of Object.values(g.attributes)) v.needsUpdate = true; g.computeBoundingSphere(); g.computeBoundingBox(); relief.segitiga.delete(g);
  }
  // kerah untuk model yang baru dipasang; null bila kerahnya sudah bagian dari model itu (kerah kemeja, model gantung)
  function buatKerah(inf) {
    const k = modelKerah(inf); if (!k?.bentuk) return null; const n = dataKerah.n, g = new THREE.BufferGeometry();
    for (const [nama, s] of [['position', 3], ['normal', 3], ['uv', 2], ['color', 4]]) g.setAttribute(nama, new THREE.BufferAttribute(new Float32Array(n * s).fill(nama === 'color' ? 1 : 0), s)); g.setIndex(new THREE.BufferAttribute(dataKerah.F, 1));
    isiKerah(g, k, inf); const m = new THREE.Mesh(g, mats.Kerah.luar); m.name = 'KerahShanghai'; m.castShadow = m.receiveShadow = shadows; m.userData.part = 'Kerah'; m.userData.outer = true; return m;
  }
  // jahitan tindas kerah (cm di kanvas): satu garis tertutup dari tengah belakang, di atas jahitan leher ke ujung depan, naik mengikuti sudutnya, lalu sepanjang tepi atas ke sisi seberang dan kembali
  function garisKerah() {
    const k = modelKerah(info); if (!k?.bentuk) return []; const B = k.bentuk, J = B.jahitan, [X, Y, W, H] = info.pola[B.pola].rect_cm, E = B.ujung_cm - J.tepi_cm, r = J.sudut_cm - J.tepi_cm, y1 = tinggiPas(k) - J.tepi_cm, L = [[0, J.bawah_cm], [E, J.bawah_cm]];
    for (let i = 0; i <= 6; i++) { const w = (i * Math.PI) / 12; L.push([E - r + r * Math.cos(w), y1 - r + r * Math.sin(w)]); }
    return [[...L, ...L.map(([a, t]) => [-a, t]).reverse()].flatMap(([a, t]) => [X + W / 2 - a, Y + H - t])];
  }
  // --- saku: bentuk datar dari pustaka (saku.glb) ditekuk mengikuti permukaan badan & lengan, jadi bisa diletakkan di mana saja ---
  // Satu entri = { id, jenis, ukuran, lebar, tinggi, sudut, tutup, kunci, arah, lipit, warna, pola, x, y (pusat saku, cm kanvas), pasangan (true = juga di sisi seberang, dicerminkan) }.
  // sudut = 'bulat' | 'miring' | 'siku' (berlaku untuk badan saku dan tutupnya sekaligus); tutup = 'ada' | 'tanpa'; lebar & tinggi (cm) = null berarti ukuran normal jenis itu.
  // kunci (pengunci tutup) = 'kancing' | 'perekat' (dari luar hanya tampak jahitan kotak bersilang) | 'besi' (kancing besi) | 'tanpa'; arah (saku ritsleting saja) = 'mendatar' | 'tegak' (kepala ritsleting di atas).
  // warna = null (ikut warna umum dari setPartColor) atau { saku, tutup, kancing, besi, ritsleting }: warna khusus saku ini; yang tidak diisi ikut warna umum.
  const JENIS = info.saku.jenis, jenisSaku = (id) => (id === 'lidah' ? JENIS_LIDAH : JENIS.find((j) => j.id === id)), SELA = info.saku.sela_cm ?? 0.3;
  const daftar = [], wujud = new Map(), lembaran = new Map(), grupSaku = new THREE.Group(); let nomorSaku = 0;
  const LAWAN = { depan: 'depan', belakang: 'belakang', lengan_kiri: 'lengan_kanan', lengan_kanan: 'lengan_kiri' }, diBadan = (p) => p === 'depan' || p === 'belakang', tengahPola = (p) => info.pola[p].garis_tengah_x_cm;
  const WARNA_SAKU = ['saku', 'tutup', 'kancing', 'besi', 'ritsleting'], KUNCI_WARNA = { Saku: 'saku', TutupSaku: 'tutup', Kancing: 'kancing', Ritsleting: 'ritsleting', Gigi: 'ritsleting' }, bahanSaku = new Map();
  function bahanUntuk(e, part) {              // bahan bersama, atau salinan berwarna sendiri untuk saku ini
    const k = KUNCI_WARNA[part] || (part === 'Kepala' && jenisSaku(e.jenis).kunci.length ? 'besi' : null), hex = k && e.warna?.[k]; if (!hex) return mats[part].luar;
    const nama = `${e.id}:${part}`; let m = bahanSaku.get(nama); if (!m) { m = buatBahan(part); bahanSaku.set(nama, m); } m.userData.dipakai = true;
    if (m.userData.hex !== hex) { m.userData.hex = hex; warnaiBahan(part, m, hex); } return m;
  }
  const tampil = (m) => { for (let c = m; c && c !== model; c = c.parent) if (!c.visible) return false; return true; };

  // peta permukaan badan (kisi 1 cm): posisi, normal halus, AO, dan jarak ke batas saku; dibaca dengan interpolasi kubik
  function buatPermukaan(P, buf) {
    const D = new Int16Array(buf), kp = 1 / P.skala.posisi, kn = 1 / P.skala.normal, ka = 1 / P.skala.ao, kb = 1 / P.skala.batas, L = P.langkah_cm, wx = [0, 0, 0, 0], wy = [0, 0, 0, 0], dx = [0, 0, 0, 0], dy = [0, 0, 0, 0];
    const bobot = (t, w, d) => { const t2 = t * t, t3 = t2 * t; w[0] = -0.5 * t + t2 - 0.5 * t3; w[1] = 1 - 2.5 * t2 + 1.5 * t3; w[2] = 0.5 * t + 2 * t2 - 1.5 * t3; w[3] = -0.5 * t2 + 0.5 * t3; d[0] = -0.5 + 2 * t - 1.5 * t2; d[1] = -5 * t + 4.5 * t2; d[2] = 0.5 + 4 * t - 4.5 * t2; d[3] = -t + 1.5 * t2; };
    // versi rata: kerutan kecil kain dihilangkan, lengkung badannya tetap (pencocokan kuadrat 15 cm, mendatar lalu tegak). Bagian saku yang menggembung tinggi mengikuti bentuk ini, jadi tutup sakunya tidak bergelombang
    const M = 7, bh = Array.from({ length: 2 * M + 1 }, (_, i) => (3 * (3 * M * M + 3 * M - 1 - 5 * (i - M) ** 2)) / ((2 * M + 3) * (2 * M + 1) * (2 * M - 1))), H = Float32Array.from(D);
    for (const p of Object.values(P.panel)) for (const [n, m, sn, sm] of [[p.nx, p.ny, 8, p.nx * 8], [p.ny, p.nx, p.nx * 8, 8]]) {
      const g = new Float64Array(n); for (let k = 0; k < m; k++) for (let e = 0; e < 6; e++) { const o_ = p.awal + k * sm + e; for (let i = 0; i < n; i++) g[i] = H[o_ + i * sn]; for (let i = 0; i < n; i++) { let v = 0; for (let q = -M; q <= M; q++) { const j = i + q; v += bh[q + M] * (j < 0 ? 2 * g[0] - g[-j] : j >= n ? 2 * g[n - 1] - g[2 * n - 2 - j] : g[j]); } H[o_ + i * sn] = v; } }
    }
    return {
      // X, Y = cm kanvas -> h: 0-2 posisi, 3-5 normal, 6 AO, 7-9 arah kanan pola, 10-12 arah atas pola (belum dinormalkan); rata = dari versi rata
      ambil(pn, X, Y, h, rata = false) {
        const p = P.panel[pn], A = rata ? H : D, fx_ = (X - p.x0) / L, fy = (Y - p.y0) / L, i = Math.max(1, Math.min(p.nx - 3, Math.floor(fx_))), j = Math.max(1, Math.min(p.ny - 3, Math.floor(fy)));
        bobot(Math.max(-0.5, Math.min(1.5, fx_ - i)), wx, dx); bobot(Math.max(-0.5, Math.min(1.5, fy - j)), wy, dy); h.fill(0);
        for (let b = 0; b < 4; b++) for (let a = 0; a < 4; a++) {
          const q = p.awal + ((j + b - 1) * p.nx + i + a - 1) * 8, w = wx[a] * wy[b], u = dx[a] * wy[b], v = -wx[a] * dy[b];
          for (let e = 0; e < 3; e++) { const c = A[q + e]; h[e] += w * c; h[7 + e] += u * c; h[10 + e] += v * c; h[3 + e] += w * A[q + 3 + e]; }
          h[6] += w * D[q + 6];
        }
        for (let e = 0; e < 3; e++) { h[e] *= kp; h[7 + e] *= kp; h[10 + e] *= kp; h[3 + e] *= kn; } h[6] = Math.max(0, Math.min(1, h[6] * ka)); return h;
      },
      batas(pn, X, Y) {                      // cm sampai daerah terlarang (negatif = melanggar)
        const p = P.panel[pn], fx_ = (X - p.x0) / L, fy = (Y - p.y0) / L, i = Math.floor(fx_), j = Math.floor(fy); if (i < 0 || j < 0 || i >= p.nx - 1 || j >= p.ny - 1) return -9;
        const u = fx_ - i, v = fy - j, g = (a, b) => D[p.awal + ((j + b) * p.nx + i + a) * 8 + 7]; return (g(0, 0) * (1 - u) * (1 - v) + g(1, 0) * u * (1 - v) + g(0, 1) * (1 - u) * v + g(1, 1) * u * v) * kb;
      },
    };
  }
  const _h = new Float64Array(13), jepit = (v, a, b) => Math.max(a, Math.min(b, v));
  // --- ukuran: bentuk dasar hanya direntang di bagian polosnya (zona lentur), jadi sudut, jahitan, lipit, kancing dan ritsleting tetap seukuran aslinya ---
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
    if (e.jenis === 'lidah') return regangLidah(e);
    const j = jenisSaku(e.jenis), [W, H] = ukuranPakai(e), kd = keadaan(e), kunci = [j.id, W, H, kd, e.sudut].join('|'); let R = regangan.get(kunci); if (R) return R;
    const { x: zx = [], y: zb, y0, t: zt, h: h0, naik = 0.5, m } = j.lentur, [W0, H0, T0] = j.dasar, a = (W - W0) / 2, dH = H - H0, zy = kd === 'tanpa' && y0 ? y0 : zb;
    const dT = zt && kd !== 'tanpa' ? jepit(0.286 * dH, -0.8 * (zt[1] - zt[0]), 0.35 * T0) : 0, dB = zy ? dH - dT : 0, g = h0 == null ? 1 : jepit(Math.min(W / W0, H / H0), 0.45, 1.2), hb = (h0 ?? 0) / 100;
    const fx = (x) => { const q = Math.abs(x); let d = 0; for (const [p, r, w] of zx) d += w * ramp((q - p) / (r - p)); return x + Math.sign(x) * a * d; }, gx = (x) => { const q = Math.abs(x); let d = 0; for (const [p, r, w] of zx) d += (w * lereng((q - p) / (r - p))) / (r - p); return Math.max(1, 1 + a * d); };      // bagian yang dipadatkan: arah cahaya tetap, supaya kerutnya tidak menajam
    const fy = (y) => y - (1 - naik) * dH + (zy ? dB * ramp((y - zy[0]) / (zy[1] - zy[0])) : 0) + (dT ? dT * ramp((y - zt[0]) / (zt[1] - zt[0])) : 0), gy = (y) => Math.max(1, 1 + (zy ? (dB * lereng((y - zy[0]) / (zy[1] - zy[0]))) / (zy[1] - zy[0]) : 0) + (dT ? (dT * lereng((y - zt[0]) / (zt[1] - zt[0]))) / (zt[1] - zt[0]) : 0));
    const putar = m ? (u, v) => [m[0] * u + m[1] * v, m[2] * u + m[3] * v] : (u, v) => [u, v];      // cerminan: kebalikannya dirinya sendiri
    const titik = (u, v) => { const [x, y] = putar(u, v); return putar(fx(x), fy(y)); }, P = (L) => L.map(([u, v]) => titik(u, v)), jh = Array.isArray(j.jahit) ? j.jahit : j.jahit?.[e.sudut] || [];
    R = { kunci, W, H, T: kd === 'tanpa' || !T0 ? 0 : T0 + dT, tetap: Math.abs(a) < 1e-6 && Math.abs(dH) < 1e-6, buka: a, g, titik, putar, gx, gy, fh: (h) => (h > hb && g !== 1 ? hb + (h - hb) * g : h), dh: (h) => (h > hb ? g : 1), bentuk: P(j.bentuk[kd]), jahit: jh.map(P), area: j.area?.[kd] ? P(j.area[kd]) : null, lembar: new Map() };
    R.ruang = R.jahit.length ? lambung([...R.bentuk, ...R.jahit.flat()]) : R.bentuk; if (regangan.size > 60) regangan.delete(regangan.keys().next().value); regangan.set(kunci, R); return R;
  }
  function lembarRegang(nama, R) {            // lembar pustaka pada ukuran R
    if (R.lidah) return lembarLidah(nama, R);
    const B = lembaran.get(nama), gigi = pustaka.gigi[nama], kaku = pustaka.kaku[nama]; if (!B || (R.tetap && !gigi)) return B; let Q = R.lembar.get(nama); if (Q) return Q;
    const { n } = B, pos = new Float32Array(n * 3), nrm = B.nrm.slice(), lok = new Float32Array(n * 2);
    let jangkar = null, alas = null;
    if (kaku) {                                // kancing, kepala ritsleting: hanya pindah tempat
      const { dekat } = B, G = kaku.map(([u, v], k) => { const p = R.titik(u, v); return [(p[0] - u) / 100, (p[1] - v) / 100, R.fh(B.alas[k]) - B.alas[k]]; }); jangkar = B.jangkar.map(([u, v], k) => [u + G[k][0], v + G[k][1]]); alas = B.alas.map(R.fh);
      for (let i = 0; i < n; i++) { const d = G[dekat[i]]; for (let q = 0; q < 3; q++) pos[3 * i + q] = B.pos[3 * i + q] + d[q]; lok[2 * i] = B.lok[2 * i] + d[0]; lok[2 * i + 1] = B.lok[2 * i + 1] + d[1]; }
    } else if (gigi) {                         // gigi ritsleting: jaraknya tetap, yang di luar bukaan disembunyikan
      const [jr, tepi] = gigi, y = (R.titik(0, 0)[1]) / 100; for (let i = 0; i < n; i++) { const c = (Math.round((B.pos[3 * i] * 100) / jr - 0.5) + 0.5) * jr, ada = Math.abs(c) < tepi + R.buka - 0.4 * jr; pos[3 * i] = ada ? B.pos[3 * i] : c / 100; pos[3 * i + 1] = (ada ? B.pos[3 * i + 1] : 0) + y; pos[3 * i + 2] = ada ? B.pos[3 * i + 2] : -0.003; lok[2 * i] = pos[3 * i]; lok[2 * i + 1] = pos[3 * i + 1]; }
    } else for (let i = 0; i < n; i++) {
      const u = B.pos[3 * i] * 100, v = B.pos[3 * i + 1] * 100, h = B.pos[3 * i + 2], p = R.titik(u, v), l = R.titik(B.lok[2 * i] * 100, B.lok[2 * i + 1] * 100), [x, y] = R.putar(u, v), a = R.dh(h);
      pos[3 * i] = p[0] / 100; pos[3 * i + 1] = p[1] / 100; pos[3 * i + 2] = R.fh(h); lok[2 * i] = l[0] / 100; lok[2 * i + 1] = l[1] / 100;
      const [nx, ny] = R.putar(nrm[3 * i], nrm[3 * i + 1]), q = R.putar((nx * a) / R.gx(x), (ny * a) / R.gy(y)), k = 1 / (Math.hypot(q[0], q[1], nrm[3 * i + 2]) || 1); nrm[3 * i] = q[0] * k; nrm[3 * i + 1] = q[1] * k; nrm[3 * i + 2] *= k;
    }
    Q = { ...B, pos, nrm, lok, jangkar, alas, st: null }; R.lembar.set(nama, Q); return Q;
  }
  // letak satu sisi: cermin, sudut supaya tepi atas saku mendatar di badan (di lengan: sejajar lengannya), dan fungsi lokal (m) -> kanvas (cm)
  const seberang = ({ pola, x }) => ({ pola: LAWAN[pola], x: tengahPola(LAWAN[pola]) - (x - tengahPola(pola)) });      // letak cermin di sisi seberang
  function letakkan(e, lawan = false) {
    const { pola, x } = lawan ? seberang(e) : e, y = e.y, tegak = e.arah === 'tegak', luar = tegak && diBadan(pola) && Math.abs(x - tengahPola(pola)) < 14;      // tegak: dekat garis tengah kantongnya ke arah luar, selain itu ke arah tengah
    const cermin = (pola === 'lengan_kanan' || (diBadan(pola) && x < tengahPola(pola))) !== luar; let a = 0, b = 0;
    for (const [i, j] of [[0, 0], [-4, 0], [4, 0], [0, -4], [0, 4]]) { permukaan.ambil(pola, x + i, y + j, _h); a -= _h[8]; b += _h[11]; }
    const dasar = diBadan(pola) ? Math.atan2(a, b) : 0, th = dasar + (((cermin ? -1 : 1) * ((e.putar || 0) - (tegak ? 90 : 0))) * Math.PI) / 180, c = Math.cos(th), s = Math.sin(th), k = cermin ? -1 : 1;
    return { pola, x, y, cermin, th, dasar, c, s, k, lurus: e.jenis === 'lidah' ? LURUS_X[+cermin] : null, rata: e.jenis !== 'pdh', X: (u, v) => x + 100 * (k * u * c - v * s), Y: (u, v) => y - 100 * (k * u * s + v * c) };
  }
  const syarat = (e, s) => !s || s.split(' ').every((q) => (q === 'bertutup' ? e.tutup !== 'tanpa' : q === 'tanpa' ? e.tutup === 'tanpa' : q === 'lipit' ? e.lipit : q === 'polos' ? !e.lipit : q === 'kancing' || q === 'besi' ? e.kunci === q : q === 'mendatar' || q === 'tegak' ? e.arah === q : q === e.sudut));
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
    return !(T.length === 2 && L[0].pola === L[1].pola && renggang(T[0], T[1]) < SELA) && (e.jenis !== 'lidah' || (e.pola === 'belakang' && satuSisi(L, T)));
  }
  const tapakLain = (e) => daftar.filter((d) => d.id !== e.id).flatMap((d) => sisiSisi(d).map((l) => ({ pola: l.pola, poly: ruang(d, l) }))).concat(halangan);      // halangan = ventilasi punggung
  // ganti lengan: pola badan tiap pilihan lengan bergeser beberapa mm di kanvas, jadi letak saku dihitung ulang dari garis tengah & titik leher (lengan: dari garis tengah & puncak lengan).
  // Saku yang tidak muat lagi (mis. di lengan yang digulung) dipindah ke tempat sah terdekat, dan kembali ke letak pilihan pengguna begitu tempatnya ada lagi.
  const asalLengan = new Map(), nolPola = (inf, p) => { const q = inf.pola[p]; return [q.garis_tengah_x_cm, diBadan(p) ? q.titik_leher_cm[1] : q.rect_cm[1]]; };
  function sakuKeLengan(lama) {
    const pindah = (p, x, y) => { const a = nolPola(lama, p), b = nolPola(info, p); return { x: x - a[0] + b[0], y: y - a[1] + b[1] }; };
    for (const e of daftar) {
      const a = asalLengan.get(e.id); if (a && a.pola === e.pola && a.jenis === e.jenis && e.lebar === a.lebar1 && Math.hypot(a.x1 - e.x, a.y1 - e.y) < 1e-6) Object.assign(e, { x: a.x, y: a.y, lebar: a.lebar }); Object.assign(e, pindah(e.pola, e.x, e.y));
    } asalLengan.clear(); lidah.y += nolPola(info, 'belakang')[1] - nolPola(lama, 'belakang')[1]; { const L = entriLidah(), p = L && letakLidah(L); if (p) Object.assign(L, p); }
    for (const e of daftar) {
      if (sah(e, tapakLain(e))) continue; const b = jenisSaku(e.jenis).batas.lebar, W0 = ukuranPakai(e)[0]; let c = e, p = cariLetak(e, 8);
      for (let d = 0.5; !p && b && W0 - d >= b[0]; d += 0.5) { c = rapikan({ ...e, lebar: W0 - d }); p = cariLetak(c, 8); } p ||= cariLetak((c = e), 40); if (!p) continue;
      asalLengan.set(e.id, { jenis: e.jenis, pola: e.pola, x: e.x, y: e.y, lebar: e.lebar, x1: p.x, y1: p.y, lebar1: c.lebar }); Object.assign(e, p, { lebar: c.lebar });
    }
  }
  // tempat sah terdekat dari (e.x, e.y); null bila tidak ada
  function cariLetak(e, jauh) {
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
    const j = jenisSaku(e.jenis) || JENIS[0], u = Object.keys(j.ukuran); e.jenis = j.id;
    if (!u.includes(e.ukuran)) e.ukuran = u.includes('kecil') ? (!diBadan(e.pola) || (e.pola === 'depan' && e.y < 50) ? 'kecil' : 'besar') : u[0];
    if (j.sudut.includes(e.tutup)) { e.sudut = e.tutup; e.tutup = 'ada'; }
    if (!j.sudut.length) e.sudut = 'tetap'; else if (!j.sudut.includes(e.sudut)) e.sudut = j.sudut_bawaan;
    if (!j.tutup.length) e.tutup = 'tetap'; else if (!j.tutup.includes(e.tutup)) e.tutup = j.tutup_bawaan;
    if (!j.kunci.length) e.kunci = 'tetap'; else if (!j.kunci.includes(e.kunci)) e.kunci = j.kunci_bawaan;
    if (!j.arah.length) e.arah = 'tetap'; else if (!j.arah.includes(e.arah)) e.arah = j.arah[0];
    const w = Object.entries(e.warna || {}).filter(([k, v]) => WARNA_SAKU.includes(k) && v); e.warna = w.length ? Object.fromEntries(w) : null;
    for (const [k, n] of [['lebar', 'lebar_cm'], ['tinggi', 'tinggi_cm']]) { const b = j.batas[k], v = Number(e[k]), v1 = e[k] == null || !b || !Number.isFinite(v) ? null : Math.round(jepit(v, b[0], b[1]) * 10) / 10; e[k] = v1 == null || Math.abs(v1 - j.ukuran[e.ukuran][n]) < 0.049 ? null : v1; }
    e.lipit = j.lipit ? e.lipit !== false : false; e.pasangan = e.pasangan !== false; return e;
  }
  function muatPustaka(root) {
    const V = new THREE.Vector3(); root.updateMatrixWorld(true);
    root.traverse((c) => {
      if (!c.isMesh) return; const g = c.geometry, n = g.attributes.position.count, A = (a, k) => { const o_ = new Float32Array(n * k), t = g.attributes[a], f = ['getX', 'getY', 'getZ', 'getW']; for (let i = 0; i < n; i++) for (let e = 0; e < k; e++) o_[i * k + e] = t[f[e]](i); return o_; };
      const pos = A('position', 3); if (c.matrixWorld.determinant() !== 1 || c.matrixWorld.elements[12]) for (let i = 0; i < n; i++) { V.fromArray(pos, 3 * i).applyMatrix4(c.matrixWorld).toArray(pos, 3 * i); }
      const nama = c.name || c.parent.name, ub = pustaka.lembar[nama]; if (ub === undefined) { console.warn('pdh3d: lembar saku tidak dikenal', nama); return; }
      const uv = A('uv', 2), lok = new Float32Array(n * 2); for (let i = 0; i < n; i++) { lok[2 * i] = (uv[2 * i] - 0.5) * 1.5; lok[2 * i + 1] = (0.5 - uv[2 * i + 1]) * 1.5; }
      const idx = Uint32Array.from(g.index.array), bal = idx.slice(); for (let i = 0; i < bal.length; i += 3) { const t = bal[i]; bal[i] = bal[i + 1]; bal[i + 1] = t; }
      const warna = A('color', 4); if (/-tutup-.*-dalam$/.test(nama)) for (let i = 0; i < n; i++) warna[4 * i] = 0.55 + 0.45 * warna[4 * i];      // sisi dalam tutup saku: terlihat dari samping badan, jadi tidak segelap celah
      const jangkar = pustaka.kaku[nama]?.map(([u, v]) => [u / 100, v / 100]) || null, dekat = jangkar && Uint8Array.from({ length: n }, (_, i) => { let d = 1e9, m = 0; jangkar.forEach(([u, v], k) => { const q = Math.hypot(pos[3 * i] - u, pos[3 * i + 1] - v); if (q < d) { d = q; m = k; } }); return m; }); const alas = jangkar?.map((_, k) => { let m = 1e9; for (let i = 0; i < n; i++) if (dekat[i] === k) m = Math.min(m, pos[3 * i + 2]); return m; }) || null; lembaran.set(nama, { n, jangkar, dekat, alas, pos, nrm: A('normal', 3), warna, lok, ubin: ub, idx: new THREE.BufferAttribute(idx, 1), bal: new THREE.BufferAttribute(bal, 1), part: (c.material.name || '').split('_')[0], desain: warna[1] > 0.5 });
      c.material.dispose(); g.dispose();
    });
    for (const [n, B] of lembaran) if (n.endsWith('-lubang')) B.alas = lembaran.get(n.replace(/lubang$/, 'kancing')).alas;      // lubang benang ikut kancingnya
    siapkanLidah();
    for (const [n, B] of lembaran) {           // kancing & kancing besi rebah rata di tutupnya, juga di tutup saku yang permukaannya miring (gembung)
      const T = /^(?!pdh-).*-(kancing|lubang|jepret)$/.test(n) && lembaran.get(n.replace(/[a-z]+$/, 'tutup-miring')); if (!T) continue;
      const A = B.jangkar.map(([u0, v0], k) => {
        let m = 0, x = 0, y = 0, z = 0, xx = 0, xy = 0, yy = 0, xz = 0, yz = 0; for (let i = 0; i < T.n; i++) { const a = T.pos[3 * i] - u0, b = T.pos[3 * i + 1] - v0, c = T.pos[3 * i + 2]; if (a * a + b * b > 64e-6 || T.nrm[3 * i + 2] < 0.3) continue; m++; x += a; y += b; z += c; xx += a * a; xy += a * b; yy += b * b; xz += a * c; yz += b * c; }
        xx -= (x * x) / m; xy -= (x * y) / m; yy -= (y * y) / m; xz -= (x * z) / m; yz -= (y * z) / m; const d = xx * yy - xy * xy, gx = (xz * yy - yz * xy) / d, gy = (yz * xx - xz * xy) / d;      // bidang tutup di sekitar kancing
        const N = V.set(-gx, -gy, 1).normalize().clone(); return { h0: (z - gx * x - gy * y) / m - 0.00035, Q: new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), N), a0: B.alas[k] };
      });
      for (let i = 0; i < B.n; i++) { const k = B.dekat[i], [u0, v0] = B.jangkar[k], { h0, Q, a0 } = A[k]; V.set(B.pos[3 * i] - u0, B.pos[3 * i + 1] - v0, B.pos[3 * i + 2] - a0).applyQuaternion(Q); B.pos[3 * i] = V.x + u0; B.pos[3 * i + 1] = V.y + v0; B.pos[3 * i + 2] = V.z + h0; V.fromArray(B.nrm, 3 * i).applyQuaternion(Q).toArray(B.nrm, 3 * i); }
      B.alas = A.map((a) => a.h0);
    }
    grupSaku.name = 'Saku';
  }
  // bayangan sentuh di sekitar pengunci tutup: hanya ada di letak kancing / kancing besi yang terpasang (lembar bawaan sudah menyimpan bayangan kancing bawaannya)
  function aoTutup(e, nama, R) {
    const A = lembaran.get(nama), lembarKunci = jenisSaku(e.jenis).bagian.find(([n]) => /-(kancing|jepret)$/.test(n))?.[0], K = A.part === 'TutupSaku' && A.desain && pustaka.kaku[lembarKunci]; if (!K) return null;
    const jarak = (P, T, i) => { let d = 9; for (const [u, v] of T) d = Math.min(d, Math.hypot(P[3 * i] * 100 - u, P[3 * i + 1] * 100 - v)); return d; };
    if (A.noda === undefined) { A.noda = false; for (let i = 0; i < A.n; i++) if (A.nrm[3 * i + 2] > 0.5 && A.warna[4 * i] < 0.85 && jarak(A.pos, K, i) < 0.6) { A.noda = true; break; } }
    const pakai = e.kunci === 'kancing' || e.kunci === 'besi'; if (pakai === A.noda) return null;
    const { pos } = lembarRegang(nama, R), T = K.map(([u, v]) => R.titik(u, v)), ao = new Float32Array(A.n), hal = (t) => { t = jepit(t, 0, 1); return t * t * (3 - 2 * t); };
    for (let i = 0; i < A.n; i++) { const w = A.warna[4 * i], d = A.nrm[3 * i + 2] > 0.3 ? jarak(pos, T, i) : 9; ao[i] = pakai ? w * (1 - 0.6 * (1 - hal((d - 0.15) / 0.95))) : w + (1 - w) * (1 - hal((d - 1.1) / 0.35)); } return ao;
  }
  // bingkai permukaan di letak saku (u, v dalam m, t = tinggi di atas kain) -> F: 0-2 titik, 3-5 arah u, 6-8 arah v, 9-11 arah keluar (semuanya panjang 1), 12 AO
  function bingkai(l, u, v, t, F) {
    const h = _h, { c, s, k } = l, X = l.X(u, v), Y = l.Y(u, v), w = l.rata && t > 0.002 ? jepit((t - 0.002) / 0.009, 0, 1) : 0; F.fill(0);
    for (let e = w < 1 ? 0 : 1; e < (w > 0 ? 2 : 1); e++) {      // tinggi di atas 2 mm: beralih ke permukaan rata
      permukaan.ambil(l.pola, X, Y, h, e === 1); const g = e ? w * w * (3 - 2 * w) : 1 - w * w * (3 - 2 * w), xl = g / (Math.hypot(h[7], h[8], h[9]) || 1), yl = g / (Math.hypot(h[10], h[11], h[12]) || 1), nl = g / (Math.hypot(h[3], h[4], h[5]) || 1);
      for (let q = 0; q < 3; q++) { const a = h[7 + q] * xl, b = h[10 + q] * yl; F[q] += g * h[q]; F[3 + q] += k * (a * c + b * s); F[6 + q] += b * c - a * s; F[9 + q] += h[3 + q] * nl; } F[12] += g * h[6];
    }
    if (w > 0 && w < 1) for (const a of [3, 6, 9]) { const m = 1 / (Math.hypot(F[a], F[a + 1], F[a + 2]) || 1); F[a] *= m; F[a + 1] *= m; F[a + 2] *= m; } return F;
  }
  const _F = new Float64Array(13);
  function tekuk(mesh, B, l, ao) {             // lembar datar -> permukaan badan di letak l
    const g = mesh.geometry, P = g.attributes.position.array, N = g.attributes.normal.array, U = g.attributes.uv.array, C = g.attributes.color.array, J = B.jangkar?.map(([u, v], n) => {      // kancing, kepala ritsleting: benda keras, tidak ikut melengkung
      const F = bingkai(l, u, v, B.alas[n] + 0.001, new Float64Array(13)), siku = (a, b) => { const d = F[a] * F[b] + F[a + 1] * F[b + 1] + F[a + 2] * F[b + 2]; let e = 0; for (let q = 0; q < 3; q++) { F[a + q] -= d * F[b + q]; e += F[a + q] * F[a + q]; } e = 1 / Math.sqrt(e); for (let q = 0; q < 3; q++) F[a + q] *= e; }; siku(3, 9); siku(6, 9); siku(6, 3); return F; });
    for (let i = 0; i < B.n; i++) {
      const u = B.pos[3 * i], v = B.pos[3 * i + 1], t = B.pos[3 * i + 2], F = J ? J[B.dekat[i]] : bingkai(l, u, v, t, _F), a = J ? u - B.jangkar[B.dekat[i]][0] : 0, b = J ? v - B.jangkar[B.dekat[i]][1] : 0, n0 = B.nrm[3 * i], n1 = B.nrm[3 * i + 1], n2 = B.nrm[3 * i + 2];
      let r = 0; for (let q = 0; q < 3; q++) { P[3 * i + q] = F[q] + F[3 + q] * a + F[6 + q] * b + F[9 + q] * t; const m = n0 * F[3 + q] + n1 * F[6 + q] + n2 * F[9 + q]; N[3 * i + q] = m; r += m * m; } r = 1 / (Math.sqrt(r) || 1); for (let q = 0; q < 3; q++) N[3 * i + q] *= r;
      const lu = B.lok[2 * i], lv = B.lok[2 * i + 1]; if (l.lurus) [U[2 * i], U[2 * i + 1]] = uvLidah(l, lu, lv); else { U[2 * i] = l.X(lu, lv) / S; U[2 * i + 1] = l.Y(lu, lv) / S; } C[4 * i] = (ao ? ao[i] : B.warna[4 * i]) * F[12];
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
    const U = [], ada = new Set(); for (const e of daftar) { const R = regang(e); for (const [n, s] of jenisSaku(e.jenis).bagian) { const u = pustaka.lembar[n], k = `${e.id}:${u}`; if (u == null || !syarat(e, s) || ada.has(k)) continue; ada.add(k); const [x0, x1, y0, y1] = (R.ubin || pustaka.ubin[u]).kotak, p = R.titik(x0, y0), q = R.titik(x1, y1), S0 = [Math.min(p[0], q[0]), Math.min(p[1], q[1])]; U.push({ k, u, R, S0, w: Math.abs(q[0] - p[0]) + 1.5, h: Math.abs(q[1] - p[1]) + 1.5 }); } }
    const sig = U.map((t) => t.k + t.R.kunci).join(';');
    if (sig !== sigUbin || semua) {
      sigUbin = sig; const T = new Map(); let x = 0, y = 2.5, b = 0; garisSaku.D.fill(99); garisSaku.best.fill(1e9); U.sort((p, q) => q.h - p.h);
      for (const t of U) { if (x + t.w > S) { x = 0; y += b; b = 0; } if (y + t.h > S) { console.warn('pdh3d: terlalu banyak saku besar, sebagian jahitan tidak digambar'); break; } t.o = [x + 0.75 - t.S0[0], y + 0.75 - t.S0[1]]; x += t.w; b = Math.max(b, t.h); T.set(t.k, t.o); for (const g of (t.R.ubin || pustaka.ubin[t.u]).garis) { const L = new Array(g.length); for (let i = 0; i < g.length; i += 2) { const p = t.R.titik(g[i], g[i + 1]); L[i] = p[0] + t.o[0]; L[i + 1] = p[1] + t.o[1]; } tambahGaris(garisSaku, L); } }
      garisSaku.tex.needsUpdate = true; aturUbin.letak = T;
    }
    for (const w of wujud.values()) for (const m of w.jala) {
      const d = m.userData, o_ = d.ubin == null ? null : aturUbin.letak.get(`${d.saku}:${d.ubin}`), e = d.part === 'TutupSaku' || d.part === 'LidahPunggung' ? daftar.find((q) => q.id === d.saku) : null, sg = `${d.regang.kunci}|${o_}|${e?.kunci}`; if (d.sigUbin === sg) continue; d.sigUbin = sg; const A = m.geometry.attributes.uv1;
      if (e) { const r = o_ && !d.regang.rekat && kotakRekat(e, d.regang), B = m.geometry.attributes.rekat, v = o_ && d.regang.rekat ? d.regang.rekat(o_) : r ? [o_[0] * 10, (r.v + o_[1]) * 10, r.w * 10, r.h * 10 + 64 * Math.round(r.s * 40)] : [0, 0, 0, 0]; for (let i = 0; i < B.count; i++) B.array.set(v, 4 * i); B.needsUpdate = true; }
      const { lok, lokUbin } = lembarRegang(m.name, d.regang), q = lokUbin || lok;
      if (!o_) A.array.fill(0.5 / S); else for (let i = 0; i < q.length; i += 2) { A.array[i] = (q[i] * 100 + o_[0]) / S; A.array[i + 1] = (q[i + 1] * 100 + o_[1]) / S; } A.needsUpdate = true;
    }
  }
  let sigGaris = '[]';
  function terapkanSaku(semua = false) {
    if (pakaiGantung(info)) {                  // tergantung: dua saku bawaan sudah menyatu dengan modelnya. Susunan pengguna tetap disimpan dan dipasang lagi begitu tidak tergantung
      for (const w of wujud.values()) lepasWujud(w); wujud.clear(); for (const m of bahanSaku.values()) m.dispose(); bahanSaku.clear(); sigUbin = ''; grupSaku.removeFromParent();
      segarkanJejak([]); gambarBayang([]); gambarTutup(info.saku.bawaan.flatMap((q) => { const e = rapikan({ ...q }); return sisiSisi(e).map((l) => [e, l]); })); pitaKotor(); requestRender(); return;
    }
    if (!grupSaku.parent) model.add(grupSaku);
    for (const m of bahanSaku.values()) m.userData.dipakai = false; const pakai = new Set(), kotor = [], letakBaru = [];
    for (const e of daftar) sisiSisi(e).forEach((l, q) => {
      const kunci = `${e.id}${q ? 'c' : 'u'}`; pakai.add(kunci); letakBaru.push([e, l]); let w = wujud.get(kunci); const R = regang(e), lbr = jenisSaku(e.jenis).bagian.filter(([, s]) => syarat(e, s)).map(([n]) => n), sigL = lbr.join() + l.cermin, sigT = `${R.kunci},${l.pola},${l.x.toFixed(3)},${l.y.toFixed(3)},${l.th.toFixed(5)}`;
      if (w && w.sigL !== sigL) { lepasWujud(w); w = null; }
      if (!w) {
        w = { sigL, sigT: '', jala: [] }; wujud.set(kunci, w);
        for (const n of lbr) {
          const B = lembaran.get(n); if (!B) { console.warn('pdh3d: lembar saku tidak ada', n); continue; }
          const g = new THREE.BufferGeometry(), C = B.warna.slice(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(B.n * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(B.n * 3), 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(B.n * 2), 2));
          g.setAttribute('uv1', new THREE.BufferAttribute(new Float32Array(B.n * 2), 2)); g.setAttribute('color', new THREE.BufferAttribute(C, 4)); g.setIndex(l.cermin ? B.bal : B.idx); if (KAIN_SAKU.includes(B.part)) g.setAttribute('rekat', new THREE.BufferAttribute(new Float32Array(B.n * 4), 4));
          const m = new THREE.Mesh(g, mats[B.part].luar); m.name = n; m.castShadow = m.receiveShadow = shadows; Object.assign(m.userData, { part: B.part, outer: B.desain, saku: e.id, cermin: !!q, ubin: B.ubin, regang: R }); w.jala.push(m); grupSaku.add(m); meshes.push(m);
        }
      }
      for (const m of w.jala) m.material = bahanUntuk(e, m.userData.part);
      if (semua || w.sigT !== sigT) { w.sigT = sigT; for (const m of w.jala) { m.userData.regang = R; tekuk(m, lembarRegang(m.name, R), l, aoTutup(e, m.name, R)); } kotor.push(kunci); }
    });
    for (const [k, w] of wujud) if (!pakai.has(k)) { lepasWujud(w); wujud.delete(k); kotor.push(k); }
    for (const [k, m] of bahanSaku) if (!m.userData.dipakai) { m.dispose(); bahanSaku.delete(k); }
    aturUbin(semua);
    // jahitan kantong yang tembus ke badan (saku ritsleting, bobok, miring)
    segarkanJejak(letakBaru, semua);
    grupSaku.updateWorldMatrix(true, true);      // saku yang baru dipasang langsung ikut letak modelnya, jadi klik yang datang sebelum gambar berikutnya pun kena
    if (kotor.length) { gambarBayang(letakBaru); gambarTutup(letakBaru); pitaKotor(); relief.gen++; }
    if (fx.relief.length) updateDesign(); else requestRender();      // bordir timbul di atas saku ikut dibangun ulang
  }
  // garis jahitan yang digambar di kain badan & kerah: jahitan kantong saku, jahitan tindas kerah Shanghai dan jahitan tepi ventilasi. Saat tergantung saku & kerahnya bagian dari model gantung, jadi kosong
  function segarkanJejak(L, paksa = false) {
    const gr = garisKerah().concat(garisCelah(), L.flatMap(([e, l]) => regang(e).jahit.map((j) => j.flatMap(([u, v]) => [l.X(u / 100, v / 100), l.Y(u / 100, v / 100)])))), sg = JSON.stringify(gr.map((g) => [...g.slice(0, 6), g[g.length >> 2 << 1], g[(g.length >> 2 << 1) + 1], ...g.slice(-2)].map((v) => +v.toFixed(2))));
    if (sg === sigGaris && !paksa) return; sigGaris = sg; garisBadan.D.fill(99); garisBadan.best.fill(1e9); for (const g of gr) tambahGaris(garisBadan, g); garisBadan.tex.needsUpdate = true;
  }
  function gambarBayang(L) {
    const x = bayangKanvas.getContext('2d'), k = bayangKanvas.width / S; x.shadowBlur = 0; x.globalAlpha = 1; x.fillStyle = '#000'; x.fillRect(0, 0, bayangKanvas.width, bayangKanvas.height);
    // hanya kaburannya yang dipakai (bentuknya digambar di luar kanvas), mengikuti garis luar kantong dan tutupnya: memudar halus tanpa tepi, termasuk di sudut miring / bulat
    const jauh = 2 * bayangKanvas.width; x.globalCompositeOperation = 'lighten'; x.shadowOffsetX = jauh;
    for (const [e, l] of L) { const [kuat, lebar] = jenisSaku(e.jenis).bayang; x.shadowColor = `rgb(${Math.round(255 * kuat)},0,0)`; x.shadowBlur = lebar * k * 2; for (const P of siluet(e)) { x.beginPath(); for (const [u, v] of P) x.lineTo(l.X(u / 100, v / 100) * k - jauh, l.Y(u / 100, v / 100) * k); x.closePath(); x.fill(); } }
    x.globalCompositeOperation = 'source-over'; x.shadowOffsetX = x.shadowBlur = 0; bayangTex.needsUpdate = true;
  }
  // saku yang menutupi titik badan ini: kursor di celah lipit saku mengenai badan di baliknya, tetapi tetap dihitung mengenai sakunya
  function sakuDi(pola, x, y) { for (const e of daftar) { const L = sisiSisi(e); for (let q = 0; q < L.length; q++) { if (L[q].pola !== pola) continue; const P = tapak(e, L[q]); let t = 0; for (let i = 0; i < P.length; i++) { const [a, b] = P[i], [c, d] = P[(i + 1) % P.length]; t += Math.sign((c - a) * (y - b) - (d - b) * (x - a)); } if (Math.abs(t) === P.length) return { id: e.id, cermin: !!q }; } } return null; }
  const letakSemua = () => daftar.flatMap((e) => sisiSisi(e).map((l) => [e, l]));
  const salin = (e) => ({ ...e, warna: e.warna && { ...e.warna } }), getSaku = () => daftar.filter((e) => e.id !== ID_LIDAH).map(salin);
  // seluruh susunan sekaligus; null = susunan awal (dua saku dada PDH), [] = tanpa saku
  function setSaku(list) {
    const L = entriLidah(); daftar.length = 0; for (const e of list || info.saku.bawaan) if (e.id !== ID_LIDAH) daftar.push(rapikan({ ...e, id: e.id ?? ++nomorSaku }));
    if (L) { const p = letakLidah(L); if (p) daftar.push(Object.assign(L, p)); }      // lidah punggung tetap ada, bergeser bila tempatnya dipakai saku
    nomorSaku = Math.max(nomorSaku, 0, ...daftar.map((e) => +e.id || 0)); asalLengan.clear(); terapkanSaku(); return getSaku();
  }
  // tanpa x, y: dicarikan tempat kosong (dada, bawah, tengah, punggung, lengan; saku pulpen mulai dari lengan). Kembali id, atau null bila tidak ada tempat
  function tambahSaku(opt = {}) {
    const coba = (e, jauh) => { const p = cariLetak(e, jauh); if (!p) return null; Object.assign(e, p); daftar.push(e); terapkanSaku(); return e.id; }, id = ++nomorSaku, j = jenisSaku(opt.jenis) || JENIS[0], tempat = [...info.saku.tempat].sort((a, b) => (b.nama === j.tempat) - (a.nama === j.tempat)); opt = { pasangan: j.pasangan_bawaan, ...opt };
    if (opt.x != null && opt.y != null) return coba(rapikan({ pola: 'depan', ...opt, id }), 30);
    for (const jauh of [1.6, 6]) for (const t of tempat) for (const u of opt.ukuran ? [opt.ukuran] : [undefined, 'kecil']) { const h = coba(rapikan({ ...opt, id, pola: t.pola, x: t.x, y: t.y, ukuran: u }), jauh); if (h != null) return h; }
    return null;
  }
  // ganti jenis / sudut / tutup / kunci / arah / ukuran / lebar / tinggi / lipit / warna / sisi ('kiri' | 'kanan' | 'keduanya'). lebar: null, tinggi: null = kembali ke ukuran normal. warna: { saku: '#..' } menambah, { saku: null } atau null = ikut warna umum lagi.
  // Bila tidak muat di tempatnya, digeser ke tempat sah terdekat; lebar & tinggi berhenti di ukuran terbesar yang masih muat. false = tidak ada tempat (tidak diubah)
  function ubahSaku(id, opt = {}) {
    if (id === ID_LIDAH) return setLidahPunggung(opt);
    const e = daftar.find((d) => d.id === id); if (!e) return false; const { sisi, ...lain } = opt, b = { ...e, ...lain, id }, ganti = opt.jenis && opt.jenis !== e.jenis; if (opt.warna) b.warna = { ...e.warna, ...opt.warna };
    if (ganti) { if (!opt.tutup) b.tutup = null; if (!opt.kunci) b.kunci = null; if (!opt.sudut) b.sudut = null; if (opt.lipit == null) b.lipit = null; } if (ganti || opt.ukuran) { b.lebar = opt.lebar ?? null; b.tinggi = opt.tinggi ?? null; }
    if (sisi === 'keduanya') b.pasangan = true;
    else if (sisi) { const s = kiriKanan(b); b.pasangan = false; if (s === 'tengah') b.x = tengahPola(b.pola) + ((sisi === 'kanan') === (b.pola === 'belakang') ? 12 : -12); else if (s !== sisi) Object.assign(b, seberang(b)); }
    rapikan(b); if (Object.keys(opt).every((k) => k === 'warna' || k === 'kunci')) { Object.assign(e, b); terapkanSaku(); return true; }      // letaknya tidak berubah
    const bebas = !ganti && !sisi && !opt.ukuran && (opt.lebar != null || opt.tinggi != null);
    if (bebas) {                               // penggeser ukuran: tumbuh sampai mentok
      let p = cariLetak(b, 2.5);
      if (!p) { const [w0, h0] = ukuranPakai(e), [w1, h1] = ukuranPakai(b); let lo = 0, hi = 1, baik = null; for (let q = 0; q < 6; q++) { const t = 0.5 * (lo + hi), c = rapikan({ ...b, lebar: w0 + (w1 - w0) * t, tinggi: h0 + (h1 - h0) * t }), z = cariLetak(c, 2.5); if (z) { baik = [c, z]; lo = t; } else hi = t; } if (!baik) return false; Object.assign(b, baik[0]); p = baik[1]; }
      Object.assign(e, b, p); terapkanSaku(); return true;
    }
    let p = cariLetak(b, 14); if (!p && opt.arah && b.arah !== 'tetap') { const [w0] = ukuranPakai(b), m = Math.max(10, jenisSaku(b.jenis).batas.lebar[0]); for (let w = Math.floor(w0) - 1; !p && w >= m; w--) { const c = rapikan({ ...b, lebar: w }); p = cariLetak(c, 14); if (p) Object.assign(b, c); } }      // arah ritsleting diganti: dipendekkan bila tidak ada ruang sepanjang itu
    if (!p && !opt.ukuran && jenisSaku(b.jenis).ukuran.kecil && b.ukuran === 'besar') { b.ukuran = 'kecil'; p = cariLetak(b, 14); } if (!p) return false;
    Object.assign(e, b, p); terapkanSaku(); return true;
  }
  // ukuran yang dipakai (cm): tinggi termasuk tutup; tampak = tinggi badan saku yang terlihat bila tanpa tutup; batas = [terkecil, terbesar] atau null bila tidak bisa diatur
  function ukuranSaku(id) {
    const e = daftar.find((d) => d.id === id); if (!e) return null; const j = jenisSaku(e.jenis), n = ukuranNormal(e), R = regang(e), kurang = e.tutup === 'tanpa' ? j.tanpa_kurang || 0 : 0;
    return { lebar: R.W, tinggi: R.H, tampak: Math.round((R.H - kurang) * 10) / 10, kurang, tutup: Math.round(R.T * 10) / 10, normal: { lebar: n.lebar_cm, tinggi: n.tinggi_cm }, khusus: e.lebar != null || e.tinggi != null, batas: j.batas };
  }
  // pindahkan pusat saku; { cermin: true } = x, y milik sisi pasangannya. Kembali letak yang dipakai (tempat sah terdekat) atau null
  function geserSaku(id, { pola, x, y, cermin = false }) {
    if (id === 'ventilasi') return geserCelah({ pola, x, y }); if (id === ID_LIDAH) return geserLidah({ pola, x, y, cermin });
    const e = daftar.find((d) => d.id === id); if (!e) return null; const b = { ...e, pola: pola || e.pola, x, y };
    if (cermin && e.pasangan) Object.assign(b, seberang(b));
    const p = cariLetak(b, 8); if (!p) return null; Object.assign(e, { pola: b.pola }, p); terapkanSaku(); return salin(e);
  }
  function hapusSaku(id) { if (id === 'ventilasi') return setVentilasi({ jenis: 'tanpa' }); if (id === ID_LIDAH) return setLidahPunggung('tanpa'); const i = daftar.findIndex((d) => d.id === id); if (i < 0) return false; daftar.splice(i, 1); terapkanSaku(); return true; }
  // letak tiap sisi di kanvas: pusat, sudut (derajat, searah jarum jam di kanvas), tapak (cm)
  function letakSaku(id) { if (id === 'ventilasi') return letakCelah(); const e = daftar.find((d) => d.id === id); return e ? sisiSisi(e).map((l, q) => ({ pola: l.pola, x: l.x, y: l.y, sudut: (-l.dasar * 180) / Math.PI, cermin: !!q, tapak: tapak(e, l), ruang: ruang(e, l) })) : []; }
  const kiriKanan = (l) => { if (!diBadan(l.pola)) return l.pola === 'lengan_kiri' ? 'kiri' : 'kanan'; const d = (l.x - tengahPola(l.pola)) * (l.pola === 'depan' ? 1 : -1); return d > 1 ? 'kiri' : d < -1 ? 'kanan' : 'tengah'; };      // sisi pemakai
  // area cetak yang sedang tersedia: badan saku yang tampil + area badan yang tidak tertutup saku
  function getAreaCetak() {
    const T = daftar.filter((e) => e.id !== ID_LIDAH).flatMap((e) => sisiSisi(e).map((l) => ({ e, l, poly: tapak(e, l) }))), koma = (v) => String(Math.round(v * 2) / 2).replace('.', ',');
    // area di badan: yang tertutup saku tidak ditawarkan; ganti = area kecil yang tidak perlu ditawarkan lagi bila area ini kosong (tanpa saku dada: seluruh dada, bukan hanya di atas sakunya)
    const bebas = info.area_badan.filter((z) => { const R = [[z.x_cm, z.y_cm], [z.x_cm + z.w_cm, z.y_cm], [z.x_cm + z.w_cm, z.y_cm + z.h_cm], [z.x_cm, z.y_cm + z.h_cm]]; return !T.some((t) => t.l.pola === z.pola && renggang(R, t.poly) < -0.6); }), digantikan = new Set(bebas.map((z) => z.ganti));
    const badan = bebas.filter((z) => !digantikan.has(z.id)).map(({ di_atas_saku: a, ganti: _g, ...z }) => (!a || T.some((t) => t.l.pola === z.pola && t.poly.some(([x, y]) => Math.abs(x - z.x_cm - z.w_cm / 2) < 9 && y > z.y_cm + z.h_cm && y < z.y_cm + z.h_cm + 4)) ? z : { ...z, nama: a })).map(sisihkanLidah).filter(Boolean);      // tidak ada saku tepat di bawahnya: bukan 'Atas Saku' lagi
    const pada = T.flatMap(({ e, l }) => {
      const a = regang(e).area; if (!a) return []; const u = [a[0][0], a[1][0]], v = [a[0][1], a[2][1]], w = u[1] - u[0], h = v[1] - v[0], cx = l.X((u[0] + u[1]) / 200, (v[0] + v[1]) / 200), cy = l.Y((u[0] + u[1]) / 200, (v[0] + v[1]) / 200); if (w < 5 || h < 3) return [];
      const daerah = !diBadan(l.pola) ? 'lengan' : l.pola === 'belakang' ? 'punggung' : l.y < 45 ? 'dada' : l.y < 56 ? 'tengah' : 'bawah';
      return [{ id: `saku_${e.id}_${l.pola}_${kiriKanan(l)}`, nama: `Di saku ${daerah} ${kiriKanan(l)} (${koma(w)}×${koma(h)} cm)`, pola: l.pola, saku: e.id, x_cm: cx - w / 2, y_cm: cy - h / 2, w_cm: w, h_cm: h, rot: Math.round((-l.th * 180) / Math.PI) }];
    });
    return [...badan, ...pada];
  }
  // --- ventilasi punggung (versi 6.2): celah jalan udara. Kain atas menumpang di kain bawah dan tepinya terangkat sedikit; puring jala di baliknya ---
  // Jala badan dipotong tepat di sepanjang tepi celah lalu kain di balik tepinya diangkat, jadi warna, garis jahitan, desain, bordir, pita dan bayangan menyambung sendiri tanpa shader tambahan.
  // Tampilan gantung (etalase) tidak memakai ventilasi; pilihannya tetap diingat.
  const CELAH = info.ventilasi, salinCelah = (v) => JSON.parse(JSON.stringify(v)), celah = { jenis: 'tanpa', ...salinCelah(CELAH.bawaan), warna: CELAH.warna }, grupCelah = new THREE.Group(); grupCelah.name = 'Ventilasi'; model.add(grupCelah);
  let C_ = null, halangan = [], badanAsli = null, sigCelah = '';      // C_ = ukuran celah yang terpasang; halangan = daerah di punggung yang tidak boleh ditempati saku; badanAsli = jala badan sebelum dipotong
  const halusC = (t) => { t = jepit(t, 0, 1); return t * t * (3 - 2 * t); }, bentukLancip = (t) => Math.pow(jepit(1 - Math.sqrt(t * t + 0.0009) + 0.0004, 0, 1), 1.12);
  // puring jala: lubang bundar berselang-seling (jarak 3 mm) di antara rajutan halus. Ubinnya 12 x 10,39 mm; dari jauh melebur sendiri lewat mipmap
  const bahanPuring = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.95, metalness: 0, vertexColors: true, map: new THREE.Texture() }), JALA_MM = [12, 10.392]; bahanPuring.name = 'Ventilasi_Jala';
  const warnaiPuring = () => { bahanPuring.color.set(celah.warna); for (const k of ['r', 'g', 'b']) bahanPuring.color[k] = (bahanPuring.color[k] + 0.018) * 1.3; };
  function siapkanPuring() {
    if (bahanPuring.map.image) return; const n = 256, D = new Uint8Array(n * n * 4), P = [3, 5.196];
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const X = ((x + 0.5) / n) * JALA_MM[0], Y = ((y + 0.5) / n) * JALA_MM[1], d = Math.min(...[0, 0.5].map((g) => Math.hypot(((X / P[0] + g + 0.5) % 1 - 0.5) * P[0], ((Y / P[1] + g + 0.5) % 1 - 0.5) * P[1])));
      const lub = 1 - halusC((d - 0.86) / 0.12), a = (2 * Math.PI * 22 * x) / n, b = (2 * Math.PI * 19 * y) / n, rajut = 0.5 + 0.5 * Math.cos(a + b) * Math.cos(a - b), v = Math.round((255 * (0.78 + 0.52 * rajut) * (1 - 0.86 * lub)) / 1.3), q = 4 * (y * n + x); D[q] = D[q + 1] = D[q + 2] = v; D[q + 3] = 255;
    }
    const t = new THREE.DataTexture(D, n, n, THREE.RGBAFormat, THREE.UnsignedByteType); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.NoColorSpace; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = Math.min(8, maxAniso);
    t.repeat.set((S * 10) / JALA_MM[0], (S * 10) / JALA_MM[1]); t.flipY = false; t.needsUpdate = true; bahanPuring.map.dispose(); bahanPuring.map = t;
  }
  // jala badan yang asli: angka per titik, segitiga punggung & lainnya, dan kisi 1 cm untuk mencari segitiga di satu titik kanvas
  function siapkanBadan() {
    const m = meshes.find((q) => q.userData.part === 'Badan' && q.userData.outer); if (badanAsli?.mesh === m) return badanAsli;
    const g = m.geometry, ambilan = (a, k) => { const t = g.attributes[a], A = new Float32Array(t.count * k); for (let i = 0; i < t.count; i++) for (let e = 0; e < k; e++) A[i * k + e] = t.getComponent(i, e); return A; };
    const pos = ambilan('position', 3), nrm = ambilan('normal', 3), uv = ambilan('uv', 2), col = ambilan('color', 4), I = g.index.array, [rx, ry, rw, rh] = info.pola.belakang.rect_cm, blk = [], lain = []; for (let i = 0; i < uv.length; i++) uv[i] *= S;
    const dlm = (i) => uv[2 * i] > rx - 0.5 && uv[2 * i] < rx + rw + 0.5 && uv[2 * i + 1] > ry - 0.5 && uv[2 * i + 1] < ry + rh + 0.5; for (let t = 0; t < I.length; t += 3) (dlm(I[t]) && dlm(I[t + 1]) && dlm(I[t + 2]) ? blk : lain).push(I[t], I[t + 1], I[t + 2]);
    const x0 = Math.floor(rx) - 1, y0 = Math.floor(ry) - 1, nx = Math.ceil(rw) + 3, ny = Math.ceil(rh) + 3, sel = Array.from({ length: nx * ny }, () => []);
    for (let t = 0; t < blk.length; t += 3) { const u = [0, 1, 2].map((e) => uv[2 * blk[t + e]]), v = [0, 1, 2].map((e) => uv[2 * blk[t + e] + 1]); for (let y = Math.floor(Math.min(...v)); y <= Math.floor(Math.max(...v)); y++) for (let x = Math.floor(Math.min(...u)); x <= Math.floor(Math.max(...u)); x++) if (x >= x0 && x < x0 + nx && y >= y0 && y < y0 + ny) sel[(y - y0) * nx + x - x0].push(t); }
    return (badanAsli = { mesh: m, geo: g, n: pos.length / 3, pos, nrm, uv, col, blk: Uint32Array.from(blk), lain: Uint32Array.from(lain), x0, y0, nx, ny, sel });
  }
  // titik kain asli (tanpa angkatan) di X, Y punggung; k: 0-2 posisi di jalanya, 3-5 normal halus (panjang 1), 6 AO, 7-12 arah kanan & atas pola (m per cm)
  function kainPunggung(X, Y, k) {
    permukaan.ambil('belakang', X, Y, k); const nl = 1 / (Math.hypot(k[3], k[4], k[5]) || 1); k[3] *= nl; k[4] *= nl; k[5] *= nl; const B = siapkanBadan(), i = Math.floor(X) - B.x0, j = Math.floor(Y) - B.y0; if (i < 0 || j < 0 || i >= B.nx || j >= B.ny) return k;
    for (const t of B.sel[j * B.nx + i]) {
      const a = B.blk[t], b = B.blk[t + 1], c = B.blk[t + 2], U = B.uv, x1 = U[2 * b] - U[2 * a], y1 = U[2 * b + 1] - U[2 * a + 1], x2 = U[2 * c] - U[2 * a], y2 = U[2 * c + 1] - U[2 * a + 1], D = x1 * y2 - x2 * y1; if (Math.abs(D) < 1e-9) continue;
      const px = X - U[2 * a], py = Y - U[2 * a + 1], l1 = (px * y2 - x2 * py) / D, l2 = (x1 * py - px * y1) / D, l0 = 1 - l1 - l2; if (l0 < -1e-3 || l1 < -1e-3 || l2 < -1e-3) continue;
      for (let e = 0; e < 3; e++) k[e] = B.pos[3 * a + e] * l0 + B.pos[3 * b + e] * l1 + B.pos[3 * c + e] * l2; k[6] = B.col[4 * a] * l0 + B.col[4 * b] * l1 + B.col[4 * c] * l2; break;
    } return k;
  }
  // s = cm di balik tepi kain atas (positif = kain atas), so = cm dari tepi kain seberang (celah tegak; positif = kain seberang), e = cm dari ujung celah (positif = di antara kedua ujungnya)
  const bukaan = (C, q) => Math.max(0, (C.gap + 0.06) * (1 - q * q) - 0.06);      // celah tegak: lebar bukaannya (cm) di letak q (-1..1) sepanjang celah; menutup sedikit sebelum kedua ujungnya
  function celahDi(x, y, C = C_) {
    const X = Math.abs(x - C.cx); if (C.k === 3) { const q = jepit((y - C.yc) / C.hl, -1, 1); return [C.xs - bukaan(C, q) - X, X - C.xs, C.hl - Math.abs(y - C.yc)]; }
    return [C.y0 + C.D * bentukLancip(X / C.W) - y, -99, C.W - X];
  }
  function angkat(x, y, C = C_) {              // tinggi kain atas di atas kain bawah (m)
    let [s, , e] = celahDi(x, y, C); if (e <= 0 || s >= C.H) return 0; s = Math.max(0, s); const p = (1 - s / C.H) * (1 - s / C.H);
    if (C.k === 3) { const q = (y - C.yc) / C.hl; return (C.Lm * halusC(e / 0.6) + C.L * Math.pow(Math.max(0, 1 - q * q), 0.8)) * p; }
    const d = x - C.cx, t = d / C.W, ujung = halusC(e / (5 + 1.3 * Math.max(0, C.W - 22)));
    if (C.utuh) return (C.Lm * halusC(e / 0.8) + C.L * ujung * (0.86 + 0.24 * (1 - t * t) + 0.06 * Math.sin(d * 0.29 + 0.7))) * p;      // 1 lubang: paling terangkat di tengah
    return (C.Lm * halusC(e / 0.8) + C.L * ujung * (C.k === 1 ? 1 - 0.9 * Math.exp(-((d / 1.5) ** 2)) : 1 - 0.93 * Math.exp(-((d / 2.6) ** 2))) * (0.86 + 0.14 * Math.cos(d * 0.62 + 0.9))) * p;      // dikunci di tengah: 2 lubang
  }
  // tepi kain seberang (celah tegak): lipatan rendah dengan alur di garis jahitannya. cm dari tepi -> tinggi (mm)
  const LIPAT = [[0, 0.7], [0.05, 1.0], [0.12, 1.15], [0.3, 1.1], [0.48, 0.8], [0.62, 0.5], [0.76, 0.7], [0.95, 0.6], [1.15, 0.3], [1.35, 0]];
  function lipatan(x, y, C = C_) { const [, so, e] = celahDi(x, y, C); if (e <= 0 || so < -0.2 || so >= 1.35) return 0; const s = Math.max(0, so); let i = 0; while (s > LIPAT[i + 1][0]) i++; const [a, b] = [LIPAT[i], LIPAT[i + 1]]; return 0.001 * (a[1] + ((b[1] - a[1]) * (s - a[0])) / (b[0] - a[0])) * halusC(e / 0.7); }

  // --- ukuran & letak ---
  // cm dari titik kanvas ke jahitan lubang lengan & ke jahitan sisi (di garis pola punggung)
  let sisiPola = null;
  function jarakSisi(x, y) {
    if (sisiPola?.info !== info) {
      const P = info.garis_pola.belakang, cx = tengahPola('belakang'), [, ry, , rh] = info.pola.belakang.rect_cm, G = { info, lengan: [], sisi: [], lebar: new Map() };
      P.forEach((a, i) => { const b = P[(i + 1) % P.length], my = (a[1] + b[1]) / 2; if (Math.abs((a[0] + b[0]) / 2 - cx) > 18 && my > ry + 7.5 && my < ry + rh - 1) (my < info.ventilasi.ketiak_cm ? G.lengan : G.sisi).push([...a, ...b]); }); sisiPola = G;
    }
    const ke = (G) => { let m = 99; for (const [ax, ay, bx, by] of G) { const ex = bx - ax, ey = by - ay, t = jepit(((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey || 1), 0, 1); m = Math.min(m, Math.hypot(x - ax - t * ex, y - ay - t * ey)); } return m; }; return [ke(sisiPola.lengan), ke(sisiPola.sisi)];
  }
  // setengah lebar celah mendatar di tinggi y: sampai 1,25 cm dari jahitan lengan, atau sampai jahitan sisi di bawah ketiak
  function lebarCelah(y) {
    const cx = tengahPola('belakang'), k = y.toFixed(2); jarakSisi(cx, y); let W = sisiPola.lebar.get(k); if (W) return W; W = 30;
    for (const g of [-1, 1]) { let x = 19; while (x < W) { const [l, j] = jarakSisi(cx + g * x, y); if (l < 1.25 || j < 0.15) break; x += 0.1; } W = Math.min(W, x); } sisiPola.lebar.set(k, W); return W;
  }
  function ukurJenis(jenis, v) {               // ukuran celah di letak v, tanpa memperhitungkan pita
    const cx = tengahPola('belakang'); if (jenis === 'tegak') return { k: 3, cx, xs: v.x, yc: v.y, hl: v.panjang / 2, gap: 1.05, H: 4.6, L: 0.0058, Lm: 0.0010, D: 0, W: 0, y0: 0 };
    const D = jenis === 'lancip' ? CELAH.dalam_lancip_cm : 0; return { k: D ? 2 : 1, utuh: jenis === 'utuh', cx, y0: v.y, D, W: lebarCelah(v.y), H: 8, L: 0.0076, Lm: 0.0013, xs: 0, yc: 0, hl: 1, gap: 0 };
  }
  function sahTegak(v) { const cx = tengahPola('belakang'), h = v.panjang / 2; if (v.x < 6.5 || v.y - h < 11 || v.y + h > 72) return false; for (const g of [1, -1]) for (let i = 0; i <= 12; i++) if (permukaan.batas('belakang', cx + g * (v.x + 1), v.y - h + (2 * h * i) / 12) < 1) return false; return true; }
  function rapikanCelah(jenis, v) {            // letak yang boleh dan paling dekat dengan v
    const b = CELAH.batas; if (jenis !== 'tegak') return { y: jepit(Number.isFinite(+v.y) ? +v.y : CELAH.bawaan[jenis].y, b[jenis][0], b[jenis][1]) };
    const p = jepit(+v.panjang, b.panjang[0], b.panjang[1]), w = { x: jepit(Math.abs(+v.x), 6.5, 24), y: jepit(+v.y, 11 + p / 2, 72 - p / 2), panjang: p }; if (!Object.values(w).every(Number.isFinite)) return null; if (sahTegak(w)) return w;
    for (let r = 0.4; r < 24; r += 0.4) for (let i = 0; i < 24; i++) { const a = (Math.PI * i) / 12, z = { ...w, x: w.x + r * Math.cos(a), y: w.y + r * Math.sin(a) }; if (sahTegak(z)) return z; } return null;
  }
  // Pita reflektif atau bis yang dijahit di atas celah menutup jalan udaranya: celah bergeser secukupnya (mendatar: naik / turun dari pita melingkar; tegak: ke samping dari pita bahu) dan kembali ke letak pilihan begitu pitanya dilepas
  function tertutupPita(C, L) {
    const T = _h; if (C.k !== 3) { const P = L.filter((b) => b.bentuk === 'badan'); if (!P.length) return false; for (let i = -10; i <= 10; i++) { const x = C.cx + (i / 10) * (C.W - 1.5), y = C.y0 + C.D * bentukLancip(Math.abs(x - C.cx) / C.W); permukaan.ambil('belakang', x, y - 1.7, T); const a = T[1] * 100; permukaan.ambil('belakang', x, y + 1, T); const b = T[1] * 100; if (P.some((q) => a > q.y0 && b < q.y0 + q.H)) return true; } return false; }
    const P = L.filter((b) => b.bentuk === 'bahu'); if (!P.length || !dasar?.bahu) return false;
    for (const g of [1, -1]) for (let i = 0; i <= 10; i++) { const q = -1 + i / 5, y = C.yc + q * C.hl, a = dariBahu(C.cx + g * (C.xs - bukaan(C, q) - 1.7), y), b = dariBahu(C.cx + g * (C.xs + 1), y); permukaan.ambil('belakang', C.cx + g * C.xs, y, T); if (a !== null && b !== null && P.some((p) => T[1] * 100 > p.belakang && Math.max(a, b) > -p.H / 2 && Math.min(a, b) < p.H / 2)) return true; } return false;
  }
  function ukurCelah(jenis = celah.jenis, v = celah[jenis]) {
    if (pakaiGantung(info) || !v || !(jenis in CELAH.bawaan)) return null; const p = rapikanCelah(jenis, v); if (!p) return null; const C = ukurJenis(jenis, p), L = susunPita(); if (!tertutupPita(C, L)) return C;
    const b = CELAH.batas[jenis]; for (let d = 0.2; d < 14; d += 0.2) for (const g of [1, -1]) { const w = jenis === 'tegak' ? { ...p, x: p.x + g * d } : { y: p.y + g * d }; if (jenis === 'tegak' ? !sahTegak(w) : w.y < b[0] - 2 || w.y > b[1] + 2) continue; const Z = ukurJenis(jenis, w); if (!tertutupPita(Z, L)) return Z; } return C;
  }
  // tempat yang dipakai celah: saku tidak bisa ditaruh di situ (segi banyak cembung)
  const kotakCelah = (C) => (!C ? [] : C.k === 3 ? [1, -1].map((g) => { const a = C.cx + g * (C.xs - 4.3), b = C.cx + g * (C.xs + 1.4), y0 = C.yc - C.hl - 0.6, y1 = C.yc + C.hl + 0.6; return { pola: 'belakang', poly: [[a, y0], [b, y0], [b, y1], [a, y1]] }; }) : [{ pola: 'belakang', poly: [[C.cx - C.W, C.y0 - 6.2], [C.cx + C.W, C.y0 - 6.2], [C.cx + C.W, C.y0 + 0.9], ...(C.D ? [[C.cx + 1, C.y0 + C.D + 0.9], [C.cx - 1, C.y0 + C.D + 0.9]] : []), [C.cx - C.W, C.y0 + 0.9]] }]);
  function garisCelah() {                      // jahitan tindas di tepi celah (cm kanvas), digambar bersama jahitan kantong saku. rapi = ujungnya memudar bersih (tidak tertutup saku)
    const C = C_, L = []; if (!C) return L; const B1 = 0.45, B2 = 1.25, W = C.W - 0.15, baris = (f, a, b, n) => { const g = []; g.rapi = true; for (let i = 0; i <= n; i++) g.push(...f(a + ((b - a) * i) / n)); L.push(g); return g; };
    if (C.k === 3) for (const g of [1, -1]) {  // satu jahitan mengelilingi celah (ujungnya sekaligus mengunci) dan satu lagi di dekat tepi yang terangkat
      const tepi = (s) => (y) => [C.cx + g * (C.xs - bukaan(C, jepit((y - C.yc) / C.hl, -1, 1)) - s), y], h = C.hl + 0.2, X = C.cx + g * (C.xs + 0.65);
      baris(tepi(B1), C.yc - C.hl + 0.55, C.yc + C.hl - 0.55, 40); const u = baris(tepi(B2), C.yc - h, C.yc + h, 44); u.unshift(X, C.yc, X, C.yc - h); u.push(X, C.yc + h, X, C.yc);
    } else if (C.D || C.utuh) for (const s of [B1, B2]) baris((x) => [C.cx + x, C.y0 + C.D * bentukLancip(Math.abs(x) / C.W) - s], -W, W, 120);
    else for (const g of [-1, 1]) {            // di tengah punggung jahitan atas berbelok turun: tepinya terkunci di situ
      baris((x) => [C.cx + g * x, C.y0 - B1], W, 1.15, 40); baris((x) => [C.cx + g * x, C.y0 - B2], W, 0.4, 40).push(C.cx + g * 0.4, C.y0 - 0.2);
    }
    return L;
  }
  // garis jahitan punggung yang jatuh di dekat celah mendatar menyatu dengan tepi celahnya: warna bagian atas berakhir tepat di tepi kain yang terangkat
  const garisMenyatu = (C = C_) => { const s = seams.belakang, g = GJ.belakang; if (!C || C.k === 3 || !g || !s.on) return false; const y = g.y_atas_pola_cm + s.heightCm; return y > C.y0 - 3 && y < C.y0 + C.D + 3; };

  // --- bentuk 3D ---
  // garis & warna bagian atas badan di shader. uYokeB.x = 2: batas warnanya mengikuti tepi celah (kanal alpha warna vertex: 0 = kain di atas tepi)
  function aturGaris() {
    for (const [sisi, u, uc] of [['depan', shared.uYokeF, shared.uYokeColF], ['belakang', shared.uYokeB, shared.uYokeColB]]) {
      const g = GJ[sisi], s = seams[sisi]; if (!g) continue;
      u.value.set(s.on ? 1 : 0, (g.y_atas_pola_cm + s.heightCm) / S, g.x_cm[0] / S, g.x_cm[1] / S);
      uc.value.set(s.color || colors.Badan || '#ffffff');
    }
    if (garisMenyatu()) { shared.uYokeB.value.x = 2; shared.uYokeB.value.y = (C_.y0 + C_.D) / S; }
  }
  function lepasCelah() { for (const m of [...grupCelah.children]) { grupCelah.remove(m); m.geometry.dispose(); const i = meshes.indexOf(m); if (i >= 0) meshes.splice(i, 1); } }
  function bentukCelah(paksa = false) {        // sesuai C_. true = bentuk badannya berubah
    const C = C_, satu = garisMenyatu(C), sig = C ? JSON.stringify([C, satu]) : ''; if (sig === sigCelah && !paksa) return false; sigCelah = sig; lepasCelah();
    if (!C) { if (badanAsli && badanAsli.mesh.geometry !== badanAsli.geo) { const g = badanAsli.mesh.geometry; relief.segitiga.delete(g); badanAsli.mesh.geometry = badanAsli.geo; g.dispose(); } relief.gen++; pitaBasi(); aturGaris(); return true; }
    siapkanPuring(); const B = siapkanBadan(), n = B.n, tegak = C.k === 3, CAP = n + 16000, P = new Float32Array(CAP * 3), N = new Float32Array(CAP * 3), U = new Float32Array(CAP * 2), W = new Float32Array(CAP * 4), nilai = new Float32Array(CAP * 3), idx = [], k = new Float64Array(13); let m = n;
    P.set(B.pos); N.set(B.nrm); U.set(B.uv); W.set(B.col); const ukur = (i) => { const [s, so, e] = celahDi(U[2 * i], U[2 * i + 1], C); nilai[3 * i] = s; nilai[3 * i + 1] = so; nilai[3 * i + 2] = e; }, diukur = new Uint8Array(CAP);
    const salinTitik = (a) => { const i = m++; for (let e = 0; e < 3; e++) { P[3 * i + e] = P[3 * a + e]; N[3 * i + e] = N[3 * a + e]; nilai[3 * i + e] = nilai[3 * a + e]; } for (let e = 0; e < 4; e++) W[4 * i + e] = W[4 * a + e]; U[2 * i] = U[2 * a]; U[2 * i + 1] = U[2 * a + 1]; diukur[i] = 1; return i; };
    // titik di rusuk a-b tempat nilai f (0 = s, 1 = so) sama dengan v; dipakai bersama oleh kedua segitiga di rusuk itu
    const rusuk = new Map(), titikDi = (a, b, f, v) => {
      if (a > b) [a, b] = [b, a]; const kunci = `${a},${b},${f},${v}`; let i = rusuk.get(kunci); if (i !== undefined) return i; let lo = 0, hi = 1; const x0 = U[2 * a], y0 = U[2 * a + 1], dx = U[2 * b] - x0, dy = U[2 * b + 1] - y0, naik = nilai[3 * a + f] < v; for (let q = 0; q < 16; q++) { const t = 0.5 * (lo + hi); if (celahDi(x0 + dx * t, y0 + dy * t, C)[f] < v === naik) lo = t; else hi = t; }
      const t = 0.5 * (lo + hi); i = m++; for (let e = 0; e < 3; e++) { P[3 * i + e] = P[3 * a + e] + (P[3 * b + e] - P[3 * a + e]) * t; N[3 * i + e] = N[3 * a + e] + (N[3 * b + e] - N[3 * a + e]) * t; } for (let e = 0; e < 4; e++) W[4 * i + e] = W[4 * a + e] + (W[4 * b + e] - W[4 * a + e]) * t; U[2 * i] = x0 + dx * t; U[2 * i + 1] = y0 + dy * t; ukur(i); nilai[3 * i + f] = v; diukur[i] = 1; rusuk.set(kunci, i); return i;
    };
    const belah = (Q, f, v) => {               // segi banyak -> [bagian f >= v, bagian f < v]
      const A = [], Z = [], at = Q.map((i) => nilai[3 * i + f] >= v); if (at.every(Boolean)) return [Q, null]; if (!at.some(Boolean)) return [null, Q];
      Q.forEach((i, q) => { const j = Q[(q + 1) % Q.length], u = at[q], w = at[(q + 1) % Q.length]; (u ? A : Z).push(i); if (u !== w) { const t = titikDi(i, j, f, v); A.push(t); Z.push(t); } }); return [A.length > 2 ? A : null, Z.length > 2 ? Z : null];
    };
    const keluar = (Q) => { for (let q = 1; q < Q.length - 1; q++) if (Q[0] !== Q[q] && Q[q] !== Q[q + 1] && Q[q + 1] !== Q[0]) idx.push(Q[0], Q[q], Q[q + 1]); };
    const iris = (Q, f, L) => { let sisa = Q; for (const v of L) { if (!sisa) return; const [a, z] = belah(sisa, f, v); if (z) keluar(z); sisa = a; } if (sisa) keluar(sisa); }, atasMap = new Map(), kainAtas = new Set();
    const naikkan = (Q) => Q.map((i) => { if (i < n) { kainAtas.add(i); return i; } let j = atasMap.get(i); if (j === undefined) { j = salinTitik(i); atasMap.set(i, j); kainAtas.add(j); } return j; });
    const LIRIS = LIPAT.slice(1).map((q) => q[0]);
    for (let t = 0; t < B.blk.length; t += 3) {
      const Q = [B.blk[t], B.blk[t + 1], B.blk[t + 2]]; for (const i of Q) if (!diukur[i]) { ukur(i); diukur[i] = 1; } const es = Math.max(...Q.map((i) => nilai[3 * i + 2])), s1 = Math.max(...Q.map((i) => nilai[3 * i]));
      if (es <= 0 && !satu) { keluar(Q); continue; } const [A, Z] = belah(Q, 0, 0); if (A) keluar(naikkan(A)); if (!Z) continue;
      if (tegak) { const [T, lepas] = belah(Z, 1, 0); if (!T) { if (!lepas || es <= 0) keluar(Z); continue; } if (Math.min(...T.map((i) => nilai[3 * i + 1])) > 1.4) keluar(T); else iris(T, 1, LIRIS); continue; }
      if (s1 < -1) { keluar(Z); continue; } let sisa = Z; for (const v of [-0.3, -0.8]) { if (!sisa) break; const [a, z] = belah(sisa, 0, v); if (a) keluar(a); sisa = z; } if (sisa) keluar(sisa);      // baris tambahan di bawah tepi: bayangan sentuhnya halus
    }
    if (m > CAP) { console.warn('pdh3d: ventilasi terlalu rumit'); C_ = null; return bentukCelah(true); }
    // angkat kain: titik digeser searah normal halus, normalnya dimiringkan sesuai lereng angkatannya. f = tinggi (m) di x, y; geser = langkah masuk ke kainnya supaya lereng di tepi diukur satu sisi
    const angkatTitik = (i, f, h, dalam) => {
      const x = U[2 * i], y = U[2 * i + 1], L = f(x, y); if (L <= 0) return; permukaan.ambil('belakang', x, y, k); const nl = 1 / (Math.hypot(k[3], k[4], k[5]) || 1), [ax, ay] = dalam(i, x), gx = (f(x + ax + h, y + ay) - f(x + ax - h, y + ay)) / (2 * h), gy = (f(x + ax, y + ay - h) - f(x + ax, y + ay + h)) / (2 * h);
      const tx = gx / (k[7] * k[7] + k[8] * k[8] + k[9] * k[9]), ty = gy / (k[10] * k[10] + k[11] * k[11] + k[12] * k[12]); let l = 0; for (let e = 0; e < 3; e++) { P[3 * i + e] += k[3 + e] * nl * L; N[3 * i + e] -= k[7 + e] * tx + k[10 + e] * ty; l += N[3 * i + e] ** 2; } l = 1 / (Math.sqrt(l) || 1); for (let e = 0; e < 3; e++) N[3 * i + e] *= l;
    };
    const f1 = (x, y) => angkat(x, y, C), f2 = (x, y) => lipatan(x, y, C); for (const i of kainAtas) { if (nilai[3 * i + 2] > 0 && nilai[3 * i] < C.H) angkatTitik(i, f1, 0.12, (q, x) => { const g = Math.max(0, 0.14 - nilai[3 * q]); return tegak ? [x > C.cx ? -g : g, 0] : [0, -g]; }); if (satu) W[4 * i + 3] = 0; }
    if (tegak) for (let i = 0; i < m; i++) { if (diukur[i] && nilai[3 * i + 1] >= 0 && nilai[3 * i + 1] < 1.35 && nilai[3 * i] < 0 && nilai[3 * i + 2] > 0) angkatTitik(i, f2, 0.04, (q, x) => { const g = Math.max(0, 0.05 - nilai[3 * q + 1]); return [x > C.cx ? g : -g, 0]; }); }
    else for (let i = 0; i < m; i++) if (diukur[i] && !kainAtas.has(i) && nilai[3 * i] <= 0 && nilai[3 * i] > -3 && nilai[3 * i + 2] > 0) W[4 * i] *= 1 - 0.5 * halusC(nilai[3 * i + 2] / 1.5) * Math.exp(nilai[3 * i] / 0.35);      // bayangan sentuh di kain bawah
    for (let i = 0; i < 2 * m; i++) U[i] /= S;
    const g = new THREE.BufferGeometry(), I = new (m > 65535 ? Uint32Array : Uint16Array)(B.lain.length + idx.length); I.set(B.lain); I.set(idx, B.lain.length); for (const [a, A, s] of [['position', P, 3], ['normal', N, 3], ['uv', U, 2], ['color', W, 4]]) g.setAttribute(a, new THREE.BufferAttribute(A.slice(0, m * s), s)); g.setIndex(new THREE.BufferAttribute(I, 1));
    const lama = B.mesh.geometry; relief.segitiga.delete(lama); B.mesh.geometry = g; lama.dispose(); buatPuring(C, B);      // jala aslinya tetap di memori; salinannya di kartu grafis dilepas
    if (tegak) for (const sg of [1, -1]) { pinggir(C, (t) => [C.cx + sg * (C.xs - bukaan(C, t)), C.yc + t * C.hl], [-sg, 0], C.hl, false); pinggir(C, (t) => [C.cx + sg * C.xs, C.yc + t * C.hl], [sg, 0], C.hl, true); }
    else pinggir(C, (t) => [C.cx + t * C.W, C.y0 + C.D * bentukLancip(Math.abs(t))], [0, -1], C.W, false, satu);
    relief.gen++; pitaBasi(); aturGaris(); return true;
  }
  // puring jala: kain asli di balik kain atas, sedikit lebih dalam supaya tidak pernah tembus; makin ke dalam makin gelap. Menutup seluruh daerah yang terangkat
  function buatPuring(C, B) {
    const no = new Map(), asal = [], idx = [], k = new Float64Array(13), v = (i) => { let j = no.get(i); if (j === undefined) { no.set(i, (j = asal.length)); asal.push(i); } return j; };
    for (let t = 0; t < B.blk.length; t += 3) { let s0 = 99, s1 = -99, so = 99, e1 = -99; for (let q = 0; q < 3; q++) { const i = B.blk[t + q], [s, o_, e] = celahDi(B.uv[2 * i], B.uv[2 * i + 1], C); s0 = Math.min(s0, s); s1 = Math.max(s1, s); so = Math.min(so, o_); e1 = Math.max(e1, e); } if (e1 > -0.2 && s0 < C.H && (s1 > -0.1 || (C.k === 3 && so < 0.1))) idx.push(v(B.blk[t]), v(B.blk[t + 1]), v(B.blk[t + 2])); }
    const n = asal.length, P = new Float32Array(n * 3), N = new Float32Array(n * 3), U = new Float32Array(n * 2), W = new Float32Array(n * 4).fill(1);
    asal.forEach((i, j) => {
      const x = B.uv[2 * i], y = B.uv[2 * i + 1], s = celahDi(x, y, C)[0], a = 0.00025 + 0.0014 * halusC((s / C.H - 0.35) / 0.5), w = B.col[4 * i] * (1 - 0.7 * halusC((s - 0.2) / 1.4)); permukaan.ambil('belakang', x, y, k); const l = a / (Math.hypot(k[3], k[4], k[5]) || 1);
      for (let e = 0; e < 3; e++) { P[3 * j + e] = B.pos[3 * i + e] - k[3 + e] * l; N[3 * j + e] = B.nrm[3 * i + e]; W[4 * j + e] = w; } U[2 * j] = x / S; U[2 * j + 1] = y / S;
    });
    const g = new THREE.BufferGeometry(); for (const [a, A, s] of [['position', P, 3], ['normal', N, 3], ['uv', U, 2], ['color', W, 4]]) g.setAttribute(a, new THREE.BufferAttribute(A, s)); g.setIndex(idx);
    const m = new THREE.Mesh(g, bahanPuring); m.name = 'Ventilasi_puring'; m.receiveShadow = shadows; Object.assign(m.userData, { part: 'Ventilasi', outer: false, celah: true }); grupCelah.add(m); meshes.push(m);
  }
  // pinggir kain yang dilipat (tebal 1,9 mm): mulai 3 mm di bawah muka kain atas, membulat di tepinya, lalu menjadi sisi dalam kain atas sampai ke tempat ia menempel lagi. seberang = lipatan kain seberang celah tegak yang turun ke puring
  // Muka luarnya memakai bahan badan (warna, garis jahitan & desain ikut), sisi dalamnya bahan sisi dalam badan (tanpa desain)
  function pinggir(C, tepiDi, arah, setengah, seberang_, satu = false) {
    const H = C.H, X = seberang_ ? [[0.12, 0.0011, 0.12], [0.05, 0.00097, 0.05], [0, 0.00069, 0], [-0.04, 0.0003, -0.05], [-0.09, -0.0003, -0.1], [-0.2, -0.0010, -0.2], [-0.42, -0.0014, -0.42]]
      : [[0.3, -0.0002, 0.3], [0.12, -0.00012, 0.12], [0.02, -0.00003, 0.02], [-0.03, -0.0001, -0.03], [-0.068, -0.00035, -0.075], [-0.09, -0.0008, -0.12], [-0.09, -0.0012, -0.16], [-0.065, -0.0016, -0.2], [-0.02, -0.00185, -0.25], [0.05, -0.0019, 0.05], [0.4, -0.0019, 0.4], [0.9, -0.0018, 0.9], [1.6, -0.0016, 1.6], [0.52 * H, -0.0011, 0.52 * H], [0.72 * H, -0.0006, 0.72 * H], [0.92 * H, -0.0002, 0.92 * H]];      // cm masuk ke kain, m di atas muka kain, cm di pola
    const ns = Math.max(24, Math.round((2 * setengah) / 0.3)) + 1, nk = X.length, bagi = seberang_ ? nk - 1 : 8, P = new Float32Array(ns * nk * 3), U = new Float32Array(ns * nk * 2), W = new Float32Array(ns * nk * 4), k = new Float64Array(13), luar = [], dalam = [];
    for (let i = 0; i < ns; i++) {
      const t = -1 + (2 * i) / (ns - 1), [x0, y0] = tepiDi(t), L0 = angkat(x0 + arah[0] * 0.001, y0 + arah[1] * 0.001, C), f = seberang_ ? halusC(((1 - Math.abs(t)) * setengah) / 0.7) : 0;
      X.forEach(([s, dh, su], c) => {
        const x = x0 + arah[0] * s, y = y0 + arah[1] * s, L = s > 0 ? angkat(x, y, C) : L0, h = seberang_ ? dh * f : L + dh * jepit((L - 0.00005) / 0.0021, -0.1, 1), q = i * nk + c; kainPunggung(x, y, k); for (let e = 0; e < 3; e++) P[3 * q + e] = k[e] + k[3 + e] * h;
        U[2 * q] = (x0 + arah[0] * su) / S; U[2 * q + 1] = (y0 + arah[1] * su) / S; W.set([k[6] * (c < 7 ? 1 : Math.max(0.3, 0.62 - 0.1 * Math.max(0, s))), 1, 1, satu ? 0 : 1], 4 * q);
      });
    }
    for (let i = 0; i < ns - 1; i++) for (let c = 0; c < nk - 1; c++) { const a = i * nk + c, b = a + nk; (c < bagi ? luar : dalam).push(a, b, a + 1, b, b + 1, a + 1); }
    const g = new THREE.BufferGeometry(), semua = luar.concat(dalam); for (const [a, A, s] of [['position', P, 3], ['uv', U, 2], ['color', W, 4]]) g.setAttribute(a, new THREE.BufferAttribute(A, s)); g.setIndex(semua); g.computeVertexNormals();
    { const G = g.attributes.normal.array, [x, y] = tepiDi(0); permukaan.ambil('belakang', x, y, k); const q = ((ns >> 1) * nk + (seberang_ ? 1 : 2)) * 3; if (G[q] * k[3] + G[q + 1] * k[4] + G[q + 2] * k[5] < 0) { for (let t = 0; t < semua.length; t += 3) { const z = semua[t]; semua[t] = semua[t + 1]; semua[t + 1] = z; } g.setIndex(semua); g.computeVertexNormals(); } }
    g.addGroup(0, luar.length, 0); if (dalam.length) g.addGroup(luar.length, dalam.length, 1);
    const m = new THREE.Mesh(g, dalam.length ? [mats.Badan.luar, mats.Badan.dalam] : mats.Badan.luar); if (!dalam.length) g.clearGroups(); m.name = seberang_ ? 'Ventilasi_seberang' : 'Ventilasi_pinggir'; m.castShadow = m.receiveShadow = shadows; m.raycast = () => {}; grupCelah.add(m);
  }

  // --- pakai ---
  // pasang celah C: saku punggung yang tertimpa digeser ke tempat kosong terdekat. false = tidak ada tempat (tidak ada yang berubah)
  function pasangCelah(C) {
    const lama = halangan, pindah = [], L = entriLidah(); halangan = kotakCelah(C); if (L) { const p = letakLidah(L); if (p) { pindah.push([L, L.x, L.y]); Object.assign(L, p); } }
    for (const e of daftar) if (e.pola === 'belakang' && !sah(e, tapakLain(e))) { const p = cariLetak(e, 20); if (p) { pindah.push([e, e.x, e.y]); Object.assign(e, p); } else { for (const [q, x, y] of pindah.reverse()) Object.assign(q, { x, y }); halangan = lama; return false; } }
    C_ = C; return true;
  }
  const lepasBadan = () => { badanAsli?.geo.dispose(); badanAsli = null; C_ = null; halangan = []; sigCelah = ''; lepasCelah(); };      // model diganti
  // sesudah model & peta permukaannya diganti: letak celah di badan yang baru, lalu saku mengikutinya, lalu bentuknya
  function celahBaru(geserSaku_) { pitaBasi(); C_ = ukurCelah(); halangan = kotakCelah(C_); geserSaku_?.(); bentukCelah(true); }
  // dipanggil setiap kali susunan pita berubah. true = celahnya bergeser, jala badannya baru
  function celahIkutPita() {
    if (!C_) return false; const C = ukurCelah(); if (!C || (Math.abs(C.y0 - C_.y0) < 1e-3 && Math.abs(C.xs - C_.xs) < 1e-3)) return false; if (!pasangCelah(C)) return false; bentukCelah(); return true;
  }
  // { jenis: 'tanpa' | 'utuh' (mendatar, 1 lubang dari ujung ke ujung) | 'lurus' (mendatar, dikunci di tengah: 2 lubang) | 'lancip' (tepinya meruncing di tengah) | 'tegak' (sepasang, kiri & kanan),
  //   utuh: { y }, lurus: { y }, lancip: { y }, tegak: { x (cm dari tengah punggung), y, panjang }, warna (puring jala) }. Semua kunci boleh sebagian. false = tidak ada tempat (tertutup saku punggung), tidak diubah
  function setVentilasi(opt = {}) {
    if (opt === false || opt === true || opt === null) opt = { jenis: opt ? 'utuh' : 'tanpa' }; if (typeof opt === 'string') opt = { jenis: opt }; const lama = salinCelah(celah); if (opt.jenis === 'tanpa' || opt.jenis in CELAH.bawaan) celah.jenis = opt.jenis; if (opt.warna) { celah.warna = opt.warna; warnaiPuring(); }
    const kembar = { utuh: 'lurus', lurus: 'utuh' }[celah.jenis]; if (kembar && kembar === lama.jenis) celah[celah.jenis].y = lama[kembar].y;      // 1 lubang <-> 2 lubang: tingginya tetap
    for (const j of Object.keys(CELAH.bawaan)) if (opt[j]) { const v = rapikanCelah(j, { ...celah[j], ...opt[j] }); if (v) celah[j] = v; }
    if (pakaiGantung(info)) return true; if (!pasangCelah(ukurCelah())) { Object.assign(celah, lama, { warna: celah.warna }); return false; }
    if (bentukCelah()) { terapkanSaku(); bangunPita(); } requestRender(); return true;
  }
  // masuk / turun = berapa cm celah yang tampil bergeser ke tengah / ke bawah dari letak pilihan, memberi tempat pita (0 = tepat di letak pilihan)
  const getVentilasi = () => { const b = (v) => Math.round(v * 10) / 10 || 0; return { ...salinCelah(celah), masuk: C_?.k === 3 ? b(celah.tegak.x - C_.xs) : 0, turun: C_ && C_.k !== 3 ? b(C_.y0 - celah[celah.jenis].y) : 0 }; };
  function ventDi(x, y) { if (!C_ || panelAt(x, y) !== 'belakang') return null; const [s, so, e] = celahDi(x, y); return e > -0.3 && (C_.k === 3 ? s < 1.8 && so < 1.1 : s > -0.9 && s < 2.4) ? { saku: 'ventilasi', cermin: C_.k === 3 && x < C_.cx } : null; }
  const sisiCelah = (x, y) => { if (!C_ || panelAt(x, y) !== 'belakang') return 0; const [s, , e] = celahDi(x, y); return e < 0.02 ? 0 : s >= 0 ? 1 : 2; };      // 1 = kain atas, 2 = kain bawah / seberang, 0 = tidak terpisah
  // cm dari titik kain ke tepi celah terdekat (99 = tidak ada celah): pita yang melintasi celah berakhir rapi di kedua tepinya
  function keTepiCelah(x, y) { if (!C_ || panelAt(x, y) !== 'belakang') return 99; const [s, so, e] = celahDi(x, y), d = C_.k === 3 ? Math.max(s, so) : Math.abs(s); return e >= 0 ? Math.max(0, d) : Math.hypot(Math.max(0, d), e); }
  function letakCelah() {                      // seperti letakSaku(): untuk garis bantu dan seretan. tepi = garis tepi kain yang terangkat (cm kanvas), untuk lembar produksi
    const C = C_; if (!C) return [];
    if (C.k === 3) return [1, -1].map((g) => { const a = C.cx + g * (C.xs - 1.9), b = C.cx + g * (C.xs + 1), y0 = C.yc - C.hl - 0.4, y1 = C.yc + C.hl + 0.4, P = [[a, y0], [b, y0], [b, y1], [a, y1]]; return { pola: 'belakang', x: C.cx + g * C.xs, y: C.yc, sudut: 0, cermin: g < 0, tapak: P, ruang: P, tepi: [[C.cx + g * C.xs, C.yc - C.hl], [C.cx + g * C.xs, C.yc + C.hl]] }; });
    const n = 40, P = [], T = (i, d) => { const t = -1 + (2 * i) / n; return [C.cx + t * C.W, C.y0 + C.D * bentukLancip(Math.abs(t)) + d]; }; for (let i = 0; i <= n; i++) P.push(T(i, 0.7)); for (let i = n; i >= 0; i--) P.push(T(i, -2)); return [{ pola: 'belakang', x: C.cx, y: C.y0, sudut: 0, cermin: false, tapak: P, ruang: P, tepi: Array.from({ length: n + 1 }, (_, i) => T(i, 0)) }];
  }
  function geserCelah({ pola, x, y }) { if (!C_ || (pola && pola !== 'belakang')) return null; const j = celah.jenis; return setVentilasi({ [j]: j === 'tegak' ? { x: Math.abs(x - C_.cx), y } : { y } }) ? getVentilasi() : null; }
  warnaiPuring();
  // --- lidah punggung (versi 6.3): lidah kain kecil seperti lidah bahu di punggung kiri, kanan, atau keduanya. Pangkalnya dijahit mati (kotak bersilang), ujung lancipnya dikancing, di antaranya sedikit terangkat ---
  // Di dalam penampil ia anggota istimewa daftar saku (id 'lidah_punggung'): tempat yang boleh, seretan, bayangan, jahitan dan tutup pitanya memakai mesin saku. getSaku() / setSaku() tidak menyebutnya.
  const LIDAH = info.lidah_punggung, ID_LIDAH = 'lidah_punggung', PUTAR_LIDAH = { mendatar: -90, miring: -45, tegak: 0 }, TEBAL_LIDAH = 0.0020;      // mendatar & miring: ujung lancip ke arah tengah punggung; tegak: ujung lancip ke bawah
  const JENIS_LIDAH = { id: 'lidah', nama: LIDAH.nama, bagian: [['lidah-kain'], ['lidah-kancing', 'kancing'], ['lidah-lubang', 'kancing'], ['lidah-jepret', 'besi']], ukuran: { normal: { nama: 'Normal', lebar_cm: LIDAH.bawaan.lebar, tinggi_cm: LIDAH.bawaan.panjang } },
    batas: { lebar: LIDAH.batas.lebar, tinggi: LIDAH.batas.panjang }, sudut: [], tutup: [], kunci: Object.keys(LIDAH.kunci), kunci_bawaan: LIDAH.bawaan.kunci, arah: [], lipit: false, bayang: [0.32, 0.45] };
  // lidah = pilihan terakhir pengguna, diingat walau sedang tidak dipasang. x, y di sini = letak yang diminta; yang tampil = tempat kosong terdekat darinya, jadi lidahnya kembali sendiri begitu tempat itu kosong lagi
  const lidah = { ...LIDAH.bawaan }, entriLidah = () => daftar.find((e) => e.id === ID_LIDAH), halusL = (t) => { t = jepit(t, 0, 1); return t * t * (3 - 2 * t); };
  const letakLidah = (e) => cariLetak({ ...e, x: tengahPola('belakang') + Math.sign(e.x - tengahPola('belakang')) * lidah.x, y: lidah.y }, 24);
  // penampang tertutup, dari tengah bawah lewat tepi kiri ke atas lalu tepi kanan: bagian datar atas (0..1), tepi membulat (derajat), bagian datar bawah
  const ATAS_L = [0, 0.3, 0.55, 0.7, 0.78, 0.84, 0.9, 0.95], TEPI_L = [0, 22.5, 45, 67.5, 90, 112.5, 135, 157.5, 180], BAWAH_L = [0.8, 0.45, 0], NJ_L = 2 * (ATAS_L.length + TEPI_L.length + BAWAH_L.length) - 1, NT_L = 38;
  function regangLidah(e) {
    const [W, H] = ukuranPakai(e), kunci = ['lidah', W, H, e.kunci].join('|'); let R = regangan.get(kunci); if (R) return R;
    const w = W / 2, lancip = 0.95 * w, d = 0.45, k1 = 1.9, hs = (k1 - d) / 2, ht = w - d, L = Math.hypot(lancip, w), x1 = H - (d * L + ht * lancip) / w, x2 = H - (d * L) / w, rekat = e.kunci === 'perekat', sb = x1 - hs, sa = d + hs, kancing = H - lancip - 0.45 - 0.2 * Math.max(0, 1.5 - w);      // cm dari pangkal; jahitan tindas d dari tepi
    const ujung = (a) => [a, -ht, x1, -ht, x2, 0, x1, ht, a, ht], garis = rekat ? [[k1, -ht, sb - hs, -ht], [k1, ht, sb - hs, ht], [x1, -ht, x2, 0, x1, ht]] : [ujung(k1)];
    const sama = (u, v) => [u, v], P = [[-w, H / 2], [w, H / 2], [w, lancip - H / 2], [0, -H / 2], [-w, lancip - H / 2]];
    R = { kunci, W, H, T: 0, tetap: false, buka: 0, g: 1, titik: sama, putar: sama, gx: () => 1, gy: () => 1, fh: (h) => h, dh: () => 1, bentuk: P, ruang: P, jahit: [], area: null, lembar: new Map(), ubin: { kotak: [0, H, -w, w], garis },
      lidah: { w, lancip, k1, kancing, tahan: rekat ? sb - hs - 0.25 : kancing, rekat },
      rekat: (o_) => [((rekat ? (sa + sb) / 2 : sa) + o_[0]) * 10, o_[1] * 10, hs * 10, ht * 10 + 64 * (rekat ? Math.round(((sb - sa) / 2) * 40) : 0)] };      // jahitan kotak bersilang: di pangkal, dan di perekatnya
    if (regangan.size > 60) regangan.delete(regangan.keys().next().value); regangan.set(kunci, R); return R;
  }
  function lembarLidah(nama, R) {               // lembar datar lidah seukuran R (m): u melintang, v memanjang (pangkal di atas), tinggi di atas kain
    let Q = R.lembar.get(nama); if (Q) return Q; const B = lembaran.get(nama), { H } = R, { w, lancip, k1, kancing, tahan, rekat } = R.lidah, G = 0.0026 * jepit((tahan - k1) / 4.6, 0.35, 1), sk = nama.endsWith('jepret');
    const dasarL = (s) => 0.0001 + G * Math.pow(Math.sin(Math.PI * jepit((s - k1) / (tahan - k1), 0, 1)), 0.9) + (rekat ? 0.0010 : 0.0001) * halusL((s - tahan + 0.7) / 0.7) + 0.0007 * halusL((s - H + lancip) / (0.8 * lancip));      // bawah lidah di atas kain
    if (B.jangkar) {                           // kancing: benda pustaka saku, dipindah ke muka atas lidah
      const v0 = (H / 2 - kancing) / 100, h0 = dasarL(kancing) + TEBAL_LIDAH - 0.00025, pos = B.pos.slice(), lok = B.lok.slice(); for (let i = 0; i < B.n; i++) { pos[3 * i + 1] += v0; pos[3 * i + 2] += h0; lok[2 * i + 1] += v0; }
      Q = { ...B, pos, lok, jangkar: [[0, v0]], alas: [h0] }; R.lembar.set(nama, Q); return Q;
    }
    const baris = [0, 0.015, 0.05, 0.1, 0.2, 0.45, 0.9, 1.4, k1, k1 + 0.35], a0 = k1 + 0.35, a1 = kancing - 0.6; for (let i = 1; i <= 11; i++) baris.push(a0 + ((a1 - a0) * i) / 12); baris.push(a1, kancing - 0.3, kancing, kancing + 0.3); for (const q of [-0.03, 0.04, 0.14, 0.26, 0.38, 0.5, 0.62, 0.73, 0.82, 0.89, 0.94, 0.975, 1]) baris.push(H - lancip * (1 - q));
    const n = B.n, pos = new Float32Array(n * 3), nrm = new Float32Array(n * 3), lok = new Float32Array(n * 2), lokUbin = new Float32Array(n * 2), warna = B.warna.slice(), tekan = rekat ? 0 : 1;
    baris.forEach((s, i) => {
      const sisa = H - s, hw = Math.max(0.0008, Math.min(w - 0.12 * (1 - Math.sqrt(1 - (1 - Math.min(s / 0.12, 1)) ** 2)), (sisa * w) / lancip)), tutup = Math.max(0.05, Math.sqrt(1 - (1 - Math.min(s / 0.1, 1)) ** 2)), r = Math.min(0.5 * TEBAL_LIDAH * tutup, 0.0092 * hw), hb = dasarL(s) + 0.5 * TEBAL_LIDAH - r, datar = hw - 100 * r;
      const gembung = 0.0002 + 0.00035 * halusL((s - k1 + 0.1) / 1.2) * halusL(sisa / (1.3 * lancip)), T = [];
      for (const f of ATAS_L) { const y = f * datar, tepi = Math.min(hw - y, (sisa * w) / Math.hypot(w, lancip)); T.push([y, hb + 2 * r + (r > 0.0004 ? gembung * (1 - f * f) - 0.00025 * Math.exp(-(((tepi - 0.45) / 0.12) ** 2)) * (s > k1 ? 1 : 0) - 0.0005 * tekan * Math.exp(-((s - kancing) ** 2 + y * y) / 0.4) : 0), 1]); }
      for (const p of TEPI_L) { const a = (p * Math.PI) / 180; T.push([datar + 100 * r * Math.sin(a), hb + r + r * Math.cos(a), p <= 45 ? 1 : p <= 90 ? 0.9 : p <= 135 ? 0.7 : 0.5]); } for (const f of BAWAH_L) T.push([f * datar, hb, 0.45]);
      const B2 = [...T.map(([y, h, a]) => [-y, h, a]).reverse(), ...T.slice(1)];
      B2.forEach(([y, h, a], j) => { const q = i * NJ_L + j; pos[3 * q] = y / 100; pos[3 * q + 1] = (H / 2 - s) / 100; pos[3 * q + 2] = h; lok[2 * q] = y / 100; lok[2 * q + 1] = (H / 2 - s) / 100; lokUbin[2 * q] = s / 100; lokUbin[2 * q + 1] = y / 100; warna[4 * q] = a * (tekan && a === 1 ? 1 - 0.6 * (1 - halusL((Math.hypot(s - kancing, y) - 0.15) / 0.95)) : 1); });
    });
    const ambil = (i, j, e) => pos[3 * (jepit(i, 0, NT_L - 1) * NJ_L + jepit(j, 0, NJ_L - 1)) + e];
    for (let i = 0; i < NT_L; i++) for (let j = 0; j < NJ_L; j++) {
      const a = [0, 1, 2].map((e) => ambil(i + 1, j, e) - ambil(i - 1, j, e)), b = [0, 1, 2].map((e) => ambil(i, j + 1, e) - ambil(i, j - 1, e)), N = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], l = Math.hypot(...N), q = 3 * (i * NJ_L + j);
      if (l > 1e-14) for (let e = 0; e < 3; e++) nrm[q + e] = N[e] / l; else nrm[q + 2] = 1;
    }
    Q = { ...B, pos, nrm, lok, lokUbin, warna }; R.lembar.set(nama, Q); return Q;
  }
  function siapkanLidah() {                    // dipanggil muatPustaka(): satu lembar kain, dan kancing yang sama dengan milik tutup saku (sebelum kancing itu dimiringkan mengikuti tutupnya)
    const n = NT_L * NJ_L, idx = [], warna = new Float32Array(n * 4); for (let i = 0; i < n; i++) warna[4 * i + 3] = 1;      // hijau 0: desain di kanvas tidak tercetak di lidah
    for (let i = 0; i < NT_L - 1; i++) for (let j = 0; j < NJ_L - 1; j++) { const a = i * NJ_L + j, b = a + NJ_L; idx.push(a, b, b + 1, a, b + 1, a + 1); }
    const maju = Uint32Array.from(idx), bal = maju.slice(); for (let i = 0; i < bal.length; i += 3) { const t = bal[i]; bal[i] = bal[i + 1]; bal[i + 1] = t; }
    lembaran.set('lidah-kain', { n, jangkar: null, dekat: null, alas: null, pos: new Float32Array(n * 3), nrm: new Float32Array(n * 3), warna, lok: new Float32Array(n * 2), ubin: 'lidah', idx: new THREE.BufferAttribute(maju, 1), bal: new THREE.BufferAttribute(bal, 1), part: 'LidahPunggung', desain: false }); pustaka.lembar['lidah-kain'] = 'lidah';
    for (const k of ['kancing', 'lubang', 'jepret']) {      // dipusatkan di titik nol dengan alas di tinggi nol
      const A = lembaran.get(`tempel-${k}`), [u0, v0] = A.jangkar[0], h0 = A.alas[0], pos = A.pos.slice(), lok = A.lok.slice(), nama = `lidah-${k}`;
      for (let i = 0; i < A.n; i++) { pos[3 * i] -= u0; pos[3 * i + 1] -= v0; pos[3 * i + 2] -= h0; lok[2 * i] -= u0; lok[2 * i + 1] -= v0; }
      lembaran.set(nama, { ...A, pos, lok, jangkar: [[0, 0]], alas: [0], dekat: new Uint8Array(A.n), st: null }); pustaka.lembar[nama] = null; pustaka.kaku[nama] = [[0, 0]];
    }
  }
  // seluruh lidah berada di satu sisi punggung, tidak melewati garis tengah
  const satuSisi = (L, T) => L.every((l, q) => T[q].every(([x]) => (l.cermin ? -1 : 1) * (x - tengahPola('belakang')) > 0.5));
  // titik kanvas (cm) yang tertutup lidah: bordir timbul di bawahnya direbahkan. m = batasnya, cm di luar tepi lidah (negatif = di dalam, jadi lerengnya tersembunyi). null = tidak ada lidah
  function bawahLidah() {
    const e = entriLidah(); if (!e || pakaiGantung(info)) return null; const { H, W, lidah: { lancip } } = regang(e), L = sisiSisi(e), w = W / 2;
    return (x, y, m) => L.some((l) => { const a = x - l.x, b = l.y - y, u = Math.abs(a * l.c + b * l.s), s = H / 2 - (b * l.c - a * l.s); return s > -m && s < H + 1.4 * m && u < Math.min(w + m, ((H + 1.4 * m - s) * w) / lancip); });
  }
  // Kainnya dipotong searah lidah: UV-nya lurus di sepanjang lidah, di luar tepi kanvas (150 cm ke atas) supaya tidak pernah bertemu desain, efek bordir atau jahitan badan. kanvasLidah: titik di muka lidah -> kanvas pola (cm)
  const LURUS_X = [160, 175], LURUS_Y = 75, uvLidah = (l, u, v) => [(l.lurus + 100 * l.k * u) / S, (LURUS_Y - 100 * v) / S], kanvasLidah = (l, xCm, yCm) => { const u = (xCm - l.lurus) / (100 * l.k), v = (LURUS_Y - yCm) / 100; return [l.X(u, v), l.Y(u, v)]; };

  // area cetak punggung yang sebagian tertutup lidah: disusutkan ke sisa utuh yang terbesar (lebih sempit tetapi tetap di tengah, atau mulai di bawahnya, atau berakhir di atasnya). null = sisanya terlalu kecil
  function sisihkanLidah(z) {
    const e = entriLidah(), SL = 0.4; if (!e || z.pola !== 'belakang') return z; const R = [[z.x_cm, z.y_cm], [z.x_cm + z.w_cm, z.y_cm], [z.x_cm + z.w_cm, z.y_cm + z.h_cm], [z.x_cm, z.y_cm + z.h_cm]], P = sisiSisi(e).map((l) => tapak(e, l)).filter((q) => renggang(R, q) < -0.1).flat(); if (!P.length) return z;
    const cx = z.x_cm + z.w_cm / 2, bulat = (v) => Math.floor(v * 2) / 2, w = bulat(2 * (Math.min(...P.map((q) => Math.abs(q[0] - cx))) - SL)), y0 = Math.max(...P.map((q) => q[1])) + SL, b = bulat(z.y_cm + z.h_cm - y0), a = bulat(Math.min(...P.map((q) => q[1])) - SL - z.y_cm);
    const [A] = [{ w_cm: w, h_cm: z.h_cm, x_cm: cx - w / 2 }, { w_cm: z.w_cm, h_cm: b, y_cm: z.y_cm + z.h_cm - b }, { w_cm: z.w_cm, h_cm: a }].filter((q) => q.w_cm >= 8 && q.h_cm >= 3).sort((p, q) => q.w_cm * q.h_cm - p.w_cm * p.h_cm); if (!A) return null;
    const koma = (v) => String(v).replace('.', ','), b2 = (v) => Math.round(v * 100) / 100, H = { ...z, ...A }; return { ...H, x_cm: b2(H.x_cm), y_cm: b2(H.y_cm), nama: z.nama.replace(/\([^)]*\)/, `(${koma(A.w_cm)}\u00d7${koma(A.h_cm)} cm)`) };
  }

  // { sisi: 'tanpa' | 'kiri' | 'kanan' | 'keduanya' (sisi pemakai), arah: 'mendatar' | 'miring' | 'tegak', kunci: 'kancing' | 'besi' | 'perekat', panjang, lebar (cm),
  //   x (cm dari tengah punggung ke tengah lidah), y (cm kanvas, tengah lidah), warna (null = ikut lidah bahu) }. Semua kunci boleh sebagian; 'kiri' atau null saja juga boleh.
  // Yang tidak muat digeser ke tempat kosong terdekat. false = tidak ada tempat, tidak ada yang berubah
  function setLidahPunggung(opt = {}) {
    if (opt == null || opt === false) opt = { sisi: 'tanpa' }; else if (typeof opt === 'string') opt = { sisi: opt }; if ('warna' in opt) setPartColor('LidahPunggung', opt.warna || null);
    const kini = getLidahPunggung(), b = { ...lidah, ...kini, x: lidah.x, y: lidah.y }, pilih = (k, daftar_) => { if (daftar_ && opt[k] in daftar_) b[k] = opt[k]; }, angka = (k) => { if (opt[k] != null && Number.isFinite(+opt[k])) b[k] = +opt[k]; };
    pilih('sisi', LIDAH.sisi); pilih('arah', LIDAH.arah); pilih('kunci', LIDAH.kunci); ['panjang', 'lebar', 'x', 'y'].forEach(angka); b.panjang = jepit(b.panjang, ...LIDAH.batas.panjang); b.lebar = jepit(b.lebar, ...LIDAH.batas.lebar); const kotak = info.pola.belakang.rect_cm; b.x = jepit(Math.abs(b.x), 0, kotak[2] / 2); b.y = jepit(b.y, kotak[1], kotak[1] + kotak[3]);
    const simpan = () => { for (const k of Object.keys(LIDAH.bawaan)) lidah[k] = b[k]; }, i = daftar.findIndex((e) => e.id === ID_LIDAH);
    if (b.sisi === 'tanpa') { const s = kini.sisi; simpan(); if (i >= 0) { daftar.splice(i, 1); asalLengan.delete(ID_LIDAH); } if (s !== 'tanpa') terapkanSaku(); return true; }
    const e = rapikan({ id: ID_LIDAH, jenis: 'lidah', ukuran: 'normal', lebar: b.lebar, tinggi: b.panjang, kunci: b.kunci, warna: null, pasangan: b.sisi === 'keduanya', putar: PUTAR_LIDAH[b.arah], pola: 'belakang', x: tengahPola('belakang') + (b.sisi === 'kiri' ? -1 : 1) * b.x, y: b.y }), p = cariLetak(e, 24);
    if (!p) return false; Object.assign(e, p); simpan(); if (i >= 0) daftar[i] = e; else daftar.push(e); terapkanSaku(); return true;
  }
  function geserLidah({ pola, x, y, cermin }) {      // diseret: letak barunya menjadi letak pilihan. Kembali getLidahPunggung(), atau null bila tidak bisa di situ
    const e = entriLidah(); if (!e || (pola && pola !== 'belakang')) return null; const b = { ...e, x, y }; if (cermin && e.pasangan) Object.assign(b, seberang(b));
    const p = cariLetak(b, 8); if (!p) return null; Object.assign(e, p); lidah.x = Math.abs(p.x - tengahPola('belakang')); lidah.y = p.y; terapkanSaku(); return getLidahPunggung();
  }
  // letak & ukuran yang sedang tampil. geser = berapa cm ia bergeser dari letak pilihannya karena tempat itu sedang dipakai ventilasi atau saku (0 = tepat di sana)
  function getLidahPunggung() {
    const e = entriLidah(), w = colors.LidahPunggung && sendiri.has('LidahPunggung') ? colors.LidahPunggung : null, b = (v) => Math.round(v * 100) / 100; if (!e) return { ...lidah, x: b(lidah.x), y: b(lidah.y), sisi: 'tanpa', warna: w, geser: 0 }; const [lebar, panjang] = ukuranPakai(e);
    return { sisi: e.pasangan ? 'keduanya' : e.x < tengahPola('belakang') ? 'kiri' : 'kanan', arah: Object.keys(PUTAR_LIDAH).find((k) => PUTAR_LIDAH[k] === e.putar), kunci: e.kunci, panjang, lebar, x: b(Math.abs(e.x - tengahPola('belakang'))), y: b(e.y), warna: w, geser: b(Math.hypot(Math.abs(e.x - tengahPola('belakang')) - lidah.x, e.y - lidah.y)) };
  }

  let permukaanKini = petaPermukaan(info).berkas, permukaan = buatPermukaan(petaPermukaan(info), dataPermukaan);
  const siapkanSaku = async () => { if (!pustaka) { const [g, d] = await mintaSaku(); if (!pustaka) { pustaka = d; muatPustaka(g.scene); } } };      // tampilan gantung tidak memerlukannya: baru dimuat bila tidak tergantung
  if (dataSaku) await siapkanSaku();
  // --- lidah bahu (versi 6.4): terpasang (bawaan) atau dilepas. Bentuk, kancing dan lubang kancingnya bagian dari model; saat dilepas ketiganya tidak digambar, tidak bisa diklik dan tidak ikut dihitung.
  // Kain bahu di bawahnya sudah utuh, jadi yang tampak jahitan bahunya. Tampilan gantung selalu PDH bawaan: lidah bahunya selalu ada di sana ---
  const bahu = { on: o.lidahBahu !== false, jala: null, urut: 0, kancing: [], kotak: null }, bahuTampil = (inf = info) => bahu.on || !!pakaiGantung(inf);
  const diBahu = (x, y, z) => { const K = bahu.kotak; return !!K && Math.abs(x) > K[0] && Math.abs(x) < K[1] && y > K[2] && y < K[3] && z > K[4] && z < K[5]; };      // titik model (m) di sekitar lidah bahu kiri atau kanan
  function pasangBahu(inf, tombol) {           // sesudah model dipasang: kancing bahu dipindah ke ujung daftar segitiganya, jadi bisa tidak digambar tanpa menyentuh kancing lain
    bahu.jala = meshes.find((m) => m.userData.part === 'LidahBahu') || null; bahu.urut = meshes.indexOf(bahu.jala); bahu.kancing = []; bahu.kotak = null; if (!bahu.jala || pakaiGantung(inf)) return;
    const P = bahu.jala.geometry.attributes.position, K = [1e9, -1e9, 1e9, -1e9, 1e9, -1e9]; for (let i = 0; i < P.count; i++) [Math.abs(P.getX(i)), P.getY(i), P.getZ(i)].forEach((v, e) => { K[2 * e] = Math.min(K[2 * e], v); K[2 * e + 1] = Math.max(K[2 * e + 1], v); });
    bahu.kotak = K.map((v, i) => v + (i % 2 ? 0.01 : -0.01));
    for (const { geometry: g } of tombol) {
      const I = g.index.array, A = g.attributes.position, lain = [], milik = []; for (let i = 0; i < I.length; i += 3) (diBahu(A.getX(I[i]), A.getY(I[i]), A.getZ(I[i])) ? milik : lain).push(I[i], I[i + 1], I[i + 2]);
      if (milik.length) { I.set(lain); I.set(milik, lain.length); bahu.kancing.push({ g, n: lain.length }); }
    }
    tampilkanBahu(inf);
  }
  function tampilkanBahu(inf = info) {
    if (!bahu.jala) return; const t = bahuTampil(inf), i = meshes.indexOf(bahu.jala); bahu.jala.visible = t; if (t && i < 0) meshes.splice(bahu.urut, 0, bahu.jala); else if (!t && i >= 0) meshes.splice(i, 1);
    for (const { g, n } of bahu.kancing) g.setDrawRange(0, t ? Infinity : n);
  }
  function pasang(root, inf = info) {
    meshes.length = 0; lepasBadan(); const tombol = [];
    root.traverse((c) => {
      if (!c.isMesh) return;
      const [part, side] = (c.material.name || '').split('_');
      c.castShadow = c.receiveShadow = shadows;
      if (part === 'KancingLubang') { c.material.dispose(); c.material = btnHole; tombol.push(c); return; }
      if (!mats[part]) return;
      c.material.dispose();
      c.material = (side === 'Dalam' && mats[part].dalam) || (matsGantung[part] || mats[part]).luar || matsGantung[part];
      c.userData.part = part; c.userData.outer = side !== 'Dalam';
      meshes.push(c); if (part === 'Kancing') tombol.push(c);
    });
    pasangBahu(inf, tombol);
    if (isi) { model.remove(isi); isi.traverse((c) => { if (c.isMesh) c.geometry.dispose(); }); }
    isi = root; model.add(root); jalaKerah = buatKerah(inf); if (jalaKerah) { root.add(jalaKerah); meshes.push(jalaKerah); } for (const w of wujud.values()) meshes.push(...w.jala);
    relief.grup = []; relief.gen++;           // lapisan bordir timbul ikut mesh lama: dibangun ulang di updateDesign berikutnya
  }
  pasang(gltf.scene);
  const box = new THREE.Box3().setFromObject(model); if (info.model.depan_m && !pakaiGantung(info)) box.max.z = Math.max(box.max.z, info.model.depan_m); if (modelKerah(info)) box.max.y = modelKerah(info).model.atas_m;      // tebal bersama saku dada bawaan: letak model tidak bergantung pada susunan saku dan pilihan kerahnya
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
      const t = (G && G.label_titik) || modelKerah(inf)?.label_titik || inf.label?.titik || titikLabel, P = labelMesh.geometry.attributes.position;
      if (t && t.length === P.array.length) { P.array.set(t); P.needsUpdate = true; labelMesh.geometry.computeVertexNormals(); labelMesh.geometry.computeBoundingSphere(); }
    }
    if (G) {
      const gt = G.gantungan;
      inf.gantunganObj ??= await buatGantungan({ tetap: gt, L: gt.L ?? 19.4, g: gt.g ?? 1.3, logo: url(inf.label?.logo || 'tekstur/label_logo.png') });
      model.add(inf.gantunganObj); gantunganAktif = inf.gantunganObj;
      goyang = await pasangGoyang({ penampil: penampilAyun, gt, tombol: o.hangerButtons, lengan: G.ayunan?.lengan || 'panjang', ketiak: G.ayunan?.ketiak ?? 1.19 });
      goyang.mode = modeAyun; goyang.bolehSeret = dragMode === 'putar';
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
  let dirty = true, siap = false;      // siap = semua shader selesai disusun; sebelum itu tidak ada yang digambar (menggambar akan membekukan halaman)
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
  const colors = {}, sendiri = new Set(), WHITE = new THREE.Color(1, 1, 1);      // sendiri = bagian IKUT yang sudah diberi warna sendiri
  const asalWarna = (p) => (p === 'LidahPunggung' && !bahu.on ? 'Badan' : IKUT[p]);      // tanpa lidah bahu, lidah punggungnya ikut warna badan
  // garis jahitan mendatar di dada / punggung; bagian badan di atasnya bisa punya warna sendiri
  const TOP_PARTS = { BadanAtasDepan: 'depan', BadanAtasBelakang: 'belakang' };
  const seams = {};
  for (const sisi of ['depan', 'belakang']) seams[sisi] = { on: false, heightCm: GJ[sisi]?.turun_cm.bawaan ?? 12, color: null };
  function applySeams() {
    aturGaris(); if (C_ && bentukCelah()) { terapkanSaku(); bangunPita(); }      // garis punggung mulai / berhenti menyatu dengan tepi ventilasi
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
    return { on: s.on, heightCm: s.heightCm, color: s.color, menyatu: k === 'belakang' && garisMenyatu(), yCm: g.y_atas_pola_cm + s.heightCm, minCm: g.turun_cm.min, maxCm: g.turun_cm.maks, pola: g.pola, part: g.bagian_warna };
  }
  function setPartColor(part, hex) {
    if (TOP_PARTS[part]) { setSeam(TOP_PARTS[part], { color: hex }); return; }
    if (IKUT[part]) { if (hex) sendiri.add(part); else { sendiri.delete(part); hex = colors[asalWarna(part)]; } }
    const m = mats[part]; if (!m || !hex) return;
    colors[part] = hex; warnaiBahan(part, m.luar, hex); if (matsGantung[part]) warnaiBahan(part, matsGantung[part], hex);
    if (m.dalam) { m.dalam.color.set(hex).multiplyScalar(0.88); m.dalam.sheenColor.copy(m.luar.sheenColor).multiplyScalar(0.8); }   // sisi dalam sedikit lebih gelap
    if (part === 'Badan') { mats.Celah.luar.color.set(hex).multiplyScalar(0.10); applySeams(); }        // bagian atas yang tidak diberi warna sendiri ikut warna badan
    if (part === 'Ritsleting') warnaiBahan('Gigi', mats.Gigi.luar, hex);
    for (const p of Object.keys(IKUT)) if (asalWarna(p) === part && !sendiri.has(p)) setPartColor(p, null);
    requestRender();
  }
  // satu bahan: dipakai bersama atau salinan milik satu saku (lihat bahanUntuk)
  const buatBahan = (part) => (KAIN_SAKU.includes(part) ? makeMat(part, 'Luar') : part === 'Ritsleting' || part === 'Gigi' ? matRits(`${part}_Luar`, mats[part].luar.roughness) : mats[part].luar.clone());
  function warnaiBahan(part, m, hex) {
    m.color.set(hex); if (part === 'Ritsleting') m.color.multiplyScalar(0.68); if (part === 'Gigi') m.color.lerp(WHITE, 0.07);
    if (m.isMeshPhysicalMaterial && part !== 'Kancing') m.sheenColor.copy(m.color.clone().lerp(WHITE, 0.55).multiplyScalar(0.22));      // kilap lembut: warna kain yang memucat
  }
  function setFabricColor(hex) {              // satu warna untuk semua kain, termasuk bagian atas badan; warna kain khusus per saku ikut dihapus, warna kancing & ritsletingnya tetap
    for (const s of Object.values(seams)) s.color = null; let ubah = false;
    for (const e of daftar) if (e.warna?.saku || e.warna?.tutup) { const w = Object.entries(e.warna).filter(([k]) => k !== 'saku' && k !== 'tutup'); e.warna = w.length ? Object.fromEntries(w) : null; ubah = true; }
    for (const p of FABRIC_PARTS) setPartColor(p, IKUT[p] ? null : hex); if (ubah) terapkanSaku();
  }
  const getColors = () => { const c = { ...colors }; for (const [p, sisi] of Object.entries(TOP_PARTS)) c[p] = seams[sisi].color || colors.Badan; return c; };
  for (const p of PARTS) setPartColor(p, o.colors[p] || (IKUT[p] ? null : (p === 'TutupSaku' && o.colors.Saku) || (p === 'Kancing' ? '#f1efe9' : p === 'Kepala' ? '#b4b5b8' : '#f4f3f0')));   // tutup saku mengikuti saku bila tidak diberi warna sendiri
  for (const [p, sisi] of Object.entries(TOP_PARTS)) setSeam(sisi, { ...(o.seams?.[sisi] || {}), ...(o.colors[p] ? { color: o.colors[p] } : {}), ...(sisi === 'belakang' && o.backSeam ? { on: true } : {}) });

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
  const PRIORITAS = { TutupSaku: 3, LidahBahu: 3, Saku: 2, Kerah: 2 };      // UV yang bertumpuk: lapisan paling luar yang dipakai
  function bangunRelief() {
    hapusRelief();
    const k = pxPerCm, N = o.designSize, MMuv = 1 / (S * 10), diBawahLidah = bawahLidah(), sumber = meshes.filter((m) => m.userData.outer && FABRIC_PARTS.includes(m.userData.part));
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
      const NP = nx * ny, pem = new Int16Array(NP).fill(-1), tri = new Int32Array(NP), bw = new Float32Array(NP * 3), hh = new Float32Array(NP), sisiC = C_ ? new Uint8Array(NP) : null;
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
        if (sisiC) { sisiC[p] = sisiCelah(u * S, v * S); if (hm > 0) hh[p] = hm * halusC((keTepiCelah(u * S, v * S) / (lang * S) - 1.2) / 2.2); }      // ke tepi ventilasi: melandai rebah ke kainnya, mengikuti garis tepinya
        if (hm > 0 && diBawahLidah?.(u * S, v * S, hm > 1.3 ? 0.1 : -0.12)) hh[p] = 0;      // bordir yang tinggi berhenti tepat di luar tepi lidah, yang tipis sampai ke bawah tepinya
        if (hm > 0 && pem[p] >= 0 && adaPita()) {      // bordir yang tertutup pita reflektif atau bis tidak ditimbulkan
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
          if (sisiC && q.some((x) => sisiC[x] === 1) && q.some((x) => sisiC[x] === 2)) continue;      // kain atas & kain bawah ventilasi tidak disambung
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
        try { baru.bahan = buatBahanFx(src, w, h, { pxPerMm: k / 10, ...berat }); } catch (e) { console.warn('pdh3d: efek teknik dilewati untuk gambar ini', e); }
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
  // titik kain di bawah kursor; pada saku hasilnya memuat saku (id) & cermin (sisi pasangannya). { badan: true } = tembus saku, langsung ke kain di baliknya
  function pick(clientX, clientY, { badan = false } = {}) {
    const r = renderer.domElement.getBoundingClientRect();
    ndc.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects(badan ? meshes.filter((m) => m.userData.saku == null) : meshes, false).find((h) => h.uv && (h.object.userData.saku != null || h.object.userData.celah || (h.object.userData.outer && FABRIC_PARTS.includes(h.object.userData.part))));
    if (!hit) return null;
    let xCm = hit.uv.x * S, yCm = hit.uv.y * S; if (hit.object.userData.saku === ID_LIDAH) [xCm, yCm] = kanvasLidah(sisiSisi(entriLidah())[+hit.object.userData.cermin], xCm, yCm);      // UV lidah punggung bukan letak di kanvas
    const pola = panelAt(xCm, yCm), celahSaku = !badan && hit.object.userData.saku == null ? sakuDi(pola, xCm, yCm) : null, part = celahSaku ? (celahSaku.id === ID_LIDAH ? 'LidahPunggung' : 'Saku') : hit.object.userData.celah ? 'Badan' : hit.object.userData.part, gs = part === 'Badan' ? getSeam(pola) : null;
    const atas = gs && gs.on && (gs.menyatu ? celahDi(xCm, yCm)[0] >= 0 : yCm < gs.yCm), vent = !badan && !celahSaku && hit.object.userData.saku == null && part === 'Badan' ? ventDi(xCm, yCm) : null;      // vent: di tepi celah ventilasi punggung -> saku = 'ventilasi'
    return { u: xCm / S, v: yCm / S, xCm, yCm, part, colorPart: atas ? gs.part : part, pola, point: hit.point, saku: hit.object.userData.saku ?? celahSaku?.id ?? vent?.saku ?? null, cermin: !!(celahSaku || vent || hit.object.userData).cermin };      // colorPart: bagian warna di titik itu (badan atas bila di atas garis jahitan)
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
    clearTimeout(tPita); renderer.setAnimationLoop(null); ro.disconnect(); controls.dispose();
    scene.traverse((c) => { if (c.isMesh) c.geometry.dispose(); });
    for (const m of Object.values(mats)) { m.luar.dispose(); m.dalam?.dispose(); } for (const m of [...bahanSaku.values(), ...Object.values(matsGantung), ...bahanPita, bahanPuring]) m.dispose(); badanAsli?.geo.dispose(); bahanPuring.map.dispose();
    [stitchN, seamN, weaveN, weaveInN, garisBadan.tex, garisSaku.tex, bayangTex, tutupTex, grainTex, designTex, fx.texA, fx.texB, labelTex, scene.environment, ...[...tenunKotak.values()].map((t) => t.tex)].forEach((t) => t?.dispose());
    labelMesh?.material.dispose(); mkSkin.dispose(); mkSteel.dispose();
    pmrem.dispose(); renderer.dispose(); renderer.domElement.remove();
  }

  // --- pita reflektif & bis kain: pita timbul sungguhan yang dijahit di atas kain, sebelum saku dipasang (jadi lewat di bawah saku) ---
  // Bentuknya diambil dari segitiga kain di bawahnya, dipotong selebar pita lalu diangkat setebal pitanya. Letak dihitung dari bentuk model: dada di bawah saku dada bawaan, pinggang di atas kelim,
  // bahu di garis lidah bahu, lengan diukur dari garis ujung lengan di pola (pdh.json -> ujung_lengan), jadi pita selalu melingkar tegak lurus lengan.
  // Dua perangkat pita: reflektif (setReflective) dan bis kain (setBis). Di tempat yang sama keduanya ditengahkan: yang lebih sempit di atas yang lebih lebar.
  const BISK = info.bis, pita = { on: false, placements: { dada: true, pinggang: false, lengan: true, bahu: false }, widthCm: 2, edge: { position: 'tanpa', color: 'oranye', widthCm: 1 }, pieces: [] };
  const bis = { ...BISK.bawaan, placements: { ...BISK.bawaan.placements }, pieces: [] };
  const TEBAL = [0.0008, 0.0011], TIPIS = 0.00025, LENGAN_1 = { panjang: 15, pendek: 4, gulung: 12 };      // m: tebal reflektif, bis kain; tipis = di tampilan gantung. LENGAN_1 = cm dari ujung lengan ke tepi bawah pita lengan
  const PROFIL = [[-0.03, 0.03, 1.25], [0, 0.55, 1.0], [0.03, 0.88, 0.5], [0.09, 1, 0]];      // tepi pita: cm dari tepi, bagian tebal, kemiringan (radian)
  const SUMBER_PITA = ['Badan', 'LenganKiri', 'LenganKanan', 'Kerah', 'Manset', 'LidahBahu', 'TaliLengan'];
  const warnaNeon = (id) => (REFLECTIVE.edgeColors.find((c) => c.id === id) || REFLECTIVE.edgeColors[0]).hex;

  // bahan: 1 = kain reflektif dengan tepi stabilo, 3 = bis kain (twill atau ripstop seperti badan). uv1 = mm di sepanjang pita, mm dari tepi bawah; warna vertex: r = AO, g = mm ke ujung pita / 60, b = tinggi tepi
  function matPita(jenis) {
    const U = { uBisJenis: { value: jenis }, uLebarP: { value: 20 }, uTepi: { value: new THREE.Vector2() }, uNeon: { value: new THREE.Color('#ff5a14') } };
    const m = new THREE.MeshStandardMaterial({ color: jenis === 3 ? bis.color : '#26272a', roughness: jenis === 3 ? 0.94 : 0.62, metalness: 0, vertexColors: true }); m.name = jenis === 3 ? 'BisKain_Luar' : 'Reflektif_Luar'; m.defines = { ...(m.defines || {}), USE_UV: '' }; m.userData.U = U;
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, U, { uTutup: shared.uTutup, uRefNight: shared.uRefNight, uGrainMap: shared.uGrainMap, uGrainRep: shared.uGrainRep, uGrain: shared.uGrain, uFiberFloor: shared.uFiberFloor, uKain: shared.uKain, uKainRata: shared.uKainRata, uDetailMap: shared.uDetailMap, uDetailRepeat: shared.uDetailRepeat });
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 uv1;\nvarying vec2 vPita;\nvarying vec2 vPola;').replace('#include <begin_vertex>', '#include <begin_vertex>\n\tvPita = uv1;\n\tvPola = uv;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec2 vPola; varying vec2 vPita; uniform sampler2D uTutup;	// uTutup: daerah yang tertutup saku. vPita: mm di sepanjang pita, mm dari tepi bawah pita
uniform sampler2D uGrainMap; uniform vec2 uGrainRep; uniform float uGrain; uniform float uFiberFloor;
uniform float uKain; uniform vec2 uKainRata; uniform sampler2D uDetailMap; uniform float uDetailRepeat; vec4 kTenun = vec4( 0.5, 0.5, 0.0, 0.0 );	// uKain = 1: bis kain dari ripstop
	// kain ripstop: warna c dengan benang tebal (t.b) dan alur gelapnya (t.a); rata-ratanya tetap c. Seperti kain aslinya, garisnya tampak lebih terang di warna gelap & sedang (g = 1), lebih gelap di warna terang.
	// jauh (0..1) = dilihat dari jarak biasa: garisnya diperkuat supaya kotaknya tetap terbaca, dan di warna gelap & sedang alurnya dilemahkan supaya tidak meniadakan benang di sebelahnya
	vec3 kotakKain( vec3 c, vec4 t, vec2 rata, float jauh ) {
		float l = dot( c, vec3( 0.2126, 0.7152, 0.0722 ) ), g = 1.0 - smoothstep( 0.31, 0.34, l );
		vec3 terang = mix( c * 0.06, c * mix( 0.8, 0.5, smoothstep( 0.02, 0.2, l ) ) + 0.02, g ) * ( 1.0 + mix( 0.9, 1.7, g * smoothstep( 0.03, 0.12, l ) ) * jauh );
		vec3 gelap = c * ( mix( 0.6, 0.34, smoothstep( 0.25, 0.7, l ) ) * ( 1.0 + 0.9 * jauh ) * ( 1.0 - 0.8 * jauh * g ) );
		return c + terang * ( t.b - rata.x ) - gelap * ( t.a - rata.y );
	}
uniform float uBisJenis; uniform float uRefNight; uniform float uLebarP; uniform vec2 uTepi; uniform vec3 uNeon;	// uLebarP: mm lebar seluruhnya; uTepi: mm lebar tepi stabilo di bawah & atas pita
float kRef = 0.0, kNeon = 0.0, kHalus = 0.0;	// kHalus: 1 = cukup dekat untuk melihat tenunannya (dari jauh dileburkan supaya tidak menjadi belang)
float acakP( vec2 p ) { vec3 p3 = fract( vec3( p.xyx ) * 0.1031 ); p3 += dot( p3, p3.yzx + 33.33 ); return fract( ( p3.x + p3.y ) * p3.z ); }	// tanpa sin(): sin() dari angka besar di GPU iPad/HP hasilnya bergaris-garis
float neonDi( float t, float e ) { return max( uTepi.x > 0.1 ? 1.0 - smoothstep( uTepi.x - e, uTepi.x + e, t ) : 0.0, uTepi.y > 0.1 ? smoothstep( uLebarP - uTepi.y - e, uLebarP - uTepi.y + e, t ) : 0.0 ); }
float setikP( float s ) { return max( abs( ( fract( s / 3.3 ) - 0.5 ) * 3.3 ) - 1.0, 0.0 ); }	// jarak ke setik terdekat di sepanjang jahitan (setik 2 mm, selang 1,3 mm)
float benangP( vec2 q, float uj ) {	// jahitan tindas di kedua tepi, di batas tepi stabilo, dan melintang 3 mm dari ujung pita potongan (uj = mm ke ujung)
	float e = min( abs( q.y - 1.7 ), abs( q.y - ( uLebarP - 1.7 ) ) ); if ( uTepi.x > 4.0 ) e = min( e, abs( q.y - uTepi.x - 1.5 ) ); if ( uTepi.y > 4.0 ) e = min( e, abs( q.y - ( uLebarP - uTepi.y - 1.5 ) ) );
	float d = max( length( vec2( setikP( q.x ), e ) ), 1.7 - uj ); return min( d, length( vec2( max( setikP( q.y - 0.5 * uLebarP + 1.65 ), abs( q.y - 0.5 * uLebarP ) - ( 0.5 * uLebarP - 1.7 ) ), uj - 3.0 ) ) );
}
float twill( vec2 q ) { float a = ( q.x + q.y ) / 0.95, b = ( q.x - q.y ) / 0.52; return 0.5 + 0.5 * cos( 6.2831853 * a ) * ( 0.8 + 0.2 * cos( 6.2831853 * b ) ); }	// bis kain: alur twill menyerong
float tinggiP( vec2 q, float uj, float kr ) {	// tinggi (mm): tenunan & benang jahitan
	float dk = benangP( q, uj ), h; if ( uBisJenis > 2.5 ) { float s = q.x; h = 0.045 * ( 1.0 - uKain ) * kHalus * twill( q ) - 0.16 * exp( - dk * dk / 0.9 ) + 0.26 * sqrt( max( 1.0 - dk * dk / 0.13, 0.0 ) ) + 0.05 * sin( s / 1.9 + 1.7 * sin( s / 11.0 ) ) * exp( - dk * dk / 5.0 ); }	// kain sedikit mengerut di sepanjang jahitannya
	else { h = kHalus * ( ( 1.0 - kr ) * 0.040 * twill( q ) + kr * 0.012 * cos( 6.2831853 * ( q.x + q.y ) / 0.9 ) * cos( 6.2831853 * ( q.x - q.y ) / 0.9 ) ) - 0.10 * exp( - dk * dk / 0.5 ) + 0.24 * sqrt( max( 1.0 - dk * dk / 0.13, 0.0 ) ); }
	return h;
}`)
        .replace('#include <color_fragment>', `float pUj = vColor.g > 0.99 ? 1e3 : vColor.g * 60.0; vec2 pEx = dFdx( vPita ), pEy = dFdy( vPita ); float pfj = max( length( pEx ), length( pEy ) ), pDekat = 1.0 - smoothstep( 0.30, 0.75, pfj ), pTw = twill( vPita ), pfw = max( abs( pEx.y ) + abs( pEy.y ), 0.05 ), pUx = dFdx( vColor.g ) * 60.0, pUy = dFdy( vColor.g ) * 60.0;	// turunan layar selalu dihitung di luar if (GPU iPad)
	kTenun = texture2D( uDetailMap, ( vPita + vec2( 0.0, 1.4 ) ) * ( uDetailRepeat / ${(S * 10).toFixed(1)} ) );
	vec4 pG1 = texture2D( uGrainMap, vPola.yx * uGrainRep.x + vec2( 0.21, 0.43 ) ), pG2 = texture2D( uGrainMap, vPola.yx * uGrainRep.y + vec2( 0.58, 0.16 ) );
	if ( texture2D( uTutup, vPola ).r > 0.5 ) discard;	// tertutup saku
	{
		kHalus = 1.0 - smoothstep( 0.14, 0.34, pfj ); kNeon = uBisJenis < 1.5 ? neonDi( vPita.y, pfw ) : 0.0; kRef = uBisJenis < 1.5 ? 1.0 - kNeon : 0.0; float d = benangP( vPita, pUj ), bn = ( 1.0 - smoothstep( 0.30, 0.40 + 0.5 * pfj, d ) ) * pDekat;
		vec2 bp = floor( vPita * 4.0 ); vec3 perak = vec3( 0.50, 0.505, 0.51 ) * ( 0.93 + 0.14 * acakP( bp ) );	// butiran kaca +-0,25 mm
		vec3 kain = diffuseColor.rgb;
		if ( uBisJenis > 2.5 ) {	// serat kain seperti di badan, dari potongan kain lain (letak belangnya berbeda)
			kain *= mix( 1.0, mix( 0.97, mix( 0.90, 1.04, pTw ), kHalus ), 1.0 - uKain ); kain = kain * ( 1.0 - uFiberFloor ) + uFiberFloor;
			kain *= 1.0 + uGrain * ( 1.6 - 1.1 * sqrt( dot( kain, vec3( 0.2126, 0.7152, 0.0722 ) ) ) ) * ( ( pG1.r - 0.5 ) * 0.26 + ( pG1.g - 0.5 ) * 0.10 + ( pG2.r - 0.5 ) * 0.07 + ( pG2.g - 0.5 ) * 0.02 );
			kain = mix( kain, kotakKain( kain, kTenun, uKainRata, smoothstep( 0.3, 1.2, pfj ) ), uKain );
		}
		kain = mix( kain, uNeon * mix( 0.95, mix( 0.89, 1.01, pTw ), kHalus ), kNeon ); diffuseColor.rgb = mix( kain, perak, kRef );
		diffuseColor.rgb *= 1.0 - 0.25 * kNeon * smoothstep( 0.0, 0.5, kRef ) * pDekat;
		diffuseColor.rgb = mix( diffuseColor.rgb, mix( diffuseColor.rgb, vec3( dot( diffuseColor.rgb, vec3( 0.3333 ) ) ), uBisJenis > 2.5 ? 0.12 : 0.3 ) * mix( uBisJenis > 2.5 ? 1.35 : 1.7, 0.8, smoothstep( 0.02, 0.5, diffuseColor.g ) ) + 0.012, bn );
		diffuseColor.rgb *= 1.0 - 0.28 * ( 1.0 - smoothstep( 0.35, 0.85, d ) ) * ( 1.0 - bn ) * pDekat;
		diffuseColor.rgb *= 1.0 - 0.10 * ( 1.0 - pDekat ) * ( 1.0 - smoothstep( 0.3 + 0.4 * pfj, 0.5 + 0.9 * pfj, d ) ) * clamp( 1.1 / ( 0.4 + pfj ), 0.0, 1.0 );	// dari jauh: garis jahitan halus
		diffuseColor.rgb *= mix( 1.0, vColor.r, 0.75 ) * mix( 0.62, 1.0, smoothstep( 0.0, 0.7, vColor.b ) );	// tepi pita yang menempel ke kain sedikit gelap
	}`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n\troughnessFactor = mix( mix( 0.92, roughnessFactor, pDekat ), 0.5, kRef );      // dari jauh rusuk tenunnya melebur: kilapnya menyebar')
        .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n\tmaterial.specularF90 = 0.16; material.specularColor = mix( vec3( 0.0064 ), vec3( 0.05 ), kRef );      // seperti kain badan: tidak mengilap putih di sudut miring')
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
	vec3 pSx = dFdx( - vViewPosition ) * 1000.0, pSy = dFdy( - vViewPosition ) * 1000.0;
	if ( pDekat > 0.01 ) {
		float e = 0.06, h0 = tinggiP( vPita, pUj, kRef ), gu = clamp( ( tinggiP( vPita, pUj + e, kRef ) - h0 ) / e, -1.6, 1.6 ) * pDekat * step( pUj, 58.0 ); vec2 gr = clamp( vec2( tinggiP( vPita + vec2( e, 0.0 ), pUj, kRef ) - h0, tinggiP( vPita + vec2( 0.0, e ), pUj, kRef ) - h0 ) / e, -1.6, 1.6 ) * pDekat;
		if ( uBisJenis > 2.5 ) { vec2 kt = kTenun.xy * 2.0 - 1.0; gr += vec2( - kt.x, kt.y ) * ( 0.5 * uKain / sqrt( max( 1.0 - dot( kt, kt ), 0.05 ) ) ); }	// anyaman ripstop
		vec3 r1 = cross( pSy, normal ), r2 = cross( normal, pSx ); float dt = dot( pSx, r1 ) * faceDirection;
		vec2 dh = vec2( dot( gr, pEx ) + gu * pUx, dot( gr, pEy ) + gu * pUy ); normal = normalize( abs( dt ) * normal - sign( dt ) * ( dh.x * r1 + dh.y * r2 ) );
	}`)
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
	reflectedLight.directDiffuse += kRef * vec3( 0.93, 0.95, 0.98 ) * pow( saturate( dot( normal, normalize( vViewPosition ) ) ), 3.0 ) * mix( 0.1, 2.6, uRefNight );	// memantulkan cahaya kembali ke arah datangnya: terang bila dilihat dari arah lampu kendaraan
	reflectedLight.directDiffuse += kNeon * uNeon * mix( 0.32, 0.02, uRefNight );	// kain stabilo tampak menyala di siang hari`);
    };
    m.customProgramCacheKey = () => 'pdh-pita'; return m;
  }
  const bahanPita = [matPita(1), matPita(3)], grupPita = new THREE.Group(); grupPita.name = 'Pita'; model.add(grupPita);
  // empat jala tetap (reflektif / bis x badan / lengan): isinya diganti, jalanya tidak, supaya ayunan tampilan gantung tetap mengenalinya
  const jalaPita = bahanPita.flatMap((m, s) => ['Badan', 'Lengan'].map((d) => { const j = new THREE.Mesh(new THREE.BufferGeometry(), m); j.name = `${d === 'Lengan' ? 'Lengan' : 'Pita'}_${s ? 'Bis' : 'Reflektif'}`; j.castShadow = false; j.receiveShadow = shadows; j.visible = false; j.raycast = () => {}; Object.assign(j.userData, { pita: true, outer: false, part: 'Pita' }); grupPita.add(j); return j; }));

  // data kain model yang sedang tampil: titik, normal, uv (cm), AO, ruang ke lapisan berikutnya (m), segitiga, kancing, dan ukuran acuannya
  let dasar = null, wujudPita = [], daftarPita = [];
  function siapkanDasar() {
    const D = { bagian: [], kancing: [], gantung: pakaiGantung(info) }, tanpaBahu = !bahuTampil(), kotak = (nama, f) => { const b = [1e9, -1e9, 1e9, -1e9]; for (const m of nama === 'LidahBahu' && bahu.jala ? [bahu.jala] : meshes) { if (m.userData.saku != null || !m.userData.outer || m.userData.part !== nama) continue; const P = m.geometry.attributes.position; for (let i = 0; i < P.count; i++) { if (f && !f(P, i)) continue; const x = P.getX(i) * 100, y = P.getY(i) * 100; if (x < b[0]) b[0] = x; if (x > b[1]) b[1] = x; if (y < b[2]) b[2] = y; if (y > b[3]) b[3] = y; } } return b; };
    for (const m of meshes) {
      if (m.userData.saku != null || !m.userData.outer) continue; const g = m.geometry, A = g.attributes, n = A.position.count, isi = (a, k, f) => { const o_ = new Float32Array(n * k), G = ['getX', 'getY', 'getZ', 'getW']; for (let i = 0; i < n; i++) for (let e = 0; e < k; e++) o_[i * k + e] = f(a[G[e]](i), e); return o_; };
      if (m.userData.part === 'Kancing') {      // pusat tiap kancing: gugus titik yang tersambung
        const I = g.index.array, akar = Int32Array.from({ length: n }, (_, i) => i), cari = (i) => { while (akar[i] !== i) i = akar[i] = akar[akar[i]]; return i; }; for (let i = 0; i < I.length; i += 3) { akar[cari(I[i + 1])] = cari(I[i]); akar[cari(I[i + 2])] = cari(I[i]); }
        const K = []; for (const j of new Set(Array.from(akar, (_, i) => cari(i)))) { let c = [0, 0, 0], k = 0; for (let i = 0; i < n; i++) if (cari(i) === j) { c[0] += A.position.getX(i); c[1] += A.position.getY(i); c[2] += A.position.getZ(i); k++; } c = c.map((v) => v / k); const s = K.find((q) => Math.hypot(q[0] - c[0], q[1] - c[1], q[2] - c[2]) < 0.006); if (!s) K.push(c); } D.kancing = tanpaBahu ? K.filter((q) => !diBahu(...q)) : K; continue;
      }
      if (!SUMBER_PITA.includes(m.userData.part)) continue;
      const W = A.color, V = { part: m.userData.part, n, P: isi(A.position, 3, (v) => v), N: isi(A.normal, 3, (v) => v), U: isi(A.uv, 2, (v) => v * S), ao: isi(W, 1, (v) => v), ruang: new Float32Array(n).fill(9), I: g.index.array }; if (!D.gantung && info.model.ruang) for (let i = 0; i < n; i++) { const r_ = tanpaBahu && info.lidah_bahu ? W.getZ(i) : W.getY(i); V.ruang[i] = r_ > 0.995 ? 9 : r_ * 0.005; } D.bagian.push(V);
    }
    const badan = kotak('Badan'), lidah = kotak('LidahBahu', (P, i) => P.getX(i) > 0), sk = kotak('Saku'), tp = kotak('TutupSaku'), A = info.pita_acuan || {};      // tampilan gantung: saku bawaannya bagian dari model
    Object.assign(D, { kelim: badan[2], bahuX: (lidah[0] + lidah[1]) / 2, sakuBawah: sk[2] < 1e8 ? sk[2] : A.saku_bawah_cm, tutupAtas: tp[3] > -1e8 ? tp[3] : A.tutup_atas_cm });
    D.bahu = D.gantung ? null : garisBahu(D);      // tergantung: kain di bawah ketiak melipat, jadi pitanya diukur lurus dari depan seperti versi 5.6
    if (D.bahu && tanpaBahu) jahitBahu(D);
    D.ujung = {}; for (const id of ['lengan_kiri', 'lengan_kanan']) { const [x, y, w, h] = info.pola[id].rect_cm, q = (info.ujung_lengan || {})[id] || [[x, y + h], [x + w, y + h]]; D.ujung[id] = Object.assign([...q], { x0: x - 0.5, x1: x + w + 0.5 }); }      // x0..x1: hanya pola lengannya, bukan gulungannya (polanya di tempat lain)
    dasar = D;
  }
  // garis tengah pita bahu (tepat di tengah lidah bahu) sebagai garis di pola: per setengah panel, x pola tiap 0,5 cm ke bawah. Lebar pita bahu diukur dari garis ini di sepanjang kain,
  // jadi tetap sama lebar di sisi badan yang melengkung ke belakang
  function garisBahu(D) {
    const G = []; for (const id of ['depan', 'belakang']) { const [x, y, w, h] = info.pola[id].rect_cm, c = info.pola[id].garis_tengah_x_cm; for (const sg of [-1, 1]) G.push({ id, x0: sg > 0 ? c : x - 0.5, x1: sg > 0 ? x + w + 0.5 : c, y0: y - 0.5, y1: y + h + 0.5, sg, jml: new Float64Array(Math.ceil(2 * h) + 3), n: new Uint16Array(Math.ceil(2 * h) + 3) }); }
    for (const { part, P, U, I } of D.bagian) if (part === 'Badan') for (let i = 0; i < I.length; i += 3) for (let e = 0; e < 3; e++) {
      const a = I[i + e], b = I[i + ((e + 1) % 3)], da = Math.abs(P[3 * a]) * 100 - D.bahuX, db = Math.abs(P[3 * b]) * 100 - D.bahuX; if (da * db > 0 || da === db) continue; const t = da / (da - db), ux = U[2 * a] + (U[2 * b] - U[2 * a]) * t, uy = U[2 * a + 1] + (U[2 * b + 1] - U[2 * a + 1]) * t, g = G.find((q) => ux >= q.x0 && ux <= q.x1 && uy >= q.y0 && uy <= q.y1); if (!g) continue; const k = Math.round((uy - g.y0) * 2); g.jml[k] += ux; g.n[k]++;
    }
    return G.filter((g) => { const isi = []; for (let k = 0; k < g.n.length; k++) if (g.n[k]) isi.push([k, g.jml[k] / g.n[k]]); if (isi.length < 8) return false; const q = new Float64Array(g.n.length); let j = 0; for (let k = 0; k < q.length; k++) { while (j < isi.length - 2 && isi[j + 1][0] < k) j++; const a = isi[j], b = isi[j + 1]; q[k] = a[1] + (b[1] - a[1]) * jepit((k - a[0]) / (b[0] - a[0]), 0, 1); }
      g.X = q.map((_, k) => { let s_ = 0, m = 0; for (let d = -5; d <= 5; d++) { const v = q[jepit(k + d, 0, q.length - 1)], w = 6 - Math.abs(d); s_ += v * w; m += w; } return s_ / m; }); return true; });      // dihaluskan ±2,5 cm: garis jahit lurus, tidak mengikuti tiap lipatan
  }
  // tanpa lidah bahu: garis jahitan bahu di tiap panel (y = c + m x, cm pola), dan panjang kain (cm) per cm lebar badan di sepanjang jahitan itu
  function jahitBahu(D) {
    for (const g of D.bahu) {
      const Q = info.garis_pola[g.id], X0 = g.X[g.n.findIndex((v) => v > 0)], atas = (X) => { let y = 1e9; for (let i = 0; i < Q.length; i++) { const a = Q[i], b = Q[(i + 1) % Q.length]; if ((a[0] - X) * (b[0] - X) <= 0 && a[0] !== b[0]) y = Math.min(y, a[1] + ((b[1] - a[1]) * (X - a[0])) / (b[0] - a[0])); } return y; };
      const a = atas(X0 - 4), b = atas(X0 + 4), m = (b - a) / 8; g.jahit = { m, c: (a + b) / 2 - m * X0, k: 1 / Math.hypot(1, m) };
    }
    let n = 0, sx = 0, sxx = 0; const s1 = [0, 0], sx1 = [0, 0]; for (const { part, P, U, n: N } of D.bagian) if (part === 'Badan') for (let i = 0; i < N; i++) {
      const x = Math.abs(P[3 * i]) * 100; if (Math.abs(x - D.bahuX) > 5) continue; const g = D.bahu.find((q) => U[2 * i] >= q.x0 && U[2 * i] <= q.x1 && U[2 * i + 1] >= q.y0 && U[2 * i + 1] <= q.y1); if (!g || (U[2 * i + 1] - g.jahit.c - g.jahit.m * U[2 * i]) * g.jahit.k > 0.8) continue;
      n++; sx += x; sxx += x * x; for (let e = 0; e < 2; e++) { const v = P[3 * i + 1 + e] * 100; s1[e] += v; sx1[e] += x * v; }
    }
    const t = [0, 1].map((e) => (n * sx1[e] - sx * s1[e]) / (n * sxx - sx * sx || 1)); D.panjangBahu = n > 8 ? Math.hypot(1, ...t) : 1.08;
  }
  // cm dari garis tengah pita bahu ke arah luar badan, di titik pola (ux, uy); null = bukan di panel badan. x = letak titiknya di badan (m): dipakai di dekat jahitan bahu yang tidak tertutup lidah
  function dariBahu(ux, uy, x) { for (const g of dasar.bahu) if (ux >= g.x0 && ux <= g.x1 && uy >= g.y0 && uy <= g.y1) { const f = jepit((uy - g.y0) * 2, 0, g.X.length - 1.001), k = Math.floor(f), d = g.sg * (ux - g.X[k] - (g.X[k + 1] - g.X[k]) * (f - k)); if (x === undefined || !g.jahit) return d; const w = 1 - halusP((uy - g.jahit.c - g.jahit.m * ux) * g.jahit.k / 6); return w > 0 ? d + ((Math.abs(x) * 100 - dasar.bahuX) * dasar.panjangBahu - d) * w : d; } return null; }
  const garisUjung = (q, x) => { let j = 0; while (j < q.length - 2 && q[j + 1][0] < x) j++; const a = q[j], b = q[j + 1]; return a[1] + (b[1] - a[1]) * jepit((x - a[0]) / (b[0] - a[0] || 1), 0, 1); };
  // susunan pita saat ini, dari yang paling bawah. Tiap entri: set (0 reflektif, 1 bis), H = lebar seluruhnya (cm), T = tebal (m), bentuk = 'badan' | 'lengan' | 'bahu' | 'potong' beserta letaknya
  function susunPita() {
    const e = pita.edge, R = REFLECTIVE, tepi = jepit(+e.widthCm || 0, 0, R.edgeWidthCm.max), bawah = e.position === 'bawah' || e.position === 'keduanya' ? tepi : 0, atas = e.position === 'atas' || e.position === 'keduanya' ? tepi : 0;
    const L = [{ d: pita, H: jepit(+pita.widthCm || 2, R.widthCm.min, R.widthCm.max) + bawah + atas }, { d: bis, H: jepit(+bis.widthCm || 2.5, BISK.lebar_cm[0], BISK.lebar_cm[1]) }], [Mr, Mb] = bahanPita.map((m) => m.userData.U);
    Mr.uLebarP.value = L[0].H * 10; Mr.uTepi.value.set(bawah * 10, atas * 10); Mr.uNeon.value.set(warnaNeon(e.color)); Mb.uLebarP.value = L[1].H * 10;
    if (!L.some(({ d }) => d.on || d.pieces.length)) return []; if (!dasar) siapkanDasar(); const G = dasar, hasil = [], ada = (s, p) => L[s].d.on && L[s].d.placements[p], urut = L[0].H <= L[1].H ? [1, 0] : [0, 1], T = (s) => (G.gantung ? TIPIS : TEBAL[s]);
    const pasang2 = (p, f) => { const pakai = urut.filter((s) => ada(s, p)), Hm = Math.max(...pakai.map((s) => L[s].H)); for (const s of pakai) for (const b of [].concat(f(L[s].H, Hm))) hasil.push({ set: s, H: L[s].H, T: T(s), ...b }); }, dada = ada(0, 'dada') || ada(1, 'dada');
    pasang2('bahu', (H, Hm) => { const [kr, kn, jr, jn] = ujungBahu(Hm, dada); return { bentuk: 'bahu', kiri: kr, kanan: kn, belakang: ujungPunggung(dada ? G.sakuBawah - 2.5 : G.tutupAtas + 1, Hm), jahit: [jr, jn, !dada] }; });
    pasang2('dada', (H, Hm) => ({ bentuk: 'badan', y0: G.sakuBawah - 2 - Hm / 2 - H / 2 })); pasang2('pinggang', (H, Hm) => ({ bentuk: 'badan', y0: G.kelim + 8 + (Hm - H) / 2 }));
    pasang2('lengan', (H, Hm) => { const c = [LENGAN_1[lengan] + Hm / 2]; if (info.pola.manset_kiri) c.push(info.pola.lengan_kiri.rect_cm[3] - 21.5); return c.map((m) => ({ bentuk: 'lengan', d0: m - H / 2 })); });
    for (const s of urut) for (const q of L[s].d.pieces) {      // pita potongan: dipotong batas pola tempatnya (kotak pola di atlas)
      const nama = info.pola[q.pola] ? q.pola : Object.keys(info.pola).find((k) => { const [x, y, w, h] = info.pola[k].rect_cm; return q.x >= x && q.x <= x + w && q.y >= y && q.y <= y + h; }); if (!nama) continue;
      const [x, y, w, h] = info.pola[nama].rect_cm; hasil.push({ set: s, H: L[s].H, T: T(s), bentuk: 'potong', x: q.x, y: q.y, p: q.lengthCm / 2, tegak: q.orient === 'tegak', kotak: [x, y, x + w, y + h] });
    }
    return hasil;
  }
  // ujung belakang pita bahu (cm dari lantai): bila jatuh sedikit di bawah tepi ventilasi mendatar, pitanya berakhir di tepi itu (tidak menyisakan potongan pendek di bawahnya)
  function ujungPunggung(h, H) {
    if (!C_ || C_.k === 3) return h; let a = -1e9; for (const g of dasar.bahu || []) { const f = jepit((C_.y0 - g.y0) * 2, 0, g.X.length - 1.001), x = g.X[Math.floor(f)]; if (panelAt(x, C_.y0) !== 'belakang') continue; for (const d of [-0.5, 0, 0.5]) { const X = x + d * H; permukaan.ambil('belakang', X, C_.y0 + C_.D * bentukLancip(Math.abs(X - C_.cx) / C_.W), _h); a = Math.max(a, _h[1] * 100); } } return h < a + 0.05 && h > a - 3.5 ? a + 0.05 : h;
  }
  // ujung depan pita bahu (cm dari lantai) di sisi kiri & kanan: masuk ke bawah saku yang menutupi seluruh lebar pita, menyambung ke pita dada, atau berakhir di dada atas dengan jahitan ujung
  function ujungBahu(H, dada) {
    const G = dasar, akhir = dada ? G.sakuBawah - 2.5 : G.tutupAtas + 1, batas = dada ? akhir : G.tutupAtas - 6; if (G.gantung) return [G.tutupAtas - 0.6, G.tutupAtas - 0.6, false, false];
    const L = letakSemua().filter(([, l]) => l.pola === 'depan').map(([e, l]) => { const P = tapak(e, l), Q = []; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.6)); for (let t = 0; t < n; t++) { const ux = a[0] + ((b[0] - a[0]) * t) / n, uy = a[1] + ((b[1] - a[1]) * t) / n; permukaan.ambil('depan', ux, uy, _h); Q.push([dariBahu(ux, uy) ?? 99, _h[1] * 100]); } } return [_h[0] > 0 ? 1 : -1, Q]; });
    const satu = (sg) => { let y = null; for (const [sisi, Q] of L) { if (sisi !== sg) continue; let m = 1e9; for (const c of [-0.5, 0, 0.5]) { const X = c * H; let t = -1e9; for (let i = 0; i < Q.length; i++) { const a = Q[i], b = Q[(i + 1) % Q.length]; if ((a[0] - X) * (b[0] - X) <= 0 && a[0] !== b[0]) t = Math.max(t, a[1] + ((b[1] - a[1]) * (X - a[0])) / (b[0] - a[0])); } m = Math.min(m, t); } if (m > batas && (y === null || m > y)) y = m; } return y; }, a = satu(1), b = satu(-1);
    return [a === null ? akhir : a - 0.6, b === null ? akhir : b - 0.6, a === null && !dada, b === null && !dada];
  }
  // medan satu pita di satu titik kain: mt = cm dari tepi bawah, me = cm dari ujung (99 = tanpa ujung), ma = cm di sepanjang pita, mj = 1 bila ujungnya dijahit melintang. false = pita ini tidak ada di bagian itu
  let mt = 0, me = 99, ma = 0, mj = 0; const ujungM = (d, jahit) => { if (d <= me) { me = d; mj = jahit ? 1 : 0; } };      // ujung yang paling dekat yang berlaku
  function medan(b, part, x, y, z, ux, uy) {
    me = 99; mj = 0; if (C_ && part === 'Badan' && z < 0.02) { const d = keTepiCelah(ux, uy); if (d < 90) { me = d - 0.06; mj = 1; } }      // terpotong rapi di kedua tepi ventilasi
    if (b.bentuk === 'badan') { if (part !== 'Badan') return false; mt = y * 100 - b.y0; ma = ux; return true; }
    if (b.bentuk === 'lengan') { if (part !== 'LenganKiri' && part !== 'LenganKanan') return false; const q = dasar.ujung[part === 'LenganKiri' ? 'lengan_kiri' : 'lengan_kanan']; if (ux < q.x0 || ux > q.x1) return false; mt = garisUjung(q, ux) - uy - b.d0; ma = ux; return true; }
    if (b.bentuk === 'bahu') { if (part !== 'Badan') return false; const s = z > 0 ? (x > 0 ? 0 : 1) : 2; const d = dasar.bahu ? dariBahu(ux, uy, x) : Math.abs(x) * 100 - dasar.bahuX; if (d === null) return false; mt = b.H / 2 + d; ujungM(y * 100 - [b.kiri, b.kanan, b.belakang][s], b.jahit[s]); ma = uy; return true; }
    const K = b.kotak; if (ux < K[0] - 0.01 || ux > K[2] + 0.01 || uy < K[1] - 0.01 || uy > K[3] + 0.01) return false;
    const s = b.tegak ? uy - b.y : ux - b.x; mt = b.tegak ? ux - (b.x - b.H / 2) : b.y + b.H / 2 - uy; ujungM(b.p - Math.abs(s), true); ma = s; return true;
  }
  const halusP = (t) => { t = jepit(t, 0, 1); return t * t * (3 - 2 * t); };
  // tinggi puncak susunan pita nomor < k di titik ini (m); melandai 0,4-1 cm di luar tepinya, jadi pita di atasnya menutup tepi pita di bawahnya dengan mulus
  function tinggiBawah(L, k, part, x, y, z, ux, uy) { let h = 0; for (let j = 0; j < k; j++) { const b = L[j]; if (!medan(b, part, x, y, z, ux, uy)) continue; const d = Math.max(-mt, mt - b.H, -me); if (d >= 1) continue; h = Math.max(h, (1 - halusP((d - 0.4) / 0.6)) * (b.T + tinggiBawah(L, j, part, x, y, z, ux, uy))); } return h; }
  const profil = (d, k) => { if (d >= 0.09) return k === 1 ? 1 : 0; if (d <= -0.03) return PROFIL[0][k]; let i = 0; while (d > PROFIL[i + 1][0]) i++; const a = PROFIL[i], b = PROFIL[i + 1]; return a[k] + ((b[k] - a[k]) * (d - a[0])) / (b[0] - a[0]); };
  // satu pita -> { badan, lengan }: titik siap pakai (tanpa indeks). Kolom titik kerja: 0-2 titik, 3-5 normal, 6-7 uv, 8 ao, 9 ruang, 10 t, 11 ujung, 12 sepanjang, 13-15 arah t, 16-18 arah ujung, 19 alas, 20 jarak kancing, 21 jahit ujung
  const NK = 22, potongPoli = (P, k, v) => { const A = [], B = []; for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length], a = p[k] - v, b = q[k] - v; if (a <= 0) A.push(p); if (a >= 0) B.push(p); if (a * b < 0) { const t = a / (a - b), m = new Array(NK); for (let e = 0; e < NK; e++) m[e] = p[e] + (q[e] - p[e]) * t; m[k] = v; A.push(m); B.push(m); } } return [A.length > 2 ? A : null, B.length > 2 ? B : null]; };
  function bangunSatuPita(L, k) {
    const b = L[k], H = b.H, G = dasar, hasil = { badan: [], lengan: [] }, garisT = [-0.03, 0, 0.03, 0.09, H - 0.09, H - 0.03, H, H + 0.03], garisE = [-0.03, 0, 0.03, 0.09], tj = 0.03;
    for (const V of G.bagian) {
      const { P, N, U, I, n } = V, F = new Float32Array(n * 4), kode = new Uint8Array(n); let ada = false;      // kode: 1 = di pita ini, 0 = bukan
      for (let i = 0; i < n; i++) { if (!medan(b, V.part, P[3 * i], P[3 * i + 1], P[3 * i + 2], U[2 * i], U[2 * i + 1])) continue; kode[i] = 1; F[4 * i] = mt; F[4 * i + 1] = me; F[4 * i + 2] = ma; F[4 * i + 3] = mj; ada = true; } if (!ada) continue;
      const pilih = []; for (let i = 0; i < I.length; i += 3) {
        const x = I[i], y = I[i + 1], z = I[i + 2]; if (!kode[x] || !kode[y] || !kode[z]) continue; const a = F[4 * x], c = F[4 * y], d = F[4 * z]; if (Math.max(a, c, d) <= -tj || Math.min(a, c, d) >= H + tj || Math.max(F[4 * x + 1], F[4 * y + 1], F[4 * z + 1]) <= -tj) continue;
        if (Math.max(V.ruang[x], V.ruang[y], V.ruang[z]) < 0.00035) continue; pilih.push(x, y, z);      // terjepit di antara dua lapis kain (di bawah belahan depan)
      } if (!pilih.length) continue;
      const no = new Map(), arah = []; for (const i of pilih) if (!no.has(i)) { no.set(i, arah.length); arah.push([0, 0, 0, 0, 0, 0]); }
      for (let i = 0; i < pilih.length; i += 3) {      // arah melintang pita & arah ke ujungnya di permukaan kain
        const [x, y, z] = [pilih[i], pilih[i + 1], pilih[i + 2]], e1 = [0, 1, 2].map((e) => P[3 * y + e] - P[3 * x + e]), e2 = [0, 1, 2].map((e) => P[3 * z + e] - P[3 * x + e]), nx = e1[1] * e2[2] - e1[2] * e2[1], ny = e1[2] * e2[0] - e1[0] * e2[2], nz = e1[0] * e2[1] - e1[1] * e2[0], nn = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1e-12;
        const g1 = [e2[1] * nz - e2[2] * ny, e2[2] * nx - e2[0] * nz, e2[0] * ny - e2[1] * nx], g2 = [ny * e1[2] - nz * e1[1], nz * e1[0] - nx * e1[2], nx * e1[1] - ny * e1[0]];
        for (const [f, s] of [[0, 0], [1, 3]]) { const a = F[4 * y + f] - F[4 * x + f], c = F[4 * z + f] - F[4 * x + f]; for (const q of [x, y, z]) { const w = arah[no.get(q)]; for (let e = 0; e < 3; e++) w[s + e] += (a * g1[e] + c * g2[e]) / nn; } }
      }
      const titik = new Map(), T = (i) => {
        let p = titik.get(i); if (p) return p; const w = arah[no.get(i)], a = 1 / (Math.hypot(w[0], w[1], w[2]) || 1), c = 1 / (Math.hypot(w[3], w[4], w[5]) || 1), x = P[3 * i], y = P[3 * i + 1], z = P[3 * i + 2]; let kc = 9; if (!G.gantung) for (const q of G.kancing) { const d = Math.hypot(x - q[0], y - q[1], z - q[2]); if (d < 0.015) kc = Math.min(kc, (d - 0.0052) * 100); }
        p = [x, y, z, N[3 * i], N[3 * i + 1], N[3 * i + 2], U[2 * i], U[2 * i + 1], V.ao[i], V.ruang[i], F[4 * i], F[4 * i + 1], F[4 * i + 2], w[0] * a, w[1] * a, w[2] * a, w[3] * c, w[4] * c, w[5] * c, k ? tinggiBawah(L, k, V.part, x, y, z, U[2 * i], U[2 * i + 1]) : 0, kc, F[4 * i + 3]]; titik.set(i, p); return p;
      };
      const out = V.part.startsWith('Lengan') || V.part === 'Manset' || V.part === 'TaliLengan' ? hasil.lengan : hasil.badan;
      const keluar = (p) => {
        const dT = Math.min(p[10], H - p[10]), dE = p[11], h = Math.min(profil(dT, 1), profil(dE, 1)), sT = profil(dT, 2), sE = profil(dE, 2), sg = p[10] < H / 2 ? 1 : -1, cap = p[9] - 0.00025; let t = p[19] + b.T; if (t > cap) t = Math.max(0.00004, cap * (p[19] > 0 ? 0.92 : 0.6)); t = Math.max(0.00003, Math.min(t, p[19] + b.T * h, t * (0.05 + 0.95 * h) + p[19]));
        const m = 1 / (Math.hypot(p[3], p[4], p[5]) || 1), nx = p[3] * m, ny = p[4] * m, nz = p[5] * m, a = Math.max(sT, sE), wT = sT ? sg * sT : 0, wE = sE, g = 1 / (Math.hypot(wT, wE) || 1), si = Math.sin(a), co = Math.cos(a), qx = (wT * p[13] + wE * p[16]) * g, qy = (wT * p[14] + wE * p[17]) * g, qz = (wT * p[15] + wE * p[18]) * g;
        let ax = nx * co - qx * si, ay = ny * co - qy * si, az = nz * co - qz * si; const c = 1 / (Math.hypot(ax, ay, az) || 1);
        out.push(p[0] + nx * t, p[1] + ny * t, p[2] + nz * t, ax * c, ay * c, az * c, p[6] / S, p[7] / S, p[12] * 10, p[10] * 10, p[8], p[21] > 0.5 && p[11] < 5.9 ? Math.max(0, p[11]) / 6 : 1, h);
      };
      for (let i = 0; i < pilih.length; i += 3) {
        let poli = [[T(pilih[i]), T(pilih[i + 1]), T(pilih[i + 2])]]; const [A, B, C] = poli[0], iris = (k_, garis, dari, sampai) => { const mn = Math.min(A[k_], B[k_], C[k_]), mx = Math.max(A[k_], B[k_], C[k_]); if (mn >= garis[3] && (garis.length < 5 || mx <= garis[4])) return; for (const v of garis) { if (v <= mn || v >= mx) continue; const Z = []; for (const p of poli) for (const q of potongPoli(p, k_, v)) if (q) Z.push(q); poli = Z; } poli = poli.filter((p) => { let c = 0; for (const q of p) c += q[k_]; c /= p.length; return c > dari && c < sampai; }); };
        iris(10, garisT, -tj, H + tj); if (Math.min(A[11], B[11], C[11]) < 0.09) iris(11, garisE, -tj, 1e9);
        if (Math.min(A[20], B[20], C[20]) < 0) { const Z = []; for (const p of poli) { const q = potongPoli(p, 20, 0)[1]; if (q && q.some((v) => v[20] > 1e-6)) Z.push(q); } poli = Z; }      // lubang di bawah kancing: kancing dijahit di atas pita
        for (const p of poli) for (let q = 1; q < p.length - 1; q++) { keluar(p[0]); keluar(p[q]); keluar(p[q + 1]); }
      }
    }
    return { badan: Float32Array.from(hasil.badan), lengan: Float32Array.from(hasil.lengan) };
  }
  const NV = 13;      // angka per titik jadi: titik 3, normal 3, uv 2, uv1 2, AO, ujung, tinggi tepi
  function isiJala(j, C, lengan_) {
    let n = C.reduce((a, c) => a + c.length / NV, 0); const g = new THREE.BufferGeometry(), gantung = pakaiGantung(info); j.visible = n > 0; j.geometry.dispose(); j.geometry = g;
    if (!n) { if (!gantung) return; const q = new THREE.Vector3().fromBufferAttribute(meshes.find((m) => m.userData.part === 'Badan').geometry.attributes.position, 0).toArray(); C = [Float32Array.from([0, 1, 2].flatMap(() => [...q, 0, 1, 0, 0, 0, 0, 0, 1, 1, 1]))]; n = 3; }      // pemasang ayunan memerlukan jala berisi: satu titik di dalam kainnya, tidak digambar
    const P = new Float32Array(n * 3), N = new Float32Array(n * 3), U = new Float32Array(n * 2), U1 = new Float32Array(n * 2), W = new Float32Array(n * 4).fill(1); let o_ = 0;
    for (const c of C) for (let i = 0; i < c.length; i += NV, o_++) { for (let e = 0; e < 3; e++) { P[3 * o_ + e] = c[i + e]; N[3 * o_ + e] = c[i + 3 + e]; W[4 * o_ + e] = c[i + 10 + e]; } U[2 * o_] = c[i + 6]; U[2 * o_ + 1] = c[i + 7]; U1[2 * o_] = c[i + 8]; U1[2 * o_ + 1] = c[i + 9]; }
    for (const [a, v, k] of [['position', P, 3], ['normal', N, 3], ['uv', U, 2], ['uv1', U1, 2], ['color', W, 4]]) g.setAttribute(a, new THREE.BufferAttribute(v, k));
    if (gantung) g.setAttribute('gyLengan', new THREE.BufferAttribute(new Float32Array(n).fill(lengan_ ? 1 : 0), 1)); g.computeBoundingSphere();
  }
  // bangun ulang pita yang berubah; paksa = model kainnya berganti
  let sigPita = ''; const pitaBasi = () => { dasar = null; wujudPita = []; sigPita = ''; };
  function bangunPita(paksa = false) {
    if (paksa) pitaBasi(); if (celahIkutPita()) terapkanSaku(); const L = susunPita(), sig = JSON.stringify(L); if (sig === sigPita) { requestRender(); return; } sigPita = sig;
    const lama = new Map(wujudPita.map((w) => [w.sig, w])), beririsan = (a, b) => !(a.bentuk === 'badan' && b.bentuk === 'badan' && (a.y0 > b.y0 + b.H + 1 || b.y0 > a.y0 + a.H + 1)) && !((a.bentuk === 'lengan') !== (b.bentuk === 'lengan') && a.bentuk !== 'potong' && b.bentuk !== 'potong') && !(a.bentuk === 'lengan' && b.bentuk === 'lengan' && (a.d0 > b.d0 + b.H + 1 || b.d0 > a.d0 + a.H + 1));
    wujudPita = L.map((b, k) => { const sg = JSON.stringify([b, L.slice(0, k).filter((c) => beririsan(c, b))]), w = lama.get(sg); return w || { sig: sg, set: b.set, ...bangunSatuPita(L, k) }; }); daftarPita = L;
    jalaPita.forEach((j, q) => { const W = wujudPita.filter((w) => w.set === q >> 1).map((w) => (q % 2 ? w.lengan : w.badan)).filter((c) => c.length); isiJala(j, W, q % 2 === 1); });
    if (fx.relief.length && !fx.relief.some((r) => r.draft)) {      // bordir timbul dibangun ulang supaya yang tertutup pita ikut rata
      clearTimeout(relief.timer); for (const m of relief.grup) m.visible = false; relief.timer = setTimeout(() => { bangunRelief(); requestRender(); }, 150);
    }
    requestRender();
  }
  const pitaKotor = () => bangunPita(), adaPita = () => daftarPita.length > 0;      // pitaKotor: susunan saku berubah, ujung pita bahu bisa pindah
  // Titik (koordinat model, m; uv atlas dalam cm) berada di bawah pita?
  function diPita(part, P, ux, uy) { if (!SUMBER_PITA.includes(part)) return false; for (const b of daftarPita) if (medan(b, part, P[0], P[1], P[2], ux, uy) && mt >= 0 && mt <= b.H && me >= 0) return true; return false; }
  // daerah yang tertutup saku (kanvas pola): di situ pita tidak digambar
  function gambarTutup(L) {
    const x = tutupKanvas.getContext('2d'), k = tutupKanvas.width / S; x.fillStyle = '#000'; x.fillRect(0, 0, tutupKanvas.width, tutupKanvas.height); x.fillStyle = '#fff';
    for (const [e, l] of L) for (const P of siluet(e)) { x.beginPath(); for (const [u, v] of P) x.lineTo(l.X(u / 100, v / 100) * k, l.Y(u / 100, v / 100) * k); x.closePath(); x.fill(); }
    tutupTex.needsUpdate = true;
  }
  // garis luar tiap lapis saku (kantong, tutup; cm di bingkai saku), masuk 1,8 mm: pita terselip sedikit di bawah tepi sakunya
  function siluet(e) {
    const R = regang(e), kunci = `${e.tutup}|${e.arah}|${e.lipit}`; R.siluet ??= new Map(); let L = R.siluet.get(kunci); if (L) return L; const G = new Map(), j = jenisSaku(e.jenis);
    for (const [nama, s] of j.bagian) { const B = syarat(e, s) && lembaran.get(nama) ? lembarRegang(nama, R) : null; if (!B || pustaka.kaku[nama] || pustaka.gigi[nama] || nama.endsWith('-lubang')) continue; const Q = G.get(B.part) || []; for (let i = 0; i < B.n; i++) Q.push([B.pos[3 * i] * 100, B.pos[3 * i + 1] * 100]); G.set(B.part, Q); }
    const datar = !G.size; L = datar ? [R.bentuk] : [...G.values()].map(lambung);
    L = L.map((P) => { let Q = P; const n = P.length, luas = P.reduce((a, p, i) => a + p[0] * P[(i + 1) % n][1] - p[1] * P[(i + 1) % n][0], 0), arah = Math.sign(luas), xs = P.map((p) => p[0]), ys = P.map((p) => p[1]), d = Math.min(0.18, 0.2 * Math.min(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)));
      for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % n], m = Math.hypot(b[0] - a[0], b[1] - a[1]); if (m < 1e-6) continue; const nx = (-(b[1] - a[1]) / m) * arah, ny = ((b[0] - a[0]) / m) * arah, f = (p) => (p[0] - a[0]) * nx + (p[1] - a[1]) * ny - d, H = []; for (let q = 0; q < Q.length; q++) { const u = Q[q], v = Q[(q + 1) % Q.length], fu = f(u), fv = f(v); if (fu >= 0) H.push(u); if (fu * fv < 0) { const t = fu / (fu - fv); H.push([u[0] + (v[0] - u[0]) * t, u[1] + (v[1] - u[1]) * t]); } } Q = H; }
      return Q; }).filter((P) => P.length > 2); if (!datar) R.siluet.set(kunci, L); return L;
  }
  const potonganRapi = (L, maks) => (L || []).slice(0, maks).map((q) => ({ x: +q.x, y: +q.y, lengthCm: Math.max(REFLECTIVE.lengthCm.min, +q.lengthCm || 15), orient: q.orient === 'tegak' ? 'tegak' : 'mendatar', pola: q.pola || null })), salinPita = (d) => JSON.parse(JSON.stringify(d));
  // Atur pita reflektif. Semua kunci boleh sebagian: { on (pita melingkar), placements: { dada, pinggang, lengan, bahu }, widthCm (1..5),
  //   edge: { position: 'tanpa' | 'atas' | 'bawah' | 'keduanya', color: 'oranye' | 'hijau', widthCm (0..3) },
  //   pieces: [{ x, y (tengah, cm atlas seperti layer desain), lengthCm (min. 1, tanpa batas atas), orient: 'mendatar' | 'tegak', pola }] } — pita potongan, tampil walau on = false
  function setReflective(opt = {}) {
    if (opt.on !== undefined) pita.on = !!opt.on;
    if (opt.placements) Object.assign(pita.placements, opt.placements);
    if (opt.widthCm !== undefined) pita.widthCm = +opt.widthCm;
    if (opt.edge) Object.assign(pita.edge, opt.edge);
    if (opt.pieces) pita.pieces = potonganRapi(opt.pieces, REFLECTIVE.maxPieces);
    bangunPita();
  }
  const getReflective = () => salinPita(pita);
  // Atur bis kain (pita kain timbul). Semua kunci boleh sebagian: { on, placements: { dada, pinggang, lengan, bahu }, widthCm (1..5), color, pieces: seperti di setReflective }
  function setBis(opt = {}) {
    if (opt.on !== undefined) bis.on = !!opt.on;
    if (opt.placements) Object.assign(bis.placements, opt.placements);
    if (opt.widthCm !== undefined) bis.widthCm = jepit(+opt.widthCm || BISK.bawaan.widthCm, BISK.lebar_cm[0], BISK.lebar_cm[1]);
    if (opt.color) { bis.color = opt.color; bahanPita[1].color.set(opt.color); }
    if (opt.pieces) bis.pieces = potonganRapi(opt.pieces, BISK.maks_potongan);
    bangunPita(); return getBis();
  }
  const getBis = () => salinPita(bis);
  // Cahaya malam: lampu diredupkan, pita reflektif memantulkan cahaya dari arah kamera (seperti lampu kendaraan).
  let malam = false; const terangAsli = { key: key.intensity, rim: rim.intensity, env: scene.environmentIntensity };
  function setNightView(on) {
    malam = !!on; shared.uRefNight.value = malam ? 1 : 0;
    key.intensity = terangAsli.key * (malam ? 0.06 : 1); rim.intensity = terangAsli.rim * (malam ? 0.05 : 1); scene.environmentIntensity = terangAsli.env * (malam ? 0.12 : 1);
    requestRender();
  }

  // --- pilihan lengan ---
  let antre = Promise.resolve();
  function gantiJahitan(st) { for (const m of [...FABRIC_PARTS.map((p) => mats[p].luar), ...Object.values(matsGantung), ...bahanSaku.values()]) if (m.normalMap === stitchN) m.normalMap = st; stitchN.dispose(); stitchN = st; }
  const gantiPermukaan = (per) => { const p = petaPermukaan(info); permukaan = buatPermukaan(p, per); permukaanKini = p.berkas; };
  function setSleeve(id) {
    const kerja = antre.then(async () => {
      if (id === lengan) return false;
      const inf = await muatInfo(id);
      const [g, st, mi, per] = await Promise.all([muatGlb(inf), loadTex(petaJahitan(inf)), loadImg(inf.tekstur.masker_pola), ambil(petaPermukaan(inf).berkas, 'arrayBuffer'), pakaiGantung(inf) ? null : siapkanSaku(), siapkanKerah(inf)]);
      goyang?.lepas(); goyang = null; const lama = info;
      pasang(g.scene, inf); gantiJahitan(st); maskImg = mi; info = inf; lengan = id; GJ = inf.pilihan?.garis_jahitan || {}; shared.uYokeVMax.value = (GJ.tinggi_pola_maks_cm || 0) / S; applySeams();
      gantiPermukaan(per); celahBaru(() => sakuKeLengan(lama)); terapkanSaku(true); bangunPita();
      await aturGantung(inf);
      requestRender();
      return true;
    });
    antre = kerja.catch(() => {});
    return kerja;
  }

  // ganti kerah: 'kemeja' atau 'shanghai'. true = terpasang, false = id tidak dikenal. Warna, saku, pita, bis dan desain tetap; saku yang tidak muat lagi di dekat leher digeser secukupnya (kembali ke tempatnya saat kerahnya cocok lagi)
  function setKerah(id) {
    const kerja = antre.then(async () => {
      if (!KERAH.some((k) => k.id === id)) return false; if (id === kerah) return true;
      if (pakaiGantung(info)) { kerah = id; return true; }                  // tergantung: selalu kerah kemeja. Pilihannya diingat dan dipasang saat tidak tergantung lagi
      const [g, st, per] = await Promise.all([muatGlb(info, id), loadTex(petaJahitan(info, id)), ambil(petaPermukaan(info, id).berkas, 'arrayBuffer'), siapkanKerah(info, id)]);
      kerah = id; pasang(g.scene); gantiJahitan(st); gantiPermukaan(per); celahBaru(() => sakuKeLengan(info)); terapkanSaku(true); bangunPita(); await aturGantung(info);
      requestRender(); return true;
    });
    antre = kerja.catch(() => {});
    return kerja;
  }
  // tinggi kerah Shanghai (cm, dibulatkan ke info.kerah: langkah_cm; null = tinggi bawaan). Hasilnya tinggi yang dipakai, atau null bila kerah yang terpasang tidak bisa diatur. Pilihannya diingat saat kerahnya diganti
  const getTinggiKerah = () => tinggiPas(KERAH.find((k) => k.id === kerah));
  async function setTinggiKerah(cm) {
    const lama = getTinggiKerah(); tinggiMau = cm == null || !Number.isFinite(+cm) ? null : +cm; const kini = getTinggiKerah(), k = modelKerah(info); if (!jalaKerah || kini === lama) return kini;
    isiKerah(jalaKerah.geometry, k, info); segarkanJejak(letakSemua()); dasar = null; const [X, Y, W, H] = info.pola[k.bentuk.pola].rect_cm, diSini = (x, y) => x > X && x < X + W && y > Y - 6 && y < Y + H + 6;
    if (daftarPita.some((b) => b.bentuk === 'potong' && diSini(b.x, b.y))) bangunPita(true); if (fx.relief.some((r) => diSini(r.x, r.y))) { relief.gen++; updateDesign(); }      // hanya yang memang ditempel di kerahnya
    requestRender(); return kini;
  }

  // lidah bahu: true = terpasang (bawaan), false = dilepas bersama kancingnya. Langsung jadi (bukan async) dan tetap berlaku saat lengan atau kerah diganti. Warnanya diingat; saku, desain, pita dan bis tetap di tempatnya
  function setLidahBahu(on = true) {
    on = !!on; if (on === bahu.on) return on; bahu.on = on; if (!sendiri.has('LidahPunggung')) setPartColor('LidahPunggung', null); if (pakaiGantung(info)) return on;      // tergantung: diingat, dipakai saat tidak tergantung lagi
    tampilkanBahu(); bangunPita(true); const K = ['lidah_kiri', 'lidah_kanan'].map((n) => info.pola[n]?.rect_cm).filter(Boolean);
    if (fx.relief.some((q) => K.some(([x, y, w, h]) => q.x > x - 6 && q.x < x + w + 6 && q.y > y - 6 && q.y < y + h + 6))) { relief.gen++; updateDesign(); }      // bordir timbul yang ditempel di lidah bahunya
    requestRender(); return on;
  }

  // tampilan gantung nyala/mati (lengan tanpa model gantung tetap tampil biasa); desain tidak berubah
  function setHanging(on) {
    const kerja = antre.then(async () => {
      gantungOn = !!on;
      if (pakaiGantung(info) === !!gantunganAktif) return !!gantunganAktif;
      const [g, st, , , per] = await Promise.all([muatGlb(info), loadTex(petaJahitan(info)), pakaiGantung(info) ? null : siapkanSaku(), siapkanKerah(info), pakaiGantung(info) || petaPermukaan(info).berkas === permukaanKini ? null : ambil(petaPermukaan(info).berkas, 'arrayBuffer')]);      // kerahnya bisa sudah diganti selama tergantung
      goyang?.lepas(); goyang = null;
      pasang(g.scene); gantiJahitan(st); if (per) gantiPermukaan(per); celahBaru(() => per && sakuKeLengan(info)); terapkanSaku(true); bangunPita(); await aturGantung(info);
      camera.position.sub(controls.target).setLength(fitDist()).add(controls.target); controls.update();
      requestRender();
      return !!gantunganAktif;
    });
    antre = kerja.catch(() => {});
    return kerja;
  }
  setSaku(o.saku); if (o.kain) setKain(o.kain); if (o.reflective) setReflective(o.reflective); if (o.bis) setBis(o.bis); if (o.ventilasi) setVentilasi(o.ventilasi); if (o.lidahPunggung) setLidahPunggung(o.lidahPunggung);
  await aturGantung(info);
  if (gantunganAktif && !jarakPas) { camera.position.set(0, size.y * 0.05, fitDist()).add(pusat); controls.update(); }

  const api = {
    get info() { return info; }, PARTS, FABRIC_PARTS, renderer, scene, camera, controls, model,
    designCanvas, designCtx, get maskImage() { return maskImg; }, pxPerCm, cmToPx: (cm) => cm * pxPerCm,
    setPartColor, setFabricColor, getColors,
    setKain, getKain, get kainPilihan() { return KAIN.pilihan.map((k) => ({ id: k.id, nama: k.nama, keterangan: k.keterangan, gambar: k.gambar && url(k.gambar), kotakCm: k.kotak_cm ?? null })); },      // jenis kain seluruh PDH
    setVentilasi, getVentilasi,                            // ventilasi punggung (info.ventilasi); letakSaku / geserSaku / hapusSaku('ventilasi') juga berlaku untuknya
    setLidahBahu, getLidahBahu: () => bahu.on,             // lidah bahu terpasang / dilepas (info.lidah_bahu)
    setLidahPunggung, getLidahPunggung,                    // lidah punggung (info.lidah_punggung); letakSaku / geserSaku / hapusSaku('lidah_punggung') juga berlaku untuknya
    setKerah, getKerah: () => kerah, setTinggiKerah, getTinggiKerah,      // kerah kemeja / Shanghai (async), tinggi kerah Shanghai 2..3 cm (async)
    get kerahPilihan() { return KERAH.map((k) => ({ id: k.id, nama: k.nama, keterangan: k.keterangan, gambar: k.gambar && url(k.gambar), punyaKerah: true, tinggi: k.tinggi ? { min: k.tinggi.min_cm, max: k.tinggi.maks_cm, step: k.tinggi.langkah_cm, bawaan: k.tinggi.bawaan_cm } : null })); },
    getSaku, setSaku, tambahSaku, ubahSaku, geserSaku, hapusSaku, letakSaku, ukuranSaku, getAreaCetak,      // saku pilihan (info.saku); getAreaCetak() = area cetak yang tersedia sesuai susunan saku
    TOP_PARTS: Object.keys(TOP_PARTS), setSeam, getSeam, updateDesign, clearDesign, drawLayer, analyzeColors, TECHNIQUES, STITCHES, THREAD_SIZES, pick, panelAt, setView, setViewNow, setDragMode, getDragMode: () => dragMode, screenshot, requestRender, dispose,
    async setBackSeam(on) { setSeam('belakang', { on }); },      // nama lama, tetap berfungsi
    getBackSeam: () => seams.belakang.on,
    setDesignVisible(on) { shared.uDesignOn.value = on ? 1 : 0; for (const m of relief.grup) m.visible = !!on; requestRender(); },
    setWeaveStrength(v) { shared.uDetailScale.value.set(v, -v); requestRender(); },                    // anyaman kain saat didekati
    setFabricGrain(v) { shared.uGrain.value = Math.max(0, Math.min(2, +v || 0)); requestRender(); },   // serat kain dari jarak biasa
    lights: { key, rim, rig },                             // untuk penyetelan lanjut (mis. pdh.lights.key.intensity)
    setMannequinVisible,                                   // async: memuat manekin_pdh.glb saat pertama kali
    setMannequinParts(parts) { Object.assign(mk.parts, parts); applyMannequinParts(); },
    isMannequinVisible: () => mk.visible,
    setLabelLogo,                                          // async: URL / kanvas / gambar 5:6 untuk label leher; null = label polos
    get label() { return labelMesh; },                     // mesh label leher (null kalau pdh.json tidak punya "label")
    SLEEVES: LENGAN.map(({ id, nama }) => ({ id, nama })),  // pilihan lengan: [{ id: 'panjang', nama: 'Panjang' }, { id: 'pendek', nama: 'Pendek' }, { id: 'gulung', nama: 'Panjang digulung' }]
    getSleeve: () => lengan,
    setSleeve,                                             // async: ganti lengan; resolve true bila berganti. Sesudahnya pakai pdh.info (pola, area cetak) yang baru lalu gambar ulang desain
    REFLECTIVE, setReflective, getReflective,              // pita reflektif (lihat REFLECTIVE untuk pilihan dan batas lebar)
    setBis, getBis,                                        // bis kain timbul, warna bebas (info.bis); letaknya sama dengan pita reflektif
    setNightView, isNightView: () => malam,                // cahaya malam: memperlihatkan pantulan pita reflektif
    setHanging,                                            // async: true = tampil tergantung (lengan panjang), false = biasa
    isHanging: () => !!gantunganAktif, hasHanging: () => !!info.gantung,
    setSwingMode(m) { modeAyun = m === 'geser' ? 'geser' : 'putar'; if (goyang) goyang.mode = modeAyun; },   // seret: 'putar' di kait | 'geser' di rel
    getSwingMode: () => modeAyun,
    get swing() { return goyang; },                       // lanjutan: keadaan ayunan (null bila tidak tergantung)
  };
  {                                                        // logo label bawaan (dari pdh.json / opsi)
    const src = o.labelLogo === 'auto' ? info.label?.logo : o.labelLogo;
    if (src) await setLabelLogo(src).catch((e) => console.warn('pdh3d: logo label tidak termuat', e));
  }
  await susun; await renderer.compileAsync(scene, camera); contohLabel.dispose(); siap = true; requestRender();
  // bahan pita & puring ventilasi menyusul di latar sesudah PDH tampil, jadi pemakaian pertamanya tidak menahan halaman (dilewati bila peramban tidak bisa menyusun shader di latar)
  if (!gantunganAktif && renderer.extensions.has('KHR_parallel_shader_compile')) tPita = setTimeout(() => { pemanas.clear(); for (const m of [...bahanPita, bahanPuring, mats.Ritsleting.luar, mats.Kepala.luar]) pemanas.add(new THREE.Mesh(contoh, m)); renderer.compile(pemanas, camera, scene); }, 500);
  return api;
}
