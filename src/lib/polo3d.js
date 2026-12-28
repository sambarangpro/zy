// polo3d.js: penampil kaos polo 3D untuk studio desain. Butuh three.js r163 ke atas (diuji dengan r187). Tidak bergantung pada React/Vue.
//
//   const polo = await createPolo3D(document.getElementById('viewer'), { baseUrl: '/models/polo/' });
//   polo.setPartColor('Depan', '#14284b');       // bagian: lihat PARTS; null = kembali mengikuti bawaannya
//   await polo.setOpening('ritsleting');         // 'kancing2' | 'kancing3' | 'ritsleting'
//   await polo.setFabric('combed');              // 'polo' | 'combed'
//   await polo.setSleeve('panjang');             // 'pendek' | 'panjang'
//   await polo.setCuff('rib');                   // 'biasa' (kelim polos) | 'rib' (warnanya bagian 'Manset')
//   polo.setStripe('Kerah', '#ffffff');        // garis warna yang dirajut di 'Kerah' atau 'Manset'; null = tanpa garis
//   await polo.setPocket(true);                  // saku tempel dada kiri
//   polo.clearDesign(); polo.drawLayer(gambar, { x, y, w, pola: 'depan', technique: 'bordir' }); polo.updateDesign();      // cm di bidang pola

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { TECHNIQUES, STITCHES, THREAD_SIZES, analyzeColors, buatBahanFx, srcSize, ukuranBenang, GLSL_DEKLARASI, GLSL_DESAIN } from './teknik.js';
export { TECHNIQUES, STITCHES, THREAD_SIZES, analyzeColors };

export const PARTS = ['Depan', 'Belakang', 'LenganKanan', 'LenganKiri', 'Kerah', 'Manset', 'Saku', 'Kancing'];
const IKUT = { Manset: 'Kerah', Saku: 'Depan' };                                                   // tanpa warna sendiri: mengikuti bagian ini
const BAHAN = { Depan: ['Depan', 'Sisip'], Kancing: ['Kancing', 'Benang', 'PitaResleting'] };      // Sisip: lapisan bawah belahan dan sisi dalam saku
const BAHAN_TETAP = { Logam: '#c9ccd0', Tarikan: '#eeeeec', Lubang: '#101010' };                   // kepala resleting, tarikannya, lubang kancing
const BERDESAIN = ['Depan', 'Belakang', 'LenganKanan', 'LenganKiri', 'Saku'];
const VIEWS = { depan: [0, 0.05, 1], belakang: [0, 0.05, -1], kiri: [1, 0.16, 0.10], kanan: [-1, 0.16, 0.10] };      // arah kamera (three: depan menghadap +z, kiri pemakai = +x)
const KAIN = { polo: { kuat: 0.8, pori: 0.2, kasar: 0.9, kilap: 0.26 }, combed: { kuat: 0.6, pori: 0, kasar: 0.92, kilap: 0.3 } };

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
  const px = new Uint8Array(N * 4);
  const norm = (v) => { let m = 0, q = 0; for (let i = 0; i < N; i++) m += v[i]; m /= N; for (let i = 0; i < N; i++) { v[i] -= m; q += v[i] * v[i]; } q = Math.sqrt(q / N) || 1; for (let i = 0; i < N; i++) v[i] /= q; };
  norm(a); norm(b);
  for (let i = 0; i < N; i++) { px[i * 4] = Math.max(0, Math.min(255, 127.5 + a[i] * 40)); px[i * 4 + 1] = Math.max(0, Math.min(255, 127.5 + b[i] * 40)); px[i * 4 + 3] = 255; }
  const t = new THREE.DataTexture(px, n, n, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.NoColorSpace; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}

// Satu program shader untuk semua kain (luar, dalam, kerah, rib, kancing); bedanya hanya nilai uniform. Tanpa hash sin() dan tanpa turunan (dFdx) di dalam cabang, supaya tampil benar di GPU iPad.
function pasangShader(shader, u) {
  Object.assign(shader.uniforms, u);
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>
uniform sampler2D uDesain; uniform float uDesainOn; uniform vec4 uDesainUv;
uniform sampler2D uKain; uniform float uUlang; uniform float uSisi; uniform vec2 uKainKuat; uniform float uPori;
uniform sampler2D uBelang; uniform vec2 uBelangUlang; uniform float uBelangKuat; uniform float uAO; uniform float uAOLangsung;
uniform vec4 uLis; uniform vec3 uLisWarna;      // garis rajutan: uv tepi (cm), jarak dari tepi, lebar, nyala
vec4 jKain = vec4( 0.5, 0.5, 0.0, 1.0 );
${GLSL_DEKLARASI}`)
    .replace('#include <map_fragment>', `${GLSL_DESAIN}
	{
		vec4 g1 = texture2D( uBelang, vNormalMapUv * uBelangUlang.x ), g2 = texture2D( uBelang, vNormalMapUv * uBelangUlang.y + vec2( 0.37, 0.61 ) );
		float serat = uBelangKuat * ( ( g1.r - 0.5 ) * 0.20 + ( g1.g - 0.5 ) * 0.10 + ( g2.r - 0.5 ) * 0.10 );
		jKain = texture2D( uKain, vNormalMapUv * uUlang );
		diffuseColor.rgb = ( diffuseColor.rgb * 0.985 + 0.015 ) * ( 1.0 + serat );                     // kain hitam pun memantulkan sedikit cahaya
		float lisY = vNormalMapUv.y * uSisi - uLis.x - uLis.y, lisE = clamp( fwidth( lisY ), 0.015, 0.3 );
		diffuseColor.rgb = mix( diffuseColor.rgb, uLisWarna * ( 1.0 + serat ), uLis.w * smoothstep( -lisE, lisE, lisY ) * ( 1.0 - smoothstep( uLis.z - lisE, uLis.z + lisE, lisY ) ) );
		diffuseColor.rgb = mix( diffuseColor.rgb, dz.rgb * ( 1.0 + 0.35 * serat * ( 1.0 - fxFlat * step( 0.001, fxK ) ) ), inkA );
		diffuseColor.rgb *= ( 1.0 - uPori * jKain.b * ( 1.0 - fxFlat * fxK ) ) * ( 1.0 - 0.8 * fxAO );      // lekuk kain polo
	}`)
    .replace('#include <color_fragment>', '')
    .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n\troughnessFactor = mix( roughnessFactor, fxRough, fxK );')
    .replace('#include <normal_fragment_maps>', `
#if defined( USE_NORMALMAP_TANGENTSPACE )
	vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;
	mapN.z = sqrt( max( 0.0, 1.0 - dot( mapN.xy, mapN.xy ) ) );
	mapN.xy *= normalScale;
	mapN.xy += ( jKain.xy * 2.0 - 1.0 ) * uKainKuat * ( 1.0 - max( 0.25 * inkA, fxFlat * fxK ) );
	mapN = normalize( vec3( mapN.xy + fxN * mapN.z, mapN.z ) );
	normal = normalize( tbn * mapN );
#endif`)
    .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
	material.specularF90 = min( material.specularF90, 0.06 );      // kain tidak memantul putih di sudut sangat miring (tepi lengan dan badan)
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
	float jAO = mix( 1.0, vColor.r, uAO ), jAOl = mix( 1.0, jAO, uAOLangsung );
	reflectedLight.indirectDiffuse *= jAO; reflectedLight.indirectSpecular *= jAO; reflectedLight.directDiffuse *= jAOl; reflectedLight.directSpecular *= jAOl;
	#ifdef USE_SHEEN
		sheenSpecularIndirect *= jAO; sheenSpecularDirect *= jAOl;
	#endif
#endif`);
}

export async function createPolo3D(container, options = {}) {
  const o = {
    baseUrl: './', dracoDecoderPath: 'https://www.gstatic.com/draco/versioned/decoders/1.5.7/',
    quality: 'auto',                     // 'auto' | '2k' | '4k'
    pxPerCm: 0,                          // resolusi kanvas desain; 0 = otomatis (24 px/cm di komputer, 16 di HP dan tablet)
    opening: 'kancing2', fabric: 'polo', sleeve: 'pendek', cuff: 'biasa', pocket: false,
    shadows: 'auto', labelLogo: 'auto',  // gambar 5:6 untuk label leher; 'auto' = label ZY Clothes
    colors: {}, stripes: {}, fabricStrength: 1, aoStrength: 0.9,
    ...options,
  };
  const coarse = matchMedia('(pointer: coarse)').matches, hi = o.quality === '4k' || (o.quality === 'auto' && !coarse), shadows = o.shadows === 'auto' ? !coarse : !!o.shadows;
  const base = new URL(o.baseUrl, location.href), url = (p) => new URL(p, base).href;

  // --- semua berkas awal diminta sekaligus ---
  const draco = new DRACOLoader(); draco.setDecoderPath(o.dracoDecoderPath); draco.preload();
  const loader = new GLTFLoader(); loader.setDRACOLoader(draco);
  const muat = {}, ambilModel = (k) => (muat[k] ??= loader.loadAsync(url(`polo_${k}_draco.glb`)).catch((e) => { delete muat[k]; throw e; }));
  const modelLengan = (p) => `lengan_${p.lengan}${p.ujung === 'rib' ? '_rib' : ''}`, info = await fetch(url('polo.json')).then((r) => { if (!r.ok) throw new Error('polo3d: polo.json tidak ditemukan'); return r.json(); }), S = info.atlas.sisi_cm, KV = info.kanvas;
  const sah = (l, id, bawaan) => (l.some((p) => p.id === id) ? id : bawaan);
  let kini = { bukaan: sah(info.bukaan, o.opening, 'kancing2'), kain: sah(info.kain, o.fabric, 'polo'), lengan: sah(info.lengan, o.sleeve, 'pendek'), ujung: sah(info.ujung_lengan, o.cuff, 'biasa'), saku: !!o.pocket };
  const daftarModel = (p) => [p.bukaan, modelLengan(p), ...(p.saku ? ['saku'] : [])];
  daftarModel(kini).forEach((k) => ambilModel(k).catch(() => {}));

  const tl = new THREE.TextureLoader(); let maxAniso = 1;
  const loadTex = async (p, ulang) => { const t = await tl.loadAsync(url(p)); t.flipY = false; t.colorSpace = THREE.NoColorSpace; t.anisotropy = maxAniso; if (ulang) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };
  const bukaGambar = (src) => new Promise((ok, gagal) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => ok(i); i.onerror = () => gagal(new Error('polo3d: gagal memuat ' + src)); i.src = src; }), gambarTambal = {};
  /** Peta jahitan untuk satu pilihan: jahitan badan dan lengan, ditimpa potongan garis leher + belahan, dan jahitan saku. */
  async function muatJahitan(p) {
    const T = [info.bukaan.find((d) => d.id === p.bukaan).tambal, ...(p.saku ? [info.saku.tambal] : [])], [im, ...g] = await Promise.all([bukaGambar(url(info.tekstur.jahitan[p.lengan][hi ? '4k' : '2k'])), ...T.map((t) => (gambarTambal[t.gambar] ??= bukaGambar(url(t.gambar)).catch((e) => { delete gambarTambal[t.gambar]; throw e; })))]);
    const c = document.createElement('canvas'), x = c.getContext('2d'), f = im.width / 4096; c.width = im.width; c.height = im.height; x.drawImage(im, 0, 0); x.imageSmoothingQuality = 'high';
    T.forEach((t, i) => { for (const [sx, sy, w, h, dx, dy] of t.biasa) x.drawImage(g[i], sx, sy, w, h, dx * f, dy * f, w * f, h * f); });
    const q = new THREE.CanvasTexture(c); q.flipY = false; q.colorSpace = THREE.NoColorSpace; q.anisotropy = maxAniso; return q;
  }
  const texKain = {}, muatKain = (id) => (texKain[id] ??= loadTex(info.kain.find((d) => d.id === id).gambar, true).catch((e) => { delete texKain[id]; throw e; }));
  const janji = [muatJahitan(kini), muatKain(kini.kain), loadTex(info.tekstur.rib, true), loadTex(info.tekstur.dalam, true)];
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
  if (shadows) { key.castShadow = true; key.shadow.mapSize.set(2048, 2048); Object.assign(key.shadow.camera, { left: -0.55, right: 0.55, top: 0.55, bottom: -0.55, near: 0.5, far: 8 }); key.shadow.bias = -0.0004; key.shadow.normalBias = 0.010; key.shadow.radius = 3; }

  // --- kanvas desain ---
  maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const pxPerCm = o.pxPerCm || (coarse ? 16 : 24), kanvasBaru = () => Object.assign(document.createElement('canvas'), { width: Math.round(KV.w_cm * pxPerCm), height: Math.round(KV.h_cm * pxPerCm) });
  const designCanvas = kanvasBaru(), designCtx = designCanvas.getContext('2d'), designTex = new THREE.CanvasTexture(designCanvas);
  designTex.flipY = false; designTex.colorSpace = THREE.NoColorSpace; designTex.premultiplyAlpha = true; designTex.anisotropy = maxAniso;      // sRGB diurai di shader
  const satuTitik = (...w) => { const t = new THREE.DataTexture(new Uint8Array([...w, 255]), 1, 1); t.needsUpdate = true; return t; };
  const fx = { A: null, B: null, texA: satuTitik(128, 128, 0), texB: satuTitik(0, 0, 0), ops: [], n: 0, sig: '', sigLama: '', cache: new WeakMap(), relief: [] }, relief = { grup: [], sig: '', gen: 0, timer: 0, segitiga: new WeakMap() };

  let [jahitan, kainTex, ribTex, dalamTex] = await Promise.all(janji);
  for (const t of [jahitan, kainTex, ribTex, dalamTex]) t.anisotropy = maxAniso;
  const belangTex = buatBelang(256), kuatKain = () => KAIN[kini.kain].kuat * o.fabricStrength;
  const uKainKuat = { value: new THREE.Vector2() }, uPori = { value: 0 }, uDesainOn = { value: 1 }, NOL = { value: 0 }, uKainLuar = { value: kainTex };
  const bersama = {
    uDesain: { value: designTex }, uDesainUv: { value: new THREE.Vector4(S / KV.w_cm, S / KV.h_cm, -KV.x_cm / KV.w_cm, -KV.y_cm / KV.h_cm) }, uUlang: { value: S / info.tekstur.tile_cm }, uSisi: { value: S }, uBelang: { value: belangTex }, uBelangUlang: { value: new THREE.Vector2(S / 9, S / 41) },
    uBelangKuat: { value: 0.28 }, uAO: { value: o.aoStrength }, uAOLangsung: { value: 0.45 }, uFxA: { value: fx.texA }, uFxB: { value: fx.texB }, uFxOn: { value: 0 }, uFxMm: { value: S * 10 },
  };

  // --- material: satu program, nilai uniform berbeda per bagian ---
  const mats = {}, GR = info.tekstur.garis, TANPA_LIS = { uLis: { value: new THREE.Vector4(0, 0, 0, 0) }, uLisWarna: { value: new THREE.Color() } };
  const lis = Object.fromEntries([['Kerah', 10], ['Manset', 60]].map(([p, y]) => { const uLis = { value: new THREE.Vector4(y, GR.jarak_cm, GR.lebar_cm, 0) }; return [p, { luar: { uLis, uLisWarna: { value: new THREE.Color() } }, dalam: { uLis, uLisWarna: { value: new THREE.Color() } } }]; }));      // y = letak tepi di bidang uv (cm)
  function buatMat(part, dalam) {
    const rib = part === 'Kerah' || part === 'Manset', keras = part === 'Kancing' || part in BAHAN_TETAP, kain = !dalam && !rib && !keras, m = new THREE.MeshPhysicalMaterial({
      color: 0xffffff, roughness: part === 'Kancing' ? 0.32 : keras ? 0.38 : 0.88, metalness: part === 'Logam' ? 0.85 : 0, specularIntensity: keras ? 0.6 : 0.2,
      sheen: keras ? 0.01 : 0.6, sheenRoughness: 0.65, sheenColor: new THREE.Color(0.2, 0.2, 0.2), vertexColors: true, normalMap: jahitan, normalScale: new THREE.Vector2(1, -1),
    });
    if (!BERDESAIN.includes(part) || dalam) m.normalScale.set(0, 0); m.name = `${part}_${dalam ? 'Dalam' : 'Luar'}`;
    const u = { ...bersama, ...(rib ? lis[part][dalam ? 'dalam' : 'luar'] : TANPA_LIS), uKain: kain ? uKainLuar : { value: dalam ? dalamTex : ribTex }, uKainKuat: kain ? uKainKuat : { value: keras ? new THREE.Vector2() : new THREE.Vector2(0.7, -0.7) }, uPori: kain ? uPori : NOL, uDesainOn: !dalam && BERDESAIN.includes(part) ? uDesainOn : NOL };
    m.onBeforeCompile = (sh) => pasangShader(sh, u); m.customProgramCacheKey = () => 'polo-2'; return m;
  }
  for (const p of [...PARTS, 'Sisip', 'Benang', 'PitaResleting', ...Object.keys(BAHAN_TETAP)]) mats[p] = { luar: buatMat(p, false), dalam: buatMat(p, true) };
  for (const [p, w] of Object.entries(BAHAN_TETAP)) mats[p].luar.color.set(w);
  const matLabel = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, vertexColors: true }); let labelTex = null;
  function aturKain() {
    const k = KAIN[kini.kain], n = kuatKain(); uKainLuar.value = kainTex; uKainKuat.value.set(n, -n); uPori.value = k.pori * o.fabricStrength;
    for (const p of ['Depan', 'Belakang', 'LenganKanan', 'LenganKiri', 'Saku', 'Sisip']) { mats[p].luar.roughness = k.kasar; if (colors[p === 'Sisip' ? 'Depan' : p]) kilap(mats[p]); }
  }

  // --- model ---
  const model = new THREE.Group(); scene.add(model); const potongan = {}, meshes = [];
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
    const root = (await ambilModel(k)).scene; if (potongan[k]) return;
    const isi = []; root.traverse((c) => { if (c.isMesh) isi.push(c); });
    for (const c of isi) {
      const [part, sisi] = c.material.name.split('_'), label = part === 'Label'; c.material.dispose();
      if (label && sisi === 'Dalam') { c.visible = false; continue; }
      c.material = label ? matLabel : mats[part][sisi === 'Dalam' ? 'dalam' : 'luar']; if (BERDESAIN.includes(part) && part !== 'Saku' && sisi !== 'Dalam') rapatkan(c.geometry.attributes.position.array);
      c.userData = { part, outer: sisi !== 'Dalam', potongan: k }; c.castShadow = c.receiveShadow = shadows; meshes.push(c);
    }
    root.visible = false; potongan[k] = root; model.add(root);
  }
  await Promise.all(daftarModel(kini).map(pasangModel));
  const kotak = () => { const b = new THREE.Box3(); for (const k of daftarModel(kini)) b.union(new THREE.Box3().setFromObject(potongan[k])); return b; };
  model.position.sub(kotak().getCenter(new THREE.Vector3())); model.updateMatrixWorld(true);
  const terapkan = () => { const d = daftarModel(kini); for (const k in potongan) potongan[k].visible = d.includes(k); relief.gen++; }; terapkan();

  // --- bingkai kamera ---
  let ukuran = new THREE.Vector3(), viewAnim = null, dirty = true, siap = false;
  const requestRender = () => { dirty = true; }, panMin = new THREE.Vector3(), panLim = new THREE.Vector3(), batas = new THREE.Vector3();      // titik pusat pandangan tidak bisa keluar dari kaosnya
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
  function kilap(m) { const c = m.luar.color.clone().lerp(PUTIH, 0.5).multiplyScalar(KAIN[kini.kain].kilap); m.luar.sheenColor.copy(c); m.dalam.sheenColor.copy(c).multiplyScalar(0.7); }
  function setPartColor(part, hex) {
    if (!PARTS.includes(part)) return; sendiri[part] = hex || null; hex = hex || colors[IKUT[part]] || (part === 'Kancing' ? '#f1efe9' : '#f5f5f3'); colors[part] = hex;
    for (const b of BAHAN[part] || [part]) { const m = mats[b]; m.luar.color.set(hex); if (b === 'PitaResleting') m.luar.color.multiplyScalar(0.4); m.dalam.color.set(hex).multiplyScalar(0.86); if (b !== 'Kancing') kilap(m); }
    for (const [p, dari] of Object.entries(IKUT)) if (dari === part && !sendiri[p]) setPartColor(p, null);
    requestRender();
  }
  for (const p of PARTS) setPartColor(p, o.colors[p] || null);
  const garis = { Kerah: null, Manset: null };
  function setStripe(part, hex) {
    if (!(part in garis)) return; garis[part] = hex || null; const l = lis[part]; l.luar.uLis.value.w = hex ? 1 : 0;
    if (hex) { l.luar.uLisWarna.value.set(hex); l.dalam.uLisWarna.value.set(hex).multiplyScalar(0.86); } requestRender();
  }
  for (const p in garis) setStripe(p, o.stripes[p]);
  aturKain();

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
  const PRIORITAS = { Saku: 2 };      // UV yang bertumpuk: lapisan paling luar yang dipakai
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
        try { baru.bahan = buatBahanFx(src, w, h, { pxPerMm: k / 10, ...berat }); } catch (e) { console.warn('polo3d: efek teknik dilewati untuk gambar ini', e); }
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
    const xCm = hit.uv.x * S, yCm = hit.uv.y * S; return { u: hit.uv.x, v: hit.uv.y, xCm, yCm, part: hit.object.userData.part, pola: panelAt(xCm, yCm), point: hit.point };
  }
  function screenshot({ scale = 2, type = 'image/png' } = {}) {
    const w = container.clientWidth, h = container.clientHeight, pr = renderer.getPixelRatio(); renderer.setPixelRatio(Math.min(4, pr * scale)); renderer.setSize(w, h, false); gambarLayar();
    const data = renderer.domElement.toDataURL(type); renderer.setPixelRatio(pr); renderer.setSize(w, h, false); requestRender(); return data;
  }
  async function setLabelLogo(src) { const t = typeof src === 'string' ? await tl.loadAsync(src) : src ? new THREE.CanvasTexture(src) : null; if (t) { t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = maxAniso; } labelTex?.dispose(); labelTex = matLabel.map = t; matLabel.needsUpdate = true; requestRender(); }
  if (o.labelLogo) await setLabelLogo(o.labelLogo === 'auto' ? url(info.label.gambar) : o.labelLogo).catch((e) => console.warn('polo3d: gambar label tidak termuat', e));

  // --- pilihan: yang terakhir diminta yang dipakai, dan dua tombol yang ditekan berurutan tetap berlaku keduanya ---
  let antre = 0, tujuan = { ...kini };
  async function ganti(ubah) {
    tujuan = { ...tujuan, ...ubah }; const p = tujuan, no = ++antre, petaSama = ['bukaan', 'lengan', 'saku'].every((k) => p[k] === kini[k]);
    let st = null; try { [st] = await Promise.all([petaSama ? null : muatJahitan(p), muatKain(p.kain), ...daftarModel(p).map(pasangModel)]); } catch (e) { if (no === antre) tujuan = { ...kini }; throw e; }
    if (no !== antre) { st?.dispose(); return; }
    kini = p; kainTex = await texKain[p.kain]; kainTex.anisotropy = maxAniso;
    if (st) { const lama = jahitan; jahitan = st; for (const m of Object.values(mats)) m.luar.normalMap = m.dalam.normalMap = st; lama.dispose(); }
    terapkan(); aturKain(); const jauh = fitDist(), jarak = camera.position.distanceTo(controls.target); ukur(); if (Math.abs(jarak - jauh) < 0.03 * jauh) { camera.position.sub(controls.target).setLength(fitDist()).add(controls.target); controls.update(); }
    if (fx.relief.length) updateDesign(); else requestRender();
  }
  const setelan = (daftar, kunci, sebutan) => (id) => { if (!daftar.some((d) => d.id === id)) throw new Error(`polo3d: ${sebutan} "${id}" tidak ada`); return ganti({ [kunci]: id }); }, salin = (l) => l.map(({ id, nama }) => ({ id, nama }));

  function dispose() {
    clearTimeout(relief.timer); renderer.setAnimationLoop(null); ro.disconnect(); controls.dispose(); draco.dispose(); hapusRelief(); for (const m of meshes) m.geometry.dispose(); for (const m of Object.values(mats)) { m.luar.dispose(); m.dalam.dispose(); } matLabel.dispose();
    for (const t of Object.values(texKain)) t.then((x) => x.dispose(), () => {}); [jahitan, ribTex, dalamTex, belangTex, designTex, labelTex, fx.texA, fx.texB, scene.environment].forEach((t) => t?.dispose()); pmrem.dispose(); renderer.dispose(); renderer.domElement.remove();
  }
  await renderer.compileAsync(scene, camera); siap = true; requestRender();

  return {
    info, PARTS, renderer, scene, camera, controls, model, OPENINGS: salin(info.bukaan), FABRICS: salin(info.kain), SLEEVES: salin(info.lengan), CUFFS: salin(info.ujung_lengan),
    getOpening: () => kini.bukaan, setOpening: setelan(info.bukaan, 'bukaan', 'bukaan'), getFabric: () => kini.kain, setFabric: setelan(info.kain, 'kain', 'kain'), getSleeve: () => kini.lengan, setSleeve: setelan(info.lengan, 'lengan', 'lengan'),
    getCuff: () => kini.ujung, setCuff: setelan(info.ujung_lengan, 'ujung', 'ujung lengan'), getPocket: () => kini.saku, setPocket: (on) => ganti({ saku: !!on }),      // semua set... di dua baris ini async
    setPartColor, getColors: () => ({ ...colors }), setStripe, getStripes: () => ({ ...garis }), designCanvas, designCtx, pxPerCm, clearDesign, drawLayer, updateDesign, pick, panelAt, setView, setViewNow, screenshot, setLabelLogo, requestRender, dispose,
  };
}
