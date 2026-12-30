// rompi3d.js — penampil rompi lapangan 3D yang realistis untuk studio desain, gaya ghost mannequin (tanpa manekin).
// Butuh three.js r163 ke atas (diuji dengan r187). Tidak bergantung pada React/Vue. Dibuat dari alma3d.js / pdh3d.js: cara pakainya sama.
//
//   const rompi = await createRompi3D(document.getElementById('viewer'), { baseUrl: '/models/rompi/' });
//   rompi.setFabricColor('#b5a888');            // semua kain; ritsleting, furing & kancing ikut selama belum diberi warna sendiri
//   rompi.setPartColor('TutupSaku', '#1f2a44'); // atau per bagian (lihat PARTS); setPartColor('Ritsleting', null) = kembali ikut warna badan
//   const id = rompi.tambahSaku({ jenis: 'kargo', sudut: 'bulat', ukuran: 'besar', pola: 'belakang', x: 105, y: 40, pasangan: true });   // x, y = pusat saku (cm kanvas); tanpa x, y: dicarikan tempat kosong; null = tidak ada tempat
//   rompi.ubahSaku(id, { jenis: 'lipit', sudut: 'siku' }); rompi.ubahSaku(id, { lebar: 11, tinggi: 13 }); rompi.geserSaku(id, { pola: 'belakang', x: 105, y: 58 }); rompi.hapusSaku(id); rompi.setSaku(null);   // null = susunan awal
//   const p = rompi.tambahPita({ bahan: 'nilon', lebarCm: 4, warna: '#26272a' }); rompi.ubahPita(p, { tinggi: 30 }); rompi.hapusPita(p);   // bis kain & pita; bahan 'kain' | 'nilon' | 'garis' | 'reflektif', arah 'mendatar' | 'tegak' (kain & reflektif)
//   rompi.setBis({ jenis: 'reflektif', lebarCm: 2, letak: { leher: true, lengan: true, bawah: true, saku: false } });   // reflektif di tepi; 'tanpa' = dilepas
//   rompi.setVentilasi({ jenis: 'utuh', utuh: { y: 25 }, warna: '#1d1e20' });   // celah di punggung: 'tanpa' | 'utuh' (1 lubang) | 'lurus' (2 lubang) | 'lancip' | 'tegak' (kiri & kanan)
//   rompi.ubahSaku(id, { kunci: 'perekat' }); rompi.ubahSaku(id, { warna: { tutup: '#1f2a44', kancing: '#17181a' } });   // pengunci tutup: 'kancing' | 'perekat' | 'besi' | 'tanpa'; warna khusus saku itu (null = ikut warna umum)
//   rompi.ubahSaku(id, { arah: 'tegak' });      // saku ritsleting: 'mendatar' | 'tegak'
//   rompi.setSeam('belakang', { on: true, heightCm: 19.5, color: '#1f2a44' });   // garis jahitan mendatar 'depan' | 'belakang': kain di atasnya berwarna sendiri; heightCm = cm turun dari bahu
//   rompi.setBelahan(true);                     // belahan V terbalik di tengah bawah punggung: pilihan berbiaya, bawaannya tidak dipakai. Kembali false bila saku punggung yang menutupinya tidak punya tempat lain
//   rompi.setDepan({ tutup: 'kancing', kancing: 'besi', penutup: false, warna: { besi: '#8c8f95' } });   // tengah depan: 'ritsleting' (bawaan) | 'kancing' biasa atau 'besi'; penutup: true = kain dari sisi kiri yang menutupi ritsleting / kancingnya
//   await rompi.setKupluk({ keadaan: 'punggung' });   // kupluk (tudung) di ritsleting balik kerah, pilihan berbiaya: 'punggung' | 'dipakai' | 'lepas' (dicopot, ritsletingnya tetap); null = tanpa kupluk (bawaan). Warna: setPartColor('Kupluk' | 'KuplukDalam', hex)
//   rompi.setLidahBahu(true); rompi.setNightView(true);   // lidah bahu; lampu diredupkan supaya pantulan reflektif terlihat
//   await rompi.setKerah('tegak');              // 'v' | 'bulat' (kerah O) | 'tegak' (kerah tinggi) | 'reguler' (kerah kemeja), dari rompi.json (kerah.pilihan); warna, saku dan desain tidak berubah
//   await rompi.setTinggiKerah(3);              // kerah tinggi saja: 2 - 5 cm; sampai 3 cm (gaya Shanghai) ritsletingnya berhenti di lingkar leher; null = 5 cm
//   rompi.setPartColor('Kerah', '#1f2a44');     // warna kerah sendiri; null = ikut warna badan lagi
//   rompi.setKain('ripstop');                   // jenis kain untuk semua kain luar: 'drill' (bawaan) | 'ripstop' (kotak-kotak 0,5 cm); daftarnya di kainPilihan. Warna, sablon dan bordir tidak berubah
//   rompi.ubahPita(p, { warna: '#1f2a44', warna2: '#c9a24b', sambungan: { letak: 70, miring: 45 } });      // bis kain dua warna, sambungannya miring; warna2: null = satu warna
//   rompi.ubahSaku(id, { tinggi: 3, tinggiLuar: 2.4, warna: { saku2: '#c9a24b' }, sambungan: { saku: { letak: 60, miring: 40 } } });   // saku dua warna; saku bibir: tinggi sisi dalam & luarnya boleh berbeda, warnanya sampai tiga (saku3)
//   rompi.setModePotong('gambar', { warna: '#24365c', cermin: true });    // potongan warna yang digambar sendiri langsung di rompi: 'gambar' | 'geser' | 'warnai' | null = selesai. rompi.getPotongan() / setPotongan(...) = simpan / muat
//   rompi.clearDesign(); rompi.drawLayer(gambar, { x, y, w, pola: 'depan_kiri', technique: 'bordir', colors: [...] }); rompi.updateDesign();
//
// Kanvas desain memakai tata letak pola di rompi.json: 150×150 cm, x ke kanan, y ke bawah. Kiri/kanan = sisi pemakai.

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export const PARTS = ['Badan', 'Saku', 'TutupSaku', 'Kerah', 'LidahBahu', 'Kupluk', 'KuplukDalam', 'Ritsleting', 'Kepala', 'Kancing', 'Furing'];      // Ritsleting = pita & gigi; Kepala = kepala ritsleting (logam); Kerah = kain kerah tinggi / kerah kemeja (kerah V dan kerah O tidak punya)
export const FABRIC_PARTS = ['Badan', 'Saku', 'TutupSaku'];                     // kain luar (setFabricColor)
const IKUT_BADAN = ['Kerah', 'LidahBahu', 'Kupluk', 'Ritsleting', 'Kancing', 'Furing'], IKUT_ATAS = ['Kerah', 'LidahBahu', 'Kupluk'];              // ikut warna badan sampai diberi warna sendiri; KuplukDalam ikut warna Kupluk
// Tepi kain stabilo pada pita reflektif (lihat tambahPita); pilihannya sama dengan paket PDH.
export const REFLECTIVE = {
  edgePositions: [{ id: 'tanpa', nama: 'Tanpa' }, { id: 'atas', nama: 'Atas saja' }, { id: 'bawah', nama: 'Bawah saja' }, { id: 'keduanya', nama: 'Atas & bawah' }],
  edgeColors: [{ id: 'oranye', nama: 'Oranye stabilo', hex: '#ff5a14' }, { id: 'hijau', nama: 'Hijau stabilo', hex: '#a6ff1c' }],
  edgeWidthCm: { min: 0.5, max: 3, step: 0.5 },                 // lebar tepi stabilo
};
export const SAKU_SUDUT = { bulat: 'Sudut bulat', miring: 'Sudut miring', siku: 'Sudut siku' };       // saku & tutupnya selalu bersudut sama
const BERSISI_DALAM = [];      // sisi dalam rompi = furing jala (bagian sendiri)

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

// pembaca kisi jarak & posisi ke garis (mm) untuk shader kain: peta = nama teksturnya, nama = akhiran fungsinya
const BACA_KISI = (peta, nama) => `	// empat titik kisi dibaca lalu diinterpolasi sendiri (jarak ke garis lurus = linear, jadi garisnya tajam walau kisinya kasar)
	bool petak${nama}( ivec2 i, vec2 f, float mm, out vec4 g, out vec2 ds ) {	// satu petak kisi (4 titik): benar bila keempatnya milik garis yang sama
		vec2 a = texelFetch( ${peta}, i, 0 ).rg, b = texelFetch( ${peta}, i + ivec2( 1, 0 ), 0 ).rg, c = texelFetch( ${peta}, i + ivec2( 0, 1 ), 0 ).rg, d = texelFetch( ${peta}, i + ivec2( 1, 1 ), 0 ).rg;
		vec2 lo = min( min( a, b ), min( c, d ) ), hi = max( max( a, b ), max( c, d ) ), t = hi - lo;
		ds = vec2( mix( b.y - a.y, d.y - c.y, f.y ), mix( c.y - a.y, d.y - b.y, f.x ) ) / mm; g = vec4( mix( mix( a, b, f.x ), mix( c, d, f.x ), f.y ), vec2( mix( b.x - a.x, d.x - c.x, f.y ), mix( c.x - a.x, d.x - b.x, f.x ) ) / mm );
		if ( hi.x > 40.0 ) { ds = vec2( 0.0 ); g = vec4( 99.0, 0.0, 0.0, 0.0 ); }	// di luar jangkauan garis
		return hi.x > 40.0 || max( t.x, t.y ) <= 3.2 * mm;
	}
	vec4 garis${nama}( vec2 uv, out vec2 ds ) {	// hasil: x = jarak (mm), y = posisi (mm), zw = arah menjauhi garis (per mm); ds = arah sepanjang garis
		vec2 sz = vec2( textureSize( ${peta}, 0 ) ), p = uv * sz - 0.5, f = fract( p ); ivec2 i = ivec2( floor( p ) ); float mm = uFxMmG / sz.x; vec4 g;
		if ( petak${nama}( i, f, mm, g, ds ) ) return g;
		vec4 h = vec4( 99.0, 0.0, 0.0, 0.0 ); vec2 dh = vec2( 0.0 ), dk; float dekatnya = 1e3;	// persilangan atau sudut: diteruskan dari petak utuh di sebelahnya, benang yang paling dekat yang dipakai
		for ( int k = 0; k < 9; k ++ ) { ivec2 o = ivec2( k % 3, k / 3 ) - 1; if ( petak${nama}( i + o, f - vec2( o ), mm, g, dk ) && g.x < 40.0 ) { float t = g.y > 15000.0 ? min( abs( g.x ), abs( g.x - 6.2 ) ) : abs( g.x ); if ( t < dekatnya ) { dekatnya = t; h = g; dh = dk; } } }
		ds = dh; return h;
	}
`;
function patchShader(shader, u, defines) {
  Object.assign(shader.uniforms, u);
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec2 vJahit;\n#ifdef ROMPI_REKAT\n\tattribute vec4 rekat; varying vec4 vRekat;\n#ifdef ROMPI_POTONG\n\tattribute vec4 sambung; varying vec4 vSambung;\n#endif\n#endif')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\n#ifdef ROMPI_REKAT\n\tvRekat = rekat;\n#ifdef ROMPI_POTONG\n\tvSambung = sambung;\n#endif\n#endif\n#ifdef USE_UV1\n\tvJahit = uv1;\n#else\n\tvJahit = vec2( 0.05, 0.0 );\n#endif');
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>
uniform sampler2D uDesign; uniform float uDesignOn; uniform float uFxMmG; uniform float uBagian;	// 1 = badan & tepi ventilasi, 0 = lidah bahu, kupluk, saku & tutup saku, -1 = kerah: satu shader untuk beberapa bagian
uniform sampler2D uDetailMap; uniform float uDetailRepeat; uniform vec2 uDetailScale;
#ifdef ROMPI_DETAIL
	uniform float uKain; uniform vec2 uKainRata; uniform vec2 uKainGeser; vec4 kTenun = vec4( 0.5, 0.5, 1.0, 1.0 ); float kTutupKain = 0.0;	// uKain: 0 = drill, 1 = ripstop; uKainGeser: mm, tiap bagian dipotong dari tempat lain di kainnya
	// kain ripstop: warna c dengan benang tebal (t.b) dan alur gelapnya (t.a); rata-ratanya tetap c. Seperti kain aslinya, garisnya tampak lebih terang di warna gelap & sedang (g = 1), lebih gelap di warna terang.
	// jauh (0..1) = dilihat dari jarak biasa: garisnya diperkuat supaya kotaknya tetap terbaca, dan di warna gelap & sedang alurnya dilemahkan supaya tidak meniadakan benang di sebelahnya
	vec3 kotakKain( vec3 c, vec4 t, vec2 rata, float jauh ) {
		float l = dot( c, vec3( 0.2126, 0.7152, 0.0722 ) ), g = 1.0 - smoothstep( 0.31, 0.34, l );
		vec3 terang = mix( c * 0.06, c * mix( 0.8, 0.5, smoothstep( 0.02, 0.2, l ) ) + 0.02, g ) * ( 1.0 + mix( 0.9, 1.7, g * smoothstep( 0.03, 0.12, l ) ) * jauh );
		vec3 gelap = c * ( mix( 0.6, 0.34, smoothstep( 0.25, 0.7, l ) ) * ( 1.0 + 0.9 * jauh ) * ( 1.0 - 0.8 * jauh * g ) );
		return c + terang * ( t.b - rata.x ) - gelap * ( t.a - rata.y );
	}
#endif
uniform float uInkFlatten; uniform float uInkRoughness; uniform float uAOStrength; uniform float uAODirect; uniform float uBounce;
uniform sampler2D uGrainMap; uniform vec2 uGrainRep; uniform float uGrain; uniform float uGrainBump; uniform float uFiberFloor;
float inkA = 0.0;
varying vec2 vJahit;	// garis jahitan bagian yang menempel (saku, tutup): x = jarak bertanda ke garis (m), y = posisi sepanjang garis (m)
uniform highp sampler2D uGaris; uniform sampler2D uBayang; 	// uGaris: rg = (jarak, posisi) mm ke garis jahitan terdekat (badan: di pola; saku: di ubin pustaka saku); uBayang: bayangan sentuh di sekitar saku
#ifdef ROMPI_SAKU
	#define DESAIN_ON ( uDesignOn * vColor.g )	// sisi dalam saku & sisi lipat kargo tidak menerima desain
#elif defined( ROMPI_CELAH )
	#define DESAIN_ON ( uDesignOn * ( 1.0 - kJala ) * ( vColor.a > 3.5 && uBagian > 0.5 ? vColor.g : 1.0 ) )
#else
	#define DESAIN_ON uDesignOn
#endif
#ifdef ROMPI_CELAH
	// ventilasi punggung. uCelah: jenis (1 lurus, 2 lancip, 3 tegak kiri-kanan), tengah punggung, tegak: jarak celah dari tengah | lainnya: tinggi tepi, tegak: pusat | lainnya: setengah lebar (cm kanvas)
	uniform vec4 uCelah; uniform vec4 uCelah2; uniform vec3 uCelahWarna; uniform vec4 uBelah; float kBelah = 0.0; float kJala = 0.0; vec3 sCelah = vec3( -9.0, 99.0, -9.0 );	// kJala: puring jala; uBelah: tengah punggung, puncak bukaan belahan, setengah bukaan per cm, dipakai?; kBelah: kain di dalam bukaan (tanpa jahitan)
	vec3 celahDi( vec2 p ) {	// cm: di balik tepi kain atas, dari tepi kain seberang, dari ujung celah
		float X = abs( p.x - uCelah.y ), q = clamp( ( p.y - uCelah.w ) / uCelah2.y, -1.0, 1.0 ), t = X / uCelah.w;
		if ( uCelah.x > 2.5 ) return vec3( uCelah.z - uCelah2.x * ( 1.0 - q * q ) - X, X - uCelah.z, uCelah2.y - abs( p.y - uCelah.w ) );
		return vec3( uCelah.z + uCelah2.x * pow( clamp( 1.0 - sqrt( t * t + 0.0009 ) + 0.0004, 0.0, 1.0 ), 1.12 ) - p.y, 99.0, uCelah.w - X );
	}
#endif
#if defined( ROMPI_GARIS ) || defined( ROMPI_SAKU )
${BACA_KISI( 'uGaris', 'Jahit' )}
#endif
float kGrain = 0.0; vec2 kGrainN = vec2( 0.0 );
#ifdef ROMPI_DESIGN
	// teknik cetak (sablon / bordir). uFxA: rg = lereng relief, b = jarak ke tepi warna (0..8 mm). uFxB: r = arah benang, g = jenis, b = benih
	uniform sampler2D uFxA; uniform sampler2D uFxB; uniform float uFxOn; uniform float uFxMm;
	float fxK = 0.0, fxFlat = 0.0, fxRough = 0.6, fxSpec = 0.0, fxAniso = 0.0, fxThread = 0.0, fxAO = 0.0;
	vec2 fxN = vec2( 0.0 ), fxDir = vec2( 1.0, 0.0 );
	// acak tanpa sin(): sin() dari angka besar di GPU iPad/HP menghasilkan pola garis-garis (Hoskins, hash without sine)
	float fxHash( float p ) { p = fract( p * 0.1031 ); p *= p + 33.33; p *= p + p; return fract( p ); }
#endif
#ifdef ROMPI_POTONG
	#define ROMPI_BENANG 6
#else
	#define ROMPI_BENANG 3
#endif
#ifdef ROMPI_POTONG
// potongan warna bebas & saku dua warna: hanya disusun kartu grafis bila dipakai (lihat aturShaderPot), jadi rompi polos tampil secepat sebelumnya dan tetap ringan di HP
// uPotong: rg = (jarak, posisi) mm ke garis potong terdekat di kanvas pola; uPeta: nomor potongan; uWarnaPot: warna tiap nomor (a = 0: ikut warna bagiannya). uPotIkut: saku yang sewarna badan ikut potongan di baliknya
uniform highp sampler2D uPotong; uniform sampler2D uPeta; uniform vec4 uWarnaPot[ 64 ]; uniform float uPotOn; uniform float uPotIkut;
vec4 kPot = vec4( 99.0, 0.0, 0.0, 0.0 ); vec2 kPotDs = vec2( 0.0 ); vec4 kPotW = vec4( 0.0 );	// garis potong terdekat (jarak, posisi, arah menjauh), arah di sepanjangnya, warna potongan di titik ini (a = seberapa menutup)
${BACA_KISI( 'uPotong', 'Potong' )}
vec4 warnaPot( vec2 p ) { ivec2 s = textureSize( uPeta, 0 ); return uWarnaPot[ int( texelFetch( uPeta, clamp( ivec2( floor( p / uFxMm * vec2( s ) ) ), ivec2( 0 ), s - 1 ), 0 ).r * 255.0 + 0.5 ) & 63 ]; }	// p = mm di kanvas pola
	// sambungan dua potongan kain: parit kecil tepat di garisnya, sisi + sedikit terangkat oleh kampuh di baliknya; dari jauh tinggal garis gelap halus
	void sambungKain( float e, vec2 g, float fj, inout vec3 c ) {
		float ae = abs( e ); if ( ae > 6.0 || length( g ) < 0.2 ) return; g = normalize( g );
		float dekat = 1.0 - smoothstep( 0.45, 1.3, fj ), t = clamp( ( e - 3.6 ) / 2.3, 0.0, 1.0 ), kj = 1.0 - fxK;
		float dh = 1.9 * e * exp( - e * e / 0.32 ) + ( e > 0.0 ? 0.24 * ( 2.2 * exp( - 2.2 * e ) * ( 1.0 - t * t * ( 3.0 - 2.0 * t ) ) - 6.0 * t * ( 1.0 - t ) / 2.3 ) : 0.0 );
		fxN -= g * dh * dekat * kj;
		c *= 1.0 - kj * ( 0.46 * exp( - e * e / 0.10 ) + 0.10 * exp( - e * e / 1.4 ) ) * dekat;
		c *= 1.0 - kj * 0.26 * ( 1.0 - dekat ) * ( 1.0 - smoothstep( 0.35 + 0.4 * fj, 0.5 + 0.9 * fj, ae ) ) * clamp( 1.1 / ( 0.4 + fj ), 0.0, 1.0 );
	}
#ifdef ROMPI_SAKU
	varying vec4 vSambung; uniform vec4 uWarna2; uniform vec4 uWarna3; float kW3 = 0.0;	// saku dua / tiga warna. vSambung: xy = mm dari garis sambungan warna kedua (+ = warna kedua), mm di sepanjangnya; zw = sama untuk warna ketiga, yang menumpang di atas keduanya (kW3 = seberapa menutup); uWarna2, uWarna3: warnanya (a = 1: dipakai)
#endif
#endif
#ifdef ROMPI_ATAS
	// uAtas: tiap 0,25 cm lebar pola: r = tinggi garis (cm kanvas; -999 = tidak dipakai), a = tambahan untuk kain ventilasi yang tepinya menjadi garis itu
	uniform highp sampler2D uAtas; uniform vec3 uAtasF; uniform vec3 uAtasB; uniform float uAtasLeher; float kTop = 0.0; float kTopM = 0.0; vec3 kTopD = vec3( 0.0 ); vec3 kTopCol = vec3( 1.0 );
#endif
#ifdef ROMPI_REKAT
	varying vec4 vRekat;	// jahitan perekat di tutup saku (mm): pusat di ubin, setengah lebar kotak, setengah tinggi + 64 x jarak kotak dari tengah tutup (per 0,25 mm)
#endif`)
    .replace('#include <map_fragment>', `#include <map_fragment>
#ifdef ROMPI_CELAH
	vec2 dCelah = max( fwidth( vNormalMapUv ) * uFxMmG * 0.1, vec2( 1e-5 ) );	// cm per titik layar: batas kain & puring jala dihaluskan supaya garis celahnya menerus dari jauh
	if ( uBagian > 0.5 ) { vec2 pb = vNormalMapUv * uFxMmG * 0.1; kBelah = uBelah.w * step( 0.02, ( pb.y - uBelah.y ) * uBelah.z - abs( pb.x - uBelah.x ) );
	if ( uCelah.x > 0.5 && vNormalMapUv.x * uFxMmG > 630.0 && vColor.a < 2.5 ) {	// punggung. vColor.a = 2: kain atas yang terangkat, digambar di daerah celah saja; kain asli di baliknya menjadi puring jala
		sCelah = celahDi( vNormalMapUv * uFxMmG * 0.1 );
		if ( vColor.a > 1.5 ) { if ( sCelah.z < 0.0 || sCelah.x < 0.0 || sCelah.x > uCelah2.w ) discard; }
		else if ( sCelah.z > 0.12 ) { if ( sCelah.x > uCelah2.z && sCelah.x < uCelah2.w ) discard; if ( sCelah.x < uCelah2.w ) kJala = clamp( 0.5 + ( uCelah.x > 2.5 ? - sCelah.y / dCelah.x : sCelah.x / ( dCelah.y + ( uCelah.x > 1.5 ? 0.25 * dCelah.x : 0.0 ) ) ), 0.0, 1.0 ) * smoothstep( 0.12, 0.35, sCelah.z ); }
	} else if ( vColor.a > 1.5 && vColor.a < 2.5 ) discard; }
#endif
#ifdef ROMPI_ATAS
	{	// kain badan di atas garis memakai warnanya sendiri
		vec2 pa = vNormalMapUv * uFxMmG * 0.1; float aw = max( fwidth( pa.y ), 1e-4 ) * 0.75, fx = pa.x * 4.0 - 0.5; int ia = int( floor( fx ) );
		vec4 a0 = texelFetch( uAtas, ivec2( clamp( ia, 0, 599 ), 0 ), 0 ), a1 = texelFetch( uAtas, ivec2( clamp( ia + 1, 0, 599 ), 0 ), 0 );
		if ( pa.y > 120.0 ) kTop = uAtasLeher;	// lapisan dalam leher belakang
		else if ( min( a0.r, a1.r ) > - 900.0 ) {
			float dq = mix( a0.r, a1.r, fract( fx ) ) - pa.y;
		#ifdef ROMPI_SAKU
			dq += a0.a;
		#else
			if ( vColor.a > 1.5 && vColor.a < 2.5 ) dq += a0.a;
		#endif
			kTop = smoothstep( - aw, aw, dq ); kTopM = 1.0;
		}
		if ( uBagian < 0.5 ) { kTop = 0.0; kTopM = 0.0; }	// hanya badan & tepi ventilasi
		kTopCol = pa.x > 63.0 || pa.y > 120.0 ? uAtasB : uAtasF; kTopD = diffuseColor.rgb; diffuseColor.rgb = mix( diffuseColor.rgb, kTopCol, kTop );
	}
#endif
#if defined( USE_NORMALMAP ) && defined( ROMPI_POTONG )
	{	// potongan warna: batasnya dihitung dari jarak ke garis potongnya, jadi tajam dari dekat dan halus dari jauh. Warna di kedua sisi dibaca 1,2 mm dari garisnya (petak petanya 1,5 mm)
		vec2 pk = vNormalMapUv * ROMPI_UVK * uFxMm; float px = max( length( dFdx( pk ) ), length( dFdy( pk ) ) ), hp = clamp( 0.6 * px, 0.06, 3.0 );
		if ( uPotOn * uPotIkut > 0.5 ) {
			kPot = garisPotong( pk / uFxMm, kPotDs ); vec4 wa, wb; float k = 0.0;
		#ifdef ROMPI_SAKU
			float atasC = 1.0;
		#else
			float atasC = vColor.a > 1.5 && vColor.a < 2.5 ? 1.0 : 0.0;
		#endif
			if ( atasC > 0.5 && kPot.y < - 165000.0 && length( kPot.zw ) > 0.2 && kPot.x < 1.2 ) { pk += normalize( kPot.zw ) * ( 1.3 - kPot.x ); kPot.x = 99.0; }	// garis jahitan yang menyatu dengan ventilasi: kain yang terangkat & pinggirnya selalu milik sisi atas
			if ( abs( kPot.x ) < 1.2 + hp && length( kPot.zw ) > 0.2 ) { vec2 g = normalize( kPot.zw ); wa = warnaPot( pk + g * ( - 1.2 - kPot.x ) ); wb = warnaPot( pk + g * ( 1.2 - kPot.x ) ); k = smoothstep( - hp, hp, kPot.x ); }
			else { wa = warnaPot( pk ); wb = wa; }
			float ta = wa.a * ( 1.0 - k ), tb = wb.a * k; kPotW = vec4( wa.rgb * ta + wb.rgb * tb, ta + tb );
			vec3 dasarK = diffuseColor.rgb;
		#ifdef ROMPI_ATAS
			if ( kPot.y < - 95000.0 && abs( kPot.x ) < 1.2 + hp && wa.a + wb.a > 0.0 ) dasarK = wa.a > 0.5 ? mix( kTopD, kTopCol, kTopM ) : kTopD;	// tepat di garis jahitan badan: sisi yang tidak berwarna potongan memakai warna dasarnya sendiri
		#endif
			diffuseColor.rgb = dasarK * ( 1.0 - kPotW.a ) + kPotW.rgb * ROMPI_POT_K;
		}
	#ifdef ROMPI_SAKU
		float hs = clamp( 0.7 * length( vec2( dFdx( vSambung.x ), dFdy( vSambung.x ) ) ), 0.06, 3.0 ), k2 = uWarna2.a * smoothstep( - hs, hs, vSambung.x );
		kPotW = mix( kPotW, vec4( uWarna2.rgb, 1.0 ), k2 ); diffuseColor.rgb = mix( diffuseColor.rgb, uWarna2.rgb, k2 );
		float hs3 = clamp( 0.7 * length( vec2( dFdx( vSambung.z ), dFdy( vSambung.z ) ) ), 0.06, 3.0 ); kW3 = uWarna3.a * smoothstep( - hs3, hs3, vSambung.z );
		kPotW = mix( kPotW, vec4( uWarna3.rgb, 1.0 ), kW3 ); diffuseColor.rgb = mix( diffuseColor.rgb, uWarna3.rgb, kW3 );
	#endif
	}
#endif
#ifdef USE_NORMALMAP
	{	// serat kain: belang halus + garis benang, pada dua skala supaya terlihat dari jauh maupun dekat
		vec2 ku = vNormalMapUv * ROMPI_UVK;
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
#if defined( ROMPI_DESIGN ) && defined( USE_NORMALMAP )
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
#ifdef ROMPI_DETAIL
	kTenun = texture2D( uDetailMap, ( vNormalMapUv + uKainGeser * uKain / uFxMmG ) * uDetailRepeat );
	#ifdef ROMPI_DESIGN
		kTutupKain = max( uInkFlatten * inkA, fxFlat * fxK * ( 1.0 - 0.3 * uKain * ( 1.0 - fxThread ) ) );	// tertutup tinta atau benang; kotak ripstop masih membayang di balik sablon
	#endif
	vec2 kainMm = vNormalMapUv * uFxMmG; float kainPx = max( length( dFdx( kainMm ) ), length( dFdy( kainMm ) ) );	// mm per titik layar
	diffuseColor.rgb += ( kotakKain( diffuseColor.rgb, kTenun, uKainRata, smoothstep( 0.3, 1.2, kainPx ) ) - diffuseColor.rgb ) * ( uKain * ( 1.0 - kTutupKain ) );
#endif
#if defined( ROMPI_DESIGN ) && defined( USE_NORMALMAP )
	{	// benang jahitan tindas: tiap setik 2,6 mm digambar tajam (tinggi, kemiringan, bayangan) dari jarak ke garis jahitan
		vec2 pj = vNormalMapUv * uFxMm, jx = dFdx( pj ), jy = dFdy( pj );
	#ifdef ROMPI_SAKU
		vec2 jv = vJahit * uFxMmG;
	#else
		vec2 jv = vJahit * 1000.0;
	#endif
		
		vec2 jex = vec2( dFdx( jv.x ), dFdy( jv.x ) ), jsx = vec2( dFdx( jv.y ), dFdy( jv.y ) );
		float jdet = jx.x * jy.y - jx.y * jy.x; jdet = abs( jdet ) > 1e-12 ? jdet : 1e-12;
		float e = jv.x, st = jv.y, jenisG = 0.0; vec2 ge = vec2( jy.y * jex.x - jx.y * jex.y, jx.x * jex.y - jy.x * jex.x ) / jdet, gs = vec2( jy.y * jsx.x - jx.y * jsx.y, jx.x * jsx.y - jy.x * jsx.x ) / jdet;
	#ifdef ROMPI_GARIS
		if ( vJahit.x > 0.045 && uBagian > - 0.5 ) { vec2 dsG; vec4 g = garisJahit( vNormalMapUv, dsG ); e = g.x; jenisG = floor( g.y / 20000.0 + 0.25 ); st = g.y - 20000.0 * jenisG; ge = g.zw; gs = dsG; }      // jenisG: 0 = jahitan tindas, 1 = sambungan kain + jahitan tindas 6,2 mm di sisi positifnya, 2 = sambungan saja
	#endif
	#ifdef ROMPI_SAKU
		vec2 dsG, gx = ge, gy = gs; { vec4 g = garisJahit( vJahit, dsG ); e = g.x; st = g.y; ge = gx * g.z + gy * g.w; gs = gx * dsG.x + gy * dsG.y; }      // arah garis: ubin -> pola
	#ifdef ROMPI_POTONG
		vec2 sbx = vec2( dFdx( vSambung.x ), dFdy( vSambung.x ) ), sby = vec2( dFdx( vSambung.y ), dFdy( vSambung.y ) ), gsb = vec2( jy.y * sbx.x - jx.y * sbx.y, jx.x * sbx.y - jy.x * sbx.x ) / jdet, gst = vec2( jy.y * sby.x - jx.y * sby.y, jx.x * sby.y - jy.x * sby.x ) / jdet;
		vec2 scx = vec2( dFdx( vSambung.z ), dFdy( vSambung.z ) ), scy = vec2( dFdx( vSambung.w ), dFdy( vSambung.w ) ), gsc = vec2( jy.y * scx.x - jx.y * scx.y, jx.x * scx.y - jy.x * scx.x ) / jdet, gsd = vec2( jy.y * scy.x - jx.y * scy.y, jx.x * scy.y - jy.x * scy.x ) / jdet;
	#endif
	#endif
		float fj = max( length( jx ), length( jy ) );      // mm per piksel layar
	#ifdef ROMPI_POTONG
		#ifdef ROMPI_CELAH
		float kPolos = max( kJala, kBelah );
		#else
		float kPolos = 0.0;
		#endif
		if ( kPot.y > - 500.0 && kPolos < 0.5 ) sambungKain( kPot.x, kPot.zw, fj, diffuseColor.rgb );	// posisi di bawah -500: hanya batas warna, jahitannya sudah ada di kainnya
		#ifdef ROMPI_SAKU
		if ( uWarna2.a > 0.5 && kW3 < 0.5 ) sambungKain( vSambung.x, gsb, fj, diffuseColor.rgb );	// tertutup warna ketiga: sambungan di bawahnya tidak tampak
		if ( uWarna3.a > 0.5 ) sambungKain( vSambung.z, gsc, fj, diffuseColor.rgb );
		#endif
	#endif
	#ifdef ROMPI_REKAT
		float ra = floor( vRekat.w / 64.0 ), rh = vRekat.w - 64.0 * ra; vec2 rb = vec2( vRekat.z, rh ), rp = jv - vRekat.xy; ra *= 0.25;      // perekat: setengah lebar & tinggi kotak, jarak kotak dari tengah tutup (0 = satu kotak)
		float fs = ra > 0.0 && rp.x < 0.0 ? - 1.0 : 1.0; vec2 p2 = vec2( rp.x * fs - ra, rp.y ), sp = vec2( p2.x < 0.0 ? - 1.0 : 1.0, p2.y < 0.0 ? - 1.0 : 1.0 ), qk = abs( p2 ) - rb, rt = normalize( rb + 1e-4 ); gx *= fs;
		for ( int ij = 0; ij < ROMPI_BENANG; ij ++ ) {	// garis jahitan tutup, kotak dan silang jahitan perekat; dengan potongan warna juga jahitan tindas garis potong yang menerus di saku, lalu kedua sambungan warnanya
		#ifdef ROMPI_POTONG
			if ( ij == 3 ) { if ( kPot.x > 40.0 || kPot.y < - 500.0 ) continue; e = kPot.x - 2.0; st = kPot.y; ge = kPot.zw; gs = kPotDs; }
			else if ( ij == 4 ) { if ( uWarna2.a < 0.5 || kW3 > 0.5 ) continue; e = vSambung.x - 2.0; st = vSambung.y; ge = gsb; gs = gst; }
			else if ( ij == 5 ) { if ( uWarna3.a < 0.5 ) break; e = vSambung.z - 2.0; st = vSambung.w; ge = gsc; gs = gsd; }
			else
		#endif
			if ( ij > 0 ) {
				if ( vRekat.z < 1.0 ) continue; float a, p;
				if ( ij == 1 ) { bool tegak = qk.x > qk.y; float L = 2.0 * ( tegak ? rb.y : rb.x ); e = tegak ? qk.x : qk.y; a = tegak ? p2.y + rb.y : p2.x + rb.x; ge = tegak ? sp.x * gx : sp.y * gy; gs = tegak ? gy : gx; p = L / floor( L / 3.3 + 0.5 ); st = a * 3.3 / p; if ( max( qk.x, qk.y ) > 6.0 ) e = 99.0; }
				else { float L = length( rb ); e = abs( p2.y ) * rt.x - abs( p2.x ) * rt.y; a = dot( abs( p2 ), rt ); ge = sp.y * rt.x * gy - sp.x * rt.y * gx; gs = sp.x * rt.x * gx + sp.y * rt.y * gy; p = L / ( floor( L / 3.3 ) + 0.5 ); st = ( a / p + 0.5 ) * 3.3; if ( a > L + 0.2 ) e = 99.0; }
			}
	#elif defined( ROMPI_POTONG )
		for ( int ij = 0; ij < 2; ij ++ ) {	// jahitan saku, kelim & kerah, lalu jahitan tindas garis potong (2 mm dari sambungannya)
			if ( ij > 0 ) { if ( kPot.x > 40.0 || kPot.y < - 500.0 ) break; e = kPot.x - 2.0; st = kPot.y; ge = kPot.zw; gs = kPotDs; jenisG = 0.0; }
	#else
		{
	#endif
		float ae = abs( e );
		if ( ae < ( jenisG > 0.5 ? 12.0 : 6.0 ) && length( ge ) > 0.2 ) {
			ge = normalize( ge ); gs = gs / max( length( gs ), 1e-3 );
	#ifdef ROMPI_CELAH
			if ( jenisG > 0.5 && uBagian > 0.5 ) {	// garis jahitan mendatar: lekuk sambungan dua kain (e = 0) dan kain yang sedikit berkerut
				float kl = ( 1.0 - fxK ) * ( 1.0 - kJala ) * mix( 0.4, 1.0, smoothstep( 0.3, 0.8, abs( gs.x ) ) ), kd = kl * ( 1.0 - smoothstep( 0.7, 2.0, fj ) ), wg = e > 0.0 ? 4.4 : 1.5, lg = 0.42 * exp( - e * e / wg );
				float ak = clamp( 0.55 + 0.45 * sin( st / 23.0 + 1.3 ) + 0.35 * sin( st / 9.7 + 0.4 ), 0.0, 1.3 ), w1 = st / 2.3 + 2.2 * sin( st / 13.0 ), w2 = st / 4.1 + 2.6 * sin( st / 29.0 ) + 1.0, gk = 0.13 * ak * ( 1.0 - smoothstep( 1.0, 11.0, e > 0.0 ? ae * 0.9 : ae ) );
				fxN -= ( ge * 2.0 * e / wg * lg + gs * ( 0.6 * cos( w1 ) * ( 0.435 + 0.169 * cos( st / 13.0 ) ) + 0.5 * cos( w2 ) * ( 0.244 + 0.0897 * cos( st / 29.0 ) ) ) * gk ) * kd;
				diffuseColor.rgb *= 1.0 - kl * ( 0.20 * exp( - e * e / ( 0.05 + 0.25 * fj * fj ) ) * min( 1.0, 0.6 / ( 0.3 + fj ) ) + ( e > 0.0 ? 0.13 * exp( - e * e / 5.0 ) : 0.13 * exp( - e * e / 0.8 ) ) );
				e -= 6.2; ae = abs( e );
			}
			if ( jenisG < 1.5 || uBagian < 0.5 ) {
	#endif
			float ph = ( fract( st / 3.3 ) - 0.5 ) * 3.3, lx = max( abs( ph ) - 0.98, 0.0 ), d = length( vec2( lx, e ) ), R = 0.34, t = 1.0 - d * d / ( R * R );
			float dekat = 1.0 - smoothstep( 0.22, 0.62, fj ), aa = clamp( fj, 0.04, 0.4 );
			float benang = ( 1.0 - smoothstep( R - 0.5 * aa, R + 0.5 * aa, d ) ) * dekat;
			float dh = - 0.30 * d / ( R * R * sqrt( max( t, 0.12 ) ) ) * benang;                                       // punggung benang membulat
			float lekuk = 0.26 * exp( - e * e / 1.7 ) * ( 1.0 - benang ), dl = 2.0 * e / 1.7 * lekuk;                    // kain tertarik turun di sepanjang jahitan
			vec2 nj = ( ge * e + gs * lx * sign( ph ) ) / max( d, 1e-3 ) * dh + ge * dl;
			float kj = 1.0 - fxK;
		#ifdef ROMPI_CELAH
			kj *= 1.0 - max( kJala, kBelah );
		#endif
			fxN -= nj * kj;
			float pilin = 0.5 + 0.5 * sin( 6.2831853 * ( st / 0.62 + e / 0.5 ) ) , halus = 1.0 - smoothstep( 0.08, 0.22, fj );
			float bayang = ( 1.0 - smoothstep( R, R + 0.42, d ) ) * ( 1.0 - benang ) * dekat, lubang = ( 1.0 - smoothstep( 0.10, 0.34, length( vec2( abs( ph ) - 1.62, e ) ) ) ) * dekat;
			float jl = dot( diffuseColor.rgb, vec3( 0.2126, 0.7152, 0.0722 ) );
			diffuseColor.rgb *= 1.0 - kj * ( 0.30 * bayang + 0.35 * lubang + 0.10 * exp( - e * e / 1.2 ) * ( 1.0 - benang ) );
			diffuseColor.rgb = mix( diffuseColor.rgb, diffuseColor.rgb * mix( 1.55, 0.97, smoothstep( 0.02, 0.35, jl ) ) + 0.012, benang * kj );      // benang sewarna kain; pada kain gelap sedikit lebih terang
			diffuseColor.rgb *= 1.0 - 0.16 * ( 1.0 - pilin ) * benang * halus * kj;
			diffuseColor.rgb *= 1.0 - 0.17 * ( 1.0 - dekat ) * kj * ( 1.0 - smoothstep( 0.35 + 0.4 * fj, 0.5 + 0.9 * fj, ae ) ) * clamp( 1.1 / ( 0.4 + fj ), 0.0, 1.0 );      // dari jauh: garis halus
	#ifdef ROMPI_CELAH
			}
	#endif
		}
		}
	}
#endif
#ifdef ROMPI_CELAH
	vec2 jalaMm = vNormalMapUv * uFxMmG; float jalaPx = max( length( dFdx( jalaMm ) ), length( dFdy( jalaMm ) ) );	// turunan layar dihitung di luar if (GPU iPad)
	if ( kJala > 0.0 ) {	// puring jala di balik celah: lubang bundar berselang-seling (jarak 3 mm), dari jauh melebur menjadi warna rata-rata; makin ke dalam makin gelap
		vec2 jm = jalaMm, pj = jm / vec2( 3.0, 5.196 ), ja = ( fract( pj ) - 0.5 ) * vec2( 3.0, 5.196 ), jb = ( fract( pj + 0.5 ) - 0.5 ) * vec2( 3.0, 5.196 );
		float jd = min( length( ja ), length( jb ) ), fj = jalaPx, aa = clamp( fj, 0.04, 1.2 );
		float lub = mix( 1.0 - smoothstep( 0.92 - 0.5 * aa, 0.92 + 0.5 * aa, jd ), 0.34, smoothstep( 0.9, 1.9, fj ) ), rajut = 0.5 + 0.5 * cos( 6.2831853 * ( jm.x + jm.y ) / 0.55 ) * cos( 6.2831853 * ( jm.x - jm.y ) / 0.55 );
		vec3 cj = ( uCelahWarna * mix( 1.0, mix( 0.78, 1.3, rajut ), 1.0 - smoothstep( 0.12, 0.3, fj ) ) + 0.018 ) * ( 1.0 - 0.86 * lub ) * mix( 1.0, 0.3, smoothstep( 0.2, 1.6, sCelah.x ) );
		diffuseColor.rgb = mix( diffuseColor.rgb, cj, kJala );
	}
#endif
#ifdef ROMPI_JALA
	{	// furing jala: lubang kecil berselang-seling (jarak 2,1 mm); dari jauh melebur menjadi warna rata-rata
		vec2 pm = vNormalMapUv * ROMPI_UVK * uFxMmG / 2.1; float fm = max( length( dFdx( pm ) ), length( dFdy( pm ) ) );
		vec2 q1 = fract( pm ) - 0.5, q2 = fract( pm + 0.5 ) - 0.5; float dm = min( length( q1 ), length( q2 ) ), aa = clamp( fm, 0.05, 0.5 );
		float lub = mix( 1.0 - smoothstep( 0.23 - aa * 0.5, 0.23 + aa * 0.5, dm ), 0.33, smoothstep( 0.20, 0.45, fm ) );
		diffuseColor.rgb *= 1.0 - 0.62 * lub;
	}
#endif`)
    .replace('#include <color_fragment>', '')
    .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
	roughnessFactor = mix( roughnessFactor, uInkRoughness, inkA );
#ifdef ROMPI_DESIGN
	roughnessFactor = mix( roughnessFactor, fxRough, fxK );
#endif`)
    .replace('#include <normal_fragment_maps>', `
#if defined( USE_NORMALMAP_TANGENTSPACE )
	vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;
	mapN.xy *= normalScale;
	#ifdef ROMPI_CELAH
		mapN.xy *= 1.0 - max( max( kJala, kBelah ), uBagian > 0.5 ? step( 3.5, vColor.a ) : 0.0 );
	#endif
	#ifdef ROMPI_DETAIL
		vec3 kn = kTenun.xyz * 2.0 - 1.0; kn.z = mix( kn.z, sqrt( max( 1.0 - dot( kn.xy, kn.xy ), 0.05 ) ), uKain );
		kn.xy *= uDetailScale * ( 1.0 - kTutupKain );
		mapN = normalize( vec3( mapN.xy + kn.xy, mapN.z * kn.z ) );
	#endif
	#ifdef ROMPI_DESIGN
		mapN.xy += kGrainN * ( 1.0 - 0.6 * inkA ) * ( 1.0 - fxFlat * fxK );
		mapN = normalize( vec3( mapN.xy + fxN * mapN.z, mapN.z ) );
	#else
		mapN.xy += kGrainN * ( 1.0 - 0.6 * inkA );
	#endif
	normal = normalize( tbn * mapN );
#endif`)
    .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
#ifdef USE_SHEEN
	#ifdef ROMPI_ATAS
		material.sheenColor = mix( material.sheenColor, ( kTopCol * 0.45 + 0.55 ) * 0.22, kTop );
	#endif
	#ifdef ROMPI_POTONG
		material.sheenColor = material.sheenColor * ( 1.0 - kPotW.a ) + ( kPotW.rgb * 0.45 + 0.55 * kPotW.a ) * 0.22 * ROMPI_POT_S;
	#endif
	material.sheenColor *= ( 1.0 - 0.8 * inkA );
	#ifdef ROMPI_DESIGN
		material.sheenColor = mix( material.sheenColor, diffuseColor.rgb * 0.5 + 0.045, fxThread * fxK );      // benang: kilap lembut selebar permukaan (seperti satin), mengikuti warna benang
	#endif
#endif
#ifdef ROMPI_DESIGN
	material.specularColor = mix( material.specularColor, vec3( mix( 0.045, 0.028, fxThread ) ), fxSpec * fxK );
	material.specularF90 = mix( material.specularF90, 1.0 - 0.9 * fxThread, fxSpec * fxK );      // benang tidak memantul seperti cermin di sudut miring (itu yang membuatnya tampak plastik)
#endif`)
    .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
#if defined( ROMPI_DESIGN ) && defined( USE_NORMALMAP_TANGENTSPACE ) && NUM_DIR_LIGHTS > 0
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
	float kRongga = 0.0, aoV = vColor.r;
#if defined( ROMPI_GARIS ) && defined( USE_COLOR_ALPHA )
	{	// bayangan sentuh di sekitar saku
		float byS = texture2D( uBayang, vNormalMapUv ).r; if ( vColor.a < 3.5 && uBagian > - 0.5 ) aoV *= 1.0 - 0.4 * byS;	// vColor.a = 4: kain tambahan di depan, bayangannya jatuh di kain di bawahnya
	#ifdef ROMPI_CELAH
		if ( uCelah.x > 0.5 && vColor.a < 1.5 && sCelah.z > 0.0 && sCelah.x < 0.0 && sCelah.y > 0.0 ) aoV *= 1.0 - 0.5 * smoothstep( 0.0, 1.5, sCelah.z ) * exp( ( uCelah.x > 2.5 ? - sCelah.y : sCelah.x ) / 0.35 );	// bayangan sentuh di tepi celah
	#endif
	}
#endif
#ifndef ROMPI_DESIGN
	kRongga = smoothstep( 0.26, 0.2, aoV );      // rongga saku: gelap penuh, juga dari cahaya langsung
#endif
	float kAO = mix( 1.0, aoV, mix( uAOStrength, 1.0, kRongga ) ), kDir = mix( uAODirect, 1.0, kRongga );
	reflectedLight.indirectDiffuse *= kAO;
	reflectedLight.indirectSpecular *= kAO;
	reflectedLight.directDiffuse *= mix( 1.0, kAO, kDir );
	reflectedLight.directSpecular *= mix( 1.0, kAO, kDir );
	#ifdef USE_SHEEN
		sheenSpecularIndirect *= kAO;
		sheenSpecularDirect *= mix( 1.0, kAO, kDir );
	#endif
#endif`);
  Object.assign(shader.defines ||= {}, defines);
}

export async function createRompi3D(container, options = {}) {
  const o = {
    baseUrl: './',
    draco: true,                         // pakai rompi_<kerah>_draco.glb — butuh dekoder Draco
    kain: null,                          // jenis kain awal: 'drill' (bawaan) | 'ripstop'
    kerah: null,                         // id kerah awal (bawaan: kerah.bawaan di rompi.json)
    saku: null,                          // susunan saku awal (daftar seperti getSaku()); null = info.saku.bawaan
    seams: null,                         // garis jahitan mendatar awal: { depan: { on, heightCm, color }, belakang: {..} }
    pita: null, bis: null, lidahBahu: false, belahan: false, ventilasi: null,
    potongan: null,                      // potongan warna awal, bentuknya sama dengan setPotongan(...)
    kupluk: null,                        // kupluk awal: bentuknya sama dengan setKupluk(...); null = tanpa kupluk
    depan: null,                         // bagian depan awal: bentuknya sama dengan setDepan(...); null = ritsleting tanpa kain penutup         // awal: bentuknya sama dengan setPita([...]), setBis(...), setLidahBahu(...), setVentilasi(...)
    dracoDecoderPath: 'https://www.gstatic.com/draco/versioned/decoders/1.5.7/',
    quality: 'auto',                     // 'auto' | '2k' | '4k'
    designSize: 2048,                    // resolusi kanvas desain (2048 = ±13,7 px/cm)
    shadows: 'auto',
    pan: true,                           // kanvas bisa digeser (klik kanan/Shift + seret, dua jari di HP, atau setDragMode('geser'))
    bingkai: 0.6,                        // jarak pandang bawaan: 0.6 = rompi memenuhi kanvas, 0.76 = ada ruang untuk tombol di atas & bawah kanvas (layar HP)
    colors: {},                          // { Badan: '#b5a888', TutupSaku: '#1f2a44', Kancing: '#17181a', ... }; bagian yang tidak disebut ikut warna Badan
    weaveStrength: 0.5, aoStrength: 0.4,
    fabricGrain: 0.5,                    // 0..2: serat kain yang terlihat dari jarak biasa (belang halus & garis benang); 0 = polos
    labelLogo: 'auto',                   // logo di label: 'auto' = file dari rompi.json (label.logo), false = label polos, atau URL gambar 5:6
    ...options,
  };
  const coarse = matchMedia('(pointer: coarse)').matches;
  const hi = o.quality === '4k' || (o.quality === 'auto' && !coarse);
  const shadows = o.shadows === 'auto' ? !coarse : !!o.shadows;
  const base = new URL(o.baseUrl, location.href);
  const url = (p) => new URL(p, base).href;
  const info = await (await fetch(url('rompi.json'))).json();
  const S = info.atlas.sisi_cm;
  const KERAH = info.kerah.pilihan; let kerah = KERAH.find((k) => k.id === (o.kerah || info.kerah.bawaan)) || KERAH[0];      // pilihan kerah: satu GLB per kerah, letak pola sama
  // Semua berkas diminta sekaligus di sini. Sambil diunduh dan dibuka, shader kain disusun di kartu grafis (lihat "pemanasan").
  const tunda = (p) => { p.catch(() => {}); return p; };      // kegagalannya dilaporkan di tempat hasilnya ditunggu
  const loader = new GLTFLoader();
  if (o.draco) { const d = new DRACOLoader(); d.setDecoderPath(o.dracoDecoderPath); d.preload(); loader.setDRACOLoader(d); }
  const muatGlb = (k) => loader.loadAsync(url(o.draco ? k.glb_draco : k.glb));
  const berkas = tunda(Promise.all([
    muatGlb(kerah), loader.loadAsync(url(o.draco ? info.saku.glb_draco : info.saku.glb)),
    fetch(url(kerah.permukaan.berkas)).then((q) => q.arrayBuffer()), muatTepi(kerah),
    fetch(url(info.saku.data)).then((q) => q.json()),            // pustaka saku: garis jahitan, tapak & letak ubin tiap lembar
  ]));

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
  const loadTex = (p, repeat) => new Promise((res, rej) => tl.load(url(p), (t) => {      // untuk ganti kerah: menunggu gambarnya
    t.flipY = false; t.colorSpace = THREE.NoColorSpace; t.anisotropy = Math.min(8, maxAniso);
    if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat, repeat); }
    res(t);
  }, undefined, rej));
  const rep = S / info.tekstur.tile_cm;   // tile anyaman 1,2 cm diulang di seluruh atlas
  const loadImg = (p) => new Promise((res, rej) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => res(i); i.onerror = rej; i.src = url(p); });
  const teksturSiap = [], texAwal = (p, repeat) => {      // tekstur langsung jadi, gambarnya menyusul
    let t; teksturSiap.push(tunda(new Promise((res, rej) => { t = tl.load(url(p), res, undefined, rej); })));
    t.flipY = false; t.colorSpace = THREE.NoColorSpace; t.anisotropy = Math.min(8, maxAniso);
    if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat, repeat); } return t;
  };
  let stitchN = texAwal(kerah.jahitan_normal), maskImg = null; const weaveN = texAwal(info.tekstur.tenun_normal), weaveInN = texAwal(info.tekstur.tenun_normal, rep);
  teksturSiap.push(tunda(loadImg(kerah.masker_pola).then((i) => { maskImg = i; })));
  weaveN.wrapS = weaveN.wrapT = THREE.RepeatWrapping;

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
    uKain: { value: 0 }, uKainRata: { value: new THREE.Vector2() },      // jenis kain, lihat setKain
    uInkFlatten: { value: 0.6 }, uInkRoughness: { value: 0.62 },
    uAOStrength: { value: o.aoStrength }, uAODirect: { value: 0.15 }, uBounce: { value: 0.3 },
    uAtas: { value: null }, uAtasF: { value: new THREE.Color(1, 1, 1) }, uAtasB: { value: new THREE.Color(1, 1, 1) }, uAtasLeher: { value: 0 },      // garis jahitan mendatar
    uRefNight: { value: 0 },      // cahaya malam: dibaca bahan pita & reflektif
    uPotong: { value: new THREE.DataTexture(new Float32Array([99, 0]), 1, 1, THREE.RGFormat, THREE.FloatType) }, uPeta: { value: new THREE.DataTexture(new Uint8Array(1), 1, 1, THREE.RedFormat, THREE.UnsignedByteType) },      // potongan warna, lihat bangunPotong
    uWarnaPot: { value: Array.from({ length: 64 }, () => new THREE.Vector4(1, 1, 1, 0)) }, uPotOn: { value: 0 },
    uGaris: { value: null }, uFxMmG: { value: S * 10 }, uBayang: { value: null }, uTutup: { value: null }, uCelah: { value: new THREE.Vector4() }, uCelah2: { value: new THREE.Vector4( 1, 1, 1, 1 ) }, uCelahWarna: { value: new THREE.Color(info.ventilasi.warna) }, uBelah: { value: new THREE.Vector4() },
  };

  for (const t of [shared.uPotong.value, shared.uPeta.value]) { t.minFilter = t.magFilter = THREE.NearestFilter; t.colorSpace = THREE.NoColorSpace; t.needsUpdate = true; }
  // potongan warna bebas: keadaannya. Mesinnya ada di bawah ("potongan warna"); siap = mesinnya sudah boleh dipanggil
  const NPOT = 64, potong = { siap: false, garis: [], warna: new Array(NPOT).fill(null), milik: new Array(NPOT).fill(null), peta: null, petaTex: null, kisi: null, kurva: [], sidik: {}, nomorPola: {}, rinciPola: {}, petak: new Map(), nomor: 0, rinci: null, asal: null, tunggu: null, sigTetap: null, diam: false };

  // garis jahitan (cm di bidang 150 x 150) -> kisi jarak & posisi (mm) untuk shader: benang digambar tajam di semua jarak pandang
  const GN = 1024;
  function tambahGaris(G, g) {
    const N = GN, mm = (S * 10) / N, jenis = g.jenis || 0, W = jenis ? 12 : 6, { D, best } = G, n = g.length / 2; let s0 = 20000 * jenis + (g.awal || 0), T = 0;      // g.jenis: lihat ukurGaris()
    for (let i = 0; i < n - 1; i++) T += Math.hypot(g[2 * i + 2] - g[2 * i], g[2 * i + 3] - g[2 * i + 1]) * 10;
    const lubang = (v) => 3.3 * Math.round(v / 3.3) - v, A = jenis ? -1.5 : lubang(s0), Z = jenis ? 1.5 : lubang(s0 + T), sisa = jenis ? 0 : 2.1;      // jahitan tindas mulai dan berakhir di lubang jarum terdekat: setik terakhirnya utuh
    for (let i = 0; i < n - 1; i++) {
      const x0 = g[2 * i] * 10, y0 = g[2 * i + 1] * 10, x1 = g[2 * i + 2] * 10, y1 = g[2 * i + 3] * 10, L = Math.hypot(x1 - x0, y1 - y0); if (L < 1e-6) continue;
      const tx = (x1 - x0) / L, ty = (y1 - y0) / L, awal = i === 0, akhir = i === n - 2, lo = awal && jenis ? A : 0, hi = akhir && jenis ? L + Z : L, kA = awal ? A : 0, kZ = akhir ? L + Z : L;
      for (let py = Math.max(0, Math.floor((Math.min(y0, y1) - W) / mm)); py <= Math.min(N - 1, Math.ceil((Math.max(y0, y1) + W) / mm)); py++) for (let px = Math.max(0, Math.floor((Math.min(x0, x1) - W) / mm)); px <= Math.min(N - 1, Math.ceil((Math.max(x0, x1) + W) / mm)); px++) {
        const dx = (px + 0.5) * mm - x0, dy = (py + 0.5) * mm - y0, a = dx * tx + dy * ty, e = dx * ty - dy * tx, ac = Math.max(lo, Math.min(hi, a)), d = Math.hypot(e, a - ac), q = py * N + px; let dc = d;
        if ((awal && a < kA - sisa) || (akhir && a > kZ + sisa)) continue;      // di luar ujung garis: tanpa benang, garis lain di dekatnya tidak terpotong
        if (jenis) { dc = Math.max(0, d - 1.5); if (jenis === 1) dc = Math.min(dc, Math.hypot(e - 6.2, a - ac)); dc += d * 1e-3; }      // lekuk sambungan didahulukan di persilangan
        if (d > W || dc >= best[q]) continue;
        best[q] = dc; D[2 * q] = (awal && a < 0) || (akhir && a > L) ? e : Math.sign(e || 1) * d; D[2 * q + 1] = s0 + (jenis ? ac : Math.max(kA, Math.min(kZ, a)));
      }
      s0 += L;
    }
  }
  function buatGaris(daftarGaris) {
    const G = { D: new Float32Array(GN * GN * 2).fill(99), best: new Float32Array(GN * GN).fill(1e9) }; for (const g of daftarGaris) tambahGaris(G, g);
    G.tex = new THREE.DataTexture(G.D, GN, GN, THREE.RGFormat, THREE.FloatType); G.tex.minFilter = G.tex.magFilter = THREE.NearestFilter; G.tex.colorSpace = THREE.NoColorSpace; G.tex.flipY = false; G.tex.needsUpdate = true; return G;
  }
  let garisBadan, garisAsal;                       // garisAsal = garis badan tanpa jahitan kantong saku
  function siapkanGarisBadan(k) { garisBadan?.tex.dispose(); garisBadan = buatGaris([...k.jahitan_tindas, ...k.lidah.sisi.flatMap((q) => q.jahit), ...(k.kupluk?.jahit || [])]); garisAsal = { D: garisBadan.D.slice(), best: garisBadan.best.slice() }; shared.uGaris.value = garisBadan.tex; }
  const garisSaku = buatGaris([]);                 // diisi aturUbin() sesuai saku yang terpasang
  // bayangan sentuh kain di sekitar saku (digambar ulang tiap saku berubah)
  const bayangKanvas = document.createElement('canvas'); bayangKanvas.width = bayangKanvas.height = 512;
  const bayangTex = new THREE.CanvasTexture(bayangKanvas); bayangTex.flipY = false; bayangTex.colorSpace = THREE.NoColorSpace; shared.uBayang.value = bayangTex;

  // Shader kain ada dua: polos, dan lengkap (ROMPI_POTONG: potongan warna & saku dua / tiga warna). Yang polos disusun lebih dulu supaya rompinya cepat tampil; yang lengkap menyusul di latar dan baru dipakai selama ada potongannya.
  // tetap = sudah dipakai sejak awal (pilihan awalnya berpotongan): yang polos tidak pernah disusun
  const kainSemua = new Set(), duaWarna = (L) => (Array.isArray(L) ? L : []).some((e) => e?.warna?.saku2 || e?.warna?.saku3 || e?.warna?.tutup2), potAwal = !!(o.potongan?.garis?.length || o.potongan?.warna?.length || duaWarna(o.saku)), shaderPot = { aktif: potAwal, siap: potAwal, tetap: potAwal, janji: potAwal ? Promise.resolve(true) : null, contoh: [], buang: false };
  function siapkanShaderPot() {                // resolve true = shader lengkapnya sudah siap dipakai tanpa jeda
    if (shaderPot.janji) return shaderPot.janji; const g = new THREE.Group(); for (const m of [mats.Badan.luar, mats.Saku.luar]) { const c = m.clone(); Object.assign(c, { onBeforeCompile: m.onBeforeCompile, customProgramCacheKey: m.customProgramCacheKey, defines: { ...m.defines, ROMPI_POTONG: '' } }); shaderPot.contoh.push(c); g.add(new THREE.Mesh(contoh, c)); }
    renderer.compile(g, camera, scene); return (shaderPot.janji = new Promise((ya) => { const cek = () => { if (shaderPot.buang) return ya(false); if (shaderPot.contoh.some((c) => renderer.properties.get(c).currentProgram?.isReady() === false)) return void setTimeout(cek, 30); shaderPot.siap = true; aturShaderPot(); ya(true); }; cek(); }));
  }
  function aturShaderPot(paksa = false) {      // dipanggil tiap potongan atau warna sakunya berubah. paksa = tidak menunggu penyusunan di latar (untuk foto)
    const perlu = shared.uPotOn.value > 0 || duaWarna(daftar); if (perlu === shaderPot.aktif || (!perlu && shaderPot.tetap)) return; if (perlu && !shaderPot.siap && !paksa) { siapkanShaderPot(); return; }
    shaderPot.aktif = perlu; for (const m of kainSemua) { if (perlu) m.defines.ROMPI_POTONG = ''; else delete m.defines.ROMPI_POTONG; m.needsUpdate = true; } requestRender();
  }

  // --- material per bagian ---
  // --- jenis kain: 'drill' (bawaan) atau 'ripstop' (kotak-kotak), untuk semua kain luar: badan, saku, tutup saku, kerah, lidah bahu, kupluk, kain penutup dan bis kain ---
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
  const mats = {};      // mats[part] = { luar, dalam }
  const GESER_KAIN = { Saku: [1.7, 2.2], TutupSaku: [3.4, 1.1], Ventilasi: [2.6, 3.1], Kerah: [2.1, 0.9], LidahBahu: [1.2, 2.8], KuplukDalam: [2.4, 1.6] };      // mm: kotak ripstop saku, kerah dst. tidak persis segaris dengan badan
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
    const defines = outer ? { ROMPI_DESIGN: '', ROMPI_DETAIL: '', ROMPI_UVK: '1.0' } : { ROMPI_UVK: (1 / rep).toFixed(8) };   // normal map sisi dalam diulang: kembalikan UV ke skala atlas
    defines.USE_UV1 = '';                                    // TEXCOORD_1 (uv1) = garis jahitan saku & tutup
    const saku = part === 'Saku' || part === 'TutupSaku' || part === 'Ventilasi';
    if (outer) Object.assign(defines, saku ? { ROMPI_SAKU: '', ROMPI_REKAT: '', ROMPI_ATAS: '' } : { ROMPI_CELAH: '', ROMPI_GARIS: '', ROMPI_ATAS: '' });      // hanya dua shader kain luar: lebih sedikit yang disusun kartu grafis. CELAH = ventilasi & belahan, GARIS = jahitan badan + bayangan sentuh saku, SAKU = jahitan dari ubin pustaka saku, REKAT = jahitan kotak bersilang (perekat), ATAS = kain di atas garis jahitan mendatar
    if (part === 'Furing') defines.ROMPI_JALA = '';
    const bagian = part === 'Badan' || part === 'Ventilasi' ? 1 : part === 'Kerah' ? -1 : 0;      // uBagian di shader
    Object.assign(defines, { ROMPI_POT_K: outer ? '1.0' : '0.88', ROMPI_POT_S: outer ? '1.0' : '0.8' });      // warna & kilap potongan: sisi dalam sedikit lebih gelap
    Object.assign(m.userData, { uPotIkut: { value: bagian > 0 ? 1 : 0 }, uWarna2: { value: new THREE.Vector4(1, 1, 1, 0) }, uWarna3: { value: new THREE.Vector4(1, 1, 1, 0) } }); if (outer) { if (shaderPot.aktif) m.defines.ROMPI_POTONG = ''; kainSemua.add(m); m.addEventListener('dispose', () => kainSemua.delete(m)); }
    Object.assign(m.defines, defines);                       // sejak awal di bahannya: kalau baru ditambahkan saat disusun, three.js mengira shadernya berubah dan menyusunnya dua kali
    m.onBeforeCompile = (sh) => { patchShader(sh, shared, defines); sh.uniforms.uBagian = { value: bagian }; sh.uniforms.uKainGeser = { value: new THREE.Vector2(...(GESER_KAIN[part] || [0, 0])) }; if (part === 'KuplukPita') Object.assign(sh.uniforms, { uKain: { value: 0 }, uDetailMap: { value: weaveN }, uDetailRepeat: { value: rep } }); sh.uniforms.uPotIkut = m.userData.uPotIkut; if (saku) { sh.uniforms.uGaris = { value: garisSaku.tex }; sh.uniforms.uWarna2 = m.userData.uWarna2; sh.uniforms.uWarna3 = m.userData.uWarna3; } };
    m.customProgramCacheKey = () => `rompi-${saku ? 'saku' : outer ? 'luar' : 'dalam'}`;
    return m;
  }
  for (const p of FABRIC_PARTS) mats[p] = { luar: makeMat(p, 'Luar'), dalam: BERSISI_DALAM.includes(p) ? makeMat(p, 'Dalam') : null };
  // furing jala (seluruh sisi dalam) dan ritsleting: tidak menerima desain
  mats.Kerah = { luar: makeMat('Kerah', 'Luar'), dalam: null }; mats.LidahBahu = { luar: makeMat('LidahBahu', 'Luar'), dalam: null }; mats.Ventilasi = { luar: makeMat('Ventilasi', 'Luar'), dalam: null };
  mats.Kupluk = { luar: makeMat('Kupluk', 'Luar'), dalam: null }; mats.KuplukDalam = { luar: makeMat('KuplukDalam', 'Luar'), dalam: null }; mats.PitaKupluk = { luar: makeMat('KuplukPita', 'Luar'), dalam: null };      // PitaKupluk = pita ritsleting kupluk, warnanya ikut Ritsleting
  mats.Furing = { luar: makeMat('Furing', 'Dalam'), dalam: null }; mats.Furing.luar.normalScale.set(0.2, -0.2); mats.Furing.luar.roughness = 0.85;
  // ritsleting: pita sedikit lebih gelap, gigi sedikit lebih terang dan mengilap, celah antar-gigi gelap (AO di warna vertex merah)
  const matRits = (nama, kasar) => {
    const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: kasar, metalness: 0, vertexColors: true }); m.name = nama;
    m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', 'diffuseColor.rgb *= 0.12 + 0.88 * vColor.r * vColor.r;'); }; m.customProgramCacheKey = () => 'rompi-ritsleting'; return m;
  };
  mats.Ritsleting = { luar: matRits('Ritsleting_Luar', 0.85), dalam: null }; mats.Gigi = { luar: matRits('Gigi_Luar', 0.38), dalam: null };
  mats.Kepala = { luar: new THREE.MeshStandardMaterial({ color: 0xb4b5b8, roughness: 0.3, metalness: 1 }), dalam: null }; mats.Kepala.luar.name = 'Kepala_Luar';      // logam: kepala ritsleting, kancing jepret
  mats.Celah = { luar: new THREE.MeshStandardMaterial({ color: 0x14150f, roughness: 1, metalness: 0 }), dalam: null }; mats.Celah.luar.name = 'Celah_Luar';      // rongga di balik bibir saku
  const btnMat = new THREE.MeshPhysicalMaterial({ color: 0xf1efe9, roughness: 0.36, metalness: 0, clearcoat: 0.35, clearcoatRoughness: 0.3 });   // kancing plastik agak mengilap
  btnMat.name = 'Kancing_Luar';
  const btnHole = new THREE.MeshStandardMaterial({ color: 0x77756f, roughness: 0.9, metalness: 0 });                                             // lubang benang kancing
  mats.Kancing = { luar: btnMat, dalam: null };

  // --- pemanasan: shader disusun di kartu grafis mulai sekarang, bersamaan dengan pengunduhan dan pembukaan model ---
  // Jala kosong ini hanya contoh susunan datanya (sama dengan model), tidak pernah digambar.
  const contoh = new THREE.BufferGeometry(), pemanas = new THREE.Group(); let tPita = 0, tPot = 0;
  for (const [n, k] of [['position', 3], ['normal', 3], ['uv', 2], ['uv1', 2], ['color', 4], ['rekat', 4], ['sambung', 4]]) contoh.setAttribute(n, new THREE.BufferAttribute(new Float32Array(3 * k), k));
  const contohLabel = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, map: new THREE.Texture() }); contohLabel.map.colorSpace = THREE.SRGBColorSpace;
  for (const m of [mats.Badan.luar, mats.Saku.luar, mats.Furing.luar, mats.Ritsleting.luar, mats.Kepala.luar, btnMat, contohLabel]) pemanas.add(new THREE.Mesh(contoh, m));
  const susun = tunda(renderer.compileAsync(pemanas, camera, scene));
  const grainTex = makeFabricTexture(hi ? 512 : 256); grainTex.anisotropy = Math.min(8, maxAniso); shared.uGrainMap.value = grainTex;      // sambil menunggu: tekstur serat kain
  siapkanGarisBadan(kerah);

  // --- model ---
  const gantungOn = false;                 // rompi: tampilan gantung belum ada
  let goyang = null, gantunganAktif = null, modeAyun = 'putar';
  const pakaiGantung = (inf) => gantungOn && !!inf.gantung;
  const muatPermukaan = async (k) => buatPermukaan(k.permukaan, await (await fetch(url(k.permukaan.berkas))).arrayBuffer());
  const [gltf, gltfSaku, dataPermukaan, tepiAwal, pustaka] = await berkas; await Promise.all(teksturSiap);
  let permukaan = buatPermukaan(kerah.permukaan, dataPermukaan);
  const model = new THREE.Group();        // pembungkus: isi GLB diganti saat lengan diganti, geseran & label tetap
  const meshes = [];
  let isi = null;
  // --- saku: bentuk datar dari pustaka (saku.glb) ditekuk mengikuti permukaan badan, jadi bisa diletakkan di mana saja ---
  // Satu entri = { id, jenis, ukuran, lebar, tinggi, tinggiLuar, sudut, tutup, kunci, arah, lipit, warna, pola, x, y (pusat saku, cm kanvas), pasangan (true = juga di sisi seberang, dicerminkan) }.
  // sudut = 'bulat' | 'miring' | 'siku' (berlaku untuk badan saku dan tutupnya sekaligus); tutup = 'ada' | 'tanpa'; lebar & tinggi (cm) = null berarti ukuran normal jenis itu.
  // tinggiLuar (cm) = tinggi sisi luar bila dibedakan dari sisi dalamnya (tinggi), jadi tepi atasnya miring; null = sama tinggi. Hanya jenis ber-sisi_beda (saku bibir).
  // kunci (pengunci tutup) = 'kancing' | 'perekat' (dari luar hanya tampak jahitan kotak bersilang) | 'besi' (kancing besi) | 'tanpa'; arah (saku ritsleting saja) = 'mendatar' | 'tegak' (kepala ritsleting di atas).
  // warna = null (ikut warna umum dari setPartColor) atau { saku, saku2, saku3, tutup, tutup2, kancing, besi, ritsleting }: warna khusus saku ini; yang tidak diisi ikut warna umum. saku2 / tutup2 = warna kedua: bagian itu disambung dari dua warna. saku3 = warna ketiga, hanya jenis yang warna_maks-nya 3 (saku bibir); warna ketiga menumpang di atas keduanya.
  // sambungan = null (bawaan) atau { saku, saku3, tutup }, masing-masing { letak, miring }: sambungan warna kedua badan saku, warna ketiganya, dan warna kedua tutupnya. letak = 0..100 % dari sisi dalam ke sisi luar, miring = -90..90 derajat (0 = tegak, 90 / -90 = mendatar dengan warna tambahannya di bawah / di atas, + = condong ke luar di atas). Di saku pasangannya tercermin sendiri.
  // ikutPotongan = true (bawaan): saku yang sewarna badan dipotong menurut potongan warna badan di baliknya, jadi motifnya menerus; false = saku memakai warnanya sendiri saja.
  const JENIS = info.saku.jenis, jenisSaku = (id) => JENIS.find((j) => j.id === id), SELA = info.saku.sela_cm ?? 0.3;
  const daftar = [], wujud = new Map(), lembaran = new Map(), grupSaku = new THREE.Group(); let nomorSaku = 0;
  const LAWAN = { depan_kiri: 'depan_kanan', depan_kanan: 'depan_kiri', belakang: 'belakang' }, tengahPola = (p) => info.pola[p].garis_tengah_x_cm;
  const KAIN_SAKU = ['Saku', 'TutupSaku'];
  const WARNA_SAKU = ['saku', 'saku2', 'saku3', 'tutup', 'tutup2', 'kancing', 'besi', 'ritsleting'], KUNCI_WARNA = { Saku: 'saku', TutupSaku: 'tutup', Kancing: 'kancing', Ritsleting: 'ritsleting', Gigi: 'ritsleting' }, bahanSaku = new Map();
  function bahanUntuk(e, part) {              // bahan bersama, atau salinan berwarna sendiri untuk saku ini
    const k = KUNCI_WARNA[part] || (part === 'Kepala' && jenisSaku(e.jenis).kunci.length ? 'besi' : null), kain_ = KAIN_SAKU.includes(part), hex2 = kain_ && e.warna?.[k + '2'], hex3 = kain_ && e.warna?.[k + '3']; let hex = k && e.warna?.[k]; if (!hex && !hex2 && !hex3 && !(kain_ && !e.ikutPotongan)) return mats[part].luar;
    const nama = `${e.id}:${part}`; let m = bahanSaku.get(nama); if (!m) { m = buatBahan(part); bahanSaku.set(nama, m); } m.userData.dipakai = true; m.userData.umum = !hex; m.userData.ikut = kain_ && !hex && e.ikutPotongan; if (kain_) m.userData.uPotIkut.value = m.userData.ikut ? mats[part].luar.userData.uPotIkut.value : 0; hex ||= colors[part] || '#ffffff';      // umum: warna pertamanya ikut warna umum, jadi motif potongan badan juga bisa menerus di situ
    if (kain_) for (const [n, h] of [['uWarna2', hex2], ['uWarna3', hex3]]) { const w = m.userData[n].value; if (h) { _warna.set(h); w.set(_warna.r, _warna.g, _warna.b, 1); } else w.w = 0; }
    if (m.userData.hex !== hex) { m.userData.hex = hex; warnaiBahan(part, m, hex); } return m;
  }
  const _warna = new THREE.Color();
  // sambungan warna: letak tiap titik saku terhadap garis sambungnya (mm), di bidang datar sakunya: u + = ke arah luar badan di kedua sisi. Kuncinya: saku & tutup = warna kedua, saku3 = warna ketiga
  const SAMBUNG = { saku: { letak: 60, miring: 40 }, saku3: { letak: 80, miring: 40 }, tutup: { letak: 60, miring: 40 } }, rapikanSambung = (s, maks = 2) => { const h = {}; for (const [k, b] of Object.entries(SAMBUNG)) { const v = s?.[k]; if (v && (k !== 'saku3' || maks > 2)) h[k] = { letak: v.letak == null || !Number.isFinite(+v.letak) ? b.letak : jepit(+v.letak, 0, 100), miring: v.miring == null || !Number.isFinite(+v.miring) ? b.miring : jepit(+v.miring, -90, 90) }; } return Object.keys(h).length ? h : null; };
  function tepiBagian(e, R, part) {          // garis luar datar bagian itu: segi banyak cembung (m)
    const kunci = `${part}|${e.tutup}|${e.arah}|${e.lipit}`, C = (R.tepi ??= new Map()); let P = C.get(kunci); if (P) return P; P = [];
    for (const [n, s] of jenisSaku(e.jenis).bagian) { const B = syarat(e, s) && lembaran.get(n); if (!B || B.part !== part || pustaka.kaku[n] || !B.desain) continue; const { lok } = lembarRegang(n, R); for (let i = 0; i < lok.length; i += 2) P.push([lok[i], lok[i + 1]]); }
    if (P.length < 3) return []; P = lambung(P); C.set(kunci, P); return P;
  }
  function garisSambung(e, R, part, ke3 = false) {      // garis sambung satu bagian: arah menuju warna kedua / ketiga (nu, nv) dan jaraknya dari pusat saku (m)
    const k = part === 'TutupSaku' ? 'tutup' : ke3 ? 'saku3' : 'saku', { letak, miring } = { ...SAMBUNG[k], ...e.sambungan?.[k] }, a = (miring * Math.PI) / 180, nu = Math.cos(a), nv = -Math.sin(a), T = tepiBagian(e, R, part), U = T.map((p) => p[0]), V = T.map((p) => p[1]), p = [Math.min(...U), Math.max(...U)].flatMap((u) => [Math.min(...V), Math.max(...V)].map((v) => u * nu + v * nv)), lo = Math.min(...p), hi = Math.max(...p);
    return { nu, nv, d: lo + ((hi - lo) * letak) / 100 };
  }
  // potongan kain satu bagian menurut sambungan warnanya (bidang datar saku, m): L = [{ kunci, tepi }], G = garis sambungannya. Warna ketiga menumpang di atas dua lainnya
  function belahBagian(e, R, part) {
    const k = part === 'TutupSaku' ? 'tutup' : 'saku', L = [], G = {}; let sisa = tepiBagian(e, R, part); if (!sisa.length) return { L, G };
    for (const n of ['3', '2']) if (e.warna?.[k + n] && sisa.length) {
      const { nu, nv, d } = garisSambung(e, R, part, n === '3'), sisi = (s) => { const Q = [], f = (p) => s * (p[0] * nu + p[1] * nv - d); sisa.forEach((a, i) => { const b = sisa[(i + 1) % sisa.length], fa = f(a), fb = f(b); if (fa >= 0) Q.push(a); if (fa * fb < 0) { const t = fa / (fa - fb); Q.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); } }); return Q.length > 2 ? Q : []; }, A = sisi(1), B = sisi(-1);
      if (A.length && B.length) G[n === '3' ? 'saku3' : k] = A.filter((p) => Math.abs(p[0] * nu + p[1] * nv - d) < 1e-7).slice(0, 2); if (A.length) L.unshift({ kunci: k + n, tepi: A }); sisa = B;
    }
    if (sisa.length) L.unshift({ kunci: k, tepi: sisa }); return { L, G };
  }
  // ujung sambungan diukur seperti memakai penggaris: { tepi: 'atas' | 'bawah', cm: jarak mendatar dari sisi dalam } atau { tepi: 'dalam' | 'luar', cm: tinggi dari tepi bawah }
  function ukurSambung(T, P) {
    const u0 = Math.min(...T.map((p) => p[0])), v0 = Math.min(...T.map((p) => p[1])), c = [0, 1].map((i) => T.reduce((a, p) => a + p[i], 0) / T.length), urut = ['bawah', 'dalam', 'luar', 'atas'];
    return P.map(([u, v]) => {
      let dekat = 1e9, tepi = ''; T.forEach((a, i) => { const b = T[(i + 1) % T.length], x = b[0] - a[0], y = b[1] - a[1], q = x * x + y * y; if (q < 1e-10) return; const s = jepit(((u - a[0]) * x + (v - a[1]) * y) / q, 0, 1), d = Math.hypot(a[0] + s * x - u, a[1] + s * y - v); if (d < dekat - 1e-7) { dekat = d; const f = y * (0.5 * (a[0] + b[0]) - c[0]) - x * (0.5 * (a[1] + b[1]) - c[1]) > 0 ? 1 : -1; tepi = Math.abs(x) >= Math.abs(y) ? (-x * f > 0 ? 'atas' : 'bawah') : y * f > 0 ? 'luar' : 'dalam'; } });
      return { tepi, cm: Math.round((tepi === 'atas' || tepi === 'bawah' ? u - u0 : v - v0) * 1000) / 10 };
    }).sort((a, b) => urut.indexOf(a.tepi) - urut.indexOf(b.tepi));
  }
  // sambungan & potongan kain saku yang berwarna lebih dari satu, di kanvas (cm); lebarCm & tinggiCm = ukuran terluar potongannya, tanpa kampuh; ukur = letak kedua ujung tiap sambungan
  function sambunganKanvas(e, l) {
    const h = { sambungan: {}, ukur: {}, potongan: [] }, R = regang(e), K = (P) => P.map(([u, v]) => [l.X(u, v), l.Y(u, v)]), rentang = (P, i) => Math.round((Math.max(...P.map((p) => p[i])) - Math.min(...P.map((p) => p[i]))) * 1000) / 10;
    for (const [k, part] of [['saku', 'Saku'], ['tutup', 'TutupSaku']]) { if (!e.warna?.[k + '2'] && !e.warna?.[k + '3']) continue; const { L, G } = belahBagian(e, R, part); for (const [n, P] of Object.entries(G)) if (P.length > 1) { h.sambungan[n] = K(P); h.ukur[n] = ukurSambung(tepiBagian(e, R, part), P); } for (const q of L) h.potongan.push({ kunci: q.kunci, warna: e.warna[q.kunci] || colors[part], poly: K(q.tepi), lebarCm: rentang(q.tepi, 0), tinggiCm: rentang(q.tepi, 1) }); } return h;
  }
  function aturSambung() {
    for (const w of wujud.values()) for (const m of w.jala) {
      const d = m.userData, A = m.geometry.attributes.sambung; if (!A) continue; const e = daftar.find((q) => q.id === d.saku); const kw = KUNCI_WARNA[d.part], G = [e?.warna?.[kw + '2'] && garisSambung(e, d.regang, d.part), e?.warna?.[kw + '3'] && garisSambung(e, d.regang, d.part, true)]; if (!G[0] && !G[1]) continue;
      const sg = [d.regang.kunci, ...G.map((g) => (g ? `${g.nu},${g.nv},${g.d}` : ''))].join('|'); if (d.sigSambung === sg) continue; d.sigSambung = sg; const { lok } = lembarRegang(m.name, d.regang);
      G.forEach((g, q) => { if (g) for (let i = 0, j = 2 * q; i < lok.length; i += 2, j += 4) { A.array[j] = (lok[i] * g.nu + lok[i + 1] * g.nv - g.d) * 1000; A.array[j + 1] = (lok[i + 1] * g.nu - lok[i] * g.nv) * 1000 + 500; } }); A.needsUpdate = true;
    }
  }
  // saku yang sewarna badan ikut potongan warna di baliknya; dipanggil tiap warna umumnya berubah
  function warnaSakuUmum() {
    for (const p of KAIN_SAKU) mats[p].luar.userData.uPotIkut.value = (colors[p] || '').toLowerCase() === (colors.Badan || '').toLowerCase() ? 1 : 0;
    for (const [n, m] of bahanSaku) if (m.userData.umum) { const p = n.split(':').pop(), hex = colors[p]; if (m.userData.ikut) m.userData.uPotIkut.value = mats[p].luar.userData.uPotIkut.value; if (hex && m.userData.hex !== hex) { m.userData.hex = hex; warnaiBahan(p, m, hex); } }
  }
  const tampil = (m) => { for (let c = m; c && c !== model; c = c.parent) if (!c.visible) return false; return true; };

  // peta permukaan badan (kisi 1 cm): posisi, normal halus, AO, dan jarak ke batas saku; dibaca dengan interpolasi kubik
  function buatPermukaan(P, buf) {
    const D = new Int16Array(buf), kp = 1 / P.skala.posisi, kn = 1 / P.skala.normal, ka = 1 / P.skala.ao, kb = 1 / P.skala.batas, L = P.langkah_cm, wx = [0, 0, 0, 0], wy = [0, 0, 0, 0], dx = [0, 0, 0, 0], dy = [0, 0, 0, 0];
    const bobot = (t, w, d) => { const t2 = t * t, t3 = t2 * t; w[0] = -0.5 * t + t2 - 0.5 * t3; w[1] = 1 - 2.5 * t2 + 1.5 * t3; w[2] = 0.5 * t + 2 * t2 - 1.5 * t3; w[3] = -0.5 * t2 + 0.5 * t3; d[0] = -0.5 + 2 * t - 1.5 * t2; d[1] = -5 * t + 4.5 * t2; d[2] = 0.5 + 4 * t - 4.5 * t2; d[3] = -t + 1.5 * t2; };
    return {
      // X, Y = cm kanvas -> h: 0-2 posisi, 3-5 normal, 6 AO, 7-9 arah kanan pola, 10-12 arah atas pola (belum dinormalkan)
      ambil(pn, X, Y, h) {
        if (LD && pn !== 'belakang' && lapisAmbil(pn, X, Y, h)) return h;      // kain tambahan di depan
        const p = P.panel[pn], fx_ = (X - p.x0) / L, fy = (Y - p.y0) / L, i = Math.max(1, Math.min(p.nx - 3, Math.floor(fx_))), j = Math.max(1, Math.min(p.ny - 3, Math.floor(fy)));
        bobot(Math.max(-0.5, Math.min(1.5, fx_ - i)), wx, dx); bobot(Math.max(-0.5, Math.min(1.5, fy - j)), wy, dy); h.fill(0);
        for (let b = 0; b < 4; b++) for (let a = 0; a < 4; a++) {
          const q = p.awal + ((j + b - 1) * p.nx + i + a - 1) * 8, w = wx[a] * wy[b], u = dx[a] * wy[b], v = -wx[a] * dy[b];
          for (let e = 0; e < 3; e++) { const c = D[q + e]; h[e] += w * c; h[7 + e] += u * c; h[10 + e] += v * c; h[3 + e] += w * D[q + 3 + e]; }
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
  const ukuranPakai = (e) => { const n = ukuranNormal(e); return [e.lebar ?? n.lebar_cm, e.tinggi ?? n.tinggi_cm, e.tinggiLuar ?? null]; };      // yang ketiga: tinggi sisi luar bila dibedakan
  function lambung(P) {                       // segi banyak cembung terluar
    const Q = P.map((p) => [...p]).sort((a, b) => a[0] - b[0] || a[1] - b[1]), H = [], c = (o_, a, b) => (a[0] - o_[0]) * (b[1] - o_[1]) - (a[1] - o_[1]) * (b[0] - o_[0]);
    for (const q of [Q, [...Q].reverse()]) { const h = []; for (const p of q) { while (h.length > 1 && c(h[h.length - 2], h[h.length - 1], p) <= 0) h.pop(); h.push(p); } H.push(...h.slice(0, -1)); }
    return H;
  }
  const regangan = new Map();
  function regang(e) {
    const j = jenisSaku(e.jenis), [W, Hd, HL] = ukuranPakai(e), H = HL == null ? Hd : (Hd + HL) / 2, serong = HL == null ? 0 : (HL - Hd) / W, kd = keadaan(e), kunci = [j.id, W, Hd, HL, kd, e.sudut].join('|'); let R = regangan.get(kunci); if (R) return R;
    const { x: zx = [], y: zb, y0, t: zt, h: h0, naik = 0.5, m } = j.lentur, [W0, H0, T0] = j.dasar, a = (W - W0) / 2, dH = H - H0, zy = kd === 'tanpa' && y0 ? y0 : zb;
    const dT = zt && kd !== 'tanpa' ? jepit(0.286 * dH, -0.8 * (zt[1] - zt[0]), 0.35 * T0) : 0, dB = zy ? dH - dT : 0, g = h0 == null ? 1 : jepit(Math.min(W / W0, H / H0), 0.45, 1.2), hb = (h0 ?? 0) / 100;
    const fx = (x) => { const q = Math.abs(x); let d = 0; for (const [p, r, w] of zx) d += w * ramp((q - p) / (r - p)); return x + Math.sign(x) * a * d; }, gx = (x) => { const q = Math.abs(x); let d = 0; for (const [p, r, w] of zx) d += (w * lereng((q - p) / (r - p))) / (r - p); return Math.max(1, 1 + a * d); };      // bagian yang dipadatkan: arah cahaya tetap, supaya kerutnya tidak menajam
    const fy = (y, X = 0) => y - (1 - naik) * dH + (zy ? (dB + serong * X) * ramp((y - zy[0]) / (zy[1] - zy[0])) : 0) + (dT ? dT * ramp((y - zt[0]) / (zt[1] - zt[0])) : 0), gy = (y, X = 0) => Math.max(1, 1 + (zy ? ((dB + serong * X) * lereng((y - zy[0]) / (zy[1] - zy[0]))) / (zy[1] - zy[0]) : 0) + (dT ? (dT * lereng((y - zt[0]) / (zt[1] - zt[0]))) / (zt[1] - zt[0]) : 0));
    const putar = m ? (u, v) => [m[0] * u + m[1] * v, m[2] * u + m[3] * v] : (u, v) => [u, v];      // cerminan: kebalikannya dirinya sendiri
    // mulut saku yang membuka (lentur.mulut = setengah lebar, setengah tinggi, bukaan; cm): bentuk aslinya diganti bentuk yang sama pada tinggi barunya -> [tambahan tinggi di atas kain (m), kemiringan asli x & y, kemiringan baru x & y]
    const mu = j.lentur.mulut, mulut = !mu || (Math.abs(dH) < 1e-6 && !serong) ? null : (x, y, X, Y) => {
      const [w, h, b] = mu, e_ = 1 - Math.min(1, Math.abs(x / w)) ** 3, e1 = (-3 * x * Math.abs(x)) / w ** 3, t = jepit((y + h) / (2 * h), 0, 1), h1 = 2 * h + dB + serong * X, T = jepit((Y + h + (1 - naik) * dH) / h1, 0, 1), g1 = jepit(h1 / (2 * h), 0.5, 1.15), p0 = t ** 1.6, p1 = T ** 1.6, q1 = 1.6 * T ** 0.6;
      return [(b * e_ * (g1 * p1 - p0)) / 100, b * e1 * p0, (b * e_ * 1.6 * t ** 0.6) / (2 * h), b * ((g1 > 0.5 && g1 < 1.15 ? (serong / (2 * h)) * e_ * p1 : 0) + (g1 * e1 * p1) / gx(x) - (g1 * e_ * q1 * T * serong) / h1), (g1 * b * e_ * q1) / h1];
    };
    const titik = (u, v) => { const [x, y] = putar(u, v), X = fx(x); return putar(X, fy(y, X)); }, P = (L) => L.map(([u, v]) => titik(u, v)), jh = Array.isArray(j.jahit) ? j.jahit : j.jahit?.[e.sudut] || [];
    R = { kunci, W, H: Hd, HL, mulut, serong: (y) => (serong && zy ? serong * ramp((y - zy[0]) / (zy[1] - zy[0])) : 0), T: kd === 'tanpa' || !T0 ? 0 : T0 + dT, tetap: Math.abs(a) < 1e-6 && Math.abs(dH) < 1e-6 && !serong, buka: a, g, titik, putar, gx, gy, fh: (h) => (h > hb && g !== 1 ? hb + (h - hb) * g : h), dh: (h) => (h > hb ? g : 1), bentuk: P(j.bentuk[kd]), jahit: jh.map(P), area: j.area?.[kd] ? P(j.area[kd]) : null, lembar: new Map() };
    R.ruang = R.jahit.length ? lambung([...R.bentuk, ...R.jahit.flat()]) : R.bentuk; if (regangan.size > 60) regangan.delete(regangan.keys().next().value); regangan.set(kunci, R); return R;
  }
  function lembarRegang(nama, R) {            // lembar pustaka pada ukuran R
    const B = lembaran.get(nama), gigi = pustaka.gigi[nama], kaku = pustaka.kaku[nama]; if (!B || (R.tetap && !gigi)) return B; let Q = R.lembar.get(nama); if (Q) return Q;
    const { n } = B, pos = new Float32Array(n * 3), nrm = B.nrm.slice(), lok = new Float32Array(n * 2);
    if (kaku) {                                // kancing, kepala ritsleting: hanya pindah tempat
      const dekat = new Uint8Array(n), alas = kaku.map(() => 1e9); for (let i = 0; i < n; i++) { let d = 1e9; kaku.forEach(([u, v], k) => { const q = Math.hypot(B.pos[3 * i] * 100 - u, B.pos[3 * i + 1] * 100 - v); if (q < d) { d = q; dekat[i] = k; } }); alas[dekat[i]] = Math.min(alas[dekat[i]], B.pos[3 * i + 2]); }
      const G = kaku.map(([u, v], k) => { const p = R.titik(u, v); return [(p[0] - u) / 100, (p[1] - v) / 100, R.fh(alas[k]) - alas[k]]; }); for (let i = 0; i < n; i++) { const d = G[dekat[i]]; for (let q = 0; q < 3; q++) pos[3 * i + q] = B.pos[3 * i + q] + d[q]; lok[2 * i] = B.lok[2 * i] + d[0]; lok[2 * i + 1] = B.lok[2 * i + 1] + d[1]; }
    } else if (gigi) {                         // gigi ritsleting: jaraknya tetap, yang di luar bukaan disembunyikan
      const [jr, tepi] = gigi, y = (R.titik(0, 0)[1]) / 100; for (let i = 0; i < n; i++) { const c = (Math.round((B.pos[3 * i] * 100) / jr - 0.5) + 0.5) * jr, ada = Math.abs(c) < tepi + R.buka - 0.4 * jr; pos[3 * i] = ada ? B.pos[3 * i] : c / 100; pos[3 * i + 1] = (ada ? B.pos[3 * i + 1] : 0) + y; pos[3 * i + 2] = ada ? B.pos[3 * i + 2] : -0.003; lok[2 * i] = pos[3 * i]; lok[2 * i + 1] = pos[3 * i + 1]; }
    } else for (let i = 0; i < n; i++) {
      const u = B.pos[3 * i] * 100, v = B.pos[3 * i + 1] * 100, h = B.pos[3 * i + 2], p = R.titik(u, v), l = R.titik(B.lok[2 * i] * 100, B.lok[2 * i + 1] * 100), [x, y] = R.putar(u, v), a = R.dh(h);
      pos[3 * i] = p[0] / 100; pos[3 * i + 1] = p[1] / 100; pos[3 * i + 2] = R.fh(h); lok[2 * i] = l[0] / 100; lok[2 * i + 1] = l[1] / 100;
      const [X, Y] = R.putar(p[0], p[1]), nz = nrm[3 * i + 2], [z1, ax, ay, bx, by] = R.mulut && !nama.endsWith('-celah') ? R.mulut(x, y, X, Y) : [0, 0, 0, 0, 0]; pos[3 * i + 2] += z1;
      const [nx, ny] = R.putar(nrm[3 * i], nrm[3 * i + 1]), ry = ((ny + ay * nz) * a) / R.gy(y, X), q = R.putar(((nx + ax * nz) * a) / R.gx(x) - R.serong(y) * ry - bx * nz, ry - by * nz), k = 1 / (Math.hypot(q[0], q[1], nrm[3 * i + 2]) || 1); nrm[3 * i] = q[0] * k; nrm[3 * i + 1] = q[1] * k; nrm[3 * i + 2] *= k;
    }
    Q = { ...B, pos, nrm, lok, st: null }; R.lembar.set(nama, Q); return Q;
  }
  // letak satu sisi: cermin, sudut supaya tepi atas saku mendatar di badan, dan fungsi lokal (m) -> kanvas (cm)
  const seberang = ({ pola, x }) => ({ pola: LAWAN[pola], x: pola === 'belakang' ? 2 * tengahPola('belakang') - x : tengahPola(LAWAN[pola]) - (x - tengahPola(pola)) });      // letak cermin di sisi seberang
  function letakkan(e, lawan = false) {
    const { pola, x } = lawan ? seberang(e) : e, y = e.y, tegak = e.arah === 'tegak', luar = tegak && Math.abs(x - tengahPola(pola)) < 14;      // tegak: dekat garis tengah kantongnya ke arah luar, selain itu ke arah tengah
    const cermin = (pola === 'depan_kanan' || (pola === 'belakang' && x < tengahPola('belakang'))) !== luar; let a = 0, b = 0;
    for (const [i, j] of [[0, 0], [-4, 0], [4, 0], [0, -4], [0, 4]]) { permukaan.ambil(pola, x + i, y + j, _h); a -= _h[8]; b += _h[11]; }
    const dasar = Math.atan2(a, b), th = dasar + (((cermin ? -1 : 1) * ((e.putar || 0) - (tegak ? 90 : 0))) * Math.PI) / 180, c = Math.cos(th), s = Math.sin(th), k = cermin ? -1 : 1;
    return { pola, x, y, cermin, th, dasar, c, s, k, X: (u, v) => x + 100 * (k * u * c - v * s), Y: (u, v) => y - 100 * (k * u * s + v * c) };
  }
  const syarat = (e, s) => !s || s.split(' ').every((q) => (q === 'bertutup' ? e.tutup !== 'tanpa' : q === 'tanpa' ? e.tutup === 'tanpa' : q === 'lipit' ? e.lipit : q === 'polos' ? !e.lipit : q === 'bis' ? bisSaku() : q === 'kancing' || q === 'besi' ? e.kunci === q : q === 'mendatar' || q === 'tegak' ? e.arah === q : q === e.sudut));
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
  // bis di tepi kain ikut membatasi saku, supaya bisnya tidak tertimpa. jarakTepi: cm dari tiap tepi (leher, lengan, bawah) di kisi peta permukaan
  let jagaBis = false, jarakTepi = null;
  function siapkanJarakTepi() {                // kerah = jahitan pangkal kerah (leher tertutup); pinggir daun kerah melayang di atas badan, jadi tidak dihitung
    if (jarakTepi?.kerah === kerah.id) return; const P = kerah.permukaan, T = {}; jarakTepi = { kerah: kerah.id, T };
    for (const [pn, p] of Object.entries(P.panel)) {
      const A = { leher: new Float32Array(p.nx * p.ny).fill(99), lengan: new Float32Array(p.nx * p.ny).fill(99), bawah: new Float32Array(p.nx * p.ny).fill(99), kerah: new Float32Array(p.nx * p.ny).fill(99) }, Q = tepi.cincin || []; T[pn] = A;
      for (let j = 0; j < p.ny; j++) for (let i = 0; i < p.nx; i++) { permukaan.ambil(pn, p.x0 + i, p.y0 + j, _h); const n = j * p.nx + i; for (let q = 0; q < Q.length; q += 3) A.kerah[n] = Math.min(A.kerah[n], Math.hypot(Q[q] - _h[0], Q[q + 1] - _h[1], Q[q + 2] - _h[2]) * 100); for (const l of jalurJarak()) { if (l.lepas) continue; const DJ = l.D || tepi.D, B = A[kelompokTepi(l)]; let m = 1e9; for (let q = 0; q < l.titik; q++) { if (diLapis(l, q, pn)) continue; const o_ = l.awal + q * tepi.per_titik + 1, dx = DJ[o_] / tepi.skala - _h[0], dy = DJ[o_ + 1] / tepi.skala - _h[1], dz = DJ[o_ + 2] / tepi.skala - _h[2], d = dx * dx + dy * dy + dz * dz; if (d < m) m = d; } B[n] = Math.min(B[n], Math.sqrt(m) * 100); } }
    }
  }
  function batasSaku(pn, X, Y) {               // cm sampai daerah terlarang, termasuk bis yang sedang dipakai
    let b = permukaan.batas(pn, X, Y); if (!jagaBis || b < -5) return b; const p = kerah.permukaan.panel[pn], u = X - p.x0, v = Y - p.y0, i = Math.floor(u), j = Math.floor(v), a = u - i, c = v - j;
    for (const k of ['leher', 'lengan', 'bawah']) if (bis.letak[k]) { const A = jarakTepi.T[pn][k], n = j * p.nx + i; b = Math.min(b, (A[n] * (1 - a) + A[n + 1] * a) * (1 - c) + (A[n + p.nx] * (1 - a) + A[n + p.nx + 1] * a) * c - bis.lebarCm - 0.2); }
    return b;
  }
  function sah(e, lain) {                     // di dalam batas badan dan tidak menabrak saku lain
    const L = sisiSisi(e), T = L.map((l) => ruang(e, l));
    for (let q = 0; q < L.length; q++) {
      const P = T[q]; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]))); for (let t = 0; t < n; t++) if (batasSaku(L[q].pola, a[0] + ((b[0] - a[0]) * t) / n, a[1] + ((b[1] - a[1]) * t) / n) < -0.12) return false; }
      for (const t of lain) if (t.pola === L[q].pola && renggang(P, t.poly) < SELA) return false;
    }
    return !(T.length === 2 && L[0].pola === L[1].pola && renggang(T[0], T[1]) < SELA);
  }
  const tapakLain = (e) => daftar.filter((d) => d.id !== e.id).flatMap((d) => sisiSisi(d).map((l) => ({ pola: l.pola, poly: ruang(d, l) }))).concat(halangan);      // halangan = celah ventilasi & belahan punggung
  const denganBis = (f) => { siapkanJarakTepi(); jagaBis = true; try { return f(); } finally { jagaBis = false; } }, adaBis = () => bis.jenis !== 'tanpa' && !!tepi;
  // tempat sah terdekat dari (e.x, e.y); null bila tidak ada. Selagi ada bis: dicari yang tidak menimpa bis dulu; ketat = hanya itu
  const cariTempat = (e, jauh = 8, ketat = false) => (adaBis() && denganBis(() => cariLetak(e, jauh))) || (ketat ? null : cariLetak(e, jauh));
  const asalBis = new Map();                 // saku yang digeser / dipersempit karena bis: kembali seperti semula saat bis dilepas
  function sesuaikanSaku() {
    for (const e of daftar) { const a = asalBis.get(e.id); if (a && a.pola === e.pola && a.jenis === e.jenis && e.lebar === a.lebar1 && Math.hypot(a.x1 - e.x, a.y1 - e.y) < 1e-6 && sah({ ...e, x: a.x, y: a.y, lebar: a.lebar }, tapakLain(e))) { e.x = a.x; e.y = a.y; e.lebar = a.lebar; } } asalBis.clear(); if (!adaBis()) return;
    for (const e of daftar) {                  // digeser sedikit dulu; kalau tidak cukup, lebarnya dikurangi per 0,5 cm (paling banyak 2,5 cm)
      const b = jenisSaku(e.jenis).batas.lebar, W0 = ukuranPakai(e)[0]; let c = e, p = cariTempat(e, 2, true);
      for (let d = 0.5; !p && b && d < 2.6 && W0 - d >= b[0]; d += 0.5) { c = rapikan({ ...e, lebar: W0 - d }); p = cariTempat(c, 2, true); }
      if (!p || (c === e && Math.hypot(p.x - e.x, p.y - e.y) < 1e-6)) continue;
      asalBis.set(e.id, { jenis: e.jenis, pola: e.pola, x: e.x, y: e.y, lebar: e.lebar, x1: p.x, y1: p.y, lebar1: c.lebar }); Object.assign(e, p, { lebar: c.lebar });
    }
  }
  const asalKerah = new Map();               // saku yang terpaksa digeser karena kerah diganti (leher V lebih terbuka): kembali seperti semula saat tempatnya ada lagi
  function sesuaikanSakuKerah() {
    for (const e of daftar) { const a = asalKerah.get(e.id); if (a && a.pola === e.pola && a.jenis === e.jenis && e.lebar === a.lebar1 && Math.hypot(a.x1 - e.x, a.y1 - e.y) < 1e-6) Object.assign(e, { x: a.x, y: a.y, lebar: a.lebar }); } asalKerah.clear();      // selalu dihitung dari letak pilihan pengguna
    for (const e of daftar) {
      if (sah(e, tapakLain(e))) continue; const b = jenisSaku(e.jenis).batas.lebar, W0 = ukuranPakai(e)[0]; let c = e, p = cariTempat(e, 8);
      for (let d = 0.5; !p && b && W0 - d >= b[0]; d += 0.5) { c = rapikan({ ...e, lebar: W0 - d }); p = cariTempat(c, 8); } p ||= cariTempat((c = e), 40); if (!p) continue;
      asalKerah.set(e.id, { jenis: e.jenis, pola: e.pola, x: e.x, y: e.y, lebar: e.lebar, x1: p.x, y1: p.y, lebar1: c.lebar }); Object.assign(e, p, { lebar: c.lebar });
    }
    if (adaBis()) sesuaikanSaku();
  }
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
    if (!u.includes(e.ukuran)) e.ukuran = u.includes('kecil') ? (e.pola !== 'belakang' && e.y < 48 ? 'kecil' : 'besar') : u[0];
    if (j.sudut.includes(e.tutup)) { e.sudut = e.tutup; e.tutup = 'ada'; }
    if (!j.sudut.length) e.sudut = 'tetap'; else if (!j.sudut.includes(e.sudut)) e.sudut = j.sudut_bawaan;
    if (!j.tutup.length) e.tutup = 'tetap'; else if (!j.tutup.includes(e.tutup)) e.tutup = j.tutup_bawaan;
    if (!j.kunci.length) e.kunci = 'tetap'; else if (!j.kunci.includes(e.kunci)) e.kunci = j.kunci_bawaan;
    if (!j.arah.length) e.arah = 'tetap'; else if (!j.arah.includes(e.arah)) e.arah = j.arah[0];
    const w = Object.entries(e.warna || {}).filter(([k, v]) => WARNA_SAKU.includes(k) && v && (k !== 'saku3' || j.warna_maks > 2)); e.warna = w.length ? Object.fromEntries(w) : null;
    for (const [k, n] of [['lebar', 'lebar_cm'], ['tinggi', 'tinggi_cm']]) { const b = j.batas[k], v = Number(e[k]), v1 = e[k] == null || !b || !Number.isFinite(v) ? null : Math.round(jepit(v, b[0], b[1]) * 10) / 10; e[k] = v1 == null || Math.abs(v1 - j.ukuran[e.ukuran][n]) < 0.049 ? null : v1; }
    { const b = j.sisi_beda ? j.batas.tinggi : null, v = Number(e.tinggiLuar); e.tinggiLuar = e.tinggiLuar == null || !b || !Number.isFinite(v) ? null : Math.round(jepit(v, b[0], b[1]) * 10) / 10; }
    e.lipit = j.lipit ? e.lipit !== false : false; e.pasangan = e.pasangan !== false; e.sambungan = rapikanSambung(e.sambungan, j.warna_maks); e.ikutPotongan = e.ikutPotongan !== false; return e;
  }
  function muatPustaka(root) {
    const V = new THREE.Vector3(); root.updateMatrixWorld(true);
    root.traverse((c) => {
      if (!c.isMesh) return; const g = c.geometry, n = g.attributes.position.count, A = (a, k) => { const o_ = new Float32Array(n * k), t = g.attributes[a], f = ['getX', 'getY', 'getZ', 'getW']; for (let i = 0; i < n; i++) for (let e = 0; e < k; e++) o_[i * k + e] = t[f[e]](i); return o_; };
      const pos = A('position', 3); if (c.matrixWorld.determinant() !== 1 || c.matrixWorld.elements[12]) for (let i = 0; i < n; i++) { V.fromArray(pos, 3 * i).applyMatrix4(c.matrixWorld).toArray(pos, 3 * i); }
      const nama = c.name || c.parent.name, ub = pustaka.lembar[nama]; if (ub === undefined) { console.warn('rompi3d: lembar saku tidak dikenal', nama); return; }
      if (nama === 'bibir-celah') for (let i = 0; i < n; i++) pos[3 * i + 2] += 0.0003;      // mulut saku: di atas kain badan yang cembung
      const uv = A('uv', 2), lok = new Float32Array(n * 2); for (let i = 0; i < n; i++) { lok[2 * i] = (uv[2 * i] - 0.5) * 1.5; lok[2 * i + 1] = (0.5 - uv[2 * i + 1]) * 1.5; }
      const idx = Uint32Array.from(g.index.array), bal = idx.slice(); for (let i = 0; i < bal.length; i += 3) { const t = bal[i]; bal[i] = bal[i + 1]; bal[i + 1] = t; }
      const warna = A('color', 4); lembaran.set(nama, { n, pos, nrm: A('normal', 3), warna, lok, ubin: ub, idx: new THREE.BufferAttribute(idx, 1), bal: new THREE.BufferAttribute(bal, 1), part: (c.material.name || '').split('_')[0], desain: warna[1] > 0.5 });
      c.material.dispose(); g.dispose();
    });
    for (const [nama, b] of Object.entries(pustaka.bis.lembar)) {      // bis di tepi tutup saku: kisi titik -> lembar
      const n = b.baris * b.kolom, g = new THREE.BufferGeometry(), warna = new Float32Array(n * 4), idx = []; for (let i = 0; i < n; i++) warna.set([1, b.lebar / 50, 0, 1], 4 * i);
      for (let i = 0; i < b.baris - 1; i++) for (let c = 0; c < b.kolom - 1; c++) { const p = i * b.kolom + c, q = p + b.kolom; idx.push(p, p + 1, q, q, p + 1, q + 1); }
      const pos = Float32Array.from(b.titik, (v) => v * 1e-5); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); const nr = g.attributes.normal.array, t = ((b.baris >> 1) * b.kolom + 4) * 3; if (nr[t + 2] < 0) { for (let i = 0; i < nr.length; i++) nr[i] = -nr[i]; for (let i = 0; i < idx.length; i += 3) { const q = idx[i]; idx[i] = idx[i + 1]; idx[i + 1] = q; } }
      const I = Uint32Array.from(idx), bal = I.slice(); for (let i = 0; i < bal.length; i += 3) { const q = bal[i]; bal[i] = bal[i + 1]; bal[i + 1] = q; } const lok = new Float32Array(n * 2); for (let i = 0; i < n; i++) { lok[2 * i] = pos[3 * i]; lok[2 * i + 1] = pos[3 * i + 1]; }
      lembaran.set(nama, { n, pos, nrm: nr, warna, lok, ubin: null, idx: new THREE.BufferAttribute(I, 1), bal: new THREE.BufferAttribute(bal, 1), part: 'Bis', desain: false, bis: b }); g.dispose();
    }
    model.add(grupSaku); grupSaku.name = 'Saku';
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
  function jalurBis(Q) {                       // koordinat pita bis saku (mm): sepanjang tepi tutup & lebar pita, dihitung setelah ukurannya berubah
    if (Q.st) return Q.st; const { baris: nb, kolom: nk } = Q.bis, T = pustaka.bis.kolom_mm, kt = T.indexOf(8), P = Q.pos, s = new Float32Array(nb), st = new Float32Array(Q.n * 2), at = (i, e) => P[(i * nk + kt) * 3 + e];
    for (let i = 1; i < nb; i++) s[i] = s[i - 1] + Math.hypot(at(i, 0) - at(i - 1, 0), at(i, 1) - at(i - 1, 1));
    for (let i = 0; i < nb; i++) for (let c = 0; c < nk; c++) {
      const x = P[(i * nk + c) * 3], y = P[(i * nk + c) * 3 + 1]; let best = 1e9, v = s[i];
      for (let j = Math.max(0, i - 4); j < Math.min(nb - 1, i + 4); j++) { const ax = at(j, 0), ay = at(j, 1), dx = at(j + 1, 0) - ax, dy = at(j + 1, 1) - ay, l2 = dx * dx + dy * dy || 1e-12, t = jepit(((x - ax) * dx + (y - ay) * dy) / l2, 0, 1), d = Math.hypot(x - ax - t * dx, y - ay - t * dy); if (d < best - 1e-7) { best = d; v = s[j] + t * Math.sqrt(l2); } }
      st[(i * nk + c) * 2] = v * 1000; st[(i * nk + c) * 2 + 1] = T[c];
    }
    return (Q.st = st);
  }
  // garis jahitan saku disusun di satu bidang 150 x 150 cm sesuai ukuran tiap saku; disusun ulang hanya bila daftar atau ukurannya berubah
  function kotakRekat(e, R) {                 // cm di bingkai saku: tinggi pusat, setengah lebar & tinggi kotak, jarak pusat kotak dari tengah tutup (0 = satu kotak)
    const y = jenisSaku(e.jenis).tutup_y; if (e.kunci !== 'perekat' || !y || e.tutup === 'tanpa') return null; const a = R.titik(0, y[0])[1], T = R.titik(0, y[1])[1] - a, h = jepit((T - 2.15) / 2, 0.45, 1), w = Math.min(2, R.W / 2 - 1.9); return { v: a + 1.3 + h, w, h, s: R.W >= 15 ? R.W / 2 - 1.7 - w : 0 };
  }
  let sigUbin = '';
  function aturUbin(semua) {
    const U = [], ada = new Set(); for (const e of daftar) { const R = regang(e); for (const [n, s] of jenisSaku(e.jenis).bagian) { const u = pustaka.lembar[n], k = `${e.id}:${u}`; if (u == null || !syarat(e, s) || ada.has(k)) continue; ada.add(k); const [x0, x1, y0, y1] = pustaka.ubin[u].kotak, P = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(([a, b]) => R.titik(a, b)), X = P.map((p) => p[0]), Y = P.map((p) => p[1]), S0 = [Math.min(...X), Math.min(...Y)]; U.push({ k, u, R, S0, w: Math.max(...X) - S0[0] + 1.5, h: Math.max(...Y) - S0[1] + 1.5 }); } }
    const sig = U.map((t) => t.k + t.R.kunci).join(';');
    if (sig !== sigUbin || semua) {
      sigUbin = sig; const T = new Map(); let x = 0, y = 2.5, b = 0; garisSaku.D.fill(99); garisSaku.best.fill(1e9); U.sort((p, q) => q.h - p.h);
      for (const t of U) { if (x + t.w > S) { x = 0; y += b; b = 0; } if (y + t.h > S) { console.warn('rompi3d: terlalu banyak saku besar, sebagian jahitan tidak digambar'); break; } t.o = [x + 0.75 - t.S0[0], y + 0.75 - t.S0[1]]; x += t.w; b = Math.max(b, t.h); T.set(t.k, t.o); for (const g of pustaka.ubin[t.u].garis) { const L = new Array(g.length); for (let i = 0; i < g.length; i += 2) { const p = t.R.titik(g[i], g[i + 1]); L[i] = p[0] + t.o[0]; L[i + 1] = p[1] + t.o[1]; } tambahGaris(garisSaku, L); } }
      garisSaku.tex.needsUpdate = true; aturUbin.letak = T;
    }
    for (const w of wujud.values()) for (const m of w.jala) {
      const d = m.userData, o_ = d.ubin == null ? null : aturUbin.letak.get(`${d.saku}:${d.ubin}`), e = d.part === 'TutupSaku' ? daftar.find((q) => q.id === d.saku) : null, sg = `${d.regang.kunci}|${o_}|${e?.kunci}`; if (d.sigUbin === sg) continue; d.sigUbin = sg; const A = m.geometry.attributes.uv1;
      if (e) { const r = o_ && kotakRekat(e, d.regang), B = m.geometry.attributes.rekat, v = r ? [o_[0] * 10, (r.v + o_[1]) * 10, r.w * 10, r.h * 10 + 64 * Math.round(r.s * 40)] : [0, 0, 0, 0]; for (let i = 0; i < B.count; i++) B.array.set(v, 4 * i); B.needsUpdate = true; }
      if (d.part === 'Bis') { A.array.set(jalurBis(lembarRegang(m.name, d.regang))); A.needsUpdate = true; continue; } const q = lembarRegang(m.name, d.regang).lok;
      if (!o_) A.array.fill(0.5 / S); else for (let i = 0; i < q.length; i += 2) { A.array[i] = (q[i] * 100 + o_[0]) / S; A.array[i + 1] = (q[i + 1] * 100 + o_[1]) / S; } A.needsUpdate = true;
    }
  }
  let sigGaris = '[]';
  function terapkanSaku(semua = false) {
    for (const m of bahanSaku.values()) m.userData.dipakai = false; const pakai = new Set(), kotor = [], letakBaru = [];
    for (const e of daftar) sisiSisi(e).forEach((l, q) => {
      const kunci = `${e.id}${q ? 'c' : 'u'}`; pakai.add(kunci); letakBaru.push([e, l]); let w = wujud.get(kunci); const R = regang(e), lbr = jenisSaku(e.jenis).bagian.filter(([, s]) => syarat(e, s)).map(([n]) => n), sigL = lbr.join() + l.cermin, sigT = `${R.kunci},${l.pola},${l.x.toFixed(3)},${l.y.toFixed(3)},${l.th.toFixed(5)}`;
      if (w && w.sigL !== sigL) { lepasWujud(w); w = null; }
      if (!w) {
        w = { sigL, sigT: '', jala: [] }; wujud.set(kunci, w);
        for (const n of lbr) {
          const B = lembaran.get(n); if (!B) { console.warn('rompi3d: lembar saku tidak ada', n); continue; }
          const g = new THREE.BufferGeometry(), C = B.warna.slice(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(B.n * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(B.n * 3), 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(B.n * 2), 2));
          g.setAttribute('uv1', new THREE.BufferAttribute(new Float32Array(B.n * 2), 2)); g.setAttribute('color', new THREE.BufferAttribute(C, 4)); g.setIndex(l.cermin ? B.bal : B.idx); if (B.part !== 'Bis') { g.setAttribute('rekat', new THREE.BufferAttribute(new Float32Array(B.n * 4), 4)); g.setAttribute('sambung', new THREE.BufferAttribute(new Float32Array(B.n * 4), 4)); }
          const m = new THREE.Mesh(g, mats[B.part].luar); m.name = n; m.castShadow = m.receiveShadow = shadows; Object.assign(m.userData, { part: B.part, outer: B.desain, saku: e.id, cermin: !!q, ubin: B.ubin, regang: R }); w.jala.push(m); grupSaku.add(m); meshes.push(m);
        }
      }
      for (const m of w.jala) m.material = bahanUntuk(e, m.userData.part);
      if (semua || w.sigT !== sigT) { w.sigT = sigT; for (const m of w.jala) { m.userData.regang = R; tekuk(m, lembarRegang(m.name, R), l, aoTutup(e, m.name, R)); } kotor.push(kunci); }
    });
    for (const [k, w] of wujud) if (!pakai.has(k)) { lepasWujud(w); wujud.delete(k); kotor.push(k); }
    for (const [k, m] of bahanSaku) if (!m.userData.dipakai) { m.dispose(); bahanSaku.delete(k); }
    aturUbin(semua); aturSambung(); aturShaderPot();
    // jahitan kantong yang tembus ke badan (saku ritsleting, bobok, miring)
    const gr = garisDepan().concat(garisCelah(), garisMendatar(), garisBelahan(), letakBaru.flatMap(([e, l]) => regang(e).jahit.map((j) => j.flatMap(([u, v]) => [l.X(u / 100, v / 100), l.Y(u / 100, v / 100)])))), sg = kunciDepan() + (LD ? kerah.id + getTinggiKerah() : '') + sigCelah + sigPundak + JSON.stringify(gr.map((g) => [...g.slice(0, 6), g[g.length >> 2 << 1], g[(g.length >> 2 << 1) + 1], ...g.slice(-2)].map((v) => +v.toFixed(2))));
    if (sg !== sigGaris || semua) { sigGaris = sg; garisBadan.D.set(garisAsal.D); garisBadan.best.set(garisAsal.best); const td = tapakDepan(); if (td) { kosongkanGaris(td.kiri); if (td.kanan) kosongkanGaris(td.kanan); } for (const g of gr) tambahGaris(garisBadan, g); garisBadan.tex.needsUpdate = true; }
    periksaKupluk(); if (kotor.length) { gambarBayang(letakBaru); if (daftarPita.length || kanvasTutup) gambarTutup(letakBaru); relief.gen++; }      // peta penutup pita tetap diperbarui walau pitanya sedang dilepas
    if (fx.relief.length) updateDesign(); else requestRender();      // bordir timbul di atas saku ikut dibangun ulang
  }
  function gambarBayang(letakBaru) {           // bayangan sentuh di sekitar saku dan di bawah lidah bahu
      const x = bayangKanvas.getContext('2d'), k = bayangKanvas.width / S; x.shadowBlur = 0; x.globalAlpha = 1; x.fillStyle = '#000'; x.fillRect(0, 0, bayangKanvas.width, bayangKanvas.height);
      for (const [e, l] of letakBaru) { const [kuat, lebar] = jenisSaku(e.jenis).bayang; x.shadowColor = x.fillStyle = `rgb(${Math.round(255 * kuat)},0,0)`; x.shadowBlur = lebar * k * 2; x.beginPath(); tapak(e, l).forEach(([a, b], i) => (i ? x.lineTo(a * k, b * k) : x.moveTo(a * k, b * k))); x.closePath(); x.globalCompositeOperation = 'lighten'; x.fill(); x.globalCompositeOperation = 'source-over'; }
      if (lidah.on) { x.globalCompositeOperation = 'lighten'; x.shadowColor = x.fillStyle = 'rgb(130,0,0)'; x.shadowBlur = 0.35 * k * 2; for (const L of Object.values(kerah.lidah.bayang)) for (let i = 0; i < L.length; i += 2) { x.beginPath(); x.arc(L[i] * k, L[i + 1] * k, 0.42 * k, 0, 7); x.fill(); } x.globalCompositeOperation = 'source-over'; }
      bayangKupluk(x, k); bayangDepan(x, k); x.shadowBlur = 0; bayangTex.needsUpdate = true;
  }
  // saku yang menutupi titik badan ini: kursor di celah lipit saku mengenai badan di baliknya, tetapi tetap dihitung mengenai sakunya
  function sakuDi(pola, x, y) { for (const e of daftar) { const L = sisiSisi(e); for (let q = 0; q < L.length; q++) { if (L[q].pola !== pola) continue; const P = tapak(e, L[q]); let t = 0; for (let i = 0; i < P.length; i++) { const [a, b] = P[i], [c, d] = P[(i + 1) % P.length]; t += Math.sign((c - a) * (y - b) - (d - b) * (x - a)); } if (Math.abs(t) === P.length) return { id: e.id, cermin: !!q }; } } return null; }
  const letakSemua = () => daftar.flatMap((e) => sisiSisi(e).map((l) => [e, l]));
  const salin = (e) => ({ ...e, warna: e.warna && { ...e.warna }, sambungan: e.sambungan && Object.fromEntries(Object.entries(e.sambungan).map(([k, v]) => [k, { ...v }])) }), getSaku = () => daftar.map(salin);
  // seluruh susunan sekaligus; null = susunan awal rompi
  function setSaku(list) { daftar.length = 0; for (const e of list || info.saku.bawaan) daftar.push(rapikan({ ...e, id: e.id ?? ++nomorSaku })); nomorSaku = Math.max(nomorSaku, 0, ...daftar.map((e) => +e.id || 0)); asalBis.clear(); if (!list) sesuaikanSaku(); terapkanSaku(); return getSaku(); }
  // tanpa x, y: dicarikan tempat kosong (dada, tengah, bawah, punggung). Kembali id, atau null bila tidak ada tempat
  function tambahSaku(opt = {}) {
    const coba = (e, jauh) => { const p = cariTempat(e, jauh); if (!p) return null; Object.assign(e, p); daftar.push(e); terapkanSaku(); return e.id; }, id = ++nomorSaku;
    if (opt.x != null && opt.y != null) return coba(rapikan({ pola: 'depan_kiri', ...opt, id }), 30);
    for (const jauh of [1.6, 6]) for (const t of info.saku.tempat) for (const u of opt.ukuran ? [opt.ukuran] : [undefined, 'kecil']) { const h = coba(rapikan({ ...opt, id, pola: t.pola, x: t.x, y: t.y, ukuran: u }), jauh); if (h != null) return h; }
    return null;
  }
  // ganti jenis / sudut / tutup / kunci / arah / ukuran / lebar / tinggi / tinggiLuar / lipit / warna / sambungan / ikutPotongan / sisi ('kiri' | 'kanan' | 'keduanya'). lebar: null, tinggi: null = kembali ke ukuran normal; tinggiLuar: null = kedua sisinya sama tinggi lagi. warna: { saku: '#..' } menambah, { saku: null } atau null = ikut warna umum lagi.
  // sambungan: { saku: { letak, miring } } menambah juga; warna kedua dilepas dengan warna: { saku2: null }, warna ketiga dengan { saku3: null }.
  // Bila tidak muat di tempatnya, digeser ke tempat sah terdekat; lebar & tinggi berhenti di ukuran terbesar yang masih muat. false = tidak ada tempat (tidak diubah)
  function ubahSaku(id, opt = {}) {
    const e = daftar.find((d) => d.id === id); if (!e) return false; const { sisi, ...lain } = opt, b = { ...e, ...lain, id }, ganti = opt.jenis && opt.jenis !== e.jenis; if (opt.warna) b.warna = { ...e.warna, ...opt.warna }; if (opt.sambungan) b.sambungan = Object.fromEntries(Object.keys(SAMBUNG).filter((k) => e.sambungan?.[k] || opt.sambungan[k]).map((k) => [k, { ...e.sambungan?.[k], ...opt.sambungan[k] }]));
    if (ganti) { if (!opt.tutup) b.tutup = null; if (!opt.kunci) b.kunci = null; if (!opt.sudut) b.sudut = null; } if (ganti || opt.ukuran) { b.lebar = opt.lebar ?? null; b.tinggi = opt.tinggi ?? null; b.tinggiLuar = opt.tinggiLuar ?? null; }
    if (sisi === 'keduanya') b.pasangan = true;
    else if (sisi) { const s = kiriKanan(b), t = tengahPola('belakang'); b.pasangan = false; if (s === 'tengah') b.x = t + (sisi === 'kanan' ? 12 : -12); else if (s !== sisi) Object.assign(b, seberang(b)); }
    rapikan(b); if (Object.keys(opt).every((k) => ['warna', 'kunci', 'sambungan', 'ikutPotongan'].includes(k))) { Object.assign(e, b); terapkanSaku(); return true; }      // letaknya tidak berubah
    const bebas = !ganti && !sisi && !opt.ukuran && (opt.lebar != null || opt.tinggi != null || opt.tinggiLuar != null), ketat = bebas && adaBis() && denganBis(() => sah(e, tapakLain(e)));
    if (bebas) {                               // penggeser ukuran: tumbuh sampai mentok
      let p = cariTempat(b, 2.5, ketat);
      if (!p) { const [w0, h0, l0] = ukuranPakai(e), [w1, h1, l1] = ukuranPakai(b); let lo = 0, hi = 1, baik = null; for (let q = 0; q < 6; q++) { const t = 0.5 * (lo + hi), c = rapikan({ ...b, lebar: w0 + (w1 - w0) * t, tinggi: h0 + (h1 - h0) * t, tinggiLuar: l1 == null ? null : (l0 ?? h0) + (l1 - (l0 ?? h0)) * t }), z = cariTempat(c, 2.5, ketat); if (z) { baik = [c, z]; lo = t; } else hi = t; } if (!baik) return false; Object.assign(b, baik[0]); p = baik[1]; }
      Object.assign(e, b, p); terapkanSaku(); return true;
    }
    let p = cariTempat(b, 14); if (!p && opt.arah && b.arah !== 'tetap') { const [w0] = ukuranPakai(b), m = Math.max(10, jenisSaku(b.jenis).batas.lebar[0]); for (let w = Math.floor(w0) - 1; !p && w >= m; w--) { const c = rapikan({ ...b, lebar: w }); p = cariTempat(c, 14); if (p) Object.assign(b, c); } }      // arah ritsleting diganti: dipendekkan bila tidak ada ruang sepanjang itu
    if (!p && !opt.ukuran && jenisSaku(b.jenis).ukuran.kecil && b.ukuran === 'besar') { b.ukuran = 'kecil'; p = cariTempat(b, 14); } if (!p) return false;
    Object.assign(e, b, p); terapkanSaku(); return true;
  }
  // ukuran yang dipakai (cm): tinggi termasuk tutup; tampak = tinggi badan saku yang terlihat bila tanpa tutup; batas = [terkecil, terbesar] atau null bila tidak bisa diatur
  // sisiBeda = tinggi kedua sisinya boleh dibedakan; tinggiLuar = tinggi sisi luarnya (null = sama); sisiLuar = di mana sisi luar saku ini bila sakunya dilihat dari depan: 'kiri' | 'kanan'
  function ukuranSaku(id) {
    const e = daftar.find((d) => d.id === id); if (!e) return null; const j = jenisSaku(e.jenis), n = ukuranNormal(e), R = regang(e), kurang = e.tutup === 'tanpa' ? j.tanpa_kurang || 0 : 0;
    return { lebar: R.W, tinggi: R.H, tampak: Math.round((R.H - kurang) * 10) / 10, kurang, tutup: Math.round(R.T * 10) / 10, normal: { lebar: n.lebar_cm, tinggi: n.tinggi_cm }, khusus: e.lebar != null || e.tinggi != null || (e.tinggiLuar != null && e.tinggiLuar !== n.tinggi_cm), batas: j.batas, tinggiLuar: e.tinggiLuar, sisiBeda: !!j.sisi_beda, sisiLuar: letakkan(e).cermin ? 'kiri' : 'kanan' };
  }
  // pindahkan pusat saku; { cermin: true } = x, y milik sisi pasangannya. Kembali letak yang dipakai (tempat sah terdekat) atau null
  function geserSaku(id, { pola, x, y, cermin = false }) {
    if (id === 'ventilasi') return geserCelah({ pola, x, y }); if (cariPita(id)) return geserPita(id, { pola, x, y });
    const e = daftar.find((d) => d.id === id); if (!e) return null; const b = { ...e, pola: pola || e.pola, x, y };
    if (cermin && e.pasangan) Object.assign(b, seberang(b));
    const p = cariTempat(b, 8); if (!p) return null; Object.assign(e, { pola: b.pola }, p); terapkanSaku(); return salin(e);
  }
  function hapusSaku(id) { if (id === 'ventilasi') return setVentilasi({ jenis: 'tanpa' }); if (cariPita(id)) return hapusPita(id); const i = daftar.findIndex((d) => d.id === id); if (i < 0) return false; daftar.splice(i, 1); terapkanSaku(); return true; }
  // letak tiap sisi di kanvas: pusat, sudut (derajat, searah jarum jam di kanvas), tapak (cm)
  function letakSaku(id) { if (id === 'ventilasi') return letakCelah(); if (id === 'belahan') return letakBelahan(); if (id === 'depan') return letakDepan(); if (id === 'kupluk') return letakKupluk(); if (cariPita(id)) return letakPita(id); const e = daftar.find((d) => d.id === id); return e ? sisiSisi(e).map((l, q) => ({ pola: l.pola, x: l.x, y: l.y, sudut: (-l.dasar * 180) / Math.PI, cermin: !!q, tapak: tapak(e, l), ruang: ruang(e, l), ...sambunganKanvas(e, l) })) : []; }      // sambungan: { saku: [[x, y], [x, y]], saku3: …, tutup: … } = garis sambungan warnanya; ukur: { saku: [{ tepi, cm }, { tepi, cm }], … } = kedua ujungnya untuk penjahit; potongan: [{ kunci, warna, poly, lebarCm, tinggiCm }] = kain bagian yang berwarna lebih dari satu
  const kiriKanan = (l) => (l.pola === 'depan_kiri' ? 'kiri' : l.pola === 'depan_kanan' ? 'kanan' : l.x > tengahPola('belakang') + 1 ? 'kanan' : l.x < tengahPola('belakang') - 1 ? 'kiri' : 'tengah');
  // area cetak yang sedang tersedia: badan saku yang tampil + area badan yang tidak tertutup saku
  function getAreaCetak() {
    const T = daftar.flatMap((e) => sisiSisi(e).map((l) => ({ e, l, poly: tapak(e, l) }))), koma = (v) => String(Math.round(v * 2) / 2).replace('.', ',');
    const badan = (kerah.area_cetak || info.area_cetak).filter((z) => { const R = [[z.x_cm, z.y_cm], [z.x_cm + z.w_cm, z.y_cm], [z.x_cm + z.w_cm, z.y_cm + z.h_cm], [z.x_cm, z.y_cm + z.h_cm]]; return !T.some((t) => t.l.pola === z.pola && renggang(R, t.poly) < -0.6) && !(z.pola === 'belakang' && letakBelahan().some((b) => renggang(R, b.tapak) < -0.6)); });      // yang terpotong belahan juga tidak ditawarkan
    const pada = T.flatMap(({ e, l }) => {
      const a = regang(e).area; if (!a) return []; const u = [a[0][0], a[1][0]], v = [a[0][1], a[2][1]], w = u[1] - u[0], h = v[1] - v[0], cx = l.X((u[0] + u[1]) / 200, (v[0] + v[1]) / 200), cy = l.Y((u[0] + u[1]) / 200, (v[0] + v[1]) / 200); if (w < 5 || h < 3) return [];
      const daerah = l.pola === 'belakang' ? 'punggung' : l.y < 44 ? 'dada' : l.y < 52 ? 'tengah' : 'bawah';
      return [{ id: `saku_${e.id}${l.pola === 'belakang' ? kiriKanan(l) : l.pola}`, nama: `Di saku ${daerah} ${kiriKanan(l)} (${koma(w)}×${koma(h)} cm)`, pola: l.pola, saku: e.id, x_cm: cx - w / 2, y_cm: cy - h / 2, w_cm: w, h_cm: h, rot: Math.round((-l.th * 180) / Math.PI) }];
    });
    return [...badan, ...pada];
  }
  // --- reflektif di tepi: pita 3D sungguhan (tebal 1,2 mm) yang membungkus tepi kain ---
  const BIS = { jenis: info.bis.jenis, letak: info.bis.letak, lebarCm: { min: info.bis.lebar_cm[0], max: info.bis.lebar_cm[1], step: 0.25 }, lebarSakuCm: 0.8 };
  const bis = { jenis: 'tanpa', letak: { ...info.bis.bawaan.letak }, lebarCm: info.bis.bawaan.lebar_cm }, grupBis = new THREE.Group(); grupBis.name = 'Bis'; model.add(grupBis);
  async function muatTepi(k) { return { ...k.tepi, D: new Int16Array(await (await fetch(url(k.tepi.berkas))).arrayBuffer()) }; }
  let tepi = null, sigBis = '', jalurTinggi = null;      // jalurTinggi = jalur leher untuk tinggi kerah yang bukan bawaan { D, jalur, kunci }
  const kelompokTepi = (j) => j.letak || (j.id.startsWith('lengan') ? 'lengan' : j.id);      // jalur kerah kemeja & tepi depannya ikut pilihan 'leher'
  const BIS_H = 0.0012;                        // tebal pita (m)
  function bangunBis(paksa = false) {
    const hidup = bis.jenis !== 'tanpa' && tepi, sig = hidup ? [kerah.id, jalurTinggi?.kunci, kunciDepan(), lidah.on, belahan.on, bis.lebarCm, bis.letak.leher, bis.letak.lengan, bis.letak.bawah].join() : ''; if (sig === sigBis && !paksa) return; sigBis = sig; aturKancing(); periksaKupluk();
    for (const m of [...grupBis.children]) { grupBis.remove(m); m.geometry.dispose(); } if (!hidup) return;
    const K = tepi.kolom_cm.map((v) => v / 100), DL = tepi.dalam_cm.map((v) => v / 100), nk = K.length, ks = 1 / tepi.skala, TH = tepi.tebal_kain_cm / 100, H = BIS_H;
    // penampang dari tepi dalam pita ke tepi kain, membungkus ke sisi dalam: [jenis, t (m) atau sudut (derajat), tinggi (x H)]
    const penampang = (W) => { const X = [['l', W + 0.0002, 0.02], ['l', W, 0.5], ['l', W - 0.0003, 0.87], ['l', W - 0.0009, 1]]; for (let t = W - 0.0035; t > 0.0016; t -= 0.0028) X.push(['l', t, 1]); X.push(['l', 0.0007, 1]); for (const a of [70, 45, 20, -5, -30, -55, -80]) X.push(['b', a, 1]); X.push(['d', 0.002, 0.8], ['d', 0.0055, 0.8], ['d', 0.0095, 0.8], ['d', 0.0108, 0.5], ['d', 0.0112, 0.02]); return X; };
    for (const j of jalurAktif()) {
      if (!bis.letak[kelompokTepi(j)]) continue; const [kelimA, kelimB] = j.kelim || (j.id === 'leher' ? [1, 1] : [0, 0]);      // ujung jalur yang bertemu bis ujung bawah
      const W = Math.min(bis.lebarCm, j.lebar_maks_cm ?? 9) / 100, X = penampang(W), sempit = (i) => Math.min(1, j.batas_cm ? j.batas_cm[i] / 100 / W : 1, j.luwes ? (j.luwes.cm + (W * 100 - j.luwes.cm) * j.luwes.penuh[i]) / 100 / W : 1);      // kerah rendah: pitanya menyempit supaya muat di kain kerahnya (lebar_maks_cm = seluruh jalur, batas_cm = per titik)
      const ld = lidah.on ? kerah.lidah.naik[j.id] : null;      // bis lubang lengan naik di atas pangkal lidah bahu
      const ns = j.titik, st = tepi.per_titik, D = j.D, nx = X.length, B = new Float64Array(ns * nk * 3), I = new Float64Array(ns * DL.length * 3), ao = new Float32Array(ns * nk), rits = new Float32Array(ns);
      for (let i = 0; i < ns; i++) { let q = j.awal + i * st; rits[i] = D[q++] * ks; for (let k = 0; k < nk; k++) { for (let e = 0; e < 3; e++) B[(i * nk + k) * 3 + e] = D[q++] * ks; ao[i * nk + k] = D[q++] * ks; } for (let k = 0; k < DL.length * 3; k++) I[i * DL.length * 3 + k] = D[q++] * ks; }
      const tet = (i, d) => (j.tutup ? (i + d + ns) % ns : Math.max(0, Math.min(ns - 1, i + d))), V = (A, n) => [A[3 * n], A[3 * n + 1], A[3 * n + 2]], kurang = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], silang = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], satuan = (a) => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
      const N = new Float64Array(ns * nk * 3); let arah = 0;
      for (let i = 0; i < ns; i++) for (let k = 0; k < nk; k++) { const n = satuan(silang(kurang(V(B, tet(i, 1) * nk + k), V(B, tet(i, -1) * nk + k)), kurang(V(B, i * nk + Math.min(nk - 1, k + 1)), V(B, i * nk + Math.max(0, k - 1))))); if (k && Math.hypot(...n) < 0.5) for (let e = 0; e < 3; e++) n[e] = N[(i * nk + k - 1) * 3 + e]; N.set(n, (i * nk + k) * 3); if (!k) { const u = kurang(V(B, i * nk), V(I, i * DL.length)); arah += u[0] * n[0] + u[1] * n[1] + u[2] * n[2]; } }
      if (arah < 0) for (let i = 0; i < N.length; i++) N[i] = -N[i];
      if (j.siku) for (let k = 0; k < nk; k++) for (let i = 0; i < ns - 1; ) {      // di garis serong beberapa stasiun berbagi titik yang sama: arah permukaannya disamakan supaya tidak ada kerutan
        let b = i; const u = [0, 0, 0]; while (b < ns && Math.hypot(...kurang(V(B, b * nk + k), V(B, i * nk + k))) < 2e-5) { const n = V(N, b * nk + k); for (let e = 0; e < 3; e++) u[e] += n[e]; b++; }
        if (b - i > 1) { const n = satuan(u); for (let q = i; q < b; q++) N.set(n, (q * nk + k) * 3); } i = b;
      }
      const pos = new Float32Array((ns + (j.tutup ? 1 : 2)) * nx * 3), uv1 = new Float32Array((pos.length / 3) * 2), col = new Float32Array((pos.length / 3) * 4), nb = pos.length / 3 / nx; let s = 0; const kt = j.siku ? 1 : Math.min(nk - 1, Math.round((W / 2) / (K[1] - K[0])));      // siku: sudut kerah, lajurnya bertemu serong
      const ambil = (A, T, n0, t, w) => { let k = 0; while (k < T.length - 2 && T[k + 1] < t) k++; const f = Math.max(0, Math.min(1.2, (t - T[k]) / (T[k + 1] - T[k]))); return A[(n0 + k) * w[0] + w[1]] * (1 - f) + A[(n0 + k + 1) * w[0] + w[1]] * f; };
      const tulis = (r, i, s_, rata) => {
        const n0 = i * nk, d0 = i * DL.length, E0 = V(B, n0), Ei = V(I, d0), n_ = V(N, n0), O = satuan(kurang(E0, V(B, n0 + 2))), C = [0, 1, 2].map((e) => 0.5 * (E0[e] + Ei[e])), tk = j.tekan ? j.tekan[n0] : 1, rn = ((j.siku || j.ukur ? Math.hypot(...kurang(E0, Ei)) : TH) / 2 + H) * tk, ro = (0.0006 + 0.0004 * (1 - rits[i])) * tk;
        // tepi depan menumpang di atas bis ujung bawah
        const ujung = bis.letak.bawah ? Math.min(kelimA ? i : 1e4, kelimB ? ns - 1 - i : 1e4) * tepi.langkah_cm / 100 : 9, wt = j.tumpang && i < j.tumpang.dari.length ? Math.min(W, j.tumpang.cm / 100) + 0.004 - j.tumpang.dari[i] / 100 : 0, naik = Math.max(ujung < W + 0.004 ? H * Math.min(1, Math.max(0, (W + 0.004 - ujung) / 0.0025)) : 0, H * jepit(wt / 0.0025, 0, 1));      // tumpang: melintas di atas pita tepi depan selebar itu (cm)
        let tt = 0, lalu = null, henti = null; const sm = sempit(i);
        X.forEach(([jn, v0, h], c) => {
          const v = jn === 'l' ? v0 * sm : v0;
          let P; const q = (r * nx + c) * 3;
          if (jn === 'l') { P = [0, 1, 2].map((e) => ambil(B, K, n0, v, [3, e]) + ambil(N, K, n0, v, [3, e]) * ((H + naik) * h * (j.tekan ? ambil(j.tekan, K, n0, v, [1, 0]) : 1) + (ld ? ld[i] : 0) - (rata ? H + naik + TH * 0.7 : 0))); tt = W * sm - v; }
          else if (jn === 'b') { const a = (v * Math.PI) / 180; P = [0, 1, 2].map((e) => C[e] + n_[e] * (rn * Math.sin(a) + (a > 0 ? (naik + (ld ? ld[i] : 0)) * Math.sin(a) : 0)) + O[e] * ro * Math.cos(a)); if (rata) P = [0, 1, 2].map((e) => C[e]); }
          else { P = [0, 1, 2].map((e) => ambil(I, DL, d0, v, [3, e]) - n_[e] * H * h); if (rata) P = [0, 1, 2].map((e) => C[e]); }
          if (rits[i] > 0) { if (jn === 'b' && v >= -6) henti = P; else if (jn !== 'l') P = [0, 1, 2].map((e) => P[e] * (1 - rits[i]) + (henti[e] - n_[e] * 0.0012) * rits[i]); }      // di sisi ritsleting pita tidak dilipat ke dalam
          if (jn !== 'l' && lalu) tt += Math.hypot(...kurang(P, lalu)); lalu = P; pos.set(P, q); uv1[(r * nx + c) * 2] = s_ * 1000; uv1[(r * nx + c) * 2 + 1] = tt * 1000; col.set([jn === 'l' ? ambil(ao, K, n0, v, [1, 0]) : ao[n0], (W * sm * 1000) / 50, 0, 1], (r * nx + c) * 4);
        });
      };
      let r = 0; if (!j.tutup) tulis(r++, 0, 0, true);
      for (let i = 0; i < ns + (j.tutup ? 1 : 0); i++) { const a = i % ns; if (i) s += Math.hypot(...kurang(V(B, a * nk + kt), V(B, ((i - 1) % ns) * nk + kt))); tulis(r++, a, s, false); }
      if (!j.tutup) tulis(r++, ns - 1, s, true);
      const idx = []; for (let i = 0; i < nb - 1; i++) for (let c = 0; c < nx - 1; c++) { const a = i * nx + c, b = a + nx; idx.push(a, b, a + 1, b, b + 1, a + 1); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv1', new THREE.BufferAttribute(uv1, 2)); g.setAttribute('color', new THREE.BufferAttribute(col, 4)); g.setIndex(idx); g.computeVertexNormals();
      { const G = g.attributes.normal, t = ((ns >> 1) * nx + 4) * 3, u = V(N, (ns >> 1) * nk + 1); if (G.array[t] * u[0] + G.array[t + 1] * u[1] + G.array[t + 2] * u[2] < 0) { for (let i = 0; i < idx.length; i += 3) { const q = idx[i]; idx[i] = idx[i + 1]; idx[i + 1] = q; } g.setIndex(idx); g.computeVertexNormals(); } }
      if (j.siku) { const G = g.attributes.normal.array; for (let i = 0; i < ns; i++) X.forEach(([jn, v, h], c) => { if (jn !== 'l' || h < 1) return; const q = ((i + (j.tutup ? 0 : 1)) * nx + c) * 3, n = [0, 1, 2].map((e) => ambil(N, K, i * nk, v * sempit(i), [3, e])), l = Math.hypot(...n); if (l > 0.3) for (let e = 0; e < 3; e++) G[q + e] = n[e] / l; }); }      // garis serong: segitiga setipis rambut tidak ikut menentukan arah cahayanya
      if (j.tutup) { const G = g.attributes.normal; for (let c = 0; c < nx; c++) { const a = c * 3, b = ((nb - 1) * nx + c) * 3, u = satuan([0, 1, 2].map((e) => G.array[a + e] + G.array[b + e])); G.array.set(u, a); G.array.set(u, b); } }
      const m = new THREE.Mesh(g, mats.Bis.luar); m.name = `Bis_${j.id}`; m.castShadow = m.receiveShadow = shadows; m.raycast = () => {}; grupBis.add(m);
    }
  }
  const bisSaku = () => bis.jenis !== 'tanpa' && bis.letak.saku;
  // Semua kunci boleh sebagian: { jenis: 'tanpa' | 'reflektif', letak: { leher, lengan, bawah, saku }, lebarCm (1..3) }
  // Saku yang tertimpa bis digeser / dipersempit sedikit; { tunda: true } = lewati dulu (selagi penggeser lebar ditarik)
  function setBis(opt = {}) {
    if (opt.jenis in BIS.jenis) bis.jenis = opt.jenis; for (const k in BIS.letak) if (opt.letak && k in opt.letak) bis.letak[k] = !!opt.letak[k];
    if (Number.isFinite(+opt.lebarCm) && opt.lebarCm != null) bis.lebarCm = Math.round(THREE.MathUtils.clamp(+opt.lebarCm, BIS.lebarCm.min, BIS.lebarCm.max) * 4) / 4;
    bangunBis(); if (daftar.length && !opt.tunda) sesuaikanSaku(); bangunCelah(); terapkanSaku(); pitaIkutBis(); bangunPita(); requestRender(); return getBis();
  }
  const getBis = () => ({ ...bis, letak: { ...bis.letak }, lebarKerahCm: Math.min(bis.lebarCm, ...(jalurTinggi?.jalur.map((j) => j.lebar_maks_cm ?? 9) || [])) });      // lebarKerahCm = lebar di kerah tinggi yang direndahkan
  // bahan pita (nilon tenun bergaris melintang / kain reflektif / nilon bergaris reflektif / bis kain twill seperti badan rompi, dilipat dan dijahit di kedua sisi). pt = entri pita melintang, null = reflektif di tepi & tutup saku
  function matBis(pt = null) {
    const [eb, et] = pt ? tepiPita(pt) : [0, 0], uJenis = { value: pt ? { reflektif: 1, garis: 2, kain: 3 }[pt.bahan] || 0 : 1 }, uTepi = { value: new THREE.Vector2(eb * 10, et * 10) }, uNeon = { value: new THREE.Color(pt ? warnaTepi(pt.tepi.warna) : '#ff5a14') }, w2 = pt?.bahan === 'kain' && pt.warna2 ? new THREE.Color(pt.warna2) : null, uDua = { value: w2 ? new THREE.Vector4(w2.r, w2.g, w2.b, 1) : new THREE.Vector4(1, 1, 1, 0) };
    const m = new THREE.MeshStandardMaterial({ color: pt ? pt.warna : '#26272a', roughness: pt?.bahan === 'kain' ? 0.94 : 0.62, metalness: 0, vertexColors: true, side: THREE.DoubleSide }); m.name = pt ? 'Pita_Luar' : 'Bis_Luar'; if (pt) m.defines = { ...(m.defines || {}), ROMPI_PITA: '', USE_UV: '' };
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, { uDua, uBisJenis: uJenis, uTepi, uNeon, uTutup: shared.uTutup, uRefNight: shared.uRefNight, uGrainMap: shared.uGrainMap, uGrainRep: shared.uGrainRep, uGrain: shared.uGrain, uFiberFloor: shared.uFiberFloor, uKain: shared.uKain, uKainRata: shared.uKainRata, uDetailMap: shared.uDetailMap, uDetailRepeat: shared.uDetailRepeat });
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 uv1;\nvarying vec2 vPita;\n#ifdef ROMPI_PITA\nvarying vec2 vPola;\n#endif').replace('#include <begin_vertex>', '#include <begin_vertex>\n\tvPita = uv1;\n#ifdef ROMPI_PITA\n\tvPola = uv;\n#endif');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
#ifdef ROMPI_PITA
varying vec2 vPola; uniform sampler2D uTutup; uniform vec4 uDua;	// uTutup: daerah yang tertutup saku; uDua: warna kedua bis kain (a = 1: dipakai). vColor.b = mm dari sambungan dua warnanya, + = warna kedua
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
#endif
varying vec2 vPita; uniform float uBisJenis; uniform float uRefNight; uniform vec2 uTepi; uniform vec3 uNeon;	// uTepi: mm lebar tepi stabilo di bawah & atas pita. vPita: mm di sepanjang pita, mm dari tepi dalam pita; vColor.g = lebar pita / 50 mm
float kRef = 0.0, kNeon = 0.0;
float acakP( vec2 p ) { vec3 p3 = fract( vec3( p.xyx ) * 0.1031 ); p3 += dot( p3, p3.yzx + 33.33 ); return fract( ( p3.x + p3.y ) * p3.z ); }	// tanpa sin(): sin() dari angka besar di GPU iPad/HP hasilnya bergaris-garis
float neonDi( float t, float W, float e ) { return max( uTepi.x > 0.1 ? 1.0 - smoothstep( uTepi.x - e, uTepi.x + e, t ) : 0.0, uTepi.y > 0.1 ? smoothstep( W - uTepi.y - e, W - uTepi.y + e, t ) : 0.0 ); }
float refDi( float t, float W, float e ) { return uBisJenis > 2.5 ? 0.0 : uBisJenis > 1.5 ? 1.0 - smoothstep( 0.21 * W - e, 0.21 * W + e, abs( t - 0.5 * W ) ) : uBisJenis > 0.5 ? 1.0 - neonDi( t, W, e ) : 0.0; }
float benangP( vec2 q, float W ) {	// jahitan tindas: satu baris di tepi dalam, satu lagi di dekat tepi kain bila pitanya cukup lebar
	float e = min( abs( q.y - 1.7 ), W > ( uBisJenis > 2.5 ? 7.0 : 11.0 ) ? abs( q.y - ( W - ( uBisJenis > 2.5 ? 1.7 : 2.0 ) ) ) : 9.0 ); if ( uTepi.x > 4.0 ) e = min( e, abs( q.y - uTepi.x - 1.5 ) ); if ( uTepi.y > 4.0 ) e = min( e, abs( q.y - ( W - uTepi.y - 1.5 ) ) ); float ph = ( fract( q.x / 3.3 ) - 0.5 ) * 3.3; return length( vec2( max( abs( ph ) - 1.0, 0.0 ), e ) );
}
float twill( vec2 q ) { float a = ( q.x + q.y ) / 0.95, b = ( q.x - q.y ) / 0.52; return 0.5 + 0.5 * cos( 6.2831853 * a ) * ( 0.8 + 0.2 * cos( 6.2831853 * b ) ); }	// bis kain: alur twill menyerong
#ifdef ROMPI_PITA
float alurDrill() { return 1.0 - uKain; }
#else
float alurDrill() { return 1.0; }
#endif
float tinggiP( vec2 q, float W, float kr ) {	// tinggi (mm): rusuk tenun melintang 1,2 mm, benang lungsin kecil di atasnya, benang jahitan
	float h = 0.0; if ( uBisJenis > 2.5 ) { float dk = benangP( q, W ), s = q.x; h = 0.045 * alurDrill() * twill( q ) - 0.16 * exp( - dk * dk / 0.9 ) + 0.26 * sqrt( max( 1.0 - dk * dk / 0.13, 0.0 ) ) + 0.05 * sin( s / 1.9 + 1.7 * sin( s / 11.0 ) ) * exp( - dk * dk / 5.0 ); }	// kain sedikit mengerut di sepanjang jahitannya
	else { float rs = 0.5 + 0.5 * cos( 6.2831853 * q.x / 1.2 ), lg = cos( 6.2831853 * ( q.y / 0.62 + 0.5 * floor( q.x / 1.2 + 0.5 ) ) ), d = benangP( q, W );
	h = ( 1.0 - kr ) * ( 0.15 * rs * rs + 0.028 * lg * rs ) + kr * 0.012 * cos( 6.2831853 * ( q.x + q.y ) / 0.9 ) * cos( 6.2831853 * ( q.x - q.y ) / 0.9 ) - 0.10 * exp( - d * d / 0.5 ) + 0.24 * sqrt( max( 1.0 - d * d / 0.13, 0.0 ) ); }
	return h;
}`)
        .replace('#include <color_fragment>', `float pW = vColor.g * 50.0, pfj = max( length( dFdx( vPita ) ), length( dFdy( vPita ) ) ), pDekat = 1.0 - smoothstep( 0.30, 0.75, pfj ), pfw = max( fwidth( vPita.y ), 0.05 );	// turunan layar selalu dihitung di luar if (GPU iPad)
#ifdef ROMPI_PITA
	kTenun = texture2D( uDetailMap, ( vPita + vec2( 0.0, 1.4 ) ) * ( uDetailRepeat / 1500.0 ) );
	vec2 pJd = vec2( dFdx( vColor.b ), dFdy( vColor.b ) ); float pJs = clamp( 0.7 * length( pJd ), 0.05, 3.0 ), pJ = abs( vColor.b );
	if ( texture2D( uTutup, vPola ).r > 0.5 ) discard;	// tertutup saku
	diffuseColor.rgb = mix( diffuseColor.rgb, uDua.rgb, uDua.a * smoothstep( - pJs, pJs, vColor.b ) );
#endif
	{
		kRef = refDi( vPita.y, pW, pfw ); kNeon = uBisJenis > 0.5 && uBisJenis < 1.5 ? 1.0 - kRef : 0.0; float rs = 0.5 + 0.5 * cos( 6.2831853 * vPita.x / 1.2 ), d = benangP( vPita, pW ), bn = ( 1.0 - smoothstep( 0.30, 0.40 + 0.5 * pfj, d ) ) * pDekat;
		vec2 bp = floor( vPita * 4.0 ); vec3 perak = vec3( 0.50, 0.505, 0.51 ) * ( 0.93 + 0.14 * acakP( bp ) );
		vec3 kain = diffuseColor.rgb * ( uBisJenis > 2.5 ? mix( 1.0, mix( 0.97, mix( 0.90, 1.04, twill( vPita ) ), pDekat ), alurDrill() ) : mix( 0.86, mix( 0.62, 1.12, rs ), pDekat ) );
#ifdef ROMPI_PITA
		if ( uBisJenis > 2.5 ) {	// serat kain seperti di badan rompi, dari potongan kain lain (letak belangnya berbeda)
			vec4 g1 = texture2D( uGrainMap, vPola.yx * uGrainRep.x + vec2( 0.21, 0.43 ) ), g2 = texture2D( uGrainMap, vPola.yx * uGrainRep.y + vec2( 0.58, 0.16 ) ); kain = kain * ( 1.0 - uFiberFloor ) + uFiberFloor;
			kain *= 1.0 + uGrain * ( 1.6 - 1.1 * sqrt( dot( kain, vec3( 0.2126, 0.7152, 0.0722 ) ) ) ) * ( ( g1.r - 0.5 ) * 0.26 + ( g1.g - 0.5 ) * 0.10 + ( g2.r - 0.5 ) * 0.07 + ( g2.g - 0.5 ) * 0.02 );
			kain = mix( kain, kotakKain( kain, kTenun, uKainRata, smoothstep( 0.3, 1.2, pfj ) ), uKain );
		}
#endif
		kain = mix( kain, uNeon * mix( 0.92, mix( 0.86, 1.04, rs ), pDekat ), kNeon ); diffuseColor.rgb = mix( kain, perak, kRef );
		diffuseColor.rgb *= 1.0 - 0.25 * kNeon * smoothstep( 0.0, 0.5, kRef ) * pDekat;
		diffuseColor.rgb = mix( diffuseColor.rgb, mix( diffuseColor.rgb, vec3( dot( diffuseColor.rgb, vec3( 0.3333 ) ) ), uBisJenis > 2.5 ? 0.12 : 0.3 ) * mix( uBisJenis > 2.5 ? 1.35 : 1.7, 0.8, smoothstep( 0.02, 0.5, diffuseColor.g ) ) + 0.012, bn );
		diffuseColor.rgb *= 1.0 - 0.28 * ( 1.0 - smoothstep( 0.35, 0.85, d ) ) * ( 1.0 - bn ) * pDekat;
		diffuseColor.rgb *= mix( 1.0, vColor.r, 0.75 );
#ifdef ROMPI_PITA
		diffuseColor.rgb *= 1.0 - uDua.a * ( 1.0 - ( 1.0 - ( 0.46 * exp( - pJ * pJ / 0.10 ) + 0.10 * exp( - pJ * pJ / 1.4 ) ) * pDekat ) * ( 1.0 - 0.26 * ( 1.0 - pDekat ) * ( 1.0 - smoothstep( 0.35 + 0.4 * pfj, 0.5 + 0.9 * pfj, pJ ) ) * clamp( 1.1 / ( 0.4 + pfj ), 0.0, 1.0 ) ) );	// parit sambungan dua warna
#endif
	}`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n\troughnessFactor = mix( mix( 0.92, roughnessFactor, pDekat ), 0.5, kRef );      // dari jauh rusuk tenunnya melebur: kilapnya menyebar')
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
	vec3 pSx = dFdx( - vViewPosition ) * 1000.0, pSy = dFdy( - vViewPosition ) * 1000.0; vec2 pVx = dFdx( vPita ), pVy = dFdy( vPita );
	if ( pDekat > 0.01 ) {
		float e = 0.06, h0 = tinggiP( vPita, pW, kRef ); vec2 gr = clamp( vec2( tinggiP( vPita + vec2( e, 0.0 ), pW, kRef ) - h0, tinggiP( vPita + vec2( 0.0, e ), pW, kRef ) - h0 ) / e, -1.6, 1.6 ) * pDekat;
#ifdef ROMPI_PITA
		if ( uBisJenis > 2.5 ) { vec2 kt = kTenun.xy * 2.0 - 1.0; gr += vec2( - kt.x, kt.y ) * ( 0.5 * uKain / sqrt( max( 1.0 - dot( kt, kt ), 0.05 ) ) ); }	// anyaman ripstop
#endif
		vec3 sx = pSx, sy = pSy, r1 = cross( sy, normal ), r2 = cross( normal, sx ); float dt = dot( sx, r1 ) * faceDirection;
		vec2 dh = vec2( dot( gr, pVx ), dot( gr, pVy ) );
#ifdef ROMPI_PITA
		dh += pJd * ( uDua.a * 1.9 * vColor.b * exp( - pJ * pJ / 0.32 ) * pDekat );
#endif
		normal = normalize( abs( dt ) * normal - sign( dt ) * ( dh.x * r1 + dh.y * r2 ) );
	}`)
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
	reflectedLight.directDiffuse += kRef * vec3( 0.93, 0.95, 0.98 ) * pow( saturate( dot( normal, normalize( vViewPosition ) ) ), 3.0 ) * mix( 0.1, 2.6, uRefNight );
	reflectedLight.directDiffuse += kNeon * uNeon * mix( 0.32, 0.02, uRefNight );	// kain stabilo tampak menyala di siang hari`);
    };
    m.customProgramCacheKey = () => (pt ? 'rompi-pita' : 'rompi-bis'); return m;
  }
  mats.Bis = { luar: matBis(), dalam: null };

  // --- lidah bahu: lidah kain di kedua bahu (bentuknya dari Blender, mengikuti bahu); bagian warna 'LidahBahu' ---
  const lidah = { on: false }, grupLidah = new THREE.Group(); grupLidah.name = 'LidahBahu'; grupLidah.visible = false; model.add(grupLidah);
  function bangunLidah() {
    for (const m of [...grupLidah.children]) { grupLidah.remove(m); m.geometry.dispose(); const i = meshes.indexOf(m); if (i >= 0) meshes.splice(i, 1); }
    const kisi = (b, k, titik, tutupKolom) => { const g = new THREE.BufferGeometry(), idx = []; for (let i = 0; i < b - 1; i++) for (let c = 0; c < k - 1; c++) { const p = i * k + c, q = p + k; idx.push(p, q, p + 1, q, q + 1, p + 1); } g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(titik, (v) => v * 1e-5), 3)); g.setIndex(idx); g.computeVertexNormals(); const N = g.attributes.normal, P = g.attributes.position; let s = 0, M = [0, 0, 0]; for (let i = 0; i < P.count; i++) for (let e = 0; e < 3; e++) M[e] += P.getComponent(i, e) / P.count; for (let i = 0; i < P.count; i++) for (let e = 0; e < 3; e++) s += (P.getComponent(i, e) - M[e]) * N.getComponent(i, e);
      if (s < 0) { for (let i = 0; i < idx.length; i += 3) { const q = idx[i]; idx[i] = idx[i + 1]; idx[i + 1] = q; } g.setIndex(idx); g.computeVertexNormals(); }
      if (tutupKolom) { const G = g.attributes.normal; for (let i = 0; i < b; i++) { const p = i * k, q = p + k - 1, u = [0, 1, 2].map((e) => G.getComponent(p, e) + G.getComponent(q, e)), l = Math.hypot(...u) || 1; G.setXYZ(p, u[0] / l, u[1] / l, u[2] / l); G.setXYZ(q, u[0] / l, u[1] / l, u[2] / l); } } return g; };
    const pasangMesh = (g, part, nama) => { const m = new THREE.Mesh(g, mats[part].luar); m.name = nama; m.castShadow = m.receiveShadow = shadows; Object.assign(m.userData, { part, outer: true }); grupLidah.add(m); meshes.push(m); };
    for (const q of kerah.lidah.sisi) {
      const g = kisi(q.baris, q.kolom, q.titik, true), n = q.baris * q.kolom, C = new Float32Array(n * 4), T = new Float32Array(n * 2); for (let i = 0; i < n; i++) { C.set([q.ao[i] / 100, 0, 0, 1], 4 * i); T.set([0.05, 0], 2 * i); }
      g.setAttribute('uv', new THREE.BufferAttribute(Float32Array.from(q.uv), 2)); g.setAttribute('uv1', new THREE.BufferAttribute(T, 2)); g.setAttribute('color', new THREE.BufferAttribute(C, 4)); pasangMesh(g, 'LidahBahu', `LidahBahu_${q.id}`);
      const k = kisi(q.kancing.baris, q.kancing.kolom, q.kancing.titik, true), P = k.attributes.position, N = k.attributes.normal; let z = [0, 0, 0]; for (let c = 0; c < q.kancing.kolom; c++) z = z.map((v, e) => v + N.getComponent(c + q.kancing.kolom, e)); const l = Math.hypot(...z) || 1; for (let c = 0; c < q.kancing.kolom; c++) N.setXYZ(c, z[0] / l, z[1] / l, z[2] / l);
      k.setAttribute('color', new THREE.BufferAttribute(new Float32Array(P.count * 4).fill(1), 4)); pasangMesh(k, 'Kancing', `KancingBahu_${q.id}`);
    }
  }
  function setLidahBahu(on = true) { on = !!on; if (on === lidah.on) return on; lidah.on = grupLidah.visible = on; bangunBis(); gambarBayang(letakSemua()); if (kanvasTutup) gambarTutup(letakSemua()); requestRender(); return on; }
  const getLidahBahu = () => lidah.on;
  // --- ventilasi punggung: celah. Kain atas menumpang di kain bawah dan tepinya terangkat sedikit; puring jala di baliknya ---
  // Kain atas = salinan jala badan di daerah itu (kain dan desain menyambung mulus), digeser keluar sesuai angkat(); kain bawah = badan aslinya, diwarnai jala oleh shader.
  const CELAH = info.ventilasi, celah = { jenis: 'tanpa', ...JSON.parse(JSON.stringify(CELAH.bawaan)), warna: CELAH.warna }, grupCelah = new THREE.Group(); grupCelah.name = 'Celah'; model.add(grupCelah);
  let C_ = null, halangan = [];               // C_ = ukuran celah yang terpasang; halangan = daerah di punggung yang tidak boleh ditempati saku (celah ventilasi, belahan) dan kain tambahan di depan
  const halus = (t) => { t = jepit(t, 0, 1); return t * t * (3 - 2 * t); };
  const bentukLancip = (t) => Math.pow(jepit(1 - Math.sqrt(t * t + 0.0009) + 0.0004, 0, 1), 1.12);
  function jarakKe(pn, X, Y, k) {              // cm dari titik kanvas ke tepi kain k ('leher' | 'lengan' | 'bawah')
    siapkanJarakTepi(); const p = kerah.permukaan.panel[pn], u = jepit(X - p.x0, 0, p.nx - 1.001), v = jepit(Y - p.y0, 0, p.ny - 1.001), i = Math.floor(u), j = Math.floor(v), a = u - i, c = v - j, A = jarakTepi.T[pn][k], n = j * p.nx + i;
    return (A[n] * (1 - a) + A[n + 1] * a) * (1 - c) + (A[n + p.nx] * (1 - a) + A[n + p.nx + 1] * a) * c;
  }
  function jarakPola(pn, X, Y) {               // cm ke garis pola (positif = di dalam)
    const P = kerah.garis_pola[pn]; let m = 1e9, d = false;
    for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [ax, ay] = P[j], [bx, by] = P[i], ex = bx - ax, ey = by - ay, t = jepit(((X - ax) * ex + (Y - ay) * ey) / (ex * ex + ey * ey || 1), 0, 1); m = Math.min(m, Math.hypot(X - ax - t * ex, Y - ay - t * ey)); if (ay > Y !== by > Y && X < ax + ((Y - ay) * ex) / ey) d = !d; }
    return d ? m : -m;
  }
  // jala badan asli per titik kanvas: segitiga yang memuatnya dicari lewat kisi 1 cm
  let jalaBadan = null;
  function siapkanBadan() {
    if (jalaBadan?.kerah === kerah.id) return jalaBadan; const m = meshes.find((q) => q.userData.part === 'Badan' && q.userData.outer && !q.userData.celah && !q.userData.belahan && !q.userData.depan), g = m.geometry, ang = (a) => { const t = g.attributes[a], k = t.itemSize, A = new Float32Array(t.count * k); for (let i = 0; i < t.count; i++) for (let e = 0; e < k; e++) A[i * k + e] = t.getComponent(i, e); return A; };
    const pos = ang('position'), nrm = ang('normal'), uv = ang('uv'), uv1 = ang('uv1'), col = ang('color'), I = Uint32Array.from(g.index.array), nt = I.length / 3, N = Math.ceil(S), kotak = new Int16Array(nt * 4), isi_ = new Uint32Array(N * N + 1);
    for (let i = 0; i < uv.length; i++) uv[i] *= S;
    for (let t = 0; t < nt; t++) { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (let e = 0; e < 3; e++) { const q = I[3 * t + e] * 2; a = Math.min(a, uv[q]); c = Math.max(c, uv[q]); b = Math.min(b, uv[q + 1]); d = Math.max(d, uv[q + 1]); } kotak.set([jepit(Math.floor(a), 0, N - 1), jepit(Math.floor(b), 0, N - 1), jepit(Math.floor(c), 0, N - 1), jepit(Math.floor(d), 0, N - 1)], 4 * t); for (let y = kotak[4 * t + 1]; y <= kotak[4 * t + 3]; y++) for (let x = kotak[4 * t]; x <= kotak[4 * t + 2]; x++) isi_[y * N + x + 1]++; }
    for (let i = 0; i < N * N; i++) isi_[i + 1] += isi_[i]; const L = new Uint32Array(isi_[N * N]), w = isi_.slice(); for (let t = 0; t < nt; t++) for (let y = kotak[4 * t + 1]; y <= kotak[4 * t + 3]; y++) for (let x = kotak[4 * t]; x <= kotak[4 * t + 2]; x++) L[w[y * N + x]++] = t;
    return (jalaBadan = { kerah: kerah.id, geo: g, pos, nrm, uv, uv1, col, I, N, isi: isi_, L });
  }
  // titik kain (posisi badan yang tampil) di X, Y; k: 0-2 posisi, 3-5 normal halus, 6 AO, 7-12 arah kanan & atas pola (m per cm); bila k berisi 16 angka: 13-15 normal kain yang tampil
  function kainDi(pn, X, Y, k) {
    if (LD && pn !== 'belakang' && lapisAmbil(pn, X, Y, k)) { if (k.length > 13) k.set(k.subarray(3, 6), 13); return k; }
    permukaan.ambil(pn, X, Y, k); const nl = 1 / (Math.hypot(k[3], k[4], k[5]) || 1); k[3] *= nl; k[4] *= nl; k[5] *= nl;
    const B = siapkanBadan(), x = Math.floor(X), y = Math.floor(Y); if (k.length > 13) k.set(k.subarray(3, 6), 13); if (x < 0 || y < 0 || x >= B.N || y >= B.N) return k; let best = 0.004, d = null, w = null;
    for (let q = B.isi[y * B.N + x]; q < B.isi[y * B.N + x + 1]; q++) {
      const t = B.L[q] * 3, a = B.I[t] * 2, b = B.I[t + 1] * 2, c = B.I[t + 2] * 2, U = B.uv, x1 = U[b] - U[a], y1 = U[b + 1] - U[a + 1], x2 = U[c] - U[a], y2 = U[c + 1] - U[a + 1], D = x1 * y2 - x2 * y1; if (Math.abs(D) < 1e-9) continue;
      const px = X - U[a], py = Y - U[a + 1], l1 = (px * y2 - x2 * py) / D, l2 = (x1 * py - px * y1) / D, l0 = 1 - l1 - l2; if (l0 < -1e-3 || l1 < -1e-3 || l2 < -1e-3) continue;
      const P = [0, 1, 2].map((e) => B.pos[a * 1.5 + e] * l0 + B.pos[b * 1.5 + e] * l1 + B.pos[c * 1.5 + e] * l2), z = Math.hypot(P[0] - k[0], P[1] - k[1], P[2] - k[2]); if (z < best) { best = z; d = P; w = [a * 1.5, b * 1.5, c * 1.5, l0, l1, l2]; }
    }
    if (d) { k[0] = d[0]; k[1] = d[1]; k[2] = d[2]; if (k.length > 13) for (let e = 0; e < 3; e++) k[13 + e] = B.nrm[w[0] + e] * w[3] + B.nrm[w[1] + e] * w[4] + B.nrm[w[2] + e] * w[5]; } return k;
  }
  // s = cm di balik tepi kain atas (positif = tertutup kain atas), so = cm dari tepi kain seberang (celah tegak), e = cm dari ujung celah. Sama dengan celahDi() di shader
  function celahDi(x, y, C = C_) {
    if (C.k === 3) { const X = Math.abs(x - C.cx), q = jepit((y - C.yc) / C.hl, -1, 1); return [C.xs - C.gap * (1 - q * q) - X, X - C.xs, C.hl - Math.abs(y - C.yc)]; }
    const X = Math.abs(x - C.cx); return [C.y0 + C.D * bentukLancip(X / C.W) - y, 99, C.W - X];
  }
  function angkat(x, y, C = C_) {              // tinggi kain atas di atas kain bawah (m)
    if (!C) return 0; let [s, , e] = celahDi(x, y, C); if (e <= 0 || s < -0.4 || s >= C.H) return 0; s = Math.max(0, s); const p = (1 - s / C.H) * (1 - s / C.H);
    if (C.k === 3) { const q = (y - C.yc) / C.hl; return (C.Lm * halus(e / 0.6) + C.L * Math.pow(Math.max(0, 1 - q * q), 0.8)) * p; }
    if (C.utuh) { const t = (x - C.cx) / C.W; return (C.Lm * halus(e / 0.8) + C.L * halus(e / (5 + 1.3 * Math.max(0, C.W - 22))) * (0.86 + 0.24 * (1 - t * t) + 0.06 * Math.sin((x - C.cx) * 0.29 + 0.7))) * p; }      // 1 lubang: paling terangkat di tengah
    const d = x - C.cx, kunci = C.k === 1 ? 1 - 0.9 * Math.exp(-((d / 1.5) ** 2)) : 1 - 0.93 * Math.exp(-((d / 2.6) ** 2));
    return (C.Lm * halus(e / 0.8) + C.L * halus(e / (5 + 1.3 * Math.max(0, C.W - 22))) * kunci * (0.86 + 0.14 * Math.cos(d * 0.62 + 0.9))) * p;
  }
  const diKainCelah = (x, y) => { if (!C_ || x < 63) return false; const [s, , e] = celahDi(x, y); return e > 0 && s > 0 && s < C_.HZ; };
  // pita tegak di tepi bahu tidak bisa lebih ke luar lagi: celah tegaknya yang bergeser ke dalam memberi tempat (kecuali saku punggung menghalangi: celahKaku)
  let celahKaku = false;
  function beriTempatPita(v) {
    let xs = v.x; for (const b of daftarPita) if (b.arah === 'tegak' && b.sisi !== 'depan') { const p = pitaDiCelah(b, { xs, yc: v.y, hl: v.panjang / 2 }), t = (p.tepi ? p.x0 : p.xE) - p.sela; if (p.kena && (p.tepi || (p.luar && p.hi > p.xE + 0.02)) && t >= 6.5) xs = Math.min(xs, t); } return xs;
  }
  function celahIkutPita() {                  // dipanggil setiap kali pita berubah
    if (celah.jenis !== 'tegak' || !C_) return; celahKaku = false; let C = ukurCelah(); if (Math.abs(C.xs - C_.xs) < 1e-3) return; const pindah = []; halangan = kotakHalangan(C);
    for (const e of daftar) if (e.pola === 'belakang' && !sah(e, tapakLain(e))) { const p = cariTempat(e, 16); if (p) { pindah.push([e, e.x, e.y]); Object.assign(e, p); } else { for (const [q, x, y] of pindah) Object.assign(q, { x, y }); celahKaku = true; break; } }
    bangunCelah(); terapkanSaku();
  }
  function ukurCelah(jenis = celah.jenis, v = celah[jenis]) {
    if (jenis === 'tanpa' || !(jenis in CELAH.jenis)) return null; const cx = tengahPola('belakang');
    if (jenis === 'tegak') return { k: 3, cx, xs: celahKaku ? v.x : beriTempatPita(v), yc: v.y, hl: v.panjang / 2, gap: 0.75, H: 4.6, HZ: 4.6, L: 0.0058, Lm: 0.0010, bawah: 2.4, D: 0, W: 0, y0: 0, ujung: 0 };
    const D = jenis === 'lancip' ? CELAH.dalam_lancip_cm : 0, y = v.y; let W = 30; const jl = bis.jenis !== 'tanpa' && bis.letak.lengan ? bis.lebarCm + 0.3 : 1.35;
    for (const sg of [-1, 1]) { let x = 8; while (x < 30 && jarakPola('belakang', cx + sg * x, y) > 0.12 && jarakKe('belakang', cx + sg * x, y, 'lengan') > jl) x += 0.1; W = Math.min(W, x); }
    return { k: D ? 2 : 1, utuh: jenis === 'utuh', cx, y0: y, D, W, ujung: jl === 1.35 ? W - 0.15 : W + 0.35, H: 8, HZ: 8.5, L: 0.0076, Lm: 0.0013, bawah: 4, xs: 0, yc: 0, hl: 1, gap: 0 };
  }
  const kotakHalangan = (C) => kotakCelah(C).concat(kotakBelahan(), kotakDepan(), kotakKupluk()), kotakCelah = (C) => (!C ? [] : C.k === 3 ? [1, -1].map((g) => { const a = C.cx + g * (C.xs - 4.4), b = C.cx + g * (C.xs + 1.2), y0 = C.yc - C.hl - 0.6, y1 = C.yc + C.hl + 0.6; return { pola: 'belakang', poly: [[a, y0], [b, y0], [b, y1], [a, y1]] }; }) : [{ pola: 'belakang', poly: [[C.cx - C.W, C.y0 - 5], [C.cx + C.W, C.y0 - 5], [C.cx + C.W, C.y0 + 0.9], [C.cx + 1, C.y0 + C.D + 0.9], [C.cx - 1, C.y0 + C.D + 0.9], [C.cx - C.W, C.y0 + 0.9]] }]);
  function garisCelah() {                      // jahitan tindas di tepi celah (cm kanvas), digambar bersama garis jahitan badan; ujungnya masuk ke bawah pita reflektif di lubang lengan bila terpasang
    const C = C_, L = []; if (!C) return L; const B1 = 0.45, B2 = 1.25, baris = (f, a, b, n) => { const g = []; for (let i = 0; i <= n; i++) g.push(...f(a + ((b - a) * i) / n)); L.push(g); return g; };
    if (C.k === 3) for (const g of [1, -1]) {  // satu jahitan mengelilingi celah (ujungnya sekaligus mengunci) dan satu lagi di dekat tepi yang terangkat
      const tepi_ = (s) => (y) => { const q = jepit((y - C.yc) / C.hl, -1, 1); return [C.cx + g * (C.xs - C.gap * (1 - q * q) - s), y]; }, h = C.hl + 0.2, X = C.cx + g * (C.xs + 0.65);
      baris(tepi_(B1), C.yc - C.hl + 0.55, C.yc + C.hl - 0.55, 40); const u = baris(tepi_(B2), C.yc - h, C.yc + h, 44); u.push(X, C.yc + h, X, C.yc - h, u[0], u[1]);
    } else if (C.D || C.utuh) for (const s of [B1, B2]) baris((x) => [C.cx + x, C.y0 + C.D * bentukLancip(Math.abs(x) / C.W) - s], -C.ujung, C.ujung, 120);
    else for (const g of [-1, 1]) {            // di tengah punggung jahitan atas berbelok turun: tepinya terkunci di situ
      baris((x) => [C.cx + g * x, C.y0 - B1], C.ujung, 1.15, 40); baris((x) => [C.cx + g * x, C.y0 - B2], C.ujung, 0.4, 40).push(C.cx + g * 0.4, C.y0 - 0.12);
    }
    return L;
  }
  function lepasCelah() { for (const m of [...grupCelah.children]) { grupCelah.remove(m); relief.segitiga.delete(m.geometry); m.geometry.dispose(); const i = meshes.indexOf(m); if (i >= 0) meshes.splice(i, 1); } }
  let sigCelah = '';
  function bangunCelah(paksa = false) {
    const C = (C_ = ukurCelah()); aturPundak(C); halangan = kotakHalangan(C); const sig = JSON.stringify([C, kerah.id]); if (sig === sigCelah && !paksa) return; sigCelah = sig; lepasCelah(); relief.gen++;
    const u = shared; u.uCelah.value.set(C ? C.k : 0, C ? C.cx : 0, C ? (C.k === 3 ? C.xs : C.y0) : 0, C ? (C.k === 3 ? C.yc : C.W) : 1); if (!C) return;
    u.uCelah2.value.set(C.k === 3 ? C.gap : C.D, C.hl, C.bawah, C.HZ);
    const B = siapkanBadan(), n = B.pos.length / 3, dlm = new Uint8Array(n), nomor = new Int32Array(n).fill(-1), idx = [], asal = [], r = info.pola.belakang.rect_cm;
    for (let i = 0; i < n; i++) { const x = B.uv[2 * i], y = B.uv[2 * i + 1]; if (x < r[0] - 1 || x > r[0] + r[2] + 1 || y > r[1] + r[3] + 1) continue; const [s, , e] = celahDi(x, y, C); if (e > -0.6 && s > -0.6 && s < C.HZ + 0.6) dlm[i] = 1; }
    const ambilV = (i) => (nomor[i] >= 0 ? nomor[i] : (asal.push(i), (nomor[i] = asal.length - 1)));
    for (let t = 0; t < B.I.length; t += 3) { const a = B.I[t], b = B.I[t + 1], c = B.I[t + 2]; if (dlm[a] | dlm[b] | dlm[c]) idx.push(ambilV(a), ambilV(b), ambilV(c)); }
    const N = asal.length, P = new Float32Array(N * 3), Nr = new Float32Array(N * 3), U = new Float32Array(N * 2), U1 = new Float32Array(N * 2), W = new Float32Array(N * 4), k = new Float64Array(13);
    for (let j = 0; j < N; j++) {
      const i = asal[j], x = B.uv[2 * i], y = B.uv[2 * i + 1]; permukaan.ambil('belakang', x, y, k); const nl = 1 / (Math.hypot(k[3], k[4], k[5]) || 1), L = angkat(x, y, C), gx = (angkat(x + 0.15, y, C) - angkat(x - 0.15, y, C)) / 0.3, dy = celahDi(x, y, C)[0] > 0.2 ? 0.15 : 0, gy = (angkat(x, y - 0.3 + dy, C) - angkat(x, y + dy, C)) / 0.3;      // per cm ke kanan / ke atas
      const tx = gx / (k[7] * k[7] + k[8] * k[8] + k[9] * k[9]), ty = gy / (k[10] * k[10] + k[11] * k[11] + k[12] * k[12]); let l = 0; const v = [0, 0, 0];
      for (let e = 0; e < 3; e++) { const nh = k[3 + e] * nl; P[3 * j + e] = B.pos[3 * i + e] + nh * L; v[e] = B.nrm[3 * i + e] - k[7 + e] * tx - k[10 + e] * ty; l += v[e] * v[e]; } l = 1 / (Math.sqrt(l) || 1); for (let e = 0; e < 3; e++) Nr[3 * j + e] = v[e] * l;
      U[2 * j] = x / S; U[2 * j + 1] = y / S; U1[2 * j] = B.uv1[2 * i]; U1[2 * j + 1] = B.uv1[2 * i + 1]; W[4 * j] = B.col[4 * i]; W[4 * j + 1] = 1; W[4 * j + 3] = 2;
    }
    const g = new THREE.BufferGeometry(); for (const [a, A, s] of [['position', P, 3], ['normal', Nr, 3], ['uv', U, 2], ['uv1', U1, 2], ['color', W, 4]]) g.setAttribute(a, new THREE.BufferAttribute(A, s)); g.setIndex(idx);
    const m = new THREE.Mesh(g, mats.Badan.luar); m.name = 'Celah_kain'; m.receiveShadow = shadows; m.castShadow = false; Object.assign(m.userData, { part: 'Badan', outer: true, celah: true, prio: 1.5 }); grupCelah.add(m); meshes.push(m);
    // bayangan celah dijatuhkan oleh pinggirnya saja: jala kain atas melewati tepi celah selebar satu segitiga (dipotong di shader), bayangannya akan bergerigi
    if (C.k === 3) for (const sg of [1, -1]) { pinggir(C, (t) => [C.cx + sg * (C.xs - C.gap * (1 - t * t)), C.yc + t * C.hl], [-sg, 0], C.hl, false); pinggir(C, (t) => [C.cx + sg * C.xs, C.yc + t * C.hl], [sg, 0], C.hl, true); }
    else pinggir(C, (t) => [C.cx + t * C.W, C.y0 + C.D * bentukLancip(Math.abs(t))], [0, -1], C.W, false);
  }
  // pinggir kain yang dilipat: mulai 3 mm di bawah kain atas (supaya tidak ada celah tembus di tepinya), membulat dari muka atas ke sisi dalam (tebal 1,9 mm); seberang = lipatan rendah di kain seberang celah tegak
  function pinggir(C, tepiDi, arah, setengah, seberang_) {
    const X = seberang_ ? [[-0.42, -0.0014], [-0.2, -0.0010], [-0.09, -0.0003], [-0.04, 0.0003], [0.0, 0.0007], [0.05, 0.0010], [0.12, 0.00115], [0.3, 0.0011], [0.48, 0.0008], [0.62, 0.0005], [0.76, 0.0007], [0.95, 0.0006], [1.15, 0.0003], [1.35, 0.00004]] : [[0.3, -0.0002], [0.12, -0.00012], [0.02, -0.00003], [-0.03, -0.0001], [-0.068, -0.00035], [-0.09, -0.0008], [-0.09, -0.0012], [-0.065, -0.0016], [-0.02, -0.00185], [0.05, -0.0019], [0.4, -0.0019], [0.9, -0.0018], [1.6, -0.0016], [2.4, -0.0012], [3.4, -0.0008]];
    const ns = Math.max(24, Math.round((2 * setengah) / 0.3)) + 1, nk = X.length, P = new Float32Array(ns * nk * 3), U = new Float32Array(ns * nk * 2), W = new Float32Array(ns * nk * 4), A = new Float32Array(ns * nk * 2).fill(seberang_ ? 0.05 : 0.5 / S), k = new Float64Array(13), idx = [], N0 = new Float32Array(ns * 3);
    for (let i = 0; i < ns; i++) {
      const t = -1 + (2 * i) / (ns - 1), [x0, y0] = tepiDi(t), f = halus(((1 - Math.abs(t)) * setengah) / 0.7);
      X.forEach(([s, dh], c) => {
        const x = x0 + arah[0] * s, y = y0 + arah[1] * s; kainDi('belakang', x, y, k);
        const L = seberang_ ? 0 : s > 0 ? angkat(x, y, C) : angkat(x0 + arah[0] * 0.001, y0 + arah[1] * 0.001, C), h = seberang_ ? dh * f : L + dh * Math.min(1, (L - 0.00005) / 0.0021), q = (i * nk + c) * 3; for (let e = 0; e < 3; e++) P[q + e] = k[e] + k[3 + e] * h;
        U[(i * nk + c) * 2] = x / S; U[(i * nk + c) * 2 + 1] = y / S; W.set([k[6] * (seberang_ ? 1 : c < 7 ? 1 : 0.62), 1, 0, 1], (i * nk + c) * 4); if (seberang_) W[(i * nk + c) * 4 + 3] = 3;      // 3 = ikut bahan badan (jahitan & desain), tanpa puring jala
      });
    }
    for (let i = 0; i < ns - 1; i++) for (let c = 0; c < nk - 1; c++) { const a = i * nk + c, b = a + nk; idx.push(a, b, a + 1, b, b + 1, a + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.BufferAttribute(U, 2)); g.setAttribute('uv1', new THREE.BufferAttribute(A, 2)); g.setAttribute('color', new THREE.BufferAttribute(W, 4)); g.setIndex(idx); g.computeVertexNormals();
    if (!seberang_) g.setAttribute('rekat', new THREE.BufferAttribute(new Float32Array(ns * nk * 4), 4));      // shader saku: tanpa jahitan perekat
    { const G = g.attributes.normal.array, i = ns >> 1, c = seberang_ ? 7 : 3, [x, y] = tepiDi(0); permukaan.ambil('belakang', x, y, k); const q = (i * nk + c) * 3; if (G[q] * k[3] + G[q + 1] * k[4] + G[q + 2] * k[5] < 0) { for (let t = 0; t < idx.length; t += 3) { const z = idx[t]; idx[t] = idx[t + 1]; idx[t + 1] = z; } g.setIndex(idx); g.computeVertexNormals(); } }
    const m = new THREE.Mesh(g, seberang_ ? mats.Badan.luar : mats.Ventilasi.luar); m.name = seberang_ ? 'Celah_seberang' : 'Celah_pinggir'; m.castShadow = m.receiveShadow = shadows; m.raycast = () => {}; Object.assign(m.userData, { part: 'Ventilasi', outer: false }); grupCelah.add(m); meshes.push(m);
  }
  // letak yang boleh: utuh, lurus & lancip = tinggi tepi; tegak = jarak dari tengah, pusat, panjang (digeser ke tempat sah terdekat)
  function sahTegak(v) { const cx = tengahPola('belakang'), h = v.panjang / 2; if (v.x < 6.5) return false; for (let i = 0; i <= 12; i++) { const y = v.y - h + (2 * h * i) / 12; if (jarakPola('belakang', cx + v.x + 1, y) < 0.8 || jarakKe('belakang', cx + v.x + 1, y, 'lengan') < 2.2) return false; } return v.y - h > 11 && v.y + h < 70; }
  function rapikanCelah(jenis, v) {
    const b = CELAH.batas; if (jenis !== 'tegak') return { y: jepit(+v.y, b[jenis][0], b[jenis][1]) };
    const w = { x: Math.abs(+v.x), y: +v.y, panjang: jepit(+v.panjang, b.panjang[0], b.panjang[1]) }; if (sahTegak(w)) return w;
    for (let r = 0.4; r < 16; r += 0.4) for (let i = 0; i < 24; i++) { const a = (Math.PI * i) / 12, z = { ...w, x: w.x + r * Math.cos(a), y: w.y + r * Math.sin(a) }; if (sahTegak(z)) return z; } return null;
  }
  // { jenis: 'tanpa' | 'utuh' (mendatar, 1 lubang dari ujung ke ujung) | 'lurus' (mendatar, dikunci di tengah: 2 lubang) | 'lancip' | 'tegak', utuh: { y }, lurus: { y }, lancip: { y }, tegak: { x (cm dari tengah punggung), y, panjang }, warna (puring jala) }. false = tidak ada tempat (tertutup saku punggung)
  function setVentilasi(opt = {}) {
    if (opt === false || opt === true) opt = { jenis: opt ? 'lurus' : 'tanpa' }; const lama = JSON.parse(JSON.stringify(celah)); if (opt.jenis in CELAH.jenis) celah.jenis = opt.jenis; if (opt.warna) { celah.warna = opt.warna; shared.uCelahWarna.value.set(celah.warna); }
    const kembar = { utuh: 'lurus', lurus: 'utuh' }[celah.jenis]; if (kembar === lama.jenis) celah[celah.jenis].y = lama[kembar].y;      // 1 lubang <-> 2 lubang: tingginya tetap
    for (const k of ['utuh', 'lurus', 'lancip', 'tegak']) if (opt[k]) { const v = rapikanCelah(k, { ...celah[k], ...opt[k] }); if (v) celah[k] = v; }
    celahKaku = false; halangan = kotakHalangan(ukurCelah()); const pindah = []; let muat = true;
    for (const e of daftar) if (e.pola === 'belakang' && !sah(e, tapakLain(e))) { const p = cariTempat(e, 16); if (p) { pindah.push([e, e.x, e.y]); Object.assign(e, p); } else { muat = false; break; } }
    if (!muat) { for (const [e, x, y] of pindah) Object.assign(e, { x, y }); Object.assign(celah, lama, { warna: celah.warna }); }
    bangunCelah(); terapkanSaku(); bangunPita(); requestRender(); return muat;
  }
  // masuk = berapa cm celah tegak bergeser ke dalam dari letak yang diminta, memberi tempat pita di tepi bahu
  const getVentilasi = () => ({ ...JSON.parse(JSON.stringify(celah)), masuk: C_ && C_.k === 3 ? Math.round((celah.tegak.x - C_.xs) * 10) / 10 : 0 });
  function ventDi(x, y) { if (!C_ || panelAt(x, y) !== 'belakang') return null; const [s, so, e] = celahDi(x, y); return e > -0.3 && (C_.k === 3 ? s < 1.8 && so < 1.1 : s > -0.9 && s < 2.4) ? { saku: 'ventilasi', cermin: C_.k === 3 && x < C_.cx } : null; }
  function letakCelah() {                      // seperti letakSaku(): untuk garis bantu dan seretan
    const C = C_; if (!C) return []; const L = [];
    if (C.k === 3) for (const g of [1, -1]) { const a = C.cx + g * (C.xs - 1.9), b = C.cx + g * (C.xs + 1), y0 = C.yc - C.hl - 0.4, y1 = C.yc + C.hl + 0.4, P = [[a, y0], [b, y0], [b, y1], [a, y1]]; L.push({ pola: 'belakang', x: C.cx + g * C.xs, y: C.yc, sudut: 0, cermin: g < 0, polos: true, tapak: P, ruang: P }); }
    else { const n = 40, P = []; for (let i = 0; i <= n; i++) { const t = -1 + (2 * i) / n; P.push([C.cx + t * C.W, C.y0 + C.D * bentukLancip(Math.abs(t)) + 0.7]); } for (let i = n; i >= 0; i--) { const t = -1 + (2 * i) / n; P.push([C.cx + t * C.W, C.y0 + C.D * bentukLancip(Math.abs(t)) - 2]); } L.push({ pola: 'belakang', x: C.cx, y: C.y0, sudut: 0, cermin: false, polos: true, tapak: P, ruang: P }); }
    return L;
  }
  function geserCelah({ pola, x, y }) { if (!C_ || (pola && pola !== 'belakang')) return null; const j = celah.jenis; return setVentilasi({ [j]: j === 'tegak' ? { x: Math.abs(x - C_.cx), y } : { y } }) ? getVentilasi() : null; }
  // --- belahan V terbalik di tengah bawah punggung: pilihan berbayar, bawaannya tidak dipakai ---
  // Modelnya sendiri polos. Saat dinyalakan: kain di dalam bukaan mundur 3 mm (kain lapisan bawah), kedua tepi bukaan diberi lipatan kain, jahitan tindas mengelilinginya,
  // lalu pita, reflektif di ujung bawah dan saku punggung menyesuaikan. Semua dihitung dari ukuran di rompi.json (belahan), jadi sama untuk semua kerah.
  const belahan = { on: false }, grupBelahan = new THREE.Group(); grupBelahan.name = 'Belahan'; model.add(grupBelahan);
  // cm kanvas: cx = tengah punggung, y0 = puncak bukaan, y1 = ujung bawah kain, atas = ujung atas lipatannya, e1 = setengah bukaan di ujung bawah, s = setengah bukaan per cm turun
  const BL = (() => { const b = info.belahan, r = info.pola.belakang.rect_cm, y1 = r[1] + r[3], y0 = y1 - b.puncak_cm; return { cx: info.pola.belakang.garis_tengah_x_cm, y0, y1, atas: y1 - b.panjang_cm, e1: b.lebar_cm / 2, s: b.lebar_cm / 2 / (y1 - y0), dalam: b.dalam_cm / 100, jahit: b.jahitan_cm }; })();
  const bukaan = (y) => (belahan.on && y > BL.y0 ? (y - BL.y0) * BL.s : 0);      // setengah bukaan (cm) di tinggi y
  // penampang lipatan: [cm dari tepi bukaan ke luar, tinggi di atas kain (mm)]. Mulai dari bawah lipatan di dalam bukaan, naik di tepinya, membulat, turun sedikit di jahitan tindas, lalu menyatu dengan kain
  const LIPAT = [[0.3, -3.6], [0.03, -3.6], [0, -2.5], [0, -0.75], [0.01, -0.3], [0.032, 0.02], [0.065, 0.2], [0.11, 0.3], [0.18, 0.34], [0.3, 0.33], [0.45, 0.29], [0.57, 0.22], [0.65, 0.17], [0.73, 0.2], [0.88, 0.24], [1.02, 0.2], [1.16, 0.12], [1.3, 0.02], [1.42, -0.1], [1.55, -0.32]], RATA = 7;
  const lekukB = (x, y) => (y <= BL.y0 ? 0 : (1 - halus((Math.abs(x - BL.cx) - (y - BL.y0) * BL.s + 0.05) / 0.3)) * halus((y - BL.y0) / 2));      // 0..1: seberapa mundur kain di titik ini
  const redupB = (x, y) => { const q = x - BL.cx, e = (y - BL.y0) * BL.s, D = 100 * BL.dalam * halus((y - BL.y0) / 2) + 0.04, f = (d) => Math.max(0, d) / Math.hypot(Math.max(0, d), D), a = 0.5 * (f(e + q) + f(e - q)); return a / (1 - 0.72 * (1 - a)); };      // cahaya yang masuk ke dalam bukaan: gelap di dekat tepi lipatan dan di puncaknya
  function lipatanDi(x, y) {                   // tinggi lipatan di atas kain (m): pita dan reflektif lewat di atasnya
    if (!belahan.on || y < BL.atas) return 0; const f = Math.max(LIPAT[RATA][0], Math.abs(x - BL.cx) - bukaan(y)); let i = RATA; while (i < LIPAT.length - 1 && f > LIPAT[i + 1]?.[0]) i++; if (i >= LIPAT.length - 1) return 0;
    const [a, h] = LIPAT[i], [c, g] = LIPAT[i + 1]; return Math.max(0, h + ((g - h) * (f - a)) / (c - a)) * 1e-3 * halus((y - BL.atas) / 2);
  }
  let asliB = [], jalurBelahan = null;         // asliB = titik kain yang dimundurkan (untuk dikembalikan); jalurBelahan = jalur tepi bawah selagi belahan dipakai { D, jalur }
  function kembalikanBadan() { for (const { g, I, A } of asliB) { const { position: P, normal: N, color: W } = g.attributes; I.forEach((i, q) => { q *= 7; P.setXYZ(i, A[q], A[q + 1], A[q + 2]); N.setXYZ(i, A[q + 3], A[q + 4], A[q + 5]); W.setX(i, A[q + 6]); }); P.needsUpdate = N.needsUpdate = W.needsUpdate = true; } asliB = []; }
  function mundurkanBadan() {
    const k = new Float64Array(13), t = 0.04, a0 = (BL.cx - BL.e1 - 0.4) / S, a1 = (BL.cx + BL.e1 + 0.4) / S, b0 = BL.y0 / S; asliB = [];
    isi.traverse((m) => {
      if (!m.isMesh || !['Badan', 'Furing'].includes(m.userData.part)) return; const g = m.geometry, { uv: U, position: P, normal: N, color: W } = g.attributes, I = [], A = [];
      for (let i = 0; i < U.count; i++) {
        const u = U.getX(i); if (u < a0 || u > a1) continue; const v = U.getY(i); if (v <= b0) continue; const x = u * S, y = v * S, f = lekukB(x, y); if (f < 1e-3) continue;
        permukaan.ambil('belakang', x, y, k); const nl = 1 / (Math.hypot(k[3], k[4], k[5]) || 1), n = [k[3] * nl, k[4] * nl, k[5] * nl], p = [P.getX(i), P.getY(i), P.getZ(i)], q = [N.getX(i), N.getY(i), N.getZ(i)], c = q[0] * n[0] + q[1] * n[1] + q[2] * n[2], sg = Math.abs(c) < 0.5 ? 0 : Math.sign(c), D = BL.dalam;
        const tx = (sg * D * (lekukB(x + t, y) - lekukB(x - t, y))) / (2 * t * (k[7] * k[7] + k[8] * k[8] + k[9] * k[9])), ty = (sg * D * (lekukB(x, y - t) - lekukB(x, y + t))) / (2 * t * (k[10] * k[10] + k[11] * k[11] + k[12] * k[12]));      // lereng lekukannya: arah cahaya ikut berubah
        const w = q.map((d, e) => d + tx * k[7 + e] + ty * k[10 + e]), l = 1 / (Math.hypot(...w) || 1); I.push(i); A.push(...p, ...q, W.getX(i));
        P.setXYZ(i, p[0] - n[0] * D * f, p[1] - n[1] * D * f, p[2] - n[2] * D * f); N.setXYZ(i, w[0] * l, w[1] * l, w[2] * l); if (sg > 0) W.setX(i, W.getX(i) * (1 - f + f * redupB(x, y)));
      }
      if (I.length) { P.needsUpdate = N.needsUpdate = W.needsUpdate = true; asliB.push({ g, I, A }); }
    });
  }
  function lipatan(sg) {                       // satu sisi lipatan; sg = 1 kanan kanvas, -1 kiri
    const Y = [], nk = LIPAT.length; for (let y = BL.atas; y < BL.y1 - 0.35; y += 0.25) Y.push([y, 0, 0]); for (const [t, d] of [[0.25, 0], [0.12, 0], [0.06, 0.03], [0.025, 0.1], [0.004, 0.22]]) Y.push([BL.y1 - t, 0, d]); Y.push([BL.y1 - 0.004, 0.0002, 0.5], [BL.y1 - 0.004, 0.0003, 0.95], [BL.y1 - 0.004, 0.0003, 9]);      // [tinggi kanvas, melewati ujung kain (m), turun (mm)]: ujung bawahnya membulat lalu menutup
    const nb = Y.length, n = nb * nk, P = new Float32Array(n * 3), U = new Float32Array(n * 2), U1 = new Float32Array(n * 2), W = new Float32Array(n * 4), K = new Float32Array(n * 3), idx = [], k = new Float64Array(16);
    Y.forEach(([y, lewat, turun], r) => {
      const f = halus((y - BL.atas) / 2), dasar = -(1000 * BL.dalam * halus((y - BL.y0) / 2) + 0.6), e = y > BL.y0 ? (y - BL.y0) * BL.s : 0;
      LIPAT.forEach(([d, h], c) => {
        const x = BL.cx + sg * (e + d), xu = BL.cx + sg * (e + (c < 2 ? 0 : d)), i = r * nk + c; kainDi('belakang', x, y, k); const tl = 1 / (Math.hypot(k[10], k[11], k[12]) || 1); let z = h > 0 ? h * f - 0.35 * (1 - f) : h - 0.35 * (1 - f); z = Math.max(dasar, z - turun); if (turun > 5) z = Math.max(dasar, Math.min(z, d < 0.25 ? -2.6 : -0.5)); const lw = lewat * (1 - halus((d - 0.1) / 0.3));      // penutup bawahnya rata dengan ujung kain; di tepi bukaan setebal kainnya
        for (let q = 0; q < 3; q++) { P[3 * i + q] = k[q] + k[3 + q] * z * 1e-3 - k[10 + q] * tl * lw; K[3 * i + q] = k[13 + q]; }
        U.set([xu / S, y / S], 2 * i); U1.set([0.05, 0], 2 * i); W.set([k[6] * (c < 3 ? 0.62 : c < 4 ? 0.8 : 1), 1, 1, 1], 4 * i);
      });
    });
    for (let r = 0; r < nb - 1; r++) for (let c = 0; c < nk - 1; c++) { const a = r * nk + c, b = a + nk; idx.push(a, b, a + 1, b, b + 1, a + 1); }
    const g = new THREE.BufferGeometry(); for (const [a, A, s] of [['position', P, 3], ['uv', U, 2], ['uv1', U1, 2], ['color', W, 4]]) g.setAttribute(a, new THREE.BufferAttribute(A, s)); g.setIndex(idx); g.computeVertexNormals();
    { const G = g.attributes.normal.array, i = ((nb >> 1) * nk + RATA + 1) * 3; if (G[i] * K[i] + G[i + 1] * K[i + 1] + G[i + 2] * K[i + 2] < 0) { for (let q = 0; q < idx.length; q += 3) { const z = idx[q]; idx[q] = idx[q + 1]; idx[q + 1] = z; } g.setIndex(idx); g.computeVertexNormals(); } }
    const N = g.attributes.normal; Y.forEach(([y, , turun], r) => LIPAT.forEach(([d], c) => {      // di pinggir luar & ujung atas arah cahayanya sama dengan kain di bawahnya: sambungannya tidak terlihat
      if (c < RATA || turun) return; const i = r * nk + c, w = Math.max(halus((d - 0.85) / 0.4), 1 - halus((y - BL.atas - 0.3) / 1.2)); if (!w) return; const v = [0, 1, 2].map((q) => N.getComponent(i, q) * (1 - w) + K[3 * i + q] * w), l = 1 / (Math.hypot(...v) || 1); N.setXYZ(i, v[0] * l, v[1] * l, v[2] * l);
    }));
    const m = new THREE.Mesh(g, mats.Badan.luar); m.name = `Belahan_${sg > 0 ? 'kanan' : 'kiri'}`; m.castShadow = false; m.receiveShadow = shadows; Object.assign(m.userData, { part: 'Badan', outer: true, belahan: true }); grupBelahan.add(m); meshes.push(m);
  }
  // jalur tepi bawah (reflektif) selagi belahan dipakai: kain kiri sampai tepi bukaan, kain di dalam bukaan, tepi bukaan sampai kain kanan. Di dekat bukaan lajurnya condong mengikuti tepinya
  function jalurKelim() {
    const j = tepi.jalur.find((q) => q.id === 'bawah'), st = tepi.per_titik, sk = tepi.skala, L = BL.e1 + 4.2, kolom = tepi.kolom_cm, dlm = tepi.dalam_cm, k = new Float64Array(13), TK = tepi.tebal_kain_cm / 100;
    const asli = (i) => Array.from(tepi.D.subarray(j.awal + i * st, j.awal + (i + 1) * st)), dekat = (r) => r[3] < 0 && (Math.abs(r[1]) * 100) / sk < L;
    const satu = (u, dalam) => {               // u = cm dari tengah punggung di ujung bawah
      const r = new Array(st).fill(0), w = dalam ? Math.abs(u) / BL.e1 : jepit(1 - (Math.abs(u) - BL.e1) / (L - BL.e1), 0, 1), X = (t) => BL.cx + u - Math.sign(u) * BL.s * t * w, isi_ = (t, o_, tinggi) => { const y = BL.y1 - t, x = X(t); kainDi('belakang', x, y, k); const h = tinggi(x, y); for (let e = 0; e < 3; e++) r[o_ + e] = (k[e] + k[3 + e] * h) * sk; return [x, y]; };
      kolom.forEach((t, c) => { const [x, y] = isi_(Math.max(t, 0.004), 1 + 4 * c, dalam ? () => -BL.dalam : lipatanDi); r[4 + 4 * c] = k[6] * (dalam ? redupB(x, y) : 1) * sk; });
      dlm.forEach((t, c) => isi_(Math.max(t, 0.06), 1 + 4 * kolom.length + 3 * c, () => (dalam ? -BL.dalam : 0) - TK)); return r;
    };
    const R = Array.from({ length: j.titik }, (_, i) => asli(i)), i0 = R.findIndex(dekat), i1 = R.length - 1 - [...R].reverse().findIndex(dekat), sampai = BL.e1 - 0.03, U = [sampai, BL.e1 + 0.06, BL.e1 + 0.2]; for (let i = 1; i <= 7; i++) U.push(BL.e1 + 0.2 + ((L - 0.3 - BL.e1 - 0.2) * i) / 7);
    const A = [...R.slice(0, i0), ...U.slice().reverse().map((u) => satu(-u, false))], T = [-0.12, 0.02, 0.2, 0.5, 0.8].map((v) => v - BL.e1).concat(0, [0.8, 0.5, 0.2, 0.02, -0.12].map((v) => BL.e1 - v)).map((u) => satu(u, true)), B = [...U.map((u) => satu(u, false)), ...R.slice(i1 + 1)];
    let awal = 0; const D = new Float64Array((A.length + T.length + B.length) * st), jalur = [['bawah_kiri', A], ['bawah_tengah', T], ['bawah_kanan', B]].map(([id, Q]) => { Q.forEach((r, i) => D.set(r, awal + i * st)); const q = { id, letak: 'bawah', awal, titik: Q.length, tutup: false, kelim: [0, 0] }; awal += Q.length * st; return q; }); return { D, jalur };
  }
  // jahitan tindas mengelilingi belahan (cm kanvas), digambar bersama garis jahitan badan
  const garisBelahan = () => {
    if (!belahan.on) return []; const { cx, y0, y1, atas, e1, s, jahit: d } = BL, t = 0.35, g = [cx - (e1 - s * t) - d, y1 - t, cx - d, y0, cx - d, atas - t, cx + d, atas - t, cx + d, y0, cx + (e1 - s * t) + d, y1 - t], kaki = 10 * (Math.hypot(e1 - s * t, y1 - t - y0) + y0 - atas + t);
    g.awal = 3.3 * Math.ceil(kaki / 3.3) - kaki; return [g];      // lubang jarum tepat di kedua sudut atasnya
  };
  const kotakBelahan = () => { const { cx, y1, atas, e1, jahit: d } = BL; return belahan.on ? [{ pola: 'belakang', poly: [[cx - d - 0.35, atas - 0.6], [cx + d + 0.35, atas - 0.6], [cx + e1 + d + 0.35, y1 + 1], [cx - e1 - d - 0.35, y1 + 1]] }] : []; };      // daerah yang tidak boleh ditempati saku
  const letakBelahan = () => (belahan.on ? [{ pola: 'belakang', x: BL.cx, y: 0.5 * (BL.y0 + BL.y1), sudut: 0, cermin: false, polos: true, tapak: [[BL.cx, BL.y0], [BL.cx + BL.e1, BL.y1], [BL.cx - BL.e1, BL.y1]], ruang: kotakBelahan()[0].poly }] : []);
  function bangunBelahan() {                   // dipanggil saat dinyalakan / dimatikan dan setiap kali kerah diganti (model baru)
    for (const m of [...grupBelahan.children]) { grupBelahan.remove(m); relief.segitiga.delete(m.geometry); m.geometry.dispose(); const i = meshes.indexOf(m); if (i >= 0) meshes.splice(i, 1); }
    kembalikanBadan(); jalurBelahan = null; relief.gen++; shared.uBelah.value.set(BL.cx, BL.y0, BL.s, belahan.on ? 1 : 0); if (!belahan.on) return;
    siapkanBadan(); mundurkanBadan(); lipatan(1); lipatan(-1); jalurBelahan = jalurKelim();      // siapkanBadan() dulu: pita dan ventilasi memakai bentuk kain sebelum dimundurkan
  }
  const asalBelahan = new Map();               // saku yang digeser karena belahan: kembali ke tempatnya saat belahan dilepas
  // true = terpasang / terlepas sesuai permintaan; false = tidak ada tempat untuk saku punggung yang harus digeser (tidak diubah)
  function setBelahan(on = true) {
    on = !!on; if (on === belahan.on) return true; belahan.on = on; halangan = kotakHalangan(ukurCelah()); const pindah = [];
    if (on) for (const e of daftar) { if (e.pola !== 'belakang' || sah(e, tapakLain(e))) continue; const p = cariTempat(e, 16); if (!p) { for (const [q, x, y] of pindah) Object.assign(q, { x, y }); belahan.on = false; halangan = kotakHalangan(ukurCelah()); return false; } pindah.push([e, e.x, e.y]); Object.assign(e, p); }
    if (!on) for (const e of daftar) { const a = asalBelahan.get(e.id); if (a && Math.hypot(a.x1 - e.x, a.y1 - e.y) < 1e-6 && sah({ ...e, x: a.x, y: a.y }, tapakLain(e))) Object.assign(e, { x: a.x, y: a.y }); }
    asalBelahan.clear(); for (const [e, x, y] of pindah) asalBelahan.set(e.id, { x, y, x1: e.x, y1: e.y }); bangunBelahan(); bangunBis(true); terapkanSaku(); bangunPita(); requestRender(); return true;
  }
  const getBelahan = () => belahan.on;
  // --- bagian depan: ritsleting (bawaan) atau kancing, dan kain penutup dari sisi kiri pemakai ---
  // Modelnya sendiri selalu berritsleting di tengah: kedua tepi kain depan berjarak 1,2 cm. Pilihan lain dipasang di atasnya saat dipakai:
  //   kancing      = lidah kancing dari kain kiri menumpang di kain kanan, kancingnya tepat di garis tengah; ritsletingnya dilepas
  //   kain penutup = kain tambahan yang lebih lebar dari sisi kiri, menutupi ritsleting atau kancing
  // Koordinat depan: s = cm dari garis tengah (+ = sisi kiri pemakai), Y = tinggi kanvas (cm). Kain tambahannya memakai kanvas pola depan kiri yang diteruskan melewati tepinya,
  // jadi desain, garis dua warna, pita dan jahitan menyambung. Di atas lingkar leher (kerah tinggi) Y terus mengecil: cm dari pangkal kerah.
  const DEPAN = info.depan, depan = { ...DEPAN.bawaan, warna: null }, grupDepan = new THREE.Group(); grupDepan.name = 'Depan'; model.add(grupDepan);
  const DT = 0.6, DCK = tengahPola('depan_kiri'), DCN = tengahPola('depan_kanan');      // DT = setengah celah ritsleting; garis tengah pola kiri & kanan
  let LD = null;                               // ukuran & bentuk kain tambahan yang terpasang; null = depan biasa
  const polaAsli = new Map(), polaDasar = (k = kerah) => { if (!polaAsli.has(k.id)) polaAsli.set(k.id, k.garis_pola); return polaAsli.get(k.id); };      // garis pola tanpa kain tambahan
  const nilai = (T, x) => { const n = T.length; let i = 0; while (i < n - 2 && x > T[i + 1][0]) i++; const a = T[i], b = T[i + 1], t = (x - a[0]) / (b[0] - a[0] || 1); return a[1] + (b[1] - a[1]) * jepit(t, 0, 1); };      // tabel [x, y] naik menurut x
  // bentuk tepi depan, leher dan ujung bawah di pola depan kiri
  function ukurTepiDepan() {
    const P = polaDasar().depan_kiri, n = P.length, at = (i) => P[((i % n) + n) % n]; let i0 = -1; P.forEach(([x, y], i) => { if (x - DCK < 0.75 && (i0 < 0 || y > P[i0][1])) i0 = i; });
    const ar = at(i0 - 1)[0] - DCK < 1 && at(i0 - 1)[1] < at(i0)[1] ? -1 : 1, D = []; let i = i0;
    for (;; i += ar) { const a = at(i), b = at(i + ar); D.push([a[1], a[0] - DCK]); if (a[1] < at(i0)[1] - 10 && Math.abs(b[0] - a[0]) > 0.08 * Math.abs(b[1] - a[1])) break; }
    const yu = at(i)[1], du = at(i)[0] - DCK, L = [], H = []; for (let q = i; at(q)[0] - DCK < 7 && L.length < 40; q += ar) L.push([at(q)[0] - DCK - du + DT, at(q)[1]]); for (let q = i0; at(q)[0] - DCK < 7; q -= ar) H.push([at(q)[0] - at(i0)[0] + DT, at(q)[1]]);
    D.reverse(); const lancip = Math.abs(L[1][1] - L[0][1]) > Math.abs(L[1][0] - L[0][0]), Lb = lancip ? L.map(([a, b]) => [b, a]).reverse() : null, k = lancip ? 0 : (L[0][1] - L[1][1]) / (L[1][0] - L[0][0]) / (2 * DT);
    return {
      at, i0, iu: i, ar, n, yu, yh: at(i0)[1], lancip, d: (Y) => nilai(D, Y),      // yu = ujung atas tepi depan yang lurus, yh = ujung bawah, d = cm tepi depan dari garis tengah pola
      sn: lancip ? (Y) => (Y >= yu ? DT : nilai(Lb, Y)) : () => DT,      // leher V: s tepi leher di tinggi Y
      yn: (s) => (Math.abs(s) >= DT ? nilai(L, Math.abs(s)) : yu + (kerah.punya_kerah ? 0 : Math.max(0, k) * (DT * DT - s * s))), yb: (s) => (Math.abs(s) >= DT ? nilai(H, Math.abs(s)) : at(i0)[1]),      // tepi leher / lingkar leher & ujung bawah di s
      XL: (s, Y) => DCK + nilai(D, Y) + s - DT, XR: (s, Y) => DCN - nilai(D, Y) + s + DT,
    };
  }
  // kain kerah tinggi di dekat tengah depan: kisi x (0,2 cm) kali tinggi (0,25 cm) -> kedalaman kain terluar
  function kainKerahDepan(yCincin) {
    const nx = 63, x0 = -6.2, dx = 0.2, ny = 28, dy = 0.25, Z = new Float32Array(nx * ny).fill(NaN), puncak = new Float32Array(nx), m4 = new THREE.Matrix4(), v = new THREE.Vector3(); model.updateWorldMatrix(true, true);
    for (const m of meshes) {
      if (m.userData.part !== 'Kerah' || !tampil(m)) continue; m4.copy(model.matrixWorld).invert().multiply(m.matrixWorld); const P = m.geometry.attributes.position, I = m.geometry.index, n = P.count, A = new Float32Array(n * 3); for (let i = 0; i < n; i++) v.fromBufferAttribute(P, i).applyMatrix4(m4).toArray(A, 3 * i);
      for (let t = 0; t < I.count; t += 3) {
        const a = I.getX(t) * 3, b = I.getX(t + 1) * 3, c = I.getX(t + 2) * 3; if (A[a + 2] < 0.02 || Math.abs(A[a]) > 0.068) continue; const px = [A[a], A[b], A[c]].map((q) => (q * 100 - x0) / dx), py = [A[a + 1], A[b + 1], A[c + 1]].map((q) => ((q - yCincin) * 100) / dy), D = (px[1] - px[0]) * (py[2] - py[0]) - (px[2] - px[0]) * (py[1] - py[0]);
        for (const [q, w] of [[0, 1], [1, 2], [2, 0]]) for (let i = Math.max(0, Math.ceil(Math.min(px[q], px[w]))); i <= Math.min(nx - 1, Math.floor(Math.max(px[q], px[w]))); i++) puncak[i] = Math.max(puncak[i], dy * (py[q] + ((py[w] - py[q]) * (i - px[q])) / (px[w] - px[q] || 1)));
        if (Math.abs(D) < 1e-9) continue;
        for (let j = Math.max(0, Math.ceil(Math.min(...py))); j <= Math.min(ny - 1, Math.floor(Math.max(...py))); j++) for (let i = Math.max(0, Math.ceil(Math.min(...px))); i <= Math.min(nx - 1, Math.floor(Math.max(...px))); i++) {
          const l1 = ((i - px[0]) * (py[2] - py[0]) - (px[2] - px[0]) * (j - py[0])) / D, l2 = ((px[1] - px[0]) * (j - py[0]) - (i - px[0]) * (py[1] - py[0])) / D; if (l1 < -1e-4 || l2 < -1e-4 || l1 + l2 > 1.0001) continue; const z = A[a + 2] * (1 - l1 - l2) + A[b + 2] * l1 + A[c + 2] * l2, q = j * nx + i; if (!(Z[q] >= z)) Z[q] = z;
        }
      }
    }
    const c = (nx - 1) / 2, T = []; for (let i = 7; i <= c; i++) T.push([i * dx, 0.5 * (puncak[c + i] + puncak[c - i])]);      // tinggi tepi atas kerah (cm dari pangkalnya) mulai 1,4 cm dari tengah: di dalamnya sudut kerah membulat
    const lr = (T[4][1] - T[0][1]) / (T[4][0] - T[0][0]);
    return { z: (s, q) => { const u = jepit((s - x0) / dx, 0, nx - 1.001), w = jepit(q / dy, 0, ny - 1.001), i = Math.floor(u), j = Math.floor(w), a = u - i, b = w - j, g = (p, r) => Z[(j + r) * nx + i + p]; return (g(0, 0) * (1 - a) + g(1, 0) * a) * (1 - b) + (g(0, 1) * (1 - a) + g(1, 1) * a) * b; }, atas: (s) => { const q = Math.abs(s); return q >= T[0][0] ? nilai(T, q) : T[0][1] - (lr * (T[0][0] ** 2 - q * q)) / (2 * T[0][0]); } };
  }
  // permukaan tempat kain tambahan berbaring: kain kedua sisi, celah di tengahnya dijembatani, lembah di antaranya dilunakkan, lalu dihaluskan di sepanjang badan
  function alasDepan(E, s0, s1, yAtas, KT) {
    const DS = 0.2, SM = 6, NS = 2 * Math.round(SM / DS) + 1, S_ = (j) => (j - (NS - 1) / 2) * DS, Y = [], baris = [], k = new Float64Array(16), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], sat = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };
    for (let y = E.yh - 0.12; y > yAtas + 0.3; y -= 0.5) Y.push(y); Y.push(yAtas + 0.12); const nBadan = Y.length; if (KT) for (let q = 0.35; q < KT.atas(4.4); q += 0.5) Y.push(E.yu - q);
    const teruskan = (r, j) => { const a = baris[r - 1]?.kain[j], b = baris[r - 2]?.kain[j]; if (!a || !b) return null; const t = (Y[r - 1] - Y[r]) / (Y[r - 2] - Y[r - 1]), q = a.map((v, e) => (e < 3 ? v + (v - b[e]) * t : v)); q.tiru = true; return q; };      // di atas tepi kain: permukaannya diteruskan lurus
    Y.forEach((y, r) => {
      const p = new Array(NS).fill(null), sc = E.sn(y) + 0.07;
      for (let j = 0; j < NS; j++) {
        const s = S_(j); if (Math.abs(s) < sc - 1e-6) continue;
        if (r < nBadan) { if (y < E.yn(s) + 0.04 && !E.lancip) { p[j] = teruskan(r, j); continue; } const pn = s > 0 ? 'depan_kiri' : 'depan_kanan'; kainDi(pn, s > 0 ? E.XL(s, y) : E.XR(s, y), Math.min(y, E.yb(s) - 0.1), k); p[j] = [k[0], k[1], k[2], k[6], k[3], k[4], k[5]]; }
        else { const q = E.yu - y, z = KT.z(s, q); p[j] = z === z ? [s / 100, KT.y0 + q / 100, z, 0.97, 0, 0, 1] : teruskan(r, j); }
      }
      let U = [0, 0, 0], N = [0, 0, 0], jo = 0; for (let j = (NS + 1) / 2; j < NS; j++) { const a = p[j], b = p[NS - 1 - j]; if (!a || !b) continue; if (!jo) jo = j; for (let e = 0; e < 3; e++) { U[e] += a[e] - b[e]; if (S_(j) < 2.6) N[e] += a[4 + e] + b[4 + e]; } }
      U = sat(U); const nu = dot(N, U); N = sat(N.map((v, e) => v - nu * U[e])); const T = [N[1] * U[2] - N[2] * U[1], N[2] * U[0] - N[0] * U[2], N[0] * U[1] - N[1] * U[0]], O = [0, 1, 2].map((e) => 0.5 * (p[jo][e] + p[NS - 1 - jo][e]));
      const L = p.map((q) => { if (!q) return null; const d = [q[0] - O[0], q[1] - O[1], q[2] - O[2]]; return [dot(d, U), dot(d, N), dot(d, T), q[3]]; }), ada = L.map((q, j) => (q ? j : -1)).filter((j) => j >= 0), Q = L.map((q, j) => { if (q) return q.slice(); let a = ada.filter((i) => i < j).pop() ?? ada[0], b = ada.find((i) => i > j) ?? ada[ada.length - 1]; if (a === b) return L[a].slice(); const t = (j - a) / (b - a); return L[a].map((v, e) => v + (L[b][e] - v) * t); });
      // selubung atas penampangnya di selebar kain tambahan
      const j0 = Math.max(0, Math.floor((s0 - 0.3 + SM) / DS)), j1 = Math.min(NS - 1, Math.ceil((s1 + 0.3 + SM) / DS)), H = []; for (let j = j0; j <= j1; j++) { const c = Q[j]; while (H.length > 1 && (H[H.length - 1][1] - H[H.length - 2][1]) * (c[0] - H[H.length - 2][0]) <= (c[1] - H[H.length - 2][1]) * (H[H.length - 1][0] - H[H.length - 2][0])) H.pop(); H.push(c); }
      const sel = (x) => { let i = 0; while (i < H.length - 2 && x > H[i + 1][0]) i++; const a = H[i], b = H[i + 1]; return a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0] || 1); }, B = Q.map((q, j) => (j < j0 || j > j1 ? q[1] : q[1] + 0.62 * halus((s1 - 0.1 - S_(j)) / 0.8) * halus((S_(j) - s0 + 0.5) / 0.6) * Math.max(0, sel(q[0]) - q[1])));
      const B2 = B.map((_, j) => { const l = halus((s1 + 0.1 - S_(j)) / 0.6); if (!l) return Q[j][1]; let w = 0, v = 0; for (let t = -5; t <= 5; t++) { const i = jepit(j + t, 0, NS - 1), g = Math.exp(-0.5 * ((t * DS) / 0.34) ** 2); w += g; v += g * B[i]; } return Q[j][1] * (1 - l) + (v / w) * l; });
      baris.push({ y, N, kain: p, P: Q.map((q, j) => [0, 1, 2].map((e) => O[e] + U[e] * q[0] + N[e] * B2[j] + T[e] * q[2])), ao: Q.map((q) => q[3]) });
    });
    // dihaluskan di sepanjang badan (regresi garis lurus berbobot: ujung-ujungnya tidak menyusut), lalu dinaikkan di tempat kainnya masih lebih tinggi
    const nr = baris.length, halusBaris = (A, sg) => A.map((R, r) => R.map((_, j) => { const l = halus((s1 - S_(j)) / 0.8); if (!l) return A[r][j]; let w = 0, x = 0, xx = 0; const v = [0, 0, 0], xv = [0, 0, 0]; for (let i = Math.max(0, r - 6); i <= Math.min(nr - 1, r + 6); i++) { const d = Y[i] - Y[r], g = Math.exp(-0.5 * (d / sg) ** 2) * (0.5 * (Math.abs(Y[Math.min(nr - 1, i + 1)] - Y[Math.max(0, i - 1)]))); if (g < 1e-4) continue; w += g; x += g * d; xx += g * d * d; for (let e = 0; e < 3; e++) { v[e] += g * A[i][j][e]; xv[e] += g * d * A[i][j][e]; } } const D = w * xx - x * x; return [0, 1, 2].map((e) => { const h = D > 1e-9 ? (xx * v[e] - x * xv[e]) / D : v[e] / w; return A[r][j][e] * (1 - l) + h * l; }); }));
    let G = halusBaris(baris.map((b) => b.P), 0.75); const kurang = G.map((R, r) => R.map((p, j) => { const q = baris[r].kain[j]; return q && !q.tiru && S_(j) > s0 - 0.6 && S_(j) < s1 + 0.1 ? jepit(dot([q[0] - p[0], q[1] - p[1], q[2] - p[2]], baris[r].N), 0, 0.004) : 0; }));
    G = G.map((R, r) => R.map((p, j) => { let m = 0, w = 0; for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) { const i = jepit(r + a, 0, nr - 1), c = jepit(j + b, 0, NS - 1), g = Math.exp(-0.5 * (a * a + b * b)); w += g; m += g * kurang[i][c]; } const n = Math.max(kurang[r][j] * 0.8, m / w) * halus((s1 - S_(j)) / 0.5 + 0.4); return p.map((v, e) => v + baris[r].N[e] * n); }));
    const aoB = baris.map((b, r) => { let w = 0, v = 0; for (let i = Math.max(0, r - 3); i <= Math.min(nr - 1, r + 3); i++) for (const s of [-2.6, -2.2, 2.2, 2.6]) { v += baris[i].ao[Math.round((s + SM) / DS)]; w++; } return v / w; });
    const D3 = new Float64Array(nr * NS * 3), N3 = new Float64Array(nr * NS * 3); G.forEach((R, r) => R.forEach((p, j) => D3.set(p, (r * NS + j) * 3)));
    for (let r = 0; r < nr; r++) for (let j = 0; j < NS; j++) { const a = Math.max(0, r - 1), b = Math.min(nr - 1, r + 1), c = Math.max(0, j - 1), d = Math.min(NS - 1, j + 1), up = [0, 1, 2].map((e) => G[b][j][e] - G[a][j][e]), ki = [0, 1, 2].map((e) => G[r][d][e] - G[r][c][e]); N3.set(sat([ki[1] * up[2] - ki[2] * up[1], ki[2] * up[0] - ki[0] * up[2], ki[0] * up[1] - ki[1] * up[0]]), (r * NS + j) * 3); }
    // titik alas di (s, Y) -> h: 0-2 posisi, 3-5 normal, 6 AO, 7-9 arah kanan & 10-12 arah atas (m per cm)
    return (s, y, h) => {
      let r = 0; while (r < nr - 2 && y < Y[r + 1]) r++; const b = jepit((Y[r] - y) / (Y[r] - Y[r + 1]), -2, 3), u = jepit((s + SM) / DS, 0, NS - 1.001), j = Math.floor(u), a = u - j, bn = jepit(b, 0, 1), i = r * NS + j, dy = Y[r] - Y[r + 1]; let l = 0;
      for (let e = 0; e < 3; e++) { const p = D3[3 * i + e], q = D3[3 * i + 3 + e], v = D3[3 * (i + NS) + e], w = D3[3 * (i + NS) + 3 + e]; h[e] = (p * (1 - a) + q * a) * (1 - b) + (v * (1 - a) + w * a) * b; h[7 + e] = ((q - p) * (1 - bn) + (w - v) * bn) / DS; h[10 + e] = ((v - p) * (1 - a) + (w - q) * a) / dy; h[3 + e] = (N3[3 * i + e] * (1 - a) + N3[3 * i + 3 + e] * a) * (1 - bn) + (N3[3 * (i + NS) + e] * (1 - a) + N3[3 * (i + NS) + 3 + e] * a) * bn; l += h[3 + e] ** 2; }
      l = 1 / (Math.sqrt(l) || 1); for (let e = 3; e < 6; e++) h[e] *= l; h[6] = aoB[r] * (1 - bn) + aoB[r + 1] * bn; return h;
    };
  }
  // ukuran kain tambahan untuk kerah & pilihan yang sedang dipakai
  function susunDepan() {
    const E = ukurTepiDepan(), tutup = depan.penutup, U = tutup ? DEPAN.penutup : DEPAN.lidah, s0 = U.dari_cm, s1 = U.sampai_cm, tk = getTinggiKerah(), V = E.lancip; let KT = null, e0 = () => s0, yAtas = E.yu, yt = (s) => E.yn(s) + (kerah.punya_kerah ? 0.03 : 0), garis = null;
    if (tk != null && tk > kerah.tinggi.ritsleting_di_atas_cm) { permukaan.ambil('depan_kiri', E.XL(0.7, E.yu), E.yu, _h); KT = kainKerahDepan(_h[1]); KT.y0 = _h[1]; KT.maks = KT.atas(1.4); yt = (s) => E.yu - KT.atas(s); }      // kerah tinggi berritsleting: kain tambahannya naik sampai ujung kerah
    if (V) {                                   // leher V: garis leher kiri diteruskan serong melewati tengah sampai tepi bebasnya
      let ya = E.yu; while (E.sn(ya) < s1 - 0.01) ya -= 0.05; const yj = tutup ? E.yu - 2.3 : E.yu - 3.2, sj = E.sn(yj), lr = tutup ? 1 : (E.sn(yj - 0.6) - E.sn(yj + 0.6)) / 1.2, rt = tutup ? 0.22 : 0.3; garis = (y) => (y <= yj ? E.sn(y) : sj - lr * (y - yj));      // yj = tempat garisnya meninggalkan tepi leher
      e0 = (y) => { const a = garis(y); return a > s0 + 4 * rt ? a : a < s0 - 4 * rt ? s0 : s0 + rt * Math.log1p(Math.exp((a - s0) / rt)); }; yAtas = ya; yt = null; garis.ujung = yj + (sj - s0) / lr;      // sudutnya dilunakkan
    }
    const alas = alasDepan(E, s0, s1, V ? yAtas - 0.6 : KT ? E.yu : Math.min(E.yu, E.yn(s1 + 1)), KT), ombak = (y) => (tutup ? 2.65 + 0.22 * Math.sin(y * 0.31 + 0.7) + 0.16 * Math.sin(y * 0.83 + 2) : 2.1), lebar = (y) => s1 - e0(y);
    // tinggi (m) sisi atas dan sisi bawah kain tambahan di atas alasnya
    const susut = (y) => (V ? halus(lebar(y) / 1.4) : 1), atas = (s, y) => 1e-3 * (1.25 + (ombak(y) - 1.25) * halus(tutup ? (s1 - 0.4 - s) / 3.4 : (0.7 - s) / 1.3)) * susut(y), bawah = (s, y) => 1e-3 * (tutup ? 1.15 * halus((0.9 - s) / 1.8) : 0.95 * halus((0.55 - s) / 0.9)) * susut(y) - 1e-4;
    return { E, tutup, s0, s1, e0, garis, yAtas, yt, KT, alas, atas, bawah, lebar, V, kancing: depan.tutup === 'kancing' };
  }
  // titik kain tambahan (sisi atas) sebagai lanjutan pola depan kiri: dipakai pita, garis dua warna dan reflektif. false = di luar kain tambahan
  function lapisAmbil(pn, X, Y, h) {
    const { E, s0, s1, alas, atas } = LD, kiri = pn === 'depan_kiri'; if (Y < (LD.yBatas ?? LD.yAtas) - (LD.V ? 0 : 6)) return false; const s = kiri ? X - DCK - E.d(Y) + DT : X - DCN + E.d(Y) - DT;
    if (kiri) { if (s > s1 + 0.35) return false; alas(Math.max(-5.9, s), Y, h); const t = atas(Math.min(s, s1), Y) * (s > s1 - 0.05 ? 1 - halus((s - s1 + 0.05) / 0.4) : 1); for (let e = 0; e < 3; e++) h[e] += h[3 + e] * t + (s < -5.9 ? h[7 + e] * (s + 5.9) : 0); return true; }
    if (!LD.kanan || s < LD.kanan.s1 - 0.35 || Y > LD.garis.ujung + 0.5) return false; alas(Math.min(5.9, s), Y, h); const t = LD.kanan.atas(s, Y) * (s < LD.kanan.s1 + 0.05 ? 1 - halus((LD.kanan.s1 + 0.05 - s) / 0.4) : 1); for (let e = 0; e < 3; e++) h[e] += h[3 + e] * t; return true;
  }
  // satu lembar kain tambahan sebagai kulit tertutup: sisi bawah, tepi bebas yang membulat, sisi atas, tepi yang dijahit. sg = 1 dari kain kiri, -1 cerminannya dari kain kanan.
  // K: { nama, e0(Y) tepi bebas, s1 tepi berjahit, atas(s, Y), bawah(s, Y) tinggi (m), baris [{ y(s), lewat (cm keluar ujung), tutup 0..1, kerah }], XY(s, Y) letak kanvas, tepiF & tepiJ = cm jahitan dari tepi, part }
  function kainTambahan(K) {
    const sg = K.sg || 1, n = K.baris.length, k = new Float64Array(13), DF = K.tepiF || 0.5, DJ = K.tepiJ || 0.5;
    const kolom = [['j', 0.05, 0], ['j', DJ, 0], ['t', 0.72, 0], ['t', 0.45, 0], ['t', 0.2, 0], ['f', 0.3, 0], ['f', 0.05, 0], ['f', 0.012, 0.13], ['f', 0, 0.36], ['f', 0, 0.63], ['f', 0.014, 0.85], ['f', 0.045, 0.96], ['f', 0.1, 1], ['f', 0.2, 1], ['f', 0.5 * (0.2 + DF), 1], ['f', DF, 1]];
    const nt = Math.max(4, Math.round((Math.abs(K.s1 - K.e0(1e3)) - DF - DJ) / 0.3)); for (let i = 1; i < nt; i++) kolom.push(['t', i / nt, 1]); kolom.push(['j', DJ, 1], ['j', 0.24, 1], ['j', 0.12, 1], ['j', 0.05, 0.96, 1], ['j', 0.015, 0.8, 1], ['j', 0, 0.5, 1], ['j', -0.004, 0.12, 1], ['j', -0.012, -0.32, 1]);
    const nk = kolom.length, P = new Float32Array(n * nk * 3), Q = new Float32Array(n * nk * 3), U = new Float32Array(n * nk * 2), U1 = new Float32Array(n * nk * 2), W = new Float32Array(n * nk * 4), idx = [];
    K.baris.forEach((b, r) => {
      const y0 = b.y(0), e0 = K.e0(y0), L = Math.max(1e-3, sg * (K.s1 - e0)), f = Math.min(1, L / (DF + DJ + 0.2));
      kolom.forEach(([a, d, h, jahit], c) => {
        const q = a === 'f' ? d * f : a === 'j' ? L - d * f : DF * f + (L - (DF + DJ) * f) * d, s = e0 + sg * q, y = b.y(s), hb = K.bawah(s, y), ha = K.atas(s, y); let t = jahit ? ha * h : hb + (ha - hb) * h * 1; if (c > 6) t = jahit ? Math.min(t, hb + (t - hb) * (1 - b.tutup)) : hb + (t - hb) * (1 - b.tutup); if (jahit && h < 0) t = -3e-4 * Math.min(1, L / 0.5);
        K.alas(s, y, k); const ul = 1 / (Math.hypot(k[10], k[11], k[12]) || 1), i = r * nk + c; for (let e = 0; e < 3; e++) { P[3 * i + e] = k[e] + k[3 + e] * t + k[10 + e] * ul * b.lewat * 0.01; Q[3 * i + e] = k[3 + e]; }
        const [X, Y] = K.XY(s, y); U.set([X / S, Y / S], 2 * i); W.set([k[6] * (c < 7 ? 0.45 : c < 9 ? 0.75 : 1), c < 7 ? 0 : 1, 1, 4], 4 * i); if (b.kerah) U1.set(K.jarum(s, y), 2 * i); else U1.set([0.05, 0], 2 * i);
      });
    });
    const G = [[], []]; for (let r = 0; r < n - 1; r++) { const t = K.baris[r].kerah && K.baris[r + 1].kerah ? 1 : 0; for (let c = 0; c < nk; c++) { const a = r * nk + c, d = r * nk + ((c + 1) % nk), b = a + nk, e = d + nk; if (sg > 0) G[t].push(a, b, d, d, b, e); else G[t].push(a, d, b, d, e, b); } }
    idx.push(...G[0], ...G[1]); const g = new THREE.BufferGeometry(); for (const [a, A, s] of [['position', P, 3], ['uv', U, 2], ['uv1', U1, 2], ['color', W, 4]]) g.setAttribute(a, new THREE.BufferAttribute(A, s)); g.setIndex(idx); g.computeVertexNormals();
    { const N = g.attributes.normal.array, c = kolom.findIndex(([a, , h]) => a === 't' && h === 1) + 1, i = ((n >> 1) * nk + c) * 3; if (N[i] * Q[i] + N[i + 1] * Q[i + 1] + N[i + 2] * Q[i + 2] < 0) { for (let q = 0; q < idx.length; q += 3) { const z = idx[q]; idx[q] = idx[q + 1]; idx[q + 1] = z; } g.setIndex(idx); g.computeVertexNormals(); } }
    const N = g.attributes.normal; K.baris.forEach((b, r) => kolom.forEach(([a, , h, jahit], c) => {      // sisi atas: arah cahayanya dari alas yang halus, supaya tidak ada kerut palsu di antara baris
      if (h !== 1 || jahit || c < 13 || b.tutup > 0.02) return; const i = r * nk + c, v = [0, 1, 2].map((e) => N.getComponent(i, e) * 0.35 + Q[3 * i + e] * 0.65), l = 1 / (Math.hypot(...v) || 1); N.setXYZ(i, v[0] * l, v[1] * l, v[2] * l);
    }));
    const pasangLembar = (I, part) => { if (!I.length) return; const q = I === idx ? g : g.clone(); if (I !== idx) q.setIndex(I); const m = new THREE.Mesh(q, mats[part].luar); m.name = `Depan_${K.nama}_${part}`; m.castShadow = false; m.receiveShadow = shadows; Object.assign(m.userData, { part, outer: true, depan: true }); grupDepan.add(m); meshes.push(m); };
    if (!G[1].length) pasangLembar(idx, 'Badan'); else { const a = G[0].length; pasangLembar(idx.slice(0, a), 'Badan'); pasangLembar(idx.slice(a), 'Kerah'); g.dispose(); }
  }
  // baris titik dari ujung atas ke ujung bawah; ujung yang tidak meruncing dibulatkan lalu ditutup
  function barisDepan(L, { mulai = null, sampai = null } = {}) {
    const { E, yt, V, KT, s0 } = L, B = [], ut = [[0.25, 0, 0], [0.12, 0, 0], [0.06, 0, 0.03], [0.025, 0, 0.12], [0.004, 0, 0.3], [0, 0.02, 0.62], [0, 0.02, 1]], sudut = (s, r) => { const d = Math.abs(s - s0); return d < r ? r - Math.sqrt(Math.max(0, r * r - (r - d) ** 2)) : 0; };      // sudut tepi bebas sedikit membulat
    const yB = (s) => E.yb(s) - sudut(s, 0.22), y1 = sampai ?? E.yh; let y = mulai ?? (V ? L.yAtas + 0.02 : yt(0));
    if (!V) { const yT = (s) => yt(s) + sudut(s, 0.4), y0 = y, geser = (v) => { const w = 1 - halus((v - y0 - 0.5) / 3.5); return (s) => v + (yT(s) - y0) * w; }; for (const [d, lewat, tutup] of ut.slice().reverse()) B.push({ y: (s) => yT(s) + d, lewat, tutup, kerah: !!KT }); y += 0.5; for (; KT && y < E.yu - 0.2; y += 0.45) B.push({ y: geser(y), lewat: 0, tutup: 0, kerah: true }); if (KT) { for (const kr of [true, false]) B.push({ y: () => E.yu, lewat: 0, tutup: 0, kerah: kr }); y = E.yu + 0.4; } for (; y < y1 - 4; y += 0.5) B.push({ y: geser(y), lewat: 0, tutup: 0 }); }
    else for (; y < y1 - 4; y += y < L.garis.ujung + 1 ? (L.tutup ? 0.14 : 0.3) : 0.5) { const v = y; B.push({ y: () => v, lewat: 0, tutup: 0 }); }
    for (; y < y1 - 0.45; y += 0.45) { const v = y, w = halus((v - y1 + 4) / 3.4); B.push({ y: (s) => v + (yB(s) - E.yh) * w, lewat: 0, tutup: 0 }); } for (const [d, lewat, tutup] of ut) B.push({ y: (s) => yB(s) - d, lewat: -lewat, tutup }); return B;
  }
  // garis pola yang berlaku selagi kain tambahan terpasang: kain kiri diteruskan sampai tepi bebasnya, kain kanan berhenti di balik tepi itu
  function polaDepan(L) {
    const { E, s0, e0, V, garis } = L, A = polaDasar(), sisa = (lewati) => { const T = []; for (let q = 1; q < E.n; q++) { const i = E.i0 + E.ar * q, p = E.at(i); if (E.ar * (i - E.iu) <= 0 || lewati(p, p[0] - DCK - E.d(p[1]) + DT)) continue; T.push(p); } return T; }, b2 = ([x, y]) => [Math.round(x * 100) / 100, Math.round(y * 100) / 100], diLeher = (p, s) => V && s < 3 && p[1] >= L.yj - 0.05 && p[1] < E.yh - 1;
    const Y = []; for (let y = E.yh; y > (V ? garis.ujung + 1 : E.yu + 1); y -= 1) Y.push(y); if (V) for (let y = garis.ujung + 1; y > garis.ujung - (garis.ujung - L.yj); y -= 0.25) Y.push(y);
    const kiri = [[E.XL(DT, E.yh), E.yh], [E.XL(s0, E.yh), E.yh], ...Y.slice(1).map((y) => [E.XL(e0(y), y), y])], sR = (y) => Math.min(e0(y) + 0.05, V ? (L.kanan ? -garis(y) : -E.sn(y)) : 9), kanan = [[E.XL(-sR(E.yh), E.yh), E.yh], ...Y.slice(1).map((y) => [E.XL(-sR(y), y), y])];      // kain kanan ditulis di pola kiri dulu, lalu dicerminkan
    if (!V) { for (const s of [s0, 0.5 * s0, 0, DT]) kiri.push([E.XL(s, E.yu), E.yn(s)]); const t = -s0 - 0.05; kanan.push([E.XL(t, E.yu), E.yn(t)]); }
    const cermin = ([x, y]) => [DCN - (x - DCK), y]; return { ...A, depan_kiri: [...kiri, ...sisa(diLeher)].map(b2), depan_kanan: [...kanan, ...sisa((p, s) => (V ? diLeher(p, s) : p[1] < E.yu + 0.5 && s < -s0 + 0.1) || (p[1] > E.yh - 1 && s < -s0 + 0.1))].map(cermin).map(b2) };
  }
  // letak kancing (Y kanvas): yang pertama di bawah pertemuan leher (dan di bawah reflektifnya), yang terakhir +-6,5 cm di atas ujung bawah, jaraknya sama rata mendekati 9 cm; di kerah tinggi ditambah satu di kerahnya
  function letakKancing(L) {
    const { E, V, KT, garis } = L, w = bisDi('leher'), a = V ? garis.ujung - 0.6 : E.yu + (KT ? 4.6 : kerah.punya_kerah ? 1.7 : Math.max(1.9, w + 1.1)), z = E.yh - 6.6, jb = DEPAN.jarak_kancing_cm, n0 = Math.max(1, Math.floor((z - a) / jb)), n = Math.abs((z - a) / n0 - jb) <= Math.abs((z - a) / (n0 + 1) - jb) ? n0 : n0 + 1, T = Array.from({ length: n + 1 }, (_, i) => a + ((z - a) * i) / n); if (KT) T.unshift(E.yu - 0.5 * (KT.maks - (w > 1.8 ? Math.min(w, KT.maks - 1.6) : 0))); return T;
  }
  function aturKancing() {
    const L = LD; if (!L || depan.tutup !== 'kancing' || depan.penutup) return; const T = letakKancing(L); if (L.kancingY && T.every((v, i) => Math.abs(v - L.kancingY[i]) < 1e-3)) return; L.kancingY = T;
    for (const m of grupDepan.children.filter((q) => q.name === 'KancingDepan' || q.name === 'LubangKancing')) lepasDepan(m); pasangKancing(L);
  }
  function lepasDepan(m) { grupDepan.remove(m); relief.segitiga.delete(m.geometry); m.geometry.dispose(); const i = meshes.indexOf(m); if (i >= 0) meshes.splice(i, 1); }
  const bahanDepan = new Map();
  function bahanKancing(part) {                // warna khusus kancing depan; tanpa warna sendiri ikut warna kancing umum
    const hex = depan.warna?.[part === 'Kepala' ? 'besi' : 'kancing']; if (!hex) return mats[part].luar; let m = bahanDepan.get(part); if (!m) bahanDepan.set(part, (m = buatBahan(part))); if (m.userData.hex !== hex) { m.userData.hex = hex; warnaiBahan(part, m, hex); } return m;
  }
  function pasangKancing(L) {
    const besi = depan.kancing === 'besi', nama = besi ? 'b_dada-jepret' : 'b_dada-kancing', B = lembaran.get(nama), [u0, v0] = pustaka.kaku[nama][0], sk = (besi ? 1.1 : 1.15), T = L.kancingY, n = B.n, P = new Float32Array(n * 3 * T.length), N = new Float32Array(n * 3 * T.length), W = new Float32Array(n * 4 * T.length), I = [], k = new Float64Array(13); let z0 = 1e9; for (let i = 0; i < n; i++) z0 = Math.min(z0, B.pos[3 * i + 2]);
    T.forEach((y, t) => {
      L.alas(0, y, k); const h = L.atas(0, y), ux = sat3([k[7], k[8], k[9]]), nz = [k[3], k[4], k[5]], uy = silang3(nz, ux), ox = silang3(uy, nz), dasar = t * n;
      for (let i = 0; i < n; i++) { const a = (B.pos[3 * i] - u0 / 100) * sk, b = (B.pos[3 * i + 1] - v0 / 100) * sk, c = (B.pos[3 * i + 2] - z0) * sk - 0.0003 + h, q = [B.nrm[3 * i], B.nrm[3 * i + 1], B.nrm[3 * i + 2]]; for (let e = 0; e < 3; e++) { P[3 * (dasar + i) + e] = k[e] + ox[e] * a + uy[e] * b + nz[e] * c; N[3 * (dasar + i) + e] = ox[e] * q[0] + uy[e] * q[1] + nz[e] * q[2]; } W.set(B.warna.subarray(4 * i, 4 * i + 4), 4 * (dasar + i)); }
      for (let i = 0; i < B.idx.count; i++) I.push(B.idx.array[i] + dasar);
    });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('color', new THREE.BufferAttribute(W, 4)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2 * T.length), 2)); g.setIndex(I); const part = besi ? 'Kepala' : 'Kancing', m = new THREE.Mesh(g, bahanKancing(part)); m.name = 'KancingDepan'; m.castShadow = m.receiveShadow = shadows; Object.assign(m.userData, { part, outer: true, depan: true }); grupDepan.add(m); meshes.push(m); if (!besi) lubangKancing(L);
  }
  const sat3 = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); }, silang3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  function lubangKancing(L) {                  // lubang kancing tegak yang dijahit rapat; ujungnya terlihat sedikit di atas & di bawah kancing
    const n = 28, prof = [[0.135, -0.02], [0.125, 0.018], [0.09, 0.03], [0.05, 0.024], [0.022, 0.0], [0.012, -0.03]], hl = 0.86, P = [], U = [], U1 = [], W = [], idx = [], k = new Float64Array(13);
    L.kancingY.forEach((y) => {
      const kr = y < L.E.yu, o_ = P.length / 3; for (let i = 0; i < n; i++) { const a = (2 * Math.PI * i) / n, c = Math.cos(a), s = Math.sin(a); for (const [r, h] of prof) { const u = r * c, v = r * s + Math.sign(Math.round(s * 1e6)) * hl; L.alas(u, y - v, k); const t = L.atas(u, y) + h * 0.01; for (let e = 0; e < 3; e++) P.push(k[e] + k[3 + e] * t); const [X, Y] = [L.E.XL(u, y - v), y - v]; U.push(X / S, Y / S); U1.push(kr ? 0.0445 : 0.05, 0); W.push(r < 0.03 ? 0.2 : r < 0.1 ? 0.66 : 0.78, 1, 1, 4); } }
      const m = prof.length; for (let i = 0; i < n; i++) for (let c = 0; c < m - 1; c++) { const a = o_ + i * m + c, b = o_ + ((i + 1) % n) * m + c; idx.push(a, b, a + 1, b, b + 1, a + 1); }
    });
    const g = new THREE.BufferGeometry(); for (const [a, A, s] of [['position', P, 3], ['uv', U, 2], ['uv1', U1, 2], ['color', W, 4]]) g.setAttribute(a, new THREE.Float32BufferAttribute(A, s)); g.setIndex(idx); g.computeVertexNormals(); const N = g.attributes.normal; L.alas(0, L.kancingY[0], k); if (N.getX(2) * k[3] + N.getY(2) * k[4] + N.getZ(2) * k[5] < 0) { for (let q = 0; q < idx.length; q += 3) { const z = idx[q]; idx[q] = idx[q + 1]; idx[q + 1] = z; } g.setIndex(idx); g.computeVertexNormals(); }
    const m = new THREE.Mesh(g, mats.Badan.luar); m.name = 'LubangKancing'; m.castShadow = false; m.receiveShadow = shadows; Object.assign(m.userData, { part: 'Badan', outer: false, depan: true }); grupDepan.add(m); meshes.push(m);
  }
  function tampilRits() {                      // ritsleting depan model utama & model tinggi kerah: dilepas bila memakai kancing; di balik kain penutup hanya kepalanya yang tidak digambar
    const buang = depan.tutup === 'kancing' ? ['Ritsleting', 'Gigi', 'Kepala'] : depan.penutup ? ['Kepala'] : [], n = !!jalurTinggi;
    isi.traverse((m) => { if (m.isMesh && PART_TINGGI.includes(m.userData.part)) m.visible = !n && !buang.includes(m.userData.part); }); grupTinggi.traverse((m) => { if (m.isMesh) m.visible = !buang.includes(m.userData.part); });
  }
  const kunciDepan = () => `${depan.tutup}|${depan.penutup}|${depan.tutup === 'kancing' && !depan.penutup ? depan.kancing : ''}`, adaLapis = () => depan.penutup || depan.tutup === 'kancing';
  function bangunDepan() {                     // dipanggil saat pilihan depan berubah dan setiap kali kerah atau tingginya diganti (model baru)
    for (const m of [...grupDepan.children]) lepasDepan(m);
    LD = jalurDepan = null; jarakTepi = null; for (const k of KERAH) if (polaAsli.has(k.id)) k.garis_pola = polaAsli.get(k.id); tampilRits(); relief.gen++; if (!adaLapis()) { halangan = kotakHalangan(ukurCelah()); return; }
    siapkanBadan(); const L = susunDepan(), { E, V, garis, s0, s1 } = L, kancing = depan.tutup === 'kancing', jarumDi = (iF, iJ, iA) => (s, y) => { const a = s - s0 - iF, b = s1 - iJ - s, yc = (L.yt ? L.yt(s) : 0) + iA, c = y - yc, y0 = L.yt ? L.yt(0) + iA : 0; return [Math.min(a, b, c, 4) / 100, (s < 0.5 * (s0 + iF + s1 - iJ) ? y0 + c - a : y0 - (s1 - iJ - s0 - iF) + b - c) / 100]; };
    if (V) { L.yj = E.yu - (L.tutup ? 2.3 : 3.2); let y = L.yj; while (garis(y) > 0) y += 0.02; L.silang = y; }      // tempat kedua garis leher bersilang di garis tengah
    if (kancing && V && !L.tutup) { const c0 = (y) => { const a = -garis(y), m = 0.45; return a < m - 0.4 ? a : a > m + 0.4 ? m : m - 0.1 * Math.log1p(Math.exp((m - a) / 0.1)); }; L.kanan = { s1: -s1, e0: c0, atas: (s, y) => 1e-3 * halus((s1 + c0(y)) / 1.4) * (0.9 - 0.6 * halus((s + 0.5) / 0.9)) }; }      // kain kanan di bawahnya: ikut terlihat di segitiga leher V
    LD = null; kainTambahan({ nama: L.tutup ? 'Penutup' : 'Lidah', tepiF: L.tutup ? 0.65 : 0.5, tepiJ: L.tutup ? 0.3 : 0.5, e0: L.e0, s1, atas: L.atas, bawah: L.bawah, alas: L.alas, baris: barisDepan(L), XY: (s, y) => [E.XL(s, y), y], jarum: jarumDi(L.tutup ? 0.65 : 0.5, L.tutup ? 0.3 : 0.5, L.tutup ? 0.65 : 0.5) });
    if (L.kanan) kainTambahan({ nama: 'Bawah', sg: -1, e0: L.kanan.e0, s1: -s1, atas: L.kanan.atas, bawah: L.kanan.bawah = (s, y) => L.kanan.atas(s, y) - 7e-4 * halus((s + 1.2) / 0.5) * halus((s1 + L.kanan.e0(y)) / 1.4) - 1e-4, alas: L.alas, baris: barisDepan({ ...L, s0: 9 }), XY: (s, y) => [E.XR(s, y), y] });
    else if (kancing) kainTambahan({ nama: 'Sekat', e0: () => -0.64, s1: 0.64, atas: () => -4e-4, bawah: () => -1e-3, alas: L.alas, baris: barisDepan({ ...L, s0: 9 }, { mulai: V ? E.yu + 0.3 : null }), XY: (s, y) => [E.XL(s, y), y], jarum: () => [0.04, 0] });      // penutup celah di baliknya: hanya terlihat dari dalam
    { let a = 1e9, b = -1e9; for (let y = V ? L.yAtas + 0.1 : E.yu; y < E.yh; y += 0.5) { a = Math.min(a, E.XL(L.e0(y), y)); b = Math.max(b, E.XR(Math.min(L.e0(y), V ? (L.kanan ? L.kanan.e0(y) : -E.sn(y)) : 9), y)); } L.batas = 0.5 * (a + b); }
    LD = L; kerah.garis_pola = polaDepan(L); halangan = kotakHalangan(ukurCelah()); jalurDepan = tepi && susunJalurDepan(L); aturKancing(); grupDepan.updateWorldMatrix(true, true);
  }
  const rectPola = (pn) => { const r = info.pola[pn].rect_cm, b = LD && pn !== 'belakang' ? LD.batas : null; return b == null ? r : pn === 'depan_kiri' ? [b, r[1], r[0] + r[2] - b, r[3]] : [r[0], r[1], b - r[0], r[3]]; };      // kotak pola termasuk kain tambahan di depan; LD.batas = X kanvas yang memisahkan pola kanan dari terusan pola kiri
  // daerah kanvas kain tambahan [cm]: kiri = kain tambahannya sendiri (dan kain kanan yang tertutup olehnya), kanan = kain kanan yang terlihat di segitiga leher V
  function tapakDepan() {
    if (!LD) return null; const { E, s0, s1, e0, V, yAtas, yj, garis, kanan } = LD, A = [], B = [], y0 = V ? yAtas : E.yu - 0.4; for (let y = E.yh + 1; y > y0; y -= 0.3) A.push([E.XR(e0(y) + 0.05, y), y]); if (!V) A.push([E.XR(s0 + 0.05, y0), y0]); for (let y = y0; y < E.yh + 1.3; y += 0.3) A.push([E.XL(s1, y), y]);
    if (kanan) { for (let y = garis.ujung + 0.4; y > yAtas; y -= 0.3) B.push([E.XR(kanan.e0(y), y), y]); for (let y = yAtas; y < garis.ujung + 0.6; y += 0.3) B.push([E.XR(-s1, y), y]); } return { kiri: A, kanan: B.length ? B : null };
  }
  function kosongkanGaris(poly) {              // jahitan bawaan di daerah kain tambahan dihapus dari kisi garis: kain tambahan memakai jahitannya sendiri
    const N = GN, mm = S / N, X = poly.map((p) => p[0]), Y = poly.map((p) => p[1]); for (let j = Math.max(0, Math.floor(Math.min(...Y) / mm)); j <= Math.min(N - 1, Math.ceil(Math.max(...Y) / mm)); j++) for (let i = Math.max(0, Math.floor(Math.min(...X) / mm)); i <= Math.min(N - 1, Math.ceil(Math.max(...X) / mm)); i++) if (diPola(poly, (i + 0.5) * mm, (j + 0.5) * mm)) { const q = j * N + i; garisBadan.D[2 * q] = garisBadan.D[2 * q + 1] = 99; garisBadan.best[q] = 1e9; }
  }
  // jahitan tindas di kain tambahan (cm kanvas): mengelilinginya sedikit di dalam tepinya; di leher V menyambung jahitan garis leher
  function garisDepan() {
    if (!LD) return []; const { E, s0, s1, e0, V, yt, KT, tutup, garis, yAtas, kanan } = LD, iF = tutup ? 0.65 : 0.5, iJ = tutup ? 0.3 : 0.5, L = [], z = E.yh - (tutup ? 0.65 : 0.5), XL = (s, y) => [E.XL(s, y), y];
    if (!V) { const a = KT ? E.yu - 0.05 : null, y0 = (s) => (a != null ? a : yt(s) + (kerah.punya_kerah ? 0.5 : 0.65)), g = []; for (let y = z; y > y0(s1 - iJ); y -= 1) g.push(...XL(s1 - iJ, y)); if (a != null) { g.push(...XL(s1 - iJ, a)); const h = [...XL(s0 + iF, a)]; for (let y = a + 1; y < z; y += 1) h.push(...XL(s0 + iF, y)); h.push(...XL(s0 + iF, z), ...XL(s1 - iJ, z)); L.push(h, g); } else { for (let i = 0; i <= 8; i++) { const s = s1 - iJ + ((s0 + iF - s1 + iJ) * i) / 8; g.push(...XL(s, y0(s))); } for (let y = y0(s0 + iF) + 1; y < z; y += 1) g.push(...XL(s0 + iF, y)); g.push(...XL(s0 + iF, z), ...XL(s1 - iJ, z)); L.push(g); } if (!kerah.punya_kerah) { const h = []; for (let i = 0; i <= 4; i++) { const s = s1 - iJ + ((iJ + 0.12) * i) / 4; h.push(...XL(s, y0(s))); } L.push(h); } }
    else {
      const lama = jahitLeher(), inset = (y) => lama + (iF - lama) * halus((y - yAtas - 2) / 6), dalamV = (y) => { const l = (e0(y - 0.2) - e0(y + 0.2)) / 0.4; return e0(y) + inset(y) * Math.sqrt(1 + l * l); }; let ya = yAtas; while (dalamV(ya) > s1 + 0.02) ya += 0.05; const g = []; for (let y = ya; y < z; y += y < garis.ujung + 2 ? 0.25 : 1) g.push(...XL(dalamV(y), y)); g.push(...XL(dalamV(z), z), ...XL(s1 - iJ, z)); let yb = ya; while (dalamV(yb) > s1 - iJ) yb += 0.05; for (let y = z - 1; y > yb; y -= 1) g.push(...XL(s1 - iJ, y)); g.push(...XL(s1 - iJ, yb)); L.push(g);
      if (kanan) { const h = [], t = []; for (let y = ya; y < garis.ujung + 0.4; y += 0.25) { const s = -dalamV(y); if (s > e0(y) + 0.1) break; h.push(E.XR(s, y), y); } for (let y = yb; y < garis.ujung + 0.4; y += 0.5) t.push(E.XR(-s1 + iJ, y), y); L.push(h, t); }
    }
    return L.filter((g) => g.length > 3);
  }
  function jahitLeher() {                      // jarak (cm) jahitan leher V bawaan dari tepi lehernya, dibaca di tempat lidahnya mulai
    const { E, yAtas } = LD, y = yAtas + 0.4, x0 = E.XL(E.sn(y), y); let m = 0.65, d = 9; for (const g of kerah.jahitan_tindas) for (let i = 0; i < g.length - 2; i += 2) { const [ax, ay, bx, by] = [g[i], g[i + 1], g[i + 2], g[i + 3]]; if (ay > y === by > y) continue; const x = ax + ((y - ay) * (bx - ax)) / (by - ay) - x0; if (x > 0.2 && x < d) d = x; } const l = (E.sn(y - 0.3) - E.sn(y + 0.3)) / 0.6; return d < 1.6 ? d / Math.sqrt(1 + l * l) : m;
  }
  function bayangDepan(x, k) {                 // bayangan sentuh kain tambahan di kain badan
    if (!LD) return; const { E, s0, s1, e0, V, yAtas, tutup } = LD, y0 = V ? yAtas + 0.6 : E.yu + 0.2, isi_ = (F) => { x.beginPath(); F.forEach(([a, b], i) => (i ? x.lineTo(a * k, b * k) : x.moveTo(a * k, b * k))); x.closePath(); x.fill(); }, A = [], B = []; x.globalCompositeOperation = 'lighten'; x.shadowColor = x.fillStyle = `rgb(${tutup ? 150 : 125},0,0)`; x.shadowBlur = (tutup ? 0.5 : 0.4) * k * 2;
    for (let y = E.yh + 1; y > y0; y -= 0.5) if (e0(y) < -0.2) A.push([E.XR(e0(y) + 0.12, y), y]); if (A.length) isi_([...A, [E.XR(-0.1, A[A.length - 1][1]), A[A.length - 1][1]], [E.XR(-0.1, E.yh + 1), E.yh + 1]]); x.shadowBlur = 0.25 * k * 2; x.shadowColor = x.fillStyle = 'rgb(95,0,0)'; isi_([[E.XL(s1 - 0.1, y0), y0], [E.XL(s1 - 0.1, E.yh + 1), E.yh + 1], [E.XL(0.4, E.yh + 1), E.yh + 1], [E.XL(0.4, y0), y0]]); x.globalCompositeOperation = 'source-over';
  }
  function terapkanDepan() {
    const rancang = potong.siap && potong.peta ? rancangAsal() : null; potong.diam = true;
    bangunDepan(); rapikanSemuaPita(); if (daftar.length) sesuaikanSakuKerah(); bangunCelah(); terapkanSaku(); gambarBayang(letakSemua()); bangunBis(true); bangunPita(true); potong.diam = false; polaBerubah(rancang); segarkanTanda(); if (fx.relief.length) updateDesign(); else requestRender();
  }
  // Semua kunci boleh sebagian: { tutup: 'ritsleting' | 'kancing', kancing: 'kancing' | 'besi', penutup: true | false, warna: { kancing: hex | null, besi: hex | null } | null }
  function setDepan(opt = {}) {
    const lama = kunciDepan(); if (opt.tutup in DEPAN.tutup) depan.tutup = opt.tutup; if (opt.kancing in DEPAN.kancing) depan.kancing = opt.kancing; if (opt.penutup != null) depan.penutup = !!opt.penutup;
    if ('warna' in opt) { const w = { ...(opt.warna ? depan.warna : null), ...(opt.warna || {}) }; for (const k in w) if (!w[k]) delete w[k]; depan.warna = Object.keys(w).length ? w : null; }
    if (kunciDepan() !== lama) terapkanDepan(); else { for (const m of grupDepan.children) if (['Kancing', 'Kepala'].includes(m.userData.part)) m.material = bahanKancing(m.userData.part); requestRender(); } return getDepan();
  }
  // lebarCm = lebar kain tambahan yang terpasang, jumlahKancing = kancing yang terlihat
  const getDepan = () => ({ ...depan, warna: depan.warna && { ...depan.warna }, lebarCm: LD ? Math.round((LD.s1 - LD.s0) * 10) / 10 : 0, jumlahKancing: LD?.kancingY?.length || 0 });
  // daerah yang tidak boleh ditempati saku: kain tambahan di kain kiri, dan bagian kain kanan yang tertutup olehnya
  function kotakDepan() {
    if (!LD) return []; const { E, s0, s1, e0, V, yAtas } = LD, y0 = V ? yAtas : E.yu - 1, A = [], B = []; for (let y = y0; y < E.yh + 1.5; y += 1.5) { A.push([E.XL(s1 + 0.1, y), y]); B.push([E.XR(e0(y) - 0.1, y), y]); } return [{ pola: 'depan_kiri', poly: [[E.XL(s0 - 1, y0), y0], ...A, [E.XL(s0 - 1, E.yh + 1.5), E.yh + 1.5]] }, { pola: 'depan_kanan', poly: [[E.XR(3, y0), y0], ...B, [E.XR(3, E.yh + 1.5), E.yh + 1.5]] }];
  }
  // kain tambahan di tengah depan (lidah kancing / kain penutup) di kanvas: terusan pola depan_kiri melewati garis tengah
  function letakDepan() {
    if (!LD) return []; const { E, s0, s1, e0, V, yAtas } = LD, y0 = V ? yAtas : E.yu - 0.4, P = []; for (let y = E.yh + 0.6; y > y0; y -= 0.5) P.push([E.XL(e0(y), y), y]); if (!V) P.push([E.XL(s0, y0), y0]); for (let y = y0; y < E.yh + 0.6; y += 0.5) P.push([E.XL(s1, y), y]); return [{ pola: 'depan_kiri', x: E.XL(0.5 * (s0 + s1), 40), y: 0.5 * (y0 + E.yh), sudut: 0, cermin: false, polos: true, tapak: P, ruang: P }];
  }
  let topengDepan = null;                      // topeng pola (lihat maskImage) ditambah kain tambahannya
  function topeng() {
    if (!LD) return maskImg; if (topengDepan?.dari === maskImg && topengDepan.LD === LD) return topengDepan.kanvas; const w = maskImg.naturalWidth || maskImg.width, c = Object.assign(document.createElement('canvas'), { width: w, height: w }), x = c.getContext('2d'), k = w / S; x.drawImage(maskImg, 0, 0, w, w); x.fillStyle = '#fff';
    for (const pn of ['depan_kiri', 'depan_kanan']) { x.beginPath(); kerah.garis_pola[pn].forEach(([a, b], i) => (i ? x.lineTo(a * k, b * k) : x.moveTo(a * k, b * k))); x.closePath(); x.fill(); } topengDepan = { dari: maskImg, LD, kanvas: c }; return c;
  }
  // --- reflektif di tepi selagi kain tambahan terpasang ---
  // Jalur leher & tepi depan diganti: naik di tepi bebas kain tambahan, melewati ujung atasnya, lalu menyambung ke garis leher (atau pinggir kerah) aslinya. Di samping kancing pitanya menyempit.
  let jalurDepan = null;                       // daftar jalur { id, letak, D, awal, titik, kelim, batas_cm, luwes (cm di samping kancing, 0..1 = menuju lebar penuh), tekan (0..1 = pita ditipiskan di balik kain tambahan), lapis: [stasiun pertama, terakhir di kain tambahan], .. }
  const diLapis = (l, q, pn) => pn === 'depan_kanan' && !!l.lapis && q >= l.lapis[0] && q <= l.lapis[1];      // tepi kain kiri tidak dihitung sebagai tepi kain kanan
  const jalurJarak = () => (LD && jalurDepan ? [...tepi.jalur.filter((q) => !q.id.startsWith('leher')), ...jalurDepan] : tepi.jalur);
  function jalurAktif() {                      // semua jalur yang dipakai bangunBis(), masing-masing dengan datanya (D)
    const dari = (Q, J = Q.jalur) => J.map((j) => ({ ...j, D: Q.D })), L = (jalurTinggi ? [...dari(tepi, tepi.jalur.filter((q) => q.id !== 'leher')), ...dari(jalurTinggi)] : dari(tepi)).flatMap((q) => (q.id === 'bawah' && jalurBelahan ? dari(jalurBelahan) : [q]));
    return LD && jalurDepan ? [...jalurDepan, ...L.filter((q) => !q.id.startsWith('leher')).map((q) => (kelompokTepi(q) === 'bawah' ? kelimDepan(q) : q))] : L;
  }
  const irisJalur = (D, j) => Array.from({ length: j.titik }, (_, i) => D.subarray(j.awal + i * tepi.per_titik, j.awal + (i + 1) * tepi.per_titik));
  function rakitJalur(Q, sifat) { const st = tepi.per_titik, D = new Float64Array(Q.length * st); Q.forEach((r, i) => D.set(r, i * st)); return { letak: 'leher', awal: 0, titik: Q.length, tutup: false, kelim: [0, 0], ukur: true, ...sifat, D }; }
  // satu stasiun: titik tepi (s, y), n = arah ke dalam kain (cm), sisi 1 = kain kiri / kain tambahan, -1 = kain kanan, serong(s, y, n, t) = letak lajur di sudut yang bertemu serong
  function stasiunDepan(L, sisi, s, y, n, serong) {
    const { E, s1, KT, alas, bawah, kanan } = L, sk = tepi.skala, r = new Float64Array(tepi.per_titik), k = new Float64Array(16), TK = tepi.tebal_kain_cm / 100, di = (t) => (serong ? serong(s, y, n, t) : [s + n[0] * t, y + n[1] * t]), kulit = (a, b) => ((KT && b < E.yu && (sisi < 0 || a > s1 + 0.34)) || (sisi < 0 && !kanan && b > E.yu - 1 && a > -0.64) ? alas(a, b, k) : sisi > 0 ? kainDi('depan_kiri', E.XL(a, b), b, k) : kainDi('depan_kanan', E.XR(a, b), b, k));
    tepi.kolom_cm.forEach((t, c) => { let [a, b] = di(Math.max(t, 0.004)); kulit(a, b); if (KT && t && !serong && b < E.yu + 1) { const f = (t / 100) / Math.hypot(k[0] - r[1] / sk, k[1] - r[2] / sk, k[2] - r[3] / sk); [a, b] = di(t * jepit(f, 0.8, 1.2)); kulit(a, b); } for (let e = 0; e < 3; e++) r[1 + 4 * c + e] = k[e] * sk; r[4 + 4 * c] = k[6] * sk; });
    tepi.dalam_cm.forEach((t, c) => { const [a, b] = di(Math.max(t, 0.03)), w = halus((sisi * a - 0.5) / 0.35); let h = -TK; if (w < 1) { alas(a, b, k); h = (sisi > 0 ? bawah(Math.max(a, L.s0), b) : kanan ? kanan.bawah(a, b) : 0) * (1 - w) - TK * w; } else kulit(a, b); for (let e = 0; e < 3; e++) r[1 + 4 * tepi.kolom_cm.length + 3 * c + e] = (k[e] + k[3 + e] * h) * sk; });
    return r;
  }
  function susunJalurDepan(L) {
    const { E, s0, s1, e0, V, yt, KT, tutup, garis, yAtas, kanan, kancing } = L, lk = tepi.langkah_cm, sk = tepi.skala, nk = tepi.kolom_cm.length, sempit = !tutup && kancing ? 0.7 : 9, sumber = jalurTinggi || tepi, J = sumber.jalur.find((q) => q.id === 'leher'), R = J && irisJalur(sumber.D, J), bR = (i) => J.batas_cm?.[i] ?? J.lebar_maks_cm ?? 9, x_ = (r) => (r[1] * 100) / sk, y_ = (r) => (r[2] * 100) / sk;
    const nKiri = (y) => { const l = (e0(y + 0.2) - e0(y - 0.2)) / 0.4, z = Math.hypot(1, l); return [1 / z, -l / z]; }, tegak = [], lebarPenuh = [];
    // tepi bebas dari ujung bawah ke atas
    let serong = V ? null : (s, y, n, t) => [s + t, Math.max(y, yt(s + t) + (J ? 0.16 : 0.03) * halus(t / 0.3))]; if (V) { const C = [s0, garis.ujung], l = (garis(garis.ujung - 1) - garis(garis.ujung)) / 1, z = Math.hypot(1, l), b = [l / z, 1 - 1 / z], m = Math.hypot(...b), B = b.map((v) => v / m), fi = Math.sqrt(1 - B[1] * B[1]), sisi = (p) => B[0] * (p[1] - C[1]) - B[1] * (p[0] - C[0]); serong = (s, y, n, t) => { const p = [s + n[0] * t, y + n[1] * t], a = sisi([s, y]); return a * sisi(p) < 0 ? [C[0] + (B[0] * t) / fi, C[1] + (B[1] * t) / fi] : p; }; }
    const y1 = V ? yAtas + 0.25 : yt(s0); for (let y = E.yb(s0); y > y1; ) { tegak.push(stasiunDepan(L, 1, e0(y), y, V ? nKiri(y) : [1, 0], serong)); lebarPenuh.push(V ? halus((garis.ujung - 1.2 - y) / 6.5) : 0); const l = V ? (e0(y - 0.1) - e0(y + 0.1)) / 0.2 : 0, d = lk / Math.hypot(1, l); if (!V && y - d <= y1 && y - y1 > 0.02) { y = y1 + 1e-4; tegak.push(stasiunDepan(L, 1, s0, y1, [1, 0], serong)); lebarPenuh.push(0); break; } y -= d; }
    if (V) {
      const a = tegak[tegak.length - 1], n = R.length; let i = 0, j = n - 1; while (i < n / 2 && y_(R[i]) < y_(a) + 0.35) i++; LD = L; const m = (E.sn(E.yu - 1.4) - E.sn(E.yu - 0.4)) / 1, ya = kanan ? E.yu - 3.4 : E.yu, sR = (y) => -(kanan ? garis(y) : y < E.yu ? E.sn(y) : DT - m * (y - E.yu)), z = Math.hypot(1, m), nR = [-1 / z, m / z];      // garis leher kanan diteruskan lurus sampai pitanya habis tertutup kain kiri
      permukaan.ambil('depan_kanan', E.XR(sR(ya), ya), ya, _h); const hh = _h[1] * 100; while (j > n / 2 && y_(R[j]) < hh + 0.3) j--; const kn = []; for (let y = ya; y < garis.ujung + 6 && sR(y) - 3.05 * z < s0 + 0.1; y += lk / z) kn.push(y);
      const Z = [...tegak, ...R.slice(i, j + 1), ...kn.map((y) => stasiunDepan(L, -1, sR(y), y, nR))], tekan = new Float32Array(Z.length * nk).fill(1), o_ = Z.length - kn.length; kn.forEach((y, a_) => tepi.kolom_cm.forEach((t, c) => { const v = y + nR[1] * t; tekan[(o_ + a_) * nk + c] = 1 - 0.85 * halus((sR(y) + nR[0] * t - e0(v) + 0.02) / 0.12); }));
      return [rakitJalur(Z, { id: 'leher', kelim: [1, 0], siku: tutup, batas_cm: [...tegak.map(() => 9), ...R.slice(i, j + 1).map((_, q) => bR(i + q)), ...kn.map(() => 9)], luwes: sempit < 8 ? { cm: sempit, penuh: [...lebarPenuh, ...Array(Z.length - tegak.length).fill(1)] } : null, lapis: [0, tegak.length - 1], tekan })];
    }
    const H = [rakitJalur(tegak, { id: 'depan', kelim: [1, 0], batas_cm: tegak.map(() => sempit), lapis: [0, tegak.length - 1] })]; if (!J) return H;      // kerah kemeja & kerah rendah: pinggir kerahnya tetap satu pita sendiri
    // ujung atas kain tambahan, menumpang di atas pita tepi bebasnya, terus ke garis leher / pinggir atas kerah
    const atas = (s) => (s >= s0 - 0.2 && s <= s1 ? yt(s) : yt(s) - (kerah.punya_kerah && !KT ? 0.03 : 0)), dariAtas = (s, sisi) => { const l = ((atas(s + 0.15) - atas(s - 0.15)) / 0.3) * halus((s - s0 + 0.1) / 1.6) * (sisi > 0 ? 1 : 1), z = Math.hypot(1, l); return stasiunDepan(L, sisi, s, atas(s), [-l / z, 1 / z]); };
    const n = R.length, sA = [-0.07, 0.03, 0.2, 0.4, 0.6, 0.8]; for (let s = 1.1; s0 + s < 4.1; s += lk) sA.push(s); let i = 0, j = n - 1; while (i < n / 2 && x_(R[i]) < 4.15) i++; while (j > n / 2 && x_(R[j]) > -4.15) j--; const sB = []; for (let s = x_(R[j]) + lk; s < s0 + 0.1; s += lk) sB.push(s); sB.push(s0 + 0.15);
    const luwes = (S_, sisi, q) => { const a = dariAtas(x_(q), sisi), beda = q.map((v, c) => (c ? v - a[c] : 0)); return S_.map((s) => { const r = dariAtas(s, sisi), w = halus((sisi * s - 2.7) / 1.4); return w ? r.map((v, c) => v + beda[c] * w) : r; }); }, A = luwes(sA.map((s) => s0 + s), 1, R[i]), B = luwes(sB, -1, R[j]);      // dekat sambungannya disamakan dengan jalur asli
    H.push(rakitJalur([...A, ...R.slice(i, j + 1), ...B], { id: 'leher', tumpang: { cm: sempit, dari: sA }, batas_cm: [...A.map(() => bR(i)), ...R.slice(i, j + 1).map((_, q) => bR(i + q)), ...B.map(() => bR(j))], lapis: [0, 9] })); return H;
  }
  function kelimDepan(q) {                     // reflektif ujung bawah: diteruskan sampai tepi bebas kain tambahan; di sisi kanan berhenti di baliknya
    const R = irisJalur(q.D, q), x = (r) => (r[1] * 100) / tepi.skala, { E, s0, s1 } = LD, A = []; let i = 0, j = R.length - 1; if (x(R[0]) > 0 && x(R[0]) < 1) { while (x(R[i]) < s1 + 0.75) i++; for (let s = s0 + 0.03; s < s1 + 0.55; s += tepi.langkah_cm) A.push(stasiunDepan(LD, 1, s, E.yb(s), [0, -1])); } if (x(R[j]) < 0 && x(R[j]) > -1) while (x(R[j]) > s0 + 0.4) j--;
    return rakitJalur([...A, ...R.slice(i, j + 1)], { id: q.id, letak: 'bawah' });
  }
  // --- kupluk (tudung) yang bisa dilepas: separuh ritsleting dijahit di balik kerah, separuhnya lagi di kaki kupluk ---
  // keadaan: 'punggung' (kupluk jatuh di punggung) | 'dipakai' (naik seperti di kepala) | 'lepas' (kupluknya dicopot: hanya ritsleting di balik kerah yang terlihat).
  // Bentuk kainnya hasil simulasi per kerah (rompi_<kerah>_kupluk.bin), dimuat saat pertama kali dipakai. Bagian warna: 'Kupluk', 'KuplukDalam' (ikut warna kupluk sampai diberi warna sendiri), ritsletingnya ikut 'Ritsleting' & 'Kepala'.
  const KEADAAN_KUPLUK = ['punggung', 'dipakai', 'lepas'], kupluk = { on: false, keadaan: 'punggung' }, kuplukMuat = new Map(), grupKupluk = new THREE.Group(); grupKupluk.name = 'Kupluk'; model.add(grupKupluk); let kuplukKe = 0, naikBingkai = 0, sigBawah = '', kuplukTunda = 0, TK = null;      // TK = data kupluk kerah yang terpasang, null = tidak dipakai
  function muatKupluk(k) {
    if (!kuplukMuat.has(k.id)) kuplukMuat.set(k.id, fetch(url(k.kupluk.berkas)).then((r) => { if (!r.ok) throw new Error(`${k.kupluk.berkas}: ${r.status}`); return r.arrayBuffer(); }).then((b) => { const d = siapkanKupluk(k.kupluk, new Int16Array(b)); kuplukMuat.get(k.id).isi = d; return d; }).catch((e) => { kuplukMuat.delete(k.id); throw e; }));
    return kuplukMuat.get(k.id);
  }
  const CR = (t) => { const t2 = t * t, t3 = t2 * t; return [-0.5 * t + t2 - 0.5 * t3, 1 - 2.5 * t2 + 1.5 * t3, 0.5 * t + 2 * t2 - 1.5 * t3, -0.5 * t2 + 0.5 * t3]; };
  function siapkanKupluk(I, D) {
    const { na, nb, ns, nt } = I.kisi, sk = I.skala, larik = (n, s) => { const [a, j] = I.isi[n]; return Float32Array.from(D.subarray(a, a + j), (v) => v / s); };
    // kisi [baris][kolom] dengan pinggir yang diteruskan lurus, dibaca bikubik di (a, b)
    const kisi = (A, n, m, kom) => {
      const at = (i, j, e) => { let s = 0; const i0 = jepit(i, 0, n), j0 = jepit(j, 0, m); s = A[(i0 * (m + 1) + j0) * kom + e]; if (i !== i0) { const q = i < 0 ? 1 : n - 1; s += (s - A[(q * (m + 1) + j0) * kom + e]) * Math.abs(i - i0); } if (j !== j0) { const q = j < 0 ? 1 : m - 1; s += (A[(i0 * (m + 1) + j0) * kom + e] - A[(i0 * (m + 1) + q) * kom + e]) * Math.abs(j - j0); } return s; };
      return (a, b, o_ = []) => { const i = jepit(Math.floor(a), 0, n - 1), j = jepit(Math.floor(b), 0, m - 1), wa = CR(a - i), wb = CR(b - j); for (let e = 0; e < kom; e++) { let s = 0; for (let p = 0; p < 4; p++) for (let q = 0; q < 4; q++) if (wa[p] && wb[q]) s += wa[p] * wb[q] * at(i + p - 1, j + q - 1, e); o_[e] = s; } return o_; };
    };
    // lajur tengah disimpan separuh: kolom 0 = kampuh kiri pemakai .. ns = garis tengah; separuh lainnya cerminan
    const cermin = (A, kom) => { const m = nt + 1, B = new Float32Array((2 * ns + 1) * m * kom); for (let c = 0; c <= 2 * ns; c++) { const q = c <= ns ? c : 2 * ns - c; for (let t = 0; t < m; t++) for (let e = 0; e < kom; e++) B[(c * m + t) * kom + e] = A[(q * m + t) * kom + e] * (c > ns && e === 0 && kom === 3 ? -1 : 1); } return B; };
    const bentuk = {}; for (const kd of ['punggung', 'dipakai']) bentuk[kd] = { sisi: kisi(larik(`${kd}_sisi`, sk.posisi), na, nb, 3), lajur: kisi(cermin(larik(`${kd}_lajur`, sk.posisi), 3), 2 * ns, nt, 3), ao: ['luar', 'dalam'].map((q) => [kisi(larik(`${kd}_sisi_ao_${q}`, sk.ao), na, nb, 1), kisi(cermin(larik(`${kd}_lajur_ao_${q}`, sk.ao), 1), 2 * ns, nt, 1)]), letak: kd === 'punggung' ? [kisi(larik(`${kd}_sisi_letak`, sk.letak), na, nb, 3), kisi(larik(`${kd}_lajur_letak`, sk.letak), ns, nt, 3)] : null, bayang: Object.fromEntries(Object.keys(I.bayang.panel).map((pn) => [pn, larik(`${kd}_bayang_${pn}`, sk.ao)])) };
    const G = I.garis, gp = larik('garis_posisi', sk.posisi), gn = larik('garis_normal', sk.normal), nr = G.baris_cm.length;
    // titik di garis ritsleting: s = cm dari ujung depan kiri pemakai, e = cm dari garis gigi (+ ke arah leher), t = tinggi (cm) di atas kain
    const garis = (s, e, t = 0) => {
      let r = 0; while (r < nr - 2 && e < G.baris_cm[r + 1]) r++; const b = (G.baris_cm[r] - e) / (G.baris_cm[r] - G.baris_cm[r + 1]), u = jepit(s / G.langkah_cm, 0, G.titik - 1.001), j = Math.floor(u), f = u - j, lebih = (s - jepit(s, 0, G.panjang_cm)) / G.langkah_cm, P = [], N = [];
      for (let c = 0; c < 3; c++) { const q = (A, a, i) => A[(a * G.titik + i) * 3 + c], v = (A, a) => q(A, a, j) * (1 - f) + q(A, a, j + 1) * f + (lebih ? lebih * (q(A, a, j + 1) - q(A, a, j)) : 0); P[c] = v(gp, r) * (1 - b) + v(gp, r + 1) * b; N[c] = v(gn, r) * (1 - jepit(b, 0, 1)) + v(gn, r + 1) * jepit(b, 0, 1); }
      const n = sat3(N); return { p: P.map((v, c) => v + n[c] * t * 0.01), n };
    };
    return { I, na, nb, ns, nt, pola: kisi(larik('pola_sisi', sk.pola), na, nb, 2), lajurT: larik('lajur_t', sk.lajur), bentuk, garis, L: G.panjang_cm };
  }
  const buangKupluk = () => { for (const m of [...grupKupluk.children]) { grupKupluk.remove(m); m.geometry.dispose(); const i = meshes.indexOf(m); if (i >= 0) meshes.splice(i, 1); } };
  function meshKupluk(P, U, U1, W, idx, bahan, part, nama, N = null) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); if (U) g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); if (U1) g.setAttribute('uv1', new THREE.Float32BufferAttribute(U1, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(W, 4)); g.setIndex(idx); if (N) g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); else g.computeVertexNormals();
    const m = new THREE.Mesh(g, bahan); m.name = nama; m.castShadow = m.receiveShadow = shadows; Object.assign(m.userData, { part, outer: true, kupluk: true }); grupKupluk.add(m); meshes.push(m); return m;
  }
  const bahanBayangKupluk = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: THREE.DoubleSide });      // tidak terlihat, hanya menjatuhkan bayangan
  const KAKI = 0.45, TEBAL_KUPLUK = 0.0014;           // cm dari garis gigi ke tepi kain kupluk; setengah tebal kain berlapis (m)
  const LIPAT_KUPLUK = 2.25;                          // cm: lipatan tepi muka di sisi dalam memakai kain luar, jahitannya di 2 cm
  function bangunKupluk() {
    buangKupluk(); TK = kupluk.on ? kuplukMuat.get(kerah.id)?.isi || null : null; sigBawah = TK ? sigKupluk() : ''; if (!TK) return;
    const pasangan = kupluk.keadaan !== 'lepas'; ritsKupluk(TK, pasangan ? TK.bentuk[kupluk.keadaan] : null); if (pasangan) kainKupluk(TK, TK.bentuk[kupluk.keadaan]);
  }
  // --- barang di bawah kupluk: ritsletingnya naik di atas reflektif garis leher, kupluk di punggung menumpang di atas saku dan kain ventilasi ---
  const naikRits = () => (bisDi('leher') > 1.35 && !kerah.punya_kerah ? 0.13 : 0);      // cm
  const sigKupluk = () => naikRits() + (kupluk.keadaan === 'punggung' ? sigCelah + JSON.stringify(daftar.filter((e) => e.pola === 'belakang' && e.y < 48)) : '');
  function periksaKupluk() { if (!TK || kuplukTunda || sigKupluk() === sigBawah) return; kuplukTunda = setTimeout(() => { kuplukTunda = 0; if (TK && sigKupluk() !== sigBawah) { bangunKupluk(); requestRender(); } }, 90); }
  function tinggiBawah() {                     // tinggi (cm) saku & kain ventilasi di atas badan punggung, landai ke sekitarnya; null = polos
    const cx = tengahPola('belakang'), h = 0.5, X0 = cx - 24, nx = 97, ny = 77, k = new Float64Array(16); let H = new Float32Array(nx * ny), ada = false; const isi_ = (x, y, t) => { const i = Math.round((x - X0) / h), j = Math.round(y / h); if (t > 0.02 && i >= 0 && j >= 0 && i < nx && j < ny && t > H[j * nx + i]) { H[j * nx + i] = t; ada = true; } };
    for (const m of grupSaku.children) if (m.userData.part === 'Saku' || m.userData.part === 'TutupSaku') { const U = m.geometry.attributes.uv, P = m.geometry.attributes.position; for (let i = 0; i < U.count; i++) { const x = U.getX(i) * S, y = U.getY(i) * S; if (Math.abs(x - cx) > 24 || y > 38) continue; kainDi('belakang', x, y, k); isi_(x, y, 100 * ((P.getX(i) - k[0]) * k[3] + (P.getY(i) - k[1]) * k[4] + (P.getZ(i) - k[2]) * k[5]) + (m.userData.part === 'TutupSaku' ? 0.2 : 0)); } }
    if (C_) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const x = X0 + i * h, y = j * h, [s, , e] = celahDi(x, y); if (s >= 0 && e > 0 && s <= C_.HZ) isi_(x, y, 100 * angkat(x, y) + 0.1); }
    if (!ada) return null; const L = [[1, 0, 1], [0, 1, 1], [1, 1, 1.414], [-1, 1, 1.414]]; for (const bl of [1, -1]) for (let a = 0; a < nx * ny; a++) { const q = bl > 0 ? a : nx * ny - 1 - a, i = q % nx, j = (q - i) / nx; for (const [dx, dy, l] of L) { const u = i - bl * dx, v = j - bl * dy; if (u >= 0 && v >= 0 && u < nx && v < ny) H[q] = Math.max(H[q], H[v * nx + u] - 0.85 * h * l); } }
    for (let n = 0; n < 3; n++) { const B = H.slice(); for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) { const q = j * nx + i; B[q] = 0.25 * H[q] + 0.125 * (H[q - 1] + H[q + 1] + H[q - nx] + H[q + nx]) + 0.0625 * (H[q - nx - 1] + H[q - nx + 1] + H[q + nx - 1] + H[q + nx + 1]); } H = B; }
    return (x, y) => { const u = jepit((x - X0) / h, 0, nx - 1.001), v = jepit(y / h, 0, ny - 1.001), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, q = j * nx + i; return (H[q] * (1 - a) + H[q + 1] * a) * (1 - b) + (H[q + nx] * (1 - a) + H[q + nx + 1] * a) * b; };
  }
  // tapak ritsleting: saku tidak ditaruh di atasnya
  const kotakKupluk = () => (kupluk.on && kerah.kupluk?.tapak) || [];
  // daerah punggung yang tertutup kupluk saat jatuh di punggung (tapak), dan garis ritsletingnya di pola
  const letakKupluk = () => { if (!kupluk.on || !kerah.kupluk) return []; const P = kerah.kupluk.tapak_punggung, y = P.map((p) => p[1]); return [{ pola: 'belakang', x: tengahPola('belakang'), y: 0.5 * (Math.min(...y) + Math.max(...y)), sudut: 0, cermin: false, polos: true, tapak: P, ruang: P, ritsleting: Object.entries(kerah.kupluk.garis_pola).flatMap(([pola, L]) => L.map((titik) => ({ pola, titik }))) }]; };
  const asalKupluk = new Map();                // saku yang digeser karena ritsleting kupluk: kembali saat kupluknya dilepas dari pesanan
  function sakuKupluk() {
    halangan = kotakHalangan(ukurCelah()); let ubah = false; if (!kupluk.on) for (const e of daftar) { const a = asalKupluk.get(e.id); if (a && Math.hypot(a.x1 - e.x, a.y1 - e.y) < 1e-6 && sah({ ...e, x: a.x, y: a.y }, tapakLain(e))) { Object.assign(e, { x: a.x, y: a.y }); ubah = true; } }
    if (!kupluk.on) asalKupluk.clear(); else for (const e of daftar) { if (sah(e, tapakLain(e))) continue; const p = cariTempat(e, 16); if (p) { asalKupluk.set(e.id, { x: e.x, y: e.y, x1: p.x, y1: p.y }); Object.assign(e, p); ubah = true; } } if (ubah) terapkanSaku(); return ubah;
  }
  // kain: tiga lembar (sisi kiri, sisi kanan, lajur tengah) sebagai kulit tertutup setebal kain berlapis, tepinya membulat, kampuhnya berlekuk
  function kainKupluk(K, B) {
    const { na, nb, ns, nt, I } = K, [XS, YS] = I.pulau.sisi, [XL_, YL] = I.pulau.lajur, ws = I.lebar_lajur_cm / 2, v0 = (KAKI / K.pola(0, 1)[1]) * 1, us = [], vs = [v0]; for (let i = 0; i <= 2 * na; i++) us.push(i / 2); for (let j = 1; j <= 2 * nb; j++) if (j / 2 > v0 + 0.2) vs.push(j / 2);
    const cs = []; for (let c = 0; c <= 4 * ns; c++) cs.push(c / 2); const ts = [...vs, ...us.slice(0, -1).reverse().map((u) => nb + na - u)], nu = us.length, nv = vs.length, nc = cs.length, ntt = ts.length, KSISI = nu * nv, n = 2 * KSISI + nc * ntt;
    const M = new Float64Array(n * 3), N = new Float64Array(n * 3), U = new Float64Array(n * 2), Ao = [new Float32Array(n), new Float32Array(n)], naik = new Float32Array(n), lewat = new Float32Array(n), q = [];      // lewat = cm melewati tepi lipatan muka (> 0 = kain dalam)
    const iS = (sg, i, j) => (sg > 0 ? 0 : KSISI) + i * nv + j, iL = (c, t) => 2 * KSISI + c * ntt + t;
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { B.sisi(us[i], vs[j], q); const [u, w] = K.pola(us[i], vs[j]), a = B.ao.map((A) => A[0](us[i], vs[j])[0]); for (const sg of [1, -1]) { const k = iS(sg, i, j); M[3 * k] = sg * q[0]; M[3 * k + 1] = q[1]; M[3 * k + 2] = q[2]; U[2 * k] = XS + u; U[2 * k + 1] = YS - w; Ao[0][k] = a[0]; Ao[1][k] = a[1]; lewat[k] = u - LIPAT_KUPLUK; } }
    const T = (t) => { const i = jepit(Math.floor(t), 0, nt - 1); return K.lajurT[i] + (K.lajurT[i + 1] - K.lajurT[i]) * (t - i); }, TM = K.lajurT[nt];
    for (let c = 0; c < nc; c++) for (let t = 0; t < ntt; t++) { const k = iL(c, t); B.lajur(cs[c], ts[t], q); M.set(q, 3 * k); U[2 * k] = XL_ + ws * (1 - cs[c] / ns); U[2 * k + 1] = YL - T(ts[t]); Ao[0][k] = B.ao[0][1](cs[c], ts[t])[0]; Ao[1][k] = B.ao[1][1](cs[c], ts[t])[0]; const dk = Math.min(cs[c], 2 * ns - cs[c]) * (ws / ns); naik[k] = dk < 0.05 ? 0 : dk < 0.45 ? 0.00045 : 0; lewat[k] = TM - T(ts[t]) - LIPAT_KUPLUK; }
    const naikDi = B.letak ? tinggiBawah() : null; if (naikDi) {      // kupluk di punggung diangkat di atas saku / kain ventilasi; lapisan luarnya ikut terdorong sedikit, urutannya tetap
      const cx = tengahPola('belakang'), kb = new Float64Array(16), dorong = (k, x, y, d, w, sg) => { if (d > 20) return; const X = sg > 0 ? x : 2 * cx - x, h = naikDi(X, y); if (h < 0.03) return; const perlu = h + 0.34 * halus(h / 0.4) - 0.36; if (perlu <= 0) return; const t = 0.01 * perlu * (1 - halus(d / (3 * perlu + 1))) * halus((w - 0.5) / 2.5); if (t < 1e-5) return; kainDi('belakang', X, y, kb); for (let e = 0; e < 3; e++) M[3 * k + e] += kb[3 + e] * t; };
      for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const [x, y, d] = B.letak[0](us[i], vs[j]), w = K.pola(us[i], vs[j])[1]; for (const sg of [1, -1]) dorong(iS(sg, i, j), x, y, d, w, sg); }
      for (let c = 0; c < nc; c++) for (let t = 0; t < ntt; t++) { const sg = cs[c] <= ns ? 1 : -1, [x, y, d] = B.letak[1](sg > 0 ? cs[c] : 2 * ns - cs[c], ts[t]); dorong(iL(c, t), x, y, d, T(ts[t]), sg); }
    }
    const arah = (k, a, b, c, d, td) => { const x = [0, 1, 2].map((e) => M[3 * b + e] - M[3 * a + e]), y = [0, 1, 2].map((e) => M[3 * d + e] - M[3 * c + e]), v = sat3(silang3(x, y)); for (let e = 0; e < 3; e++) N[3 * k + e] = v[e] * td; };
    for (const sg of [1, -1]) for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) arah(iS(sg, i, j), iS(sg, Math.max(0, i - 1), j), iS(sg, Math.min(nu - 1, i + 1), j), iS(sg, i, Math.max(0, j - 1)), iS(sg, i, Math.min(nv - 1, j + 1)), sg * I.tanda[0]);
    for (let c = 0; c < nc; c++) for (let t = 0; t < ntt; t++) arah(iL(c, t), iL(Math.max(0, c - 1), t), iL(Math.min(nc - 1, c + 1), t), iL(c, Math.max(0, t - 1)), iL(c, Math.min(ntt - 1, t + 1)), I.tanda[1]);
    // kampuh: titik yang sama di lembar sisi dan lajur; normalnya disatukan, kainnya sedikit melekuk
    for (const [sg, c] of [[1, 0], [-1, nc - 1]]) for (let t = 0; t < ntt; t++) { const a = iL(c, t), b = t < nv ? iS(sg, nu - 1, t) : iS(sg, nu - 1 - (t - nv + 1), nv - 1), v = sat3([0, 1, 2].map((e) => N[3 * a + e] + N[3 * b + e])); for (let e = 0; e < 3; e++) { N[3 * a + e] = N[3 * b + e] = v[e]; M[3 * b + e] = M[3 * a + e]; } naik[a] = naik[b] = -0.0007; for (const A of Ao) A[a] = A[b] = Math.min(A[a], A[b]) * 0.8; }
    // keliling kain (searah): kaki kiri -> kaki lajur -> kaki kanan -> tepi muka kanan -> dahi -> tepi muka kiri
    const K1 = []; for (let i = 0; i < nu; i++) K1.push([iS(1, i, 0), i ? iS(1, i, 1) : iS(1, 1, 1)]); for (let c = 0; c < nc; c++) K1.push([iL(c, 0), iL(c, 1)]); for (let i = nu - 1; i >= 0; i--) K1.push([iS(-1, i, 0), i ? iS(-1, i, 1) : iS(-1, 1, 1)]); for (let j = 1; j < nv; j++) K1.push([iS(-1, 0, j), iS(-1, 1, j)]); for (let c = nc - 1; c >= 0; c--) K1.push([iL(c, ntt - 1), iL(c, ntt - 2)]); for (let j = nv - 1; j > 0; j--) K1.push([iS(1, 0, j), iS(1, 1, j)]);
    const SD = [0.62, 1.05, 1.57, 2.09, 2.52], tb = TEBAL_KUPLUK, nk = K1.length, total = 2 * n + nk * SD.length, P = new Float32Array(total * 3), UV = new Float32Array(total * 2), U1 = new Float32Array(total * 2), W = new Float32Array(total * 4), luar = [], dalam = [];
    for (let k = 0; k < n; k++) for (const [o_, sg] of [[0, 1], [n, -1]]) { const t = sg * (tb + (sg > 0 ? naik[k] : naik[k] < 0 ? naik[k] * 0.4 : lewat[k] <= 0 ? 0.0004 : 0)); for (let e = 0; e < 3; e++) P[3 * (o_ + k) + e] = M[3 * k + e] + N[3 * k + e] * t; UV[2 * (o_ + k)] = U[2 * k] / S; UV[2 * (o_ + k) + 1] = U[2 * k + 1] / S; U1[2 * (o_ + k)] = 0.05; W.set([Ao[sg > 0 ? 0 : 1][k], 0, 0, 1], 4 * (o_ + k)); }
    K1.forEach(([k, d], i) => { const v = [0, 1, 2].map((e) => M[3 * k + e] - M[3 * d + e]), h = v[0] * N[3 * k] + v[1] * N[3 * k + 1] + v[2] * N[3 * k + 2], x = sat3(v.map((a, e) => a - N[3 * k + e] * h)); SD.forEach((a, r) => { const j = 2 * n + i * SD.length + r; for (let e = 0; e < 3; e++) P[3 * j + e] = M[3 * k + e] + N[3 * k + e] * Math.cos(a) * tb + x[e] * Math.sin(a) * tb; UV[2 * j] = U[2 * k] / S; UV[2 * j + 1] = U[2 * k + 1] / S; U1[2 * j] = 0.05; const w = a / Math.PI; W.set([Ao[0][k] * (1 - w) + Ao[1][k] * w, 0, 0, 1], 4 * j); }); });
    const petak = (a, b, c, d, balik) => { luar.push(...(balik ? [a, c, b, b, c, d] : [a, b, c, b, d, c])); const [w, x, y, z] = [a + n, b + n, c + n, d + n]; dalam.push(...(balik ? [w, x, y, x, z, y] : [w, y, x, x, y, z])); };
    for (const sg of [1, -1]) for (let i = 0; i < nu - 1; i++) for (let j = 0; j < nv - 1; j++) petak(iS(sg, i, j), iS(sg, i + 1, j), iS(sg, i, j + 1), iS(sg, i + 1, j + 1), sg * I.tanda[0] < 0);
    for (let c = 0; c < nc - 1; c++) for (let t = 0; t < ntt - 1; t++) petak(iL(c, t), iL(c + 1, t), iL(c, t + 1), iL(c + 1, t + 1), I.tanda[1] < 0);
    { const m = SD.length, at = (i, r) => (r < 0 ? K1[i % nk][0] : r >= m ? K1[i % nk][0] + n : 2 * n + (i % nk) * m + r), T3 = []; for (let i = 0; i < nk; i++) for (let r = -1; r < m; r++) T3.push([at(i, r), at(i + 1, r), at(i, r + 1), at(i + 1, r + 1)]);
      let s = 0; for (const [a, b, c] of T3.filter((_, i) => i % 7 === 3)) { const g = (i) => [P[3 * i], P[3 * i + 1], P[3 * i + 2]], A = g(a), v = silang3(g(b).map((x, e) => x - A[e]), g(c).map((x, e) => x - A[e])), i = Math.floor((a >= 2 * n ? (a - 2 * n) / m : 0)), k = a >= 2 * n ? K1[i][0] : a % n, z = [0, 1, 2].map((e) => A[e] - M[3 * k + e]); s += Math.sign(v[0] * z[0] + v[1] * z[1] + v[2] * z[2]); }      // arah muka tepi: ke luar dari sumbu kain
      for (const [a, b, c, d] of T3) luar.push(...(s > 0 ? [a, b, c, b, d, c] : [a, c, b, b, c, d])); }
    // normal bersama untuk kain luar, tepi, dan dalam (posisinya satu larik), lalu dipisah per bahan
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setIndex([...luar, ...dalam]); g.computeVertexNormals(); const Nm = g.attributes.normal.array; for (const [sg, c] of [[1, 0], [-1, nc - 1]]) for (let t = 0; t < ntt; t++) for (const o_ of [0, n]) { const a = iL(c, t) + o_, b = (t < nv ? iS(sg, nu - 1, t) : iS(sg, nu - 1 - (t - nv + 1), nv - 1)) + o_, v = sat3([0, 1, 2].map((e) => Nm[3 * a + e] + Nm[3 * b + e])); Nm.set(v, 3 * a); Nm.set(v, 3 * b); }
    // sisi dalam dibelah tepat di tepi lipatan muka, jadi batas dua warnanya halus: di lipatan kain luar, selebihnya kain dalam
    const larik = [[P, 3, []], [UV, 2, []], [U1, 2, []], [W, 4, []], [Nm, 3, []]], titikBaru = new Map(), isiDalam = [], tengahnya = (a, b) => {
      const kunci = Math.min(a, b) * total + Math.max(a, b); let v = titikBaru.get(kunci); if (v != null) return v; v = total + titikBaru.size; titikBaru.set(kunci, v); const f = lewat[a - n] / (lewat[a - n] - lewat[b - n]);
      for (const [A, m, T_] of larik) for (let e = 0; e < m; e++) T_.push(A[m * a + e] * (1 - f) + A[m * b + e] * f); return v; };
    for (let i = 0; i < dalam.length; i += 3) {
      const T3 = [dalam[i], dalam[i + 1], dalam[i + 2]], s = T3.map((k) => lewat[k - n] > 0), m = s[0] + s[1] + s[2]; if (m === 0 || m === 3) { (m ? isiDalam : luar).push(...T3); continue; }
      const j = s.indexOf(m === 1), a = T3[j], b = T3[(j + 1) % 3], c = T3[(j + 2) % 3], ab = tengahnya(a, b), ac = tengahnya(a, c); (m === 1 ? isiDalam : luar).push(a, ab, ac); (m === 1 ? luar : isiDalam).push(ab, b, c, ab, c, ac);
    }
    const [P_, UV_, U1_, W_, N_] = larik.map(([A, , T_]) => { const R = new Float32Array(A.length + T_.length); R.set(A); R.set(T_, A.length); return R; });
    meshKupluk(P_, UV_, U1_, W_, luar, mats.Kupluk.luar, 'Kupluk', 'Kupluk', N_); meshKupluk(P_, UV_, U1_, W_, isiDalam, mats.KuplukDalam.luar, 'KuplukDalam', 'KuplukDalam', N_); g.dispose();
    if (B.letak && shadows) {                  // bayangan jatuh di punggung dibentuk salinan kain yang dirapatkan ke badan: pendek dan menempel di kupluknya, tidak melebar sampai lubang lengan
      // jarak ke punggung hanya sah tepat di titik kisinya (99 = tidak di atas punggung), jadi tarikannya dihitung per titik kisi lalu dirata-ratakan; yang di dekat bahu tidak boleh melewati garis leher belakang
      const Q = Float32Array.from(M), I2 = [], zl = kainDi('belakang', tengahPola('belakang'), Math.max(...kerah.kupluk.garis_pola.belakang.flat().map((p) => p[1])) + 1, new Float64Array(16))[2];
      const tarikan = (ambil, a1, b1) => { const Y = b1 + 1, T4 = new Float32Array((a1 + 1) * Y), luarnya = new Uint8Array((a1 + 1) * Y); for (let a = 0; a <= a1; a++) { let p = 0; for (let b = 0; b <= b1; b++) { const d = ambil(a, b)[2]; if (d < 50) p = 0.0055 * Math.max(0, d); else luarnya[a * Y + b] = 1; T4[a * Y + b] = p; } } return (u, v, k) => { const a = Math.min(Math.floor(u), a1 - 1), b = Math.min(Math.floor(v), b1 - 1), f = u - a, h = v - b; let s = 0, l = false; for (const [x, y, w] of [[0, 0, (1 - f) * (1 - h)], [1, 0, f * (1 - h)], [0, 1, (1 - f) * h], [1, 1, f * h]]) if (w > 1e-6) { const q = (a + x) * Y + b + y; s += w * T4[q]; l = l || !!luarnya[q]; } Q[3 * k + 2] += l ? jepit(zl - M[3 * k + 2], 0, s) : s; }; };
      const tS = tarikan(B.letak[0], na, nb), tL = tarikan(B.letak[1], ns, nt); for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) for (const sg of [1, -1]) tS(us[i], vs[j], iS(sg, i, j)); for (let c = 0; c < nc; c++) for (let t = 0; t < ntt; t++) tL(cs[c] <= ns ? cs[c] : 2 * ns - cs[c], ts[t], iL(c, t));
      const kotak4 = (a, b, c, d) => I2.push(a, b, c, b, d, c); for (const sg of [1, -1]) for (let i = 0; i < nu - 1; i++) for (let j = 0; j < nv - 1; j++) kotak4(iS(sg, i, j), iS(sg, i + 1, j), iS(sg, i, j + 1), iS(sg, i + 1, j + 1)); for (let c = 0; c < nc - 1; c++) for (let t = 0; t < ntt - 1; t++) kotak4(iL(c, t), iL(c + 1, t), iL(c, t + 1), iL(c + 1, t + 1));
      for (const m of grupKupluk.children) if (m.name === 'Kupluk' || m.name === 'KuplukDalam') m.castShadow = false; const gb = new THREE.BufferGeometry(); gb.setAttribute('position', new THREE.BufferAttribute(Q, 3)); gb.setIndex(I2); const b = new THREE.Mesh(gb, bahanBayangKupluk); b.name = 'KuplukBayang'; b.castShadow = true; b.raycast = () => {}; grupKupluk.add(b);
    }
  }
  // ritsleting: pita di rompi (dijahit), gigi berselang-seling, kepala; separuh yang di kupluk hanya ada selagi kupluknya terpasang
  function ritsKupluk(K, B) {
    const L = K.L, LG = 0.5, JR = 0.125, NR = naikRits(), H0 = 0.13 + NR, P = [], U = [], U1 = [], W = [], idx = [];
    // pita di rompi: [jarak dari gigi, tinggi, gelap]
    const pr = [[-1.0, -0.03, 0.5], [-0.985, 0.05, 0.62], [-0.95, 0.105, 0.85], [-0.88, 0.125, 1], [-0.72, 0.115, 1], [-0.56, 0.13, 1], [-0.36, 0.13, 0.9], [-0.2, 0.125, 0.6], [0.0, 0.12, 0.42], [0.08, 0.1, 0.4], [0.1, 0.0, 0.3], [0.1, -0.03, 0.3]], np = pr.length, st = [-0.46, -0.45, -0.42, -0.36, -0.25]; for (let s = 0; s < L; s += 0.25) st.push(s); st.push(L, L + 0.25, L + 0.36, L + 0.42, L + 0.45, L + 0.46);
    st.forEach((s, i) => pr.forEach(([e, t, a]) => { const tepi = Math.min(s + 0.46, L + 0.46 - s), tt = t < 0 ? t : (t + NR) * (tepi < 0.005 ? -0.2 : tepi < 0.02 ? 0.45 : tepi < 0.06 ? 0.85 : 1), g = K.garis(s, e, tt); P.push(...g.p); U.push((125 + e) / S, (84 + s) / S); U1.push((e + 0.72) / 100, (s + 0.46) / 100); W.push(a, 0, 0, 1); }));
    for (let i = 0; i < st.length - 1; i++) for (let c = 0; c < np - 1; c++) { const a = i * np + c, b = a + np; idx.push(a, b, a + 1, b, b + 1, a + 1); }
    luruskan(P, idx, K.garis(L / 2, -0.7).n, (Math.floor(st.length / 2) * np + 4)); meshKupluk(P, U, U1, W, idx, mats.PitaKupluk.luar, 'Ritsleting', 'KuplukPitaRompi');
    // gigi: balok kecil dengan punggung menyempit, sama dengan ritsleting depan
    const GP_ = [], GW = [], GI = [], balok = (c, x, y, z, a, b, t, w) => { const o_ = GP_.length / 3; for (const [i, j, k] of [[-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1], [-0.8, -0.7, 1], [0.8, -0.7, 1], [0.8, 0.7, 1], [-0.8, 0.7, 1]]) { for (let e = 0; e < 3; e++) GP_.push(c[e] + x[e] * i * a + y[e] * j * b + z[e] * k * t); GW.push(k < 0 ? 0.35 * w : w, 0, 0, 1); } const hadap = silang3(x, y).reduce((v, q, e) => v + q * z[e], 0) > 0; for (const f of [[4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]]) { const [p, q, r_, s] = hadap ? f : [...f].reverse(); GI.push(o_ + p, o_ + q, o_ + r_, o_ + p, o_ + r_, o_ + s); } };
    const bingkai = (s, e, t) => { const a = K.garis(s, e, t), b = K.garis(s + 0.1, e, t), c = K.garis(s, e + 0.1, t), y = sat3(b.p.map((v, i) => v - K.garis(s - 0.1, e, t).p[i])), x = sat3(c.p.map((v, i) => v - a.p[i])); return { p: a.p, n: a.n, x, y }; }, MG = B ? 1 : 2;
    const jg = Math.floor(L / JR); for (let i = 0; i < jg; i++) { const sg = i % 2 ? 1 : -1; if (sg > 0 && !B) continue; const f = bingkai((i + 0.5) * JR, sg * 0.27 * LG, H0 + 0.1); balok(f.p, f.x, f.y, f.n, 0.0036 * LG, 0.004 * JR * (MG === 2 ? 1.05 : 1), 0.001, 1); }
    { const f = bingkai(L - 0.02, B ? 0 : -0.14, H0 + 0.1); balok(f.p, f.x, f.y, f.n, B ? 0.0032 : 0.0018, 0.0016, 0.0013, 1); }
    { const g = datar(GP_, GW, GI); meshKupluk(g.P, null, null, g.W, g.I, mats.Gigi.luar, 'Ritsleting', 'KuplukGigi', g.N); }
    // kepala ritsleting di ujung depan kiri, penariknya menggantung mengikuti permukaan kain
    { const f = bingkai(0.75, 0, H0 + 0.14), P2 = [], W2 = [], I2 = [], N2 = [], elip = (c, x, y, z, a, b, t, p = 4, nu = 16, nv = 8) => { const o_ = P2.length / 3, f_ = (v) => Math.sign(v) * Math.abs(v) ** (2 / p), fn = (v) => Math.sign(v) * Math.abs(v) ** (2 - 2 / p); for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const v = -Math.PI / 2 + (Math.PI * j) / nv, u = -Math.PI + (2 * Math.PI * i) / nu, X = f_(Math.cos(v)) * f_(Math.cos(u)), Y = f_(Math.cos(v)) * f_(Math.sin(u)), Z = f_(Math.sin(v)), nx = (fn(Math.cos(v)) * fn(Math.cos(u))) / a, ny = (fn(Math.cos(v)) * fn(Math.sin(u))) / b, nz = fn(Math.sin(v)) / t; for (let e = 0; e < 3; e++) P2.push(c[e] + x[e] * X * a + y[e] * Y * b + z[e] * Z * t); N2.push(...sat3([0, 1, 2].map((e) => x[e] * nx + y[e] * ny + z[e] * nz))); W2.push(1, 1, 1, 1); } const hadap = silang3(x, y).reduce((v, q, e) => v + q * z[e], 0) > 0; for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a_ = o_ + j * (nu + 1) + i, b_ = a_ + nu + 1; I2.push(...(hadap ? [a_, a_ + 1, b_, a_ + 1, b_ + 1, b_] : [a_, b_, a_ + 1, a_ + 1, b_, b_ + 1])); } }, tb = (c, z, h) => c.map((v, e) => v + z[e] * h);
      elip(tb(f.p, f.n, 0.0006), f.x, f.y, f.n, 0.0043, 0.0056, 0.0021, 3.5); elip(tb(f.p, f.n, 0.0030), f.x, f.y, f.n, 0.0012, 0.0040, 0.0010, 3, 12, 6);
      const g0 = [0, -1, 0], h = f.n[1] * -1, g = sat3(g0.map((v, e) => v - f.n[e] * h)), l = silang3(g, f.n), c = f.p.map((v, e) => v + f.n[e] * 0.0033 + g[e] * 0.0112); elip(c, l, g, f.n, 0.0025, 0.0108, 0.0007, 5); elip(c.map((v, e) => v + g[e] * 0.0048 + f.n[e] * 0.0005), l, g, f.n, 0.0016, 0.0036, 0.0005, 4, 12, 6); meshKupluk(P2, null, null, W2, I2, mats.Kepala.luar, 'Kepala', 'KuplukKepala', N2); }
    if (!B) return;
    // pita di kupluk: dari gigi melengkung naik ke dalam kaki kain kupluk (dua muka)
    const { na, nb, ns, nt, I } = K, ub = (L - I.lebar_lajur_cm) / 2, kaki = (s, w) => { const v = w / K.pola(0, 1)[1], p = []; if (s <= ub || s >= L - ub) { const kiri = s <= ub; B.sisi(((kiri ? s : L - s) / ub) * na, v, p); if (!kiri) p[0] *= -1; } else B.lajur(((s - ub) / I.lebar_lajur_cm) * 2 * ns, v, p); return p; };
    const nb_ = 9, P3 = [], U3 = [], V3 = [], W3 = [], I3 = [], ss_ = []; for (let s = 0.02; s < L; s += 0.25) ss_.push(s); ss_.push(L - 0.02);
    for (const muka of [1, -1]) { const o_ = P3.length / 3; ss_.forEach((s) => { const a = K.garis(s, 0.06, H0 + 0.02), b = K.garis(s, 0.34, H0 + 0.08), c = kaki(s, 0.34), d = kaki(s, 0.62), ke = [0, 1, 2].map((e) => d[e] - c[e]), c1 = c.map((v, e) => v - ke[e] * 0.9), T3 = [], titik = (t) => { const m = 1 - t; return [0, 1, 2].map((e) => m * m * m * a.p[e] + 3 * m * m * t * b.p[e] + 3 * m * t * t * c1[e] + t * t * t * d[e]); }; for (let i = 0; i < nb_; i++) T3.push(titik(i / (nb_ - 1)));
        const y = sat3(K.garis(s + 0.1, 0, 0).p.map((v, e) => v - K.garis(s - 0.1, 0, 0).p[e])); T3.forEach((p, i) => { const x = sat3([0, 1, 2].map((e) => T3[Math.min(nb_ - 1, i + 1)][e] - T3[Math.max(0, i - 1)][e])), n_ = silang3(x, y); P3.push(...p.map((v, e) => v + n_[e] * 0.0003 * muka)); U3.push((128 + i * 0.09) / S, (84 + s) / S); V3.push(0.05, 0); W3.push(i < 2 ? 0.55 : i > 6 ? 0.7 : 0.92, 0, 0, 1); }); });
      for (let i = 0; i < ss_.length - 1; i++) for (let c = 0; c < nb_ - 1; c++) { const a = o_ + i * nb_ + c, b = a + nb_; I3.push(...(muka > 0 ? [a, a + 1, b, b, a + 1, b + 1] : [a, b, a + 1, b, b + 1, a + 1])); } }
    meshKupluk(P3, U3, V3, W3, I3, mats.PitaKupluk.luar, 'Ritsleting', 'KuplukPitaKupluk');
  }
  function luruskan(P, idx, n, k) {            // muka segitiga dibalik bila menghadap ke dalam (n = arah luar di dekat titik k)
    const t = idx.findIndex((v, i) => i % 3 === 0 && [v, idx[i + 1], idx[i + 2]].includes(k)), g = (i) => [P[3 * i], P[3 * i + 1], P[3 * i + 2]], A = g(idx[t]), v = silang3(g(idx[t + 1]).map((x, e) => x - A[e]), g(idx[t + 2]).map((x, e) => x - A[e])); if (v[0] * n[0] + v[1] * n[1] + v[2] * n[2] < 0) for (let i = 0; i < idx.length; i += 3) { const z = idx[i]; idx[i] = idx[i + 1]; idx[i + 1] = z; }
  }
  function datar(P, W, I) {                    // tiap muka bertepi tajam: titiknya sendiri
    const H = { P: [], W: [], I: [], N: [] }, g = (i) => [P[3 * i], P[3 * i + 1], P[3 * i + 2]]; for (let i = 0; i < I.length; i += 3) { const [a, b, c] = [I[i], I[i + 1], I[i + 2]], A = g(a), v = sat3(silang3(g(b).map((x, e) => x - A[e]), g(c).map((x, e) => x - A[e]))); for (const q of [a, b, c]) { H.I.push(H.P.length / 3); H.P.push(...g(q)); H.N.push(...v); H.W.push(W[4 * q], W[4 * q + 1], W[4 * q + 2], W[4 * q + 3]); } } return H;
  }
  // bayangan kupluk di kain badan di bawahnya (dipanggil gambarBayang)
  function bayangKupluk(x, k) {
    if (!TK || kupluk.keadaan === 'lepas') return; const B = TK.bentuk[kupluk.keadaan].bayang; x.save(); x.shadowBlur = 0; x.shadowColor = 'transparent'; x.globalCompositeOperation = 'lighten'; x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
    for (const [pn, [x0, y0, nx, ny]] of Object.entries(TK.I.bayang.panel)) { const c = document.createElement('canvas'), g = c.getContext('2d'), d = (c.width = nx, c.height = ny, g.createImageData(nx, ny)), r = info.pola[pn].rect_cm; B[pn].forEach((v, i) => { d.data[4 * i] = 255 * v; d.data[4 * i + 3] = 255; }); g.putImageData(d, 0, 0); x.save(); x.beginPath(); x.rect((r[0] - 1.2) * k, (r[1] - 1.2) * k, (r[2] + 2.4) * k, (r[3] + 2.4) * k); x.clip(); x.drawImage(c, (x0 - 0.5) * k, (y0 - 0.5) * k, nx * k, ny * k); x.restore(); }
    x.restore();
  }
  // bingkai pandangan: kupluk yang dipakai menambah tinggi model, jadi kameranya mundur dan naik sedikit
  const tambahKupluk = () => (TK && kupluk.keadaan === 'dipakai' ? 0.3 : 0);
  // opt: null / false = tanpa kupluk; true = pakai (keadaan terakhir); { keadaan } = pakai dengan keadaan itu. Kembali getKupluk()
  async function setKupluk(opt) {
    const dulu = JSON.stringify(getKupluk()), atas = tambahKupluk(), ke = ++kuplukKe; if (opt && opt !== true && opt.keadaan && !KEADAAN_KUPLUK.includes(opt.keadaan)) return getKupluk();
    if (opt) { const k = kerah; if (!kuplukMuat.get(k.id)?.isi) await muatKupluk(k); if (ke !== kuplukKe) return getKupluk(); if (k !== kerah && !kuplukMuat.get(kerah.id)?.isi) await muatKupluk(kerah); if (ke !== kuplukKe) return getKupluk(); }
    kupluk.on = !!opt; if (opt?.keadaan) kupluk.keadaan = opt.keadaan; if (JSON.stringify(getKupluk()) === dulu && (!opt || TK)) return getKupluk();
    bangunKupluk(); if (kupluk.on !== !!JSON.parse(dulu)) sakuKupluk(); gambarBayang(letakSemua()); if (tambahKupluk() !== atas) bingkaiUlang(); requestRender(); return getKupluk();
  }
  // null = tanpa kupluk
  const getKupluk = () => (kupluk.on ? { keadaan: kupluk.keadaan } : null);
  function pasangBahan(c) {                    // bahan & penanda satu mesh dari GLB (nama bahannya = bagian_sisi)
    const [part, side] = (c.material.name || '').split('_'); c.castShadow = c.receiveShadow = shadows; if (!mats[part]) return;
    c.material.dispose(); c.material = (side === 'Dalam' && mats[part].dalam) || mats[part].luar; c.userData.part = part; c.userData.outer = side !== 'Dalam';
  }
  function pasang(root) {
    meshes.length = 0;
    root.traverse((c) => {
      if (!c.isMesh) return;
      pasangBahan(c); if (c.userData.part) meshes.push(c);
    });
    if (isi) { model.remove(isi); isi.traverse((c) => { if (c.isMesh) c.geometry.dispose(); }); }
    isi = root; model.add(root); for (const w of wujud.values()) meshes.push(...w.jala);
    relief.grup = []; relief.gen++;           // lapisan bordir timbul ikut mesh lama: dibangun ulang di updateDesign berikutnya
  }
  pasang(gltf.scene); tepi = tepiAwal; muatPustaka(gltfSaku.scene); bangunLidah();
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
  const panLim = size.clone().multiplyScalar(0.5), panMin = panLim.clone().negate();      // titik pusat pandangan tidak bisa keluar dari model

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
  const fitDist = () => jarakPas || (Math.max(size.y + naikBingkai, size.x / camera.aspect) * (gantunganAktif ? 0.68 : +o.bingkai || 0.6)) / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  camera.position.set(0, size.y * 0.05, fitDist());
  controls.update();

  const SUDUT_GANTUNG = { depan: 0, belakang: Math.PI, kiri: -Math.PI / 2, kanan: Math.PI / 2 };

  function setView(name, ms = 650) {
    if (goyang) { goyang.putarKe(SUDUT_GANTUNG[name] ?? 0); name = 'depan'; }      // tergantung: gantungannya yang diputar, kamera ke depan
    const dir = new THREE.Vector3(...(jarakPas ? [0, 0, 1] : VIEWS[name] || VIEWS.depan)).normalize();
    const tFrom = controls.target.clone(), from = camera.position.clone().sub(tFrom), to = dir.multiplyScalar(fitDist());      // geseran kanvas ikut kembali ke tengah
    let t0 = null;
    viewAnim = (t) => {
      t0 ??= t; const k = Math.min(1, (t - t0) / Math.max(1, ms)), e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
      controls.target.copy(tFrom).lerp(pusat, e);
      orbitLerp(from, to, e, camera.position).add(controls.target);
      if (k >= 1) viewAnim = null;
    };
  }
  // kupluk naik / turun: titik pusat dan jarak kamera menyesuaikan, arah pandangnya tetap
  function bingkaiUlang(ms = 500) {
    const d = fitDist(); naikBingkai = tambahKupluk(); const y = naikBingkai / 2, dy = y - pusat.y, k = fitDist() / d; pusat.y = y; panLim.y = size.y / 2 + naikBingkai;
    const tFrom = controls.target.clone(), tTo = tFrom.clone().setY(tFrom.y + dy), a = camera.position.clone().sub(tFrom), b = a.clone().multiplyScalar(k); let t0 = null;
    viewAnim = (t) => { t0 ??= t; const q = Math.min(1, (t - t0) / Math.max(1, ms)), e = q * q * (3 - 2 * q); controls.target.lerpVectors(tFrom, tTo, e); orbitLerp(a, b, e, camera.position).add(controls.target); if (q >= 1) viewAnim = null; };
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
  // --- garis jahitan mendatar di dada / punggung (seperti PDH): kain badan di atas garis bisa beda warna ---
  // Badan rompinya sendiri polos: garis ini satu-satunya jahitan mendatar, digambar shader dari kisi garis badan, jadi bisa di tinggi berapa pun dan bisa dilepas.
  // Garis punggung yang berada di dekat tepi celah ventilasi mendatar menyatu dengan tepi celahnya: kain atas yang terangkat seluruhnya memakai warna atas.
  const { depan: GPd, belakang: GPb } = info.pilihan.garis_jahitan, GP = { depan: GPd, belakang: GPb }, TOP_PARTS = { BadanAtasDepan: 'depan', BadanAtasBelakang: 'belakang' }, seams = {}, NX = 600, DX = S / NX, dataAtas = new Float32Array(NX * 4);
  for (const sisi in GP) seams[sisi] = { on: false, heightCm: GP[sisi].turun_cm.bawaan, color: null }; for (let i = 0; i < NX; i++) dataAtas[4 * i] = -999;
  const texAtas = new THREE.DataTexture(dataAtas, NX, 1, THREE.RGBAFormat, THREE.FloatType); texAtas.colorSpace = THREE.NoColorSpace; texAtas.needsUpdate = true; shared.uAtas.value = texAtas;
  let sigPundak = '', pundak = { depan: null, belakang: null };      // keadaan garis yang terpasang; null = garisnya tidak dipakai
  function ukurGaris(C) {                      // letak tiap garis yang dipakai: Y(panel, x) = tinggi garis di pola, garis = jahitan yang harus digambar
    const a = ukurAcuan(), H = { depan: null, belakang: null };
    for (const sisi in GP) {
      const s = seams[sisi], g = GP[sisi]; if (!s.on) continue; permukaan.ambil(g.pola[g.pola.length - 1], g.x_acuan_cm, g.y_atas_pola_cm + s.heightCm, _h);
      H[sisi] = { tinggi: _h[1] * 100 - a.dasar, y: g.y_atas_pola_cm + s.heightCm, menyatu: false, J: {}, garis: [] };
    }
    const { depan: d, belakang: b } = H; if (b && C && C.k !== 3) b.menyatu = b.y > C.y0 - 3 && b.y < C.y0 + C.D + 3;
    if (d && b && !b.menyatu && Math.abs(d.tinggi - b.tinggi) < 0.6 && d.tinggi < permukaan.ambil('depan_kiri', 60.5, 41.5, _h)[1] * 100 - a.dasar) b.tinggi = d.tinggi;      // di bawah ketiak: garis depan & belakang bertemu di jahitan samping
    for (const sisi in H) {
      const h = H[sisi]; if (!h) continue; h.Y = (pn, x) => (h.menyatu ? C.y0 + C.D * bentukLancip(Math.abs(x - C.cx) / C.W) : h.J[pn].titik(x, 0)[1]);
      for (const pn of GP[sisi].pola) {
        const J = (h.J[pn] = jejakPita({ arah: 'mendatar', tinggi: h.tinggi }, pn, 1)), titik = h.menyatu ? (x, t) => [x, C.y0 - t] : J.titik, r0 = rentang({ pn, titik, p0: J.p0, p1: J.p1 }, 0); if (!r0) continue;
        const ruas = (dari, ke, jenis) => { const p0 = Math.max(r0[0], dari), p1 = Math.min(r0[1], ke); if (p1 - p0 < 0.3) return; const n = Math.max(2, Math.ceil((p1 - p0) / 0.6)), L = []; for (let i = 0; i <= n; i++) L.push(...titik(p0 + ((p1 - p0) * i) / n, 0)); L.jenis = jenis; L.awal = p0 * 10; h.garis.push(L); };      // jenis 1 = sambungan kain + jahitan tindas 0,62 cm di atasnya (sisi kiri arah garis), 2 = sambungan saja
        if (h.menyatu) { ruas(-1e3, C.cx - C.W, 2); ruas(C.cx + C.W, 1e3, 2); } else ruas(-1e3, 1e3, 1);
      }
    }
    return H;
  }
  const garisMendatar = () => [...(pundak.depan?.garis || []), ...(pundak.belakang?.garis || [])];
  // dipanggil bangunCelah() dengan ukuran celah yang akan dipasang
  function aturPundak(C) {
    const sig = JSON.stringify([kerah.id, kunciDepan(), ...Object.values(seams).map((s) => s.on && s.heightCm), seams.belakang.on && C && [C.k, C.y0, C.D, C.W]]); if (sig === sigPundak) return; const dulu = pundak.depan || pundak.belakang; sigPundak = sig; pundak = ukurGaris(C); if (!dulu && !pundak.depan && !pundak.belakang) return;
    for (const sisi in GP) { const h = pundak[sisi]; for (const pn of GP[sisi].pola) { const r = rectPola(pn); for (let i = Math.floor((r[0] - (LD && pn === 'depan_kiri' ? 0 : 1)) / DX); i <= Math.ceil((r[0] + r[2] + 1) / DX); i++) { const x = (i + 0.5) * DX; dataAtas[4 * i] = h ? h.Y(pn, x) : -999; dataAtas[4 * i + 3] = h?.menyatu && Math.abs(x - C.cx) < C.W + 1 ? 20 : 0; } } }
    texAtas.needsUpdate = true; shared.uAtasLeher.value = pundak.belakang ? 1 : 0; if (potong.siap && !potong.diam) jahitanBerubah();      // garis jahitan badan ikut membatasi potongan warna
  }
  const atasDi = (x, y) => { const i = 4 * jepit(Math.floor(x / DX), 0, NX - 1); return y < 120 && dataAtas[i] > -900 && y < dataAtas[i] ? (x > 63 ? 'BadanAtasBelakang' : 'BadanAtasDepan') : null; };      // titik kanvas (cm) di atas garis?
  const sisiGaris = (sisi) => ({ punggung: 'belakang', depan_kiri: 'depan', depan_kanan: 'depan' })[sisi] || sisi, warnaAtas = () => Object.values(seams).find((s) => s.on && s.color)?.color;
  function warnaiAtas() { shared.uAtasF.value.set(seams.depan.color || colors.Badan || '#ffffff'); shared.uAtasB.value.set(seams.belakang.color || colors.Badan || '#ffffff'); if (colors.Badan) for (const p of IKUT_ATAS) if (!sendiri.has(p)) warnai(p, warnaAtas() || colors.Badan); requestRender(); }      // lidah bahu & kerah ikut warna atas sampai diberi warna sendiri
  // sisi: 'depan' | 'belakang'; { on, heightCm (cm turun dari bahu), color (null = ikut warna Badan) }
  function setSeam(sisi, opt = {}) {
    const s = seams[sisiGaris(sisi)], g = GP[sisiGaris(sisi)]; if (!s) return null; const lama = [s.on, s.heightCm].join(); if ('on' in opt) s.on = !!opt.on;
    if (opt.heightCm != null && isFinite(+opt.heightCm)) { const t = g.turun_cm; s.heightCm = jepit(+opt.heightCm, t.min, t.maks); }
    if ('color' in opt) s.color = opt.color || null; warnaiAtas(); if ([s.on, s.heightCm].join() !== lama) { bangunCelah(); terapkanSaku(); bangunPita(); } requestRender(); return getSeam(sisi);
  }
  // menyatu = garisnya sedang mengikuti tepi celah ventilasi; jejak = letak garis di kanvas (cm) per panel
  function getSeam(sisi) {
    const k = sisiGaris(sisi), s = seams[k], g = GP[k], h = pundak[k]; if (!s) return null;
    return { on: s.on, heightCm: s.heightCm, color: s.color, yCm: h?.menyatu ? h.Y(g.pola[0], g.x_acuan_cm) : g.y_atas_pola_cm + s.heightCm, minCm: g.turun_cm.min, maxCm: g.turun_cm.maks, bawaanCm: g.turun_cm.bawaan, pola: g.pola, part: g.bagian_warna, menyatu: !!h?.menyatu, jejak: h ? g.pola.map((pn) => { const [x, , w] = rectPola(pn), L = []; for (let i = 0; i <= 40; i++) { const q = x + (w * i) / 40, y = h.Y(pn, q); if (diPola(kerah.garis_pola[pn], q, y)) L.push([q, y]); } return L; }) : [] };
  }
  const sendiri = new Set();                 // bagian IKUT_BADAN yang sudah diberi warna sendiri
  function setPartColor(part, hex) {
    if (part === 'KuplukDalam') { if (hex) sendiri.add(part); else { sendiri.delete(part); hex = colors.Kupluk; } }
    if (IKUT_BADAN.includes(part)) { if (hex) sendiri.add(part); else { sendiri.delete(part); hex = (IKUT_ATAS.includes(part) && warnaAtas()) || colors.Badan; } }
    warnai(part, hex);
    if (part === 'Badan') for (const p of IKUT_BADAN) if (!sendiri.has(p)) warnai(p, hex);
    if (part === 'Badan' || KAIN_SAKU.includes(part)) warnaSakuUmum();
  }
  // satu bahan: dipakai bersama atau salinan milik satu saku (lihat bahanUntuk)
  const buatBahan = (part) => (FABRIC_PARTS.includes(part) ? makeMat(part, 'Luar') : part === 'Ritsleting' || part === 'Gigi' ? matRits(`${part}_Luar`, mats[part].luar.roughness) : mats[part].luar.clone());
  function warnaiBahan(part, m, hex) {
    m.color.set(hex); if (part === 'Ritsleting') m.color.multiplyScalar(0.68); if (part === 'Gigi') m.color.lerp(WHITE, 0.07);
    if (m.isMeshPhysicalMaterial && part !== 'Kancing') m.sheenColor.copy(m.color.clone().lerp(WHITE, 0.55).multiplyScalar(0.22));      // kilap lembut: warna kain yang memucat
  }
  function warnai(part, hex) {
    if (TOP_PARTS[part]) { setSeam(TOP_PARTS[part], { color: hex }); return; }
    const m = mats[part]; if (!m) return;
    colors[part] = hex; warnaiBahan(part, m.luar, hex);
    if (part === 'Badan') mats.Celah.luar.color.set(hex).multiplyScalar(0.10); if (part === 'Ritsleting') { warnaiBahan('Gigi', mats.Gigi.luar, hex); warnaiBahan('Ritsleting', mats.PitaKupluk.luar, hex); } if (part === 'Kupluk' && !sendiri.has('KuplukDalam')) warnai('KuplukDalam', hex);
    if (m.dalam) { m.dalam.color.set(hex).multiplyScalar(0.88); m.dalam.sheenColor.copy(m.luar.sheenColor).multiplyScalar(0.8); }   // sisi dalam sedikit lebih gelap
    if (part === 'Badan') { const v = mats.Ventilasi.luar; v.color.set(hex); v.sheenColor.copy(m.luar.sheenColor); }      // tepi lipatan ventilasi = kain badan
    if (part === 'Badan') warnaiAtas();        // bagian atas yang tidak diberi warna sendiri ikut warna badan
    requestRender();
  }
  // satu warna untuk semua kain, termasuk kain di atas garis jahitan dan saku yang punya warna sendiri
  function setFabricColor(hex) { for (const q of Object.values(seams)) q.color = null; let ubah = false; for (const e of daftar) if (e.warna) { e.warna = null; ubah = true; } for (const p of FABRIC_PARTS) setPartColor(p, hex); if (ubah) terapkanSaku(); }
  const getColors = () => { const c = { ...colors };      // termasuk bagian yang ikut warna badan
    for (const [p, sisi] of Object.entries(TOP_PARTS)) c[p] = seams[sisi].color || colors.Badan; return c; };
  setPartColor('Badan', o.colors.Badan || '#f4f3f0'); for (const p of ['Saku', 'TutupSaku']) setPartColor(p, o.colors[p] || colors.Badan); setPartColor('Kepala', o.colors.Kepala || '#b4b5b8');      // bawaan: semua putih
  for (const p of [...IKUT_BADAN, 'KuplukDalam']) if (o.colors[p]) setPartColor(p, o.colors[p]);

  // --- kerah: ganti model tanpa mengubah warna, saku maupun desain ---
  let gantiKe = 0;
  async function setKerah(id) {
    const k = KERAH.find((x) => x.id === id); if (!k) return false; if (k === kerah) return true;
    const giliran = ++gantiKe, [g, n, img, pm, tp] = await Promise.all([muatGlb(k), loadTex(k.jahitan_normal), loadImg(k.masker_pola), muatPermukaan(k), muatTepi(k), kunciTinggi(k) && muatTinggi(k), kupluk.on && muatKupluk(k)]);
    if (kunciTinggi(k)) await muatTinggi(k); if (kupluk.on) await muatKupluk(k); if (giliran !== gantiKe) return false;                                      // sudah ada pilihan yang lebih baru
    const rancang = potong.siap && potong.peta ? rancangAsal() : null; potong.diam = true;      // potongan warna dipasang lagi di pola kerah yang baru
    kerah = k; pasang(g.scene); permukaan = pm; tepi = tp; maskImg = img; const lama = stitchN; stitchN = n;
    for (const m of [...Object.values(mats).map((q) => q.luar), ...bahanSaku.values()]) if (m.normalMap === lama) m.normalMap = n;
    lama.dispose(); siapkanGarisBadan(k); pasangTinggi(); bangunLidah(); bangunKupluk(); bangunDepan(); bangunBelahan(); rapikanSemuaPita(); sesuaikanSakuKerah(); bangunCelah(true); terapkanSaku(true); bangunBis(true); bangunPita(true); potong.diam = false; polaBerubah(rancang); segarkanTanda(); return true;
  }
  const getKerah = () => kerah.id;
  function aturLabel(t) {
    if (!labelMesh || !t) return; const P = labelMesh.geometry.attributes.position; if (t.length !== P.array.length) return;
    P.array.set(t); P.needsUpdate = true; labelMesh.geometry.computeVertexNormals(); labelMesh.geometry.computeBoundingSphere();
  }
  // --- tinggi kerah (hanya kerah yang punya "tinggi" di rompi.json: kerah tinggi, 2 - 5 cm per 0,5 cm) ---
  // Tinggi bawaan ada di model utamanya. Tinggi lain = kain kerah + ritsleting depan + label + jalur tepi sendiri, dari satu berkas yang baru dimuat saat pertama kali dipakai.
  // Pilihannya diingat: kembali berlaku saat kerah itu dipakai lagi.
  let tinggiMau = Number.isFinite(+(o.tinggiKerah ?? NaN)) ? +o.tinggiKerah : null, tinggiKe = 0; const tinggiMuat = new Map(), PART_TINGGI = ['Kerah', 'Ritsleting', 'Gigi', 'Kepala'], grupTinggi = new THREE.Group(); grupTinggi.name = 'TinggiKerah'; model.add(grupTinggi);
  const tinggiPas = (k) => { const t = k.tinggi; return t ? jepit(Math.round((tinggiMau ?? t.bawaan_cm) / t.langkah_cm) * t.langkah_cm, t.min_cm, t.maks_cm) : null; };      // cm yang dipakai kerah k; null = kerahnya tidak punya pilihan tinggi
  const kunciTinggi = (k) => { const c = tinggiPas(k); return c == null || Math.abs(c - k.tinggi.bawaan_cm) < 0.01 ? '' : String(Math.round(c * 10)); };      // '20' .. '45'; kosong = tinggi bawaan
  function muatTinggi(k) {
    if (!tinggiMuat.has(k.id)) tinggiMuat.set(k.id, (async () => {
      const [g, b] = await Promise.all([loader.loadAsync(url(o.draco ? k.tinggi.glb_draco : k.tinggi.glb)), fetch(url(k.tepi.tinggi.berkas)).then((r) => r.arrayBuffer())]), node = {};
      for (const c of [...g.scene.children]) { c.traverse((m) => { if (m.isMesh) pasangBahan(m); }); node[c.name.slice(1)] = c; } return { node, D: new Int16Array(b), siap: true };
    })().then((d) => { tinggiMuat.get(k.id).isi = d; return d; }, (e) => { tinggiMuat.delete(k.id); throw e; })); return tinggiMuat.get(k.id);
  }
  function pasangTinggi() {
    const q = kunciTinggi(kerah), d = q ? tinggiMuat.get(kerah.id)?.isi : null, n = d?.node[q] || null;
    for (const c of [...grupTinggi.children]) { grupTinggi.remove(c); c.traverse((m) => { const i = meshes.indexOf(m); if (i >= 0) meshes.splice(i, 1); if (m.isMesh) m.geometry.dispose(); }); }
    isi.traverse((m) => { if (m.isMesh && PART_TINGGI.includes(m.userData.part)) m.visible = !n; }); if (n) { grupTinggi.add(n); n.traverse((m) => { if (m.isMesh) meshes.push(m); }); }
    aturLabel(n ? kerah.tinggi.label[q].titik : kerah.label_titik); jalurTinggi = n ? { D: d.D, jalur: kerah.tepi.tinggi.jalur[q], kunci: q } : null; tampilRits(); relief.gen++;
  }
  // cm (null = tinggi bawaan). Kembali tinggi yang terpasang, atau null bila kerah yang sedang dipakai tidak punya pilihan tinggi
  async function setTinggiKerah(cm) {
    const lama = tinggiMau, k = kerah, ke = ++tinggiKe; tinggiMau = cm == null || !Number.isFinite(+cm) ? null : +cm;
    if (kunciTinggi(k) && !tinggiMuat.get(k.id)?.isi) { try { await muatTinggi(k); } catch (e) { if (ke === tinggiKe) tinggiMau = lama; throw e; } if (ke !== tinggiKe || k !== kerah) return getTinggiKerah(); }
    pasangTinggi(); if (adaLapis()) { terapkanDepan(); return getTinggiKerah(); } bangunBis(true); if (fx.relief.length) updateDesign(); else requestRender(); return getTinggiKerah();
  }
  const getTinggiKerah = () => tinggiPas(kerah);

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
  const PRIORITAS = { TutupSaku: 3, Saku: 2 };      // UV yang bertumpuk: lapisan paling luar yang dipakai
  function bangunRelief() {
    hapusRelief();
    const k = pxPerCm, N = o.designSize, MMuv = 1 / (S * 10), sumber = meshes.filter((m) => m.userData.outer && FABRIC_PARTS.includes(m.userData.part) && tampil(m));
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
          const pr = sumber[mi].userData.celah ? (diKainCelah(u * S, v * S) ? 1.5 : 0) : sumber[mi].userData.belahan ? 1.2 : sumber[mi].userData.depan ? 1.3 : PRIORITAS[sumber[mi].userData.part] || 1; if (best >= 0 && pr <= best) continue;
          best = pr; pem[p] = mi; tri[p] = ti; bw[p * 3] = l0; bw[p * 3 + 1] = l1; bw[p * 3 + 2] = l2;
        }
        if (hm > 0 && pem[p] >= 0 && (daftarPita.length || C_)) {      // bordir yang tertutup pita / tepat di bukaan ventilasi tidak ditimbulkan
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
    const rect = opt.pola && info.pola[opt.pola] ? rectPola(opt.pola) : null;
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
        try { baru.bahan = buatBahanFx(src, w, h, { pxPerMm: k / 10, ...berat }); } catch (e) { console.warn('rompi3d: efek teknik dilewati untuk gambar ini', e); }
        fx.cache.set(src, simpan = baru);
      }
      bahan = simpan.bahan;
      if (bahan) {
        bahan.atur({ stitches: warna.map((c) => c.stitch), angles: warna.map((c) => +c.angle || 0), threads: warna.map((c) => c.thread || c.hex), cloth: P.cloth, border: P.border, rot, size: tebal });
        f = w / bahan.wPx; fx.n++; fx.sig += `${simpan.id}.${bahan.versi}:${opt.x},${opt.y},${Math.round(w)},${opt.pola || ''}${rect && LD ? rect[0] + rect[2] : ''};`;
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
      const [x, y, w, h] = rectPola(id);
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
    const hit = ray.intersectObjects(meshes.filter((m) => tampil(m) && !(badan && m.userData.saku != null)), false)[0];
    if (!hit || !hit.uv || (hit.object.userData.saku == null && (!hit.object.userData.outer || hit.object.userData.part !== 'Badan'))) return null;
    const xCm = hit.uv.x * S, yCm = hit.uv.y * S;
    const vent = hit.object.userData.saku == null && !badan ? ventDi(xCm, yCm) : null; if (vent) return { u: hit.uv.x, v: hit.uv.y, xCm, yCm, part: 'Ventilasi', colorPart: 'Badan', pola: panelAt(xCm, yCm), point: hit.point, potongan: potonganDi(xCm, yCm), ...vent };      // tepi celah ventilasi
    const pola = panelAt(xCm, yCm), celahSaku = !badan && hit.object.userData.saku == null ? sakuDi(pola, xCm, yCm) : null, part = celahSaku ? 'Saku' : hit.object.userData.part;
    return { u: hit.uv.x, v: hit.uv.y, xCm, yCm, part, colorPart: (part === 'Badan' && atasDi(xCm, yCm)) || part, pola, point: hit.point, saku: hit.object.userData.saku ?? celahSaku?.id ?? null, cermin: !!(celahSaku || hit.object.userData).cermin, potongan: hit.object.userData.saku != null && !hit.object.material.userData.uPotIkut?.value ? null : potonganDi(xCm, yCm) };      // colorPart: bagian warna di titik itu (badan atas bila di atas garis jahitan); potongan: nomor potongan warna (null = belum ada garis potong)
  }
  function screenshot({ scale = 2, type = 'image/png' } = {}) {
    const bertanda = tanda.visible; tanda.visible = false; aturShaderPot(true);      // garis bantu alat potong tidak ikut difoto
    const w = container.clientWidth, h = container.clientHeight, pr = renderer.getPixelRatio();
    renderer.setPixelRatio(Math.min(4, pr * scale)); renderer.setSize(w, h, false);
    syncLights(); renderer.render(scene, camera);
    const data = renderer.domElement.toDataURL(type);
    renderer.setPixelRatio(pr); renderer.setSize(w, h, false); tanda.visible = bertanda; requestRender();
    return data;
  }
  function dispose() {
    goyang?.lepas(); goyang = null;
    clearTimeout(tPita); clearTimeout(tPot); for (const q of pemanas.children) q.material.dispose(); cancelAnimationFrame(alat.rangka); shaderPot.buang = true; for (const c of shaderPot.contoh) c.dispose(); for (const [n, f] of PENDENGAR) container.removeEventListener(n, f, true); tanda.geometry.dispose(); matTanda.dispose(); klik.rt?.dispose(); for (const m of bahanKlik) m.dispose();
    renderer.setAnimationLoop(null); ro.disconnect(); controls.dispose();
    scene.traverse((c) => { if (c.isMesh) c.geometry.dispose(); });
    for (const m of Object.values(mats)) { m.luar.dispose(); m.dalam?.dispose(); } for (const m of bahanSaku.values()) m.dispose();
    [stitchN, texAtas, weaveN, weaveInN, shared.uPotong.value, shared.uPeta.value, garisBadan.tex, garisSaku.tex, bayangTex, grainTex, designTex, fx.texA, fx.texB, labelTex, scene.environment, ...[...tenunKotak.values()].map((t) => t.tex)].forEach((t) => t?.dispose());
    labelMesh?.material.dispose(); btnHole.dispose(); mkSkin.dispose(); mkSteel.dispose();
    pmrem.dispose(); renderer.dispose(); renderer.domElement.remove();
  }

  // --- pita: pita kain sungguhan (3D) yang dijahit melintang di badan sebelum saku, jadi lewat di bawah saku ---
  // Satu entri = { id 'p_..', bahan: 'nilon' | 'garis' (nilon bergaris reflektif) | 'reflektif' | 'kain' (bis kain), arah: 'mendatar' | 'tegak' (reflektif & kain), tinggi (mendatar: cm dari ujung bawah rompi ke tengah pita),
  //   x (tegak: cm dari garis tengah ke tengah pita di bahu, boleh sampai tepi bahu; selalu sepasang kiri & kanan), panjangCm (tegak: dari atas ke bawah, null = sampai ujung bawah), sisi: 'keduanya' | 'depan' | 'belakang', lebarCm, warna (nilon & kain),
  //   warna2 (bis kain saja: warna kedua, tanpa itu satu warna) & sambungan: { letak (mendatar: 0..100 % dari kiri ke kanan gambar badan depan; tegak: 0..100 % dari bawah ke atas), miring (-75..75 derajat, 0 = tegak lurus bisnya, + = condong seperti "/"), cermin (mendatar: tercermin di kiri & kanan) }, tepi: { posisi, warna, lebarCm } (reflektif) }
  const PITA = info.pita, daftarPita = [], wujudPita = new Map(), grupPita = new THREE.Group(); grupPita.name = 'Pita'; model.add(grupPita); let nomorPita = 0, acuan = null, sigPita = '[]';
  const TEBAL_PITA = { nilon: 0.0012, garis: 0.0012, reflektif: 0.0008, kain: 0.0011 }, warnaTepi = (id) => (REFLECTIVE.edgeColors.find((c) => c.id === id) || REFLECTIVE.edgeColors[0]).hex;
  const PANEL_PITA = { keduanya: ['depan_kanan', 'depan_kiri', 'belakang'], depan: ['depan_kanan', 'depan_kiri'], belakang: ['belakang'] };
  function ukurAcuan() {                       // tinggi model (cm) di letak pola depan: ujung bawah, tengah badan, atas saku dada, batas atas
    if (acuan?.kerah === kerah.id) return acuan; const y = (X, Y) => permukaan.ambil('depan_kiri', X, Y, _h)[1] * 100, k = y(46, 76); return (acuan = { kerah: kerah.id, dasar: k, tengah: y(46, 45.4) - k, dada: y(45, 25.2) - k, atas: y(47, 13.5) - k });
  }
  const tepiPita = (b) => { const t = b.tepi, w = b.bahan === 'reflektif' ? +t.lebarCm || 0 : 0; return [t.posisi === 'bawah' || t.posisi === 'keduanya' ? w : 0, t.posisi === 'atas' || t.posisi === 'keduanya' ? w : 0]; }, lebarPita = (b) => { const [a, c] = tepiPita(b); return b.lebarCm + a + c; };      // lebar seluruhnya, termasuk tepi stabilo
  const bisDi = (k) => (bis.jenis !== 'tanpa' && bis.letak[k] ? bis.lebarCm : 0);
  // pita tegak hanya dibatasi tepi kain. Tepi luar panel (lubang lengan, lalu jahitan sisi) per baris pola (0,25 cm mulai y0): X = letaknya di pola, arah = +1 / -1 (kanan / kiri pola = luar), u = baris ujung bahu; di atas ujung bahu tepinya diteruskan lurus
  const tepiLuar_ = new Map(), sisiPola = (pn) => Math.sign(permukaan.ambil(pn, info.pola[pn].rect_cm[0] + info.pola[pn].rect_cm[2] / 2, 50, _h)[0]);
  function tepiLuar(pn, sg) {
    const kunci = `${kerah.id}|${pn}|${sg}`; if (tepiLuar_.has(kunci)) return tepiLuar_.get(kunci); const P = kerah.garis_pola[pn], r = info.pola[pn].rect_cm, y0 = r[1] - 1, n = Math.ceil((r[3] + 2) * 4) + 1, X = new Float32Array(n), arah = Math.sign(permukaan.ambil(pn, pn === 'belakang' ? tengahPola(pn) : r[0] + r[2] / 2, 50, _h)[7] * sg) || 1; let atas = -1;
    for (let i = 0; i < n; i++) { const y = y0 + i / 4; let e = -1e9; for (let a = 0, c = P.length - 1; a < P.length; c = a++) if (P[c][1] > y !== P[a][1] > y) e = Math.max(e, arah * (P[c][0] + ((y - P[c][1]) * (P[a][0] - P[c][0])) / (P[a][1] - P[c][1]))); X[i] = e > -1e8 ? e : i ? X[i - 1] : -1e9; if (atas < 0 && e > -1e8) atas = i; }
    let u = atas; for (let i = atas; i < atas + 56; i++) if (X[i] > X[u]) u = i; let b = u; for (let i = u; i < u + 110; i++) if (X[i] < X[b]) b = i;      // u = ujung bahu (paling luar di 14 cm teratas), b = titik terdalam lubang lengan
    const m = (X[u + 9] - X[u + 1]) / 8; for (let i = 0; i <= u; i++) X[i] = X[u + 1] + m * (i - u - 1); const T = { X, y0, arah, u, b }; tepiLuar_.set(kunci, T); return T;
  }
  const sisaTepi = (b) => lebarPita(b) / 2 + 0.15 + bisDi('lengan');      // cm kain dari tengah pita ke tepi kain: tepi luar pita rata dengan tepi bahu (atau dengan reflektif lubang lengan)
  // garis sejajar tepi lubang lengan sejauh R cm: x = cm dari garis tengah di tiap baris pola, dari puncak bahu sampai titik terdalamnya lalu lurus ke bawah; puncak = x di jahitan bahu
  const garisTepi_ = new Map();
  function garisTepi(pn, sg, R) {
    const kunci = `${kerah.id}|${pn}|${sg}|${R.toFixed(3)}`; if (garisTepi_.has(kunci)) return garisTepi_.get(kunci); const { X, y0, arah, u, b } = tepiLuar(pn, sg), n = X.length, k = Math.floor(R * 4), x = new Float32Array(n), A = new Float32Array(n), G = 6, akhir = Math.min(n - 1, b + 40), P = kerah.garis_pola[pn]; let puncak = null, d = u;
    for (let i = 0; i <= akhir; i++) { let c = 1e9; for (let t = -k; t <= k; t++) { const j = i + t, q = j < 0 ? X[0] + (X[0] - X[1]) * -j : X[Math.min(j, n - 1)]; c = Math.min(c, q - Math.sqrt(R * R - (t * t) / 16)); } c *= arah; A[i] = permukaan.ambil(pn, c, y0 + i / 4, _h)[0] * sg * 100; if (puncak == null && diPola(P, c, y0 + i / 4)) puncak = i; }
    for (let i = 0; i <= akhir; i++) { let w = 0, v = 0; for (let t = -G; t <= G; t++) { const j = i + t, g = Math.exp(-0.5 * (t / 2) ** 2); w += g; v += g * (j < 0 ? 2 * A[0] - A[-j] : A[Math.min(j, akhir)]); } x[i] = v / w; if (i > u && x[i] < x[d]) d = i; }
    x.fill(x[d], d); const T = { x, y0, puncak: x[puncak ?? u] }; if (garisTepi_.size > 400) garisTepi_.clear(); garisTepi_.set(kunci, T); return T;
  }
  // cm dari garis tengah ke tengah pita tegak di tiap baris pola: lurus, dan di tempat lubang lengan masuk ke dalam pita ikut menyusuri tepinya supaya tidak terpotong, lalu lurus lagi ke bawah
  function jalurTegak(b, pn, sg, geser = 0) {
    const { x, y0 } = garisTepi(pn, sg, sisaTepi(b)), n = x.length, m = !geser && mauX.get(b)?.mau === Infinity ? 1e3 : b.x + geser, K = 0.12;
    return (y) => { const f = jepit((y - y0) * 4, 0, n - 1.001), i = Math.floor(f), e = x[i] + (x[i + 1] - x[i]) * (f - i), a = Math.min(m, e); return a - K * Math.log1p(Math.exp(-Math.abs(m - e) / K)); };      // peralihan dari lurus ke menyusuri tepi dibuat luwes
  }
  function batasPita(b) {                      // rentang letak yang boleh
    const a = ukurAcuan(), H = lebarPita(b), bulat = (v) => Math.round(v * 2) / 2; if (b.arah === 'tegak') return { letak: [bulat(Math.max(3, H / 2 + (LD ? Math.max(2, LD.s1 + 0.4) : 2))), Math.floor(Math.min(...[['depan_kiri', sisiPola('depan_kiri')], ['depan_kanan', sisiPola('depan_kanan')], ['belakang', 1], ['belakang', -1]].map(([pn, sg]) => garisTepi(pn, sg, sisaTepi(b)).puncak)) * 10) / 10], panjang: [10, 68] }; return { letak: [bulat(H / 2 + 1 + bisDi('bawah')), bulat(a.atas - H / 2)] };
  }
  const mauX = new WeakMap();                  // letak pita tegak yang diminta (Infinity = di tepi bahu): kembali ke situ saat pitanya disempitkan atau reflektif lubang lengannya dilepas
  function rapikanPita(b) {
    if (!(b.bahan in PITA.bahan)) b.bahan = 'nilon'; if (!PITA.bahan[b.bahan].arah.includes(b.arah)) b.arah = PITA.bahan[b.bahan].arah[0]; if (!(b.sisi in PANEL_PITA)) b.sisi = 'keduanya';
    const [w0, w1] = PITA.bahan[b.bahan].lebar_cm; b.lebarCm = Math.round(jepit(+b.lebarCm || PITA.bahan[b.bahan].lebar_bawaan, w0, w1) * 4) / 4; b.warna = b.warna || PITA.bahan[b.bahan].warna || PITA.warna; b.tepi = { posisi: 'tanpa', warna: 'oranye', lebarCm: 1, ...(b.tepi || {}) }; if (!REFLECTIVE.edgeColors.some((c) => c.id === b.tepi.warna)) b.tepi.warna = 'oranye';
    if (b.bahan === 'kain' && b.warna2) { const q = b.sambungan || {}, v = (n, asal) => (q[n] == null || !Number.isFinite(+q[n]) ? asal : +q[n]); b.sambungan = { letak: jepit(v('letak', 70), 0, 100), miring: jepit(v('miring', 45), -75, 75), cermin: !!q.cermin }; } else { delete b.warna2; delete b.sambungan; }
    const g = batasPita(b), a = ukurAcuan(); if (b.arah === 'tegak') { const w = mauX.get(b), x = Number.isFinite(+(b.x ?? 14)) ? +(b.x ?? 14) : 14, mau = w && w.x === b.x ? w.mau : x > g.letak[1] - 0.05 ? Infinity : x; b.x = jepit(mau, ...g.letak); mauX.set(b, { x: b.x, mau }); b.panjangCm = b.panjangCm == null || +b.panjangCm >= g.panjang[1] ? null : Math.max(g.panjang[0], +b.panjangCm); b.tinggi = null; } else { b.tinggi = jepit(+(b.tinggi ?? a.dada), ...g.letak); b.x = b.panjangCm = null; }
    return b;
  }
  // garis tengah pita di pola: mendatar c = Y(X), tegak c = X(Y); m = cm pola per cm kain ke arah lebar pita, luar = arah "atas" / "luar" di pola
  function jejakPita(b, pn, sg, geser = 0) {
    const r = rectPola(pn), tg = b.arah === 'tegak', p0 = (tg ? r[1] : r[0]) - 1, dp = 0.5, n = Math.ceil(((tg ? r[3] : r[2]) + 2) / dp) + 1, c = new Float32Array(n), m = new Float32Array(n), sr = new Float32Array(n), pj = new Float32Array(n), lo = (tg ? r[0] : r[1]) - 2, hi = lo + (tg ? r[2] : r[3]) + 4, jl = tg ? jalurTegak(b, pn, sg, geser) : null, tetap = tg ? 0 : (ukurAcuan().dasar + b.tinggi + geser) / 100, sasarDi = (p) => (tg ? (sg * jl(p)) / 100 : tetap);
    let v = 0.5 * (lo + hi), luar = -1; const sasar = sasarDi(r[1] + 0.6 * r[3]); if (tg) { let e = 1e9; for (let q = lo + 2; q < hi - 2; q += 1.5) { const d = Math.abs(permukaan.ambil(pn, q, r[1] + 0.6 * r[3], _h)[0] - sasar); if (d < e) { e = d; v = q; } } } else { let e = 1e9; for (let q = lo + 2; q < hi - 2; q += 1.5) { const d = Math.abs(permukaan.ambil(pn, r[0] + 0.5 * r[2], q, _h)[1] - sasar); if (d < e) { e = d; v = q; } } }
    const mulai = Math.floor(n * (tg ? 0.6 : 0.5)), cari = (i) => { const p = p0 + i * dp, sasar = sasarDi(p); for (let q = 0; q < 6; q++) { if (tg) permukaan.ambil(pn, v, p, _h); else permukaan.ambil(pn, p, v, _h); const d = tg ? -(_h[0] - sasar) / _h[7] : (_h[1] - sasar) / _h[11]; if (!Number.isFinite(d)) break; v = jepit(v + jepit(d, -2.5, 2.5), lo, hi); if (Math.abs(d) < 1e-3) break; } c[i] = v; };
    const v0 = v; for (let i = mulai; i < n; i++) cari(i); v = c[mulai] || v0; for (let i = mulai - 1; i >= 0; i--) cari(i);
    for (let i = 0; i < n; i++) { const l = (c[Math.min(n - 1, i + 1)] - c[Math.max(0, i - 1)]) / ((Math.min(n - 1, i + 1) - Math.max(0, i - 1)) * dp), p = p0 + i * dp; if (tg) permukaan.ambil(pn, c[i], p, _h); else permukaan.ambil(pn, p, c[i], _h); const s = (tg ? Math.hypot(_h[7], _h[8], _h[9]) : Math.hypot(_h[10], _h[11], _h[12])) * 100; m[i] = Math.sqrt(1 + l * l) / jepit(s, 0.8, 1.25); sr[i] = l; pj[i] = i ? pj[i - 1] + 0.5 * dp * (Math.sqrt(1 + l * l) + Math.sqrt(1 + sr[i - 1] ** 2)) : 0; if (tg && i === mulai) luar = Math.sign(_h[7] * sg) || 1; }
    const at = (A, p) => { const f = jepit((p - p0) / dp, 0, n - 1.001), i = Math.floor(f); return A[i] + (A[i + 1] - A[i]) * (f - i); }; return { pn, tg, luar, sepanjang: tg ? (p, d) => at(pj, p) + luar * d * at(sr, p) : (p) => p, titik: tg ? (p, d) => [at(c, p) + luar * d * at(m, p), p] : (p, d) => [p, at(c, p) - d * at(m, p)], jarak: tg ? (x, y) => ((x - at(c, y)) * luar) / at(m, y) : (x, y) => (at(c, x) - y) / at(m, x), p0, p1: p0 + (n - 1) * dp };
  }
  const diPola = (P, X, Y) => { let d = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if (P[j][1] > Y !== P[i][1] > Y && X < P[j][0] + ((Y - P[j][1]) * (P[i][0] - P[j][0])) / (P[i][1] - P[j][1])) d = !d; return d; };
  function rentang(J, d) {                     // bagian pita (baris d) yang ada di dalam pola: [awal, akhir]
    const q = Math.round(d * 1e4), M = (J.ingat ??= new Map()); if (!M.has(q)) M.set(q, hitungRentang(J, d)); return M.get(q)?.slice() || null;
  }
  function hitungRentang(J, d) {
    const P = kerah.garis_pola[J.pn], di = (p) => diPola(P, ...J.titik(p, d)); let baik = null, a = null; const L = 1;
    for (let p = J.p0; p <= J.p1 + L; p += L) { const k = p <= J.p1 && di(p); if (k && a == null) a = p; if (!k && a != null) { if (!baik || p - L - a > baik[1] - baik[0]) baik = [a, p - L]; a = null; } } if (!baik) return null;
    const tepi_ = (dlm, luar_) => { for (let q = 0; q < 9; q++) { const t = 0.5 * (dlm + luar_); if (di(t)) dlm = t; else luar_ = t; } return dlm; }; return [tepi_(baik[0], baik[0] - L), tepi_(baik[1], baik[1] + L)];
  }
  // letak yang dipakai: pita tidak boleh menutup bukaan ventilasi, jadi digeser seperlunya (cm)
  function pitaDiCelah(b, C) {                 // pita tegak di samping celah tegak: lo / hi = letak terdekat di sisi dalam / luarnya, x0 = letak sekarang di ujung bawah celah, xE = paling luar yang mungkin, tepi = sedang menyusuri tepi lubang lengan
    const H = lebarPita(b), sela = 1.3 + H / 2, lo = C.xs - 2 - H / 2, hi = C.xs + sela, J = jalurTegak(b, 'belakang', 1), x0 = J(C.yc + C.hl), x1 = J(C.yc - C.hl), xE = jalurTegak({ ...b, x: 99 }, 'belakang', 1)(C.yc + C.hl);
    return { lo, hi, x0, xE, sela, kena: x1 > lo && x0 < hi - 0.02, luar: x0 - lo >= hi - x0, tepi: x0 < b.x - 0.15 || mauX.get(b)?.mau === Infinity };
  }
  function hindariCelah(b) {
    const C = C_, H = lebarPita(b); if (!C || b.sisi === 'depan') return { geser: 0, lapis: 'atas' };
    if (b.arah === 'tegak') {
      if (C.k !== 3) return { geser: 0, lapis: 'atas' }; const p = pitaDiCelah(b, C); return { geser: p.kena ? (p.luar && p.hi <= p.xE + 0.02 ? p.hi : p.lo) - b.x : 0, lapis: 'atas' };
    } if (C.k === 3) return { geser: 0, lapis: 'atas' };
    const J = jejakPita(b, 'belakang', 1); let bawah = 1e9, atas = -1e9; for (let q = -C.W + 0.5; q < C.W; q += 1) { const x = C.cx + q, s0 = celahDi(...J.titik(x, -H / 2), C)[0], s1 = celahDi(...J.titik(x, H / 2), C)[0]; bawah = Math.min(bawah, s0); if (!C.D || Math.abs(q) > 0.3 * C.W) atas = Math.max(atas, s1); }
    const naik = 1.5 - bawah, turun = atas + 0.35; return naik <= 0 ? { geser: 0, lapis: 'atas' } : turun <= 0 ? { geser: 0, lapis: 'bawah' } : naik < turun ? { geser: naik, lapis: 'atas' } : { geser: -turun, lapis: 'bawah' };
  }
  function kainPita(pn, x, y, k, lapis) {      // seperti kainDi(), ditambah kain ventilasi yang terangkat dan lipatan belahan; kembali tinggi kain (m)
    kainDi(pn, x, y, k); if (pn !== 'belakang') return 0; const lp = lipatanDi(x, y); if (!C_ || lapis !== 'atas') return lp; const [s, , e] = celahDi(x, y); return lp + (s < 0 || e <= 0 || s > C_.HZ ? 0 : angkat(x, y));
  }
  // rentang tiap baris dipotong di bukaan ventilasi & belahan -> daftar ruas { r: [awal, akhir, awal utuh?, akhir utuh?] per baris, a, b: jenis ujungnya }
  function potongPita(J, lapis, R) {
    let L = potongCelah(J, lapis, R); if (J.tg || J.pn !== 'belakang') return L; const cx = tengahPola('belakang'), e = R.map((q) => { const v = bukaan(J.titik(cx, q.d)[1]); return v && v + 0.05; }); if (!e.some((v) => v > 0)) return L;
    return L.flatMap((u) => { const m = R.length >> 1; if (u.r[m][0] > cx || u.r[m][1] < cx) return [u]; return [{ r: u.r.map((q, i) => [q[0], Math.max(q[0], cx - e[i]), q[2], e[i] <= 0]), a: u.a, b: 'celah' }, { r: u.r.map((q, i) => [Math.min(q[1], cx + e[i]), q[1], e[i] <= 0, q[3]]), a: 'celah', b: u.b }]; });
  }
  function potongCelah(J, lapis, R) {
    const C = C_, utuh = [{ r: R.map((q) => q.g), a: 'tepi', b: 'tepi' }]; if (!C || J.pn !== 'belakang') return utuh; const iris = (f, a, b) => ({ r: R.map((q) => { const z = f(q.d, q.g), u = C.k === 3 && !J.tg && [-1, 1].some((sg) => Math.abs(J.titik(C.cx + sg * C.xs, q.d)[1] - C.yc) >= C.hl); return z[1] - z[0] > 0.05 ? [z[0], z[1], u, u] : [z[0], z[0], u, u]; }), a, b });
    if (C.k === 3) {
      if (J.tg) return utuh; const x = (d, sg, dl) => { const X = C.cx + sg * C.xs, y = J.titik(X, d)[1], q = (y - C.yc) / C.hl; return Math.abs(q) >= 1 ? X : X - sg * (dl ? C.gap * (1 - q * q) : 0); };
      return [iris((d, g) => [g[0], Math.min(g[1], x(d, -1, false))], 'tepi', 'celah'), iris((d, g) => [Math.max(g[0], x(d, -1, true)), Math.min(g[1], x(d, 1, true))], 'celah', 'celah'), iris((d, g) => [Math.max(g[0], x(d, 1, false)), g[1]], 'celah', 'tepi')];
    }
    if (J.tg) { const y = (d, g) => { let lo = g[0], hi = g[1]; const s = (p) => celahDi(...J.titik(p, d))[0]; if (s(lo) < 0 || s(hi) > 0) return null; for (let q = 0; q < 14; q++) { const t = 0.5 * (lo + hi); if (s(t) > 0) lo = t; else hi = t; } return celahDi(...J.titik(lo, d))[2] > 0 ? lo : null; };
      if (R.some((q) => y(q.d, q.g) == null)) return utuh; return [iris((d, g) => [g[0], y(d, g) - 0.03], 'tepi', 'celah'), iris((d, g) => [y(d, g) - 0.4, g[1]], 'selip', 'tepi')]; }
    if (lapis === 'atas' || !C.D) return utuh;
    const x = (d, sg) => { const s = (q) => celahDi(...J.titik(C.cx + sg * q, d))[0]; if (s(0) <= 0.3) return C.cx; let lo = 0, hi = C.W; for (let q = 0; q < 14; q++) { const t = 0.5 * (lo + hi); if (s(t) > 0.3) lo = t; else hi = t; } return C.cx + sg * lo; };      // pita di bawah ujung lancip: terselip di balik kainnya
    if (R.every((q) => x(q.d, 1) === C.cx)) return utuh; return [iris((d, g) => [g[0], x(d, -1)], 'tepi', 'selip'), iris((d, g) => [x(d, 1), g[1]], 'selip', 'tepi')];
  }
  function jarakJalur(x, y, z, e, pn) {            // cm dari titik 3D ke garis tepi kain e, tepat di ruas jalurnya (dipakai di ujung pita)
    let m = 1e9; const ruas = (A, a, c, s) => { const ax = A[a] / s, ay = A[a + 1] / s, az = A[a + 2] / s, ux = A[c] / s - ax, uy = A[c + 1] / s - ay, uz = A[c + 2] / s - az, t = jepit(((x - ax) * ux + (y - ay) * uy + (z - az) * uz) / (ux * ux + uy * uy + uz * uz || 1), 0, 1); m = Math.min(m, (ax + t * ux - x) ** 2 + (ay + t * uy - y) ** 2 + (az + t * uz - z) ** 2); };
    if (e === 'kerah') { const Q = tepi.cincin || []; for (let q = 3; q < Q.length; q += 3) ruas(Q, q - 3, q, 1); } else for (const l of jalurJarak()) if (!l.lepas && kelompokTepi(l) === e) for (let q = l.tutup ? 0 : 1; q < l.titik; q++) if (!diLapis(l, q, pn)) ruas(l.D || tepi.D, l.awal + ((q + l.titik - 1) % l.titik) * tepi.per_titik + 1, l.awal + q * tepi.per_titik + 1, tepi.skala);
    return Math.sqrt(m) * 100;
  }
  // pita tegak melewati jahitan bahu: tiap lajur pita depan & belakang berakhir di titik yang sama (tengah-tengah kedua ujungnya), jadi pitanya utuh dan segaris di puncak bahu
  function sambungBahu(Jd, Jb) {
    const ingat = new Map(), uj = (J, d) => { const g = rentang(J, d); return g && Array.from(kainDi(J.pn, ...J.titik(g[0] + 0.12, d), new Float64Array(13))).slice(0, 6); };      // dibaca 1,2 mm dari jahitan di kedua sisi: tepat di tepinya kain sudah melipat ke dalam
    return (d) => { const q = Math.round(d * 1e4); if (!ingat.has(q)) { const a = uj(Jd, d), c = uj(Jb, d); let t = null; if (a && c && Math.hypot(a[0] - c[0], a[1] - c[1], a[2] - c[2]) < 0.004) { t = a.map((v, i) => 0.5 * (v + c[i])); const l = Math.hypot(t[3], t[4], t[5]) || 1; for (let e = 3; e < 6; e++) t[e] /= l; } ingat.set(q, t); } return ingat.get(q); };
  }
  // di atas lembah jahitan bahu pita membentang lurus (selubung atas penampangnya, dihaluskan), lalu normal kedua pita disamakan di titik temunya. temu: per lajur [no mesh, titik pertama lajur] depan & belakang, t = titik temu
  function licinkanBahu(G, temu) {
    const dot = (a, c) => a[0] * c[0] + a[1] * c[1] + a[2] * c[2], ubah = new Set(), pas = [...temu.values()].filter((L) => L.length === 2);
    for (const L of pas) {
      const sisi = L.map(([m, q]) => { const g = G.mesh[m].geometry, P = g.attributes.position, U = g.attributes.uv1, A = []; for (let i = 0; ; i++) { const s = (U.getX(q + i) - U.getX(q)) / 10; if (s > 2) break; A.push({ P, i: q + i, s, p: [P.getX(q + i), P.getY(q + i), P.getZ(q + i)] }); } return A; });
      const Q = [...sisi[0].slice(1).reverse(), ...sisi[1]], o = Q[0].p, z = Q[Q.length - 1].p, ax = [0, 1, 2].map((e) => z[e] - o[e]), al = Math.hypot(...ax) || 1, u = ax.map((v) => v / al), n = L[0][2], nu = dot(n, u), at = [0, 1, 2].map((e) => n[e] - nu * u[e]), nl = Math.hypot(...at) || 1, up = at.map((v) => v / nl);
      const R = Q.map((q) => { const v = q.p.map((c, e) => c - o[e]); return [dot(v, u), dot(v, up)]; }), H = []; for (const p of R) { while (H.length > 1 && (H[H.length - 1][1] - H[H.length - 2][1]) * (p[0] - H[H.length - 2][0]) <= (p[1] - H[H.length - 2][1]) * (H[H.length - 1][0] - H[H.length - 2][0])) H.pop(); H.push(p); }
      const di = (x) => { let i = 0; while (i < H.length - 2 && x > H[i + 1][0]) i++; const a = H[i], c = H[i + 1]; return a[1] + ((c[1] - a[1]) * (x - a[0])) / (c[0] - a[0] || 1); };
      Q.forEach((q, i) => { const k = halus((1.8 - q.s) / 0.8); if (!k) return; let w = 0, v = 0; for (let t = -4; t <= 4; t++) { const b = Math.exp(-0.5 * (t / 2) ** 2); w += b; v += b * di(R[i][0] + t * 0.0011); } const y = jepit((v / w - R[i][1]) * k, -0.0002, 0.0015); q.P.setXYZ(q.i, q.p[0] + up[0] * y, q.p[1] + up[1] * y, q.p[2] + up[2] * y); }); const [a, c] = [sisi[0][0], sisi[1][0]]; a.P.setXYZ(a.i, c.P.getX(c.i), c.P.getY(c.i), c.P.getZ(c.i));
      for (const [m] of L) ubah.add(m);
    }
    for (const m of ubah) G.mesh[m].geometry.computeVertexNormals();
    for (const L of pas) { const N = L.map(([m]) => G.mesh[m].geometry.attributes.normal), n = [0, 1, 2].map((e) => N[0].getComponent(L[0][1], e) + N[1].getComponent(L[1][1], e)), l = Math.hypot(...n) || 1; L.forEach(([, q], i) => N[i].setXYZ(q, n[0] / l, n[1] / l, n[2] / l)); }
  }
  // ujung pita tepat di tepi bebas kain tambahan depan yang tidak ditutup reflektif? kembali tebal kain di situ (m), 0 = bukan
  const lipatDi = (pn, [x, y]) => (LD && pn === 'depan_kiri' && !bisDi('leher') && y > LD.yAtas && Math.abs(x - LD.E.XL(LD.e0(y), y)) < 0.25 ? LD.atas(LD.e0(y), y) : 0);
  // cm dari sambungan dua warna bis b (+ = warna kedua) di titik x, y panel pn; p = letak di sepanjangnya, d = cm dari tengah bis ke arah atas / luar, g = [awal, akhir] bisnya di panel itu. Kembali fungsi yang hasilnya mm, atau null bila satu warna
  function sambungPita(b) {
    const q = b.warna2 && b.sambungan; if (!q) return null; const tn = Math.tan((q.miring * Math.PI) / 180), cs = Math.cos((q.miring * Math.PI) / 180) * 10, a0 = ((q.letak - 50) / 50) * info.pola.depan_kiri.rect_cm[2];
    return b.arah === 'tegak' ? (pn, x, y, p, d, g) => (g[1] - p - (q.letak / 100) * (g[1] - g[0]) - tn * d) * cs : (pn, x, y, p, d) => { const a = pn === 'belakang' ? tengahPola(pn) - x : sDi(pn, [x, y]); return ((q.cermin ? Math.abs(a) : a) - a0 - tn * d) * cs; };
  }
  function bangunSatuPita(b, no) {
    const duaDi = sambungPita(b);
    const { geser, lapis } = hindariCelah(b), H = lebarPita(b), tg = b.arah === 'tegak', T = tg ? (b.bahan === 'kain' ? 0.0007 : 0.0005) : TEBAL_PITA[b.bahan] + no * 0.00012, M = matBis(b), G = { jejak: [], mesh: [], geser }, k = new Float64Array(13);
    const prof = [[-H / 2 - 0.03, 0.03], [-H / 2, 0.55], [-H / 2 + 0.03, 0.88], [-H / 2 + 0.09, 1]], ni = Math.max(2, Math.ceil((H - 0.18) / 0.32)); for (let i = 1; i < ni; i++) prof.push([-H / 2 + 0.09 + ((H - 0.18) * i) / ni, 1]); prof.push([H / 2 - 0.09, 1], [H / 2 - 0.03, 0.88], [H / 2, 0.55], [H / 2 + 0.03, 0.03]);
    const jejak_ = new Map(), jejakDi = (pn, sg) => { const q = pn + sg; if (!jejak_.has(q)) jejak_.set(q, jejakPita(b, pn, sg, geser)); return jejak_.get(q); }, las = {}, temu = new Map(); if (tg && b.sisi === 'keduanya') for (const pn of PANEL_PITA.depan) { const sg = sisiPola(pn); las[sg] = sambungBahu(jejakDi(pn, sg), jejakDi('belakang', sg)); }
    for (const pn of PANEL_PITA[b.sisi]) for (const sg of tg ? (pn === 'belakang' ? [1, -1] : [sisiPola(pn)]) : [1]) {
      const J = jejakDi(pn, sg), g0 = rentang(J, 0); if (!g0) continue; if (tg && b.panjangCm) g0[1] = Math.min(g0[1], g0[0] + b.panjangCm);
      const rent = (d) => { const g = rentang(J, d) || g0.slice(); if (tg && b.panjangCm) g[1] = Math.min(g[1], g0[1]); return g; }, R = prof.map(([d, f]) => ({ d, f, g: rent(d) })); G.jejak.push({ J, g0, H });
      for (let i = 1; i < R.length && R.length < 120;) { const a = R[i - 1], c = R[i]; if (c.d - a.d > 0.04 && Math.max(Math.abs(a.g[0] - c.g[0]), Math.abs(a.g[1] - c.g[1])) > 1) { const d = 0.5 * (a.d + c.d); R.splice(i, 0, { d, f: 0.5 * (a.f + c.f), g: rent(d) }); } else i++; }      // tepi pola yang curam (garis leher): lajurnya dirapatkan
      const tepiUjung = tg ? ['kerah', 'leher', 'bawah'] : ['kerah', 'leher', 'lengan', 'bawah'];      // pita tegak menyusuri lubang lengan, tidak pernah berujung di situ
      const ujung = (p) => { const [x, y] = J.titik(p, 0); if (tg && b.panjangCm && Math.abs(p - g0[1]) < 0.01) return 'lepas'; for (const e of tepiUjung) if (jarakKe(pn, x, y, e) < 1.3) return e; return 'sambung'; }, ujungBaris = (q, s, u) => { if (u === 'lepas') return u; permukaan.ambil(pn, ...J.titik(q.g[s], q.d), k); const [x, y, z] = k; let e = 'sambung', m = 0.3; for (const t of tepiUjung) { const j = jarakJalur(x, y, z, t, pn); if (j < m) { m = j; e = t; } } return e; }, jenisUjung = [0, 1].map((s) => { const u = ujung(g0[s]); return R.map((q) => ujungBaris(q, s, u)); });      // kerah = masuk ke bawah jahitan kerah; sambung = kampuh bahu / sisi: pitanya bertemu pita panel sebelah
      for (const ru of potongPita(J, lapis, R)) {
        if (Math.max(...ru.r.map((q) => q[1] - q[0])) < 0.3) continue; const lo = Math.min(...ru.r.map((q) => q[0])), hi = Math.max(...ru.r.map((q) => q[1])), n = Math.max(4, Math.round((hi - lo) / (tg ? 0.27 : 0.36)));      // letak titik di sepanjang pita sama untuk semua lajur, supaya pita tetap menempel di kain walau ujungnya miring
        const nr = R.length, nk = n + 5, nv = nr * nk, P = new Float32Array(nv * 3), U = new Float32Array(nv * 2), U1 = new Float32Array(nv * 2), W = new Float32Array(nv * 4), idx = []; let cek = null;
        for (let r = 0; r < nr; r++) {
          const kA = ru.a === 'tepi' ? jenisUjung[0][r] : ru.a, kB = ru.b === 'tepi' ? jenisUjung[1][r] : ru.b, d_ = R[r].d, bahu = kA === 'sambung' && ru.a === 'tepi' && las[sg] ? las[sg](d_) : null; let [pa, pb, ua, ub] = ru.r[r], gx = 0, gy = 0; const lipat = !tg && ru.a === 'tepi' && lipatDi(pn, J.titik(pa, d_));
          if (bahu) { const e1 = J.titik(pa + 0.12, d_), a1 = kainDi(pn, ...e1, k).slice(0, 3), s1 = permukaan.ambil(pn, ...e1, k).slice(0, 3); permukaan.ambil(pn, ...J.titik(pa, d_), k); const D = [0, 1, 2].map((e) => bahu[e] - k[e] - a1[e] + s1[e]), t = (a, c) => a[0] * c[0] + a[1] * c[1] + a[2] * c[2], u = [k[7], k[8], k[9]], v = [k[10], k[11], k[12]], uu = t(u, u), uv = t(u, v), vv = t(v, v), dt = uu * vv - uv * uv, du = t(D, u), dv = t(D, v); gx = jepit((du * vv - dv * uv) / dt, -0.3, 0.3) || 0; gy = jepit((dv * uu - du * uv) / dt, -0.3, 0.3) || 0; }      // geseran di pola supaya ujungnya tepat di titik temu; menghilang dalam 3 cm
          else if (lipat) pa += 0.03; else if (kA === 'sambung') pa -= 0.1; else if (kA === 'kerah') pa += 0.07; else if (ru.a === 'tepi' && kA !== 'lepas') pa += 0.12; if (kB === 'sambung') pb += 0.1; else if (kB === 'kerah') pb -= 0.07; else if (ru.b === 'tepi' && kB !== 'lepas') pb -= 0.12; if (pb < pa) pb = pa; const uj = Math.min(1, (pb - pa) / 0.4), di = (i) => (i < 3 ? pa + [0, 0.05, 0.14][i] * uj : i > nk - 4 ? pb - [0, 0.05, 0.14][nk - 1 - i] * uj : jepit(lo + ((hi - lo) * (i - 2)) / n, pa + 0.14 * uj, pb - 0.14 * uj));
          for (let i = 0; i < nk; i++) {
            const p = di(i) - (lipat ? [0.09, 0.09, 0.14][i] || 0 : 0), dA = lipat ? 9 : (p - pa), dB = (pb - p), w_ = bahu ? halus(1 - dA / 3) : 0, t_ = J.titik(p, d_), x = t_[0] + gx * w_, y = t_[1] + gy * w_, q = r * nk + i, lf = kainPita(pn, x, y, k, lapis); let f = R[r].f; if (bahu && !i) { for (let e = 0; e < 6; e++) k[e] = bahu[e]; const c = `${sg}|${Math.round(d_ * 1e4)}`; if (!temu.has(c)) temu.set(c, []); temu.get(c).push([G.mesh.length, q, bahu.slice(3)]); }
            if (kA === 'selip') f *= 0.12 + 0.88 * halus((dA - 0.15) / 0.45); else if (kA === 'kerah') f *= 0.32 + 0.68 * halus((dA - 0.04) / 0.4); else if (kA !== 'sambung' && !(ua && kA === 'celah')) f *= 0.05 + 0.95 * Math.min(1, dA / 0.12); if (kB === 'selip') f *= 0.12 + 0.88 * halus((dB - 0.15) / 0.45); else if (kB === 'kerah') f *= 0.32 + 0.68 * halus((dB - 0.04) / 0.4); else if (kB !== 'sambung' && !(ub && kB === 'celah')) f *= 0.05 + 0.95 * Math.min(1, dB / 0.12);
            for (const e of ['leher', 'lengan', 'bawah']) { const w = bisDi(e); if (w && (dA < w + 3 || dB < w + 3)) f *= 0.3 + 0.7 * halus((jarakKe(pn, x, y, e) - w + 0.05) / 0.2); }      // terselip di bawah bis tepi
            const h = lf + Math.max(0.00004, T * f) - (lipat && i < 2 ? lipat * [1.05, 0.5][i] : 0); for (let e = 0; e < 3; e++) P[3 * q + e] = k[e] + k[3 + e] * h; U[2 * q] = x / S; U[2 * q + 1] = y / S; U1[2 * q] = J.sepanjang(p, d_) * 10; U1[2 * q + 1] = (d_ + H / 2) * 10; W.set([k[6], H / 5, duaDi ? duaDi(pn, x, y, p, d_, g0) : 0, 1], 4 * q); if (r === nr >> 1 && i === nk >> 1) cek = [q, k[3], k[4], k[5]];
          }
        }
        for (let r = 0; r < nr - 1; r++) for (let i = 0; i < nk - 1; i++) { const a = r * nk + i, c = a + nk; idx.push(a, a + 1, c, c, a + 1, c + 1); }
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.BufferAttribute(U, 2)); g.setAttribute('uv1', new THREE.BufferAttribute(U1, 2)); g.setAttribute('color', new THREE.BufferAttribute(W, 4)); g.setIndex(idx); g.computeVertexNormals();
        { const N = g.attributes.normal.array, q = cek[0] * 3; if (N[q] * cek[1] + N[q + 1] * cek[2] + N[q + 2] * cek[3] < 0) { for (let i = 0; i < idx.length; i += 3) { const z = idx[i]; idx[i] = idx[i + 1]; idx[i + 1] = z; } g.setIndex(idx); g.computeVertexNormals(); } }
        const m = new THREE.Mesh(g, M); m.name = `Pita_${b.id}`; m.castShadow = m.receiveShadow = shadows; Object.assign(m.userData, { part: 'Pita', outer: false, saku: b.id }); G.mesh.push(m); grupPita.add(m); meshes.push(m);
      }
    }
    licinkanBahu(G, temu);
    G.mat = M; return G;
  }
  function lepasPita(w) { for (const m of w.mesh) { grupPita.remove(m); m.geometry.dispose(); const i = meshes.indexOf(m); if (i >= 0) meshes.splice(i, 1); } w.mat.dispose(); }
  // di bawah saku & lidah bahu pita tidak digambar (tertutup): tapak saku dikecilkan 1,5 mm, tapak lidah bahu 1 mm
  let kanvasTutup = null, sigTutup = '';
  function gambarTutup(letakBaru) {
    if (!kanvasTutup) { kanvasTutup = document.createElement('canvas'); kanvasTutup.width = kanvasTutup.height = 1024; const t = new THREE.CanvasTexture(kanvasTutup); t.flipY = false; t.colorSpace = THREE.NoColorSpace; shared.uTutup.value = t; }
    const x = kanvasTutup.getContext('2d'), k = kanvasTutup.width / S; x.fillStyle = '#000'; x.fillRect(0, 0, kanvasTutup.width, kanvasTutup.height); x.fillStyle = '#fff';
    for (const [e, l] of letakBaru) { const P = tapak(e, l), cx = P.reduce((a, p) => a + p[0], 0) / P.length, cy = P.reduce((a, p) => a + p[1], 0) / P.length; x.beginPath(); P.forEach(([a, b], i) => { const d = Math.hypot(a - cx, b - cy) || 1, f = 1 - 0.18 / d, X = (cx + (a - cx) * f) * k, Y = (cy + (b - cy) * f) * k; if (i) x.lineTo(X, Y); else x.moveTo(X, Y); }); x.closePath(); x.fill(); }
    if (lidah.on) for (const L of kerah.lidah.tapak || []) { x.beginPath(); for (let i = 0; i < L.length; i += 2) if (i) x.lineTo(L[i] * k, L[i + 1] * k); else x.moveTo(L[i] * k, L[i + 1] * k); x.closePath(); x.fill(); } sigTutup = kerah.id + lidah.on; shared.uTutup.value.needsUpdate = true;
  }
  function bangunPita(paksa = false) {
    celahIkutPita();
    const luar_ = JSON.stringify([kerah.id, kunciDepan(), sigCelah, belahan.on, bis.jenis, bis.lebarCm, bis.letak]), pakai = new Set(); let ubah = false; if (daftarPita.length && (!kanvasTutup || sigTutup !== kerah.id + lidah.on)) gambarTutup(letakSemua());
    daftarPita.forEach((b, no) => { pakai.add(b.id); const sig = JSON.stringify([b, no]) + luar_, w = wujudPita.get(b.id); if (w && w.sig === sig && !paksa) return; if (w) lepasPita(w); siapkanJarakTepi(); wujudPita.set(b.id, { ...bangunSatuPita(b, no), sig }); ubah = true; });
    for (const [id, w] of wujudPita) if (!pakai.has(id)) { lepasPita(w); wujudPita.delete(id); ubah = true; }
    if (ubah && fx.relief.length && !fx.relief.some((r) => r.draft)) { clearTimeout(relief.timer); for (const m of relief.grup) m.visible = false; relief.timer = setTimeout(() => { bangunRelief(); requestRender(); }, 150); }      // bordir timbul yang tertutup pita ikut rata
    requestRender();
  }
  function diPita(part, P, ux, uy) {           // titik kanvas (cm) tertutup pita atau tepat di bukaan ventilasi?
    if (part !== 'Badan') return false; const pn = panelAt(ux, uy); if (C_ && pn === 'belakang') { const [s, so, e] = celahDi(ux, uy); if (e > 0 && C_.k === 3 && s < 0 && so < 0) return true; }
    for (const w of wujudPita.values()) for (const { J, g0, H } of w.jejak) if (J.pn === pn) { const p = J.tg ? uy : ux; if (p >= g0[0] && p <= g0[1] && Math.abs(J.jarak(ux, uy)) < H / 2) return true; } return false;
  }
  const salinPita = (b) => JSON.parse(JSON.stringify(b)), getPita = () => daftarPita.map(salinPita), cariPita = (id) => daftarPita.find((b) => b.id === id);
  function rapikanSemuaPita() { for (const b of daftarPita) rapikanPita(b); }
  const asalPita = new WeakMap();              // pita yang naik karena reflektif di ujung bawah: turun lagi saat reflektifnya dilepas / dipersempit
  function pitaIkutBis() { for (const b of daftarPita) { const a = asalPita.get(b); if (a && b.tinggi === a.ke) b.tinggi = a.dari; asalPita.delete(b); const t = b.tinggi; rapikanPita(b); if (b.tinggi !== t) asalPita.set(b, { dari: t, ke: b.tinggi }); } }
  // seluruh daftar sekaligus; null / [] = tanpa pita
  function setPita(list) { daftarPita.length = 0; for (const b of (list || []).slice(0, PITA.maks)) daftarPita.push(rapikanPita({ ...b, id: b.id ?? `p_${++nomorPita}` })); for (const b of daftarPita) nomorPita = Math.max(nomorPita, +String(b.id).slice(2) || 0); bangunPita(); return getPita(); }
  // tanpa letak: dicarikan tempat yang belum terpakai (dada, bawah, tengah, lalu di sela-selanya). Kembali id, atau null bila sudah penuh
  function tambahPita(opt = {}) {
    if (daftarPita.length >= PITA.maks) return null; const b = rapikanPita({ ...opt, id: `p_${++nomorPita}` }), a = ukurAcuan(), H = lebarPita(b);
    if (b.arah === 'mendatar' && opt.tinggi == null) { const g = batasPita(b).letak, C = [a.dada + H / 2, 1 + H / 2, a.tengah - H / 2]; for (let t = g[1]; t >= g[0]; t -= 2) C.push(t); b.tinggi = jepit(C.find((t) => !daftarPita.some((q) => q.arah === 'mendatar' && Math.abs(q.tinggi - t) < (lebarPita(q) + H) / 2 + 1)) ?? C[0], ...g); }
    if (b.arah === 'tegak' && opt.x == null) b.x = [14, 8, 17.5, 11, 5].find((t) => !daftarPita.some((q) => q.arah === 'tegak' && Math.abs(q.x - t) < (lebarPita(q) + H) / 2 + 0.5)) ?? 14;
    daftarPita.push(rapikanPita(b)); bangunPita(); return b.id;
  }
  function ubahPita(id, opt = {}) { const b = cariPita(id); if (!b) return false; Object.assign(b, opt, { id, tepi: { ...b.tepi, ...(opt.tepi || {}) }, sambungan: { ...b.sambungan, ...(opt.sambungan || {}) } }); rapikanPita(b); bangunPita(); return true; }
  function hapusPita(id) { const i = daftarPita.findIndex((b) => b.id === id); if (i < 0) return false; daftarPita.splice(i, 1); bangunPita(); return true; }
  // ukuran untuk panel & penjahit: rentang letak, lebar seluruhnya, geser = berapa cm pita dipindah supaya tidak menutup bukaan ventilasi, naik = berapa cm pita dinaikkan supaya tidak menimpa reflektif di ujung bawah.
  // Pita tegak: tepiBahu = tepat di tepi bahu, bawah = cm dari garis tengah di dada ke bawah (lebih kecil dari x bila pitanya menyusuri lubang lengan), masuk = berapa cm digeser masuk karena reflektif lubang lengan
  function tegakInfo(b) { const mau = mauX.get(b)?.mau ?? b.x, g = wujudPita.get(b.id)?.geser || 0, w = bisDi('lengan'), bl = (v) => Math.round(v * 10) / 10; return { tepiBahu: mau === Infinity && !w && !g, bawah: bl(jalurTegak(b, 'belakang', 1, g)(info.pola.belakang.rect_cm[1] + 60)), masuk: w ? bl(Math.max(0, Math.min(mau, batasPita(b).letak[1] + w) - b.x)) : 0 }; }
  function ukuranPita(id) { const b = cariPita(id); return b ? { ...(b.arah === 'tegak' ? tegakInfo(b) : {}), batas: batasPita(b), lebarTotal: lebarPita(b), geser: Math.round((wujudPita.get(id)?.geser || 0) * 10) / 10, naik: asalPita.get(b)?.ke === b.tinggi && b.tinggi != null ? Math.round((b.tinggi - asalPita.get(b).dari) * 10) / 10 : 0 } : null; }
  // pita tegak yang diseret sampai tepi lubang lengan (di tinggi mana pun) menempel di tepi bahu
  function geserPita(id, { pola, x, y }) { const b = cariPita(id); if (!b || !pola) return null; permukaan.ambil(pola, x, y, _h); if (b.arah === 'tegak') { const X = Math.abs(_h[0]) * 100, e = jalurTegak({ ...b, x: 99 }, pola, Math.sign(_h[0]) || 1)(y); b.x = X > e - 0.2 ? 99 : Math.round(X * 10) / 10; } else b.tinggi = Math.round((_h[1] * 100 - ukurAcuan().dasar) * 10) / 10; rapikanPita(b); bangunPita(); return salinPita(b); }
  function letakPita(id) {                     // seperti letakSaku(): tapak pita di tiap panel
    const w = wujudPita.get(id); return w ? w.jejak.map(({ J, g0, H }) => { const P = [], n = 24; for (const d of [H / 2 + 0.25, -H / 2 - 0.25]) { const g = rentang(J, d) || g0, b = Math.min(g[1], J.tg ? g0[1] + 0.01 : 1e9); for (let i = 0; i <= n; i++) P.push(J.titik(d > 0 ? g[0] + ((b - g[0]) * i) / n : b + ((g[0] - b) * i) / n, d)); } const c = J.titik(0.5 * (g0[0] + g0[1]), 0); return { pola: J.pn, x: c[0], y: c[1], sudut: 0, cermin: false, pita: true, polos: true, tapak: P, ruang: P }; }) : [];
  }
  // Cahaya malam: lampu diredupkan, bahan reflektif memantulkan cahaya dari arah kamera (seperti lampu kendaraan).
  let malam = false; const terangAsli = { key: key.intensity, rim: rim.intensity, env: scene.environmentIntensity };
  function setNightView(on) {
    malam = !!on; shared.uRefNight.value = malam ? 1 : 0; key.intensity = terangAsli.key * (malam ? 0.06 : 1); rim.intensity = terangAsli.rim * (malam ? 0.05 : 1); scene.environmentIntensity = terangAsli.env * (malam ? 0.12 : 1); requestRender();
  }

  // --- potongan warna: badan rompi dibagi garis potong bebas; tiap bidang di antaranya satu potongan kain dengan warna sendiri ---
  // Satu garis = { id, pola, titik: [[x, y] | [x, y, 1] (1 = sudut tajam)] (cm kanvas), tertutup, cermin (juga di sisi seberang), terus (true | false | 'otomatis': diteruskan ke sisi badan di baliknya),
  //   jahit: 'tindas' (sambungan + jahitan tindas) | 'tanpa' (hanya batas warna, untuk tepi yang sudah punya jahitan) }.
  // Dari situ disusun "kurva" yang benar-benar dipakai: dihaluskan lewat titik-titiknya, ujungnya disambung sendiri sampai tepi kain atau sampai garis lain, dicerminkan, dan diteruskan ke punggung.
  // Kurvanya ditulis ke dua peta seluas kanvas pola: uPotong = jarak & posisi (mm) ke garis terdekat, jadi batas warnanya tajam di semua jarak pandang; uPeta = nomor potongan.
  const ATUR_POTONG = info.potongan || {}, POLA_POTONG = ['depan_kanan', 'depan_kiri', 'belakang'], MAKS_GARIS = ATUR_POTONG.maks_garis || 16, KP = GN / S;      // KP = petak peta per cm
  const jauh2 = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]), sudutPola = (p) => p === 'belakang', seberangPola = (p) => LAWAN[p];
  // Rompi: dua panel depan yang bertemu di ritsleting, dan satu panel belakang. s = cm dari garis tengah badan: depan kiri s > 0, depan kanan s < 0. Garis tengah depan mengikuti tepi kainnya (0,6 cm di luarnya),
  // jadi kedua panel bertemu tepat di s = 0. Kain tambahan di depan (lidah kancing, kain penutup) adalah terusan panel kiri sampai s < 0.
  let tepiDp = null; function tepiDepan() { if (tepiDp?.kerah === kerah.id) return tepiDp; const E = ukurTepiDepan(), d = new Float32Array(400); for (let i = 0; i < 400; i++) d[i] = E.d(i / 5); return (tepiDp = { kerah: kerah.id, E, d }); }
  const xTengah = (p, y) => { if (p === 'belakang') return tengahPola(p); const { d } = tepiDepan(), f = jepit(y * 5, 0, 398.99), i = Math.floor(f), t = d[i] + (d[i + 1] - d[i]) * (f - i); return p === 'depan_kiri' ? DCK + t - DT : DCN - t + DT; }, sDi = (p, q) => q[0] - xTengah(p, q[1]);

  // garis halus lewat semua titik (Catmull-Rom sentripetal: tidak melilit), dipecah di titik bersudut. Garis tertutup: titik pertama diulang di akhir
  function lengkung(P, tertutup = false, langkah = 0.25) {
    P = P.filter((p, i) => !i || jauh2(p, P[i - 1]) > 0.02); if (tertutup && P.length > 2 && jauh2(P[0], P.at(-1)) < 0.02) P = P.slice(0, -1); const n = P.length; if (n < 3) tertutup = false; if (n < 2) return P.map((p) => [p[0], p[1]]);
    const di = (i) => (tertutup ? P[((i % n) + n) % n] : P[i]), akar = (u, v) => Math.sqrt(jauh2(u, v)) || 1e-3, H = [];
    for (let i = 0; i < (tertutup ? n : n - 1); i++) {
      const b = di(i), c = di(i + 1), a = (tertutup || i > 0) && !b[2] ? di(i - 1) : null, d = (tertutup || i < n - 2) && !c[2] ? di(i + 2) : null, t = akar(b, c), K = [];
      for (const e of [0, 1]) {
        const bc = c[e] - b[e]; let u = null, v = null; if (a) { const q = akar(a, b); u = t * ((b[e] - a[e]) / q - (c[e] - a[e]) / (q + t) + bc / t); } if (d) { const q = akar(c, d); v = t * (bc / t - (d[e] - b[e]) / (t + q) + (d[e] - c[e]) / q); }
        if (u === null && v === null) u = v = bc; else if (u === null) u = 1.5 * bc - 0.5 * v; else if (v === null) v = 1.5 * bc - 0.5 * u; K.push([b[e], bc, u, v]);      // ujung bebas: lengkungnya melandai lurus
      }
      const N = Math.max(2, Math.ceil((jauh2(b, c) * 1.1) / langkah)); for (let k = 0; k < N; k++) { const s = k / N, s2 = s * s, s3 = s2 * s; H.push(K.map(([p, q, u, v]) => p + q * (3 * s2 - 2 * s3) + u * (s3 - 2 * s2 + s) + v * (s3 - s2))); }
    }
    H.push(tertutup ? [...H[0]] : [P[n - 1][0], P[n - 1][1]]); return H;
  }
  const panjangKe = (K) => { const s = new Float64Array(K.length); for (let i = 1; i < K.length; i++) s[i] = s[i - 1] + jauh2(K[i - 1], K[i]); return s; };
  function titikDi(K, s, t) { let i = 1; while (i < K.length - 1 && s[i] < t) i++; const f = jepit((t - s[i - 1]) / (s[i] - s[i - 1] || 1), 0, 1); return [K[i - 1][0] + (K[i][0] - K[i - 1][0]) * f, K[i - 1][1] + (K[i][1] - K[i - 1][1]) * f]; }
  function antara(K, s, a, b) { const H = [titikDi(K, s, a)]; for (let i = 0; i < K.length; i++) if (s[i] > a + 1e-3 && s[i] < b - 1e-3) H.push(K[i]); H.push(titikDi(K, s, b)); return H; }      // bagian kurva dari a sampai b (cm di sepanjangnya)
  function didalamPoli(P, x, y) { let d = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [a, b] = P[i], [c, e] = P[j]; if (b > y !== e > y && x < ((c - a) * (y - b)) / (e - b) + a) d = !d; } return d; }
  function tembus(P, x, y, dx, dy, tutup = true) { let m = Infinity; for (let i = tutup ? 0 : 1, j = tutup ? P.length - 1 : 0; i < P.length; j = i++) { const ax = P[j][0] - x, ay = P[j][1] - y, bx = P[i][0] - P[j][0], by = P[i][1] - P[j][1], q = dx * by - dy * bx; if (Math.abs(q) < 1e-9) continue; const t = (ax * by - ay * bx) / q, u = (ax * dy - ay * dx) / q; if (t > 1e-4 && u >= 0 && u <= 1 && t < m) m = t; } return m; }      // jarak sinar ke garis luar pola
  function irisPoli(P, y) { const X = []; for (let i = 0, m = P.length - 1; i < P.length; m = i++) { const [a, b] = P[i], [c, d] = P[m]; if (b > y !== d > y) X.push(((c - a) * (y - b)) / (d - b) + a); } return X.sort((a, b) => a - b); }      // x tempat garis datar y memotong garis luar pola
  function tepiDekat(P, x, y) { let m = { d: 1e9, x, y }; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [a, b] = P[j], ux = P[i][0] - a, uy = P[i][1] - b, t = jepit(((x - a) * ux + (y - b) * uy) / (ux * ux + uy * uy || 1), 0, 1), X = a + ux * t, Y = b + uy * t, d = Math.hypot(X - x, Y - y); if (d < m.d) m = { d, x: X, y: Y }; } return m; }
  const luarPola = (p) => kerah.garis_pola[p];      // garis luar kain yang sedang tampil, termasuk kain tambahan di depan
  // garis luar untuk menghitung garis potong: tepi depannya diteruskan 3 cm melewati garis tengah, jadi garisnya sama saja dengan ritsleting, kancing, maupun kain penutup
  const luarGaris_ = new Map();
  function luarGaris(p) {
    if (p === 'belakang') return luarPola(p); const kc = `${kerah.id}|${p}`; let P = luarGaris_.get(kc); if (P) return P; const { E } = tepiDepan(), sisa = (q) => ((q % E.n) + E.n) % E.n, kiri = [[xTengah('depan_kiri', E.yh) - 3, E.yh], [xTengah('depan_kiri', E.yu) - 3, E.yu]];
    for (let q = E.iu, i = 0; i <= E.n; i++, q += E.ar) { kiri.push(E.at(q)); if (sisa(q) === sisa(E.i0)) break; } P = p === 'depan_kiri' ? kiri : kiri.map(([x, y]) => [DCK + DCN - x, y]); luarGaris_.set(kc, P); return P;
  }
  // arah kurva di ujungnya (ke luar), dirata-ratakan sepanjang 1,5 cm
  function arahUjung(K, awal) { const n = K.length, p = awal ? K[0] : K[n - 1]; let q = p; for (let i = 1; i < n; i++) { q = awal ? K[i] : K[n - 1 - i]; if (jauh2(p, q) > 1.5) break; } const l = jauh2(p, q) || 1; return [(p[0] - q[0]) / l, (p[1] - q[1]) / l]; }

  // kurva di antara tepi kain: bagian di luar pola dibuang, ujung yang belum sampai diteruskan searah garisnya sampai tepi. tengah = garis bercermin: ujungnya yang menuju garis tengah badan berhenti tepat di situ, bertemu kembarannya
  function sampaiTepi(K, pola, tengah = false, kunci = [false, false], lain = []) {
    const P = luarGaris(pola); if (K.length < 2) return null;
    let i0 = 0, i1 = K.length - 1; const luar = ([x, y]) => !didalamPoli(P, x, y); while (i0 <= i1 && luar(K[i0])) i0++; while (i1 > i0 && luar(K[i1])) i1--; if (i1 - i0 < 1) return null;
    let H = K.slice(i0, i1 + 1).map((p) => [p[0], p[1]]); const temu = [false, false], gambar = [0, 0];
    for (const awal of [true, false]) {
      const e = awal ? 0 : 1; if (kunci[e]) { temu[e] = true; continue; }
      const p = awal ? H[0] : H.at(-1), [dx, dy] = arahUjung(H, awal), t = tembus(P, p[0], p[1], dx, dy), d = tepiDekat(P, p[0], p[1]), dekat_ = Math.min(t, ...lain.map((k) => (k.pola === pola ? tembus(k.K, p[0], p[1], dx, dy, false) : Infinity))); let ke = [p[0] + dx * (t + 0.4), p[1] + dy * (t + 0.4)], L = t;
      if (!(dekat_ < 2.5 * d.d + 1)) { const l = d.d || 1; ke = [d.x + ((d.x - p[0]) / l) * 0.4, d.y + ((d.y - p[1]) / l) * 0.4]; L = d.d; }      // hampir sejajar dengan tepinya: langsung ke tepi terdekat
      if (tengah) {
        const c = xTengah(pola, p[1]), q = (c - p[0]) / (ke[0] - p[0] || 1e-9), dekat = Math.abs(c - p[0]); if (dekat < 1e-6) { ke = [c, p[1]]; temu[e] = true; } else if (q >= 0 && q <= 1) { const y = p[1] + (ke[1] - p[1]) * q; ke = [xTengah(pola, y), y]; temu[e] = true; }
        else if (dekat < 2.5 && dekat < L && (pola === 'belakang' || dx * Math.sign(c - p[0]) > 0.35)) { ke = [c, p[1]]; temu[e] = true; } if (temu[e]) L = jauh2(p, ke);
      }
      gambar[e] = jauh2(p, ke); if (gambar[e] < 1e-6) continue; if (awal) H.unshift(ke); else H.push(ke);
    }
    return { K: H, temu, gambar };      // temu: ujungnya bertemu kembaran di garis tengah; gambar: cm yang ditambahkan di tiap ujung sampai tepi
  }
  // garis bercermin: hanya satu sisi garis tengah yang dipakai (yang paling panjang), dipotong tepat di garis tengah
  function separuh(K, pola) {
    const s = K.map((p) => sDi(pola, p)); let kiri = 0, kanan = 0; for (let i = 1; i < K.length; i++) { const l = jauh2(K[i - 1], K[i]); if (s[i] + s[i - 1] < 0) kiri += l; else kanan += l; }
    const sg = kanan >= kiri ? 1 : -1, runtun = []; let r = null; for (let i = 0; i < K.length; i++) {
      const ada = sg * s[i] >= -1e-6, lalu = i ? sg * s[i - 1] >= -1e-6 : ada, potongDi = () => { const t = s[i - 1] / (s[i - 1] - s[i]), y = K[i - 1][1] + (K[i][1] - K[i - 1][1]) * t; return [xTengah(pola, y), y]; };
      if (ada && !lalu) r = { K: [potongDi()], kunci: [true, false] }; else if (ada && !r) r = { K: [], kunci: [false, false] }; if (ada) r.K.push(K[i]); else if (lalu && r) { r.K.push(potongDi()); r.kunci[1] = true; runtun.push(r); r = null; }
    }
    if (r) runtun.push(r); return runtun.sort((a, b) => panjangKe(b.K).at(-1) - panjangKe(a.K).at(-1))[0];
  }
  // garis yang hampir mendatar di garis tengah depan (K mulai dari situ) dilandaikan 3 cm terakhir, supaya kedua sisinya menyambung halus; yang menukik tetap bersudut (bentuk V)
  function lunakTengah(K, pola) {
    const s = (p) => Math.abs(sDi(pola, p)), i = K.findIndex((p) => s(p) >= 3), j = Math.max(0, i - 3), m = i > 0 ? (K[i][1] - K[j][1]) / (s(K[i]) - s(K[j]) || 1e9) : 9; if (i <= 0 || Math.abs(m) >= 0.47) return K;
    const y1 = K[i][1], R = s(K[i]), sg = Math.sign(sDi(pola, K[i])), T = []; for (let q = 0; q < 14; q++) { const x = (R * q) / 14, y = y1 - (m * (R * R - x * x)) / (2 * R); T.push([xTengah(pola, y) + sg * x, y]); } return [...T, ...K.slice(i)];
  }
  // dua belahan yang bertemu di garis tengah disatukan; yang hampir mendatar di situ dihaluskan, yang menukik tetap bersudut (bentuk V)
  function satukan(K, c) {
    const B = K.map(([x, y]) => [2 * c - x, y]).reverse(), H = [...B, ...K.slice(1)], n = B.length - 1, r = 3, i = K.findIndex((p) => Math.abs(p[0] - c) >= r), m = i > 0 ? (K[i][1] - K[Math.max(0, i - 3)][1]) / (Math.abs(K[i][0] - c) - Math.abs(K[Math.max(0, i - 3)][0] - c) || 1e9) : 9;
    if (i > 0 && Math.abs(m) < 0.47) { const y1 = K[i][1], R = Math.abs(K[i][0] - c), T = []; for (let x = -R; x <= R + 1e-6; x += R / 14) T.push([c + Math.sign(K[i][0] - c) * x, y1 - (m * (R * R - x * x)) / (2 * R)]); return [...H.slice(0, n - i), ...T, ...H.slice(n + i + 1)]; } return H;
  }
  // sisi + kurva (tempat jahitan tindas): ke atas untuk garis yang melintang, ke arah tengah untuk yang tegak, ke dalam untuk bentuk tertutup. true = arah kurvanya perlu dibalik
  function perluBalik(K, pola, tertutup) {
    let a = 0; const c = tengahPola(pola); if (tertutup) { for (let i = 1; i < K.length; i++) a += K[i - 1][0] * K[i][1] - K[i][0] * K[i - 1][1]; return a > 0; }
    for (let i = 1; i < K.length; i++) { const dx = K[i][0] - K[i - 1][0], dy = K[i][1] - K[i - 1][1]; a += dx + 0.5 * dy * Math.sign(c - (K[i][0] + K[i - 1][0]) / 2); } return a < 0;
  }
  // depan <-> belakang: titik yang bertemu di jahitan sisi (tinggi kedua pola berselisih paling banyak 2 mm, sudah dihitung di sini); kiri <-> kanan: cermin
  const seberangBadan = (p, x) => (p !== 'belakang' ? 'belakang' : x < tengahPola('belakang') ? 'depan_kiri' : 'depan_kanan');
  const baliknya = (dari, [x, y, t], ke = seberangBadan(dari, x)) => { const c = tengahPola('belakang'); let q; if (ke === 'belakang') q = [c - sDi(dari, [x, y]) * 0.988, y * 0.989 + 0.612]; else { const v = (y - 0.612) / 0.989; q = [xTengah(ke, v) + (c - x) / 0.988, v]; } if (t) q.push(t); return q; };
  const cerminkan = (dari, [x, y, t]) => { const q = [tengahPola(dari) + tengahPola(LAWAN[dari]) - x, y]; if (t) q.push(t); return q; };
  const cerminLokal = (pola, [x, y, t]) => { const q = [2 * xTengah(pola, y) - x, y]; if (t) q.push(t); return q; };      // tetap di panel yang sama: untuk kain tambahan di depan
  const KETIAK = 38.5, SISI = 25.2, LENGAN = 19.5;      // cm: y ketiak di pola; jarak dari garis tengah yang sudah dihitung jahitan sisi; ... yang sudah dihitung lubang lengan

  // semua wujud satu garis: aslinya, cerminnya, dan terusannya di sisi badan yang lain. ke / dari: titik garis asli <-> titik wujudnya (untuk pegangan yang bisa ditarik)
  function wujudGaris(g, lain = []) {
    const H = [], K0 = lengkung(g.titik, g.tertutup); if (K0.length < 2) return H; const sama = { ke: (p) => p, dari: (p) => p }, B = 'belakang', KR = 'depan_kiri', KN = 'depan_kanan', cB = tengahPola(B);
    const masuk = (K, pola, opt) => { if (!K.some(([x, y]) => didalamPoli(luarPola(pola), x, y))) return; let arah = 1; if (perluBalik(K, pola, opt.tertutup)) { arah = -1; K = [...K].reverse(); opt = { ...opt, gambar: [opt.gambar[1], opt.gambar[0]] }; } H.push({ g, pola, K, s: panjangKe(K), arah, ...opt }); };      // arah: 1 = searah garis yang digambar, -1 = berlawanan
    const punggung = (K, peta, turunan) => {     // panel belakang: garis (dan cerminnya) di satu pola
      const lawan = turunan ? 'terus-cermin' : 'cermin', cm_ = { ke: (p) => cerminkan(B, peta.ke(p)), dari: (p) => peta.dari(cerminkan(B, p)) }, t2 = { tertutup: true, gambar: [0, 0] };
      if (g.tertutup) { masuk(K, B, { ...t2, turunan, ...peta }); if (g.cermin) masuk(K.map((p) => cerminkan(B, p)), B, { ...t2, turunan: lawan, ...cm_ }); return null; }
      const r = g.cermin ? separuh(K, B) : { K, kunci: [false, false] }, q = r && r.K.length > 1 ? sampaiTepi(r.K, B, g.cermin, r.kunci, lain) : null; if (!q) return null;
      if (q.temu[0] && q.temu[1]) masuk([...q.K, ...q.K.map(([x, y]) => [2 * cB - x, y]).reverse().slice(1)], B, { ...t2, turunan, ...peta, lawan: cm_ });      // kedua ujungnya di garis tengah: bentuk tertutup yang setangkup
      else if (q.temu[0] || q.temu[1]) { const A = q.temu[0] ? q.K : [...q.K].reverse(), t = q.temu[0] ? q.gambar[1] : q.gambar[0]; masuk(satukan(A, cB), B, { gambar: [t, t], turunan, ...peta, lawan: cm_ }); }
      else { masuk(q.K, B, { gambar: q.gambar, turunan, ...peta }); if (g.cermin) masuk(q.K.map((p) => cerminkan(B, p)), B, { gambar: q.gambar, turunan: lawan, ...cm_ }); }
      return q;
    };
    const dada = (K, pola, peta, turunan) => {      // panel depan. Garis bercermin selalu dihitung di panel kiri (s > 0), lalu dipasang di kedua panel dan, bila ada, di kain tambahannya
      const lawan = turunan ? 'terus-cermin' : 'cermin', t2 = { tertutup: true, gambar: [0, 0] };
      if (!g.cermin) { if (g.tertutup) { masuk(K, pola, { ...t2, turunan, ...peta }); return null; } const q = sampaiTepi(K, pola, false, [false, false], lain); if (!q) return null; masuk(q.K, pola, { gambar: q.gambar, turunan, ...peta }); return { ...q, pola, peta }; }
      const r = g.tertutup ? { K, kunci: [false, false] } : separuh(K, pola); if (!r || r.K.length < 2) return null; const dariKanan = pola === KN, diLidah = !dariKanan && r.K.reduce((a, p) => a + sDi(KR, p), 0) < 0;
      const ubah = dariKanan ? (p) => cerminkan(KN, p) : diLidah ? (p) => cerminLokal(KR, p) : (p) => p, balik = dariKanan ? (p) => cerminkan(KR, p) : ubah, U = r.K.map(ubah), nama = dariKanan ? [lawan, turunan] : [turunan, lawan];
      const kiri = { ke: (p) => ubah(peta.ke(p)), dari: (p) => peta.dari(balik(p)) }, kanan = { ke: (p) => cerminkan(KR, kiri.ke(p)), dari: (p) => kiri.dari(cerminkan(KN, p)) }, lokal = { ke: (p) => cerminLokal(KR, kiri.ke(p)), dari: (p) => kiri.dari(cerminLokal(KR, p)) };
      if (g.tertutup) { masuk(U, KR, { ...t2, turunan: nama[0], ...kiri }); masuk(U.map((p) => cerminkan(KR, p)), KN, { ...t2, turunan: nama[1], ...kanan }); if (LD) masuk(U.map((p) => cerminLokal(KR, p)), KR, { ...t2, turunan: lawan, ...lokal }); return null; }
      const q = sampaiTepi(U, KR, true, r.kunci, lain); if (!q) return null; let A = q.K; if (q.temu[0]) A = lunakTengah(A, KR); if (q.temu[1]) A = lunakTengah([...A].reverse(), KR).reverse(); let Kk = A, ekor = false; const gb = [...q.gambar];
      if (LD) {                                // bayangan cerminnya di kain tambahan depan: menyambung bila garisnya sampai di garis tengah, selain itu garis tersendiri
        const L = 0.6 - LD.s0, n = A.length, M = (i) => cerminLokal(KR, A[i]), dekat = A.map((p) => sDi(KR, p) <= L); let a = 0, b = n;
        if (q.temu[0]) { while (a < n && dekat[a]) a++; const T = []; for (let i = a - 1; i > 0; i--) T.push(M(i)); if (T.length) { gb[0] += panjangKe([...T, A[0]]).at(-1); Kk = [...T, ...Kk]; ekor = true; } }
        if (q.temu[1] && a < n) { while (b > a && dekat[b - 1]) b--; const T = []; for (let i = n - 2; i >= b; i--) T.push(M(i)); if (T.length) { gb[1] += panjangKe([A[n - 1], ...T]).at(-1); Kk = [...Kk, ...T]; ekor = true; } }
        for (let i = a; i < b; i++) if (dekat[i]) { const T = [], m = i; for (; i < b && dekat[i]; i++) T.push(M(i)); if (T.length > 2) masuk(T, KR, { gambar: [m ? 0 : q.gambar[0], i < n ? 0 : q.gambar[1]], turunan: lawan, ...lokal }); }
      }
      masuk(Kk, KR, { gambar: gb, turunan: nama[0], ...kiri, ...(ekor ? { lawan: lokal } : {}) }); masuk(A.map((p) => cerminkan(KR, p)), KN, { gambar: q.gambar, turunan: nama[1], ...kanan }); return { ...q, pola: KR, peta: kiri };
    };
    const terusan = (q, sisi) => q.K.filter((_, i) => (i > 0 || sisi[0]) && (i < q.K.length - 1 || sisi[1]));      // tanpa titik sambungannya sendiri, kecuali yang di jahitan sisi
    if (g.pola !== B) {
      const q = dada(K0, g.pola, sama, null); if (!q || g.tertutup || g.terus === false) return H; const sg = q.pola === KR ? 1 : -1, U = [q.K[0], q.K.at(-1)], s = U.map((p) => sg * sDi(q.pola, p)), diTengah = s.map((v, e) => q.temu[e] || v < 0.7), sisi = s.map((v, e) => !diTengah[e] && v > SISI && U[e][1] > KETIAK), luar = diTengah[0] ? 1 : 0;
      const melintang = diTengah[0] !== diTengah[1] && s[luar] > LENGAN && U[luar][1] > 9; if (g.terus !== true && ((!g.cermin && diTengah.some(Boolean)) || !(melintang || sisi.some(Boolean)))) return H;      // garis di satu sisi saja yang berujung di ritsleting: punggungnya tidak ikut, karena di sana tidak ada tempatnya berhenti
      const S0 = terusan(q, sisi); if (S0.length > 1) punggung(S0.map((p) => baliknya(q.pola, p, B)), { ke: (p) => baliknya(q.pola, q.peta.ke(p), B), dari: (p) => q.peta.dari(baliknya(B, p, q.pola)) }, 'terus'); return H;
    }
    const q = punggung(K0, sama, null); if (!q || g.tertutup || g.terus === false) return H; const U = [q.K[0], q.K.at(-1)], jauh = U.map((p, e) => !q.temu[e] && Math.abs(p[0] - cB) > LENGAN && p[1] > 9), sisi = U.map((p, e) => !q.temu[e] && Math.abs(p[0] - cB) > SISI && p[1] > KETIAK);
    const melintang = q.temu[0] !== q.temu[1] ? jauh[q.temu[0] ? 1 : 0] : jauh[0] && jauh[1] && (U[0][0] - cB) * (U[1][0] - cB) < 0; if (g.terus !== true && !melintang && !sisi.some(Boolean)) return H;
    for (const [ke, sg] of [[KR, -1], [KN, 1]]) {      // sisi kiri pemakai di x < garis tengah punggung. Garis tanpa cermin yang melintang dibagi dua di garis tengah, satu untuk tiap panel depan
      if (!g.cermin && g.terus !== true && !melintang && !U.some((p, e) => sisi[e] && sg * (p[0] - cB) > 0)) continue; const R = setengah(terusan(q, sisi), cB, sg); if (!R || panjangKe(R).at(-1) < 1) continue; const peta = { ke: (p) => baliknya(B, p, ke), dari: (p) => baliknya(ke, p, B) }; dada(R.map(peta.ke), ke, peta, 'terus');
    }
    return H;
  }
  function setengah(K, c, sg) {               // bagian kurva terpanjang di satu sisi garis tegak x = c
    const R = []; let r = null; for (let i = 0; i < K.length; i++) { const ada = sg * (K[i][0] - c) >= 0, silang = () => { const t = (c - K[i - 1][0]) / (K[i][0] - K[i - 1][0]); return [c, K[i - 1][1] + (K[i][1] - K[i - 1][1]) * t]; }; if (ada && !r) r = i ? [silang()] : []; if (ada) r.push(K[i]); else if (r) { r.push(silang()); R.push(r); r = null; } }
    if (r) R.push(r); return R.filter((q) => q.length > 1).sort((a, b) => panjangKe(b).at(-1) - panjangKe(a).at(-1))[0] || null;
  }
  // garis yang digambar (belum disambung ke tepi) di semua tempatnya: tempat ujung garis lain bisa berhenti
  function goresGaris(g) {
    const K = lengkung(g.titik, g.tertutup, 0.6), L = K.length < 2 ? [] : [{ g, pola: g.pola, K }], c = tengahPola('belakang'); if (g.cermin) for (const k of [...L]) L.push({ g, pola: seberangPola(k.pola), K: k.K.map((p) => cerminkan(k.pola, p)) });
    if (g.terus !== false) for (const k of [...L]) if (k.pola !== 'belakang') L.push({ g, pola: 'belakang', K: k.K.map((p) => baliknya(k.pola, p, 'belakang')) }); else for (const [ke, sg] of [['depan_kiri', -1], ['depan_kanan', 1]]) { const R = setengah(k.K, c, sg); if (R) L.push({ g, pola: ke, K: R.map((p) => baliknya('belakang', p, ke)) }); }
    return L;
  }
  // garis jahitan badan yang dinyalakan (dada, punggung) ikut membatasi potongan; yang menyatu dengan tepi ventilasi mengikuti tepi kain yang terangkat
  function jahitanTetap(pola) {
    const h = pundak[pola === 'belakang' ? 'belakang' : 'depan'], [x, , w] = rectPola(pola), X = []; if (!h) return []; for (let i = -1; i <= 2 * w + 1; i++) X.push(x + i / 2); if (h.menyatu) for (let i = -40; i <= 40; i++) X.push(C_.cx + (i / 40) * C_.W);
    const K = X.sort((a, b) => a - b).filter((v, i) => !i || v - X[i - 1] > 1e-3).map((v) => [v, h.Y(pola, v)]); K.menyatu = !!h.menyatu; return [K];
  }
  const garisDi = (K, x) => { let i = 1; while (i < K.length - 1 && K[i][0] < x) i++; const [a, b] = K[i - 1], [c, d] = K[i]; return b + (d - b) * jepit((x - a) / (c - a || 1), 0, 1); };
  const yTetap = (pola, x) => { const T = jahitanTetap(pola)[0]; return T ? garisDi(T, x) : null; }, bawahTetap = (pola) => { const T = jahitanTetap(pola)[0]; return T ? Math.max(...T.map((p) => p[1])) : null; };      // tinggi garis itu di kolom x; titik terbawahnya
  // ujung garis yang lewat lebih dari 4 mm di luar kain dibuang (di tepi ritsleting & di balik kain penutup)
  function pasUjung(k) {
    const P = luarPola(k.pola), F = k.F, n = F.length; let a = 0, b = n - 1; while (a < b && !didalamPoli(P, F[a][0], F[a][1])) a++; while (b > a && !didalamPoli(P, F[b][0], F[b][1])) b--; if (b - a < 1) return;
    let l = 0; while (a > 0 && l < 0.4) { l += jauh2(F[a], F[a - 1]); a--; } l = 0; while (b < n - 1 && l < 0.4) { l += jauh2(F[b], F[b + 1]); b++; } if (!a && b === n - 1) return; const s = panjangKe(F); k.a += s[a]; k.b -= s[n - 1] - s[b]; k.F = F.slice(a, b + 1);
  }
  // ujung garis yang bertemu garis lain berhenti di situ (sambungan T): yang kelewatan sampai 2,5 cm dipotong, yang belum sampai diteruskan
  function sambungUjung(L) {
    const LEWAT = 2.5, silang = (k, awal, O, so, a, b, tetap_ = false) => {      // titik potong k dengan O di dekat ujungnya: jarak dari ujung yang digambar (negatif = di bagian yang ditambahkan)
      const n = k.K.length, T = k.s[n - 1], g = k.gambar[awal ? 0 : 1], hasil = [];
      for (let i = 0; i < n - 1; i++) {
        const j = awal ? i : n - 2 - i, p = k.K[j], q = k.K[j + 1], dari = awal ? k.s[j] : T - k.s[j + 1]; if (dari > g + 3.5) break;
        const x0 = Math.min(p[0], q[0]), x1 = Math.max(p[0], q[0]), y0 = Math.min(p[1], q[1]), y1 = Math.max(p[1], q[1]);
        for (let m = 0; m < O.length - 1; m++) {
          const u = O[m], v = O[m + 1]; if (Math.max(u[0], v[0]) < x0 || Math.min(u[0], v[0]) > x1 || Math.max(u[1], v[1]) < y0 || Math.min(u[1], v[1]) > y1) continue;
          const dx = q[0] - p[0], dy = q[1] - p[1], ex = v[0] - u[0], ey = v[1] - u[1], d = dx * ey - dy * ex; if (Math.abs(d) < 1e-12) continue; const t = ((u[0] - p[0]) * ey - (u[1] - p[1]) * ex) / d, w = ((u[0] - p[0]) * dy - (u[1] - p[1]) * dx) / d; if (t < 0 || t > 1 || w < 0 || w > 1) continue;
          const di = so[m] + w * (so[m + 1] - so[m]); if (di < a - 0.2 || di > b + 0.2) continue; const l = jauh2(p, q); hasil.push(awal ? k.s[j] + t * l : T - (k.s[j] + t * l));
        }
      }
      return hasil.filter((h) => h <= g + (tetap_ ? 3.5 : g > 0.9 ? LEWAT : 0) + 1e-6).map((h) => h - g);
    };
    for (const k of L) { k.a = 0; k.b = k.s.at(-1); }
    const tetap = {}; for (const p of POLA_POTONG) tetap[p] = jahitanTetap(p).map((K) => ({ K, s: panjangKe(K), menyatu: !!K.menyatu }));
    for (let putaran = 0; putaran < 2; putaran++) for (const k of L) if (!k.tertutup) for (const awal of [true, false]) {
      const g = k.gambar[awal ? 0 : 1], R = []; for (const o_ of L) if (o_.g !== k.g && o_.pola === k.pola) R.push(...silang(k, awal, o_.K, o_.s, o_.a, o_.b)); for (const o_ of tetap[k.pola]) R.push(...silang(k, awal, o_.K, o_.s, 0, 1e9, true));
      const m = R.length ? R.reduce((x, y) => (Math.abs(y) < Math.abs(x) ? y : x)) : null; if (awal) k.a = m === null ? 0 : g + m; else k.b = k.s.at(-1) - (m === null ? 0 : g + m); k[awal ? 'T0' : 'T1'] = m !== null;
    }
    for (const k of L) { if (k.b - k.a < 0.5) { k.a = 0; k.b = k.s.at(-1); } k.F = antara(k.K, k.s, k.a, k.b); if (!k.tertutup) pasUjung(k); }
    return tetap;
  }

  function siapkanPotong() {                   // peta seluas kanvas pola, baru dibuat saat pertama kali dipakai
    if (potong.peta) return; potong.kisi = buatGaris([]); potong.peta = new Uint8Array(GN * GN); const t = (potong.petaTex = new THREE.DataTexture(potong.peta, GN, GN, THREE.RedFormat, THREE.UnsignedByteType)); t.minFilter = t.magFilter = THREE.NearestFilter; t.colorSpace = THREE.NoColorSpace; t.flipY = false; t.needsUpdate = true;
    shared.uPotong.value.dispose(); shared.uPeta.value.dispose(); shared.uPotong.value = potong.kisi.tex; shared.uPeta.value = t;
  }
  const kotakPeta = (pola) => { const P = luarPola(pola), X = P.map((p) => p[0]), Y = P.map((p) => p[1]), x0 = Math.max(0, Math.floor((Math.min(...X) - 0.6) * KP)), y0 = Math.max(0, Math.floor((Math.min(...Y) - 0.6) * KP)); return [x0, y0, Math.min(GN, Math.ceil((Math.max(...X) + 0.6) * KP)) - x0, Math.min(GN, Math.floor((Math.max(...Y) + 0.5) * KP)) - y0]; };
  // kedua panel depan bersebelahan di kanvas (dengan kain tambahan di depan jaraknya tinggal beberapa mm): tiap baris dibagi tepat di tengah-tengah kedua tepinya. l0, l1 = kolom pertama & terakhir + 1 milik pola itu
  function batasBaris(pola, bx, by, w, h) {
    const l0 = new Int16Array(h), l1 = new Int16Array(h).fill(w); if (pola !== 'belakang') for (let j = 0; j < h; j++) { const y = (by + j + 0.5) / KP, a = irisPoli(luarPola('depan_kanan'), y).at(-1), b = irisPoli(luarPola('depan_kiri'), y)[0], m = jepit(Math.round((a != null && b != null ? 0.5 * (a + b) : a != null ? a + 0.8 : b != null ? b - 0.8 : 0.5 * (DCK + DCN)) * KP) - bx, 0, w); if (pola === 'depan_kiri') l0[j] = m; else l1[j] = m; }
    return { l0, l1 };
  }
  // jarak & posisi ke garis (mm) di peta; polos = tanpa jahitan (posisinya di bawah -500), 3 = garis jahitan badan (di bawah -95000), 2 = yang menyatu dengan tepi ventilasi (di bawah -165000). l0, l1: batas kolom tiap baris
  function tulisGaris(F, [bx, by, bh, l0, l1], polos) {
    const { D, best } = potong.kisi, mm = 10 / KP, W = 6; let s0 = polos === 2 ? -190000 : polos === 3 ? -140000 : polos ? -90000 : 0;
    for (let i = 0; i < F.length - 1; i++) {
      const x0 = F[i][0] * 10, y0 = F[i][1] * 10, x1 = F[i + 1][0] * 10, y1 = F[i + 1][1] * 10, L = Math.hypot(x1 - x0, y1 - y0); if (L < 1e-6) continue; const tx = (x1 - x0) / L, ty = (y1 - y0) / L, awal = i === 0, akhir = i === F.length - 2;
      for (let py = Math.max(by, Math.floor((Math.min(y0, y1) - W) / mm)); py <= Math.min(by + bh - 1, Math.ceil((Math.max(y0, y1) + W) / mm)); py++) for (let px = Math.max(bx + l0[py - by], Math.floor((Math.min(x0, x1) - W) / mm)); px < Math.min(bx + l1[py - by], 1 + Math.ceil((Math.max(x0, x1) + W) / mm)); px++) {
        const dx = (px + 0.5) * mm - x0, dy = (py + 0.5) * mm - y0, a = dx * tx + dy * ty; if ((awal && a < 0) || (akhir && a > L)) continue; const e = dx * ty - dy * tx, d = Math.hypot(e, a - Math.max(0, Math.min(L, a))), q = py * GN + px; if (d > W || d >= best[q]) continue;
        best[q] = d; D[2 * q] = Math.sign(e || 1) * d; D[2 * q + 1] = s0 + Math.max(0, Math.min(L, a));
      }
      s0 += L;
    }
  }
  // petak peta yang berada di dalam pola: per baris pasangan kolom [awal, akhir], dan petak-petak di tepinya. Dihitung sekali per bentuk pola
  function petakPola(pola) {
    let M = potong.petak.get(pola); const P = luarPola(pola), P2 = luarPola(LAWAN[pola]); if (M && M.P === P && M.P2 === P2) return M; const [bx, by, w, h] = kotakPeta(pola), { l0, l1 } = batasBaris(pola, bx, by, w, h), baris = [], dalam = new Uint8Array(w * h), tepi = [];
    for (let j = 0; j < h; j++) { const X = irisPoli(P, (by + j + 0.5) / KP), R = []; for (let i = 0; i + 1 < X.length; i += 2) { const a = Math.max(l0[j], Math.ceil(X[i] * KP - 0.5) - bx), b = Math.min(l1[j] - 1, Math.floor(X[i + 1] * KP - 0.5) - bx); if (b >= a) { R.push(a, b); dalam.fill(1, j * w + a, j * w + b + 1); } } baris.push(R); }
    for (let i = 0; i < w * h; i++) if (dalam[i]) { const x = i % w; if (!x || x === w - 1 || i < w || i >= w * h - w || !dalam[i - 1] || !dalam[i + 1] || !dalam[i - w] || !dalam[i + w]) tepi.push(i); }
    M = { P, P2, bx, by, w, h, l0, l1, baris, tepi, kanan: new Uint8Array(w * h), bawah: new Uint8Array(w * h), lab: new Uint8Array(w * h) }; potong.petak.set(pola, M); return M;
  }
  // satu pola: bidang di antara garis-garisnya diberi nomor. Dua petak bersebelahan bersambung bila ruas di antara pusatnya tidak dipotong garis mana pun, jadi pemisahannya tepat berapa pun rapatnya garis.
  // Nomor (dan warnanya) bertahan: bidang baru mewarisi nomor bidang lama yang paling banyak ditempatinya
  function petakan(pola, L, tetap, acuan) {
    const M = petakPola(pola), { bx, by, w, h, baris, kanan, bawah, lab, l0: kol0, l1: kol1 } = M, n = w * h, { D, best } = potong.kisi, belah = Array.from({ length: h }, () => []);      // kanan / bawah: ada garis di antara petak ini dan petak di kanan / bawahnya; belah: kolom garisnya per baris
    kanan.fill(0); bawah.fill(0); lab.fill(0); for (let j = 0; j < h; j++) { const q = (by + j) * GN + bx; D.fill(99, 2 * (q + kol0[j]), 2 * (q + kol1[j])); best.fill(1e9, q + kol0[j], q + kol1[j]); }
    for (const k of L) tulisGaris(k.F, [bx, by, h, kol0, kol1], k.g.jahit === 'tanpa'); for (const k of tetap) tulisGaris(k.K, [bx, by, h, kol0, kol1], k.menyatu ? 2 : 3);
    for (const F of [...L.map((k) => k.F), ...tetap.map((k) => k.K)]) {
      const G = F.map(([x, y]) => [x * KP - bx - 0.5 + 1.31e-4, y * KP - by - 0.5 + 0.77e-4]), m = G.length - 1; for (const [i, j] of [[0, 1], [m, m - 1]]) { const l = jauh2(G[i], G[j]) || 1; G[i] = [G[i][0] + ((G[i][0] - G[j][0]) / l) * 0.15, G[i][1] + ((G[i][1] - G[j][1]) / l) * 0.15]; }      // geseran kecil: garis tidak pernah tepat di pusat petak; ujungnya lewat 0,2 mm: sambungannya tidak bocor
      for (let k = 0; k < m; k++) {
        const [ax, ay] = G[k], [cx, cy] = G[k + 1], dx = cx - ax, dy = cy - ay;
        if (Math.abs(dy) > 1e-9) for (let j = Math.max(0, Math.ceil(Math.min(ay, cy))); j <= Math.min(h - 1, Math.floor(Math.max(ay, cy))); j++) { const i = Math.floor(ax + (dx * (j - ay)) / dy); if (i >= 0 && i < w && !kanan[j * w + i]) { kanan[j * w + i] = 1; belah[j].push(i); } }
        if (Math.abs(dx) > 1e-9) for (let i = Math.max(0, Math.ceil(Math.min(ax, cx))); i <= Math.min(w - 1, Math.floor(Math.max(ax, cx))); i++) { const j = Math.floor(ay + (dy * (i - ax)) / dx); if (j >= 0 && j < h) bawah[j * w + i] = 1; }
      }
    }
    // tiap baris dipotong garis menjadi ruas; ruas yang bertemu di baris berikutnya (tanpa garis di antaranya) satu bidang
    const A = [], B = [], R = [], akar = [], cari = (i) => { while (akar[i] !== i) i = akar[i] = akar[akar[i]]; return i; }; let l0 = 0, l1 = 0;
    for (let j = 0; j < h; j++) {
      const s0 = A.length, C = belah[j].sort((a, b) => a - b); for (let q = 0; q < baris[j].length; q += 2) { let a = baris[j][q]; const b = baris[j][q + 1]; for (const c of C) if (c >= a && c < b) { A.push(a); B.push(c); R.push(j); a = c + 1; } A.push(a); B.push(b); R.push(j); }
      for (let i = s0; i < A.length; i++) akar.push(i); let p = l0; for (let i = s0; i < A.length; i++) { while (p < l1 && B[p] < A[i]) p++; for (let k = p; k < l1 && A[k] <= B[i]; k++) { const e = Math.min(B[i], B[k]); for (let x = Math.max(A[i], A[k]); x <= e; x++) if (!bawah[(j - 1) * w + x]) { akar[cari(i)] = cari(k); break; } } } l0 = s0; l1 = A.length;
    }
    const nomor = new Map(), luas = [0]; let jml = 0; const milik = A.map((a, i) => { const r = cari(i); let c = nomor.get(r); if (!c) { c = jml < 250 ? ++jml : jml; nomor.set(r, c); luas[c] ??= 0; } luas[c] += B[i] - a + 1; return c; });
    const kecil = luas.map((c, i) => i > 0 && c < 0.5 * KP * KP); for (let i = 0; i < A.length; i++) lab.fill(milik[i], R[i] * w + A[i], R[i] * w + B[i] + 1);
    if (kecil.includes(true)) {                // serpihan di bawah ½ cm²: menyatu dengan tetangga yang paling panjang bersentuhan dengannya
      const T = new Map(), lihat = (a, q) => { if (q >= 0 && q < n && lab[q] && !kecil[lab[q]]) { let t = T.get(a); if (!t) T.set(a, (t = new Map())); t.set(lab[q], (t.get(lab[q]) || 0) + 1); } };
      milik.forEach((c, i) => { if (!kecil[c]) return; const q = R[i] * w; if (A[i] > 0) lihat(c, q + A[i] - 1); if (B[i] < w - 1) lihat(c, q + B[i] + 1); for (let x = A[i]; x <= B[i]; x++) { lihat(c, q + x - w); lihat(c, q + x + w); } });
      milik.forEach((c, i) => { if (!kecil[c]) return; milik[i] = 0; lab.fill([...(T.get(c) || [])].sort((p, q) => q[1] - p[1])[0]?.[0] || 0, R[i] * w + A[i], R[i] * w + B[i] + 1); });
    }
    let batas = M.tepi; const isi_ = (dari, ke_, baru) => { const x = ke_ % w, j = (ke_ - x) / w; if (x >= kol0[j] && x < kol1[j] && !lab[ke_]) { lab[ke_] = lab[dari]; baru.push(ke_); } };
    for (let r = 0; r < 5 && batas.length; r++) { const baru = []; for (const i of batas) { if (!lab[i]) continue; const x = i % w; if (x > 0 && !kanan[i - 1]) isi_(i, i - 1, baru); if (x < w - 1 && !kanan[i]) isi_(i, i + 1, baru); if (i >= w && !bawah[i - w]) isi_(i, i - w, baru); if (i < n - w && !bawah[i]) isi_(i, i + w, baru); } batas = baru; }      // melebar 7 mm ke luar pola: tepi kainnya tidak bergaris
    // nomor tetap: dibandingkan dengan peta sebelumnya, tiap petak kedua sudah cukup
    const dulu = acuan || potong.peta, H = new Int32Array((jml + 1) * NPOT); for (let i = 0; i < A.length; i++) { const c = milik[i] * NPOT, q = (by + R[i]) * GN + bx; if (c && (R[i] & 1 || kecil.length < 3)) for (let x = A[i]; x <= B[i]; x += 2) H[c + dulu[q + x]]++; }
    const pasang_ = []; for (let c = 1; c <= jml; c++) for (let o_ = 1; o_ < NPOT; o_++) if (H[c * NPOT + o_]) pasang_.push([H[c * NPOT + o_], c, o_]); pasang_.sort((a, b) => b[0] - a[0]);
    const no = new Uint8Array(jml + 1), induk = new Uint8Array(jml + 1), ambil_ = new Set(); for (const [, c, o_] of pasang_) { if (!induk[c]) induk[c] = o_; if (!no[c] && !ambil_.has(o_)) { no[c] = o_; ambil_.add(o_); } }
    return { pola, M, jml, kecil, no, induk };
  }
  // susun ulang seluruh potongan sesudah garisnya berubah. acuan = peta sebelum garisnya mulai ditarik (warnanya tidak ikut hanyut selama tarikan). Hasil: nomor potongan yang baru lahir -> nomor induknya
  function bangunPotong({ paksa = false, acuan = null } = {}) {
    if (!potong.peta && !potong.garis.length) return new Map(); siapkanPotong();
    const gores = potong.garis.flatMap(goresGaris); potong.kurva = potong.garis.flatMap((g) => wujudGaris(g, gores.filter((k) => k.g !== g))); const tetap = sambungUjung(potong.kurva), baru = new Map(), hasil = [];
    for (const pola of POLA_POTONG) {
      const L = potong.kurva.filter((k) => k.pola === pola), T = tetap[pola], sidik = JSON.stringify([kerah.id, kunciDepan(), L.map((k) => [k.g.jahit, k.F.length, ...[0, 0.25, 0.5, 0.75, 1].flatMap((t) => k.F[Math.round(t * (k.F.length - 1))].map((v) => Math.round(v * 200))), Math.round(k.F.reduce((a, p, i) => a + p[0] * (1 + (i % 7)) + p[1] * (1 + (i % 5)), 0) * 50)]), T.map((k) => k.K)]);
      if (!paksa && potong.sidik[pola] === sidik) continue; potong.sidik[pola] = sidik; hasil.push(petakan(pola, L, T, acuan?.peta));
    }
    if (!hasil.length) return baru;
    const dipakai = new Set(); for (const r of hasil) { for (const v of r.no) dipakai.add(v); potong.nomorPola[r.pola] = null; } for (const L of Object.values(potong.nomorPola)) for (const v of L || []) dipakai.add(v);
    const warnaLama = acuan ? acuan.warna : [...potong.warna], warnaKini = new Array(NPOT).fill(null), milikLama = acuan?.milik || [...potong.milik], milikKini = new Array(NPOT).fill(null); for (const pola of POLA_POTONG) { const r = hasil.find((q) => q.pola === pola); for (const v of r ? r.no : potong.nomorPola[pola] || []) if (v) { warnaKini[v] = r ? warnaLama[v] : potong.warna[v]; milikKini[v] = r ? milikLama[v] : potong.milik[v]; } }
    for (const r of hasil) {
      for (let c = 1; c <= r.jml; c++) if (!r.no[c] && !r.kecil[c]) { let v = 1; while (v < NPOT && dipakai.has(v)) v++; if (v === NPOT) { r.no[c] = r.induk[c]; continue; } dipakai.add(v); r.no[c] = v; baru.set(v, r.induk[c]); warnaKini[v] = warnaLama[r.induk[c]] || null; milikKini[v] = milikLama[r.induk[c]] || null; }
      const { bx, by, w, h, lab, l0, l1 } = r.M, { no } = r, peta = potong.peta; for (let j = 0; j < h; j++) for (let i = l0[j], q = (by + j) * GN + bx, s = j * w; i < l1[j]; i++) peta[q + i] = no[lab[s + i]]; potong.nomorPola[r.pola] = [...new Set(no)].filter(Boolean); potong.rinciPola[r.pola] = null;
    }
    potong.warna = warnaKini; potong.milik = milikKini; potong.rinci = null; potong.kisi.tex.needsUpdate = true; potong.petaTex.needsUpdate = true; warnaPotongKeShader(); return baru;
  }
  function warnaPotongKeShader() { const U = shared.uWarnaPot.value, c = new THREE.Color(); for (let i = 0; i < NPOT; i++) { const w = potong.warna[i]; if (w) { c.set(w); U[i].set(c.r, c.g, c.b, 1); } else U[i].set(1, 1, 1, 0); } shared.uPotOn.value = potong.garis.length || potong.warna.some(Boolean) ? 1 : 0; aturShaderPot(); requestRender(); }
  const potonganDi = (x, y) => (potong.peta && x >= 0 && y >= 0 && x < S && y < S ? potong.peta[Math.floor(y * KP) * GN + Math.floor(x * KP)] || null : null);

  // rincian tiap potongan: letak, ukuran, luas (tanpa kampuh), titik paling dalam, dan nama letaknya
  function rinciPotong() {
    if (potong.rinci) return potong.rinci; siapkanPotong(); if (!Object.keys(potong.sidik).length) bangunPotong({ paksa: true }); const hasil = [];
    for (const pola of POLA_POTONG) {
      if (potong.rinciPola[pola]) { for (const r of potong.rinciPola[pola]) r.warna = potong.warna[r.id]; hasil.push(...potong.rinciPola[pola]); continue; } const [bx, by, w, h] = kotakPeta(pola), P = luarPola(pola), J = new Uint16Array(w * h), peta = potong.peta, ada = [], id = new Uint8Array(w * h);
      for (let j = 0; j < h; j++) { const y = (by + j + 0.5) / KP, X = irisPoli(P, y); for (let q = 0; q + 1 < X.length; q += 2) for (let i = Math.max(0, Math.ceil(X[q] * KP - 0.5) - bx); i <= Math.min(w - 1, Math.floor(X[q + 1] * KP - 0.5) - bx); i++) id[j * w + i] = peta[(by + j) * GN + bx + i]; }
      // jarak ke tepi potongan (chamfer 5-7), dua kali jalan: dari kiri atas, lalu dari kanan bawah sekalian mencatat ukurannya
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const q = j * w + i, v = id[q]; if (!v) continue; if (!i || !j || i === w - 1 || id[q - 1] !== v || id[q - w] !== v || id[q - w - 1] !== v || id[q - w + 1] !== v) J[q] = 3; else { let m = J[q - 1] + 5, s = J[q - w] + 5; if (s < m) m = s; s = J[q - w - 1] + 7; if (s < m) m = s; s = J[q - w + 1] + 7; J[q] = s < m ? s : m; } }
      for (let j = h - 1; j >= 0; j--) for (let i = w - 1; i >= 0; i--) {
        const q = j * w + i, v = id[q]; if (!v) continue; let m = J[q]; if (i === w - 1 || j === h - 1 || !i || id[q + 1] !== v || id[q + w] !== v || id[q + w + 1] !== v || id[q + w - 1] !== v) m = Math.min(m, 3); else { let s = J[q + 1] + 5; if (s < m) m = s; s = J[q + w] + 5; if (s < m) m = s; s = J[q + w + 1] + 7; if (s < m) m = s; s = J[q + w - 1] + 7; if (s < m) m = s; } J[q] = m;
        const r = ada[v] || (ada[v] = { id: v, pola, n: 0, x0: 1e9, x1: -1, y0: 1e9, y1: -1, d: -1, x: 0, y: 0 }); r.n++; if (i < r.x0) r.x0 = i; if (i > r.x1) r.x1 = i; if (j < r.y0) r.y0 = j; if (j > r.y1) r.y1 = j; if (m > r.d) { r.d = m; r.x = i; r.y = j; }
      }
      let [t0, t1] = luasTinggi(pola); const c = tengahPola(pola), bahu = bawahTetap(pola); if (bahu != null) t0 = bahu;
      hasil.push(...(potong.rinciPola[pola] = ada.filter((r) => r && r.n > 0.5 * KP * KP).map((r) => {
        const x = (bx + r.x + 0.5) / KP, y = (by + r.y + 0.5) / KP, lebar = (r.x1 - r.x0 + 1) / KP, tinggi = (r.y1 - r.y0 + 1) / KP, kiri = (bx + r.x0) / KP, atas = (by + r.y0) / KP, wPola = info.pola[pola].rect_cm[2], diBahu = bahu != null && atas + tinggi < bahu + 0.4, tt = tinggi / (t1 - t0), yt = (atas + tinggi / 2 - t0) / (t1 - t0), tegak = diBahu || tt > 0.9 ? '' : yt < 0.42 ? 'atas' : yt > 0.58 ? 'bawah' : tt > 0.6 ? '' : 'tengah';
        const xt = kiri + lebar / 2, dtg = lebar > 0.62 * wPola || (pola === 'belakang' && Math.abs(xt - c) < 2.5) ? '' : pola === 'belakang' ? (xt > c ? 'kanan' : 'kiri') : Math.abs(xt - c) < 0.5 * wPola ? 'sisi dalam' : 'sisi luar';
        const dasarNama = (diBahu ? { depan_kiri: 'Dada atas kiri', depan_kanan: 'Dada atas kanan', belakang: 'Punggung atas' } : { depan_kiri: 'Depan kiri', depan_kanan: 'Depan kanan', belakang: 'Belakang' })[pola], penuh = !tegak && !dtg, tengahnya = penuh && !diBahu && lebar < 0.5 * wPola ? 'tengah' : '';
        return { id: r.id, pola, nama: [dasarNama, tegak || tengahnya, dtg].filter(Boolean).join(' '), utuh: lebar > 0.94 * wPola && tinggi > 0.94 * (t1 - t0), atas: diBahu, warna: potong.warna[r.id], x, y, kotak: { x: kiri, y: atas, w: lebar, h: tinggi }, luasCm2: r.n / (KP * KP), tebalCm: (2 * r.d) / 5 / KP };
      }).sort((a, b) => a.y - b.y || a.x - b.x)));
    }
    hasil.forEach((r, i) => { r.nomor = i + 1; }); return (potong.rinci = hasil);
  }
  const luasTinggi = (pola) => { const G = luarPola(pola); let a = 1e9, b = -1e9; for (const [, y] of G) { if (y < a) a = y; if (y > b) b = y; } return [a, b]; };      // y teratas & terbawah pola yang sedang tampil
  // lengkungan tertajam (jari-jari terkecil, cm) di bagian garis yang ada di kain, beserta letaknya
  function tertajam(k) {
    let m = { r: 1e9, x: 0, y: 0 }; const F = k.F, s = panjangKe(F), P = luarPola(k.pola), bercermin = k.g.cermin && !k.tertutup; for (let t = Math.max(1.2, k.gambar[0] - k.a + 0.8), T = Math.min(s.at(-1) - 1.2, k.s.at(-1) - k.gambar[1] - k.a - 0.8); t < T; t += 0.4) { const a = titikDi(F, s, t - 0.8), b = titikDi(F, s, t), c = titikDi(F, s, t + 0.8), A = jauh2(b, c), B = jauh2(a, c), C = jauh2(a, b), L = Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])); const r = L < 1e-9 ? 1e9 : (A * B * C) / (2 * L); if (r < m.r && !(bercermin && Math.abs(sDi(k.pola, b)) < 1.2) && didalamPoli(P, b[0], b[1]) && !k.g.titik.some((p) => p[2] && jauh2(k.ke(p), b) < 1.2)) m = { r, x: b[0], y: b[1] }; }
    return m;
  }

  // --- yang dipakai situs ---
  function rapikanGaris(g) {
    const pola = POLA_POTONG.includes(g.pola) ? g.pola : 'depan_kiri', titik = (Array.isArray(g.titik) ? g.titik : []).filter((p) => p && Number.isFinite(+p[0]) && Number.isFinite(+p[1])).slice(0, 40).map((p) => (p[2] ? [+p[0], +p[1], 1] : [+p[0], +p[1]])); if (titik.length < 2) return null;
    return { id: g.id ?? ++potong.nomor, pola, titik, tertutup: !!g.tertutup && titik.length > 2, cermin: !!g.cermin, terus: g.terus === true || g.terus === false ? g.terus : 'otomatis', jahit: g.jahit === 'tanpa' ? 'tanpa' : 'tindas' };
  }
  const salinGaris = (g) => ({ ...g, titik: g.titik.map((p) => p.map((v) => Math.round(v * 100) / 100)) });
  // bidang di balik garis jahitan badan yang sebagian besar bertemu bidang-bidang L ikut serta, kecuali sudah punya warna sendiri
  function lewatJahitan(L) {
    if (!L.length) return L; const H = new Set(L); for (const pola of POLA_POTONG) { const s = getSeam(pola), T = jahitanTetap(pola)[0]; if (!T || !s?.on || s.color) continue; const [x0, , w] = rectPola(pola), N = new Map(); for (let x = x0; x < x0 + w; x += 0.5) { const y = garisDi(T, x), a = potonganDi(x, y - 0.4), b = potonganDi(x, y + 0.4); if (!a || !b || a === b) continue; for (const [p, q] of [[a, b], [b, a]]) { const n = N.get(p) || [0, 0]; n[0]++; if (H.has(q)) n[1]++; N.set(p, n); } } for (const [v, [n, m]] of N) if (m > 0.6 * n && !potong.warna[v] && !potong.kurva.some((k) => k.pola === pola && k.F.some((p, i) => i % 6 === 3 && [[0.4, 0], [-0.4, 0], [0, 0.4], [0, -0.4]].some(([a, b]) => potonganDi(p[0] + a, p[1] + b) === v)))) H.add(v); }
    return [...H];
  }
  // sisi garis yang lebih sempit (dihitung di semua wujudnya) = potongan barunya; dipakai untuk langsung mewarnainya
  function sisiBaru(id, lahir) {
    const luas = [0, 0], nomor = [new Set(), new Set()], R = rinciPotong(), W = potong.kurva.filter((k) => k.g.id === id); if (!lahir.size) return [];
    for (const k of W) { const s = panjangKe(k.F), T = s.at(-1); for (let t = 0.5; t < T; t += 0.5) { const [x, y] = titikDi(k.F, s, t), [X, Y] = titikDi(k.F, s, Math.min(T, t + 0.1)), l = Math.hypot(X - x, Y - y); if (l < 1e-6 || !didalamPoli(luarPola(k.pola), x, y)) continue; for (const e of [0, 1]) { const q = e ? -0.4 : 0.4, v = potonganDi(x + ((Y - y) / l) * q, y - ((X - x) / l) * q); if (v) nomor[e].add(v); } } }
    for (const e of [0, 1]) for (const v of nomor[e]) luas[e] += R.find((r) => r.id === v)?.luasCm2 || 0; const induk = new Set(lahir.values()), e = luas[0] <= luas[1] ? 0 : 1; return lewatJahitan([...nomor[e]].filter((v) => !nomor[1 - e].has(v) && (lahir.has(v) || induk.has(v))));
  }
  // garis baru. warna (pilihan) = potongan yang terbentuk di sisi sempitnya langsung diberi warna itu. Hasil: id garis, atau null bila garisnya tidak bisa dipakai (terlalu pendek, di luar kain, atau sudah terlalu banyak)
  function tambahGarisPotong(opt = {}) {
    if (potong.garis.length >= MAKS_GARIS) return null; const g = rapikanGaris(opt); if (!g || !wujudGaris(g).length) return null; potong.garis.push(g); potong.nomor = Math.max(potong.nomor, +g.id || 0);
    const lahir = bangunPotong(); if (opt.warna) { for (const v of sisiBaru(g.id, lahir)) potong.warna[v] = opt.warna; potong.rinci = null; } warnaPotongKeShader(); return g.id;
  }
  function ubahGarisPotong(id, opt = {}, acuan = null) {
    const i = potong.garis.findIndex((g) => g.id === id); if (i < 0) return false; const lama = potong.garis[i], g = rapikanGaris({ ...lama, ...opt, id }); if (!g || !wujudGaris(g).length) return false;
    potong.garis[i] = g; bangunPotong({ acuan }); warnaPotongKeShader(); return true;
  }
  function hapusGarisPotong(id) { const i = potong.garis.findIndex((g) => g.id === id); if (i < 0) return false; potong.garis.splice(i, 1); bangunPotong(); if (!potong.garis.length && potong.warna.every((w, v) => !w || rinciPotong().some((r) => r.id === v))) potong.rinci = null; warnaPotongKeShader(); return true; }
  // potongan yang sama di sisi seberang (cermin) dan di balik badan (terus): bidangnya harus saling menunjuk
  function pasanganPotongan(id, { cermin = false, terus = false } = {}) {
    const R = rinciPotong(), a = R.find((r) => r.id === id), hasil = new Set([id]); if (!a) return [];
    const coba = (r, pola, f, g) => { const [x, y] = f([r.x, r.y]), v = potonganDi(x, y), b = v && R.find((q) => q.id === v && q.pola === pola); if (!b || hasil.has(v)) return; const [X, Y] = g([b.x, b.y]); if (potonganDi(X, Y) === r.id) hasil.add(v); };
    for (let putaran = 0; putaran < 2; putaran++) for (const v of [...hasil]) { const r = R.find((q) => q.id === v); if (cermin) coba(r, seberangPola(r.pola), (p) => cerminkan(r.pola, p), (p) => cerminkan(seberangPola(r.pola), p)); if (terus) { const ke = seberangBadan(r.pola, r.x); coba(r, ke, (p) => baliknya(r.pola, p, ke), (p) => baliknya(ke, p, r.pola)); } }
    return [...hasil];
  }
  // warna satu potongan (nomor dari pick().potongan atau getDaftarPotongan()); null = ikut warna bagiannya lagi. { cermin, terus } = juga pasangannya di sisi seberang / di balik badan. Hasil: nomor yang diwarnai
  function warnaiPotongan(id, hex, opt = {}) {
    if (!potong.peta) bangunPotong({ paksa: true }); if (!potong.peta || !potong.sidik.belakang) { siapkanPotong(); bangunPotong({ paksa: true }); } const L = pasanganPotongan(id, opt); if (!L.length) return []; for (const v of L) { potong.warna[v] = hex || null; if (!hex) potong.milik[v] = null; } if (potong.rinci) for (const r of potong.rinci) r.warna = potong.warna[r.id]; warnaPotongKeShader(); return L;
  }
  // { garis, warna }: seluruh rancangan, bisa disimpan sebagai JSON (yang diberikan ke situs ditambah jahitan: tinggi garis dada & punggung saat disimpan, 0 = mati). warna = titik di dalam potongannya + warnanya, jadi tidak bergantung pada nomor
  function getPotongan() { return { garis: potong.garis.map(salinGaris), warna: potong.warna.some(Boolean) ? rinciPotong().filter((r) => r.warna).map((r) => ({ pola: r.pola, x: Math.round(r.x * 100) / 100, y: Math.round(r.y * 100) / 100, warna: r.warna, ...(potong.milik[r.id] ? { bentuk: potong.milik[r.id] } : {}) })) : [] }; }
  function setPotongan(data) {
    const daftar = (L) => (Array.isArray(L) ? L.filter((q) => q && typeof q === 'object') : []), d = { garis: daftar(data?.garis), warna: daftar(data?.warna) }; potong.garis = d.garis.slice(0, MAKS_GARIS).map((g) => rapikanGaris({ ...g })).filter(Boolean); potong.nomor = Math.max(potong.nomor, 0, ...potong.garis.map((g) => +g.id || 0)); potong.warna.fill(null); potong.milik.fill(null); kosongkanPeta(); potong.sidik = {};
    if (potong.garis.length || d.warna.length || potong.peta) { siapkanPotong(); bangunPotong({ paksa: true }); } for (const w of d.warna) { let v = potonganDi(+w.x, +w.y); if (!v) for (const p of w.cadangan || []) if ((v = potonganDi(p[0], p[1]))) break; if (v && w.warna) { potong.warna[v] = w.warna; potong.milik[v] = w.bentuk || null; } } potong.rinci = null; warnaPotongKeShader(); const kini = getPotongan(), j = data?.jahitan; potong.tunggu = null;
    if (Array.isArray(j) && j.length === 2 && j.every((v) => Number.isFinite(v)) && !samaJahitan(j, jahitanKini()) && d.warna.every((w) => POLA_POTONG.includes(w.pola) && Number.isFinite(+w.x) && Number.isFinite(+w.y))) potong.tunggu = { data: { garis: potong.garis.map(salinGaris), warna: d.warna.map((w) => ({ ...w })), jahitan: j }, sidik: JSON.stringify(kini) };
    return simpanPotongan();
  }
  // daftar potongan kain yang sedang tampil: [{ id, nomor, nama, pola, warna, x, y (titik di dalamnya), kotak { x, y, w, h }, luasCm2, tebalCm (bagian terlebarnya), utuh }]
  const getDaftarPotongan = () => { const C = getColors(); return rinciPotong().map((r) => ({ ...r, kotak: { ...r.kotak }, dasar: C[r.atas ? (r.pola === 'belakang' ? 'BadanAtasBelakang' : 'BadanAtasDepan') : 'Badan'] })); };      // dasar = warna yang tampak selama potongannya belum diberi warna sendiri
  // garis yang benar-benar dipotong (sudah dihaluskan & disambung), untuk kanvas penyunting dan lembar produksi: [{ id, pola, titik (cm), tertutup, turunan: null | 'cermin' | 'terus' | 'terus-cermin', jahit, panjangCm }]
  const getGarisPotong = () => potong.kurva.map((k) => ({ id: k.g.id, pola: k.pola, titik: k.F.map((p) => [Math.round(p[0] * 100) / 100, Math.round(p[1] * 100) / 100]), tertutup: !!k.tertutup, turunan: k.turunan || null, jahit: k.g.jahit, panjangCm: Math.round(panjangKe(k.F).at(-1) * 10) / 10 }));
  // potongan yang berwarna sendiri digambar rata ke kanvas pola lain (mis. lembar produksi): sisi = piksel untuk seluruh kanvas pola, alfa = 0..1
  function lukisPotongan(ctx, { sisi = ctx.canvas.width, alfa = 1 } = {}) {
    if (!potong.peta) return; const H = [...potong.warna]; for (const r of getDaftarPotongan()) if (r.atas && !r.warna && r.dasar !== colors.Badan) H[r.id] = r.dasar; if (!H.some(Boolean)) return; const c = document.createElement('canvas'); c.width = c.height = GN; const x = c.getContext('2d'), I = x.createImageData(GN, GN), D = I.data, W = Array.from(H, (h) => { if (!h) return null; const n = parseInt(new THREE.Color(h).getHexString(), 16); return [n >> 16, (n >> 8) & 255, n & 255]; });
    for (let i = 0; i < potong.peta.length; i++) { const w = W[potong.peta[i]]; if (w) { D[4 * i] = w[0]; D[4 * i + 1] = w[1]; D[4 * i + 2] = w[2]; D[4 * i + 3] = 255; } } x.putImageData(I, 0, 0);
    const k = sisi / S; ctx.save(); ctx.globalAlpha *= alfa; ctx.beginPath(); for (const pola of POLA_POTONG) { luarPola(pola).forEach(([a, b], i) => (i ? ctx.lineTo(a * k, b * k) : ctx.moveTo(a * k, b * k))); ctx.closePath(); } ctx.clip(); ctx.imageSmoothingEnabled = false; ctx.drawImage(c, 0, 0, sisi, sisi); ctx.restore();
  }
  // yang perlu diperhatikan penjahit: [{ jenis: 'tajam' | 'sempit', garis | potongan, pola, x, y, nilaiCm, pesan }]
  function getPeringatanPotong() {
    const L = [], lihat = new Set(), angka = (v) => String(Math.round(v * 10) / 10).replace('.', ','); for (const k of potong.kurva) { if (k.g.jahit === 'tanpa' || lihat.has(k.g.id)) continue; const m = tertajam(k); if (m.r < 1.2) { lihat.add(k.g.id); L.push({ jenis: 'tajam', garis: k.g.id, pola: k.pola, x: m.x, y: m.y, nilaiCm: m.r, pesan: `Lekukan garis ${potong.garis.indexOf(k.g) + 1} terlalu tajam untuk dijahit rapi. Longgarkan sedikit.` }); } }
    if (potong.garis.length) for (const r of rinciPotong()) if (r.tebalCm < 1.8 && !r.utuh) L.push({ jenis: 'sempit', potongan: r.id, pola: r.pola, x: r.x, y: r.y, nilaiCm: r.tebalCm, pesan: `Potongan ${r.nomor} (${r.nama.toLowerCase()}) hanya selebar ${angka(r.tebalCm)} cm. Sebaiknya paling sempit 2 cm.` }); return L;
  }
  // rancangan yang dimuat atau dibuat dengan kerah / bagian depan lain: warna yang tidak ada tempatnya sekarang (mis. potongan di dekat leher O saat kerahnya V) tidak hilang. Rancangan aslinya diingat dan dipakai lagi pada pergantian berikutnya,
  // selama potongannya tidak diubah di antaranya
  function rancangAsal() {
    const kini = getPotongan(), s = JSON.stringify(kini), a = potong.asal, q = potong.tunggu; if (q && q.sidik === s) return q; if (a && a.sidik === s) return a;
    if (kini.warna.length) rinciPotong().filter((r) => r.warna).forEach((r, i) => { kini.warna[i].cadangan = titikCadangan(r); }); return { data: kini };
  }
  // titik-titik lain di dalam satu potongan, dari atas ke bawah: dipakai bila titik utamanya tidak ada di pola yang baru
  function titikCadangan(r) {
    const { bx, by, w, h } = petakPola(r.pola), H = []; for (let j = 4; j < h - 4; j += 8) { const o_ = (by + j) * GN + bx; let a = -1, m = 0, c = 0; for (let i = 0; i <= w; i++) { if (i < w && potong.peta[o_ + i] === r.id) { if (a < 0) a = i; } else if (a >= 0) { if (i - a > m) { m = i - a; c = (a + i) >> 1; } a = -1; } } if (m > 5) H.push([(bx + c + 0.5) / KP, (by + j + 0.5) / KP].map((v) => Math.round(v * 100) / 100)); }
    return H;
  }
  function polaBerubah(asal) {                 // garis luar pola berganti (kerah, kancing, kain penutup): garis dan warnanya dipasang ulang di pola yang baru
    potong.sigTetap = sidikTetap(); if (!potong.peta || !asal) return; const { data } = asal; if (!data.garis.length && !data.warna.length) { potong.sidik = {}; potong.rinci = null; kosongkanPeta(); bangunPotong({ paksa: true }); return; }
    setPotongan(data); potong.asal = { data, sidik: JSON.stringify(getPotongan()) };
  }
  const kosongkanPeta = () => { if (potong.peta) { potong.peta.fill(0); potong.kisi.D.fill(99); potong.kisi.best.fill(1e9); } };
  const sidikTetap = () => JSON.stringify(POLA_POTONG.map((p) => jahitanTetap(p).map((K) => [K.length, K[0], K[K.length >> 2], K[K.length >> 1], K.at(-1), K.menyatu])));
  // rancangan yang disimpan mengingat garis jahitan badannya. Bila dimuat sebelum garisnya dinyalakan (urutan situs bebas), warnanya dipasang sekali lagi begitu garisnya sudah sama
  const jahitanKini = () => ['depan', 'belakang'].map((p) => { const s = getSeam(p); return s?.on ? Math.round(s.heightCm * 10) / 10 : 0; }), samaJahitan = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) < 0.11;
  function jahitanBerubah() {                  // garis jahitan badan dinyalakan, dimatikan, digeser, atau mulai menyatu dengan ventilasi: potongannya dibagi ulang
    const sg = sidikTetap(); if (sg === potong.sigTetap) return; potong.sigTetap = sg; if (!potong.peta) return;
    const q = potong.tunggu, utuh = !!q && JSON.stringify(getPotongan()) === q.sidik; if (!utuh) potong.tunggu = null; if (utuh && samaJahitan(q.data.jahitan, jahitanKini())) { setPotongan(q.data); return; }
    bangunPotong(); if (utuh) q.sidik = JSON.stringify(getPotongan());
  }
  const simpanPotongan = () => { const d = getPotongan(), j = potong.tunggu && JSON.stringify(d) === potong.tunggu.sidik ? potong.tunggu.data.jahitan : jahitanKini(); return (d.garis.length || d.warna.length) && j.some(Boolean) ? { ...d, jahitan: j } : d; };

  // --- alat potong: garis digambar langsung di rompi dengan jari atau tetikus, titiknya digeser, potongannya diwarnai dengan sekali ketuk ---
  // setModePotong(mode, opsi): 'gambar' = seretan yang mulai di kain menjadi garis baru (di luar kain tetap memutar rompi; dua jari = putar & perbesar); 'geser' = titik dan garis yang ada bisa diseret, ketuk garis = memilihnya;
  //   'warnai' = ketuk potongan = diberi warna aktif; null = selesai. Selama modenya aktif, situs tidak perlu menangani klik & seret di rompi sendiri.
  // opsi (boleh sebagian, yang tidak disebut tetap): { warna, cermin, terus, saatBerubah(kejadian), saatPilih({ garis, titik } | null), saatGagal(alasan) }
  const alat = { mode: null, warna: null, cermin: true, terus: 'otomatis', saatBerubah: null, saatPilih: null, saatGagal: null, garis: null, titik: null, kerja: null, isi: new Map(), rangka: 0 };
  const matTanda = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { uRasio: { value: 1 } },
    vertexShader: `attribute float rupa; varying float vRupa; uniform float uRasio;
void main() {	// titik berukuran tetap di layar, sedikit dimajukan supaya tidak terbenam di lipatan kain; yang membelakangi kamera disembunyikan
	vec4 p = modelViewMatrix * vec4( position, 1.0 ), q = projectionMatrix * ( p + vec4( 0.0, 0.0, 0.014, 0.0 ) ); gl_Position = projectionMatrix * p; gl_Position.z = q.z / q.w * gl_Position.w; vRupa = rupa;
	gl_PointSize = ( rupa > 2.5 ? 22.0 : rupa > 1.5 ? 16.0 : rupa > 0.5 ? 5.0 : 3.6 ) * uRasio; if ( dot( normalize( normalMatrix * normal ), normalize( - p.xyz ) ) < 0.05 ) gl_Position = vec4( 2.0, 2.0, 2.0, 1.0 );
}`,
    fragmentShader: `varying float vRupa;
void main() {	// rupa: 0 = garis, 1 = garis terpilih / sedang digambar, 2 = titik pegangan, 3 = titik yang dipegang
	float d = length( gl_PointCoord * 2.0 - 1.0 ), a = 1.0 - smoothstep( 0.82, 1.0, d ); if ( a < 0.01 ) discard; vec3 biru = vec3( 0.086, 0.408, 0.89 ), putih = vec3( 1.0 );
	vec3 c = vRupa > 1.5 ? mix( vRupa > 2.5 ? vec3( 1.0, 0.86, 0.36 ) : putih, biru, smoothstep( 0.46, 0.60, d ) ) : mix( vRupa > 0.5 ? biru : vec3( 0.35, 0.42, 0.52 ), putih, smoothstep( 0.5, 0.75, d ) );
	gl_FragColor = vec4( c, a * ( vRupa > 0.5 ? 1.0 : 0.85 ) );
}`,
  });
  const tanda = new THREE.Points(new THREE.BufferGeometry(), matTanda); tanda.frustumCulled = false; tanda.renderOrder = 6; tanda.visible = false; tanda.raycast = () => {}; tanda.name = 'TandaPotong'; tanda.geometry.boundingBox = new THREE.Box3(); model.add(tanda);      // kotak kosong: tidak ikut dihitung saat ukuran modelnya diukur
  const POLOS = 1;                             // jarak titik garis di layar: tiap titik kurva (2,5 mm)
  // letak titik pola di rompi (m, koordinat model) + arah keluarnya; ikut naik di kain tambahan depan, lipatan belahan, dan kain yang terangkat di atas ventilasi. null = di luar pola
  function diBaju(pola, x, y) {
    if (!didalamPoli(luarGaris(pola), x, y)) return null; let t = 0.0025; if (!(LD && pola !== 'belakang' && lapisAmbil(pola, x, y, _h))) permukaan.ambil(pola, x, y, _h); if (pola === 'belakang') { t += lipatanDi(x, y); if (C_) { const [s, , e] = celahDi(x, y); if (s >= 0 && e > 0 && s <= C_.HZ) t += angkat(x, y); } }
    const l = 1 / (Math.hypot(_h[3], _h[4], _h[5]) || 1), n = [_h[3] * l, _h[4] * l, _h[5] * l]; return [_h[0] + n[0] * t, _h[1] + n[1] * t, _h[2] + n[2] * t, ...n];
  }
  function gambarTanda() {
    const nyala = alat.mode === 'gambar' || alat.mode === 'geser'; tanda.visible = nyala && !!(potong.kurva.length || alat.kerja?.jejak); if (!tanda.visible) return; const T = [], baru = new Map();
    if (alat.jala !== permukaan) { alat.jala = permukaan; alat.isi.clear(); }
    for (const k of potong.kurva) {
      const m = k.F.length >> 1, sidik = `${k.pola}|${k.F.length}|${k.F[0]}|${k.F[m]}|${k.F.at(-1)}|${k.F[m >> 1]}|${k.F[m + (m >> 1)]}|${kunciDepan()}${sigCelah}${belahan.on}`; let P = alat.isi.get(sidik);
      if (!P) { P = []; const luar = luarPola(k.pola), n = k.F.length; for (let i = 0; i < n; i += POLOS) { const [x, y] = k.F[i]; if ((i < 4 || i > n - 5) && !k.tertutup && !didalamPoli(luar, x, y)) continue; const q = diBaju(k.pola, x, y); if (q) P.push(q); } }
      baru.set(sidik, P); const r = k.g.id === alat.garis ? 1 : 0; for (const q of P) T.push(q, r);
    }
    for (const p of pegangan()) { const q = diBaju(p.k.pola, p.x, p.y); if (q) T.push(q, alat.titik === p.i ? 3 : 2); }
    for (const q of alat.kerja?.jejak || []) T.push(q, 1);
    alat.isi = baru; const n = T.length / 2, g = tanda.geometry; let A = g.attributes.position;
    if (!A || A.count < n) { const m = Math.ceil(n * 1.5) + 64; for (const [a, s] of [['position', 3], ['normal', 3], ['rupa', 1]]) g.setAttribute(a, new THREE.BufferAttribute(new Float32Array(m * s), s)); A = g.attributes.position; }
    const N = g.attributes.normal, R = g.attributes.rupa; for (let i = 0; i < n; i++) { const q = T[2 * i]; A.array.set([q[0], q[1], q[2]], 3 * i); N.array.set([q[3], q[4], q[5]], 3 * i); R.array[i] = T[2 * i + 1]; }
    for (const a of [A, N, R]) a.needsUpdate = true; g.setDrawRange(0, n); matTanda.uniforms.uRasio.value = renderer.getPixelRatio() * (alat.sentuh ? 1.25 : 1); requestRender();
  }
  // titik pegangan garis terpilih di semua wujudnya (asli, cermin, punggung)
  function pegangan() {
    const g = potong.garis.find((q) => q.id === alat.garis), H = []; if (!g) return H; const lihat = new Set(), sg = separuhDipakai(g), dipakai = (p, i) => !sg || sg * sDi(g.pola, p) >= -0.3 || (alat.kerja?.jenis === 'titik' && alat.kerja.i === i);
    for (const k of potong.kurva) if (k.g === g) for (const peta of [k, k.lawan]) if (peta) g.titik.forEach((p, i) => { if (!dipakai(p, i)) return; const [x, y] = peta.ke(p), kc = `${k.pola}|${x.toFixed(2)}|${y.toFixed(2)}`; if (lihat.has(kc) || !didalamPoli(luarGaris(k.pola), x, y)) return; lihat.add(kc); H.push({ k, peta, i, x, y }); });
    return H;
  }
  // kain di bawah kursor (menembus saku). Begitu jari menyentuh, letak pola di tiap piksel layar digambar sekali ke gambar kecil (u & v, masing-masing 16 bit); sesudah itu tiap titik goresan tinggal dibaca dari situ, jadi tarikannya ringan juga di HP
  const KLIK_KAIN = ['Badan', 'Ventilasi', 'Kerah', 'LidahBahu', 'Kupluk', 'KuplukDalam', 'Furing'], klik = { rt: null, px: null, w: 0, h: 0, skena: new THREE.Scene() }, bahanKlik = [1, 0].map((n) => new THREE.ShaderMaterial({ blending: THREE.NoBlending, vertexShader: 'varying vec2 vU; void main() { vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }', fragmentShader: `varying vec2 vU; vec2 dua( float v ) { v = floor( clamp( v, 0.0, 1.0 ) * 65535.0 + 0.5 ); float a = floor( v / 256.0 ); return vec2( a, v - a * 256.0 ) / 255.0; } void main() { gl_FragColor = vec4( dua( vU.x ), dua( vU.y ) ) * ${n}.0; }` }));      // sisi dalam kain hanya menutupi yang di belakangnya
  function siapkanKlik() {
    const r = renderer.domElement.getBoundingClientRect(), w = Math.max(1, Math.round(r.width)), h = Math.max(1, Math.round(r.height)); if (klik.w !== w || klik.h !== h) { klik.rt?.dispose(); klik.rt = new THREE.WebGLRenderTarget(w, h, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false }); klik.px = new Uint8Array(4 * w * h); Object.assign(klik, { w, h }); }
    klik.skena.clear(); model.updateMatrixWorld(true); camera.updateMatrixWorld(); for (const m of meshes) { if (m.userData.saku != null || !KLIK_KAIN.includes(m.userData.part) || !tampil(m)) continue; const j = new THREE.Mesh(m.geometry, bahanKlik[m.userData.outer && m.userData.part !== 'Furing' ? 0 : 1]); j.matrixAutoUpdate = j.matrixWorldAutoUpdate = false; j.matrixWorld.copy(m.matrixWorld); j.frustumCulled = false; klik.skena.add(j); }
    const lama = renderer.getRenderTarget(); renderer.setRenderTarget(klik.rt); renderer.clear(); renderer.render(klik.skena, camera); renderer.readRenderTargetPixels(klik.rt, 0, 0, w, h, klik.px); renderer.setRenderTarget(lama); klik.skena.clear();
  }
  // { pola, x, y } (cm kanvas), { pola: null } = kerah, lidah bahu, kupluk, null = bukan rompi
  function kainKursor(e) {
    if (!klik.px) siapkanKlik(); const r = renderer.domElement.getBoundingClientRect(), i = Math.floor(((e.clientX - r.left) * klik.w) / r.width), j = klik.h - 1 - Math.floor(((e.clientY - r.top) * klik.h) / r.height); if (i < 0 || j < 0 || i >= klik.w || j >= klik.h) return null;
    const q = 4 * (j * klik.w + i), P = klik.px, u = P[q] * 256 + P[q + 1], v = P[q + 2] * 256 + P[q + 3]; if (!u && !v) return null; const x = (u / 65535) * S, y = (v / 65535) * S, pola = panelAt(x, y); return { pola: POLA_POTONG.includes(pola) ? pola : null, x, y };
  }
  // jari yang mendarat sedikit di luar tepi kain tetap dianggap di kainnya
  function kainSekitar(e, px) { const h = kainKursor(e); if (h) return h; for (let r = 4; r <= px; r += 4) for (let i = 0; i < 12; i++) { const q = kainKursor({ clientX: e.clientX + r * Math.cos((i * Math.PI) / 6), clientY: e.clientY + r * Math.sin((i * Math.PI) / 6) }); if (q?.pola) return q; } return null; }
  const _v3 = new THREE.Vector3(), keLayar = (q) => { const r = renderer.domElement.getBoundingClientRect(); model.localToWorld(_v3.set(q[0], q[1], q[2])); const arah = (camera.position.x - _v3.x) * q[3] + (camera.position.y - _v3.y) * q[4] + (camera.position.z - _v3.z) * q[5]; _v3.project(camera); return { x: r.left + (_v3.x * 0.5 + 0.5) * r.width, y: r.top + (0.5 - _v3.y * 0.5) * r.height, depan: arah > 0 && _v3.z < 1 }; };
  const cmPerPx = (h) => { const q = diBaju(h.pola, h.x, h.y); if (!q) return 0.12; model.localToWorld(_v3.set(q[0], q[1], q[2])); return (200 * _v3.distanceTo(camera.position) * Math.tan((camera.fov * Math.PI) / 360)) / renderer.domElement.getBoundingClientRect().height; };      // cm kain per piksel layar di titik itu
  function peganganDi(e, px) {
    let m = null; for (const p of pegangan()) { const q = diBaju(p.k.pola, p.x, p.y); if (!q) continue; const l = keLayar(q); if (!l.depan) continue; const d = Math.hypot(l.x - e.clientX, l.y - e.clientY); if (d < px && (!m || d < m.d)) m = { ...p, d }; }
    return m;
  }
  function garisDekat(h, cm) {                 // garis terdekat dari titik kain h
    let m = null; for (const k of potong.kurva) { if (k.pola !== h.pola) continue; for (let i = 0; i < k.F.length - 1; i++) { const [a, b] = k.F[i], ux = k.F[i + 1][0] - a, uy = k.F[i + 1][1] - b, t = jepit(((h.x - a) * ux + (h.y - b) * uy) / (ux * ux + uy * uy || 1), 0, 1), d = Math.hypot(a + ux * t - h.x, b + uy * t - h.y); if (d < cm && (!m || d < m.d)) m = { d, k, x: a + ux * t, y: b + uy * t }; } } return m;
  }
  // garis bercermin: sisi garis tengah yang dipakai. 1 = sebelah kanan garis tengah di kanvas, -1 = kiri, 0 = tidak berlaku
  function separuhDipakai(g) { if (!g.cermin || g.tertutup) return 0; const K = lengkung(g.titik), s = K.map((p) => sDi(g.pola, p)); let l = 0; for (let i = 1; i < K.length; i++) l += (s[i] + s[i - 1] < 0 ? -1 : 1) * jauh2(K[i - 1], K[i]); return l >= 0 ? 1 : -1; }
  // titik di sisi yang tidak dipakai diganti satu titik tepat di garis tengah. pegang = nomor titik yang sedang ditarik; hasilnya { titik, i }, i = nomornya yang baru
  function titikSeparuh(g, pegang = -1) {
    const sg = separuhDipakai(g), T = g.titik, di = (p) => sg * sDi(g.pola, p); if (!sg || !T.some((p) => di(p) < -0.01)) return { titik: T, i: pegang };
    const K = lengkung(T), letak = []; let j = 0; for (const p of T) { let b = j; for (let k = j; k < K.length; k++) if (jauh2(K[k], p) < jauh2(K[b], p) - 1e-9) b = k; letak.push((j = b)); }
    const R = []; let r = null; const silang = (k) => { const a = di(K[k - 1]), b = di(K[k]), y = K[k - 1][1] + ((K[k][1] - K[k - 1][1]) * a) / (a - b || 1e-9); return [xTengah(g.pola, y), y]; };
    for (let k = 0; k < K.length; k++) { const ada = di(K[k]) >= 0; if (ada && !r) r = { a: k, l: 0, awal: k ? silang(k) : null }; else if (ada) r.l += jauh2(K[k - 1], K[k]); else if (r) { R.push({ ...r, b: k - 1, akhir: silang(k) }); r = null; } } if (r) R.push({ ...r, b: K.length - 1, akhir: null });
    const m = R.sort((a, b) => b.l - a.l)[0]; if (!m) return { titik: T, i: pegang };
    const H = []; let i = -1; T.forEach((p, n) => { if (letak[n] < m.a || letak[n] > m.b) return; if (n !== pegang && [m.awal, m.akhir].some((q) => q && jauh2(p, q) < 1.2)) return; if (n === pegang) i = H.length; H.push(p); });
    if (m.awal) { H.unshift(m.awal); if (i >= 0) i++; } if (m.akhir) H.push(m.akhir); return H.length > 1 && (pegang < 0 || i >= 0) ? { titik: H, i } : { titik: T, i: pegang };
  }
  // titik wujud garis -> titik garis aslinya (garis yang kedua belahannya bertemu di tengah: dari belahan mana pun)
  function keAsli(k, x, y) { const a = k.dari([x, y]); if (!k.lawan) return a; const b = k.lawan.dari([x, y]), sg = separuhDipakai(k.g); if (sg) return sg * sDi(k.g.pola, a) >= 0 ? a : b; const d = (p) => Math.min(...lengkung(k.g.titik, k.g.tertutup, 1).map((q) => jauh2(p, q))); return d(b) < d(a) ? b : a; }
  function tempatSisip(g, p) {                 // nomor urut titik baru di garis g untuk titik p
    const n = g.titik.length, K = lengkung(g.titik, g.tertutup, 0.4); let m = { d: 1e9, i: 0 }; K.forEach((q, i) => { const d = jauh2(p, q); if (d < m.d) m = { d, i }; });
    const letak = g.titik.map((t) => { let b = { d: 1e9, i: 0 }; K.forEach((q, i) => { const d = jauh2(t, q); if (d < b.d) b = { d, i }; }); return b.i; }); let i = 0; while (i < n && letak[i] <= m.i) i++; return g.tertutup ? i : jepit(i, m.i === 0 ? 0 : 1, m.i === K.length - 1 ? n : n - 1);
  }

  // goresan tangan -> titik-titik garis halus yang sesedikit mungkin (menyimpang paling banyak 3 mm), sudut tajam yang disengaja dipertahankan. null = terlalu pendek
  function rapikanGoresan(P) {
    P = P.filter((p, i) => !i || jauh2(p, P[i - 1]) > 0.05); if (P.length < 3) return null; const s = panjangKe(P), L = s.at(-1); if (L < 4) return null;
    const n = Math.max(8, Math.round(L / 0.4)), lk = L / n, Q = Array.from({ length: n + 1 }, (_, i) => titikDi(P, s, i * lk)), tutup = L > 14 && jauh2(Q[0], Q[n]) < Math.min(3.2, 0.16 * L); if (tutup) Q[n] = [...Q[0]];
    const di = (A, i) => (tutup ? A[((i % n) + n) % n] : i < 0 ? [2 * A[0][0] - A[-i][0], 2 * A[0][1] - A[-i][1]] : i > n ? [2 * A[n][0] - A[2 * n - i][0], 2 * A[n][1] - A[2 * n - i][1]] : A[i]);
    const halus = (A, sg, kunci) => A.map((p, i) => { if (kunci.has(i)) return p; let x = 0, y = 0, w = 0; const r = Math.min(n - 1, Math.ceil(2.5 * sg)); let kiri = r, kanan = r; for (const q of kunci) { if (q < i) kiri = Math.min(kiri, i - q); else kanan = Math.min(kanan, q - i); } const b = Math.min(kiri, kanan, r); for (let j = -b; j <= b; j++) { const g = Math.exp((-j * j) / (2 * sg * sg)), [u, v] = di(A, i + j); x += g * u; y += g * v; w += g; } return [x / w, y / w]; });
    const A = halus(Q, 1.1 / 0.4 / 2, new Set()), W = Math.max(2, Math.round(1.2 / lk)), belok = A.map((p, i) => { if (!tutup && (i < W + 1 || i > n - W - 1)) return 0; const a = di(A, i - W), c = di(A, i + W), u = [p[0] - a[0], p[1] - a[1]], v = [c[0] - p[0], c[1] - p[1]]; return Math.acos(jepit((u[0] * v[0] + u[1] * v[1]) / ((Math.hypot(...u) || 1) * (Math.hypot(...v) || 1)), -1, 1)); });
    const sudut = []; for (let i = 0; i <= n; i++) if (belok[i] > 1.05 && !(tutup && i === n)) { let puncak = true; for (let j = -2 * W; j <= 2 * W; j++) if (j && (tutup ? belok[((i + j) % n + n) % n] : belok[i + j] || 0) > belok[i] + (j < 0 ? 0 : 1e-9)) { puncak = false; break; } if (puncak && sudut.length < 6) sudut.push(i); }
    const pas = new Set([...(tutup ? [] : [0, n]), ...sudut]), H = halus(Q, 1.4 / lk, pas); if (tutup) H[n] = H[0]; let T = tutup ? [...new Set([...sudut, ...(sudut.length > 1 ? [] : [0, n >> 2, n >> 1, (3 * n) >> 2])])].sort((a, b) => a - b) : [...pas].sort((a, b) => a - b);
    const jadi = () => T.map((i) => (sudut.includes(i) ? [H[i][0], H[i][1], 1] : [H[i][0], H[i][1]]));
    for (let q = 0; q < 9 && T.length < 11; q++) { const C = lengkung(jadi(), tutup, 0.5); let m = { d: 0, i: -1 }; for (let i = 1; i < n; i++) { let d = 1e9; for (let j = 0; j < C.length - 1; j++) { const [a, b] = C[j], ux = C[j + 1][0] - a, uy = C[j + 1][1] - b, t = jepit(((H[i][0] - a) * ux + (H[i][1] - b) * uy) / (ux * ux + uy * uy || 1), 0, 1); d = Math.min(d, Math.hypot(a + ux * t - H[i][0], b + uy * t - H[i][1])); } if (d > m.d) m = { d, i }; } if (m.d < 0.3 || T.includes(m.i)) break; T = [...T, m.i].sort((a, b) => a - b); }
    return { titik: jadi(), tertutup: tutup, panjang: L };
  }
  // goresan boleh melewati beberapa panel (dada kiri lalu kanan, atau depan lalu punggung): tiap panel mendapat garisnya sendiri, semuanya satu langkah
  function temuDepan(dari, p, ke, q) {         // menyeberangi ritsleting: kedua garisnya bertemu di satu titik, tepat di garis tengah (dengan kain tambahan: di tepi bebasnya)
    const a = sDi(dari, p), b = sDi(ke, q), c = LD ? LD.e0(0.5 * (p[1] + q[1])) : 0, t = Math.abs(b - a) < 1e-6 ? 0.5 : jepit((c - a) / (b - a), 0, 1), y = p[1] + (q[1] - p[1]) * t; return [[xTengah(dari, y) + c, y], [xTengah(ke, y) + c, y]];
  }
  function selesaiGores(J) {
    const runtun = [], B = 'belakang'; for (const h of J) { const r = runtun.at(-1); if (r && r.pola === h.pola) r.P.push([h.x, h.y]); else runtun.push({ pola: h.pola, P: [[h.x, h.y]] }); }
    for (let i = 1; i < runtun.length; i++) { const a = runtun[i - 1], b = runtun[i], p = a.P.at(-1), q = b.P[0]; if (a.pola !== B && b.pola !== B) { const [u, v] = temuDepan(a.pola, p, b.pola, q); a.P.push(u); b.P.unshift(v); } else { a.P.push(baliknya(b.pola, q, a.pola)); b.P.unshift(baliknya(a.pola, p, b.pola)); } }
    const rapi = (r) => {                        // goresan bercermin yang menyeberangi garis tengah: separuhnya saja, ujungnya tepat di garis tengah
      const h = rapikanGoresan(r.P); if (!h || h.tertutup || !alat.cermin) return h; const s = separuh(r.P, r.pola); if (!s || !(s.kunci[0] || s.kunci[1]) || s.K.length < 3 || panjangKe(s.K).at(-1) < 0.45 * h.panjang) return h;
      const q = rapikanGoresan(s.K); return q && !q.tertutup ? { ...q, panjang: h.panjang } : h;
    };
    let R = runtun.map((r) => ({ ...r, hasil: rapi(r) })).filter((r) => r.hasil); if (!R.length) { alat.saatGagal?.(J.length ? 'pendek' : 'luar'); return []; } R.sort((a, b) => b.hasil.panjang - a.hasil.panjang);
    { const U = R[0].hasil.panjang, D = R[0].pola === B; R = R.filter((r) => (r.pola === B) === D || r.hasil.panjang > Math.min(8, 0.35 * U)); }      // sisa pendek di sisi badan yang lain (jarinya mulai sedikit di luar panelnya) tidak dijadikan garis sendiri
    if (alat.cermin) R = R.filter((r, i) => !R.slice(0, i).some((q) => q.pola === r.pola || q.pola === seberangPola(r.pola))); const menyambung = R.some((r) => (r.pola === B) !== (R[0].pola === B));
    if (potong.garis.length + R.length > MAKS_GARIS) { alat.saatGagal?.('penuh'); return []; } catatPotong('gambar'); const id = [];
    for (const r of R) { const g = tambahGarisPotong({ pola: r.pola, titik: r.hasil.titik, tertutup: r.hasil.tertutup, cermin: alat.cermin, terus: menyambung ? false : alat.terus, warna: alat.warna }); if (g != null) id.push(g); }
    if (!id.length) alat.saatGagal?.('pendek'); return id;
  }

  // --- urungkan / ulangi ---
  const riwayat = { lalu: [], nanti: [], label: '', kapan: 0 };
  const keadaanPotong = () => JSON.stringify(getPotongan());
  function catatPotong(label = '', s = null) { const t = performance.now(); if (label && label === riwayat.label && t - riwayat.kapan < 900) { riwayat.kapan = t; return; } Object.assign(riwayat, { label, kapan: t }); s ??= keadaanPotong(); if (riwayat.lalu.at(-1) !== s) riwayat.lalu.push(s); if (riwayat.lalu.length > 40) riwayat.lalu.shift(); riwayat.nanti = []; }      // perubahan beruntun dengan label sama (menggeser pemilih warna) = satu langkah
  function mundurPotong(dari, ke) { const kini = keadaanPotong(); while (dari.length && dari.at(-1) === kini) dari.pop(); if (!dari.length) return false; ke.push(kini); setPotongan(JSON.parse(dari.pop())); riwayat.label = ''; if (!potong.garis.some((g) => g.id === alat.garis)) pilihGaris(null); segarkanTanda(); return true; }
  const urungkanPotong = () => mundurPotong(riwayat.lalu, riwayat.nanti), ulangiPotong = () => mundurPotong(riwayat.nanti, riwayat.lalu), getRiwayatPotong = () => ({ bisaUrung: riwayat.lalu.length > 0, bisaUlang: riwayat.nanti.length > 0 });

  function pilihGaris(id, titik = null) { const ada = potong.garis.some((g) => g.id === id); alat.garis = ada ? id : null; alat.titik = ada ? titik : null; segarkanTanda(); alat.saatPilih?.(ada ? { garis: id, titik } : null); }
  function segarkanTanda() { if (alat.rangka || !(alat.mode || tanda.visible)) return; alat.rangka = requestAnimationFrame(() => { alat.rangka = 0; gambarTanda(); }); }
  function hapusTitikPotong(id, i) { const g = potong.garis.find((q) => q.id === id); if (!g || !g.titik[i] || g.titik.length <= (g.tertutup ? 3 : 2)) return false; catatPotong('titik'); ubahGarisPotong(id, { titik: g.titik.filter((_, k) => k !== i) }); pilihGaris(id); return true; }
  // sudut tajam <-> lengkung di satu titik
  function sudutTitikPotong(id, i, tajam) { const g = potong.garis.find((q) => q.id === id); if (!g || !g.titik[i]) return false; catatPotong('titik'); ubahGarisPotong(id, { titik: g.titik.map((p, k) => (k !== i ? p : tajam ?? !p[2] ? [p[0], p[1], 1] : [p[0], p[1]])) }); pilihGaris(id, i); return true; }

  // --- jari & tetikus ---
  const jari = new Set(), putaran = { rotate: true, pan: true };
  const tahanPutar = (ya) => { if (ya && !alat.tahan) { putaran.rotate = controls.enableRotate; putaran.pan = controls.enablePan; controls.enableRotate = false; if (dragMode === 'geser') controls.enablePan = false; alat.tahan = true; } else if (!ya && alat.tahan) { controls.enableRotate = putaran.rotate; controls.enablePan = putaran.pan; alat.tahan = false; } };      // satu jari bekerja, dua jari tetap memutar & memperbesar
  function batalKerja() { const k = alat.kerja; alat.kerja = null; tahanPutar(false); if (k?.jenis === 'titik' && k.gerak) { potong.garis[potong.garis.findIndex((g) => g.id === k.id)] = k.awal; bangunPotong({ acuan: k.acuan }); } segarkanTanda(); }
  function mulaiTitik(id, i, p, e, g = potong.garis.find((q) => q.id === id)) { alat.kerja = { jenis: 'titik', id, i, peta: p.peta || p.k, pola: p.k.pola, awal: rapikanGaris({ ...g, titik: g.titik.map((t) => [...t]) }), acuan: { peta: potong.peta.slice(), warna: [...potong.warna], milik: [...potong.milik] }, x: e.clientX, y: e.clientY, akhir: { x: p.x, y: p.y } }; tahanPutar(true); }
  function turun(e) {
    jari.add(e.pointerId); alat.sentuh = e.pointerType === 'touch'; if (!alat.mode || e.target !== renderer.domElement) return; if (jari.size > 1) { batalKerja(); alat.ketuk = null; return; } if (e.button > 0) return; const px = alat.sentuh ? 26 : 15;
    alat.ketuk = { x: e.clientX, y: e.clientY, kapan: performance.now() }; if (alat.mode !== 'warnai') siapkanKlik();
    if (alat.mode === 'gambar' || alat.mode === 'geser') { const p = peganganDi(e, alat.mode === 'gambar' ? px * 0.8 : px); if (p) { pilihGaris(alat.garis, p.i); mulaiTitik(alat.garis, p.i, p, e); return; } }
    if (alat.mode === 'gambar') { const h = kainSekitar(e, px); if (!h) return; alat.kerja = { jenis: 'gores', J: h.pola ? [h] : [], jejak: [], x: e.clientX, y: e.clientY }; tahanPutar(true); return; }
    if (alat.mode === 'geser') { const h = kainKursor(e), d = h?.pola && garisDekat(h, px * cmPerPx(h)); if (d) { alat.ketuk.garis = d.k.g.id; if (d.k.g.id !== alat.garis) pilihGaris(d.k.g.id); alat.kerja = { jenis: 'garis', d, x: e.clientX, y: e.clientY }; tahanPutar(true); } }
  }
  // titik kain yang dituju kursor di pola p; di luar polanya diteruskan lurus dari titik terakhir (bidang singgung)
  function tujuTitik(e, pola, akhir) {
    const h = kainKursor(e); if (h?.pola === pola) return { x: h.x, y: h.y }; const r = renderer.domElement.getBoundingClientRect(); ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); ray.setFromCamera(ndc, camera); permukaan.ambil(pola, akhir.x, akhir.y, _h); const o_ = model.localToWorld(new THREE.Vector3(_h[0], _h[1], _h[2])), u = new THREE.Vector3(_h[7], _h[8], _h[9]), v = new THREE.Vector3(-_h[10], -_h[11], -_h[12]), n = u.clone().cross(v), d = ray.ray.direction, b = d.dot(n); if (Math.abs(b) < 1e-9) return akhir;
    const q = o_.clone().sub(ray.ray.origin).dot(n) / b; if (q < 0) return akhir; const w = ray.ray.origin.clone().addScaledVector(d, q).sub(o_), uu = u.dot(u), vv = v.dot(v), uv = u.dot(v), wu = w.dot(u), wv = w.dot(v), D = uu * vv - uv * uv || 1, [x, y, l, t] = rectPola(pola); let a = (wu * vv - wv * uv) / D, c = (wv * uu - wu * uv) / D; const m = Math.hypot(a, c); if (m > 3) { a *= 3 / m; c *= 3 / m; }
    return { x: jepit(akhir.x + a, x - 1, x + l + 1), y: jepit(akhir.y + c, y - 1, y + t + 1) };
  }
  function jejakCermin(h) { const L = [[h.pola, h.x, h.y]]; if (alat.cermin) { const [x, y] = cerminkan(h.pola, [h.x, h.y]); L.push([seberangPola(h.pola), x, y]); } return L.map((q) => diBaju(...q)).filter(Boolean); }
  function gerak(e) {
    const K = alat.kerja; if (alat.ketuk && Math.hypot(e.clientX - alat.ketuk.x, e.clientY - alat.ketuk.y) > (alat.sentuh ? 9 : 5)) alat.ketuk = null; if (!K || (jari.size && !jari.has(e.pointerId))) return;
    if (K.jenis === 'gores') {
      for (const q of e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]) { const l = Math.hypot(q.clientX - K.x, q.clientY - K.y); if (l < 4) continue; const n = Math.min(8, Math.ceil(l / 9)), x0 = K.x, y0 = K.y; for (let i = 1; i <= n; i++) { const h = kainKursor({ clientX: x0 + ((q.clientX - x0) * i) / n, clientY: y0 + ((q.clientY - y0) * i) / n }); if (h?.pola) { const a = K.J.at(-1); if (a && a.pola === h.pola) { const m = Math.min(12, Math.floor(Math.hypot(h.x - a.x, h.y - a.y) / 0.3)); for (let t = 1; t <= m; t++) K.jejak.push(...jejakCermin({ pola: h.pola, x: a.x + ((h.x - a.x) * t) / (m + 1), y: a.y + ((h.y - a.y) * t) / (m + 1) })); } K.J.push(h); K.jejak.push(...jejakCermin(h)); } } K.x = q.clientX; K.y = q.clientY; }
      segarkanTanda(); return;
    }
    if (K.jenis === 'garis') {                  // garisnya diseret: titik baru lahir di tempat yang dipegang
      if (Math.hypot(e.clientX - K.x, e.clientY - K.y) < (alat.sentuh ? 9 : 5)) return; const { k, x, y } = K.d, g = k.g, p = keAsli(k, x, y), i = tempatSisip(g, p); if (g.titik.length >= 24) return; const awal = { ...g, titik: g.titik.map((t) => [...t]) }, titik = awal.titik.slice(); titik.splice(i, 0, [p[0], p[1]]);
      const peta = !k.lawan || jauh2(k.ke(p), [x, y]) < 0.5 ? k : k.lawan; mulaiTitik(g.id, i, { k, peta, x, y }, { clientX: K.x, clientY: K.y }, awal); alat.kerja.titik = titik; alat.titik = i;
    }
    const T = alat.kerja; if (T.jenis !== 'titik') return; if (!T.gerak && Math.hypot(e.clientX - T.x, e.clientY - T.y) < 3) return; T.tuju = { clientX: e.clientX, clientY: e.clientY }; T.gerak = true; if (T.rangka) return;
    T.rangka = requestAnimationFrame(() => {      // paling banyak sekali tiap gambar
      T.rangka = 0; if (alat.kerja !== T) return; terapkanTitik(T); alat.saatBerubah?.({ jenis: 'geser', garis: T.id, selesai: false });
    });
  }
  function terapkanTitik(T) { T.lalu ??= keadaanPotong(); const q = tujuTitik(T.tuju, T.pola, T.akhir); T.akhir = q; const g = potong.garis.find((d) => d.id === T.id); if (!g) return; if (!T.siap) { T.siap = true; const h = titikSeparuh({ ...g, titik: T.titik || g.titik }, T.i); T.titik = h.titik; alat.titik = T.i = h.i; T.sg = separuhDipakai({ ...g, titik: h.titik }); }
    const titik = (T.titik || g.titik).slice(), p = T.peta.dari([q.x, q.y]);
    if (T.sg) { const c = xTengah(g.pola, p[1]), m = titik.some((d, i) => i !== T.i && T.sg * sDi(g.pola, d) > 1) ? 0 : 3; if (T.sg * (p[0] - c) < m || (!m && (T.i === 0 || T.i === titik.length - 1) && T.sg * (p[0] - c) < 2)) p[0] = c + T.sg * m; }      // berhenti di garis tengah; ujung garis yang kurang dari 2 cm dari situ menempel, jadi puncaknya tidak terbelah dua. Titik satu-satunya di luar garis tengah berhenti 3 cm sebelumnya
     titik[T.i] = titik[T.i]?.[2] ? [p[0], p[1], 1] : [p[0], p[1]]; T.titik = titik; ubahGarisPotong(T.id, { titik }, T.acuan); gambarTanda(); }
  function naik(e) {
    jari.delete(e.pointerId); const K = alat.kerja, kt = alat.ketuk; alat.ketuk = null; if (!alat.mode) return; alat.kerja = null; tahanPutar(false);
    if (K?.jenis === 'gores' && !kt) { const id = selesaiGores(K.J); if (id.length) { pilihGaris(id[0]); alat.saatBerubah?.({ jenis: 'gambar', garis: id[0], semua: id, selesai: true }); } segarkanTanda(); return; }
    if (K?.jenis === 'titik' && K.gerak) { cancelAnimationFrame(K.rangka); terapkanTitik(K); catatPotong('', K.lalu); segarkanTanda(); alat.saatBerubah?.({ jenis: 'geser', garis: K.id, selesai: true }); return; }
    if (!kt) { segarkanTanda(); return; }
    if (alat.mode === 'warnai') { const h = pick(e.clientX, e.clientY), v = h?.potongan ?? null; if (v == null) { alat.saatGagal?.('luar'); return; } catatPotong('warnai'); const L = warnaiPotongan(v, alat.warna, { cermin: alat.cermin, terus: false }); alat.saatBerubah?.({ jenis: 'warna', potongan: L, selesai: true }); return; }
    const p = peganganDi(e, alat.sentuh ? 26 : 15); if (p && alat.mode === 'geser' && riwayat.ketuk && performance.now() - riwayat.ketuk.kapan < 380 && riwayat.ketuk.i === p.i) { riwayat.ketuk = null; if (hapusTitikPotong(alat.garis, p.i)) alat.saatBerubah?.({ jenis: 'hapus-titik', garis: alat.garis, selesai: true }); return; }      // ketuk dua kali = titiknya dihapus
    riwayat.ketuk = p ? { i: p.i, kapan: performance.now() } : null; if (!p && alat.mode === 'geser' && kt.garis == null) pilihGaris(null); segarkanTanda();
  }
  const batal = (e) => { jari.delete(e.pointerId); if (alat.kerja) batalKerja(); alat.ketuk = null; }, PENDENGAR = [['pointerdown', turun], ['pointermove', gerak], ['pointerup', naik], ['pointercancel', batal]];
  for (const [n, f] of PENDENGAR) container.addEventListener(n, f, true);
  function setModePotong(mode, opt = {}) {
    if (alat.kerja) batalKerja(); for (const k of ['warna', 'cermin', 'terus', 'saatBerubah', 'saatPilih', 'saatGagal']) if (k in opt) alat[k] = opt[k]; if (alat.terus === true) alat.terus = 'otomatis'; if (mode !== undefined) alat.mode = ['gambar', 'geser', 'warnai'].includes(mode) ? mode : null;
    if (alat.mode) { siapkanShaderPot(); siapkanPotong(); if (!Object.keys(potong.sidik).length) bangunPotong({ paksa: true }); } controls.touches.TWO = alat.mode ? THREE.TOUCH.DOLLY_ROTATE : THREE.TOUCH.DOLLY_PAN; renderer.domElement.style.cursor = { gambar: 'crosshair', geser: 'grab', warnai: 'pointer' }[alat.mode] || '';
    if (!alat.mode) { alat.garis = alat.titik = null; tanda.visible = false; requestRender(); } else segarkanTanda(); return alat.mode;
  }
  const getModePotong = () => alat.mode, getPilihanPotong = () => (alat.garis == null ? null : { garis: alat.garis, titik: alat.titik });
  // yang dipanggil situs langsung (tombol, daftar warna): sama dengan mesinnya, tetapi bisa diurungkan
  const lewatRiwayat = (label, f) => (...a) => { catatPotong(typeof label === 'function' ? label(...a) : label); const h = f(...a); if (alat.garis != null && !potong.garis.some((g) => g.id === alat.garis)) pilihGaris(null); segarkanTanda(); return h; };

  await aturGantung(info); aturLabel(kerah.label_titik);      // label leher sesuai kerah awal
  if (o.tinggiKerah != null) await setTinggiKerah(o.tinggiKerah);
  potong.siap = true; warnaSakuUmum(); if (o.depan) setDepan(o.depan); setSaku(o.saku); for (const [p, sisi] of Object.entries(TOP_PARTS)) if (o.seams?.[sisi] || o.colors[p]) setSeam(sisi, { ...(o.seams?.[sisi] || {}), ...(o.colors[p] ? { color: o.colors[p] } : {}) });
  if (o.kain) setKain(o.kain); if (o.lidahBahu) setLidahBahu(true); if (o.belahan) setBelahan(true); if (o.bis) setBis(o.bis); if (o.pita) setPita(o.pita); if (o.ventilasi) setVentilasi(o.ventilasi);
  if (o.potongan) setPotongan(o.potongan);
  if (o.kupluk) { await setKupluk(o.kupluk); setViewNow('depan'); }

  const api = {
    get info() { return info; }, PARTS, FABRIC_PARTS, renderer, scene, camera, controls, model,
    designCanvas, designCtx, get maskImage() { return topeng(); }, pxPerCm, cmToPx: (cm) => cm * pxPerCm,
    setPartColor, setFabricColor, getColors, setKain, getKain, get kainPilihan() { return KAIN.pilihan.map((k) => ({ id: k.id, nama: k.nama, keterangan: k.keterangan, gambar: k.gambar && url(k.gambar), kotakCm: k.kotak_cm ?? null })); }, TOP_PARTS: Object.keys(TOP_PARTS), setSeam, getSeam, getSaku, setSaku, tambahSaku, ubahSaku, geserSaku, hapusSaku, letakSaku, ukuranSaku, getAreaCetak, setVentilasi, getVentilasi, setBelahan, getBelahan, setDepan, getDepan, setKupluk, getKupluk, areaPola: (pn) => [...rectPola(pn)], setLidahBahu, getLidahBahu, BIS, setBis, getBis, REFLECTIVE, setPita, getPita, tambahPita, ubahPita, geserPita, hapusPita, ukuranPita, setNightView, isNightView: () => malam, setKerah, getKerah, setTinggiKerah, getTinggiKerah, get sakuTergeser() { return [...asalKerah.keys()]; }, get kerahPilihan() { return KERAH.map((k) => ({ id: k.id, nama: k.nama, keterangan: k.keterangan, gambar: k.gambar && url(k.gambar), punyaKerah: !!k.punya_kerah, ukuranLidah: k.lidah.ukuran, tinggi: k.tinggi ? { min: k.tinggi.min_cm, max: k.tinggi.maks_cm, step: k.tinggi.langkah_cm, bawaan: k.tinggi.bawaan_cm, ritsletingDiAtas: k.tinggi.ritsleting_di_atas_cm } : null })); }, updateDesign, clearDesign, drawLayer, analyzeColors, TECHNIQUES, STITCHES, THREAD_SIZES, pick, panelAt, setView, setViewNow, setDragMode, getDragMode: () => dragMode, screenshot, requestRender, dispose,
    // potongan warna bebas (info.potongan): garis potong, warna tiap potongan, dan alat menggambarnya langsung di rompi. Yang mengubah rancangan bisa diurungkan
    setPotongan: lewatRiwayat('', setPotongan), getPotongan: simpanPotongan, tambahGarisPotong: lewatRiwayat('', tambahGarisPotong), ubahGarisPotong: lewatRiwayat((id, q) => `ubah${id}${Object.keys(q || {})}`, (id, q) => ubahGarisPotong(id, q)), hapusGarisPotong: lewatRiwayat('', hapusGarisPotong), warnaiPotongan: lewatRiwayat((id) => `warna${id}`, warnaiPotongan),
    getGarisPotong, getDaftarPotongan, getPeringatanPotong, lukisPotongan, pasanganPotongan, getGarisPola: () => Object.fromEntries(POLA_POTONG.map((p) => [p, luarPola(p).map((q) => [...q])])), bentukPotongPilihan: [], getBentukPotong: () => [], tambahBentukPotong: () => null, hapusBentukPotong: () => false,      // empat terakhir: rompi tidak punya bentuk siap pakai; ada supaya kode situs yang sama dengan kemeja tetap jalan
    setModePotong, getModePotong, getPilihanPotong, pilihGarisPotong: pilihGaris, hapusTitikPotong, sudutTitikPotong, urungkanPotong, ulangiPotong, getRiwayatPotong,
    siapkanPotong: siapkanShaderPot,                       // async: shader potongan warna sudah siap (boleh dipanggil saat menunya dibuka; tanpa ini pun disiapkan sendiri di latar)
    setDesignVisible(on) { shared.uDesignOn.value = on ? 1 : 0; for (const m of relief.grup) m.visible = !!on; requestRender(); },
    setWeaveStrength(v) { shared.uDetailScale.value.set(v, -v); requestRender(); },                    // anyaman kain saat didekati
    setFabricGrain(v) { shared.uGrain.value = Math.max(0, Math.min(2, +v || 0)); requestRender(); },   // serat kain dari jarak biasa
    lights: { key, rim, rig },                             // untuk penyetelan lanjut (mis. rompi.lights.key.intensity)
    setLabelLogo,                                          // async: URL / kanvas / gambar 5:6 untuk label leher; null = label polos
    get label() { return labelMesh; },                     // mesh label (null kalau rompi.json tidak punya "label")
  };
  {                                                        // logo label bawaan (dari rompi.json / opsi)
    const src = o.labelLogo === 'auto' ? info.label?.logo : o.labelLogo;
    if (src) await setLabelLogo(src).catch((e) => console.warn('rompi3d: logo label tidak termuat', e));
  }
  await susun; tanda.removeFromParent(); const susunSkena = renderer.compileAsync(scene, camera); model.add(tanda); await susunSkena;      // garis bantu alat potong disusun saat pertama dipakai
  contohLabel.dispose(); siap = true;
  // bahan pita & reflektif tepi menyusul di latar sesudah rompi tampil, jadi pemakaian pertamanya tidak menahan halaman (dilewati bila peramban tidak bisa menyusun shader di latar)
  if (renderer.extensions.has('KHR_parallel_shader_compile')) tPita = setTimeout(() => { pemanas.clear(); for (const m of [matBis(), matBis({ bahan: 'nilon', warna: '#26272a', tepi: { posisi: 'tanpa', warna: 'oranye', lebarCm: 0 } })]) pemanas.add(new THREE.Mesh(contoh, m)); renderer.compile(pemanas, camera, scene); tPot = setTimeout(siapkanShaderPot, 900); }, 500);      // lalu shader potongan warna & saku dua warna
  return api;
}
