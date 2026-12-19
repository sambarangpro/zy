// goyang.js — ayunan pegas untuk pakaian di gantungan (tampilan gantung penampil 3D). Dipakai oleh kaos3d.js / pdh3d.js.
// Pakaian ditekuk di GPU (vertex shader), bukan dihitung ulang di CPU: ringan di HP.
//   - seret kiri-kanan (mode 'putar'): gantungan berputar di kaitnya; bawah baju tertinggal lalu memuntir balik, lengan ikut tertinggal
//   - mode 'geser': gantungan didorong di rel; baju berayun seperti bandul lalu berhenti pelan
//   - lengan panjang: lengan menjuntai dari ujung bahu; saat berayun membentur sisi badan (sisi badan terdorong, lengan lewat di depan/
//     belakangnya), tidak menembus
// Bahu tidak bergerak terhadap gantungan (ditahan kayu); makin ke bawah makin bebas. Kait krom selalu menghadap ke belakang.
// Seret desain: kalau penampil sedang menonaktifkan kontrol kamera (controls.enabled = false, seperti saat desain diseret),
// seretan itu tidak memutar gantungan.
import * as THREE from 'three';

export async function pasangGoyang({ penampil: p, gt, tombol = false, lengan = 'pendek', ketiak = 1.15, lenganDari = null } = {}) {
  const M = p.model, dom = p.renderer.domElement, ct = p.controls;
  const yBahuC = gt.a / 100, bBahu = gt.b * 100, zc = gt.zc / 100;           // garis bahu y = a + b x² (m)
  const U = {
    uGoy: { value: new THREE.Vector4(0, 0, 0, 0) },            // x: puntir badan, y: ayun samping, z: ayun depan-belakang, w: lengan mengembang
    uGoy2: { value: new THREE.Vector4(0, 0, 0, 0) },           // x: lengan tertinggal (putar), y: lengan ayun samping
    uGoyBahu: { value: [yBahuC, bBahu, zc, 0.5] },  // a, b, zc, R (panjang zona lentur)
    uGoy3: { value: new THREE.Vector4(ketiak, 0, 0, 0) },   // lengan panjang: x = tinggi ketiak (m)
    uGyXB: { value: new Array(24).fill(0.25) },      // lengan panjang: tepi sisi badan |x| per tinggi (y 0.70 + 0.025 i)
  };
  const PANJANG = lengan === 'panjang';
  const GLSL_FN = `
uniform vec4 uGoy; uniform vec4 uGoy2; uniform vec4 uGoy3; uniform float uGoyBahu[4];
#ifdef GY_PANJANG
attribute float gyLengan;
uniform float uGyXB[24];
float gyXB( float y ) { float t = clamp( ( y - 0.70 ) / 0.025, 0.0, 22.999 ); int i = int( t ); return mix( uGyXB[i], uGyXB[i + 1], t - float( i ) ); }
#endif
vec3 gyRotY( vec3 v, float a ) { float c = cos( a ), s = sin( a ); return vec3( c * v.x + s * v.z, v.y, -s * v.x + c * v.z ); }
vec3 gyRotZ( vec3 v, float a ) { float c = cos( a ), s = sin( a ); return vec3( c * v.x - s * v.y, s * v.x + c * v.y, v.z ); }
vec3 gyRotX( vec3 v, float a ) { float c = cos( a ), s = sin( a ); return vec3( v.x, c * v.y - s * v.z, s * v.y + c * v.z ); }
void goyang( inout vec3 p, inout vec3 n ) {
	float A = uGoyBahu[0], B = uGoyBahu[1], ZC = uGoyBahu[2], R = uGoyBahu[3];
	float yS = A + B * p.x * p.x - 0.035;                         // sedikit di bawah garis bahu: mulai lentur
	float w = smoothstep( 0.0, R, yS - p.y ); w = w * ( 0.55 + 0.45 * w );     // makin bawah makin bebas
	float sg = p.x < 0.0 ? -1.0 : 1.0;
#ifdef GY_PANJANG
	float wy = smoothstep( uGoy3.x + 0.03, uGoy3.x - 0.26, p.y );
	float ws = gyLengan * wy;                                             // lengan di bawah ketiak menjuntai bebas
	vec3 pv = vec3( sg * 0.19, A + B * 0.0361 - 0.02, ZC );               // poros di ujung bahu (ujung gantungan)
	float xb = gyXB( p.y ), ax0 = abs( p.x );
	if ( ws > 0.0 ) {
		float af = ( sg * uGoy.w + uGoy2.y ) * ws;                      // mengembang keluar + ayun samping
		af = sg * max( sg * af, -0.02 * ws );                           // ayun ke arah badan tertahan sisi badan (badan yang terdorong)
		p = gyRotZ( p - pv, af ) + pv; n = gyRotZ( n, af );
		float al = sg * uGoy2.x * ws;                                   // tertinggal saat diputar: lengan berayun ke depan/belakang
		vec3 q = gyRotX( p - pv, al ) + pv;
		float ov = xb - ax0;                                            // benturan dengan sisi badan
		if ( ov > -0.004 ) {                                            // bagian lengan yang terselip di balik badan
			float dz = q.z - p.z, cap = 0.025;
			float slX = smoothstep( cap * 0.25, cap * 0.7, abs( dz ) );      // ayunan besar: lengan meluncur keluar ke tepi badan dulu,
			float slZ = smoothstep( cap * 0.7, cap * 1.2, abs( dz ) );      // baru lewat ke depan/belakang badan
			float dzB = clamp( dz, -cap, cap ) * smoothstep( xb - 0.08, xb - 0.01, ax0 );   // selama terselip: ikut gerak sisi badan
			q.z = p.z + mix( dzB, dz, slZ );
			q.x += sg * max( ov + 0.006, 0.0 ) * slX;
		}
		p = q; n = gyRotX( n, al );
	} else if ( wy > 0.0 ) {                                            // sisi badan terdorong oleh lengan
		float fb = smoothstep( xb - 0.08, xb - 0.01, ax0 ) * wy;
		if ( fb > 0.0 ) {
			vec3 q = gyRotX( vec3( sg * xb, p.y, p.z ) - pv, sg * uGoy2.x * wy ) + pv;
			float dzB = clamp( q.z - p.z, -0.025, 0.025 ) * fb;
			p.z += dzB;
			float masuk = max( -( uGoy.w + sg * uGoy2.y ) - 0.02, 0.0 ) * wy;   // lengan menekan sisi badan ke dalam
			p.x -= sg * ( abs( dzB ) * 0.3 + min( masuk * ( pv.y - p.y ) * 0.5, 0.04 ) * fb );
		}
	}
#else
	float ws = smoothstep( 0.195, 0.25, abs( p.x ) ) * smoothstep( 1.0, 1.16, p.y );      // lengan (lewat garis sisi badan, di atas ketiak)
	vec3 pv = vec3( sg * 0.19, A + B * 0.0361 - 0.02, ZC );               // poros lengan di ujung bahu
	if ( ws > 0.0 ) {
		float af = ( sg * uGoy.w + uGoy2.y ) * ws;                      // mengembang keluar + ikut berayun ke samping
		p = gyRotZ( p - pv, af ) + pv; n = gyRotZ( n, af );
		float al = uGoy2.x * ws;                                        // tertinggal saat gantungan diputar
		p = gyRotY( p - pv, al ) + pv; n = gyRotY( n, al );
	}
#endif
	vec3 hk = vec3( 0.0, A - 0.035, ZC );
	float at = uGoy.x * w; p = gyRotY( p - hk, at ) + hk; n = gyRotY( n, at );
	float as = uGoy.y * w; p = gyRotZ( p - hk, as ) + hk; n = gyRotZ( n, as );
	float af2 = uGoy.z * w; p = gyRotX( p - hk, af2 ) + hk; n = gyRotX( n, af2 );
}
`;
  // pasang pada semua bahan kaos (bukan gantungan)
  const DEF = PANJANG ? '#define GY_PANJANG\n' : '';
  // lengan panjang: tiap vertex diberi tanda lengan (1) / badan (0) lewat atribut gyLengan
  const tandai = lenganDari || ((o, x, y) => (/^Lengan|^Manset/.test(o.name) || /^Lengan|^Manset/.test(o.material?.name || '')) ? 1
    : ((/Kancing/.test(o.material?.name || '') || !(o.material?.name)) && o.name !== 'Label' && Math.abs(x) > 0.215 && y < ketiak) ? 1 : 0);   // kancing manset
  const atribTambah = [];
  if (PANJANG) M.traverse((o) => {
    if (!o.isMesh || isGantungan(o) || o.geometry.attributes.gyLengan) return;
    const pos = o.geometry.attributes.position, a = new Float32Array(pos.count);
    for (let i = 0; i < pos.count; i++) a[i] = tandai(o, pos.getX(i), pos.getY(i));
    o.geometry.setAttribute('gyLengan', new THREE.BufferAttribute(a, 1)); atribTambah.push(o.geometry);
  });
  if (PANJANG) {                                   // tepi sisi badan per tinggi, untuk benturan lengan
    const xb = new Array(24).fill(0);
    M.traverse((o) => {
      if (!o.isMesh || isGantungan(o) || !o.geometry.attributes.gyLengan) return;
      const pos = o.geometry.attributes.position, g = o.geometry.attributes.gyLengan;
      for (let i = 0; i < pos.count; i++) {
        if (g.getX(i) > 0.5) continue;
        const k = Math.round((pos.getY(i) - 0.70) / 0.025); if (k < 0 || k > 23) continue;
        xb[k] = Math.max(xb[k], Math.abs(pos.getX(i)));
      }
    });
    const ada = xb.map((v, k) => v ? k : -1).filter((k) => k >= 0);   // bin kosong (di bawah bibir badan) diisi bin terdekat
    for (let k = 0; k < 24; k++) if (!xb[k] && ada.length) xb[k] = xb[ada.reduce((a, b) => Math.abs(b - k) < Math.abs(a - k) ? b : a)];
    U.uGyXB.value = xb;
  }
  const mats = new Set();
  M.traverse((o) => { if (o.isMesh && !isGantungan(o)) [].concat(o.material).forEach((m) => mats.add(m)); });
  function isGantungan(o) { for (let q = o; q; q = q.parent) if (q.name === 'Gantungan') return true; return false; }
  for (const m of mats) {
    // bahan bisa dipakai bersama model lain (mis. pilihan lengan tanpa gantungan): simpan aslinya, pasang ulang tiap kali
    m.userData.gyAsli ??= { obc: m.onBeforeCompile, key: m.customProgramCacheKey };
    const prev = m.userData.gyAsli.obc, prevKey = m.userData.gyAsli.key;
    m.onBeforeCompile = (sh, r) => {
      if (prev) prev.call(m, sh, r);
      Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\n' + DEF + GLSL_FN)
        .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n\tvec3 gyPos = position; goyang( gyPos, objectNormal );')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\n\ttransformed = gyPos;');
    };
    m.customProgramCacheKey = () => (prevKey ? prevKey.call(m) : '') + (PANJANG ? '-goyangP' : '-goyang');
    m.needsUpdate = true;
  }

  // bayangan ikut melentur (kalau tidak, bayangan kaos diam jatuh di kaos yang bergerak)
  const dm = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  dm.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + DEF + GLSL_FN)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n\tvec3 gyN = vec3( 0.0, 0.0, 1.0 ); vec3 gyPos = position; goyang( gyPos, gyN ); transformed = gyPos;');
  };
  const bayang = [];
  M.traverse((o) => { if (o.isMesh && !isGantungan(o)) { bayang.push([o, o.customDepthMaterial]); o.customDepthMaterial = dm; } });
  const yKait = gt.capC / 100 + 0.08 + 0.026;                         // puncak kait di rel (koordinat model)
  const qY = new THREE.Quaternion(), qZ = new THREE.Quaternion(), sbY = new THREE.Vector3(0, 1, 0), sbZ = new THREE.Vector3(0, 0, 1);
  const kLok = new THREE.Vector3(0, yKait, 0), kR = new THREE.Vector3(), pos0 = M.position.clone();

  // kait krom selalu menghadap ke belakang (seperti di rel): hanya kayu + baju yang berputar, lengkung kait diputar balik
  const gg = M.getObjectByName('Gantungan'); let kaitPutar = null; const kaitAsal = [];
  if (gg) {
    const bag = gg.children.filter((c) => c.isMesh && ['TubeGeometry', 'SphereGeometry'].includes(c.geometry.type));
    if (bag.length) { kaitPutar = new THREE.Group(); kaitPutar.name = 'KaitTetap'; gg.add(kaitPutar); for (const c of bag) { kaitAsal.push(c); kaitPutar.add(c); } }
  }

  // ---- fisika ----
  const S = {
    th: M.rotation.y, thV: 0, thT: M.rotation.y, thRel: 0,        // putaran gantungan (target dari jari, kecepatan lepas)
    x0: M.position.x, X: 0, XV: 0, XT: 0, XRel: 0,                // geser di rel
    hs: 0, hsV: 0, tau: 0, tauV: 0, s: 0, sV: 0, f: 0, fV: 0, lag: 0, lagV: 0, fl: 0, flV: 0, ls: 0, lsV: 0,
  };
  const K = {
    hang: 22,                       // gantungan mengikuti jari (rad/s alami)
    tau: [2 * Math.PI * 0.85, 0.11],  // puntir badan: frekuensi, redaman
    sw: [Math.sqrt(9.8 / 0.48), 0.10], // bandul samping/depan (lentur kain terhadap gantungan)
    gt: [Math.sqrt(9.8 / 0.42), 0.12], // seluruh gantungan berayun di kait
    lag: [2 * Math.PI * 1.35, 0.13],  // lengan tertinggal
    fl: [2 * Math.PI * 1.1, 0.35],    // lengan mengembang
    gesekPutar: 2.2, gesekRel: 3.0, kembang: 0.004,
  };
  if (PANJANG) Object.assign(K, { lag: [2 * Math.PI * 0.95, 0.14], kembang: 0.0012, kembangMaks: 0.12, lagMaks: 0.22, lsMaks: 0.14 });
  const lim = (v, m) => Math.max(-m, Math.min(m, v));
  let pegang = null;          // 'putar' | 'geser' | null
  let mode = 'putar';
  function langkah(dt) {
    const n = Math.max(1, Math.ceil(dt / 0.004)), h = dt / n;
    let aktif = false;
    for (let i = 0; i < n; i++) {
      if (!pegang) {                                  // dilepas: gantungan terus berputar/meluncur lalu berhenti karena gesekan
        S.thT += S.thRel * h; S.thRel *= Math.exp(-K.gesekPutar * h);
        S.XT += S.XRel * h; S.XRel *= Math.exp(-K.gesekRel * h);
      }
      const thA = K.hang * K.hang * (S.thT - S.th) - 2 * K.hang * S.thV;      // percepatan sudut gantungan
      S.thV += thA * h; S.th += S.thV * h;
      const XA = K.hang * K.hang * (S.XT - S.X) - 2 * K.hang * S.XV;
      S.XV += XA * h; S.X += S.XV * h;
      const axL = XA * Math.cos(S.th), azL = XA * Math.sin(S.th);           // percepatan kait dalam sumbu kaos
      const pg = (st, v, a, [w0, z]) => { const acc = -w0 * w0 * st - 2 * z * w0 * v + a; return acc; };
      let acc;
      acc = pg(S.tau, S.tauV, -thA * 0.9, K.tau); S.tauV += acc * h; S.tau += S.tauV * h;
      acc = pg(S.hs, S.hsV, -XA / 0.42, K.gt); S.hsV += acc * h; S.hs += S.hsV * h;          // gantungan + baju berayun di kait rel
      acc = pg(S.s, S.sV, -axL / 0.48 * 0.55, K.sw); S.sV += acc * h; S.s += S.sV * h;
      acc = pg(S.f, S.fV, azL / 0.48, K.sw); S.fV += acc * h; S.f += S.fV * h;
      acc = pg(S.lag, S.lagV, -thA * (PANJANG ? 0.35 : 1.25), K.lag); S.lagV += acc * h; S.lag += S.lagV * h;
      const flT = Math.min(K.kembangMaks ?? 0.45, K.kembang * S.thV * S.thV);
      acc = pg(S.fl - flT, S.flV, 0, K.fl); S.flV += acc * h; S.fl += S.flV * h;
      acc = pg(S.ls - S.s * 0.9, S.lsV, -axL / (PANJANG ? 0.6 : 0.30), K.lag); S.lsV += acc * h; S.ls += S.lsV * h;
    }
    S.hs = lim(S.hs, 0.35); S.tau = lim(S.tau, 0.7); S.s = lim(S.s, 0.4); S.f = lim(S.f, 0.35); S.lag = lim(S.lag, K.lagMaks ?? 0.6); S.ls = lim(S.ls, K.lsMaks ?? 0.5);
    qY.setFromAxisAngle(sbY, S.th); qZ.setFromAxisAngle(sbZ, S.hs); M.quaternion.copy(qZ).multiply(qY);
    if (kaitPutar) kaitPutar.rotation.y = -S.th;                    // sumbu batang kait = sumbu putar gantungan
    kR.copy(kLok).applyQuaternion(M.quaternion);                     // putar di sekitar kait: kait tetap di rel
    M.position.set(pos0.x + S.X + kLok.x - kR.x, pos0.y + kLok.y - kR.y, pos0.z + kLok.z - kR.z);
    U.uGoy.value.set(S.tau, S.s, S.f, S.fl); U.uGoy2.value.set(S.lag, S.ls, 0, 0);
    const e = Math.abs(S.thV) + Math.abs(S.XV) * 4 + Math.abs(S.tau) + Math.abs(S.tauV) * 0.2 + Math.abs(S.s) + Math.abs(S.sV) * 0.2 + Math.abs(S.f)
      + Math.abs(S.fV) * 0.2 + Math.abs(S.lag) + Math.abs(S.lagV) * 0.2 + Math.abs(S.fl) + Math.abs(S.ls) + Math.abs(S.thRel) + Math.abs(S.XRel) * 4
      + Math.abs(S.thT - S.th) + Math.abs(S.XT - S.X) + Math.abs(S.hs) + Math.abs(S.hsV) * 0.2;
    aktif = e > 2e-4 || !!pegang;
    p.requestRender();
    return aktif;
  }
  let raf = 0, tPrev = 0, manual = false;
  function jalan() {
    if (raf || manual) return;
    tPrev = performance.now();
    const loop = (t) => {
      const dt = Math.min(0.05, (t - tPrev) / 1000); tPrev = t;
      raf = langkah(dt) ? requestAnimationFrame(loop) : 0;
    };
    raf = requestAnimationFrame(loop);
  }

  // ---- seret jari / mouse ----
  const rotLama = ct.enableRotate; ct.enableRotate = false;       // kamera diam; yang berputar gantungannya
  let px = 0, pt = 0, vHalus = 0;
  const pxKeM = () => { const d = p.camera.position.distanceTo(ct.target); return 2 * d * Math.tan((p.camera.fov * Math.PI) / 360) / (dom.clientHeight || 1); };
  const down = (e) => {
    if (manual || (e.button !== 0 && e.pointerType === 'mouse')) return;
    if (!api.bolehSeret) return;
    putarNo++; pegang = mode; px = e.clientX; pt = performance.now(); vHalus = 0;
    S.thRel = 0; S.XRel = 0; S.thT = S.th; S.XT = S.X;
    dom.setPointerCapture?.(e.pointerId); jalan();
  };
  const move = (e) => {
    if (!pegang || manual) return;
    if (ct.enabled === false) { pegang = null; S.thT = S.th; S.XT = S.X; return; }   // penampil sedang dipakai menyeret desain
    const dx = e.clientX - px, now = performance.now(), dt = Math.max(1, now - pt) / 1000; px = e.clientX; pt = now;
    if (pegang === 'putar') { const d = dx * 0.011; S.thT += d; vHalus = 0.6 * vHalus + 0.4 * (d / dt); }
    else { const d = dx * pxKeM(); S.XT += d; vHalus = 0.6 * vHalus + 0.4 * (d / dt); }
  };
  const up = () => {
    if (!pegang || manual) return;
    if (performance.now() - pt > 90) vHalus = 0;                    // jari berhenti sebelum dilepas: tidak meluncur
    if (pegang === 'putar') S.thRel = lim(vHalus, 14); else S.XRel = lim(vHalus, 1.5);
    pegang = null; jalan();
  };
  dom.addEventListener('pointerdown', down); window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
  window.addEventListener('pointercancel', up);

  // ---- tombol mode (uji) ----
  let bar = null;
  if (tombol) {
    bar = document.createElement('div');
    bar.style.cssText = 'position:absolute;left:50%;bottom:64px;transform:translateX(-50%);display:flex;gap:4px;background:#fff;border-radius:999px;padding:4px;box-shadow:0 1px 6px rgba(0,0,0,.15);font:500 13px system-ui;z-index:5';
    const bt = {};
    for (const [k, t] of [['putar', 'Putar di kait'], ['geser', 'Geser di rel']]) {
      const b = document.createElement('button'); b.textContent = t; b.type = 'button';
      b.style.cssText = 'border:0;border-radius:999px;padding:6px 12px;cursor:pointer';
      b.onclick = () => { mode = k; for (const [kk, bb] of Object.entries(bt)) { bb.style.background = kk === k ? '#111' : 'transparent'; bb.style.color = kk === k ? '#fff' : '#111'; } };
      bt[k] = b; bar.append(b);
    }
    bt.putar.onclick();
    const host = dom.parentElement; if (getComputedStyle(host).position === 'static') host.style.position = 'relative';
    host.append(bar);
  }

  let putarNo = 0;
  const api = {
    S, K, U, langkah,
    get mode() { return mode; }, set mode(v) { mode = v; },
    set manual(v) { manual = v; if (v && raf) { cancelAnimationFrame(raf); raf = 0; } },
    // untuk rekaman: atur target lalu jalankan langkah(dt) sendiri
    pegang(v) { pegang = v; if (v) { S.thRel = 0; S.XRel = 0; } },
    lepasDengan({ putar = 0, geser = 0 } = {}) { S.thRel = putar; S.XRel = geser; pegang = null; },
    // putar gantungan ke sudut tertentu (rad, 0 = depan menghadap kamera) lewat jalur terpendek; baju ikut berayun
    // langsung ke sudut itu tanpa ayunan (untuk tangkapan layar 4 sisi)
    putarLangsung(sudut) { putarNo++; api.diam(); S.th = S.thT = sudut; S.thV = 0; langkah(0.001); },
    bolehSeret: true,                // false = seretan di kanvas tidak memutar/menggeser gantungan (mis. saat mode geser kanvas)
    putarKe(sudut, ms = 750) {
      pegang = null; S.thRel = 0;
      const a0 = S.thT, d = Math.atan2(Math.sin(sudut - a0), Math.cos(sudut - a0)), id = ++putarNo; let t0 = null;
      const f = (t) => { if (id !== putarNo) return; t0 ??= t; const k = Math.min(1, (t - t0) / ms), e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2; S.thT = a0 + d * e; jalan(); if (k < 1) requestAnimationFrame(f); };
      requestAnimationFrame(f); jalan();
    },
    diam() { Object.assign(S, { hs: 0, hsV: 0, thV: 0, thRel: 0, XV: 0, XRel: 0, tau: 0, tauV: 0, s: 0, sV: 0, f: 0, fV: 0, lag: 0, lagV: 0, fl: 0, flV: 0, ls: 0, lsV: 0 }); S.thT = S.th; S.XT = S.X; langkah(0.001); },
    lepas() {
      putarNo++; manual = true; cancelAnimationFrame(raf); raf = 0; dom.removeEventListener('pointerdown', down); window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up); ct.enableRotate = rotLama; bar?.remove();
      U.uGoy.value.set(0, 0, 0, 0); U.uGoy2.value.set(0, 0, 0, 0); M.position.copy(pos0); M.quaternion.identity();
      for (const [o, d] of bayang) o.customDepthMaterial = d;
      for (const m of mats) if (m.userData.gyAsli) { m.onBeforeCompile = m.userData.gyAsli.obc; m.customProgramCacheKey = m.userData.gyAsli.key; delete m.userData.gyAsli; m.needsUpdate = true; }
      for (const g of atribTambah) g.deleteAttribute('gyLengan');
      if (kaitPutar) { for (const c of kaitAsal) gg.add(c); kaitPutar.removeFromParent(); } p.requestRender();
    },
  };
  p.requestRender();
  return api;
}
