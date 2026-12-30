// jaket3d.js: penampil jaket 3D untuk studio desain. Butuh three.js r163 ke atas (diuji dengan r187). Tidak bergantung pada React/Vue.
//
//   const jaket = await createJaket3D(document.getElementById('viewer'), { baseUrl: '/models/jaket/' });
//   await jaket.setPilihan({ kerah: 'tinggi', kupluk: 'gulung', lengan: 'karet', bawah: 'karet' });      // daftar pilihan: jaket.info.pilihan
//   await jaket.siapkanSaku(); const id = jaket.tambahSaku({ jenis: 'kargo' }); jaket.geserSaku(id, { x: 46, y: 60 });      // saku: lihat saku.js, daftar jenisnya di jaket.infoSaku.jenis
//   jaket.setPartColor('Depan', '#14284b');      // bagian: lihat PARTS; null = kembali mengikuti bawaannya
//   jaket.clearDesign(); jaket.drawLayer(gambar, { x, y, w, pola: 'depan', technique: 'bordir' }); jaket.updateDesign();      // cm di bidang pola

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { TECHNIQUES, STITCHES, THREAD_SIZES, analyzeColors, buatBahanFx, srcSize, ukuranBenang, GLSL_DEKLARASI, GLSL_DESAIN } from './teknik.js';
import { buatSaku, buatGaris, GLSL_VERTEKS, GLSL_GARIS, GLSL_JAHIT } from './saku.js';
export { TECHNIQUES, STITCHES, THREAD_SIZES, analyzeColors };

export const PARTS = ['Depan', 'Belakang', 'LenganKanan', 'LenganKiri', 'Kerah', 'Manset', 'Ban', 'Rib', 'Saku', 'TutupSaku', 'Kancing', 'Kupluk', 'TaliKupluk', 'Resleting'];
const IKUT = { Belakang: 'Depan', LenganKanan: 'Depan', LenganKiri: 'LenganKanan', Kerah: 'Depan', Manset: 'LenganKanan', Ban: 'Depan', Rib: 'Depan', Saku: 'Depan', TutupSaku: 'Saku', Kancing: 'Depan', Kupluk: 'Depan', TaliKupluk: 'Kupluk' };      // tanpa warna sendiri: mengikuti bagian ini
const BAHAN = { Depan: ['Depan', 'PitaResleting'], Manset: ['Manset', 'Perekat', 'Bulu'], Resleting: ['Resleting', 'Logam', 'Tarikan'] }, LOGAM = BAHAN.Resleting;      // gigi, kepala dan tarikan resleting
const KAIN_SAKU = ['Saku', 'TutupSaku'], BERBADAN = ['Depan', 'Belakang', 'LenganKanan', 'LenganKiri'], BERDESAIN = [...BERBADAN, ...KAIN_SAKU], BERJAHIT = [...BERBADAN, 'Kerah', 'Manset', 'Ban'];
const VIEWS = { depan: [0, 0.05, 1], belakang: [0, 0.05, -1], kiri: [1, 0.16, 0.10], kanan: [-1, 0.16, 0.10] };      // arah kamera (three: depan menghadap +z, kiri pemakai = +x)
const KAIN = { drill: { kuat: 0.75, kasar: 0.88, pantul: 0.2, f90: 0.06, kilap: 0.22, kerut: 0 }, parasut: { kuat: 0.55, kasar: 0.52, pantul: 0.46, f90: 0.28, kilap: 0.26, kerut: 0.105 } };      // kerut: remasan halus khas nilon

function orbitLerp(from, to, e, out = new THREE.Vector3()) {                                       // kamera berputar mengelilingi sumbu Y lewat jalur terpendek
  const rf = from.length() || 1, rt = to.length() || 1, af = Math.atan2(from.x, from.z), at = Math.atan2(to.x, to.z);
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
  // B, A = arah permukaan kerut halus (lipatan tajam pendek ke segala arah), dipakai kain parasut
  const k1 = new Float32Array(N), k2 = new Float32Array(N), kr = new Float32Array(N); for (const [k, w] of [[5, 1], [10, 0.6], [20, 0.35]]) { lapis(k, k, k1, w); lapis(k + 1, k + 2, k2, w); }
  for (let i = 0; i < N; i++) kr[i] = -Math.sqrt(k1[i] * k1[i] + 0.0012) - 0.8 * Math.sqrt(k2[i] * k2[i] + 0.0012);
  const px = new Uint8Array(N * 4);
  const norm = (v) => { let m = 0, q = 0; for (let i = 0; i < N; i++) m += v[i]; m /= N; for (let i = 0; i < N; i++) { v[i] -= m; q += v[i] * v[i]; } q = Math.sqrt(q / N) || 1; for (let i = 0; i < N; i++) v[i] /= q; };
  norm(a); norm(b);
  const byte = (v) => Math.max(0, Math.min(255, 127.5 + v * 127.5)), di = (x, y) => kr[((y + n) % n) * n + ((x + n) % n)];
  for (let i = 0; i < N; i++) { const x = i % n, y = (i / n) | 0; px[i * 4 + 2] = byte((di(x - 1, y) - di(x + 1, y)) * 5); px[i * 4 + 3] = byte((di(x, y - 1) - di(x, y + 1)) * 5); px[i * 4] = Math.max(0, Math.min(255, 127.5 + a[i] * 40)); px[i * 4 + 1] = Math.max(0, Math.min(255, 127.5 + b[i] * 40)); }
  const t = new THREE.DataTexture(px, n, n, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.NoColorSpace; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}

// Satu program shader untuk semua kain (luar, dalam, kerah, rib, kancing); bedanya hanya nilai uniform. Tanpa hash sin() dan tanpa turunan (dFdx) di dalam cabang, supaya tampil benar di GPU iPad.
function pasangShader(shader, u) {
  Object.assign(shader.uniforms, u);
  shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>\n${GLSL_VERTEKS}`).replace('#include <begin_vertex>', '#include <begin_vertex>\n\tvJahit = uv1; vRekat = rekat;');
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>
uniform sampler2D uDesain; uniform float uDesainOn; uniform vec4 uDesainUv;
uniform sampler2D uKain; uniform float uUlang; uniform float uSisi; uniform vec2 uKainKuat; uniform float uPori;
uniform sampler2D uBelang; uniform vec2 uBelangUlang; uniform float uBelangKuat; uniform float uKerut; uniform float uF90; uniform float uAO; uniform float uAOLangsung; uniform vec2 uAoPilih;
vec4 jKain = vec4( 0.5, 0.5, 0.0, 1.0 ); vec2 jKerut = vec2( 0.0 );
${GLSL_DEKLARASI}
${GLSL_GARIS}`)
    .replace('#include <map_fragment>', `${GLSL_DESAIN}
	{
		vec4 g1 = texture2D( uBelang, vNormalMapUv * uBelangUlang.x ), g2 = texture2D( uBelang, vNormalMapUv * uBelangUlang.y + vec2( 0.37, 0.61 ) );
		float serat = uBelangKuat * ( ( g1.r - 0.5 ) * 0.20 + ( g1.g - 0.5 ) * 0.10 + ( g2.r - 0.5 ) * 0.10 );
		jKain = texture2D( uKain, vNormalMapUv * uUlang );
		jKerut = ( texture2D( uBelang, vNormalMapUv * uBelangUlang.x * 0.45 ).ba * 2.0 - 1.0 ) + 0.5 * ( texture2D( uBelang, vNormalMapUv.yx * uBelangUlang.x * 0.97 + vec2( 0.13, 0.41 ) ).ba * 2.0 - 1.0 ).yx;
		diffuseColor.rgb = ( diffuseColor.rgb * 0.985 + 0.015 ) * ( 1.0 + serat );                     // kain hitam pun memantulkan sedikit cahaya
		diffuseColor.rgb = mix( diffuseColor.rgb, dz.rgb * ( 1.0 + 0.35 * serat * ( 1.0 - fxFlat * step( 0.001, fxK ) ) ), inkA );
		diffuseColor.rgb *= ( 1.0 - uPori * jKain.b * ( 1.0 - fxFlat * fxK ) ) * ( 1.0 - 0.8 * fxAO );
	}${GLSL_JAHIT}`)
    .replace('#include <color_fragment>', '')
    .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n\troughnessFactor = mix( roughnessFactor, fxRough, fxK );')
    .replace('#include <normal_fragment_maps>', `
#if defined( USE_NORMALMAP_TANGENTSPACE )
	vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;
	mapN.z = sqrt( max( 0.0, 1.0 - dot( mapN.xy, mapN.xy ) ) );
	mapN.xy *= normalScale;
	mapN.xy += ( jKain.xy * 2.0 - 1.0 ) * uKainKuat * ( 1.0 - max( 0.25 * inkA, fxFlat * fxK ) );
	mapN.xy += jKerut * uKerut * ( 1.0 - max( 0.4 * inkA, fxFlat * fxK ) );
	mapN = normalize( vec3( mapN.xy + fxN * mapN.z, mapN.z ) );
	normal = normalize( tbn * mapN );
#endif`)
    .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
	material.specularF90 = min( material.specularF90, uF90 );      // kain tidak memantul putih di sudut sangat miring (tepi lengan dan badan)
	material.specularColor = mix( material.specularColor, vec3( mix( 0.045, 0.028, fxThread ) ), fxSpec * fxK );
	material.specularF90 = mix( material.specularF90, 1.0 - 0.9 * fxThread, fxSpec * fxK );
#ifdef USE_SHEEN
	material.sheenColor *= 1.0 - 0.8 * inkA;
	material.sheenColor = mix( material.sheenColor, diffuseColor.rgb * 0.5 + 0.045, fxThread * fxK );      // benang: kilap lembut selebar permukaan, mengikuti warna benang
#endif`)
    .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
#if NUM_DIR_LIGHTS > 0 && defined( USE_NORMALMAP_TANGENTSPACE )
	if ( fxAniso * fxK > 0.001 ) {	// kilap benang memanjang melintang arah benang, jadi tiap arah benang berkilau berbeda
		vec3 fxT = normalize( tbn[ 0 ] * fxDir.x + tbn[ 1 ] * fxDir.y ), fxV = normalize( vViewPosition );
		for ( int i = 0; i < NUM_DIR_LIGHTS; i ++ ) {
			vec3 fxL = directionalLights[ i ].direction, fxH = normalize( fxL + fxV ); float th = dot( fxT, fxH );
			reflectedLight.directSpecular += directionalLights[ i ].color * ( max( material.diffuseColor * 0.8, vec3( 0.09 ) ) + 0.012 ) * ( pow( max( 1.0 - th * th, 0.0 ), 6.0 ) * saturate( dot( normal, fxL ) ) * 0.22 * fxAniso * fxK );
		}
	}
#endif
	reflectedLight.indirectSpecular *= 1.0 - 0.9 * fxThread * fxK;`)
    .replace('#include <aomap_fragment>', `#include <aomap_fragment>
#if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA )
	float jAO = mix( 1.0, dot( vColor.rg, uAoPilih ), uAO ) * ( 1.0 - 0.4 * ( uJahit > 0.5 && uJahit < 1.5 ? 1.0 : 0.0 ) * texture2D( uBayang, vNormalMapUv ).r ), jAOl = mix( 1.0, jAO, uAOLangsung );
	reflectedLight.indirectDiffuse *= jAO; reflectedLight.indirectSpecular *= jAO; reflectedLight.directDiffuse *= jAOl; reflectedLight.directSpecular *= jAOl;
	#ifdef USE_SHEEN
		sheenSpecularIndirect *= jAO; sheenSpecularDirect *= jAOl;
	#endif
#endif`);
}

export async function createJaket3D(container, options = {}) {
  const o = {
    baseUrl: './', dracoDecoderPath: 'https://www.gstatic.com/draco/versioned/decoders/1.5.7/',
    quality: 'auto',                     // 'auto' | '2k' | '4k'
    pxPerCm: 0,                          // resolusi kanvas desain; 0 = otomatis (24 px/cm di komputer, 16 di HP dan tablet)
    shadows: 'auto', labelLogo: 'auto',  // gambar 5:6 untuk label leher; 'auto' = label ZY Clothes
    pilihan: {},                         // pilihan awal, isinya sama dengan setPilihan
    saku: null,                          // susunan saku awal (isi getSaku()); null = dua saku miring berlis, [] = tanpa saku
    colors: {}, fabricStrength: 1, aoStrength: 0.4,
    ...options,
  };
  const coarse = matchMedia('(pointer: coarse)').matches, hi = o.quality === '4k' || (o.quality === 'auto' && !coarse), shadows = o.shadows === 'auto' ? !coarse : !!o.shadows;
  const base = new URL(o.baseUrl, location.href), url = (p) => new URL(p, base).href;

  // --- semua berkas awal diminta sekaligus ---
  const draco = new DRACOLoader(); draco.setDecoderPath(o.dracoDecoderPath); draco.preload();
  const loader = new GLTFLoader(); loader.setDRACOLoader(draco);
  const muat = {}, ambilModel = (k) => (muat[k] ??= loader.loadAsync(url(`${k}_draco.glb`)).catch((e) => { delete muat[k]; throw e; }));
  const info = await fetch(url('jaket.json')).then((r) => { if (!r.ok) throw new Error('jaket3d: jaket.json tidak ditemukan'); return r.json(); }), S = info.atlas.sisi_cm, KV = info.kanvas;
  const PL = info.pilihan, ada = (d, id) => d.some((x) => x.id === id);
  // pilihan yang tidak cocok dibetulkan: kupluk yang tidak ada untuk kerah itu menjadi 'tanpa', keadaan mengikuti kupluknya
  function rapikan(lama, baru = {}) {
    const k = { ...lama }; if (baru.kain !== undefined) { if (!ada(info.kain, baru.kain)) throw new Error(`jaket3d: kain '${baru.kain}' tidak ada`); if (baru.kain !== k.kain) k.ketebalan = info.kain.find((d) => d.id === baru.kain).ketebalan; k.kain = baru.kain; }      // ganti kain: ketebalan ikut bawaan kainnya
    for (const n of ['kerah', 'kupluk', 'lengan', 'bawah', 'ketebalan']) if (baru[n] !== undefined) { if (!ada(PL[n], baru[n])) throw new Error(`jaket3d: ${n} '${baru[n]}' tidak ada`); k[n] = baru[n]; }
    if (!PL.kupluk.find((d) => d.id === k.kupluk).kerah.includes(k.kerah)) k.kupluk = 'tanpa';
    const kd = PL.kupluk.find((d) => d.id === k.kupluk).keadaan, mau = baru.keadaan ?? k.keadaan; k.keadaan = kd.includes(mau) ? mau : kd[0] ?? null; return k;
  }
  let kini = { ...rapikan({ kain: 'drill', ketebalan: 'tipis', kerah: 'kemeja', kupluk: 'tanpa', keadaan: null, lengan: 'manset', bawah: 'ban' }, o.pilihan) };
  const isiTebal = (k) => PL.ketebalan.find((d) => d.id === k.ketebalan).isi;
  function daftarModel(k = kini) {
    const d = [`jaket_badan_${k.bawah}`, `jaket_lengan_${k.lengan}`], cara = k.keadaan === 'dipakai' ? 'atas' : 'pundak', gulung = k.kupluk === 'gulung' && k.keadaan === 'disimpan';
    if (!(k.kerah === 'o' && k.kupluk === 'permanen')) d.push(`jaket_kerah_${gulung ? 'gulung' : k.kerah === 'kemeja' && k.kupluk === 'lepas' ? 'kemeja_kupluk' : k.kerah}`);
    if (k.kupluk === 'permanen') d.push(`jaket_kupluk_${k.kerah}_${cara}`); if (k.kupluk === 'gulung' && !gulung) d.push('jaket_kupluk_gulung_atas');
    if (k.kupluk === 'lepas') d.push(`jaket_kupluk_lepas_${k.kerah === 'kemeja' ? 'kemeja_' : ''}${cara}`); return d;
  }
  for (const k of daftarModel()) ambilModel(k).catch(() => {});

  const tl = new THREE.TextureLoader(); let maxAniso = 1;
  const loadTex = async (p, ulang) => { const t = await tl.loadAsync(url(p)); t.flipY = false; t.colorSpace = THREE.NoColorSpace; t.anisotropy = maxAniso; if (ulang) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };
  const texKain = {}, muatKain = (id) => (texKain[id] ??= loadTex(info.kain.find((d) => d.id === id).gambar, true).catch((e) => { delete texKain[id]; throw e; }));
  const janji = [loadTex(info.tekstur.jahitan[hi ? '4k' : '2k']), muatKain(kini.kain), loadTex(info.tekstur.rib, true)];
  await null;      // giliran sebentar: unduhannya mulai sebelum renderer dibuat

  // --- renderer, scene, kamera ---
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, hi ? 2 : 1.5)); renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping ?? THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.88;
  renderer.shadowMap.enabled = shadows; renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.domElement.style.cssText = 'display:block;width:100%;height:100%;touch-action:none'; container.appendChild(renderer.domElement);
  const scene = new THREE.Scene(), pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.38;
  const camera = new THREE.PerspectiveCamera(28, 1, 0.02, 20), controls = new OrbitControls(camera, renderer.domElement);
  Object.assign(controls, { enableDamping: true, dampingFactor: 0.08, enablePan: true, screenSpacePanning: true, minDistance: 0.14, maxDistance: 4, minPolarAngle: 0.25, maxPolarAngle: Math.PI - 0.35 });      // geser kanvas: klik kanan atau Shift + seret, dua jari di HP
  scene.add(camera);                      // lampu ikut arah kamera: sisi mana pun yang dilihat tetap terang
  const rig = new THREE.Object3D(), target = new THREE.Object3D(); scene.add(rig, target);
  const key = new THREE.DirectionalLight(0xffffff, 2.5), rim = new THREE.DirectionalLight(0xffffff, 0.8); key.position.set(-0.85, 0.8, 1.0).normalize().multiplyScalar(4); rim.position.set(1.4, 0.9, -3.2); key.target = rim.target = target; rig.add(key, rim);
  if (shadows) { key.castShadow = true; key.shadow.mapSize.set(2048, 2048); Object.assign(key.shadow.camera, { left: -0.55, right: 0.55, top: 0.55, bottom: -0.55, near: 3, far: 5 }); key.shadow.bias = -0.0004; key.shadow.normalBias = 0.002; key.shadow.radius = 3; }

  // --- kanvas desain ---
  maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const pxPerCm = o.pxPerCm || (coarse ? 16 : 24), kanvasBaru = () => Object.assign(document.createElement('canvas'), { width: Math.round(KV.w_cm * pxPerCm), height: Math.round(KV.h_cm * pxPerCm) });
  const designCanvas = kanvasBaru(), designCtx = designCanvas.getContext('2d'), designTex = new THREE.CanvasTexture(designCanvas);
  designTex.flipY = false; designTex.colorSpace = THREE.NoColorSpace; designTex.premultiplyAlpha = true; designTex.anisotropy = maxAniso;      // sRGB diurai di shader
  const satuTitik = (...w) => { const t = new THREE.DataTexture(new Uint8Array([...w, 255]), 1, 1); t.needsUpdate = true; return t; };
  const fx = { A: null, B: null, texA: satuTitik(128, 128, 0), texB: satuTitik(0, 0, 0), ops: [], n: 0, sig: '', sigLama: '', cache: new WeakMap(), relief: [] }, relief = { grup: [], sig: '', gen: 0, timer: 0, segitiga: new WeakMap() };

  const [jahitan, kainTex, ribTex] = await Promise.all(janji);
  for (const t of [jahitan, kainTex, ribTex]) t.anisotropy = maxAniso;
  const belangTex = buatBelang(256), kuatKain = () => KAIN[kini.kain].kuat * o.fabricStrength;
  const uKainKuat = { value: new THREE.Vector2() }, uKerut = { value: 0 }, uF90 = { value: 0.06 }, uDesainOn = { value: 1 }, NOL = { value: 0 }, uKainLuar = { value: kainTex };
  const bersama = {
    uDesain: { value: designTex }, uDesainUv: { value: new THREE.Vector4(S / KV.w_cm, S / KV.h_cm, -KV.x_cm / KV.w_cm, -KV.y_cm / KV.h_cm) }, uUlang: { value: S / info.tekstur.tile_cm }, uSisi: { value: S }, uBelang: { value: belangTex }, uBelangUlang: { value: new THREE.Vector2(S / 9, S / 41) },
    uBelangKuat: { value: 0.28 }, uAO: { value: o.aoStrength }, uAOLangsung: { value: 0.15 }, uAoPilih: { value: new THREE.Vector2(1, 0) }, uF90: { value: 0.06 }, uFxA: { value: fx.texA }, uFxB: { value: fx.texB }, uFxOn: { value: 0 }, uFxMm: { value: S * 10 },
  };

  // --- material: satu program, nilai uniform berbeda per bagian ---
  const mats = {}, garisBadan = buatGaris(S), garisSaku = buatGaris(S), garisKosong = { value: garisBadan.tex }, bayangTex = new THREE.CanvasTexture(Object.assign(document.createElement('canvas'), { width: 512, height: 512 })); bayangTex.flipY = false; bayangTex.colorSpace = THREE.NoColorSpace; bersama.uBayang = { value: bayangTex }; let saku = null;
  function buatMat(part, dalam) {
    const logam = LOGAM.includes(part), kancing = part === 'Kancing', kain = !logam && !dalam, m = new THREE.MeshPhysicalMaterial({
      color: 0xffffff, roughness: logam ? 0.36 : kancing ? 0.4 : 0.88, metalness: logam ? 0.85 : 0, specularIntensity: logam ? 0.7 : kancing ? 0.6 : 0.2,
      sheen: logam ? 0.01 : 0.6, sheenRoughness: 0.65, sheenColor: new THREE.Color(0.2, 0.2, 0.2), vertexColors: true, normalMap: jahitan, normalScale: new THREE.Vector2(1, -1),
    });
    if (!BERJAHIT.includes(part) || dalam) m.normalScale.set(0, 0); m.name = `${part}_${dalam ? 'Dalam' : 'Luar'}`;
    const polos = !logam && !kancing && part !== 'Rib' && part !== 'PitaResleting' && part !== 'TaliKupluk' && part !== 'Bulu', u = { ...bersama, uKerut: polos ? uKerut : NOL, ...(polos ? { uF90 } : {}), uKain: part === 'Rib' ? { value: ribTex } : uKainLuar, uJahit: { value: dalam ? 0 : KAIN_SAKU.includes(part) ? 2 : part === 'Depan' || part === 'Belakang' ? 1 : 0 }, uGaris: KAIN_SAKU.includes(part) ? { value: garisSaku.tex } : garisKosong, uKainKuat: logam || kancing ? { value: new THREE.Vector2() } : part === 'Rib' ? { value: new THREE.Vector2(0.9, -0.9) } : uKainKuat, uPori: part === 'Rib' ? { value: 0.45 } : NOL, uDesainOn: kain && BERDESAIN.includes(part) ? uDesainOn : NOL };
    m.userData.polos = polos; m.onBeforeCompile = (sh) => pasangShader(sh, u); m.customProgramCacheKey = () => 'jaket-2'; return m;
  }
  for (const p of [...PARTS, 'PitaResleting', 'Logam', 'Tarikan', 'Perekat', 'Bulu', 'Lubang']) mats[p] = { luar: buatMat(p, false), dalam: buatMat(p, true) };
  mats.Lubang.luar.color.set('#1b1b1d');      // lubang tali kupluk
  const matLabel = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, vertexColors: true }); let labelTex = null;
  matLabel.onBeforeCompile = (sh) => { sh.uniforms.uAoPilih = bersama.uAoPilih; sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec2 uAoPilih;').replace('#include <color_fragment>', 'diffuseColor.rgb *= dot( vColor.rg, uAoPilih );'); };
  async function aturKain(id = kini.kain) {
    const t = await muatKain(id), q = KAIN[id]; if (id !== kini.kain) return; t.anisotropy = maxAniso; uKainLuar.value = t; const n = kuatKain(); uKainKuat.value.set(n, -n); uKerut.value = q.kerut; uF90.value = q.f90;
    const khusus = saku?.bahan() || []; for (const x of [...Object.values(mats).flatMap((m) => [m.luar, m.dalam]), ...khusus.map((b) => b.bahan)]) if (x.userData.polos) { x.roughness = q.kasar; x.specularIntensity = q.pantul; } for (const p of PARTS) if (p !== 'Resleting' && colors[p]) for (const b of BAHAN[p] || [p]) kilap(mats[b]); for (const b of khusus) if (!LOGAM.includes(b.part)) kilapSatu(b.bahan);
  }

  // --- model ---
  const model = new THREE.Group(); scene.add(model); const potongan = {}, meshes = [];
  // Draco membulatkan titik tiap bagian sendiri-sendiri (selisih sampai 0,05 mm): titik di sambungan disatukan lagi supaya tidak ada celah rambut.
  const sel = new Int32Array(1 << 20); let kenal = new Float32Array(0), nKenal = 0, isiSel = 0;      // tabel sel 0,5 mm -> titik yang sudah dikenal
  function rapatkan(a) {
    const H = 2000, M = sel.length - 1, b = new Float32Array(nKenal + a.length); b.set(kenal.subarray(0, nKenal)); kenal = b;
    const no = (p, q, r) => (Math.imul(p, 73856093) ^ Math.imul(q, 19349663) ^ Math.imul(r, 83492791)) & M, tepi = (f) => (f < 0.13 ? -1 : f > 0.87 ? 1 : 0);
    for (let i = 0; i < a.length; i += 3) {
      const x = a[i] * H, y = a[i + 1] * H, z = a[i + 2] * H, X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z); let s = no(X, Y, Z), t;
      while ((t = sel[s]) && Math.abs(b[t - 1] - a[i]) + Math.abs(b[t] - a[i + 1]) + Math.abs(b[t + 1] - a[i + 2]) > 1.2e-4) s = (s + 1) & M;
      if (t) { a[i] = b[t - 1]; a[i + 1] = b[t]; a[i + 2] = b[t + 1]; continue; }
      if (isiSel > 700000) continue;
      b[nKenal] = a[i]; b[nKenal + 1] = a[i + 1]; b[nKenal + 2] = a[i + 2]; const p = tepi(x - X), q = tepi(y - Y), r = tepi(z - Z);
      for (let m = 0; m < 8; m++) { if ((m & 1 && !p) || (m & 2 && !q) || (m & 4 && !r)) continue; s = no(X + (m & 1 ? p : 0), Y + (m & 2 ? q : 0), Z + (m & 4 ? r : 0)); while (sel[s]) s = (s + 1) & M; sel[s] = nKenal + 1; isiSel++; }
      nKenal += 3;
    }
  }
  // Ketebalan: medan geser 3D yang kasar (jaket_tebal.bin), dibaca halus dengan spline kuadrat; semua bagian digeser dengan medan yang sama, normalnya dihitung dari turunannya.
  const medan = {}, namaMedan = (k) => info.tebal.khusus?.[k] || info.tebal.berkas, ambilMedan = (n) => { const m = (medan[n] ??= { data: null, janji: null }); return (m.janji ??= fetch(url(n)).then((r) => { if (!r.ok) throw new Error('jaket3d: ketebalan tidak termuat'); return r.arrayBuffer(); }).then((b) => { m.data = new Int16Array(b); }).catch((e) => { m.janji = null; throw e; })); }, muatMedan = (k) => Promise.all([...new Set(daftarModel(k).map(namaMedan))].map(ambilMedan));      // ujung lengan biasa punya medannya sendiri: tidak mengecil di pergelangan
  function tebalkan(mesh, f) {
    const at = mesh.geometry.attributes, u = mesh.userData; if ((u.isi || 0) === f) return; u.P0 ??= at.position.array.slice(); u.N0 ??= at.normal.array.slice(); u.isi = f;
    const P = at.position.array, N = at.normal.array, { P0, N0 } = u;
    if (!f) { P.set(P0); N.set(N0); } else {
      const { asal, jarak: H, n: G, skala } = info.tebal, M = medan[namaMedan(u.potongan)].data, K = f * skala, w = new Float32Array(9), dw = new Float32Array(9), id = new Int32Array(9), kali = [G[1] * G[2] * 3, G[2] * 3, 3], d = new Float64Array(12);
      for (let i = 0; i < P.length; i += 3) {
        for (let a = 0; a < 3; a++) { const x = Math.min(G[a] - 1, Math.max(0, (P0[i + a] - asal[a]) / H)), c = Math.round(x), t = x - c; for (let q = 0; q < 3; q++) id[a * 3 + q] = Math.min(G[a] - 1, Math.max(0, c + q - 1)) * kali[a]; const o = a * 3; w[o] = 0.5 * (0.5 - t) ** 2; w[o + 1] = 0.75 - t * t; w[o + 2] = 0.5 * (0.5 + t) ** 2; dw[o] = t - 0.5; dw[o + 1] = -2 * t; dw[o + 2] = t + 0.5; }
        d.fill(0);
        for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) { const ab = w[a] * w[3 + b], ax = dw[a] * w[3 + b], ay = w[a] * dw[3 + b], j = id[a] + id[3 + b]; for (let c = 0; c < 3; c++) { const s = j + id[6 + c], W = ab * w[6 + c], X = ax * w[6 + c], Y = ay * w[6 + c], Z = ab * dw[6 + c]; for (let e = 0; e < 3; e++) { const m = M[s + e]; d[e] += W * m; d[3 + e] += X * m; d[6 + e] += Y * m; d[9 + e] += Z * m; } } }
        const h = K / H, a = 1 + d[3] * h, b = d[6] * h, c = d[9] * h, e = d[4] * h, g = 1 + d[7] * h, l = d[10] * h, p = d[5] * h, q = d[8] * h, r = 1 + d[11] * h;      // matriks turunan; normal dikali kofaktornya
        P[i] = P0[i] + d[0] * K; P[i + 1] = P0[i + 1] + d[1] * K; P[i + 2] = P0[i + 2] + d[2] * K; const x = N0[i], y = N0[i + 1], z = N0[i + 2];
        const X = (g * r - l * q) * x + (l * p - e * r) * y + (e * q - g * p) * z, Y = (c * q - b * r) * x + (a * r - c * p) * y + (b * p - a * q) * z, Z = (b * l - c * g) * x + (c * e - a * l) * y + (a * g - b * e) * z, L = Math.hypot(X, Y, Z) || 1; N[i] = X / L; N[i + 1] = Y / L; N[i + 2] = Z / L;
      }
    }
    at.position.needsUpdate = at.normal.needsUpdate = true; mesh.geometry.computeBoundingSphere(); mesh.geometry.computeBoundingBox();
  }
  async function pasangModel(k) {
    const root = (await ambilModel(k)).scene; if (potongan[k]) return;
    const isi = []; root.traverse((c) => { if (c.isMesh) isi.push(c); });
    for (const c of isi) {
      const [part, sisi] = c.material.name.split('_'), label = part === 'Label'; c.material.dispose();
      if (label && sisi === 'Dalam') { c.visible = false; continue; }
      c.material = label ? matLabel : mats[part][sisi === 'Dalam' ? 'dalam' : 'luar']; if (BERDESAIN.includes(part) && part !== 'Saku' && sisi !== 'Dalam') rapatkan(c.geometry.attributes.position.array);
      c.userData = { part, outer: sisi !== 'Dalam', potongan: k }; c.castShadow = c.receiveShadow = shadows; meshes.push(c);
    }
    for (const c of isi) if (c.userData.part === 'Depan' || c.userData.part === 'PitaResleting') {      // tepi resleting: tanpa garis bayangan di kiri kanannya
      const P = c.geometry.attributes.position, C = c.geometry.attributes.color; if (!C) continue;
      for (let i = 0; i < C.count; i++) { const t = Math.min(1, Math.max(0, (Math.abs(P.getX(i)) - 0.03) / 0.05)), w = t * t * (3 - 2 * t); if (w < 1) { C.setX(i, 1 + (C.getX(i) - 1) * w); C.setY(i, 1 + (C.getY(i) - 1) * w); } } C.needsUpdate = true;
    }
    root.visible = false; potongan[k] = root; model.add(root);
  }
  for (const k of daftarModel()) await pasangModel(k); if (isiTebal(kini)) await muatMedan(kini);
  const kotak = () => { const b = new THREE.Box3(); for (const k of daftarModel(kini)) b.union(new THREE.Box3().setFromObject(potongan[k])); return b; };
  model.position.sub(kotak().getCenter(new THREE.Vector3())); model.updateMatrixWorld(true);
  const terapkan = () => { const d = daftarModel(kini); for (const k in potongan) potongan[k].visible = k === 'saku' || d.includes(k); const f = isiTebal(kini); saku?.pasangBentuk(kini.bawah, f); for (const m of meshes) if (d.includes(m.userData.potongan)) tebalkan(m, f); bersama.uAoPilih.value.set(...(kini.kerah === 'kemeja' ? [1, 0] : [0, 1])); relief.gen++; }; terapkan();
  // Ganti bentuk: { kerah, kupluk, keadaan, lengan, bawah, kain, ketebalan }, boleh sebagian. Mengembalikan pilihan yang terpasang. Panggilan yang lebih baru menang.
  let mintaan = null, giliran = 0;
  async function setPilihan(baru) {
    const tujuan = (mintaan = rapikan(mintaan || kini, baru)), no = ++giliran;
    try { await Promise.all([...daftarModel(tujuan).map(ambilModel), muatKain(tujuan.kain), saku.muatPermukaan(tujuan.bawah), isiTebal(tujuan) ? muatMedan(tujuan) : null]); for (const k of daftarModel(tujuan)) await pasangModel(k); } catch (e) { if (no === giliran) mintaan = null; throw e; }
    if (no !== giliran) return getPilihan();
    kini = tujuan; mintaan = null; const t0 = ukuran.y; terapkan(); await aturKain(); updateDesign(); const c = ukur(); if (Math.abs(ukuran.y - t0) > 0.03) gerak(camera.position.clone().sub(controls.target), c, 450); requestRender(); return getPilihan();
  }
  const getPilihan = () => ({ ...kini });

  // --- bingkai kamera ---
  let ukuran = new THREE.Vector3(), viewAnim = null, dirty = true, siap = false;
  const requestRender = () => { dirty = true; }, panMin = new THREE.Vector3(), panLim = new THREE.Vector3(), batas = new THREE.Vector3();      // titik pusat pandangan tidak bisa keluar dari jaketnya
  function ukur() { const b = kotak(); panMin.copy(b.min); panLim.copy(b.max); b.getSize(ukuran); return b.getCenter(new THREE.Vector3()); }
  const fitDist = () => Math.max(ukuran.y * 1.24, (ukuran.x * 1.14) / camera.aspect) / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) + ukuran.z * 0.35;
  function resize() { const w = container.clientWidth || 1, h = container.clientHeight || 1; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); requestRender(); }
  const ro = new ResizeObserver(resize); ro.observe(container); resize(); controls.target.copy(ukur());
  const arah = (nm) => new THREE.Vector3(...(VIEWS[nm] || VIEWS.depan)).normalize();
  function setViewNow(nm) { viewAnim = null; controls.target.copy(ukur()); camera.position.copy(controls.target).addScaledVector(arah(nm), fitDist()); controls.update(); requestRender(); }
  setViewNow('depan'); controls.addEventListener('change', requestRender);
  renderer.setAnimationLoop((t) => {
    if (!siap) return;
    if (viewAnim) viewAnim(t); else { batas.copy(controls.target).clamp(panMin, panLim).sub(controls.target); controls.target.add(batas); camera.position.add(batas); }
    const moved = controls.update(); if (dirty || moved || viewAnim) { gambarLayar(); dirty = false; }
  });
  function gambarLayar() { rig.quaternion.copy(camera.quaternion); const d = camera.position.clone().sub(controls.target); scene.environmentRotation.set(0, Math.atan2(d.x, d.z), 0); renderer.render(scene, camera); }      // cahaya ruangan ikut berputar bersama kamera
  function gerak(keArah, keTarget, ms) {
    const tg0 = controls.target.clone(), from = camera.position.clone().sub(tg0), to = keArah.clone().setLength(fitDist()), p = new THREE.Vector3(); let t0 = null;
    viewAnim = (t) => { t0 ??= t; const q = Math.min(1, (t - t0) / Math.max(1, ms)), e = q < 0.5 ? 2 * q * q : 1 - (-2 * q + 2) ** 2 / 2; controls.target.lerpVectors(tg0, keTarget, e); orbitLerp(from, to, e, p); camera.position.copy(controls.target).add(p); if (q >= 1) viewAnim = null; };
  }
  function setView(nm, ms = 650) { gerak(arah(nm), ukur(), ms); }

  // --- warna ---
  const colors = {}, sendiri = {}, PUTIH = new THREE.Color(1, 1, 1);
  const kilapSatu = (m) => m.sheenColor.copy(m.color).lerp(PUTIH, 0.5).multiplyScalar(KAIN[kini.kain].kilap);
  function kilap(m) { m.dalam.sheenColor.copy(kilapSatu(m.luar)).multiplyScalar(0.7); }
  function setPartColor(part, hex) {
    if (!PARTS.includes(part)) return; sendiri[part] = hex || null; hex = hex || colors[IKUT[part]] || (part === 'Resleting' ? '#c4c6c9' : '#f5f5f3'); colors[part] = hex;
    for (const b of BAHAN[part] || [part]) { const m = mats[b]; m.luar.color.set(hex); if (b === 'PitaResleting') m.luar.color.multiplyScalar(0.8); m.dalam.color.set(hex).multiplyScalar(0.92); if (part !== 'Resleting') kilap(m); }
    for (const [p, dari] of Object.entries(IKUT)) if (dari === part && !sendiri[p]) setPartColor(p, null);
    requestRender();
  }
  for (const p of PARTS) setPartColor(p, o.colors[p] || null);
  await aturKain();

  // --- saku (saku.js) ---
  const warnaiSaku = (m, part, hex) => { m.color.set(hex); if (LOGAM.includes(part)) return; const q = KAIN[kini.kain]; if (m.userData.polos) { m.roughness = q.kasar; m.specularIntensity = q.pantul; } kilapSatu(m); };
  saku = await buatSaku({ S, url, loader, shadows, meshes, mats, buatMat, warnai: warnaiSaku, tebalkan, lupakan: (geo) => relief.segitiga.delete(geo), berubah: (kotor) => { if (kotor) { relief.gen++; if (fx.relief.length) updateDesign(); } requestRender(); }, garisBadan, garisSaku, bayangTex });
  model.add(saku.grup); potongan.saku = saku.grup; await saku.muatPermukaan(kini.bawah); saku.pasangBentuk(kini.bawah, isiTebal(kini)); await saku.api.setSaku(o.saku);

  // --- desain ---
  function siapkanFx() {                    // kanvas peta efek dibuat saat pertama kali dipakai
    if (fx.A) return; fx.A = kanvasBaru(); fx.B = kanvasBaru(); fx.texA.dispose(); fx.texB.dispose(); fx.texA = new THREE.CanvasTexture(fx.A); fx.texB = new THREE.CanvasTexture(fx.B);
    for (const t of [fx.texA, fx.texB]) { t.flipY = false; t.colorSpace = THREE.NoColorSpace; }
    fx.texA.anisotropy = Math.min(4, maxAniso); fx.texB.magFilter = fx.texB.minFilter = THREE.NearestFilter; fx.texB.generateMipmaps = false; bersama.uFxA.value = fx.texA; bersama.uFxB.value = fx.texB;
  }
  function updateDesign() {
    if (fx.sig !== fx.sigLama) {            // peta efek hanya digambar dan diunggah ulang bila gambar bertekniknya berubah
      fx.sigLama = fx.sig; if (fx.n) siapkanFx();
      if (fx.A) {
        const a = fx.A.getContext('2d'), b = fx.B.getContext('2d'); a.fillStyle = 'rgb(128,128,0)'; a.fillRect(0, 0, fx.A.width, fx.A.height); b.fillStyle = '#000'; b.fillRect(0, 0, fx.B.width, fx.B.height);
        a.imageSmoothingEnabled = true; a.imageSmoothingQuality = 'high'; b.imageSmoothingEnabled = false; for (const op of fx.ops) op(a, b); fx.texA.needsUpdate = fx.texB.needsUpdate = true;
      }
      bersama.uFxOn.value = fx.n ? 1 : 0;
    }
    const rs = fx.relief.map((r) => `${r.bahan.versi}:${r.x},${r.y},${Math.round(r.w)},${Math.round(r.h)},${r.rot}`).join(';') + '#' + relief.gen;
    if (rs !== relief.sig) { relief.sig = rs; clearTimeout(relief.timer); for (const m of relief.grup) m.visible = false; if (!fx.relief.some((r) => r.draft)) relief.timer = setTimeout(() => { bangunRelief(); requestRender(); }, 120); }      // bordir timbul dibangun sesaat setelah desain berhenti berubah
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
  const PRIORITAS = { Saku: 2, TutupSaku: 3 };      // UV yang bertumpuk: lapisan paling luar yang dipakai
  function bangunRelief() {
    hapusRelief();
    const k = pxPerCm, N = S * k, MMuv = 1 / (S * 10), sumber = meshes.filter((m) => m.userData.outer && BERDESAIN.includes(m.userData.part) && potongan[m.userData.potongan].visible);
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
        const lap = new THREE.Mesh(geo, m.material); lap.name = 'BordirTimbul'; lap.receiveShadow = m.receiveShadow; lap.castShadow = false; lap.visible = uDesainOn.value > 0.5;
        m.add(lap); relief.grup.push(lap);
      });
    }
  }
  function clearDesign() { designCtx.clearRect(0, 0, designCanvas.width, designCanvas.height); fx.ops = []; fx.n = 0; fx.sig = ''; fx.relief = []; }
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
        try { baru.bahan = buatBahanFx(src, w, h, { pxPerMm: k / 10, ...berat }); } catch (e) { console.warn('jaket3d: efek teknik dilewati untuk gambar ini', e); }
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
  function panelAt(xCm, yCm) { for (const [id, p] of Object.entries(info.pola)) { const [x, y, w, h] = p.rect_cm; if (xCm >= x && xCm <= x + w && yCm >= y && yCm <= y + h) return id; } return null; }
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  function pick(clientX, clientY) {
    const r = renderer.domElement.getBoundingClientRect(); ndc.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1); ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects(meshes.filter((m) => potongan[m.userData.potongan].visible), false)[0]; if (!hit || !hit.object.userData.outer || !BERDESAIN.includes(hit.object.userData.part) || !hit.uv) return null;
    const xCm = hit.uv.x * S, yCm = hit.uv.y * S, d = hit.object.userData; return { saku: d.saku ?? null, cermin: !!d.cermin, u: hit.uv.x, v: hit.uv.y, xCm, yCm, part: hit.object.userData.part, pola: panelAt(xCm, yCm), point: hit.point };
  }
  function screenshot({ scale = 2, type = 'image/png' } = {}) {
    const w = container.clientWidth, h = container.clientHeight, pr = renderer.getPixelRatio(); renderer.setPixelRatio(Math.min(4, pr * scale)); renderer.setSize(w, h, false); gambarLayar();
    const data = renderer.domElement.toDataURL(type); renderer.setPixelRatio(pr); renderer.setSize(w, h, false); requestRender(); return data;
  }
  async function setLabelLogo(src) { const t = typeof src === 'string' ? await tl.loadAsync(src) : src ? new THREE.CanvasTexture(src) : null; if (t) { t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = maxAniso; } labelTex?.dispose(); labelTex = matLabel.map = t; matLabel.needsUpdate = true; requestRender(); }
  if (o.labelLogo) await setLabelLogo(o.labelLogo === 'auto' ? url(info.label.gambar) : o.labelLogo).catch((e) => console.warn('jaket3d: gambar label tidak termuat', e));

  function dispose() {
    clearTimeout(relief.timer); renderer.setAnimationLoop(null); saku.dispose(); ro.disconnect(); controls.dispose(); draco.dispose(); hapusRelief(); for (const m of meshes) m.geometry.dispose(); for (const m of Object.values(mats)) { m.luar.dispose(); m.dalam.dispose(); } matLabel.dispose();
    for (const t of Object.values(texKain)) t.then((x) => x.dispose(), () => {}); [jahitan, ribTex, belangTex, designTex, labelTex, fx.texA, fx.texB, scene.environment].forEach((t) => t?.dispose()); pmrem.dispose(); renderer.dispose(); renderer.domElement.remove();
  }
  await renderer.compileAsync(scene, camera); siap = true; requestRender();

  return {
    info, PARTS, renderer, scene, camera, controls, model, setPilihan, getPilihan, infoSaku: saku.info, ...saku.api,
    setPartColor, getColors: () => ({ ...colors }), designCanvas, designCtx, pxPerCm, clearDesign, drawLayer, updateDesign, pick, panelAt, setView, setViewNow, screenshot, setLabelLogo, requestRender, dispose,
  };
}
