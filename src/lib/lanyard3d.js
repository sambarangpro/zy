// lanyard3d.js: penampil lanyard 3D untuk studio desain. Butuh three.js r163 ke atas (diuji dengan r187). Tidak bergantung pada React/Vue.
// Semua bentuk (tali, kait besi, stopper, kartu, tempat kartu) dibuat langsung di sini dan di kait.js, tanpa berkas model.
//
//   const lanyard = await createLanyard3D(document.getElementById('viewer'), { colors: { Tali: '#1b2f5b' } });
//   lanyard.setPartColor('Tali', '#b3202a'); lanyard.setHook('oval'); lanyard.setStopper('lingkaran');
//   lanyard.clearDesign(); lanyard.drawLayer(gambar, { x, y, w, pola: 'tali_luar', ulang: 12 }); lanyard.updateDesign();      // cm di bidang desain (lihat info.pola)

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { KAIT, PALANG, STOPPER, TALI_PENDEK, buatKait, buatStopper, cahayaLogam, mataItik } from './kait.js';
export { KAIT, STOPPER };

export const PARTS = ['Tali', 'Kartu'];
// Bidang desain (cm): tali dibentangkan lurus 90 × 2 cm, lalu dua sisi kartu 5,4 × 8,6 cm.
export const INFO = {
  versi: '1.1', bidang: { w_cm: 90, h_cm: 14.6 },
  pola: {
    tali_luar: { nama: 'Tali luar', rect_cm: [0, 0.3, 90, 2] }, tali_dalam: { nama: 'Tali dalam', rect_cm: [0, 2.9, 90, 2] },
    kartu_depan: { nama: 'Kartu depan', rect_cm: [0, 6, 5.4, 8.6] }, kartu_belakang: { nama: 'Kartu belakang', rect_cm: [6, 6, 5.4, 8.6] },
  },
};
const LEMBAR = { tali: { x: 0, y: 0, w: 90, h: 5.6, px: 80 }, kartu: { x: 0, y: 6, w: 11.4, h: 8.6, px: 150 } };      // dua kanvas: tali dan kartu, ketajamannya berbeda
const DARI = { tali_luar: 'tali', tali_dalam: 'tali', kartu_depan: 'kartu', kartu_belakang: 'kartu' }, BAGIAN = { tali: 'Tali', kartu: 'Kartu' };
const MM = 0.001, LEBAR = 20, TEBAL = 1.0, PANJANG = 900, KAWAT = 1.5;      // milimeter
const V = (x, y, z) => new THREE.Vector3(x, y, z), halus = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// ---------- bentuk tali ----------
// Setengah tali, dari tengah leher belakang turun ke besi lalu melipat ke belakang. sgn = sisi (+1 kiri pemakai), k = lapisan (1,5 = terluar, 0,5 = dalam), D = turun (mm).
function setengah(sgn, k, D) {
  const q = [], z0 = 87, t = (p, n) => q.push({ p: V(p[0] * sgn, p[1], p[2]), n: V(n[0] * sgn, n[1], n[2]).normalize() }), th = TEBAL * 1.06, yb = -D, R = KAWAT + 0.15 + k * th;
  t([0, 3, -64], [0, 0.42, -1]); t([32, 0, -55], [0.5, 0.45, -0.8]); t([57, -9, -27], [0.9, 0.5, -0.3]); t([66, -25, 8], [0.95, 0.45, 0.3]); t([63, -50, 40], [0.6, 0.4, 0.72]); t([56, -88, 62], [0.26, 0.26, 0.93]);
  const A = -88, B = yb + 46;
  for (const f of [0.24, 0.48, 0.72]) t([56 + (5.4 - 56) * f, A + (B - A) * f, 62 + (z0 + (k - 1) * th - 62) * (1 - (1 - f) ** 2.2)], [0.13 * (1 - f), 0.12 * (1 - f), 1]);
  t([5.4, B, z0 + (k - 1) * th], [0, 0, 1]); t([1.1, yb + 30, z0 + (k - 0.5) * th], [0, 0, 1]);
  t([0, yb + 20, z0 + k * th], [0, 0, 1]); t([0, yb + 13, z0 + k * th], [0, 0, 1]); t([0, yb + 7, z0 + k * th + 0.15], [0, 0, 1]); t([0, yb + 3, z0 + R - 0.35], [0, 0, 1]);
  for (let a = 0; a <= 180; a += 22.5) { const r = (a * Math.PI) / 180; t([0, yb - R * Math.sin(r), z0 + R * Math.cos(r)], [0, -Math.sin(r), Math.cos(r)]); }
  t([0, yb + 3, z0 - R + 0.35], [0, 0, -1]); t([0, yb + 7, z0 - k * th - 0.15], [0, 0, -1]); t([0, yb + 13, z0 - k * th], [0, 0, -1]); t([0, yb + 22 + k * 1.5, z0 - k * th], [0, 0, -1]);
  return q;
}
// Titik-titik rapat sepanjang tali lengkap: p (letak), n (arah luar), u (arah atas huruf), s (jarak dari tengah leher, mm; negatif = sisi kiri pemakai).
function jalur(D) {
  const kiri = setengah(1, 1.5, D).reverse(), kanan = setengah(-1, 0.5, D), semua = [...kiri, ...kanan.slice(1)], tengah = kiri.length - 1;
  const cp = new THREE.CatmullRomCurve3(semua.map((q) => q.p), false, 'centripetal'), cn = new THREE.CatmullRomCurve3(semua.map((q) => q.n), false, 'catmullrom', 0.5), N = semua.length - 1, per = 40, hasil = [];
  for (let i = 0; i <= N * per; i++) hasil.push({ p: cp.getPoint(i / (N * per)), n: cn.getPoint(i / (N * per)).normalize(), s: 0 });
  for (let i = 1; i < hasil.length; i++) hasil[i].s = hasil[i - 1].s + hasil[i].p.distanceTo(hasil[i - 1].p);
  const s0 = hasil[tengah * per].s, nL = kiri.findIndex((q) => Math.abs(q.p.y + D) > 1.5 && q.n.y < -0.99), nR = tengah + kanan.findIndex((q) => q.n.y < -0.99);
  for (const h of hasil) h.s -= s0;
  return { titik: hasil, kiri: hasil[nL * per].s, kanan: hasil[nR * per].s };      // dua nilai terakhir: dasar lipatan di besi
}
// Pembaca titik pita pada jarak s (titik antara dihitung lurus dari titik-titik rapat).
const pembaca = (T) => (s) => { let lo = 0, hi = T.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (T[m].s <= s) lo = m; else hi = m; } const A = T[lo], B = T[hi], f = Math.min(1, Math.max(0, (s - A.s) / (B.s - A.s || 1))), l = (x, y) => x.clone().lerp(y, f); return { s, p: l(A.p, B.p), n: l(A.n, B.n).normalize(), u: l(A.u, B.u).normalize(), lengkung: A.lengkung + (B.lengkung - A.lengkung) * f }; };
// Tali pendek di bawah stopper: melingkari palang gesper (y = a) dan batang ring kait (y = b), ujungnya bertumpuk di belakang.
function taliPendek(a, b) {
  const q = [], R = KAWAT + 0.15 + TEBAL / 2, t = (y, z, ny, nz) => q.push({ p: V(0, y, z), n: V(0, ny, nz) }), e = 0.54, m = (a + b) / 2;
  t(m - 5, -e, 0, -1); t(m, -e, 0, -1); t(a - 8, -e, 0, -1); t(a - 3.4, -R + 0.3, 0, -1); for (let d = 180; d >= 0; d -= 22.5) { const r = (d * Math.PI) / 180; t(a + R * Math.sin(r), R * Math.cos(r), Math.sin(r), Math.cos(r)); } t(a - 3.4, R - 0.3, 0, 1); t(a - 8, e, 0, 1);
  t(m, e, 0, 1); t(b + 8, e, 0, 1); t(b + 3.4, R - 0.3, 0, 1); for (let d = 0; d <= 180; d += 22.5) { const r = (d * Math.PI) / 180; t(b - R * Math.sin(r), R * Math.cos(r), -Math.sin(r), Math.cos(r)); } t(b + 3.4, -R + 0.3, 0, -1); t(b + 7.5, -e * 2.2, 0, -1); t(m - 4, -e * 3, 0, -1); t(m + 5.5, -e * 3, 0, -1);
  const c = new THREE.CatmullRomCurve3(q.map((k) => k.p), false, 'centripetal'), N = (q.length - 1) * 16, T = []; for (let i = 0; i <= N; i++) T.push({ p: c.getPoint(i / N), s: 0, lengkung: 0 });
  for (let i = 0; i <= N; i++) { if (i) T[i].s = T[i - 1].s + T[i].p.distanceTo(T[i - 1].p); const d = T[Math.min(N, i + 1)].p.clone().sub(T[Math.max(0, i - 1)].p).normalize(); T[i].u = V(1, 0, 0); T[i].n = d.cross(T[i].u).normalize(); }
  return { di: pembaca(T), akhir: T[N].s };
}
function bentukTali() {
  let a = 200, b = 520, j; for (let i = 0; i < 24; i++) { const D = (a + b) / 2; j = jalur(D); if ((j.kanan - j.kiri) / 2 < PANJANG / 2) a = D; else b = D; }      // panjang bentang tepat 90 cm
  const D = (a + b) / 2, T = j.titik, n = T.length, geser = (j.kanan + j.kiri) / 2;
  for (let i = 0; i < n; i++) {
    const h = T[i], t = T[Math.min(n - 1, i + 1)].p.clone().sub(T[Math.max(0, i - 1)].p).normalize(); h.s -= geser; h.u = h.n.clone().cross(t).normalize(); h.n = t.clone().cross(h.u).normalize();
    const bebas = halus(330, 230, Math.abs(h.s)) * halus(20, 110, Math.abs(h.s)), putar = bebas * (0.05 * Math.sin(h.s / 41 + 1) + 0.035 * Math.sin(h.s / 23));      // puntiran kecil supaya tidak kaku
    h.u.applyAxisAngle(t, putar); h.n.applyAxisAngle(t, putar); h.p.addScaledVector(h.n, bebas * 0.7 * Math.sin(h.s / 37)); h.lengkung = (0.35 + 0.35 * Math.sin(h.s / 53)) * halus(400, 330, Math.abs(h.s));
  }
  return { D, di: pembaca(T), awal: T[0].s, akhir: T[n - 1].s };
}
// Pita dari penampang-penampang; polos = ekor lipatan (tanpa desain); ujung = pita terbalik yang dimulai dari ujung desain (cm), untuk tali pendek di bawah stopper.
function buatPita(daftar, polos, kanvas, ujung = 0) {
  const pos = [], nor = [], uv = [], uv1 = [], idx = [], KOL = 12, r = TEBAL / 2, c0 = LEBAR / 2 - r * 0.8, prof = [];
  const tambah = (c, h, nu, nn, sisi) => prof.push({ c, h, nu, nn, sisi });
  for (let i = 0; i <= KOL; i++) tambah(c0 - (2 * c0 * i) / KOL, r, 0, 1, 0);
  for (const a of [0, 30, 60, 90]) { const q = (a * Math.PI) / 180; tambah(-c0 - r * 0.8 * Math.sin(q), r * Math.cos(q), -Math.sin(q), Math.cos(q), 0); }
  for (const a of [90, 120, 150, 180]) { const q = (a * Math.PI) / 180; tambah(-c0 - r * 0.8 * Math.sin(q), r * Math.cos(q), -Math.sin(q), Math.cos(q), 1); }
  for (let i = 0; i <= KOL; i++) tambah(-c0 + (2 * c0 * i) / KOL, -r, 0, -1, 1);
  for (const a of [180, 150, 120, 90]) { const q = (a * Math.PI) / 180; tambah(c0 + r * 0.8 * Math.sin(q), r * Math.cos(q), Math.sin(q), Math.cos(q), 1); }
  for (const a of [90, 60, 30, 0]) { const q = (a * Math.PI) / 180; tambah(c0 + r * 0.8 * Math.sin(q), r * Math.cos(q), Math.sin(q), Math.cos(q), 0); }
  const M = prof.length, v = V(0, 0, 0);
  for (const h of daftar) for (const f of prof) {
    const e = f.c / (LEBAR / 2), cekung = -h.lengkung * e * e, turun = (-2 * h.lengkung * e) / (LEBAR / 2), sn = f.nn > 0 ? 1 : -1;
    v.copy(h.p).addScaledVector(h.u, f.c).addScaledVector(h.n, f.h + cekung); pos.push(v.x * MM, v.y * MM, v.z * MM);
    v.set(0, 0, 0).addScaledVector(h.n, f.nn).addScaledVector(h.u, f.nu - (Math.abs(f.nu) < 0.1 ? turun * sn : 0)).normalize(); nor.push(v.x, v.y, v.z);
    const x = ujung ? ujung - h.s / 10 : (h.s + PANJANG / 2) / 10, yy = Math.min(1.99, Math.max(0.01, 1 - (ujung ? -f.c : f.c) / 10)), rect = INFO.pola[f.sisi ? 'tali_dalam' : 'tali_luar'].rect_cm;
    uv.push((polos ? 1 : f.sisi ? 90 - x : x) / kanvas.w, (polos ? 5.3 : rect[1] + yy) / kanvas.h); uv1.push(h.s / 10 * (f.sisi ? -1 : 1), f.c / 10);
  }
  for (let i = 0; i < daftar.length - 1; i++) for (let k = 0; k < M - 1; k++) { const p = i * M + k, q = p + M; idx.push(p, p + 1, q, q, p + 1, q + 1); }
  for (const [i, balik] of [[0, 0], [daftar.length - 1, 1]]) for (let k = 1; k < M - 2; k++) { const o = i * M; balik ? idx.push(o, o + k + 1, o + k) : idx.push(o, o + k, o + k + 1); }      // tutup ujung
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('uv1', new THREE.Float32BufferAttribute(uv1, 2)); g.setIndex(idx); return g;
}

function kotakBulat(w, h, r, x = 0, y = 0, jalurnya = new THREE.Shape()) { const a = w / 2, b = h / 2; jalurnya.moveTo(x - a + r, y - b); jalurnya.lineTo(x + a - r, y - b); jalurnya.absarc(x + a - r, y - b + r, r, -Math.PI / 2, 0); jalurnya.lineTo(x + a, y + b - r); jalurnya.absarc(x + a - r, y + b - r, r, 0, Math.PI / 2); jalurnya.lineTo(x - a + r, y + b); jalurnya.absarc(x - a + r, y + b - r, r, Math.PI / 2, Math.PI); jalurnya.lineTo(x - a, y - b + r); jalurnya.absarc(x - a + r, y - b + r, r, Math.PI, 1.5 * Math.PI); return jalurnya; }

// Anyaman poliester 1 × 1 cm (dibuat di browser): tekstur normal yang berulang.
function buatAnyaman(n = 256, pakan = 16, lungsin = 20) {
  const H = new Float32Array(n * n), px = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const u = (x / n) * pakan, v = (y / n) * lungsin, i = Math.floor(u), j = Math.floor(v), a = Math.sin(Math.PI * (u - i)), b = Math.sin(Math.PI * (v - j)), atas = (i + j) % 2;      // benang melintang dan memanjang bergantian di atas
    H[y * n + x] = Math.max(atas ? a * 0.9 + 0.35 * b : a * 0.55, atas ? b * 0.45 : b * 0.85 + 0.3 * a);
  }
  const di = (x, y) => H[((y + n) % n) * n + ((x + n) % n)];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const q = V((di(x - 1, y) - di(x + 1, y)) * 2.2, (di(x, y - 1) - di(x, y + 1)) * 2.2, 1).normalize(), o = (y * n + x) * 4; px[o] = 127.5 + 127.5 * q.x; px[o + 1] = 127.5 + 127.5 * q.y; px[o + 2] = 127.5 + 127.5 * q.z; px[o + 3] = 255; }
  const t = new THREE.DataTexture(px, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.channel = 1; t.needsUpdate = true; return t;
}

function orbitLerp(from, to, e, out = new THREE.Vector3()) {                                       // kamera berputar mengelilingi sumbu Y lewat jalur terpendek
  const rf = from.length() || 1, rt = to.length() || 1, af = Math.atan2(from.x, from.z), at = Math.atan2(to.x, to.z), ef = Math.asin(THREE.MathUtils.clamp(from.y / rf, -1, 1)), et = Math.asin(THREE.MathUtils.clamp(to.y / rt, -1, 1));
  let da = at - af; da -= Math.round(da / (2 * Math.PI)) * 2 * Math.PI; const a = af + da * e, el = THREE.MathUtils.lerp(ef, et, e), r = THREE.MathUtils.lerp(rf, rt, e);
  return out.set(Math.sin(a) * Math.cos(el) * r, Math.sin(el) * r, Math.cos(a) * Math.cos(el) * r);
}

export async function createLanyard3D(container, options = {}) {
  const o = { shadows: 'auto', colors: {}, hook: 'standar', stopper: false, ...options }, coarse = matchMedia('(pointer: coarse)').matches, shadows = o.shadows === 'auto' ? !coarse : !!o.shadows;

  // --- renderer, scene, kamera ---
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.NeutralToneMapping ?? THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.9;
  renderer.shadowMap.enabled = shadows; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.domElement.style.cssText = 'display:block;width:100%;height:100%;touch-action:none'; container.appendChild(renderer.domElement);
  const scene = new THREE.Scene(), pmrem = new THREE.PMREMGenerator(renderer); scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.55;
  const camera = new THREE.PerspectiveCamera(28, 1, 0.02, 20), controls = new OrbitControls(camera, renderer.domElement);
  Object.assign(controls, { enableDamping: true, dampingFactor: 0.08, enablePan: true, screenSpacePanning: true, minDistance: 0.09, maxDistance: 3, minPolarAngle: 0.25, maxPolarAngle: Math.PI - 0.35 });
  const rig = new THREE.Object3D(), target = new THREE.Object3D(), key = new THREE.DirectionalLight(0xffffff, 2.4), rim = new THREE.DirectionalLight(0xffffff, 0.8); scene.add(camera, rig, target);
  key.position.set(-0.85, 0.8, 1.0).normalize().multiplyScalar(4); rim.position.set(1.4, 0.9, -3.2); key.target = rim.target = target; rig.add(key, rim);      // lampu ikut arah kamera
  if (shadows) { key.castShadow = true; key.shadow.mapSize.set(2048, 2048); Object.assign(key.shadow.camera, { left: -0.36, right: 0.36, top: 0.36, bottom: -0.36, near: 3, far: 5 }); key.shadow.bias = -0.0002; key.shadow.normalBias = 0.0005; key.shadow.radius = 3; }

  // --- kanvas desain: satu untuk tali, satu untuk kartu ---
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy()), maxTex = renderer.capabilities.maxTextureSize, kanvas = {}, tex = {}, px = {};
  for (const [k, L] of Object.entries(LEMBAR)) {
    px[k] = Math.min(coarse ? L.px * 0.75 : L.px, Math.floor(maxTex / L.w)); kanvas[k] = Object.assign(document.createElement('canvas'), { width: Math.round(L.w * px[k]), height: Math.round(L.h * px[k]) });
    tex[k] = new THREE.CanvasTexture(kanvas[k]); tex[k].flipY = false; tex[k].colorSpace = THREE.SRGBColorSpace; tex[k].anisotropy = maxAniso;
  }
  const anyaman = buatAnyaman(); anyaman.anisotropy = maxAniso;

  // --- bahan ---
  const kain = new THREE.MeshPhysicalMaterial({ map: tex.tali, normalMap: anyaman, normalScale: new THREE.Vector2(0.5, 0.5), roughness: 0.62, specularIntensity: 0.45, sheen: 0.25, sheenRoughness: 0.5 });
  const studio = cahayaLogam(pmrem), besi = new THREE.MeshStandardMaterial({ color: '#dfe0e2', metalness: 1, roughness: 0.16, envMap: studio, envMapIntensity: 1 });
  const hitam = new THREE.MeshPhysicalMaterial({ color: '#292b2e', roughness: 0.5, specularIntensity: 0.85 });      // plastik stopper
  const celah = new THREE.MeshStandardMaterial({ color: '#08080a', roughness: 0.9 }), nikel = new THREE.MeshStandardMaterial({ color: '#e2e2df', metalness: 1, roughness: 0.34, envMap: studio, envMapIntensity: 1.05 });      // sela stopper, mata itik
  const kertas = new THREE.MeshPhysicalMaterial({ map: tex.kartu, roughness: 0.42, specularIntensity: 0.4 });
  const plastik = new THREE.MeshPhysicalMaterial({ color: '#d5e0e8', roughness: 0.18, transparent: true, opacity: 0.55, depthWrite: false, specularIntensity: 0.9 });
  const kaca = new THREE.MeshPhysicalMaterial({ color: '#000000', roughness: 0.12, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, transparent: true, depthWrite: false, specularIntensity: 0.55 });      // hanya pantulan di atas kartu

  // --- model ---
  const model = new THREE.Group(), desain = []; scene.add(model);
  const taruh = (g, m, induk = model, bayang = true) => { const q = new THREE.Mesh(g, m); q.castShadow = bayang && shadows; q.receiveShadow = shadows; induk.add(q); return q; };
  const tali = bentukTali(), S2 = PANJANG / 2, yb = -tali.D, zb = 87, bagi = (a, b, l) => { const n = Math.max(1, Math.ceil((b - a) / l)); return Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n); };
  const potong = [...bagi(-S2, -S2 + 14, 0.6), ...bagi(-S2 + 14, S2 - 14, 3).slice(1), ...bagi(S2 - 14, S2, 0.6).slice(1)];
  desain.push(taruh(buatPita(potong.map(tali.di), false, LEMBAR.tali), kain)); desain[0].name = 'Tali';
  for (const [a, b] of [[tali.awal, -S2], [S2, tali.akhir]]) taruh(buatPita(bagi(a, b, 0.7).map(tali.di), true, LEMBAR.tali), kain).name = 'Ekor';

  // mata itik yang mengikat kedua ujung tali
  { const z = 1.5 * TEBAL * 1.06 + TEBAL / 2; taruh(mataItik(yb + 13, zb + z, zb - z), nikel); }

  // stopper (pilihan): gesper plastik, tali pendek bermata itik, lalu kait di bawahnya; dibuat saat pertama kali dipakai
  const stopper = {}; let jenisStopper = '';
  const turun = () => (jenisStopper ? PALANG[jenisStopper] - TALI_PENDEK : 0);
  function siapkanStopper(jenis) {
    if (stopper[jenis]) return; const q = stopper[jenis] = buatStopper(jenis, (g, induk, gelap) => taruh(g, gelap ? celah : hitam, induk)), a = PALANG[jenis], t = taliPendek(a, a - TALI_PENDEK); q.position.set(0, yb * MM, zb * MM); model.add(q);
    taruh(buatPita(bagi(0, t.akhir, 0.6).map(t.di), false, LEMBAR.tali, PANJANG / 10), kain, q); taruh(mataItik(a - TALI_PENDEK / 2, 0.54 + TEBAL / 2, -0.54 * 3 - TEBAL / 2), nikel, q);
  }

  // kartu ID di dalam tempat kartu bening; lubangnya menggantung di dasar kait
  const KW = 54, KH = 86, gantung = new THREE.Group(); model.add(gantung);      // titik nol = tepi atas lubang, duduk di dasar kait
  {
    const yK = -4.6 - 6.5 - KH / 2, luarW = KW + 10, atas = 5.2, bawah = yK - KH / 2 - 5, h = atas - bawah, bingkai = kotakBulat(luarW, h, 5, 0, (atas + bawah) / 2);
    bingkai.holes.push(kotakBulat(15, 4.6, 2.25, 0, -2.3, new THREE.Path()), kotakBulat(KW + 1.6, KH + 1.6, 3.4, 0, yK, new THREE.Path()));
    const gb = new THREE.ExtrudeGeometry(bingkai, { depth: 1.0, bevelEnabled: true, bevelThickness: 0.3, bevelSize: 0.3, bevelOffset: -0.3, bevelSegments: 3, curveSegments: 10 }).translate(0, 0, -0.5).scale(MM, MM, MM), mb = taruh(gb, plastik, gantung, false); mb.renderOrder = 2;
    const bentuk = kotakBulat(KW, KH, 3), L = LEMBAR.kartu;
    for (const [nama, sisi] of [['kartu_depan', 1], ['kartu_belakang', -1]]) {
      const g = new THREE.ShapeGeometry(bentuk, 10), P = g.attributes.position, uv = g.attributes.uv, R = INFO.pola[nama].rect_cm;
      for (let i = 0; i < P.count; i++) uv.setXY(i, (R[0] - L.x + (P.getX(i) + KW / 2) / 10) / L.w, (R[1] - L.y + (KH / 2 - P.getY(i)) / 10) / L.h);
      if (sisi < 0) g.rotateY(Math.PI); g.translate(0, yK, sisi * 0.38).scale(MM, MM, MM); const q = taruh(g, kertas, gantung); q.name = nama; desain.push(q);
      const gk = new THREE.ShapeGeometry(kotakBulat(KW - 0.4, KH - 0.4, 2.8), 10); if (sisi < 0) gk.rotateY(Math.PI); gk.translate(0, yK, sisi * 0.46).scale(MM, MM, MM); const s = taruh(gk, kaca, gantung, false); s.receiveShadow = false; s.renderOrder = 3;
    }
  }
  // --- kait terpasang dan pandangan kamera ---
  const kotak = (q) => new THREE.Box3().setFromObject(q), utuh = new THREE.Box3(), batas = V(0, 0, 0), VIEWS = {}; let kait = null, jenisKait = '', viewAnim = null, dirty = true, siap = false;
  const requestRender = () => { dirty = true; };
  function pasangBawah() {      // letakkan kait dan kartu sesuai stopper, lalu hitung ulang bingkai kamera
    const y = yb + turun(), aktif = stopper[jenisStopper]; for (const q of Object.values(stopper)) q.visible = q === aktif;
    kait.grup.position.set(0, y * MM, zb * MM); gantung.position.set(0, (y + kait.gantung + 0.1) * MM, zb * MM); model.updateMatrixWorld(true);
    utuh.makeEmpty(); for (const q of model.children) if (q.visible) utuh.expandByObject(q);
    const u = utuh.getSize(V(0, 0, 0)), c = utuh.getCenter(V(0, 0, 0)), bw = kotak(gantung).union(kotak(kait.grup)); if (aktif) bw.union(kotak(aktif)); const ub = bw.getSize(V(0, 0, 0)), pb = bw.getCenter(V(0, 0, 0)); rig.position.copy(c); target.position.copy(c); c.y -= 0.016; pb.y -= 0.006;      // sedikit ruang kosong di bawah untuk tombol
    const ak = (yb + 16) * MM, bk = (y + kait.gantung - 4) * MM, atasKait = V(0, (ak + bk) / 2 - 0.004 + model.position.y, zb * MM + model.position.z);      // dari mata itik sampai dasar kait
    Object.assign(VIEWS, {      // arah kamera, titik pusat, tinggi dan lebar yang harus muat (m), jarak tambahan
      depan: [[0, 0.05, 1], c, u.y, u.x, 0.09], belakang: [[0, 0.05, -1], c, u.y, u.x, 0.09], samping: [[1, 0.1, 0.25], c, u.y, u.z, 0.09],
      tali: [[0.12, 0.2, 1], V(0, utuh.max.y - 0.115, utuh.max.z - 0.02), 0.2, 0.15, 0.01], kait: [[-0.3, 0.1, 1], atasKait, ak - bk + 0.008, 0.045, 0.01], kartu: [[-0.22, 0.05, 1], pb, ub.y, ub.x, 0.01],
    }); requestRender();
  }
  function setHook(jenis) { if (!KAIT[jenis] || jenis === jenisKait) return; if (kait) { model.remove(kait.grup); kait.grup.traverse((q) => q.geometry?.dispose()); } jenisKait = jenis; kait = buatKait(jenis, (g, induk) => taruh(g, besi, induk)); model.add(kait.grup); pasangBawah(); }
  function setStopper(jenis) { jenisStopper = jenis === true ? 'lingkaran' : STOPPER[jenis] ? jenis : ''; if (jenisStopper) siapkanStopper(jenisStopper); pasangBawah(); }      // 'lingkaran' | 'gesper' | '' (tanpa stopper)
  if (o.stopper) { jenisStopper = STOPPER[o.stopper] ? o.stopper : 'lingkaran'; siapkanStopper(jenisStopper); } model.position.set(0, (-yb / 2 + 60) * MM, -zb * MM * 0.3); setHook(KAIT[o.hook] ? o.hook : 'standar');

  // --- pandangan kamera ---
  const jauh = (v) => Math.max(v[2] * 1.2, (v[3] * 1.2) / camera.aspect) / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) + v[4], arah = (v) => V(...v[0]).normalize(), pilih = (nm) => VIEWS[nm] || VIEWS.depan;
  function resize() { const w = container.clientWidth || 1, h = container.clientHeight || 1; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); requestRender(); }
  const ro = new ResizeObserver(resize); ro.observe(container); resize();
  function setViewNow(nm) { const v = pilih(nm); viewAnim = null; controls.target.copy(v[1]); camera.position.copy(v[1]).addScaledVector(arah(v), jauh(v)); controls.update(); requestRender(); }
  function setView(nm, ms = 650) {
    const v = pilih(nm), tg0 = controls.target.clone(), from = camera.position.clone().sub(tg0), to = arah(v).setLength(jauh(v)), p = V(0, 0, 0); let t0 = null;
    viewAnim = (t) => { t0 ??= t; const q = Math.min(1, (t - t0) / Math.max(1, ms)), e = q < 0.5 ? 2 * q * q : 1 - (-2 * q + 2) ** 2 / 2; controls.target.lerpVectors(tg0, v[1], e); orbitLerp(from, to, e, p); camera.position.copy(controls.target).add(p); if (q >= 1) viewAnim = null; };
  }
  setViewNow('depan'); controls.addEventListener('change', requestRender);
  function gambarLayar() { rig.quaternion.copy(camera.quaternion); const d = camera.position.clone().sub(controls.target), a = Math.atan2(d.x, d.z); scene.environmentRotation.set(0, a, 0); besi.envMapRotation.set(0, a, 0); renderer.render(scene, camera); }
  renderer.setAnimationLoop((t) => {
    if (!siap) return; if (viewAnim) viewAnim(t); else { batas.copy(controls.target).clamp(utuh.min, utuh.max).sub(controls.target); controls.target.add(batas); camera.position.add(batas); }
    const moved = controls.update(); if (dirty || moved || viewAnim) { gambarLayar(); dirty = false; }
  });

  // --- warna dan desain ---
  const colors = { Tali: o.colors.Tali || '#f5f5f3', Kartu: o.colors.Kartu || '#ffffff' }; let lapis = [];
  const mini = Object.assign(document.createElement('canvas'), { width: 180, height: 4 }), cm_ = mini.getContext('2d', { willReadFrequently: true });
  function warnaUtama() {      // warna yang paling banyak di desain luar: untuk ekor lipatan
    const [x, y, w, h] = INFO.pola.tali_luar.rect_cm, k = px.tali, L = LEMBAR.tali, ember = new Map(); cm_.drawImage(kanvas.tali, (x - L.x) * k, (y - L.y) * k, w * k, h * k, 0, 0, 180, 4); const d = cm_.getImageData(0, 0, 180, 4).data;
    for (let i = 0; i < d.length; i += 4) { const n = (d[i] >> 4) * 256 + (d[i + 1] >> 4) * 16 + (d[i + 2] >> 4), e = ember.get(n) || [0, 0, 0, 0]; e[0]++; for (let c = 0; c < 3; c++) e[c + 1] += d[i + c]; ember.set(n, e); }
    const b = [...ember.values()].reduce((a, e) => (e[0] > a[0] ? e : a)); return `rgb(${b.slice(1).map((v) => Math.round(v / b[0])).join(',')})`;
  }
  function updateDesign() {      // gambar ulang dasar warna lalu semua layer
    for (const [k, L] of Object.entries(LEMBAR)) {
      const c = kanvas[k].getContext('2d'); c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = colors[BAGIAN[k]]; c.fillRect(0, 0, kanvas[k].width, kanvas[k].height); c.imageSmoothingQuality = 'high';
      for (const { src, opt } of lapis) {
        const R = INFO.pola[opt.pola]?.rect_cm; if (!R || DARI[opt.pola] !== k) continue;
        const sw = src.naturalWidth || src.videoWidth || src.width, sh = src.naturalHeight || src.videoHeight || src.height, w = opt.w || 4, h = opt.h || (w * sh) / sw, x = opt.x ?? R[0] + R[2] / 2, y = opt.y ?? R[1] + R[3] / 2, ulang = opt.ulang > 0.2 ? +opt.ulang : 0;
        c.save(); c.scale(px[k], px[k]); c.translate(-L.x, -L.y); c.beginPath(); c.rect(...R); c.clip();
        const n0 = ulang ? Math.ceil((R[0] - w - x) / ulang) : 0, n1 = ulang ? Math.floor((R[0] + R[2] + w - x) / ulang) : 0;
        for (let n = n0; n <= n1; n++) { c.save(); c.translate(x + n * ulang, y); c.rotate(((+opt.rot || 0) * Math.PI) / 180); c.drawImage(src, -w / 2, -h / 2, w, h); c.restore(); }
        c.restore();
      }
      if (k === 'tali') { c.fillStyle = warnaUtama(); c.fillRect(0, 5 * px.tali, kanvas.tali.width, px.tali); }
      tex[k].needsUpdate = true;
    }
    requestRender();
  }
  function clearDesign() { lapis = []; }
  // Tambah satu layer. opt: { pola, x, y (titik tengah, cm di bidang desain), w, h (cm; h boleh kosong), rot (derajat), ulang (cm antar titik tengah; 0 = sekali saja) }
  function drawLayer(src, opt = {}) { lapis.push({ src, opt: { ...opt } }); }
  function setPartColor(part, hex) { if (!PARTS.includes(part) || !hex) return; colors[part] = hex; updateDesign(); }
  for (const p of PARTS) setPartColor(p, colors[p]);

  function panelAt(x, y) { for (const [id, { rect_cm: R }] of Object.entries(INFO.pola)) if (x >= R[0] && x <= R[0] + R[2] && y >= R[1] && y <= R[1] + R[3]) return id; return null; }
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  function pick(clientX, clientY) {
    const r = renderer.domElement.getBoundingClientRect(); ndc.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1); ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects(desain, false)[0]; if (!hit?.uv) return null; const L = LEMBAR[hit.object.name === 'Tali' ? 'tali' : 'kartu'], xCm = L.x + hit.uv.x * L.w, yCm = L.y + hit.uv.y * L.h; return { xCm, yCm, pola: panelAt(xCm, yCm), point: hit.point };
  }
  function screenshot({ scale = 2, type = 'image/png' } = {}) { const w = container.clientWidth, h = container.clientHeight, pr = renderer.getPixelRatio(); renderer.setPixelRatio(Math.min(4, pr * scale)); renderer.setSize(w, h, false); gambarLayar(); const data = renderer.domElement.toDataURL(type); renderer.setPixelRatio(pr); renderer.setSize(w, h, false); requestRender(); return data; }
  function dispose() { renderer.setAnimationLoop(null); ro.disconnect(); controls.dispose(); model.traverse((q) => q.geometry?.dispose()); for (const m of [kain, besi, nikel, hitam, celah, kertas, plastik, kaca]) m.dispose(); for (const t of [tex.tali, tex.kartu, anyaman, studio, scene.environment]) t.dispose(); pmrem.dispose(); renderer.dispose(); renderer.domElement.remove(); }
  await renderer.compileAsync(scene, camera); siap = true; requestRender();
  return { info: INFO, PARTS, KAIT, STOPPER, setHook, getHook: () => jenisKait, setStopper, getStopper: () => jenisStopper, renderer, scene, camera, controls, model, setPartColor, getColors: () => ({ ...colors }), clearDesign, drawLayer, updateDesign, pick, panelAt, setView, setViewNow, screenshot, requestRender, dispose };
}
