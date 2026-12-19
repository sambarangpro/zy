// gantungan.js — gantungan baju kayu ZY CLOTHES (kayu natural + kait krom + logo) untuk tampilan gantung di penampil 3D.
// Dipakai oleh kaos3d.js / pdh3d.js (versi gantung); situs tidak perlu memanggilnya sendiri.
//   const g = await buatGantungan({ tetap: { a, b, zc, capC, lengkung, lebarLengkung }, L: 19.4, g: 0.9, logo: url })
//   model.add(g)
// Bentuk lengkung atas mengikuti garis bahu model gantung (a + b·x², cm, koordinat glb), turun g cm supaya tersembunyi di dalam kain;
// hanya bagian tengah (lewat lubang leher) dan kaitnya yang terlihat. Kait selalu menghadap ke belakang.
import * as THREE from 'three';

export async function buatGantungan(opsi = {}) {
  const o = { L: 19.4, g: 1.6, tebal: 1.3, tinggi: 3.6, atasLeher: 0.6, kait: 8, rKait: 2.6, lengkung: 0, lebarLengkung: 1, logoTumpuk: true, lebarLogo: 5.6, turunLogo: 1.8, arahKait: 'belakang', logo: null, ...opsi };
  const { a, b, zc, capC } = o.tetap;
  o.lengkung = o.tetap.lengkung ?? o.lengkung; o.lebarLengkung = o.tetap.lebarLengkung ?? o.lebarLengkung;
  // lengkung: puncak kayu naik di atas kerah (seperti gantungan kayu biasa), hanya di lubang leher; bahu tetap
  const xa = Math.sqrt(Math.max(0, (capC - a + o.g) / b)) + o.lebarLengkung, w = (x) => (Math.abs(x) < xa ? (1 - (x / xa) ** 2) ** 2 : 0);
  const top = (x) => Math.min(a + b * x * x - o.g, capC) + o.lengkung * w(x), h = (x) => o.tinggi - 1.4 * Math.pow(Math.abs(x) / o.L, 1.5) + o.lengkung * w(x);

  // badan kayu: garis luar tampak depan, diekstrusi dengan tepi membulat
  const s = new THREE.Shape(), N = 64;
  for (let i = 0; i <= N; i++) { const x = -o.L + (2 * o.L * i) / N; i ? s.lineTo(x, top(x)) : s.moveTo(x, top(x)); }
  { const x = o.L, yt = top(x), yb = yt - h(x), cy = (yt + yb) / 2, r = (yt - yb) / 2; for (let k = 1; k <= 10; k++) { const t = Math.PI / 2 - (Math.PI * k) / 10; s.lineTo(x + r * Math.cos(t) * 0.9, cy + r * Math.sin(t)); } }
  for (let i = N; i >= 0; i--) { const x = -o.L + (2 * o.L * i) / N; s.lineTo(x, top(x) - h(x)); }
  { const x = -o.L, yt = top(x), yb = yt - h(x), cy = (yt + yb) / 2, r = (yt - yb) / 2; for (let k = 1; k < 10; k++) { const t = -Math.PI / 2 - (Math.PI * k) / 10; s.lineTo(x + r * Math.cos(t) * 0.9, cy + r * Math.sin(t)); } }
  const dalam = o.tebal - 0.5, geo = new THREE.ExtrudeGeometry(s, { depth: dalam, bevelEnabled: true, bevelThickness: 0.25, bevelSize: 0.25, bevelSegments: 4, curveSegments: 8, steps: 1 });
  geo.translate(0, 0, -dalam / 2); geo.computeVertexNormals();
  // serat kayu
  const kc = document.createElement('canvas'); kc.width = 1024; kc.height = 256; const kx = kc.getContext('2d'), id = kx.createImageData(1024, 256);
  const acak = (i) => { const t = Math.sin(i * 127.1) * 43758.5453; return t - Math.floor(t); };
  for (let y = 0; y < 256; y++) for (let x = 0; x < 1024; x++) {
    const u = y + 9 * Math.sin(x * 0.006 + 1.3) + 4 * Math.sin(x * 0.019 + y * 0.03);
    const ser = 0.5 + 0.5 * Math.sin(u * 0.085 + 1.7 * Math.sin(u * 0.021));
    const serat = acak(Math.floor(u * 1.7) * 3.1) * 0.10 + acak(x * 0.013 + Math.floor(u * 0.9) * 77.7) * 0.04;
    const k = Math.pow(ser, 4) * 0.30 + serat + (acak(x * 0.37 + y * 911.3) - 0.5) * 0.04, j = (y * 1024 + x) * 4;
    id.data[j] = 214 - 70 * k; id.data[j + 1] = 172 - 64 * k; id.data[j + 2] = 124 - 52 * k; id.data[j + 3] = 255;
  }
  kx.putImageData(id, 0, 0);
  const tex = new THREE.CanvasTexture(kc); tex.colorSpace = THREE.SRGBColorSpace; tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(1 / 40, 1 / 9); tex.anisotropy = 8;
  const kayu = new THREE.MeshPhysicalMaterial({ map: tex, roughness: 0.42, clearcoat: 0.55, clearcoatRoughness: 0.28 });
  const g = new THREE.Group(); g.name = 'Gantungan';
  const badan = new THREE.Mesh(geo, kayu); g.add(badan);
  // kait krom
  const krom = new THREE.MeshStandardMaterial({ color: 0xe9e9ec, metalness: 1, roughness: 0.14 });
  const topC = top(0) + 0.25, titik = [];
  for (let i = 0; i <= 8; i++) titik.push(new THREE.Vector3(0, topC - 0.4 + ((o.kait + 0.4) * i) / 8, 0));
  const arah = o.arahKait === 'samping' ? 0 : o.arahKait === 'depan' ? 1 : -1;   // lengkung kait menghadap depan/belakang (dari depan tampak lurus)
  for (let i = 1; i <= 40; i++) {
    const t = (i / 40) * (Math.PI * 1.12), u = -o.rKait + o.rKait * Math.cos(t), v = topC + o.kait + o.rKait * Math.sin(t);
    titik.push(arah === 0 ? new THREE.Vector3(u, v, 0) : new THREE.Vector3(0, v, -arah * u));
  }
  const jalur = new THREE.CatmullRomCurve3(titik); g.add(new THREE.Mesh(new THREE.TubeGeometry(jalur, 160, 0.2, 14), krom));
  const ujung = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 12), krom); ujung.position.copy(titik.at(-1)); g.add(ujung);
  const mur = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.5, 0.9, 28), krom); mur.position.set(0, topC + 0.35, 0); g.add(mur);
  // logo cetak di muka depan (terlihat lewat lubang leher)
  if (o.logo) {
    const img = await new Promise((r, j) => { const im = new Image(); im.crossOrigin = 'anonymous'; im.onload = () => r(im); im.onerror = j; im.src = o.logo; });
    const tumpuk = o.logoTumpuk, W = tumpuk ? 1000 : 1400, H = tumpuk ? 700 : 260, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, W, H);
    const sw = img.naturalWidth / 1000, sh = img.naturalHeight / 1200;      // potongan dari gambar label 1000 × 1200
    if (tumpuk) {                                                           // lambang ZY besar di atas, tulisan ZY CLOTHES di bawahnya (rata tengah)
      x.drawImage(img, 150 * sw, 170 * sh, 700 * sw, 740 * sh, 265, 12, 470, 497);
      x.drawImage(img, 130 * sw, 945 * sh, 740 * sw, 85 * sh, 30, 572, 940, 108);
    } else {
      x.drawImage(img, 150 * sw, 170 * sh, 700 * sw, 740 * sh, 10, 10, 228, 240);
      x.drawImage(img, 130 * sw, 945 * sh, 740 * sw, 85 * sh, 280, 82, 1090, 125);
    }
    const d = x.getImageData(0, 0, W, H);
    for (let i = 0; i < d.data.length; i += 4) { const l = 0.3 * d.data[i] + 0.59 * d.data[i + 1] + 0.11 * d.data[i + 2]; d.data[i + 3] = Math.max(0, Math.min(255, ((205 - l) / 140) * 255)); d.data[i] = 34; d.data[i + 1] = 24; d.data[i + 2] = 16; }
    x.putImageData(d, 0, 0);
    const lt = new THREE.CanvasTexture(c); lt.colorSpace = THREE.SRGBColorSpace; lt.anisotropy = 8;
    const lw = tumpuk ? o.lebarLogo : 6.2, lh = (lw * H) / W;
    const logo = new THREE.Mesh(new THREE.PlaneGeometry(lw, lh), new THREE.MeshStandardMaterial({ map: lt, transparent: true, roughness: 0.5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
    logo.position.set(0, o.lengkung ? top(0) - (tumpuk ? 0.45 + o.turunLogo : 1.05) - lh / 2 : top(0) - h(0) / 2, dalam / 2 + 0.25 + 0.01); g.add(logo);
  }
  g.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
  g.scale.setScalar(0.01); g.position.set(0, 0, zc / 100);
  g.userData.puncakKait = (top(0) + 0.25 + o.kait + o.rKait) / 100;      // tinggi puncak kait (m, koordinat model)
  return g;
}
