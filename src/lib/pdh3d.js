// pdh3d.js — penampil PDH (kemeja seragam lengan panjang) 3D yang realistis untuk studio desain.
// Butuh three.js r163 ke atas (diuji dengan r187). Tidak bergantung pada React/Vue.
// Cara pakainya sama dengan kaos3d.js, jadi komponen penampil di situs bisa dipakai untuk keduanya.
//
//   const pdh = await createPDH3D(document.getElementById('viewer'), { baseUrl: '/models/pdh/' });
//   pdh.setFabricColor('#b9a888');         // semua bagian kain sekaligus
//   pdh.setPartColor('Kerah', '#1f2a44');  // atau per bagian (lihat PARTS)
//   const ctx = pdh.designCtx;             // gambar desain di kanvas atlas (lihat pdh.info.pola)
//   ...; pdh.updateDesign();
//
// Kanvas desain memakai tata letak pola di pdh.json: 150×150 cm, x ke kanan, y ke bawah.

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export const PARTS = ['Badan', 'LenganKanan', 'LenganKiri', 'Kerah', 'Manset', 'Saku', 'TutupSaku', 'LidahBahu', 'Kancing'];
export const FABRIC_PARTS = PARTS.filter((p) => p !== 'Kancing');
const BERSISI_DALAM = ['Badan', 'LenganKanan', 'LenganKiri'];      // bagian yang punya material sisi dalam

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

function patchShader(shader, u, defines) {
  Object.assign(shader.uniforms, u);
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>
uniform sampler2D uDesign; uniform float uDesignOn;
uniform sampler2D uDetailMap; uniform float uDetailRepeat; uniform vec2 uDetailScale;
uniform float uInkFlatten; uniform float uInkRoughness; uniform float uAOStrength; uniform float uAODirect; uniform float uBounce;
uniform sampler2D uGrainMap; uniform vec2 uGrainRep; uniform float uGrain; uniform float uGrainBump; uniform float uFiberFloor;
float inkA = 0.0;
float kGrain = 0.0; vec2 kGrainN = vec2( 0.0 );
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
	#ifdef PDH_DETAIL
		vec3 kn = texture2D( uDetailMap, vNormalMapUv * uDetailRepeat ).xyz * 2.0 - 1.0;
		kn.xy *= uDetailScale * ( 1.0 - uInkFlatten * inkA );
		mapN = normalize( vec3( mapN.xy + kn.xy, mapN.z * kn.z ) );
	#endif
	#if defined( PDH_YOKE ) && defined( PDH_DETAIL )
		{	// relief jahitan sambung + tindas di sepanjang garis
			vec3 sn = texture2D( uSeamMap, kSeamUv ).xyz * 2.0 - 1.0;
			sn.xy *= normalScale * kSeam;
			mapN = normalize( vec3( mapN.xy + sn.xy, mapN.z * mix( 1.0, sn.z, kSeam ) ) );
		}
	#endif
	mapN.xy += kGrainN * ( 1.0 - 0.6 * inkA );
	normal = normalize( tbn * mapN );
#endif`)
    .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
#ifdef USE_SHEEN
	#ifdef PDH_YOKE
		material.sheenColor = mix( material.sheenColor, ( kTopCol * 0.45 + 0.55 ) * 0.22 * PDH_YOKE_S, kTop );
	#endif
	material.sheenColor *= ( 1.0 - 0.8 * inkA );
#endif`)
    .replace('#include <aomap_fragment>', `#include <aomap_fragment>
	{	// cahaya pantul dari kain di bawahnya: permukaan yang menghadap ke bawah (sisi bawah lidah bahu, tutup saku, ujung kerah) tidak gelap total
		vec3 nW = inverseTransformDirection( normal, viewMatrix );
		reflectedLight.indirectDiffuse += material.diffuseColor * uBounce * smoothstep( 0.1, 0.9, - nW.y );
	}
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
    ...options,
  };
  const coarse = matchMedia('(pointer: coarse)').matches;
  const hi = o.quality === '4k' || (o.quality === 'auto' && !coarse);
  const shadows = o.shadows === 'auto' ? !coarse : !!o.shadows;
  const base = new URL(o.baseUrl, location.href);
  const url = (p) => new URL(p, base).href;
  const info = await (await fetch(url('pdh.json'))).json();
  const S = info.atlas.sisi_cm;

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
  const [stitchN, weaveN, weaveInN, seamN, maskImg] = await Promise.all([

    loadTex(info.tekstur.jahitan_normal[hi ? '4k' : '2k']),
    loadTex(info.tekstur.tenun_normal), loadTex(info.tekstur.tenun_normal, rep), GT ? loadTex(GT.file) : null,
    new Promise((res, rej) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => res(i); i.onerror = rej; i.src = url(info.tekstur.masker_pola); }),
  ]);
  weaveN.wrapS = weaveN.wrapT = THREE.RepeatWrapping;
  if (seamN) { seamN.wrapS = THREE.RepeatWrapping; seamN.wrapT = THREE.ClampToEdgeWrapping; }

  const designCanvas = document.createElement('canvas');
  designCanvas.width = designCanvas.height = o.designSize;
  const designCtx = designCanvas.getContext('2d');
  const designTex = new THREE.CanvasTexture(designCanvas);
  designTex.flipY = false; designTex.colorSpace = THREE.SRGBColorSpace; designTex.anisotropy = Math.min(8, maxAniso);

  const grainTex = makeFabricTexture(hi ? 512 : 256);
  grainTex.anisotropy = Math.min(8, maxAniso);
  const shared = {
    uGrainMap: { value: grainTex }, uGrainRep: { value: new THREE.Vector2(S / 8.0, S / 37.0) },
    uGrain: { value: o.fabricGrain }, uGrainBump: { value: 0.14 }, uFiberFloor: { value: 0.022 },
    uDesign: { value: designTex }, uDesignOn: { value: 1 },
    uDetailMap: { value: weaveN }, uDetailRepeat: { value: rep }, uDetailScale: { value: new THREE.Vector2(o.weaveStrength, -o.weaveStrength) },
    uInkFlatten: { value: 0.6 }, uInkRoughness: { value: 0.62 },
    uAOStrength: { value: o.aoStrength }, uAODirect: { value: 0.3 }, uBounce: { value: 0.3 },
    uYokeF: { value: new THREE.Vector4(0, 0, 0, 0) }, uYokeB: { value: new THREE.Vector4(0, 0, 0, 0) },
    uYokeColF: { value: new THREE.Color(1, 1, 1) }, uYokeColB: { value: new THREE.Color(1, 1, 1) }, uYokeVMax: { value: (GJ.tinggi_pola_maks_cm || 0) / S },
    uSeamMap: { value: seamN }, uSeamRep: { value: new THREE.Vector2(GT ? S / GT.lebar_cm : 1, GT ? S / GT.tinggi_cm : 1) },
  };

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
    const yoke = part === 'Badan' && !!seamN;                // hanya badan yang punya garis jahitan mendatar + warna bagian atas
    if (yoke) Object.assign(defines, { PDH_YOKE: '', PDH_YOKE_K: outer ? '1.0' : '0.88', PDH_YOKE_S: outer ? '1.0' : '0.8' });
    m.onBeforeCompile = (sh) => patchShader(sh, shared, defines);
    m.customProgramCacheKey = () => `pdh-${outer ? 'luar' : 'dalam'}${yoke ? '-garis' : ''}`;
    return m;
  }
  for (const p of FABRIC_PARTS) mats[p] = { luar: makeMat(p, 'Luar'), dalam: BERSISI_DALAM.includes(p) ? makeMat(p, 'Dalam') : null };
  const btnMat = new THREE.MeshPhysicalMaterial({ color: 0xf1efe9, roughness: 0.36, metalness: 0, clearcoat: 0.35, clearcoatRoughness: 0.3 });   // kancing plastik agak mengilap
  btnMat.name = 'Kancing_Luar';
  const btnHole = new THREE.MeshStandardMaterial({ color: 0x77756f, roughness: 0.9, metalness: 0 });                                             // lubang benang kancing
  mats.Kancing = { luar: btnMat, dalam: null };

  // --- model ---
  const loader = new GLTFLoader();
  if (o.draco) { const d = new DRACOLoader(); d.setDecoderPath(o.dracoDecoderPath); loader.setDRACOLoader(d); }
  const gltf = await loader.loadAsync(url(o.draco ? info.model.glb_draco : info.model.glb));
  const model = gltf.scene;
  const meshes = [];
  model.traverse((c) => {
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
  const box = new THREE.Box3().setFromObject(model);
  const center = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
  model.position.sub(center);
  scene.add(model);
  controls.target.set(0, 0, 0);
  const panLim = size.clone().multiplyScalar(0.5), panMin = panLim.clone().negate();      // titik pusat pandangan tidak bisa keluar dari PDH

  // --- manekin (opsional): file terpisah, baru dimuat saat pertama kali ditampilkan ---
  const MK_NODE = { badan: 'Mannequin_Body', kepala: 'Mannequin_Head', tiang: 'Mannequin_Stand' };
  const mk = { group: null, loading: null, visible: false, parts: { badan: true, kepala: true, tiang: true, ...o.mannequinParts } };
  const mkSkin = new THREE.MeshPhysicalMaterial({ color: 0xdcd9d2, roughness: 0.55, metalness: 0, clearcoat: 0.12, clearcoatRoughness: 0.6 });
  const mkSteel = new THREE.MeshStandardMaterial({ color: 0xb9babd, roughness: 0.32, metalness: 1 });
  function applyMannequinParts() {
    if (!mk.group) return;
    for (const [k, n] of Object.entries(MK_NODE)) { const ob = mk.group.getObjectByName(n); if (ob) ob.visible = !!mk.parts[k]; }
    requestRender();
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
      mk.group = root; root.visible = mk.visible; scene.add(root); applyMannequinParts();
      return root;
    })();
    return mk.loading;
  }
  async function setMannequinVisible(on) {
    mk.visible = !!on;
    if (mk.visible) await loadMannequin();
    if (mk.group) mk.group.visible = mk.visible;
    requestRender();
  }

  // --- render sesuai kebutuhan ---
  // Lampu dan cahaya lingkungan diputar mengikuti arah kamera, jadi depan, samping dan belakang sama terangnya.
  function syncLights() {
    rig.quaternion.copy(camera.quaternion);
    if (scene.environmentRotation) scene.environmentRotation.y = Math.atan2(camera.position.x - controls.target.x, camera.position.z - controls.target.z);
  }
  let dirty = true;
  const requestRender = () => { dirty = true; };
  controls.addEventListener('change', requestRender);
  let viewAnim = null;
  renderer.setAnimationLoop((t) => {
    if (viewAnim) viewAnim(t);
    controls.target.clamp(panMin, panLim);
    const moved = controls.update();
    if (dirty || moved || viewAnim) { syncLights(); renderer.render(scene, camera); dirty = false; }
  });
  function resize() {
    const w = container.clientWidth || 1, h = container.clientHeight || 1;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); requestRender();
  }
  const ro = new ResizeObserver(resize); ro.observe(container); resize();
  if (o.mannequin) setMannequinVisible(true).catch((e) => console.warn('manekin gagal dimuat', e));
  const fitDist = () => (Math.max(size.y, size.x / camera.aspect) * 0.6) / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  camera.position.set(0, size.y * 0.05, fitDist());
  controls.update();

  function setView(name, ms = 650) {
    const dir = new THREE.Vector3(...(VIEWS[name] || VIEWS.depan)).normalize();
    const tFrom = controls.target.clone(), from = camera.position.clone().sub(tFrom), to = dir.multiplyScalar(fitDist());      // geseran kanvas ikut kembali ke tengah
    let t0 = null;
    viewAnim = (t) => {
      t0 ??= t; const k = Math.min(1, (t - t0) / ms), e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
      const r = THREE.MathUtils.lerp(from.length(), to.length(), e);
      controls.target.copy(tFrom).multiplyScalar(1 - e);
      camera.position.copy(from.clone().normalize().lerp(to.clone().normalize(), e).normalize().multiplyScalar(r)).add(controls.target);
      if (k >= 1) viewAnim = null;
    };
  }

  // seret dengan satu jari / tombol kiri: 'putar' (bawaan) atau 'geser'
  let dragMode = 'putar';
  function setDragMode(mode) {
    dragMode = mode === 'geser' ? 'geser' : 'putar'; const g = dragMode === 'geser';
    controls.mouseButtons.LEFT = g ? THREE.MOUSE.PAN : THREE.MOUSE.ROTATE; controls.mouseButtons.RIGHT = g ? THREE.MOUSE.ROTATE : THREE.MOUSE.PAN;
    controls.touches.ONE = g ? THREE.TOUCH.PAN : THREE.TOUCH.ROTATE;
  }

  // --- warna ---
  const colors = {}, WHITE = new THREE.Color(1, 1, 1);
  // garis jahitan mendatar di dada / punggung; bagian badan di atasnya bisa punya warna sendiri
  const TOP_PARTS = { BadanAtasDepan: 'depan', BadanAtasBelakang: 'belakang' };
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
  function setPartColor(part, hex) {
    if (TOP_PARTS[part]) { setSeam(TOP_PARTS[part], { color: hex }); return; }
    const m = mats[part]; if (!m) return;
    colors[part] = hex;
    m.luar.color.set(hex);
    if (part !== 'Kancing') {
      const fuzz = m.luar.color.clone().lerp(WHITE, 0.55).multiplyScalar(0.22);   // kilap lembut: warna kain yang memucat
      m.luar.sheenColor.copy(fuzz);
      if (m.dalam) { m.dalam.color.set(hex).multiplyScalar(0.88); m.dalam.sheenColor.copy(fuzz).multiplyScalar(0.8); }   // sisi dalam sedikit lebih gelap
    }
    if (part === 'Badan') applySeams();        // bagian atas yang tidak diberi warna sendiri ikut warna badan
    requestRender();
  }
  function setFabricColor(hex) { for (const s of Object.values(seams)) s.color = null; for (const p of FABRIC_PARTS) setPartColor(p, hex); }      // satu warna untuk semua kain, termasuk bagian atas badan
  const getColors = () => { const c = { ...colors }; for (const [p, sisi] of Object.entries(TOP_PARTS)) c[p] = seams[sisi].color || colors.Badan; return c; };
  for (const p of PARTS) setPartColor(p, o.colors[p] || (p === 'TutupSaku' && o.colors.Saku) || (p === 'Kancing' ? '#f1efe9' : '#f4f3f0'));   // tutup saku mengikuti saku bila tidak diberi warna sendiri
  for (const [p, sisi] of Object.entries(TOP_PARTS)) setSeam(sisi, { ...(o.seams?.[sisi] || {}), ...(o.colors[p] ? { color: o.colors[p] } : {}), ...(sisi === 'belakang' && o.backSeam ? { on: true } : {}) });

  // --- desain ---
  const pxPerCm = o.designSize / S;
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
    const hit = ray.intersectObjects(meshes, false).find((h) => h.object.userData.outer && h.object.userData.part !== 'Kancing' && h.uv);
    if (!hit) return null;
    const xCm = hit.uv.x * S, yCm = hit.uv.y * S;
    const part = hit.object.userData.part, pola = panelAt(xCm, yCm), gs = part === 'Badan' ? getSeam(pola) : null;
    return { u: hit.uv.x, v: hit.uv.y, xCm, yCm, part, colorPart: gs && gs.on && yCm < gs.yCm ? gs.part : part, pola, point: hit.point };      // colorPart: bagian warna di titik itu (badan atas bila di atas garis jahitan)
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
    renderer.setAnimationLoop(null); ro.disconnect(); controls.dispose();
    scene.traverse((c) => { if (c.isMesh) c.geometry.dispose(); });
    for (const p of PARTS) { mats[p].luar.dispose(); mats[p].dalam?.dispose(); }
    [stitchN, seamN, weaveN, weaveInN, grainTex, designTex, scene.environment].forEach((t) => t?.dispose());
    btnHole.dispose(); mkSkin.dispose(); mkSteel.dispose();
    pmrem.dispose(); renderer.dispose(); renderer.domElement.remove();
  }

  const api = {
    info, PARTS, FABRIC_PARTS, renderer, scene, camera, controls, model,
    designCanvas, designCtx, maskImage: maskImg, pxPerCm, cmToPx: (cm) => cm * pxPerCm,
    setPartColor, setFabricColor, getColors, TOP_PARTS: Object.keys(TOP_PARTS), setSeam, getSeam, updateDesign, pick, panelAt, setView, setDragMode, getDragMode: () => dragMode, screenshot, requestRender, dispose,
    async setBackSeam(on) { setSeam('belakang', { on }); },      // nama lama, tetap berfungsi
    getBackSeam: () => seams.belakang.on,
    setDesignVisible(on) { shared.uDesignOn.value = on ? 1 : 0; requestRender(); },
    setWeaveStrength(v) { shared.uDetailScale.value.set(v, -v); requestRender(); },                    // anyaman kain saat didekati
    setFabricGrain(v) { shared.uGrain.value = Math.max(0, Math.min(2, +v || 0)); requestRender(); },   // serat kain dari jarak biasa
    lights: { key, rim, rig },                             // untuk penyetelan lanjut (mis. pdh.lights.key.intensity)
    setMannequinVisible,                                   // async: memuat manekin_pdh.glb saat pertama kali
    setMannequinParts(parts) { Object.assign(mk.parts, parts); applyMannequinParts(); },
    isMannequinVisible: () => mk.visible,
  };
  return api;
}
