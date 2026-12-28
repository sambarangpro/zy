// teknik.js: teknik cetak kaos polo (sablon DTF / plastisol, bordir langsung / 3D / tempel): pengolah gambar dan potongan shadernya. Dipakai polo3d.js.

// ---------- teknik cetak: sablon & bordir ----------
// Tiap gambar bisa diberi teknik; untuk bordir tiap warna gambar punya jenis tusukan dan arah benangnya sendiri.
export const TECHNIQUES = { sablon_dtf: 'Sablon DTF', sablon_plastisol: 'Sablon plastisol', bordir: 'Bordir langsung', bordir_3d: 'Bordir 3D (timbul)', bordir_tempel: 'Bordir tempel (emblem)' };
export const STITCHES = { arsir: 'Arsiran', tarik: 'Tarikan', kontur: 'Kontur (ikut bentuk)' };
// Tebal benang bordir (threadSize pada drawLayer). Angka = kelipatan benang halus (±0,4 mm per helai); boleh juga angka 0,9..2,1.
export const THREAD_SIZES = { halus: 'Halus', sedang: 'Sedang', tebal: 'Tebal' };
const UKURAN_BENANG = { halus: 1, sedang: 1.5, tebal: 2 };
export const ukuranBenang = (v) => { const n = typeof v === 'number' ? v : UKURAN_BENANG[v] ?? 1.5; return Math.max(0.9, Math.min(2.1, n || 1.5)); };
const TIPE = { sablon_dtf: 1, sablon_plastisol: 2, arsir: 3, tarik: 4, kontur: 5, kain_tempel: 6, tepi_tempel: 7, satin_3d: 8 };      // satin_3d: warna yang dibordir 3D (tusukan satin melintang garis, otomatis)
const hex2rgb = (h) => { const n = parseInt(String(h || '').replace('#', ''), 16) || 0; return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const rgb2hex = (r, g, b) => '#' + ((1 << 24) | (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(b)).toString(16).slice(1);
export const srcSize = (s) => [s.naturalWidth || s.videoWidth || s.width || 1, s.naturalHeight || s.videoHeight || s.height || 1];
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
export function buatBahanFx(src, wPx, hPx, o) {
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

// potongan shader: deklarasi, dan perhitungan di map_fragment (hasil: inkA, warna dz, dan nilai fx*)
export const GLSL_DEKLARASI = `uniform sampler2D uFxA; uniform sampler2D uFxB; uniform float uFxOn; uniform float uFxMm;	// uFxA: rg = lereng relief, b = jarak ke tepi warna (0..8 mm). uFxB: r = arah benang, g = jenis, b = bayangan sekitar
float inkA = 0.0, fxK = 0.0, fxFlat = 0.0, fxRough = 0.6, fxSpec = 0.0, fxAniso = 0.0, fxThread = 0.0, fxAO = 0.0; vec2 fxN = vec2( 0.0 ), fxDir = vec2( 1.0, 0.0 );
// acak tanpa sin(): sin() dari angka besar di GPU iPad/HP menghasilkan pola garis-garis (Hoskins, hash without sine)
float fxHash( float p ) { p = fract( p * 0.1031 ); p *= p + 33.33; p *= p + p; return fract( p ); }
vec3 warnaDesain( vec4 z ) { vec3 c = clamp( z.rgb / max( z.a, 0.004 ), 0.0, 1.0 ); return mix( c / 12.92, pow( ( c + 0.055 ) / 1.055, vec3( 2.4 ) ), step( vec3( 0.04045 ), c ) ); }	// kanvas: alfa sudah dikalikan, sRGB
`;
export const GLSL_DESAIN = `
	vec2 uvD = vNormalMapUv * uDesainUv.xy + uDesainUv.zw; vec4 dz = texture2D( uDesain, uvD ); dz.rgb = warnaDesain( dz );
	inkA = dz.a * uDesainOn;
	{
		vec2 pm = vNormalMapUv * uFxMm;                          // posisi di pola (mm)
		vec2 pdx = dFdx( pm ), pdy = dFdy( pm );
		vec3 fa = texture2D( uFxA, uvD ).rgb, fb = texture2D( uFxB, uvD ).rgb;
		float dmm = fa.b * 8.0, ddx = dFdx( dmm ), ddy = dFdy( dmm );
		if ( uFxOn > 0.5 ) {
			float tipe = floor( fb.g * 10.625 + 0.5 );
			{	// bayangan sekitar (kanal biru peta B, dihaluskan sendiri karena peta B tidak difilter)
				ivec2 fs = textureSize( uFxB, 0 ), fm = fs - 1; vec2 fst = uvD * vec2( fs ) - 0.5, ff = fract( fst ); ivec2 fi = ivec2( floor( fst ) );
				float o00 = texelFetch( uFxB, clamp( fi, ivec2( 0 ), fm ), 0 ).b, o10 = texelFetch( uFxB, clamp( fi + ivec2( 1, 0 ), ivec2( 0 ), fm ), 0 ).b;
				float o01 = texelFetch( uFxB, clamp( fi + ivec2( 0, 1 ), ivec2( 0 ), fm ), 0 ).b, o11 = texelFetch( uFxB, clamp( fi + ivec2( 1, 1 ), ivec2( 0 ), fm ), 0 ).b;
				fxAO = mix( mix( o00, o10, ff.x ), mix( o01, o11, ff.x ), ff.y ) * uDesainOn;
			}
			if ( tipe > 0.5 ) inkA = mix( smoothstep( 0.28, 0.72, dz.a ), dz.a, tipe < 2.5 ? step( 0.5, fb.r ) : 0.0 ) * uDesainOn;      // tepi gambar berteknik dibuat lebih tegas (kecuali garis halus pada sablon)
			fxK = inkA * step( 0.5, tipe );
			fxN = ( fa.rg - 0.50196 ) * ( uDesainOn / 0.22 );      // relief besar: tepi sablon, tebal bordir, emblem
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
					if ( geser > 0.0 && gl > 0.05 ) dz.rgb = warnaDesain( textureGrad( uDesain, uvD + ( tepiE ? - gn : gn ) * ( geser / uFxMm ) * uDesainUv.xy, pdx / uFxMm * uDesainUv.xy, pdy / uFxMm * uDesainUv.xy ) );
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
`;
