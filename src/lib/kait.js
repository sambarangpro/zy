// kait.js: bentuk kait besi, mata itik, dan stopper untuk lanyard3d.js (ukuran mm; y = 0 di batang tempat tali melipat, makin ke bawah makin negatif).
import * as THREE from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';

const MM = 0.001, V = (x, y, z = 0) => new THREE.Vector3(x, y, z);
export const KAIT = { standar: 'Kait standar', oval: 'Kait oval', kotak: 'Kait tebal' };
export const STOPPER = { lingkaran: 'Lingkaran di tengah', gesper: 'Jepit samping' };
export const PALANG = { lingkaran: -43.8, gesper: -41 }, TALI_PENDEK = 30;      // letak palang bawah stopper, lalu panjang tali pendek sampai ring kait

// Batang di bidang x-y: titik [x, y, jari-jari di bidang, jari-jari ke depan], penampang lonjong (pangkat 2) sampai kotak tumpul (pangkat 5), ujung membulat.
export function batang(titik, { tertutup = false, langkah = 80, ruas = 24, pangkat = 2.3, ujung = 1 } = {}) {
  const c = new THREE.CatmullRomCurve3(titik.map((q) => V(q[0], q[1])), tertutup, 'centripetal'), r = new THREE.CatmullRomCurve3(titik.map((q) => V(q[2], q[3] ?? q[2])), tertutup, 'catmullrom', 0.3), pen = [], pos = [], idx = [];
  for (let i = 0; i <= langkah - (tertutup ? 1 : 0); i++) { const t = i / langkah, p = c.getPoint(t), a = c.getPoint(tertutup ? (t + 0.999) % 1 : Math.max(0, t - 0.001)), b = c.getPoint(tertutup ? (t + 0.001) % 1 : Math.min(1, t + 0.001)), R = r.getPoint(t); pen.push({ p, d: b.sub(a).normalize(), a: R.x, b: R.y }); }
  if (!tertutup) for (const k of [0, 1]) { const q = k ? pen[pen.length - 1] : pen[0], tb = []; for (const e of [0.3, 0.6, 0.82, 0.95, 0.999]) { const s = Math.sqrt(1 - e * e); tb.push({ p: q.p.clone().addScaledVector(q.d, (k ? 1 : -1) * e * q.a * ujung), d: q.d, a: q.a * (1 - (1 - s) * (ujung < 1 ? 0.35 + 0.65 * (e > 0.99) : 1)), b: q.b * (1 - (1 - s) * (ujung < 1 ? 0.35 + 0.65 * (e > 0.99) : 1)) }); } k ? pen.push(...tb) : pen.unshift(...tb.reverse()); }
  const kw = (x) => Math.sign(x) * Math.abs(x) ** (2 / pangkat);
  for (const q of pen) for (let k = 0; k < ruas; k++) { const a = ((k + 0.5) / ruas) * 2 * Math.PI, e = kw(Math.cos(a)) * q.a, z = kw(Math.sin(a)) * q.b; pos.push((q.p.x - q.d.y * e) * MM, (q.p.y + q.d.x * e) * MM, z * MM); }
  const n = pen.length; for (let i = 0; i < n - (tertutup ? 0 : 1); i++) for (let k = 0; k < ruas; k++) { const a = i * ruas + k, b = i * ruas + ((k + 1) % ruas), e = ((i + 1) % n) * ruas + k, d = ((i + 1) % n) * ruas + ((k + 1) % ruas); idx.push(a, b, e, b, d, e); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
// Pelat tebal dari garis tepi (titik dihaluskan jadi lengkung), sisi depan dan belakang tumpul.
function pelat(titik, tebal, tumpul = 0.6, { lurus = false, lubang = [], z = 0, rincian = 4, tipis = null, lengkung = 10 } = {}) {
  const s = new THREE.Shape(lurus ? titik.map(([x, y]) => new THREE.Vector2(x, y)) : new THREE.CatmullRomCurve3(titik.map(([x, y]) => V(x, y)), true, 'centripetal').getPoints(titik.length * 7).slice(0, -1).map((p) => new THREE.Vector2(p.x, p.y)));
  s.holes.push(...lubang); const g = new THREE.ExtrudeGeometry(s, { depth: tebal - 2 * tumpul, bevelEnabled: true, bevelThickness: tumpul, bevelSize: tumpul, bevelOffset: -tumpul, bevelSegments: rincian, curveSegments: lengkung }).translate(0, 0, z - tebal / 2 + tumpul);
  if (tipis) { const P = g.attributes.position; for (let i = 0; i < P.count; i++) P.setZ(i, P.getZ(i) * tipis(P.getY(i))); }      // tebal menipis ke arah y
  const tutup = g.groups.find((q) => q.materialIndex === 0), h = toCreasedNormals(g, 0.7), P = h.attributes.position, N = h.attributes.normal, a = V(0, 0), b = V(0, 0), c = V(0, 0);
  for (let i = tutup.start; i < tutup.start + tutup.count; i += 3) { a.fromBufferAttribute(P, i); b.fromBufferAttribute(P, i + 1).sub(a); c.fromBufferAttribute(P, i + 2).sub(a); b.cross(c).normalize(); for (let k = 0; k < 3; k++) N.setXYZ(i + k, b.x, b.y, b.z); }      // muka depan dan belakang benar-benar rata, hanya tepinya yang membulat
  return h.scale(MM, MM, MM);
}
const putar = (profil) => toCreasedNormals(new THREE.LatheGeometry(profil.map(([x, y]) => new THREE.Vector2(x, y)).reverse(), 48), 0.6).scale(MM, MM, MM);      // dihaluskan dalam mm: penyatuan titiknya seteliti 0,01
const pin = (x, y, r, l) => new THREE.CylinderGeometry(r * MM, r * MM, l * MM, 24).rotateX(Math.PI / 2).translate(x * MM, y * MM, 0);
const kubah = (x, y, z, r, rz) => new THREE.SphereGeometry(r * MM, 24, 12).scale(1, 1, rz / r).translate(x * MM, y * MM, z * MM);      // kepala paku keling
function kotakTumpul(hw, atas, bawah, r, kelas = THREE.Shape) { const s = new kelas(), b = atas, a = bawah; s.moveTo(-hw + r, a); s.lineTo(hw - r, a); s.absarc(hw - r, a + r, r, -Math.PI / 2, 0); s.lineTo(hw, b - r); s.absarc(hw - r, b - r, r, 0, Math.PI / 2); s.lineTo(-hw + r, b); s.absarc(-hw + r, b - r, r, Math.PI / 2, Math.PI); s.lineTo(-hw, a + r); s.absarc(-hw + r, a + r, r, Math.PI, 1.5 * Math.PI); return s; }
const titikRing = (w, t, r, a, b) => { const c = []; for (const [x, y, m] of [[w - r, -r, 90], [w - r, -t + r, 0], [-w + r, -t + r, -90], [-w + r, -r, -180]]) for (const d of [0, -30, -60, -90]) { const q = ((m + d) * Math.PI) / 180; c.push([x + r * Math.cos(q), y + r * Math.sin(q), a, b]); } return c; };
const sudut = (cx, cy, a, b, der, r, rz) => der.map((d) => { const q = (d * Math.PI) / 180; return [cx + a * Math.cos(q), cy + b * Math.sin(q), r, rz ?? r]; });
const deret = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n);

// taruh(geometri, induk) menambahkan satu bagian besi. Hasil: { grup, gantung } dengan gantung = tinggi tempat lubang kartu duduk.
export function buatKait(jenis, taruh, arah = 0.66) {
  const grup = new THREE.Group(), capit = new THREE.Group(); let dasarBarel, lengan, tebalBawah; grup.add(capit); capit.rotation.y = arah;
  const leher = (t, r, tinggi) => {      // paku putar: kepala di dalam ring, tabung beralur di bawahnya
    const q = tinggi / 7.5; taruh(new THREE.SphereGeometry(r * 0.82 * MM, 32, 16).scale(1, 0.45, 1).translate(0, (-t + 1.55) * MM, 0), grup); taruh(putar([[0, 1.0], [r * 0.68, 1.0], [r * 0.68, 0.7], [0, 0.7]].map(([x, y]) => [x, y - t + 0.45])), grup);
    taruh(putar([[0, -1.3], [r - 0.55, -1.3], [r - 0.2, -1.42], [r, -1.75], [r, -1.3 - 2.9 * q], [r - 0.12, -1.3 - 3.05 * q], [r - 0.6, -1.3 - 3.2 * q], [r - 0.6, -1.3 - 3.65 * q], [r - 0.12, -1.3 - 3.8 * q], [r, -1.3 - 3.95 * q], [r, -1.3 - 5.7 * q], [r - 0.3, -1.3 - 6.5 * q], [r - 1.0, -1.3 - 7.2 * q], [0, -1.3 - 7.5 * q]].map(([x, y]) => [x, y - t])), grup);
    dasarBarel = -t - 1.3 - tinggi + 1.4; capit.position.y = dasarBarel * MM;
  };
  if (jenis === 'oval') {      // cincin oval dengan pintu dorong berpegas
    taruh(batang(titikRing(12.9, 10.4, 3.4, 1.5, 1.5), { tertutup: true, langkah: 220, ruas: 24, pangkat: 2 }), grup); leher(10.4, 3.5, 7);
    const cy = -16.2, a = 9.2, b = 12.9; taruh(pelat([[-2.7, 1.2], [2.7, 1.2], [3.9, -1.2], [6.6, -4.2], [5.6, -6.6], [2.2, -4.9], [-1.6, -4.8], [-4.8, -6.6], [-6.4, -5.2], [-4.0, -1.4]], 4.2, 1.1), capit);
    lengan = sudut(0, cy, a, b, [70, 50, 25, 0, -25, -50, -75, -100, -122, -140, -152], 1.9, 1.85); lengan[0][2] = 2.2; taruh(batang(lengan, { langkah: 150, ruas: 28, pangkat: 2.1, ujung: 0.35 }), capit); tebalBawah = 1.9;
    const pintu = sudut(0.15, cy, a - 0.1, b, [131, 142, 156, 170, 184, 198, 205.5], 1.4, 1.35); taruh(batang(pintu, { langkah: 90, ruas: 22, pangkat: 2, ujung: 0.35 }), capit);
    const [hx, hy] = sudut(0.1, cy, a - 0.1, b, [131], 1)[0], [kx, ky] = sudut(0.1, cy, a - 0.1, b, [204], 1)[0];
    for (const z of [-1.62, 1.62]) taruh(pelat([[hx + 2.6, hy + 2.6], [hx + 0.4, hy + 2.3], [hx - 1.7, hy + 0.3], [hx - 1.5, hy - 1.5], [hx + 0.5, hy - 1.5], [hx + 2.4, hy + 0.6]], 1.0, 0.3, { z }), capit);      // dua kuping engsel
    taruh(pin(hx, hy, 0.72, 4.5), capit); for (const z of [-2.2, 2.2]) taruh(kubah(hx, hy, z, 1.05, 0.45), capit); taruh(pin(kx, ky, 0.8, 3.1), capit);
  } else if (jenis === 'kotak') {      // badan cor tebal bersudut, ring pipih lebar
    taruh(batang(titikRing(13.9, 11.6, 2.9, 1.6, 2.0), { tertutup: true, langkah: 220, ruas: 32, pangkat: 3.4 }), grup); leher(11.6, 4.6, 8);
    taruh(pelat([[-4.2, 1.4], [4.2, 1.4], [6.2, -0.6], [10.2, -3.4], [11.0, -7.4], [6.6, -8.0], [4.2, -6.4], [-3.4, -6.2], [-6.2, -7.6], [-8.0, -5.4], [-6.4, -1.2]], 6.0, 1.0), capit);
    lengan = [[8.6, -5.6, 2.5, 2.5], [8.8, -10, 2.45, 2.45], [8.8, -16, 2.3, 2.35], [8.7, -21.5, 2.2, 2.3], [7.0, -26.6, 2.1, 2.2], [3.2, -28.7, 2.0, 2.1], [0, -28.9, 2.0, 2.1], [-3.4, -28.7, 2.0, 2.1], [-7.2, -26.4, 2.1, 2.2], [-8.6, -22.4, 2.0, 2.3]]; taruh(batang(lengan, { langkah: 150, ruas: 36, pangkat: 3.6, ujung: 0.3 }), capit); tebalBawah = 2.0;
    taruh(pelat([[-4.2, -3.4], [-6.6, -3.6], [-8.4, -5.2], [-11.4, -5.2], [-14.2, -4.0], [-15.0, -5.2], [-13.4, -7.6], [-10.8, -9.2], [-10.6, -13], [-10.6, -18], [-10.4, -21.3], [-8.6, -21.6], [-7.0, -21.2], [-6.9, -16], [-6.9, -11], [-6.2, -8], [-4.4, -6.4]], 3.4, 0.55), capit);
    for (const [x, y] of [[-11.2, -5.05], [-12.2, -4.75], [-13.2, -4.35], [-14.1, -4.0]]) taruh(pin(x, y - 0.28, 0.36, 2.3), capit); taruh(pin(-5.6, -5.0, 1.0, 6.0), capit); for (const z of [-2.95, 2.95]) taruh(kubah(-5.6, -5.0, z, 1.6, 0.6), capit);
  } else {      // kait standar: ring D dan capit dengan tuas samping
    const D = [[0, 0], [4, 0], [7.8, -0.05], [10.2, -0.75], [11.7, -2.5], [11.95, -4.9], [11.1, -7.7], [9.2, -10.2], [6.5, -12.3], [3.4, -13.6]], t = 13.9;
    taruh(batang([...D, [0, -t], ...D.slice(1).reverse().map(([x, y]) => [-x, y])].map(([x, y]) => [x, y, 1.3, 1.3]), { tertutup: true, langkah: 240, ruas: 24, pangkat: 2 }), grup);      // ring D
    taruh(putar([[0, 2.35], [1.9, 2.3], [2.6, 2.1], [2.85, 1.75], [2.85, 1.35], [2.6, 1.15], [0, 1.1]].map(([x, y]) => [x, y - t])), grup);      // kepala paku putar di dalam ring
    taruh(putar([[0, 0.75], [3.5, 0.75], [4.05, 0.55], [4.25, 0.1], [4.25, -2.6], [4.1, -3.0], [3.55, -3.25], [3.4, -3.5], [3.55, -3.8], [3.9, -4.0], [3.9, -4.35], [3.5, -4.8], [0, -4.9]].map(([x, y]) => [x, y - t])), grup);      // leher beralur
    dasarBarel = -t - 4.5; capit.position.y = dasarBarel * MM;
    taruh(pelat([[-3.3, 0.4], [3.3, 0.4], [3.9, -1.6], [4.6, -4.4], [5.5, -7.2], [5.9, -8.9], [4.9, -9.5], [3.1, -8.9], [0.6, -8.6], [-1.9, -9.2], [-3.7, -11.0], [-5.2, -12.4], [-6.6, -11.4], [-6.2, -8.6], [-5.1, -5.2], [-4.0, -1.8]], 4.8, 1.1), capit);      // badan
    lengan = [[-5.2, -10.2, 1.45, 1.9], [-5.6, -13.2, 1.3, 1.75], [-5.6, -16.6, 1.25, 1.65], [-4.5, -19.9, 1.25, 1.6], [-2.0, -21.9, 1.3, 1.6], [1.2, -22.0, 1.3, 1.6], [3.9, -20.4, 1.25, 1.6], [5.3, -17.8, 1.2, 1.6]]; taruh(batang(lengan, { langkah: 140, ruas: 26, pangkat: 2.5, ujung: 0.4 }), capit); tebalBawah = 1.3;
    taruh(pelat([[2.4, -6.4], [4.6, -7.2], [5.7, -9.2], [6.2, -12.2], [6.45, -15.4], [6.3, -17.1], [5.3, -17.2], [4.7, -15.6], [4.2, -12.4], [3.4, -9.8], [1.8, -8.0]], 2.7, 0.45), capit);      // pelat pembuka
    taruh(pelat([[-2.6, -3.9], [-5.0, -4.9], [-8.0, -5.9], [-10.2, -6.9], [-11.0, -8.3], [-10.4, -9.5], [-8.9, -9.7], [-6.6, -9.1], [-4.0, -8.2], [-2.2, -7.0]], 2.2, 0.5), capit);      // tuas samping
    for (const z of [1, -1]) taruh(putar([[0, -0.75], [0.85, -0.7], [1.05, 0.22], [1.35, 0.42], [1.75, 0.34], [1.95, 0.05], [1.95, -0.6], [0, -0.8]]).rotateX((z * Math.PI) / 2).translate(0, -5.6 * MM, z * 2.42 * MM), capit);      // paku keling berlubang
  }
  const c = new THREE.CatmullRomCurve3(lengan.map((q) => V(q[0], q[1])), false, 'centripetal'); let y = 0, d = 1e9; for (const p of c.getPoints(300)) if (p.y < -18 && Math.abs(p.x) < d) { d = Math.abs(p.x); y = p.y; }
  return { grup, gantung: dasarBarel + y + tebalBawah };
}

// Mata itik: kubah nikel di depan dan belakang tali. zd dan zb = permukaan tali.
export function mataItik(y, zd, zb) {
  const p = () => putar([[0, 1.65], [1.3, 1.62], [2.5, 1.42], [3.3, 1.05], [3.75, 0.6], [3.9, 0.15], [3.85, -0.15], [0, -0.2]]);
  return mergeGeometries([p().rotateX(Math.PI / 2).translate(0, y * MM, zd * MM), p().scale(1, 0.8, 1).rotateX(-Math.PI / 2).translate(0, y * MM, zb * MM)]);
}

// Stopper plastik 2 cm. Palang atas di y = 0, palang bawah di y = PALANG[jenis]. taruh(geometri, induk, gelap)
export function buatStopper(jenis, taruh) { return jenis === 'gesper' ? stopperGesper(taruh) : stopperLingkaran(taruh); }
// 4,7 cm: dua celah di tiap ujung, lingkaran putar di tengah; menipis ke kedua ujung.
function stopperLingkaran(taruh) {
  const grup = new THREE.Group(), cy = PALANG.lingkaran / 2, W = 11.7, T = 7.2, busur = (r, n) => { const a = Math.asin(W / r); return deret(a, -a, n).map((q) => [r * Math.sin(q), cy + 3.1 - r * Math.cos(q)]); };      // busur dari sisi kanan ke kiri
  for (const k of [1, -1]) {      // ujung atas dan bawah: rangka bercelah dan palang bergerigi
    const y = (v) => (k > 0 ? v : 2 * cy - v), kotak = (hw, a, b, r, kls) => kotakTumpul(hw, Math.max(y(a), y(b)), Math.min(y(a), y(b)), r, kls), tebal = (v) => 2.8 + (T - 2.8) * Math.min(1, Math.max(0, (1.6 - v) / 11.6));
    taruh(pelat(kotak(W, 1.6, -10.3, 0.9).getPoints(6).map((q) => [q.x, q.y]), T, 0.5, { lurus: true, lubang: [kotak(10.4, -1.4, -4.8, 0.4, THREE.Path), kotak(10.4, -6.9, -9.1, 0.4, THREE.Path)], tipis: (v) => tebal(y(v)) / T }), grup);
    const gigi = []; for (const x of deret(-9.6, 9.6, 24)) for (const z of [1, -1]) gigi.push(new THREE.CapsuleGeometry(0.24 * MM, 1.1 * MM, 3, 6).rotateX(-k * z * 0.19).translate(x * MM, y(-5.85) * MM, (z * (tebal(-5.85) / 2 - 0.02)) * MM)); taruh(mergeGeometries(gigi), grup);
  }
  const lubang = new THREE.Path(); lubang.absarc(0, cy, 8.25, 0, 2 * Math.PI);
  taruh(pelat([[-W, -9.8], [W, -9.8], ...busur(14, 40)], T + 0.25, 0.4, { lurus: true, lubang: [lubang], lengkung: 36 }), grup);      // bagian bercakram
  taruh(pelat([[W, 2 * cy + 9.8], ...busur(14.35, 40), [-W, 2 * cy + 9.8]], T + 0.25, 0.3, { lurus: true }), grup);      // pasangannya, celah berbentuk busur
  taruh(putar([[0, 4.0], [3.5, 3.94], [6, 3.78], [7.2, 3.6], [7.7, 3.35], [7.85, 2.9], [7.85, -2.9], [7.7, -3.35], [7.2, -3.6], [6, -3.78], [3.5, -3.94], [0, -4.0]]).rotateX(Math.PI / 2).translate(0, cy * MM, 0), grup);      // tombol cembung
  taruh(new THREE.CylinderGeometry(8.7 * MM, 8.7 * MM, 5.6 * MM, 40).rotateX(Math.PI / 2).translate(0, cy * MM, 0), grup, true); taruh(new THREE.BoxGeometry(22.6 * MM, 10 * MM, 5.6 * MM).translate(0, (cy - 6.4) * MM, 0), grup, true); taruh(new THREE.BoxGeometry((2 * W + 0.04) * MM, 11 * MM, 2.2 * MM).translate(0, (cy - 6) * MM, 0), grup, true);      // sela lingkaran, busur, dan celah samping
  return grup;
}
// Jepit samping: badan polos dengan cekungan di kiri dan kanan (kaki penjepit terlihat di dalamnya), rangka bawah bersudut bulat dengan palang bergerigi.
function stopperGesper(taruh) {
  const grup = new THREE.Group(), rata = (s) => s.getPoints(10).map((q) => [q.x, q.y]), cekung = new THREE.CatmullRomCurve3([[12.5, -10.2], [12.1, -11.6], [10.5, -13.2], [9.0, -15.4], [8.15, -18.4], [8.0, -21.4], [8.5, -24.2], [9.3, -26.2]].map(([x, y]) => V(x, y)), false, 'centripetal').getPoints(36).map((q) => [q.x, q.y]);
  const atas = (y) => 2.9 + 4.3 * Math.min(1, Math.max(0, (1.6 - y) / 8)), bawah = (y) => 3.0 + 2.6 * Math.min(1, Math.max(0, (y + 42.6) / 17));
  taruh(pelat(rata(kotakTumpul(12.5, 1.6, -7, 1.6)), 7.2, 0.55, { lurus: true, lubang: [kotakTumpul(10.6, -1.45, -4.9, 0.6, THREE.Path)], tipis: (y) => atas(y) / 7.2 }), grup);      // palang dan celah atas
  taruh(pelat([[-12.5, -5.7], [12.5, -5.7], ...cekung, ...cekung.map(([x, y]) => [-x, y]).reverse()], 8.2, 1.2, { lurus: true, rincian: 6 }), grup);      // badan depan polos
  for (const s of [1, -1]) taruh(pelat([[7.0, -11.6], [10.6, -11.4], [12.3, -12.5], [13.0, -14.6], [13.0, -17.2], [12.3, -20.2], [11.1, -23.2], [10.6, -26.4], [7.4, -26.6], [7.0, -19]].map(([x, y]) => [s * x, y]), 5.2, 1.0), grup);      // kaki penjepit
  taruh(pelat(rata(kotakTumpul(13.1, -24.9, -42.6, 3.2)), 5.6, 0.7, { lurus: true, lubang: [kotakTumpul(10.7, -27.0, -30.2, 0.7, THREE.Path), kotakTumpul(10.7, -33.4, -39.5, 1.2, THREE.Path)], tipis: (y) => bawah(y) / 5.6 }), grup);      // rangka bawah
  const gigi = []; for (const x of deret(-9.5, 9.5, 14)) for (const z of [1, -1]) gigi.push(new THREE.CapsuleGeometry(0.36 * MM, 1.9 * MM, 4, 8).rotateX(z * 0.076).translate(x * MM, -31.8 * MM, z * (bawah(-31.8) / 2 - 0.02) * MM)); taruh(mergeGeometries(gigi), grup); return grup;
}

// Cahaya studio khusus untuk logam: bidang terang dan celah gelap, supaya krom berkilau tajam, bukan abu-abu rata.
export function cahayaLogam(pmrem) {
  const s = new THREE.Scene(), mat = [], papan = (w, h, x, y, z, k) => { const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(k, k, k), side: THREE.DoubleSide }), q = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); q.position.set(x, y, z); q.lookAt(0, 0, 0); s.add(q); mat.push(q); };
  const c = Object.assign(document.createElement('canvas'), { width: 8, height: 256 }), x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 0, 256); for (const [t, w] of [[0, '#f6f7f9'], [0.3, '#d6d8dc'], [0.48, '#b4b7bc'], [0.54, '#7f8287'], [0.7, '#9b9da2'], [1, '#c4c5c7']]) g.addColorStop(t, w); x.fillStyle = g; x.fillRect(0, 0, 8, 256);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const bola = new THREE.Mesh(new THREE.SphereGeometry(12, 32, 24), new THREE.MeshBasicMaterial({ map: t, side: THREE.BackSide })); s.add(bola); mat.push(bola);
  papan(3.2, 9, -7, 2, 5, 5.5); papan(1.4, 9, 7.5, 1, 4.5, 4.2); papan(8, 3, 0, 8, 3, 5); papan(0.9, 8, -2.6, 0, 9, 0.05); papan(0.7, 8, 3.4, 0, 9, 0.05); papan(1.6, 8, 9, 0, -2, 0.06); papan(1.8, 8, -9, 0, -3, 0.06); papan(6, 5, 0, 1, -9, 3.2); papan(10, 1.2, 0, -5, 7, 1.6);
  const e = pmrem.fromScene(s, 0.012).texture; for (const q of mat) { q.geometry.dispose(); q.material.dispose(); } t.dispose(); return e;
}
