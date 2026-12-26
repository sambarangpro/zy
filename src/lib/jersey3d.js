// jersey3d.js — penampil jersey bola / futsal 3D (baju + celana pendek) untuk studio desain.
// Butuh three.js r163 ke atas (diuji dengan r187). Tidak bergantung pada React/Vue.
//
//   const jersey = await createJersey3D(document.getElementById('viewer'), { baseUrl: '/models/jersey/' });
//   jersey.setPartColor('Depan', '#d81f2a');
//   await jersey.setNeck('wangki');            // 'o', 'v', atau salah satu kerah lain di jersey.NECKS
//   jersey.setPartColor('Kerah2', '#ffffff');  // warna bagian kedua kerah (nama bagiannya: NECKS[..].kedua.nama); null = bawaan
//   await jersey.setSleeve('panjang');         // 'pendek' | 'panjang'
//   await jersey.setCut('raglan');             // 'biasa' | 'raglan'
//   await jersey.setCuff('rib');               // ujung lengan: 'biasa' | 'rib' (warna: bagian 'Manset') | 'karet'
//   jersey.setTuck(true);                      // baju dimasukkan ke celana (tampak pada tampilan 'setelan')
//   jersey.setDrawstring(false);               // tali hoodie dilepas (warna: bagian 'TaliTudung')
//   jersey.setShow('baju');                    // 'setelan' | 'baju' | 'celana'
//   jersey.clearDesign();
//   jersey.drawMotif('depan', gambar);         // motif penuh per bagian: depan, belakang, lengan, celana_kanan, celana_kiri, kerah
//   const ctx = jersey.designCtx;              // nama, nomor, logo: gambar di kanvas atlas (letak pola: jersey.info.pola)
//   ...; jersey.updateDesign();
//
//   const p = await jersey.readPattern(file);  // satu berkas SVG / PNG / JPG berisi semua potongan menurut pola cutting toko
//   await jersey.setCut(p.potongan); await jersey.setNeck(p.jenisKerah); await jersey.setSleeve('pendek');
//   jersey.clearDesign(); jersey.drawPattern(p); jersey.updateDesign();
//
// Kanvas desain = satu bidang 168 x 168 cm berisi semua pola (x ke kanan, y ke bawah, bawaan 16 px/cm). Letaknya sama untuk
// kerah O / V dan lengan pendek / panjang, jadi desain tidak perlu dipindah saat pilihan itu diganti. Hanya motif lengan yang
// digambar ulang sesudah setSleeve, karena ukuran polanya berubah.

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export const PARTS = ['Depan', 'Belakang', 'LenganKanan', 'LenganKiri', 'Manset', 'Kerah', 'Kerah2', 'TaliTudung', 'CelanaKanan', 'CelanaKiri', 'Karet', 'Tali'];
const BAJU = ['Depan', 'Belakang', 'LenganKanan', 'LenganKiri', 'Manset', 'Kerah', 'Kerah2', 'TaliTudung'];
const BAHAN_KERAH = { Kerah: ['Kerah', 'KerahKain'], Kerah2: ['Kerah2', 'Kerah2Kain', 'Kerah2Keras', 'Kerah2Gelap'] };      // rib, kain jersey, plastik (gigi ritsleting, kancing), pita ritsleting
const BAHAN_TETAP = { Logam: '#c9ccd0', Tarikan: '#eeeeec', Lubang: '#101010' };                                // kepala ritsleting, tarikannya, lubang kancing

const VIEWS = {               // arah kamera (three: depan menghadap +z, kiri pemakai = +x)
  depan: [0, 0.05, 1], belakang: [0, 0.05, -1], kiri: [1, 0.16, 0.10], kanan: [-1, 0.16, 0.10],
};

// Perpindahan sudut pandang: kamera berputar mengelilingi sumbu Y lewat jalur terpendek.
function orbitLerp(from, to, e, out = new THREE.Vector3()) {
  const rf = from.length() || 1, rt = to.length() || 1;
  const af = Math.atan2(from.x, from.z), at = Math.atan2(to.x, to.z);
  const ef = Math.asin(THREE.MathUtils.clamp(from.y / rf, -1, 1)), et = Math.asin(THREE.MathUtils.clamp(to.y / rt, -1, 1));
  let da = at - af; da -= Math.round(da / (2 * Math.PI)) * 2 * Math.PI;
  const a = af + da * e, el = THREE.MathUtils.lerp(ef, et, e), r = THREE.MathUtils.lerp(rf, rt, e);
  return out.set(Math.sin(a) * Math.cos(el) * r, Math.sin(el) * r, Math.cos(a) * Math.cos(el) * r);
}

// Belang kain yang sangat halus (dibuat di browser, tanpa file): R = belang acak, G = garis benang searah rajutan.
function buatBelang(n = 256, seed = 20261225) {
  const N = n * n; let s = seed >>> 0;
  const rnd = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
  const lapis = (nx, ny, out, w) => {
    const g = new Float32Array(nx * ny); for (let i = 0; i < g.length; i++) g[i] = rnd() - 0.5;
    for (let y = 0; y < n; y++) {
      const fy = (y / n) * ny, y0 = Math.floor(fy), ty = fy - y0, sy = ty * ty * (3 - 2 * ty), ya = (y0 % ny) * nx, yb = ((y0 + 1) % ny) * nx;
      for (let x = 0; x < n; x++) {
        const fx = (x / n) * nx, x0 = Math.floor(fx), tx = fx - x0, sx = tx * tx * (3 - 2 * tx), xa = x0 % nx, xb = (x0 + 1) % nx;
        out[y * n + x] += w * ((g[ya + xa] * (1 - sx) + g[ya + xb] * sx) * (1 - sy) + (g[yb + xa] * (1 - sx) + g[yb + xb] * sx) * sy);
      }
    }
  };
  const a = new Float32Array(N), b = new Float32Array(N);
  for (const [k, w] of [[6, 0.35], [12, 0.8], [24, 1.0], [48, 1.0], [96, 0.8]]) lapis(k, k, a, w);
  for (const [kx, ky, w] of [[64, 4, 0.8], [128, 8, 1.0]]) lapis(kx, ky, b, w);
  const px = new Uint8Array(N * 4);
  const norm = (v) => { let m = 0, q = 0; for (let i = 0; i < N; i++) m += v[i]; m /= N; for (let i = 0; i < N; i++) { v[i] -= m; q += v[i] * v[i]; } q = Math.sqrt(q / N) || 1; for (let i = 0; i < N; i++) v[i] /= q; };
  norm(a); norm(b);
  for (let i = 0; i < N; i++) { px[i * 4] = Math.max(0, Math.min(255, 127.5 + a[i] * 40)); px[i * 4 + 1] = Math.max(0, Math.min(255, 127.5 + b[i] * 40)); px[i * 4 + 3] = 255; }
  const t = new THREE.DataTexture(px, n, n, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.NoColorSpace; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}

// Satu program shader untuk semua kain (luar, dalam, kerah, karet, tali); bedanya hanya nilai uniform. Tanpa hash sin() dan
// tanpa turunan (dFdx) di dalam cabang, supaya tampil benar di GPU iPad.
function pasangShader(shader, u) {
  Object.assign(shader.uniforms, u);
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>
uniform sampler2D uDesain; uniform float uDesainOn; uniform vec4 uDesainUv;
uniform sampler2D uKain; uniform float uUlang; uniform vec2 uKainKuat; uniform float uPori;
uniform sampler2D uBelang; uniform vec2 uBelangUlang; uniform float uBelangKuat;
uniform float uAO; uniform float uAOLangsung; uniform float uSetel;
uniform vec3 uBahuA; uniform vec3 uBahuB; uniform float uTengah; uniform float uBahuKilap;
float jTinta = 0.0; float jBahu = 0.0; vec3 jWarnaBahu = vec3( 1.0 ); vec4 jKain = vec4( 0.5, 0.5, 0.0, 1.0 );`)
    .replace('#include <map_fragment>', `
	jKain = texture2D( uKain, vNormalMapUv * uUlang );
	jBahu = 1.0 - smoothstep( 0.42, 0.94, texture2D( normalMap, vNormalMapUv ).b );      // raglan: bahu di pola badan memakai warna lengan (kanal biru peta jahitan)
	jWarnaBahu = mix( uBahuA, uBahuB, step( uTengah, vNormalMapUv.x ) );
	diffuseColor.rgb = mix( diffuseColor.rgb, jWarnaBahu, jBahu );
	{
		vec4 dz = texture2D( uDesain, vNormalMapUv * uDesainUv.xy + uDesainUv.zw );                 // alfa sudah dikalikan (premultiplied): tepi logo bersih
		jTinta = dz.a * uDesainOn;
		vec3 dc = clamp( dz.rgb / max( dz.a, 0.004 ), 0.0, 1.0 );
		dc = mix( dc / 12.92, pow( ( dc + 0.055 ) / 1.055, vec3( 2.4 ) ), step( vec3( 0.04045 ), dc ) );
		diffuseColor.rgb = mix( diffuseColor.rgb, dc, jTinta );
		vec4 g1 = texture2D( uBelang, vNormalMapUv * uBelangUlang.x ), g2 = texture2D( uBelang, vNormalMapUv * uBelangUlang.y + vec2( 0.37, 0.61 ) );
		diffuseColor.rgb = diffuseColor.rgb * 0.985 + 0.015;          // kain hitam pun memantulkan sedikit cahaya
		diffuseColor.rgb *= 1.0 + uBelangKuat * ( ( g1.r - 0.5 ) * 0.20 + ( g1.g - 0.5 ) * 0.10 + ( g2.r - 0.5 ) * 0.10 );
		diffuseColor.rgb *= 1.0 - uPori * jKain.b;                    // pori jarum kain jersey
	}`)
    .replace('#include <color_fragment>', '')
    .replace('#include <normal_fragment_maps>', `
#if defined( USE_NORMALMAP_TANGENTSPACE )
	vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;
	mapN.z = sqrt( max( 0.0, 1.0 - dot( mapN.xy, mapN.xy ) ) );
	mapN.xy *= normalScale;
	mapN.xy += ( jKain.xy * 2.0 - 1.0 ) * uKainKuat;
	normal = normalize( tbn * normalize( mapN ) );
#endif`)
    .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n\tmaterial.specularF90 = min( material.specularF90, 0.06 );      // kain tidak memantul putih di sudut sangat miring (tepi lengan dan badan)\n#ifdef USE_SHEEN\n\tmaterial.sheenColor = mix( material.sheenColor, ( jWarnaBahu * 0.5 + 0.5 ) * uBahuKilap, jBahu );\n#endif')
    .replace('#include <aomap_fragment>', `#include <aomap_fragment>
#if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA )
	float jAO = mix( 1.0, mix( vColor.r, vColor.g, uSetel ), uAO );
	float jAOl = mix( 1.0, jAO, uAOLangsung );
	reflectedLight.indirectDiffuse *= jAO; reflectedLight.indirectSpecular *= jAO;
	reflectedLight.directDiffuse *= jAOl; reflectedLight.directSpecular *= jAOl;
	#ifdef USE_SHEEN
		sheenSpecularIndirect *= jAO; sheenSpecularDirect *= jAOl;
	#endif
#endif`);
}

export async function createJersey3D(container, options = {}) {
  const o = {
    baseUrl: './',
    draco: true,                         // pakai file *_draco.glb (jauh lebih kecil); butuh dekoder Draco
    dracoDecoderPath: 'https://www.gstatic.com/draco/versioned/decoders/1.5.7/',
    quality: 'auto',                     // 'auto' | '2k' | '4k'
    pxPerCm: 16,                         // resolusi kanvas desain: 16 px/cm = 2688 x 2688 px
    neck: 'o', sleeve: 'pendek', cut: 'biasa', cuff: 'biasa', show: 'setelan',
    tuck: false, drawstring: true,       // baju dimasukkan ke celana; tali hoodie terpasang
    shadows: 'auto',
    colors: {},                          // { Depan: '#ffffff', ... }
    fabricStrength: 1,                   // 0..1.5: tegasnya pori kain jersey dari dekat
    aoStrength: 0.9,
    ...options,
  };
  const coarse = matchMedia('(pointer: coarse)').matches;
  const hi = o.quality === '4k' || (o.quality === 'auto' && !coarse);
  const shadows = o.shadows === 'auto' ? !coarse : !!o.shadows;
  const base = new URL(o.baseUrl, location.href), url = (p) => new URL(p, base).href;

  // --- semua berkas awal diminta sekaligus ---
  const loader = new GLTFLoader();
  let draco = null;
  if (o.draco) { draco = new DRACOLoader(); draco.setDecoderPath(o.dracoDecoderPath); draco.preload(); loader.setDRACOLoader(draco); }
  const POLOS = ['dasar', 'kerah_v', 'lengan_panjang'];               // kerah pilihan lain hanya tersedia sebagai Draco: dekodernya disiapkan saat pertama dipakai
  const pakaiDraco = () => { if (!draco) { draco = new DRACOLoader(); draco.setDecoderPath(o.dracoDecoderPath); loader.setDRACOLoader(draco); } };
  const muat = {}, ambilModel = (k) => { const d = o.draco || !POLOS.includes(k); if (d) pakaiDraco(); return (muat[k] ??= loader.loadAsync(url(`jersey${k === 'dasar' ? '' : '_' + k}${d ? '_draco' : ''}.glb`)).catch((e) => { delete muat[k]; throw e; })); };
  const pInfo = fetch(url('jersey.json')).then((r) => { if (!r.ok) throw new Error('jersey3d: jersey.json tidak ditemukan'); return r.json(); });
  ambilModel('dasar'); if (o.neck !== 'o') ambilModel('kerah_' + o.neck).catch(() => {}); if (o.sleeve === 'panjang' || (o.cuff && o.cuff !== 'biasa')) ambilModel(`lengan_${o.sleeve === 'panjang' ? 'panjang' : 'pendek'}${o.cuff && o.cuff !== 'biasa' ? '_' + o.cuff : ''}`).catch(() => {});
  const info = await pInfo, S = info.atlas.sisi_cm;
  const NECKS = info.kerah, SLEEVES = info.lengan, CUTS = info.potongan, CUFFS = info.ujung_lengan, SHOWS = info.tampil;
  const ada = (l, id) => l.some((p) => p.id === id), K = Object.fromEntries(NECKS.map((p) => [p.id, { ganti: [], ...p, dasar: p.dasar || p.id, baru: !!p.dasar }]));      // dasar: badan O atau V yang dipakai kerah itu; ganti: bagian badan yang ikut diganti
  let kerah = ada(NECKS, o.neck) ? o.neck : 'o', lengan = ada(SLEEVES, o.sleeve) ? o.sleeve : 'pendek', potong = ada(CUTS, o.cut) ? o.cut : 'biasa', ujung = ada(CUFFS, o.cuff) ? o.cuff : 'biasa', tampil = ada(SHOWS, o.show) ? o.show : 'setelan', masuk = !!o.tuck, taliAda = o.drawstring !== false;
  const modelLengan = (l = lengan, u = ujung) => `lengan_${l}${u === 'biasa' ? '' : '_' + u}`;

  // --- tekstur: diminta sebelum renderer dibuat, supaya mengunduhnya bersamaan ---
  const tl = new THREE.TextureLoader(); let maxAniso = 1;
  const loadTex = async (p, ulang) => {
    const t = await tl.loadAsync(url(p)); t.flipY = false; t.colorSpace = THREE.NoColorSpace; t.anisotropy = maxAniso;
    if (ulang) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  };
  const jahitanUrl = (p = potong, k = kerah, l = lengan) => info.tekstur[p === 'raglan' ? 'jahitan_raglan' : 'jahitan'][`${K[k].dasar}_${l}`][hi ? '4k' : '2k'];
  const bukaGambar = (src) => new Promise((ok, gagal) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => ok(i); i.onerror = () => gagal(new Error('jersey3d: gagal memuat ' + src)); i.src = src; });
  /** Peta jahitan untuk satu pilihan. Kerah baru: garis leher di peta O / V ditimpa potongan kecil berisi garis leher kerah itu. */
  async function muatJahitan(p = potong, k = kerah, l = lengan) {
    const t = K[k].tambal, [tx, g] = await Promise.all([loadTex(jahitanUrl(p, k, l)), t ? bukaGambar(url(t.gambar)) : null]); if (!g) return tx;
    const im = tx.image, c = document.createElement('canvas'), x = c.getContext('2d'), f = im.width / 4096; c.width = im.width; c.height = im.height; x.drawImage(im, 0, 0); x.imageSmoothingQuality = 'high';
    for (const [sx, sy, w, h, dx, dy] of t[p]) x.drawImage(g, sx, sy, w, h, dx * f, dy * f, w * f, h * f);
    tx.dispose(); const q = new THREE.CanvasTexture(c); q.flipY = false; q.colorSpace = THREE.NoColorSpace; q.anisotropy = maxAniso; return q;
  }
  let pola = null, pPola = null;                    // pola cutting toko: hanya diunduh saat dipakai
  const muatPola = () => (pPola ??= fetch(url(info.pola_toko)).then((r) => { if (!r.ok) throw new Error('jersey3d: pola_toko.json tidak ditemukan'); return r.json(); }).then((d) => (pola = d)).catch((e) => { pPola = null; throw e; }));
  const janji = [muatJahitan(), loadTex(info.tekstur.kain, true), loadTex(info.tekstur.rib, true), loadTex(info.tekstur.dalam, true)];
  const pMask = new Promise((res) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => res(i); i.onerror = () => res(null); i.src = url(info.tekstur.masker_pola); });
  await null;      // giliran sebentar: unduhannya mulai sebelum renderer dibuat (pembuatannya menahan halaman sekitar 1 detik)

  // --- renderer, scene, kamera ---
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, hi ? 2 : 1.5));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping ?? THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.88;
  renderer.shadowMap.enabled = shadows; renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.domElement.style.cssText = 'display:block;width:100%;height:100%;touch-action:none';
  container.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.38;
  const camera = new THREE.PerspectiveCamera(28, 1, 0.02, 20);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true; controls.dampingFactor = 0.08; controls.enablePan = true; controls.screenSpacePanning = true;      // geser kanvas: klik kanan atau Shift + seret, dua jari di HP
  controls.minDistance = 0.14; controls.maxDistance = 4;
  controls.minPolarAngle = 0.25; controls.maxPolarAngle = Math.PI - 0.35;

  // Lampu ikut arah kamera (seperti studio foto produk): sisi mana pun yang dilihat tetap terang.
  scene.add(camera);
  const rig = new THREE.Object3D(); scene.add(rig);
  const key = new THREE.DirectionalLight(0xffffff, 2.5); key.position.set(-0.85, 0.8, 1.0).normalize().multiplyScalar(4);
  const rim = new THREE.DirectionalLight(0xffffff, 0.8); rim.position.set(1.4, 0.9, -3.2);
  const target = new THREE.Object3D(); scene.add(target);
  key.target = target; rim.target = target; rig.add(key, rim);
  if (shadows) {
    key.castShadow = true; key.shadow.mapSize.set(2048, 2048);
    Object.assign(key.shadow.camera, { left: -0.68, right: 0.68, top: 0.68, bottom: -0.68, near: 0.5, far: 8 });
    key.shadow.bias = -0.0004; key.shadow.normalBias = 0.012; key.shadow.radius = 3;
  }

  maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const designCanvas = document.createElement('canvas'), pxPerCm = o.pxPerCm;
  designCanvas.width = designCanvas.height = Math.round(pxPerCm * S);
  const designCtx = designCanvas.getContext('2d');
  const designTex = new THREE.CanvasTexture(designCanvas);
  const KC = info.kanvas_kerah, kerahCanvas = Object.assign(document.createElement('canvas'), { width: Math.round(KC.w_cm * pxPerCm), height: Math.round(KC.h_cm * pxPerCm) }), kerahCtx = kerahCanvas.getContext('2d'), kerahTex = new THREE.CanvasTexture(kerahCanvas);      // kerah berdaun, kerah berdiri, dan tudung: di luar bidang pola badan
  for (const t of [designTex, kerahTex]) { t.flipY = false; t.colorSpace = THREE.NoColorSpace; t.premultiplyAlpha = true; t.anisotropy = maxAniso; }   // sRGB diurai di shader

  let [jahitan, kainTex, ribTex, dalamTex] = await Promise.all(janji);
  for (const t of [jahitan, kainTex, ribTex, dalamTex]) t.anisotropy = maxAniso;
  const belangTex = buatBelang(256), ulang = S / info.tekstur.tile_cm, k = o.fabricStrength;
  const bersama = {
    uDesain: { value: designTex }, uUlang: { value: ulang }, uBelang: { value: belangTex }, uBelangUlang: { value: new THREE.Vector2(S / 9, S / 41) },
    uBelangKuat: { value: 0.55 }, uAO: { value: o.aoStrength }, uAOLangsung: { value: 0.45 }, uSetel: { value: tampil === 'setelan' ? 1 : 0 },
  };
  const uKainKuat = { value: new THREE.Vector2(0.55 * k, -0.55 * k) }, uPori = { value: 0.30 * k }, uDesainOn = { value: 1 }, NOL = { value: 0 }, SEMUA = { value: new THREE.Vector4(1, 1, 0, 0) }, uKerah = {};      // uKerah: kanvas desain tiap bahan kerah, diatur pasangCetak()
  for (const b of ['Kerah', 'KerahKain', 'Kerah2', 'Kerah2Kain']) uKerah[b] = { uDesain: { value: designTex }, uDesainOn: { value: 0 }, uDesainUv: { value: new THREE.Vector4(1, 1, 0, 0) } };
  function pasangCetak() {
    const c = K[kerah].cetak, di = c?.kanvas === 'kerah';
    for (const [b, u] of Object.entries(uKerah)) { u.uDesain.value = di ? kerahTex : designTex; u.uDesainOn.value = c?.bahan.includes(b) ? uDesainOn.value : 0; if (di) u.uDesainUv.value.set(S / KC.w_cm, S / KC.h_cm, -KC.x_cm / KC.w_cm, -KC.y_cm / KC.h_cm); else u.uDesainUv.value.set(1, 1, 0, 0); }
  }

  // --- material: satu program, nilai uniform berbeda per bagian ---
  const mats = {}, warnaBahu = { kanan: { luar: { value: new THREE.Color(1, 1, 1) }, dalam: { value: new THREE.Color(1, 1, 1) } }, kiri: { luar: { value: new THREE.Color(1, 1, 1) }, dalam: { value: new THREE.Color(1, 1, 1) } } };
  function buatMat(part, dalam) {
    const tali = part === 'Tali' || part === 'TaliTudung', rib = part === 'Kerah' || part === 'Kerah2' || part === 'Manset' || tali, keras = part === 'Kerah2Keras' || part in BAHAN_TETAP, polos = tali || part === 'Manset' || part === 'Kerah2Gelap' || keras, m = new THREE.MeshPhysicalMaterial({
      color: 0xffffff, roughness: keras ? 0.38 : dalam ? 0.85 : rib ? 0.8 : 0.62, metalness: part === 'Logam' ? 0.85 : 0, specularIntensity: dalam || rib ? 0.2 : 0.42,     // poliester: kilap satin tipis
      sheen: keras ? 0.01 : 0.6, sheenRoughness: 0.6, sheenColor: new THREE.Color(0.2, 0.2, 0.2), vertexColors: true, normalMap: jahitan, normalScale: new THREE.Vector2(1, -1),
    });
    if (dalam || rib || keras) m.normalScale.set(0, 0);
    m.name = `${part}_${dalam ? 'Dalam' : 'Luar'}`;
    const u = { ...bersama, uKain: { value: dalam ? dalamTex : rib ? ribTex : kainTex }, uKainKuat: keras ? { value: new THREE.Vector2(0, 0) } : dalam || rib ? { value: new THREE.Vector2(0.7, -0.7) } : uKainKuat, uPori: dalam || rib || keras ? NOL : uPori, uDesainOn: dalam || polos ? NOL : uDesainOn, uDesainUv: SEMUA, ...(dalam ? {} : uKerah[part]) };
    const sisi = dalam ? 'dalam' : 'luar', blk = part === 'Belakang';      // pola belakang dilihat dari luar: kiri pemakai ada di kiri gambar
    Object.assign(u, { uBahuA: warnaBahu[blk ? 'kiri' : 'kanan'][sisi], uBahuB: warnaBahu[blk ? 'kanan' : 'kiri'][sisi], uTengah: { value: (info.pola[blk ? 'belakang' : 'depan'].garis_tengah_x_cm) / S }, uBahuKilap: { value: 0.6 * (dalam ? 0.21 : 0.3) } });
    m.onBeforeCompile = (sh) => pasangShader(sh, u);
    m.customProgramCacheKey = () => 'jersey-3';
    return m;
  }
  for (const p of [...PARTS, 'KerahKain', 'Kerah2Kain', 'Kerah2Keras', 'Kerah2Gelap', ...Object.keys(BAHAN_TETAP)]) mats[p] = { luar: buatMat(p, false), dalam: buatMat(p, true) };
  for (const [p, w] of Object.entries(BAHAN_TETAP)) mats[p].luar.color.set(w);

  // --- model ---
  const model = new THREE.Group(); scene.add(model);
  const potongan = {}, meshes = [];                 // potongan: badan, depan_o, depan_v, lengan_pendek, lengan_panjang, celana
  // Draco membulatkan titik tiap bagian sendiri-sendiri (selisih sampai 0,05 mm): titik di sambungan disatukan lagi supaya tidak ada celah rambut.
  const sel = new Int32Array(1 << 20); let kenal = new Float32Array(0), nKenal = 0;      // tabel sel 0,5 mm -> titik yang sudah dikenal
  function rapatkan(a) {
    const H = 2000, M = sel.length - 1, b = new Float32Array(nKenal + a.length); b.set(kenal.subarray(0, nKenal)); kenal = b;
    const no = (p, q, r) => (Math.imul(p, 73856093) ^ Math.imul(q, 19349663) ^ Math.imul(r, 83492791)) & M, tepi = (f) => (f < 0.13 ? -1 : f > 0.87 ? 1 : 0);
    for (let i = 0; i < a.length; i += 3) {
      const x = a[i] * H, y = a[i + 1] * H, z = a[i + 2] * H, X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z); let s = no(X, Y, Z), t;
      while ((t = sel[s]) && Math.abs(b[t - 1] - a[i]) + Math.abs(b[t] - a[i + 1]) + Math.abs(b[t + 1] - a[i + 2]) > 1.2e-4) s = (s + 1) & M;
      if (t) { a[i] = b[t - 1]; a[i + 1] = b[t]; a[i + 2] = b[t + 1]; continue; }
      b[nKenal] = a[i]; b[nKenal + 1] = a[i + 1]; b[nKenal + 2] = a[i + 2]; const p = tepi(x - X), q = tepi(y - Y), r = tepi(z - Z);
      for (let m = 0; m < 8; m++) { if ((m & 1 && !p) || (m & 2 && !q) || (m & 4 && !r)) continue; s = no(X + (m & 1 ? p : 0), Y + (m & 2 ? q : 0), Z + (m & 4 ? r : 0)); while (sel[s]) s = (s + 1) & M; sel[s] = nKenal + 1; }
      nKenal += 3;
    }
  }
  async function pasangModel(k) {
    const root = (await ambilModel(k)).scene;
    if (root.userData.terpasang) return; root.userData.terpasang = true;
    if (k.startsWith('kerah_') && k !== 'kerah_v') {                    // kerah pilihan: simpul kerah, dan depan / badan bila garis lehernya berubah
      root.traverse((c) => {
        if (!c.isMesh) return;
        const [part, sisi] = c.material.name.split('_'), tali = /^tali/.test(c.name) || c.parent.name === 'tali', badan = part === 'Depan' || part === 'Belakang';
        c.material.dispose(); c.material = sisi === 'Dalam' ? mats[part].dalam : mats[part].luar;
        if (badan && sisi !== 'Dalam') rapatkan(c.geometry.attributes.position.array);
        c.userData = { tali, part: badan ? part : tali ? 'TaliTudung' : part.startsWith('Kerah2') ? 'Kerah2' : 'Kerah', outer: sisi !== 'Dalam', potongan: k }; c.castShadow = c.receiveShadow = shadows; meshes.push(c);
      });
      root.visible = false; potongan[k] = root; model.add(root); return;
    }
    for (const nm of ['badan', 'depan_o', 'depan_v', ...SLEEVES.flatMap((a) => CUFFS.map((b) => modelLengan(a.id, b.id))), 'celana']) {
      const ob = root.getObjectByName(nm); if (!ob) continue;
      ob.traverse((c) => {
        if (!c.isMesh) return;
        let [part, sisi] = (c.material.name || '').split('_'); const pita = part === 'Pita'; if (pita) part = 'Kerah';
        c.material.dispose(); c.material = sisi === 'Dalam' ? mats[part].dalam : mats[part].luar;
        if (sisi !== 'Dalam') rapatkan(c.geometry.attributes.position.array); c.userData = { part, outer: sisi !== 'Dalam', potongan: nm, pita }; c.castShadow = c.receiveShadow = shadows; meshes.push(c);
      });
      potongan[nm] = ob; model.add(ob);
    }
  }
  const pasangKerah = (id) => Promise.all([id !== 'o' ? pasangModel('kerah_' + id) : 0, K[id].dasar === 'v' && !K[id].ganti.includes('Depan') ? pasangModel('kerah_v') : 0]);
  await Promise.all([pasangModel('dasar'), pasangKerah(kerah), modelLengan() !== 'lengan_pendek' ? pasangModel(modelLengan()) : 0]);
  const kotak = (...n) => { const b = new THREE.Box3(); for (const q of n) if (potongan[q]) b.union(new THREE.Box3().setFromObject(potongan[q])); return b; };
  const kotakSemua = kotak('badan', 'depan_o', 'lengan_pendek', 'celana'), pusat = kotakSemua.getCenter(new THREE.Vector3());
  model.position.sub(pusat); model.updateMatrixWorld(true);
  // --- baju dimasukkan ke celana: kain di bawah dada turun, menggembung sedikit di atas pinggang, lalu masuk ke dalam karet. Titik jaringnya sendiri yang dipindah, jadi pick() dan bayangan ikut benar ---
  let petaMasuk = null;
  function buatPetaMasuk() {
    const n = 180, jr = new Float32Array(n).fill(9), tg = new Float32Array(n).fill(-9), P = meshes.filter((m) => m.userData.part === 'Karet' && !m.userData.outer).map((m) => m.geometry.attributes.position); let a = 9, b = -9;
    for (const p of P) for (let i = 0; i < p.count; i++) { a = Math.min(a, p.getZ(i)); b = Math.max(b, p.getZ(i)); }
    const zc = (a + b) / 2; for (const p of P) for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i) - zc, k = Math.floor((Math.atan2(x, z) / (2 * Math.PI) + 0.5) * n) % n; jr[k] = Math.min(jr[k], Math.hypot(x, z)); tg[k] = Math.max(tg[k], p.getY(i)); }      // jari-jari dalam dan tinggi tepi atas karet per 2 derajat (depan lebih rendah dari belakang)
    for (let k = 0; k < 2 * n; k++) if (jr[k % n] > 8) { jr[k % n] = jr[(k + n - 1) % n]; tg[k % n] = tg[(k + n - 1) % n]; }
    const rata = (v) => v.map((_, k) => { let q = 0; for (let e = -3; e <= 3; e++) q += v[(k + e + n) % n]; return q / 7; }), jari = rata(jr), tepi = rata(tg), halus = (t) => { t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); };
    const Y1 = Math.max(...tepi) + 0.20, T = 0.040, Lq = 0.056, sin = Math.sin;
    return (x, y, z, q) => {                       // -> letak baru di q, hasil: dalamnya lekukan (untuk bayangan)
      const s = Y1 - y; if (s <= 0) { q[0] = x; q[1] = y; q[2] = z; return 0; }
      const dz = z - zc, r = Math.hypot(x, dz), f = Math.atan2(x, dz), u = (f / (2 * Math.PI) + 0.5) * n - 0.5, i = Math.floor(u), i0 = (i + n) % n, i1 = (i + 1) % n, w = u - i, R = jari[i0] * (1 - w) + jari[i1] * w - 0.0012, atas = tepi[i0] * (1 - w) + tepi[i1] * w;
      const g = (0.46 * sin(25 * f + 1.1 + 5 * s + 0.8 * sin(2 * f)) + 0.36 * sin(16 * f + 4.0 - 4 * s + 0.9 * sin(3 * f + 1)) + 0.30 * sin(9 * f + 2.2)) * (0.8 + 0.2 * sin(4 * f + 0.5)), yb = atas - 0.0025 + 0.0035 * sin(3 * f + 1.3) + 0.0040 * g, A = Y1 - yb - T, m = halus(s / A);
      const rl = r + (R + 0.024 + 0.004 * sin(2 * f + 0.6) - r) * 0.72 * halus(s / A) + 0.0062 * g * halus((s - 0.05) / A);      // menyempit ke pinggang, kerutnya makin dalam ke bawah
      let rr = rl, yy = y, p = 0;
      if (s > A) { p = Math.min(1, (s - A) / Lq) * Math.PI / 2; rr = R + (rl - R) * Math.cos(p) ** 0.85; yy = yb + T * (1 - sin(p)) - Math.min(Math.max(0, s - A - Lq), 0.03); }
      q[0] = rr * sin(f); q[1] = yy; q[2] = zc + rr * Math.cos(f); return 0.5 * sin(p) ** 2 + 0.12 * Math.max(0, -g) * m;
    };
  }
  function lipatMasuk(m, on) {
    const G = m.geometry, d = (m.userData.lipat ??= { on: false }); if (d.on === on) return; d.on = on;
    const { position: P, normal: N, color: C } = G.attributes; d.asal ??= { p: P.array.slice(), n: N.array.slice(), c: C.array.slice() };
    P.array.set(d.asal.p); N.array.set(d.asal.n); C.array.set(d.asal.c); P.needsUpdate = N.needsUpdate = C.needsUpdate = true;
    if (on) {
      petaMasuk ??= buatPetaMasuk(); const f = petaMasuk, q = [0, 0, 0], a = [0, 0, 0], b = [0, 0, 0], e = 3e-4, beda = (x, y, z, u, v, w) => { f(x + u * e, y + v * e, z + w * e, a); f(x - u * e, y - v * e, z - w * e, b); return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; };
      for (let i = 0; i < P.count; i++) {
        const x = P.getX(i), y = P.getY(i), z = P.getZ(i), dalam = f(x, y, z, q); if (q[0] === x && q[1] === y && q[2] === z) continue;
        const nx = N.getX(i), ny = N.getY(i), nz = N.getZ(i); let tx = ny, ty = -nx, tz = 0, l = Math.hypot(tx, ty); if (l < 0.2) { tx = 0; ty = nz; tz = -ny; l = Math.hypot(ty, tz); } tx /= l; ty /= l; tz /= l;
        const sx = ny * tz - nz * ty, sy = nz * tx - nx * tz, sz = nx * ty - ny * tx, A = beda(x, y, z, tx, ty, tz), B = beda(x, y, z, sx, sy, sz), cx = A[1] * B[2] - A[2] * B[1], cy = A[2] * B[0] - A[0] * B[2], cz = A[0] * B[1] - A[1] * B[0], L = Math.hypot(cx, cy, cz);
        P.setXYZ(i, q[0], q[1], q[2]); if (L > 1e-12) N.setXYZ(i, cx / L, cy / L, cz / L); C.setX(i, C.getX(i) * (1 - dalam)); C.setY(i, C.getY(i) * (1 - dalam));
      }
    }
    G.computeBoundingBox(); G.computeBoundingSphere();
  }
  function terapkan() {
    const baju = tampil !== 'celana', q = K[kerah], set = (n, on) => { if (potongan[n]) potongan[n].visible = on; };
    set('badan', baju && !q.ganti.includes('Belakang')); for (const d of ['o', 'v']) set('depan_' + d, baju && q.dasar === d && !q.ganti.includes('Depan')); for (const p of NECKS) if (K[p.id].baru) set('kerah_' + p.id, baju && p.id === kerah);
    for (const m of meshes) { const { part, pita, outer, potongan: n } = m.userData; if (pita) { const w = mats[q.pita || 'Kerah']; m.material = outer ? w.luar : w.dalam; } else if (part === 'Kerah' && n.startsWith('depan_')) m.visible = !q.baru; if (m.userData.tali) m.visible = taliAda; if ((part === 'Depan' || part === 'Belakang') && potongan[n].visible) lipatMasuk(m, masuk && tampil === 'setelan'); }
    for (const a of SLEEVES) for (const b of CUFFS) set(modelLengan(a.id, b.id), baju && a.id === lengan && b.id === ujung); set('celana', tampil !== 'baju');
    bersama.uSetel.value = tampil === 'setelan' && !masuk ? 1 : 0; pasangCetak();      // bayangan baju di celana hanya bila bajunya di luar
  }
  terapkan();

  // --- bingkai kamera ---
  let ukuran = new THREE.Vector3(), viewAnim = null, dirty = true, siap = false;
  const requestRender = () => { dirty = true; }, panMin = new THREE.Vector3(), panLim = new THREE.Vector3(), batas = new THREE.Vector3();      // titik pusat pandangan tidak bisa keluar dari jersey yang tampil
  function ukur() { const b = kotak(...Object.keys(potongan).filter((n) => potongan[n].visible)); aturBayangan(b.max.y); panMin.copy(b.min); panLim.copy(b.max); b.getSize(ukuran); return b.getCenter(new THREE.Vector3()); }
  function aturBayangan(puncak) { const r = Math.max(0.68, puncak + 0.03), c = key.shadow.camera; if (!shadows || Math.abs(c.top - r) < 1e-3) return; Object.assign(c, { left: -r, right: r, top: r, bottom: -r }); c.updateProjectionMatrix(); }      // tudung hoodie lebih tinggi dari bidang bayangan biasa
  const fitDist = () => Math.max(ukuran.y * 1.24, (ukuran.x * 1.14) / camera.aspect) / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) + ukuran.z * 0.35;
  function resize() {
    const w = container.clientWidth || 1, h = container.clientHeight || 1;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); requestRender();
  }
  const ro = new ResizeObserver(resize); ro.observe(container); resize();
  controls.target.copy(ukur());
  const arah = (nm) => new THREE.Vector3(...(VIEWS[nm] || VIEWS.depan)).normalize();
  function setViewNow(nm) { viewAnim = null; controls.target.copy(ukur()); camera.position.copy(controls.target).addScaledVector(arah(nm), fitDist()); controls.update(); requestRender(); }
  setViewNow('depan');
  controls.addEventListener('change', requestRender);
  renderer.setAnimationLoop((t) => {
    if (!siap) return;
    if (viewAnim) viewAnim(t); else { batas.copy(controls.target).clamp(panMin, panLim).sub(controls.target); controls.target.add(batas); camera.position.add(batas); }      // kamera ikut, supaya di batas geseran jersey berhenti dan tidak berputar
    const moved = controls.update();
    if (dirty || moved || viewAnim) { gambarLayar(); dirty = false; }
  });
  function gambarLayar() {                  // cahaya ruangan ikut berputar bersama kamera: depan, samping, dan belakang sama terangnya
    rig.quaternion.copy(camera.quaternion); const d = camera.position.clone().sub(controls.target); scene.environmentRotation.set(0, Math.atan2(d.x, d.z), 0);
    renderer.render(scene, camera);
  }
  function gerak(keArah, keTarget, ms) {
    const tg0 = controls.target.clone(), from = camera.position.clone().sub(tg0), to = keArah.clone().setLength(fitDist()), p = new THREE.Vector3(); let t0 = null;
    viewAnim = (t) => {
      t0 ??= t; const q = Math.min(1, (t - t0) / Math.max(1, ms)), e = q < 0.5 ? 2 * q * q : 1 - (-2 * q + 2) ** 2 / 2;
      controls.target.lerpVectors(tg0, keTarget, e); orbitLerp(from, to, e, p); camera.position.copy(controls.target).add(p);
      if (q >= 1) viewAnim = null;
    };
  }
  function setView(nm, ms = 650) { gerak(arah(nm), ukur(), ms); }

  // --- warna ---
  const colors = {}, PUTIH = new THREE.Color(1, 1, 1); let kerah2 = o.colors.Kerah2 ?? null;      // null: warna kedua mengikuti bawaan kerahnya (warna tetap, atau nama bagian yang diikuti)
  const warnaKerah2 = () => { const b = kerah2 ?? K[kerah].kedua?.bawaan ?? '#ffffff'; return colors[b] ?? b; };
  function setPartColor(part, hex) {
    if (!(part in mats) || !PARTS.includes(part)) return;
    if (part === 'Kerah2') { kerah2 = hex ?? null; hex = warnaKerah2(); }
    for (const b of BAHAN_KERAH[part] || [part]) warnai(b, hex);
    colors[part] = hex; if (part !== 'Kerah2' && kerah2 === null && K[kerah].kedua?.bawaan === part) setPartColor('Kerah2', null);
    requestRender();
  }
  function warnai(part, hex) {
    const m = mats[part];
    m.luar.color.set(hex); if (part === 'Kerah2Gelap') m.luar.color.multiplyScalar(0.4); m.dalam.color.set(hex).multiplyScalar(0.86);
    if (part.startsWith('Lengan')) { const w = warnaBahu[part === 'LenganKiri' ? 'kiri' : 'kanan']; w.luar.value.copy(m.luar.color); w.dalam.value.copy(m.dalam.color); }
    const kilap = m.luar.color.clone().lerp(PUTIH, 0.5).multiplyScalar(0.3); m.luar.sheenColor.copy(kilap); m.dalam.sheenColor.copy(kilap).multiplyScalar(0.7);
  }
  for (const p of PARTS) setPartColor(p, p === 'Kerah2' ? kerah2 : o.colors[p] || '#f5f5f3');

  // --- desain ---
  function updateDesign() { designTex.needsUpdate = kerahTex.needsUpdate = true; requestRender(); }
  function clearDesign() { designCtx.save(); designCtx.setTransform(1, 0, 0, 1, 0, 0); designCtx.clearRect(0, 0, designCanvas.width, designCanvas.height); designCtx.restore(); kerahCtx.clearRect(0, 0, kerahCanvas.width, kerahCanvas.height); }
  /** Kotak pola yang tampil (cm): untuk lengan pendek hanya bagian atas pola lengan. */
  function kotakPola(pola) {
    const g = info.garis_pola[pola.startsWith('lengan') && lengan === 'pendek' ? pola + '_pendek' : pola]; if (!g) return info.pola[pola].rect_cm.slice();
    const xs = g.map((p) => p[0]), ys = g.map((p) => p[1]), x = Math.min(...xs), y = Math.min(...ys); return [x, y, Math.max(...xs) - x, Math.max(...ys) - y];
  }
  /** Lukis di tiap bidang kerah yang sedang dipakai; lukis(ctx, lebar, tinggi) memakai cm, tegak seperti dilihat dari luar, tengahnya = tengah belakang leher. */
  function keKerah(lukis) {
    const c = K[kerah].cetak; if (!c) return false; const di = c.kanvas === 'kerah', x = di ? kerahCtx : designCtx, L = 0.3;
    for (const [px, py, w, h, bx, by] of c.area) { x.save(); x.scale(pxPerCm, pxPerCm); x.translate(px + w / 2 - (di ? KC.x_cm : 0), py + h / 2 - (di ? KC.y_cm : 0)); x.scale(bx ? -1 : 1, by ? -1 : 1); x.translate(-w / 2, -h / 2); x.beginPath(); x.rect(-L, -L, w + 2 * L, h + 2 * L); x.clip(); x.imageSmoothingQuality = 'high'; lukis(x, w, h); x.restore(); }
    return true;
  }
  function motifKerah(gambar, skala, x, y) {
    const iw = gambar.naturalWidth || gambar.width, ih = gambar.naturalHeight || gambar.height;
    return keKerah((c, w, h) => { const s = Math.max((w + 0.6) / iw, (h + 0.6) / ih) * Math.max(0.05, skala), a = iw * s, b = ih * s, x0 = w / 2 + x - a / 2, y0 = h / 2 + y - b / 2; for (let i = Math.floor((-0.3 - x0) / a); i < Math.ceil((w + 0.3 - x0) / a); i++) for (let j = Math.floor((-0.3 - y0) / b); j < Math.ceil((h + 0.3 - y0) / b); j++) c.drawImage(gambar, x0 + i * a, y0 + j * b, a + 0.02, b + 0.02); });
  }
  /** Motif penuh satu bagian: gambar menutup seluruh polanya. skala 1 = pas menutup; x, y = geseran (cm). Panggil sebelum menggambar nama / nomor / logo. */
  function drawMotif(bagian, gambar, { skala = 1, x = 0, y = 0, ctx = designCtx, pxcm = pxPerCm } = {}) {
    const daftar = info.motif[bagian]; if (!daftar || !gambar) return false;
    if (bagian === 'kerah') return motifKerah(gambar, skala, x, y);
    const iw = gambar.naturalWidth || gambar.videoWidth || gambar.width, ih = gambar.naturalHeight || gambar.videoHeight || gambar.height; if (!iw || !ih) return false;
    if (potong === 'raglan' && bagian === 'lengan') { motifRaglan(gambar, iw, ih, skala, x, y, ctx, pxcm); return true; }
    for (const pola of daftar) {
      const [px, py, pw, ph] = kotakPola(pola), L = 0.5;                                    // lebih 0,5 cm di sekeliling pola supaya tepi jahitan tidak kosong
      const r = (info.pola[pola].putar_deg || 0) * Math.PI / 180, co = Math.abs(Math.cos(r)), si = Math.abs(Math.sin(r));       // pola kaki celana miring: motifnya ikut diputar supaya mendatar saat dipakai
      const cx = px + pw / 2, cy = py + ph / 2, bw = pw * co + ph * si + 2 * L, bh = pw * si + ph * co + 2 * L;
      const s = Math.max(bw / iw, bh / ih) * Math.max(0.05, skala), w = iw * s, h = ih * s;
      ctx.save(); ctx.scale(pxcm, pxcm); ctx.beginPath(); const A = pola === 'depan' || pola === 'belakang' ? py : L; ctx.rect(px - L, py - A, pw + 2 * L, ph + L + A); ctx.clip(); ctx.imageSmoothingQuality = 'high';
      if (potong === 'raglan') for (const q of petakRaglan((e) => e.batas && e.pola === pola)) { ctx.beginPath(); ctx.rect(0, 0, S, S); jalur(ctx, q.batas); ctx.clip('evenodd'); }      // bahu milik lengan
      if (r) { ctx.translate(cx, cy); ctx.rotate(r); ctx.translate(-cx, -cy); }
      const x0 = cx + x - w / 2, y0 = cy + y - h / 2;
      if (skala >= 1) { ctx.drawImage(gambar, x0, y0, w, h); if (A > L && y0 > 0 && y0 < py - L + 0.02) { ctx.translate(0, 2 * y0); ctx.scale(1, -1); ctx.drawImage(gambar, x0, y0, w, h); } }      // sudut leher di atas pola: disambung cerminnya
      else {                                                                                // diperkecil: gambarnya diulang sampai seluruh pola tertutup
        const i0 = Math.floor((cx - bw / 2 - x0) / w), i1 = Math.ceil((cx + bw / 2 - x0) / w), j0 = Math.floor((cy - bh / 2 - y0) / h), j1 = Math.ceil((cy + bh / 2 - y0) / h);
        for (let i = i0; i < i1; i++) for (let j = j0; j < j1; j++) ctx.drawImage(gambar, x0 + i * w, y0 + j * h, w + 0.02, h + 0.02);
      }
      ctx.restore();
    }
    return true;
  }
  // --- pola cutting toko: letak tiap potongan toko di bidang desain (peta di pola_toko.json) ---
  const petakRaglan = (f) => (pola?.pola.raglan.petak || []).filter(f);
  const jalur = (ctx, q) => { q.forEach(([a, b], i) => (i ? ctx.lineTo(a, b) : ctx.moveTo(a, b))); ctx.closePath(); };
  const kanvas = (w, h) => Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(w)), height: Math.max(1, Math.round(h)) });
  /** Gambar satu petak: tiap piksel bidang desain mengambil warna dari gambar sumber di letak yang ditunjuk peta (sumber = a * peta + b, piksel). */
  function lukisPetak(ctx, p, src, ax, bx, ay, by) {
    const K = p.kotak || pola.kotak_cm, W = Math.round(p.w * pxPerCm), H = Math.round(p.h * pxPerCm), sw = src.width, sh = src.height, d = src.data, c = kanvas(W, H), cc = c.getContext('2d'), im = cc.createImageData(W, H), o = im.data, m = p.peta, n = p.nx;
    const ex = new Float64Array(n), ey = new Float64Array(n), f = 1 / (pxPerCm * K); let k = 0;
    for (let y = 0; y < H; y++) {
      const v = (y + 0.5) * f, j = Math.floor(v), tv = v - j, r0 = j * n * 2, r1 = r0 + n * 2;
      for (let i = 0; i < n; i++) { const e = i * 2; ex[i] = (m[r0 + e] * (1 - tv) + m[r1 + e] * tv) * ax + bx - 0.5; ey[i] = (m[r0 + e + 1] * (1 - tv) + m[r1 + e + 1] * tv) * ay + by - 0.5; }
      for (let x = 0; x < W; x++, k += 4) {
        const u = (x + 0.5) * f, i = Math.floor(u), tu = u - i, sx = ex[i] + (ex[i + 1] - ex[i]) * tu, sy = ey[i] + (ey[i + 1] - ey[i]) * tu;
        if (sx < 0 || sy < 0 || sx >= sw - 1 || sy >= sh - 1) continue;
        const x0 = sx | 0, y0 = sy | 0, a = sx - x0, b = sy - y0, q = (y0 * sw + x0) * 4, r = q + sw * 4, w0 = (1 - a) * (1 - b), w1 = a * (1 - b), w2 = (1 - a) * b, w3 = a * b;
        for (let e = 0; e < 4; e++) o[k + e] = d[q + e] * w0 + d[q + 4 + e] * w1 + d[r + e] * w2 + d[r + 4 + e] * w3;
      }
    }
    cc.putImageData(im, 0, 0); ctx.save(); ctx.scale(pxPerCm, pxPerCm); if (p.batas) { ctx.beginPath(); jalur(ctx, p.batas); ctx.clip(); } ctx.drawImage(c, p.x, p.y, p.w, p.h); ctx.restore();
  }
  function luasPetak(daftar) { return { w: Math.max(...daftar.map((p) => p.x + p.w)), h: Math.max(...daftar.map((p) => p.y + p.h)) }; }
  let motifLengan = null;                           // motif lengan raglan (pola lengan + bahu) disimpan supaya menggeser logo tetap ringan
  function motifRaglan(gambar, iw, ih, skala, x, y, ctx, pxcm) {
    const kunci = [skala, x, y, lengan].join(), P = petakRaglan((e) => e.potongan.startsWith('LENGAN'));
    if (motifLengan?.gambar !== gambar || motifLengan.kunci !== kunci) {
      const bw = 45.8, y0 = -4, bh = (lengan === 'pendek' ? 38 : 69) - y0, s = Math.max(bw / iw, bh / ih) * Math.max(0.05, skala), w = iw * s, h = ih * s, src = kanvas(bw * pxPerCm, bh * pxPerCm), c = src.getContext('2d', { willReadFrequently: true });
      c.scale(pxPerCm, pxPerCm); c.imageSmoothingQuality = 'high'; const a0 = bw / 2 + x - w / 2, b0 = bh / 2 + y - h / 2, n = skala >= 1 ? 0 : 1;
      for (let i = n ? Math.floor(-a0 / w) : 0; i < (n ? Math.ceil((bw - a0) / w) : 1); i++) for (let j = n ? Math.floor(-b0 / h) : 0; j < (n ? Math.ceil((bh - b0) / h) : 1); j++) c.drawImage(gambar, a0 + i * w, b0 + j * h, w + 0.02 * n, h + 0.02 * n);
      const L = luasPetak(P), hasil = kanvas(L.w * pxPerCm, L.h * pxPerCm), hc = hasil.getContext('2d'), data = c.getImageData(0, 0, src.width, src.height), k = pxPerCm / 100;
      for (const p of P) lukisPetak(hc, p, data, k, bw / 2 * pxPerCm, k, -y0 * pxPerCm);
      motifLengan = { gambar, kunci, hasil, ...L };
    }
    ctx.drawImage(motifLengan.hasil, 0, 0, motifLengan.w * pxcm, motifLengan.h * pxcm);
  }
  /** Letak tiap potongan dibaca dari SVG buatan pola toko (lapisan POTONG); null bila berkasnya tidak punya lapisan itu. */
  function letakDariSvg(doc) {
    const out = {}; let tinggi = 0;
    for (const n of Object.keys(pola.pola.biasa.potongan).filter((k) => pola.pola.raglan.potongan[k])) {
      const el = doc.getElementById('POTONG-' + n), t = /translate\(\s*(-?[\d.]+)[\s,]+(-?[\d.]+)/.exec(el?.getAttribute('transform') || ''), d = el?.querySelector('path')?.getAttribute('d');
      if (!t || !d || /[a-y]/.test(d)) return null;                                          // hanya perintah mutlak
      const a = d.match(/-?\d*\.?\d+/g).map(Number), xs = a.filter((_, i) => !(i % 2)), ys = a.filter((_, i) => i % 2);
      out[n] = { asal: [+t[1], +t[2]], kotak: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] };
      if (n === 'LENGAN-KANAN') tinggi = (out[n].kotak[3] - out[n].kotak[1]) / (out[n].kotak[2] - out[n].kotak[0]);
    }
    const beda = (j) => { const k = pola.pola[j].potongan['LENGAN-KANAN'].kotak; return Math.abs((k[3] - k[1]) / (k[2] - k[0]) - tinggi); };
    return { jenis: beda('raglan') < beda('biasa') ? 'raglan' : 'biasa', potongan: out };
  }
  /** Baca satu berkas desain (SVG, PNG, JPG) yang disusun menurut pola cutting toko. Hasil: { potongan: 'biasa' | 'raglan', jenisKerah, kerah: '#rrggbb', kerah2, canvas, w, h } untuk drawPattern. */
  async function readPattern(berkas) {
    await muatPola(); let isi = berkas, ket = null, w = 0, h = 0, ox = 0, oy = 0;
    const svg = /svg/.test(berkas.type || '') || /\.svg$/i.test(berkas.name || ''), doc = svg ? new DOMParser().parseFromString(await berkas.text(), 'image/svg+xml') : null, akar = doc?.documentElement;
    if (svg) {
      if (akar.nodeName !== 'svg') throw new Error('Berkas SVG ini tidak bisa dibaca.');
      const vb = (akar.getAttribute('viewBox') || '').trim().split(/[\s,]+/).map(Number); [ox, oy, w, h] = vb.length === 4 && vb[2] > 0 ? vb : [0, 0, parseFloat(akar.getAttribute('width')), parseFloat(akar.getAttribute('height'))];
      ket = letakDariSvg(doc); for (const id of ['POTONG', 'JAHIT', 'LABEL']) doc.getElementById(id)?.remove();      // garis potong, garis jahit, dan tulisan tidak ikut dicetak
      if (vb.length !== 4) akar.setAttribute('viewBox', `0 0 ${w} ${h}`);
    }
    const muat = async (b) => { const u = URL.createObjectURL(b), i = new Image(); try { await new Promise((ok, gagal) => { i.onload = ok; i.onerror = () => gagal(new Error('Gambar ini tidak bisa dibuka.')); i.src = u; }); return i; } finally { setTimeout(() => URL.revokeObjectURL(u), 10000); } };
    let g = null; if (!svg) { g = await muat(isi); w = g.naturalWidth; h = g.naturalHeight; }
    let jenis = ket?.jenis; const beda = (j) => Math.abs((w / h) / (pola.pola[j].lembar[0] / pola.pola[j].lembar[1]) - 1);
    if (!jenis) { jenis = beda('raglan') < beda('biasa') ? 'raglan' : 'biasa'; if (!(beda(jenis) < 0.005)) throw new Error('Susunan potongan di berkas ini berbeda dengan pola toko. Pakai halaman pola yang utuh, tidak dipotong.'); }
    const P = pola.pola[jenis], mm = ket ? (P.potongan['BADAN-DEPAN'].kotak[2] - P.potongan['BADAN-DEPAN'].kotak[0]) / (ket.potongan['BADAN-DEPAN'].kotak[2] - ket.potongan['BADAN-DEPAN'].kotak[0]) : P.lembar[0] / w;      // mm per satuan berkas
    let kali = 2 * mm; if (!svg) kali = Math.min(1, kali); kali = Math.min(kali, Math.sqrt(12e6 / (w * h)));       // 20 px/cm, paling besar 12 juta piksel
    const W = Math.round(w * kali), H = Math.round(h * kali);
    if (svg) { akar.setAttribute('width', W); akar.setAttribute('height', H); g = await muat(new Blob([new XMLSerializer().serializeToString(doc)], { type: 'image/svg+xml' })); }
    const lembar = kanvas(W, H), c = lembar.getContext('2d', { willReadFrequently: true }); c.imageSmoothingQuality = 'high'; c.drawImage(g, 0, 0, W, H); const data = c.getImageData(0, 0, W, H);
    const letak = (n) => { const a = P.potongan[n], b = ket?.potongan[n], f = 1 / mm; if (!b) return { a: [f * kali, f * kali], b: [(a.asal[0] * f - ox) * kali, (a.asal[1] * f - oy) * kali] }; const q = [0, 1].map((i) => (b.kotak[i + 2] - b.kotak[i]) / (a.kotak[i + 2] - a.kotak[i])); return { a: q.map((v) => v * kali), b: [0, 1].map((i) => (b.asal[i] + b.kotak[i] - a.kotak[i] * q[i] - (i ? oy : ox)) * kali) }; };
    const L = luasPetak(P.petak), canvas = kanvas(L.w * pxPerCm, L.h * pxPerCm), cx = canvas.getContext('2d');
    for (const p of P.petak) { const q = letak(p.potongan); lukisPetak(cx, p, data, q.a[0] / 10, q.b[0], q.a[1] / 10, q.b[1]); }
    const jadi = cx.getImageData(0, 0, canvas.width, Math.min(canvas.height, Math.round(45 * pxPerCm))), f = pxPerCm / 100; for (const p of P.leher || []) lukisPetak(cx, p, jadi, f, 0, f, 0);      // lubang leher V di pola toko diisi cermin desainnya, untuk kerah yang lehernya lebih rapat
    let gambarKerah = null; const kg = P.kerah.gambar, tk = ket ? /translate\(\s*(-?[\d.]+)[\s,]+(-?[\d.]+)/.exec(doc.getElementById(P.kerah.potongan)?.getAttribute('transform') || '') : null;
    if (kg && (!ket || tk)) { const f = kali / mm, a = tk ? [+tk[1], +tk[2]] : P.potongan[P.kerah.potongan].asal.map((v) => v / mm), c = kanvas(kg.w * pxPerCm, kg.h * pxPerCm); lukisPetak(c.getContext('2d'), { ...kg, x: 0, y: 0 }, data, f / 10, (a[0] - ox) * kali, f / 10, (a[1] - oy) * kali); gambarKerah = { jenis: kg.jenis, canvas: c, w: kg.w, h: kg.h }; }
    const warnaDi = (k) => {                       // warna satu titik di potongan kerah / lapisan
      const at = doc && ket ? /translate\(\s*(-?[\d.]+)[\s,]+(-?[\d.]+)/.exec(doc.getElementById(k.potongan)?.getAttribute('transform') || '') : null, a0 = at ? [+at[1], +at[2]] : ket ? null : P.potongan[k.potongan].asal.map((v) => v / mm); if (!a0) return null;
      const x = Math.round((a0[0] + k.titik[0] / mm - ox) * kali), y = Math.round((a0[1] + k.titik[1] / mm - oy) * kali), i = (y * W + x) * 4; return data.data[i + 3] > 200 ? '#' + [0, 1, 2].map((e) => data.data[i + e].toString(16).padStart(2, '0')).join('') : null;
    };
    return { potongan: jenis, jenisKerah: P.kerah.jenis || 'v', kerah: warnaDi(P.kerah), kerah2: P.kerah.kedua ? warnaDi(P.kerah.kedua) : null, gambarKerah, canvas, ...L };
  }
  function drawPattern(p, { ctx = designCtx, pxcm = pxPerCm } = {}) { if (!p?.canvas) return false; ctx.drawImage(p.canvas, 0, 0, p.w * pxcm, p.h * pxcm); if (p.gambarKerah && ctx === designCtx && p.gambarKerah.jenis === K[kerah].cetak?.jenis) pasangKerahToko(p.gambarKerah); return true; }
  /** Potongan kerah dari berkas pola: pita kerah selebar pitanya; daun kerah diukur dari tepi luarnya, sisanya (kaki kerah) meneruskan warna di pangkalnya. */
  function pasangKerahToko(k) { const c = k.canvas; keKerah((x, w, h) => { const t = k.jenis === 'daun' ? Math.min(h, k.h) : h; if (h - t > 0.01) x.drawImage(c, 0, 2, c.width, 1, -0.3, -0.3, w + 0.6, h - t + 0.35); x.drawImage(c, 0, 0, c.width, 2, 0, -0.3, w, 0.35); x.drawImage(c, 0, c.height - 2, c.width, 2, 0, h - 0.02, w, 0.32); x.drawImage(c, 0, 0, c.width, c.height, 0, h - t, w, t); }); }
  function panelAt(xCm, yCm) {
    for (const [id, p] of Object.entries(info.pola)) { const [x, y, w, h] = p.rect_cm; if (xCm >= x && xCm <= x + w && yCm >= y && yCm <= y + h) return id; }
    return null;
  }
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  function pick(clientX, clientY) {
    const r = renderer.domElement.getBoundingClientRect();
    ndc.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1); ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects(meshes.filter((m) => m.visible && potongan[m.userData.potongan].visible), false)[0];
    if (!hit || !hit.object.userData.outer || !hit.uv) return null;
    const xCm = hit.uv.x * S, yCm = hit.uv.y * S;
    return { u: hit.uv.x, v: hit.uv.y, xCm, yCm, part: hit.object.userData.part, pola: panelAt(xCm, yCm), point: hit.point };
  }
  function screenshot({ scale = 2, type = 'image/png' } = {}) {
    const w = container.clientWidth, h = container.clientHeight, pr = renderer.getPixelRatio();
    renderer.setPixelRatio(Math.min(4, pr * scale)); renderer.setSize(w, h, false);
    gambarLayar();
    const data = renderer.domElement.toDataURL(type);
    renderer.setPixelRatio(pr); renderer.setSize(w, h, false); requestRender();
    return data;
  }

  // --- pilihan ---
  let antre = 0;
  async function ganti({ k: kerahBaru, l: lenganBaru, p: potongBaru, u: ujungBaru }) {
    if (kerahBaru === kerah && lenganBaru === lengan && potongBaru === potong && ujungBaru === ujung) return;
    const no = ++antre;
    const [st] = await Promise.all([muatJahitan(potongBaru, kerahBaru, lenganBaru), pasangKerah(kerahBaru), modelLengan(lenganBaru, ujungBaru) !== 'lengan_pendek' ? pasangModel(modelLengan(lenganBaru, ujungBaru)) : 0, potongBaru === 'raglan' ? muatPola() : 0]);
    if (no !== antre) { st.dispose(); return; }                                             // sudah ada permintaan yang lebih baru
    const lama = jahitan, lebarLama = fitDist(), tinggiLama = ukuran.y; jahitan = st; kerah = kerahBaru; lengan = lenganBaru; potong = potongBaru; ujung = ujungBaru;
    for (const m of Object.values(mats)) { m.luar.normalMap = st; m.dalam.normalMap = st; }
    lama.dispose(); terapkan(); if (kerah2 === null) setPartColor('Kerah2', null);
    const jarak = camera.position.distanceTo(controls.target), tengah = ukur();
    if (Math.abs(ukuran.y - tinggiLama) > 0.05) gerak(camera.position.clone().sub(controls.target), tengah, 450);      // tudung hoodie menambah tinggi: bingkainya ikut
    else if (Math.abs(jarak - lebarLama) < 0.03 * lebarLama && Math.abs(fitDist() - lebarLama) > 1e-3) { camera.position.sub(controls.target).setLength(fitDist()).add(controls.target); controls.update(); }
    requestRender();
  }
  const mau = () => ({ k: kerah, l: lengan, p: potong, u: ujung }); let tujuan = mau();                          // dua tombol ditekan berurutan: yang terakhir tetap menghitung yang pertama
  function setNeck(id) { if (!ada(NECKS, id)) throw new Error(`jersey3d: kerah "${id}" tidak ada`); tujuan = { ...tujuan, k: id }; return ganti(tujuan); }
  function setSleeve(id) { if (!ada(SLEEVES, id)) throw new Error(`jersey3d: lengan "${id}" tidak ada`); tujuan = { ...tujuan, l: id }; return ganti(tujuan); }
  /** Potongan baju: 'biasa' (jahitan lubang lengan) atau 'raglan'. Gambar ulang desain sesudahnya: letak motif lengan berubah. */
  function setCut(id) { if (!ada(CUTS, id)) throw new Error(`jersey3d: potongan "${id}" tidak ada`); tujuan = { ...tujuan, p: id }; return ganti(tujuan); }
  /** Ujung lengan: 'biasa' (kelim), 'rib' (manset rajut, warnanya bagian 'Manset'), atau 'karet' (mengerut, warnanya mengikuti lengan). */
  function setCuff(id) { if (!ada(CUFFS, id)) throw new Error(`jersey3d: ujung lengan "${id}" tidak ada`); tujuan = { ...tujuan, u: id }; return ganti(tujuan); }
  /** Baju dimasukkan ke celana (true) atau di luar (false). Tampak pada tampilan 'setelan'; pada 'baju' bajunya selalu utuh. */
  function setTuck(on) { masuk = !!on; terapkan(); requestRender(); }
  /** Tali di tudung hoodie: terpasang atau tidak. */
  function setDrawstring(on) { taliAda = !!on; terapkan(); requestRender(); }
  function setShow(id, ms = 500) {
    if (!ada(SHOWS, id)) throw new Error(`jersey3d: tampilan "${id}" tidak ada`);
    if (id === tampil) return; tampil = id; terapkan(); gerak(camera.position.clone().sub(controls.target), ukur(), ms); requestRender();
  }

  function dispose() {
    renderer.setAnimationLoop(null); ro.disconnect(); controls.dispose(); draco?.dispose();
    for (const m of meshes) m.geometry.dispose();
    for (const m of Object.values(mats)) { m.luar.dispose(); m.dalam.dispose(); }
    [jahitan, kainTex, ribTex, dalamTex, belangTex, designTex, kerahTex, scene.environment].forEach((t) => t?.dispose());
    pmrem.dispose(); renderer.dispose(); renderer.domElement.remove();
  }

  let maskImg = null; pMask.then((m) => { maskImg = m; });
  if (potong === 'raglan') await muatPola();
  await renderer.compileAsync(scene, camera); siap = true; requestRender();

  return {
    info, PARTS, BAJU, renderer, scene, camera, controls, model,
    NECKS: NECKS.map((p) => ({ ...p })), SLEEVES: SLEEVES.map((p) => ({ ...p })), CUTS: CUTS.map((p) => ({ ...p })), CUFFS: CUFFS.map((p) => ({ ...p })), SHOWS: SHOWS.map((p) => ({ ...p })),
    getNeck: () => kerah, setNeck, getSleeve: () => lengan, setSleeve, getCut: () => potong, setCut, getCuff: () => ujung, setCuff, getShow: () => tampil, setShow,      // setNeck, setSleeve, setCut, dan setCuff async
    getTuck: () => masuk, setTuck, getDrawstring: () => taliAda, setDrawstring,
    designCanvas, designCtx, pxPerCm, cmToPx: (cm) => cm * pxPerCm, clearDesign, drawMotif, readPattern, drawPattern, kotakPola, updateDesign,
    get maskImage() { return maskImg; },
    setPartColor, getColors: () => ({ ...colors }), pick, panelAt, setView, setViewNow, screenshot, requestRender, dispose,
    setDesignVisible(on) { uDesainOn.value = on ? 1 : 0; pasangCetak(); requestRender(); },
    setFabricStrength(v) { const q = Math.max(0, Math.min(1.5, +v || 0)); uKainKuat.value.set(0.55 * q, -0.55 * q); uPori.value = 0.30 * q; requestRender(); },
    lights: { key, rim, rig },
  };
}
