// kaos3d.js — penampil kaos O-neck 3D yang realistis untuk studio desain.
// Butuh three.js r163 ke atas (diuji dengan r187). Tidak bergantung pada React/Vue.
//
//   const kaos = await createKaos3D(document.getElementById('viewer'), { baseUrl: '/models/kaos-oneck/' });
//   kaos.setPartColor('Badan', '#1f2a44');
//   const ctx = kaos.designCtx;            // gambar desain di kanvas atlas (lihat kaos.info.pola)
//   ...; kaos.updateDesign();
//   await kaos.setSleeve('panjang');       // ganti lengan (pilihan: kaos.SLEEVES); sesudahnya gambar ulang desain
//   await kaos.setModel('raglan');         // ganti model kaos <-> raglan (pilihan: kaos.MODELS), lengan tetap bila ada
//
// Tampilan gantung (versi 9, sejak 9.2 hanya bila diminta): dengan opsi hanger: 'auto' pilihan yang punya model gantung (kaos
// lengan pendek, raglan lengan panjang; kunci "gantung" di JSON) tampil tergantung di gantungan kayu ZY CLOTHES dan berayun saat
// diseret (putar di kait / geser di rel). Dipakai untuk pop-up etalase saja; kanvas desain memakai bawaan (hanger: false).
// Butuh gantungan.js dan goyang.js di folder yang sama dengan kaos3d.js.
// atau kaos.setHanging(false).
//
// Kanvas desain memakai tata letak pola di JSON pilihan yang aktif (kaos.info): kaos lengan pendek 128×128 cm,
// lainnya 160×160 cm (raglan lengan panjang 176×176 cm); x ke kanan, y ke bawah, selalu 16 px/cm (designSize 2048).
// Titik leher pola depan & belakang berada di tempat yang sama pada semua model dan lengan.

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buatGantungan } from './gantungan.js';
import { pasangGoyang } from './goyang.js';

export const PARTS = ['Badan', 'LenganKanan', 'LenganKiri', 'Kerah'];

const VIEWS = {               // arah kamera (three: depan kaos menghadap +z, kiri pemakai = +x)
  depan: [0, 0.12, 1], belakang: [0, 0.12, -1], kiri: [1, 0.36, 0.12], kanan: [-1, 0.36, 0.12],  // samping agak dari atas: lengan turun ±50°
};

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

// Tekstur "serat kain" dibuat di browser (tanpa file tambahan). Satu tile dipakai pada dua skala:
// kecil (±8 cm, benang & serat, terlihat saat didekati) dan besar (±37 cm, belang halus, terlihat dari jauh).
//   R = belang serat (acak ke segala arah)      G = garis benang searah rajutan (memanjang sejajar v)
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

function patchShader(shader, u, defines) {
  Object.assign(shader.uniforms, u);
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>
uniform sampler2D uDesign; uniform float uDesignOn;
uniform sampler2D uDetailMap; uniform float uDetailRepeat; uniform vec2 uDetailScale;
uniform float uInkFlatten; uniform float uInkRoughness; uniform float uAOStrength; uniform float uAODirect;
uniform float uWashed; uniform float uUvK; uniform float uAtlasDm;
uniform sampler2D uGrainMap; uniform vec2 uGrainRep; uniform float uGrain; uniform float uGrainBump; uniform float uFiberFloor;
float inkA = 0.0;
float kGrain = 0.0; vec2 kGrainN = vec2( 0.0 );
float kHash( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
float kNoise( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
	return mix( mix( kHash( i ), kHash( i + vec2( 1.0, 0.0 ) ), f.x ), mix( kHash( i + vec2( 0.0, 1.0 ) ), kHash( i + vec2( 1.0, 1.0 ) ), f.x ), f.y ); }`)
    .replace('#include <map_fragment>', `#include <map_fragment>
#ifdef USE_NORMALMAP
	{	// serat kain: belang halus + garis benang, pada dua skala supaya terlihat dari jauh maupun dekat
		vec2 ku = vNormalMapUv * uUvK;
		vec4 g1 = texture2D( uGrainMap, ku * uGrainRep.x );
		vec4 g2 = texture2D( uGrainMap, ku * uGrainRep.y + vec2( 0.37, 0.61 ) );
		diffuseColor.rgb = diffuseColor.rgb * ( 1.0 - uFiberFloor ) + uFiberFloor;      // serat katun memantulkan sedikit cahaya walau warnanya hitam
		float kl = dot( diffuseColor.rgb, vec3( 0.2126, 0.7152, 0.0722 ) );
		kGrain = uGrain * ( 1.6 - 1.1 * sqrt( kl ) )                                     // warna terang cepat terlihat kotor (dilemahkan), warna gelap butuh lebih kuat
			* ( ( g1.r - 0.5 ) * 0.26 + ( g1.g - 0.5 ) * 0.10 + ( g2.r - 0.5 ) * 0.07 + ( g2.g - 0.5 ) * 0.02 );
		kGrainN = ( ( g1.ba - 0.5 ) + ( g2.ba - 0.5 ) * 0.2 ) * uGrainBump * uGrain;
		diffuseColor.rgb *= 1.0 + kGrain;
	}
	if ( uWashed > 0.0 ) {      // efek "washed": pudar lembut tidak merata, lebih terasa di tonjolan lipatan
		vec2 pc = vNormalMapUv * uAtlasDm;
		float wn = kNoise( pc ) * 0.6 + kNoise( pc * 2.3 + 7.1 ) * 0.3 + kNoise( pc * 5.1 + 3.7 ) * 0.1;
		float wm = smoothstep( 0.38, 0.68, wn );
	#if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA )
		wm = clamp( wm * 0.75 + ( vColor.r - 0.78 ) * 1.4, 0.0, 1.0 );
	#endif
		vec3 wc = diffuseColor.rgb; float wl = dot( wc, vec3( 0.2126, 0.7152, 0.0722 ) );
		diffuseColor.rgb = mix( wc, mix( wc, vec3( wl * 0.85 + 0.03 ), 0.6 ), uWashed * wm );
	}
#endif
#if defined( KAOS_DESIGN ) && defined( USE_NORMALMAP )
	vec4 dz = texture2D( uDesign, vNormalMapUv );
	inkA = dz.a * uDesignOn;
	diffuseColor.rgb = mix( diffuseColor.rgb, dz.rgb * ( 1.0 + 0.35 * kGrain ), inkA );
#endif`)
    .replace('#include <color_fragment>', '')
    .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
	roughnessFactor = mix( roughnessFactor, uInkRoughness, inkA );`)
    .replace('#include <normal_fragment_maps>', `
#if defined( USE_NORMALMAP_TANGENTSPACE )
	vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;
	mapN.xy *= normalScale;
	#ifdef KAOS_DETAIL
		vec3 kn = texture2D( uDetailMap, vNormalMapUv * uDetailRepeat ).xyz * 2.0 - 1.0;
		kn.xy *= uDetailScale * ( 1.0 - uInkFlatten * inkA );
		mapN = normalize( vec3( mapN.xy + kn.xy, mapN.z * kn.z ) );
	#endif
	mapN.xy += kGrainN * ( 1.0 - 0.6 * inkA );
	normal = normalize( tbn * mapN );
#endif`)
    .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
#ifdef USE_SHEEN
	material.sheenColor *= ( 1.0 - 0.8 * inkA );
#endif`)
    .replace('#include <aomap_fragment>', `#include <aomap_fragment>
#if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA )
	float kAO = mix( 1.0, vColor.r, uAOStrength );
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

export async function createKaos3D(container, options = {}) {
  const o = {
    baseUrl: './',
    draco: true,                         // pakai kaos_oneck_draco.glb — butuh dekoder Draco
    dracoDecoderPath: 'https://www.gstatic.com/draco/versioned/decoders/1.5.7/',
    quality: 'auto',                     // 'auto' | '2k' | '4k'
    designSize: 2048,                    // resolusi kanvas desain untuk atlas 128 cm (2048 = 16 px/cm); atlas lengan panjang (160 cm) otomatis 2560 px
    model: 'kaos',                       // model awal: 'kaos' | 'raglan' (daftar: kaos.MODELS); ganti dengan kaos.setModel()
    sleeve: 'pendek',                    // pilihan lengan awal: 'pendek' | '34' | 'panjang' (daftar: kaos.SLEEVES); ganti dengan kaos.setSleeve()
    shadows: 'auto',
    colors: {},                          // { Badan: '#ffffff', ... }
    knitStrength: 0.6, aoStrength: 0.85,
    fabricGrain: 1,                      // 0..2: serat kain yang terlihat dari jarak biasa (belang halus & garis benang); 0 = polos
    washed: 0,                           // 0..1: efek kaos sering dicuci (pudar lembut), default mati
    mannequin: false,                    // tampilkan manekin (manekin.glb, file terpisah) sejak awal
    mannequinParts: {},                  // { badan: true, kepala: true, tiang: true }
    hanger: false,                       // tampilan gantung (pop-up etalase): 'auto' = tergantung bila pilihan itu punya model gantung; false (bawaan, kanvas desain) = tidak pernah
    hangerButtons: false,                // tombol uji 'Putar di kait | Geser di rel' di atas kanvas (situs biasanya membuat tombolnya sendiri)
    hangerFit: null,                     // bingkai tetap saat tergantung (versi 9.1): { garmentHeight, garmentTop | top } — tinggi kain (kerah-kelim) dan letak kerah, atau ujung kait,
                                         //   sebagai bagian tinggi kanvas (0..1, dari atas); kamera lurus dari depan. null = bingkai otomatis
    labelLogo: 'auto',                   // logo di label leher: 'auto' = file dari kaos_oneck.json (detail.label.logo), false = label polos, atau URL gambar 5:6
    ...options,
  };
  const coarse = matchMedia('(pointer: coarse)').matches;
  const hi = o.quality === '4k' || (o.quality === 'auto' && !coarse);
  const shadows = o.shadows === 'auto' ? !coarse : !!o.shadows;
  const base = new URL(o.baseUrl, location.href);
  const url = (p) => new URL(p, base).href;
  // --- model (kaos / raglan) dan pilihan lengan: tiap pilihan punya JSON, model 3D, peta jahitan dan masker sendiri;
  //     yang dimuat hanya yang dipakai. Daftar model ada di JSON (kunci "potongan"), daftar lengan per model ("lengan").
  const infoDasar = await (await fetch(url('kaos_oneck.json'))).json();
  const MODELS = (infoDasar.potongan?.pilihan ?? [{ id: 'kaos', nama: 'Kaos', json: 'kaos_oneck.json' }]).map((p) => ({ ...p }));
  const daftarModel = {}, semuaVarian = [];     // daftarModel[model] = Promise<{ SLEEVES, varian: { [lengan]: {...} } }>
  function muatDaftar(m) {
    return (daftarModel[m] ??= (async () => {
      const p = MODELS.find((q) => q.id === m);
      const inf = p.json === 'kaos_oneck.json' ? infoDasar : await (await fetch(url(p.json))).json();
      const SL = (inf.lengan?.pilihan ?? [{ id: 'pendek', nama: 'Lengan pendek', json: p.json }]).map((q) => ({ ...q }));
      const v0 = { id: SL.find((q) => q.json === p.json)?.id ?? 'pendek', info: inf }; semuaVarian.push(v0);
      return { SLEEVES: SL, varian: { [v0.id]: v0 } };
    })());
  }
  async function infoVarian(m, id) {
    const d = await muatDaftar(m);
    let v = d.varian[id]; if (!v) { v = d.varian[id] = { id }; semuaVarian.push(v); }
    v.info ??= await (await fetch(url(d.SLEEVES.find((p) => p.id === id).json))).json();
    return v;
  }
  let modelId = MODELS.some((p) => p.id === o.model) ? o.model : 'kaos';
  let SLEEVES = (await muatDaftar(modelId)).SLEEVES;
  let lenganId = SLEEVES.some((p) => p.id === o.sleeve) ? o.sleeve : SLEEVES[0].id;
  let info = (await infoVarian(modelId, lenganId)).info;
  let S = info.atlas.sisi_cm;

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
  scene.environmentIntensity = 0.34;
  const camera = new THREE.PerspectiveCamera(28, 1, 0.02, 20);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true; controls.dampingFactor = 0.08; controls.enablePan = false;
  controls.minDistance = 0.14; controls.maxDistance = 3.2;
  controls.minPolarAngle = 0.25; controls.maxPolarAngle = Math.PI - 0.35;

  // Lampu ikut arah kamera (seperti studio foto produk): sisi mana pun yang dilihat tetap terang.
  // Lampu dipasang pada "rig" di titik pusat yang hanya meniru putaran kamera, jadi sudut cahayanya sama
  // pada jarak kamera berapa pun. Lampu utama datang dari kiri-atas-depan (menyamping), supaya lekukan dan
  // serat kain terbaca; cahaya lingkungan hanya mengisi bayangan.
  scene.add(camera);
  const rig = new THREE.Object3D(); scene.add(rig);
  const key = new THREE.DirectionalLight(0xffffff, 2.5);
  key.position.set(-0.85, 0.8, 1.0).normalize().multiplyScalar(4);     // +z = ke arah kamera
  const rim = new THREE.DirectionalLight(0xffffff, 0.8);
  rim.position.set(1.4, 0.9, -3.2);            // dari belakang kaos, memberi garis tepi
  const target = new THREE.Object3D(); scene.add(target);
  key.target = target; rim.target = target;
  rig.add(key, rim);
  if (shadows) {
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    Object.assign(key.shadow.camera, { left: -0.62, right: 0.62, top: 0.62, bottom: -0.62, near: 0.5, far: 8 });
    key.shadow.bias = -0.0004; key.shadow.normalBias = 0.012; key.shadow.radius = 3;
  }

  // --- tekstur ---
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  const tl = new THREE.TextureLoader();
  const loadTex = (p, repeat) => new Promise((res, rej) => tl.load(url(p), (t) => {
    t.flipY = false; t.colorSpace = THREE.NoColorSpace; t.anisotropy = Math.min(8, maxAniso);
    if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat, repeat); }
    res(t);
  }, undefined, rej));
  let rep = S / info.tekstur.tile_cm;     // tile 1,2 cm diulang di seluruh atlas
  const loadMask = (p) => new Promise((res, rej) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => res(i); i.onerror = rej; i.src = url(p); });
  let [stitchN, knitN, ribN, purlN, maskImg] = await Promise.all([
    loadTex(info.tekstur.jahitan_normal[hi ? '4k' : '2k']),
    loadTex(info.tekstur.rajut_normal), loadTex(info.tekstur.rib_normal, rep), loadTex(info.tekstur.purl_normal, rep),
    loadMask(info.tekstur.masker_pola),
  ]);
  knitN.wrapS = knitN.wrapT = THREE.RepeatWrapping;

  const designCanvas = document.createElement('canvas');
  const pxPerCm = o.designSize / 128;      // sama untuk semua pilihan lengan
  designCanvas.width = designCanvas.height = Math.round(pxPerCm * S);
  const designCtx = designCanvas.getContext('2d');
  const designTex = new THREE.CanvasTexture(designCanvas);
  designTex.flipY = false; designTex.colorSpace = THREE.SRGBColorSpace; designTex.anisotropy = Math.min(8, maxAniso);

  const grainTex = makeFabricTexture(hi ? 512 : 256);
  grainTex.anisotropy = Math.min(8, maxAniso);
  const shared = {
    uGrainMap: { value: grainTex }, uGrainRep: { value: new THREE.Vector2(S / 8.0, S / 37.0) },
    uGrain: { value: o.fabricGrain }, uGrainBump: { value: 0.16 }, uFiberFloor: { value: 0.022 },
    uDesign: { value: designTex }, uDesignOn: { value: 1 },
    uDetailMap: { value: knitN }, uDetailRepeat: { value: rep }, uDetailScale: { value: new THREE.Vector2(o.knitStrength, -o.knitStrength) },
    uInkFlatten: { value: 0.75 }, uInkRoughness: { value: 0.62 },
    uAOStrength: { value: o.aoStrength }, uAODirect: { value: 0.45 },
    uWashed: { value: o.washed }, uAtlasDm: { value: S / 10 },
  };

  // --- material per bagian ---
  const mats = {};      // mats[part] = { luar, dalam }
  function makeMat(part, side) {
    const outerBody = side === 'Luar' && part !== 'Kerah';
    const m = new THREE.MeshPhysicalMaterial({
      color: 0xffffff, roughness: 1.0, metalness: 0,           // katun jersey doff
      specularIntensity: 0.1,                                 // hampir tanpa kilap
      sheen: 1.0, sheenRoughness: 0.9, sheenColor: new THREE.Color(0.3, 0.3, 0.3),   // bulu halus katun: lembut dan menyebar (warna diatur di setPartColor)
      vertexColors: true,
      normalMap: outerBody ? stitchN : part === 'Kerah' ? ribN : purlN,
      normalScale: new THREE.Vector2(1, -1),        // tekstur dibuat dengan +Y = atas gambar
    });
    if (!outerBody) m.normalScale.set(0.7, -0.7);
    m.name = `${part}_${side}`;
    const defines = outerBody ? { KAOS_DESIGN: '', KAOS_DETAIL: '' } : {};
    m.userData.uvK = { value: outerBody ? 1 : 1 / rep };          // normal map rib/purl diulang: kembalikan UV ke skala atlas
    m.onBeforeCompile = (sh) => patchShader(sh, { ...shared, uUvK: m.userData.uvK }, defines);
    m.customProgramCacheKey = () => `kaos-${outerBody ? 'luar' : part === 'Kerah' ? 'rib' : 'dalam'}`;
    return m;
  }
  for (const p of PARTS) mats[p] = { luar: makeMat(p, 'Luar'), dalam: makeMat(p, 'Dalam') };

  // --- model ---
  const loader = new GLTFLoader();
  if (o.draco) { const d = new DRACOLoader(); d.setDecoderPath(o.dracoDecoderPath); loader.setDRACOLoader(d); }
  let gantungOn = o.hanger !== false;
  let goyang = null, gantunganAktif = null, modeAyun = 'putar';      // tampilan gantung yang sedang tampil (lihat aturGantung)
  const pakaiGantung = (v) => gantungOn && !!v.info.gantung;
  async function muatModel(v) {              // model satu pilihan lengan (sekali muat, lalu disimpan); versi gantung disimpan terpisah
    const k = pakaiGantung(v) ? 'g' : 'b';
    v.simpan ??= {};
    if (!v.simpan[k]) {
      const f = k === 'g' ? v.info.gantung : v.info.model;
      const root = (await loader.loadAsync(url(o.draco ? f.glb_draco : f.glb))).scene;
      const ms = []; let label = null;
      root.traverse((c) => {
      if (!c.isMesh) return;
      const [part, side] = (c.material.name || '').split('_');
      if (part === 'Label') {                  // label tenun di dalam leher belakang: tetap abu-abu
        c.material.roughness = 0.8; c.material.metalness = 0;
        c.userData.warnaAsli = c.material.color.clone();
        c.castShadow = c.receiveShadow = shadows;
        label = c;
        return;
      }
      if (!mats[part]) return;
      c.material.dispose();
      c.material = side === 'Dalam' ? mats[part].dalam : mats[part].luar;
      c.userData.part = part; c.userData.outer = side !== 'Dalam';
      c.castShadow = c.receiveShadow = shadows;
      ms.push(c);
    });
      v.simpan[k] = { model: root, meshes: ms, label };
    }
    Object.assign(v, v.simpan[k]); v.gantungAktif = k === 'g';
    return v;
  }
  const v0 = await muatModel(await infoVarian(modelId, lenganId)); v0.maskImg = maskImg;
  let model = v0.model, labelMesh = v0.label;
  const meshes = [...v0.meshes];
  const box = new THREE.Box3().setFromObject(model);
  const center = box.getCenter(new THREE.Vector3());
  let size = box.getSize(new THREE.Vector3());
  model.position.sub(center);
  const posisiModel = model.position.clone();   // sama untuk semua pilihan lengan dan manekin: badan kaos tidak bergeser saat lengan diganti
  scene.add(model);
  controls.target.set(0, 0, 0);

  // --- logo di label leher (opsional): gambar 5:6 (label 5 x 6 cm) dipetakan ke kotak UV label ---
  const LABEL_CERMIN = 1;                                  // arah U gambar di label (1 = searah UV)
  let labelTex = null, labelSrc = null;
  async function setLabelLogo(src) {
    labelSrc = src || null;
    if (!labelMesh) return false;
    const m = labelMesh.material;
    let tex = null;
    if (src) {
      if (typeof src === 'string') tex = await new THREE.TextureLoader().loadAsync(url(src));
      else { tex = new THREE.Texture(src); tex.needsUpdate = true; }          // kanvas / gambar yang sudah dimuat
      tex.flipY = false; tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = Math.min(8, maxAniso);
      const uv = labelMesh.geometry.attributes.uv;
      let u0 = Infinity, v0 = Infinity, u1 = -Infinity, v1 = -Infinity;
      for (let i = 0; i < uv.count; i++) { const u = uv.getX(i), v = uv.getY(i); u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
      tex.repeat.set(LABEL_CERMIN / (u1 - u0), 1 / (v1 - v0));               // kotak UV label -> 0..1 gambar
      tex.offset.set(LABEL_CERMIN > 0 ? -u0 / (u1 - u0) : u1 / (u1 - u0), -v0 / (v1 - v0));
    }
    labelTex?.dispose(); labelTex = tex;
    m.map = tex; if (tex) m.color.setRGB(1, 1, 1); else m.color.copy(labelMesh.userData.warnaAsli); m.needsUpdate = true;
    requestRender();
    return !!tex;
  }
  // --- manekin (opsional): file terpisah, baru dimuat saat pertama kali ditampilkan ---
  const MK_NODE = { badan: 'Mannequin_Body', kepala: 'Mannequin_Head', tiang: 'Mannequin_Stand' };
  const mk = { group: null, files: {}, visible: false, parts: { badan: true, kepala: true, tiang: true, ...o.mannequinParts } };
  const mkSkin = new THREE.MeshPhysicalMaterial({ color: 0xdcd9d2, roughness: 0.55, metalness: 0, clearcoat: 0.12, clearcoatRoughness: 0.6 });
  const mkSteel = new THREE.MeshStandardMaterial({ color: 0xb9babd, roughness: 0.32, metalness: 1 });
  // label leher menggantung tegak di dalam leher; saat badan manekin tampil label disembunyikan (tertutup leher manekin)
  const syncLabel = () => { if (labelMesh) labelMesh.visible = !(mk.visible && mk.parts.badan && !gantunganAktif); };   // di gantungan manekin tidak dipakai
  function applyMannequinParts() {
    syncLabel();
    if (!mk.group) return;
    for (const [k, n] of Object.entries(MK_NODE)) { const ob = mk.group.getObjectByName(n); if (ob) ob.visible = !!mk.parts[k]; }
    requestRender();
  }
  const fileManekin = () => { const m = info.manekin || { glb: 'manekin.glb', glb_draco: 'manekin_draco.glb' }; return o.draco ? m.glb_draco : m.glb; };
  async function loadMannequin() {              // tiap pilihan lengan bisa punya file manekin sendiri (lengan manekin harus muat di lengan kaos)
    const file = fileManekin();
    const root = await (mk.files[file] ??= (async () => {
      const r = (await loader.loadAsync(url(file))).scene;
      r.traverse((c) => {
        if (!c.isMesh) return;
        const stand = /Stand/.test(c.name) || /Stand/.test(c.parent?.name || '');
        c.material.dispose(); c.material = stand ? mkSteel : mkSkin;
        c.castShadow = c.receiveShadow = shadows;
      });
      r.position.copy(posisiModel);                // offset sama dengan kaos -> posisi pas
      r.visible = false; scene.add(r);
      return r;
    })());
    if (file !== fileManekin()) return root;       // lengan sudah diganti lagi selagi memuat
    if (mk.group && mk.group !== root) mk.group.visible = false;
    mk.group = root; root.visible = mk.visible && !gantunganAktif; applyMannequinParts();
    return root;
  }
  async function setMannequinVisible(on) {
    mk.visible = !!on;
    if (mk.visible) await loadMannequin();
    if (mk.group) mk.group.visible = mk.visible && !gantunganAktif;
    syncLabel();
    requestRender();
  }

  // --- tampilan gantung (versi 9): gantungan kayu ZY CLOTHES + ayunan pegas ---
  // Dipasang tiap kali model berganti. Selama tergantung: seret kiri-kanan memutar gantungan di kaitnya (kamera diam),
  // setSwingMode('geser') = seret mendorong gantungan di rel; manekin tidak ditampilkan.
  const penampilAyun = { get model() { return model; }, renderer, controls, camera, requestRender: () => requestRender() };
  async function aturGantung(v) {
    goyang?.lepas(); goyang = null;
    gantunganAktif?.removeFromParent(); gantunganAktif = null;
    if (v.gantungAktif) {
      const G = v.info.gantung, gt = G.gantungan;
      v.gantunganObj ??= await buatGantungan({ tetap: gt, L: gt.L ?? 19.4, g: gt.g ?? 1.3, logo: url(v.info.detail?.label?.logo || 'tekstur/label_logo.png') });
      model.add(v.gantunganObj); gantunganAktif = v.gantunganObj;
      goyang = await pasangGoyang({ penampil: penampilAyun, gt, tombol: o.hangerButtons, lengan: G.ayunan?.lengan || 'pendek', ketiak: G.ayunan?.ketiak ?? 1.15 });
      goyang.mode = modeAyun;
    }
    if (mk.group) mk.group.visible = mk.visible && !gantunganAktif;
    syncLabel(); ukurModel(); requestRender();
  }
  let jarakPas = 0;                  // > 0: jarak kamera dari opsi hangerFit (tergantung)
  function ukurModel() {             // ukuran untuk jarak kamera; saat tergantung titik pusat kamera di tengah baju + gantungan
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
    const dy = ty - controls.target.y;
    if (Math.abs(dy) > 1e-6) { controls.target.y += dy; camera.position.y += dy; controls.update(); }
    if (jarakPas) {                    // bingkai tetap: kamera lurus dari depan pada jarak itu
      viewAnim = null; camera.position.copy(controls.target).add(new THREE.Vector3(0, 0, jarakPas)); controls.update();
    }
  }

  // --- render sesuai kebutuhan ---
  let dirty = true;
  const requestRender = () => { dirty = true; };
  controls.addEventListener('change', requestRender);
  renderer.setAnimationLoop((t) => {
    if (viewAnim) viewAnim(t);
    const moved = controls.update();
    if (dirty || moved || viewAnim) { rig.quaternion.copy(camera.quaternion); renderer.render(scene, camera); dirty = false; }
  });
  function resize() {
    const w = container.clientWidth || 1, h = container.clientHeight || 1;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); requestRender();
  }
  const ro = new ResizeObserver(resize); ro.observe(container); resize();
  if (o.mannequin) setMannequinVisible(true).catch((e) => console.warn('manekin gagal dimuat', e));
  let viewAnim = null;
  const fitDist = () => jarakPas || (Math.max(size.y, size.x / camera.aspect) * (gantunganAktif ? 0.68 : 0.62)) / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  camera.position.set(0, size.y * 0.06, fitDist());
  controls.update();
  await aturGantung(v0);
  if (gantunganAktif && !jarakPas) { camera.position.set(0, size.y * 0.06, fitDist()).add(controls.target); controls.update(); }

  const SUDUT_GANTUNG = { depan: 0, belakang: Math.PI, kiri: -Math.PI / 2, kanan: Math.PI / 2 };
  function setView(name, ms = 650) {
    if (goyang) {                      // tergantung: gantungannya yang diputar (baju berayun), kamera kembali ke depan
      goyang.putarKe(SUDUT_GANTUNG[name] ?? 0);
      if (name !== 'depan') name = 'depan';
    }
    const dir = new THREE.Vector3(...(jarakPas ? [0, 0, 1] : VIEWS[name] || VIEWS.depan)).normalize(), tg = controls.target.clone();
    const from = camera.position.clone().sub(tg), to = dir.multiplyScalar(fitDist());
    let t0 = null;
    viewAnim = (t) => {
      t0 ??= t; const k = Math.min(1, (t - t0) / ms), e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
      orbitLerp(from, to, e, camera.position).add(tg);
      if (k >= 1) viewAnim = null;
    };
  }

  // --- warna ---
  const colors = {}, WHITE = new THREE.Color(1, 1, 1);
  function setPartColor(part, hex) {
    if (!mats[part]) return;
    colors[part] = hex;
    mats[part].luar.color.set(hex);
    mats[part].dalam.color.set(hex).multiplyScalar(0.86);   // sisi dalam sedikit lebih gelap
    const fuzz = mats[part].luar.color.clone().lerp(WHITE, 0.55).multiplyScalar(0.34);   // bulu halus: warna kain yang memucat
    mats[part].luar.sheenColor.copy(fuzz); mats[part].dalam.sheenColor.copy(fuzz).multiplyScalar(0.8);
    requestRender();
  }
  for (const p of PARTS) setPartColor(p, o.colors[p] || info.warna_awal?.[p] || '#f4f3f0');      // raglan: warna awal dua warna dari JSON

  // --- desain ---
  function updateDesign() { designTex.needsUpdate = true; requestRender(); }
  function panelAt(xCm, yCm) {
    for (const [id, p] of Object.entries(info.pola)) {
      const [x, y, w, h] = p.rect_cm;
      if (xCm >= x && xCm <= x + w && yCm >= y && yCm <= y + h) return id;
    }
    return null;
  }
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  function pick(clientX, clientY) {
    const r = renderer.domElement.getBoundingClientRect();
    ndc.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects(meshes, false).find((h) => h.object.userData.outer && h.uv);
    if (!hit) return null;
    const xCm = hit.uv.x * S, yCm = hit.uv.y * S;
    return { u: hit.uv.x, v: hit.uv.y, xCm, yCm, part: hit.object.userData.part, pola: panelAt(xCm, yCm), point: hit.point };
  }
  function screenshot({ scale = 2, type = 'image/png' } = {}) {
    const w = container.clientWidth, h = container.clientHeight, pr = renderer.getPixelRatio();
    renderer.setPixelRatio(Math.min(4, pr * scale)); renderer.setSize(w, h, false);
    rig.quaternion.copy(camera.quaternion); renderer.render(scene, camera);
    const data = renderer.domElement.toDataURL(type);
    renderer.setPixelRatio(pr); renderer.setSize(w, h, false); requestRender();
    return data;
  }
  // --- ganti lengan ---
  // Memuat JSON, model, peta jahitan dan masker pilihan itu (model disimpan, jadi kembali ke pilihan sebelumnya cepat),
  // menukar model di tempat yang sama, lalu menyesuaikan kanvas desain dengan atlas pilihan itu (px/cm tetap).
  // Isi kanvas di pola depan & belakang dibawa; desain di lengan harus digambar ulang oleh pemanggil (letak pola lengan berubah).
  let antre = 0;
  async function setSleeve(id) {
    if (!SLEEVES.some((p) => p.id === id)) throw new Error(`kaos3d: pilihan lengan "${id}" tidak ada`);
    return ganti(modelId, id);
  }
  // ganti model (kaos <-> raglan); lengan tetap kalau model itu punya lengan yang sama, kalau tidak lengan pertamanya.
  // Warna kain tidak diubah (pakai info.warna_awal sendiri kalau ingin raglan langsung dua warna).
  async function setModel(m, id = lenganId) {
    if (!MODELS.some((p) => p.id === m)) throw new Error(`kaos3d: model "${m}" tidak ada`);
    const d = await muatDaftar(m);
    return ganti(m, d.SLEEVES.some((p) => p.id === id) ? id : d.SLEEVES[0].id);
  }
  async function ganti(m, id, paksa = false) {
    const no = ++antre;
    if (!paksa && m === modelId && id === lenganId) return info;
    const d = await muatDaftar(m), v = await infoVarian(m, id);
    const [st, mask] = await Promise.all([loadTex(v.info.tekstur.jahitan_normal[hi ? '4k' : '2k']), v.maskImg ?? loadMask(v.info.tekstur.masker_pola), muatModel(v)]);
    v.maskImg = mask;
    if (no !== antre) { st.dispose(); return info; }          // sudah ada permintaan yang lebih baru
    const infoLama = info, salin = document.createElement('canvas');
    salin.width = designCanvas.width; salin.height = designCanvas.height; salin.getContext('2d').drawImage(designCanvas, 0, 0);
    const jarakLama = fitDist();
    scene.remove(model);
    modelId = m; SLEEVES = d.SLEEVES; lenganId = id; info = v.info; S = info.atlas.sisi_cm; rep = S / info.tekstur.tile_cm;
    stitchN.dispose(); stitchN = st; maskImg = mask;
    for (const p of PARTS) {
      if (p !== 'Kerah') mats[p].luar.normalMap = stitchN; else mats[p].luar.userData.uvK.value = 1 / rep;
      mats[p].dalam.userData.uvK.value = 1 / rep;
    }
    ribN.repeat.set(rep, rep); purlN.repeat.set(rep, rep);
    shared.uGrainRep.value.set(S / 8.0, S / 37.0); shared.uDetailRepeat.value = rep; shared.uAtlasDm.value = S / 10;
    model = v.model; model.position.copy(posisiModel); scene.add(model);
    meshes.length = 0; meshes.push(...v.meshes); labelMesh = v.label;
    await aturGantung(v);
    const jarak = camera.position.distanceTo(controls.target);              // kamera masih di jarak bawaan: ikuti lebar model yang baru
    if (Math.abs(jarak - jarakLama) < 0.03 * jarakLama && Math.abs(fitDist() - jarakLama) > 1e-4) {
      camera.position.sub(controls.target).setLength(fitDist()).add(controls.target); controls.update();
    }
    designCanvas.width = designCanvas.height = Math.round(pxPerCm * S);     // mengosongkan kanvas
    for (const nm of ['depan', 'belakang']) {
      const a = infoLama.pola[nm], b = info.pola[nm]; if (!a || !b) continue;
      const [x, y, w, h] = a.rect_cm, dx = b.garis_tengah_x_cm - a.garis_tengah_x_cm, dy = b.titik_leher_cm[1] - a.titik_leher_cm[1], k = pxPerCm;
      designCtx.drawImage(salin, x * k, y * k, w * k, h * k, (x + dx) * k, (y + dy) * k, w * k, h * k);
    }
    designTex.dispose(); designTex.needsUpdate = true;                      // ukuran kanvas berubah: tekstur dibuat ulang
    await setLabelLogo(labelSrc).catch((e) => console.warn('kaos3d: logo label tidak termuat', e));
    if (mk.visible) await loadMannequin().catch((e) => console.warn('manekin gagal dimuat', e));
    else if (mk.group) mk.group.visible = false;
    syncLabel(); requestRender();
    return info;
  }

  // tampilan gantung nyala/mati (pilihan tanpa model gantung tetap tampil biasa); desain tidak berubah
  async function setHanging(on) {
    gantungOn = !!on;
    const v = await infoVarian(modelId, lenganId);
    if (pakaiGantung(v) === !!gantunganAktif) return !!gantunganAktif;
    await muatModel(v);
    const jarakLama = fitDist(), jarak = camera.position.distanceTo(controls.target);
    goyang?.lepas(); goyang = null;
    scene.remove(model); model = v.model; model.position.copy(posisiModel); scene.add(model);
    meshes.length = 0; meshes.push(...v.meshes); labelMesh = v.label;
    await setLabelLogo(labelSrc).catch((e) => console.warn('kaos3d: logo label tidak termuat', e));
    await aturGantung(v);
    if (Math.abs(jarak - jarakLama) < 0.03 * jarakLama) { camera.position.sub(controls.target).setLength(fitDist()).add(controls.target); controls.update(); }
    return !!gantunganAktif;
  }

  function dispose() {
    goyang?.lepas(); goyang = null;
    renderer.setAnimationLoop(null); ro.disconnect(); controls.dispose();
    scene.traverse((c) => { if (c.isMesh) c.geometry.dispose(); });
    for (const v of semuaVarian) v.model?.traverse((c) => { if (c.isMesh) c.geometry.dispose(); });
    for (const p of PARTS) { mats[p].luar.dispose(); mats[p].dalam.dispose(); }
    [stitchN, knitN, ribN, purlN, grainTex, designTex, labelTex, scene.environment].forEach((t) => t?.dispose());
    mkSkin.dispose(); mkSteel.dispose();
    pmrem.dispose(); renderer.dispose(); renderer.domElement.remove();
  }

  {                                                       // logo label bawaan (kalau ada di JSON / opsi)
    const src = o.labelLogo === 'auto' ? info.detail?.label?.logo : o.labelLogo;
    if (src) await setLabelLogo(src).catch((e) => console.warn('kaos3d: logo label tidak termuat', e));
  }

  return {
    get info() { return info; }, get model() { return model; }, get maskImage() { return maskImg; },   // mengikuti pilihan lengan yang aktif
    PARTS, renderer, scene, camera, controls,
    get SLEEVES() { return SLEEVES.map(({ id, nama }) => ({ id, nama })); }, getSleeve: () => lenganId, setSleeve,   // pilihan lengan model aktif; setSleeve async
    MODELS: MODELS.map(({ id, nama }) => ({ id, nama })), getModel: () => modelId, setModel,          // model kaos / raglan; setModel async
    designCanvas, designCtx, pxPerCm, cmToPx: (cm) => cm * pxPerCm,
    setPartColor, getColors: () => ({ ...colors }), updateDesign, pick, panelAt, setView, screenshot, requestRender, dispose,
    setDesignVisible(on) { shared.uDesignOn.value = on ? 1 : 0; requestRender(); },
    setKnitStrength(v) { shared.uDetailScale.value.set(v, -v); requestRender(); },
    setFabricGrain(v) { shared.uGrain.value = Math.max(0, Math.min(2, +v || 0)); requestRender(); },   // serat kain dari jarak biasa
    lights: { key, rim, rig },                             // untuk penyetelan lanjut (mis. kaos.lights.key.intensity)
    setWashed(v) { shared.uWashed.value = Math.max(0, Math.min(1, +v || 0)); requestRender(); },
    setLabelLogo,                                          // async: URL / kanvas / gambar 5:6 untuk label leher; null = label polos
    setMannequinVisible,                                   // async: memuat manekin.glb saat pertama kali
    setMannequinParts(parts) { Object.assign(mk.parts, parts); applyMannequinParts(); },
    isMannequinVisible: () => mk.visible,
    setHanging,                                            // async: true = tampil tergantung (bila pilihan itu punya model gantung), false = biasa
    isHanging: () => !!gantunganAktif, hasHanging: () => !!info.gantung,
    setSwingMode(m) { modeAyun = m === 'geser' ? 'geser' : 'putar'; if (goyang) goyang.mode = modeAyun; },   // seret: 'putar' di kait | 'geser' di rel
    getSwingMode: () => modeAyun,
    get swing() { return goyang; },                       // lanjutan: keadaan ayunan (null bila tidak tergantung)
  };
}
