// saku.js: saku jaket yang bisa dipilih jenisnya, digeser, dan diubah ukurannya. Dipakai oleh jaket3d.js.
// Bentuk datar dari pustaka (saku_draco.glb) ditekuk mengikuti permukaan badan, jadi bisa ditaruh di mana saja di depan dan punggung. Pustaka 3D-nya baru diunduh saat dibutuhkan;
// saku miring berlis (bawaan jaket) dibuat dari data di saku.json.
//
// Satu saku = { id, jenis, ukuran, lebar, tinggi, sudut, tutup, kunci, arah, lipit, warna, pola: 'depan' | 'belakang', x, y (pusat saku, cm di bidang pola), pasangan (true = juga di sisi seberang) }
//   sudut 'bulat' | 'miring' | 'siku'; tutup 'ada' | 'tanpa'; kunci 'kancing' | 'perekat' | 'besi' | 'tanpa'; arah (saku ritsleting) 'mendatar' | 'tegak'; lebar, tinggi null = ukuran normal
//   warna = null (ikut warna bagian Saku, TutupSaku, Kancing, Resleting) atau { saku, tutup, kancing, ritsleting } khusus saku ini
import * as THREE from 'three';

const GN = 1024;                        // kisi garis jahitan
// garis jahitan (cm) -> kisi jarak & posisi (mm) untuk shader: benang digambar tajam di semua jarak pandang
export function buatGaris(S) {
  const G = { S, D: new Float32Array(GN * GN * 2).fill(99), best: new Float32Array(GN * GN).fill(1e9) };
  G.tex = new THREE.DataTexture(G.D, GN, GN, THREE.RGFormat, THREE.FloatType); G.tex.minFilter = G.tex.magFilter = THREE.NearestFilter; G.tex.colorSpace = THREE.NoColorSpace; G.tex.flipY = false; G.tex.needsUpdate = true; return G;
}
function tambahGaris(G, g) {
  const N = GN, mm = (G.S * 10) / N, W = 6, { D, best } = G, n = g.length / 2; let s0 = 0, T = 0; for (let i = 0; i < n - 1; i++) T += Math.hypot(g[2 * i + 2] - g[2 * i], g[2 * i + 3] - g[2 * i + 1]) * 10;
  const Z = 3.3 * Math.round(T / 3.3) - T, sisa = 2.1;      // setik terakhirnya utuh
  for (let i = 0; i < n - 1; i++) {
    const x0 = g[2 * i] * 10, y0 = g[2 * i + 1] * 10, x1 = g[2 * i + 2] * 10, y1 = g[2 * i + 3] * 10, L = Math.hypot(x1 - x0, y1 - y0); if (L < 1e-6) continue;
    const tx = (x1 - x0) / L, ty = (y1 - y0) / L, awal = i === 0, akhir = i === n - 2, kZ = akhir ? L + Z : L;
    for (let py = Math.max(0, Math.floor((Math.min(y0, y1) - W) / mm)); py <= Math.min(N - 1, Math.ceil((Math.max(y0, y1) + W) / mm)); py++) for (let px = Math.max(0, Math.floor((Math.min(x0, x1) - W) / mm)); px <= Math.min(N - 1, Math.ceil((Math.max(x0, x1) + W) / mm)); px++) {
      const dx = (px + 0.5) * mm - x0, dy = (py + 0.5) * mm - y0, a = dx * tx + dy * ty, e = dx * ty - dy * tx, ac = Math.max(0, Math.min(L, a)), d = Math.hypot(e, a - ac), q = py * N + px;
      if ((awal && a < -sisa) || (akhir && a > kZ + sisa) || d > W || d >= best[q]) continue;
      best[q] = d; D[2 * q] = (awal && a < 0) || (akhir && a > L) ? e : Math.sign(e || 1) * d; D[2 * q + 1] = s0 + Math.max(0, Math.min(kZ, a));
    }
    s0 += L;
  }
}
// bagian shader kain untuk jahitan & bayangan saku. uJahit: 0 = tanpa, 1 = badan (kisi di bidang pola), 2 = saku (kisi di ubin saku, koordinat uv1)
export const GLSL_VERTEKS = 'attribute vec2 uv1; attribute vec4 rekat; varying vec2 vJahit; varying vec4 vRekat;';
export const GLSL_GARIS = `
varying vec2 vJahit; varying vec4 vRekat; uniform float uJahit; uniform highp sampler2D uGaris; uniform sampler2D uBayang;
	bool petakJahit( ivec2 i, vec2 f, float mm, out vec4 g, out vec2 ds ) {	// satu petak kisi (4 titik): benar bila keempatnya milik garis yang sama
		vec2 a = texelFetch( uGaris, i, 0 ).rg, b = texelFetch( uGaris, i + ivec2( 1, 0 ), 0 ).rg, c = texelFetch( uGaris, i + ivec2( 0, 1 ), 0 ).rg, d = texelFetch( uGaris, i + ivec2( 1, 1 ), 0 ).rg;
		vec2 lo = min( min( a, b ), min( c, d ) ), hi = max( max( a, b ), max( c, d ) ), t = hi - lo;
		ds = vec2( mix( b.y - a.y, d.y - c.y, f.y ), mix( c.y - a.y, d.y - b.y, f.x ) ) / mm; g = vec4( mix( mix( a, b, f.x ), mix( c, d, f.x ), f.y ), vec2( mix( b.x - a.x, d.x - c.x, f.y ), mix( c.x - a.x, d.x - b.x, f.x ) ) / mm );
		if ( hi.x > 40.0 ) { ds = vec2( 0.0 ); g = vec4( 99.0, 0.0, 0.0, 0.0 ); }
		return hi.x > 40.0 || max( t.x, t.y ) <= 3.2 * mm;
	}
	vec4 garisJahit( vec2 uv, out vec2 ds ) {	// x = jarak (mm), y = posisi (mm), zw = arah menjauhi garis (per mm); ds = arah sepanjang garis
		vec2 sz = vec2( textureSize( uGaris, 0 ) ), p = uv * sz - 0.5, f = fract( p ); ivec2 i = ivec2( floor( p ) ); float mm = uFxMm / sz.x; vec4 g;
		if ( petakJahit( i, f, mm, g, ds ) ) return g;
		vec4 h = vec4( 99.0, 0.0, 0.0, 0.0 ); vec2 dh = vec2( 0.0 ), dk; float dekatnya = 1e3;	// persilangan atau sudut: diteruskan dari petak utuh di sebelahnya
		for ( int k = 0; k < 9; k ++ ) { ivec2 o = ivec2( k % 3, k / 3 ) - 1; if ( petakJahit( i + o, f - vec2( o ), mm, g, dk ) && g.x < 40.0 && abs( g.x ) < dekatnya ) { dekatnya = abs( g.x ); h = g; dh = dk; } }
		ds = dh; return h;
	}
`;
export const GLSL_JAHIT = `
	{	// benang jahitan tindas: tiap setik digambar tajam (tinggi, kemiringan, bayangan) dari jarak ke garis jahitan
		vec2 pj = vNormalMapUv * uFxMm, jx = dFdx( pj ), jy = dFdy( pj ), jv = vJahit * uFxMm, jex = vec2( dFdx( jv.x ), dFdy( jv.x ) ), jsx = vec2( dFdx( jv.y ), dFdy( jv.y ) );
		float jdet = jx.x * jy.y - jx.y * jy.x; jdet = abs( jdet ) > 1e-12 ? jdet : 1e-12;
		vec2 gx = vec2( jy.y * jex.x - jx.y * jex.y, jx.x * jex.y - jy.x * jex.x ) / jdet, gy = vec2( jy.y * jsx.x - jx.y * jsx.y, jx.x * jsx.y - jy.x * jsx.x ) / jdet, dsG = vec2( 0.0 );
		vec4 gj = vec4( 99.0, 0.0, 0.0, 0.0 ); if ( uJahit > 0.5 ) gj = garisJahit( uJahit > 1.5 ? vJahit : vNormalMapUv, dsG );
		float e = gj.x, st = gj.y, fj = max( length( jx ), length( jy ) ); vec2 ge = gj.zw, gs = dsG; if ( uJahit > 1.5 ) { ge = gx * gj.z + gy * gj.w; gs = gx * dsG.x + gy * dsG.y; }      // arah garis: ubin -> pola. fj = mm per piksel layar
		float ra = floor( vRekat.w / 64.0 ), rh = vRekat.w - 64.0 * ra; vec2 rb = vec2( vRekat.z, rh ), rp = jv - vRekat.xy; ra *= 0.25;      // perekat: setengah lebar & tinggi kotak, jarak kotak dari tengah tutup (0 = satu kotak)
		float fs = ra > 0.0 && rp.x < 0.0 ? - 1.0 : 1.0; vec2 p2 = vec2( rp.x * fs - ra, rp.y ), sp = vec2( p2.x < 0.0 ? - 1.0 : 1.0, p2.y < 0.0 ? - 1.0 : 1.0 ), qk = abs( p2 ) - rb, rt = normalize( rb + 1e-4 ); gx *= fs;
		for ( int ij = 0; ij < 3; ij ++ ) {	// garis jahitan, lalu kotak dan silang jahitan perekat
			if ( ij > 0 ) {
				if ( uJahit < 1.5 || vRekat.z < 1.0 ) continue; float a, p;
				if ( ij == 1 ) { bool tegak = qk.x > qk.y; float L = 2.0 * ( tegak ? rb.y : rb.x ); e = tegak ? qk.x : qk.y; a = tegak ? p2.y + rb.y : p2.x + rb.x; ge = tegak ? sp.x * gx : sp.y * gy; gs = tegak ? gy : gx; p = L / floor( L / 3.3 + 0.5 ); st = a * 3.3 / p; if ( max( qk.x, qk.y ) > 6.0 ) e = 99.0; }
				else { float L = length( rb ); e = abs( p2.y ) * rt.x - abs( p2.x ) * rt.y; a = dot( abs( p2 ), rt ); ge = sp.y * rt.x * gy - sp.x * rt.y * gx; gs = sp.x * rt.x * gx + sp.y * rt.y * gy; p = L / ( floor( L / 3.3 ) + 0.5 ); st = ( a / p + 0.5 ) * 3.3; if ( a > L + 0.2 ) e = 99.0; }
			}
			float ae = abs( e );
			if ( ae < 6.0 && length( ge ) > 0.2 ) {
				ge = normalize( ge ); gs = gs / max( length( gs ), 1e-3 );
				float ph = ( fract( st / 3.3 ) - 0.5 ) * 3.3, lx = max( abs( ph ) - 0.98, 0.0 ), d = length( vec2( lx, e ) ), R = 0.34, t = 1.0 - d * d / ( R * R );
				float dekat = 1.0 - smoothstep( 0.22, 0.62, fj ), aa = clamp( fj, 0.04, 0.4 ), benang = ( 1.0 - smoothstep( R - 0.5 * aa, R + 0.5 * aa, d ) ) * dekat;
				float dh = - 0.30 * d / ( R * R * sqrt( max( t, 0.12 ) ) ) * benang, lekuk = 0.26 * exp( - e * e / 1.7 ) * ( 1.0 - benang ), dl = 2.0 * e / 1.7 * lekuk, kj = 1.0 - fxK;      // punggung benang membulat; kain tertarik turun di sepanjang jahitan
				fxN -= ( ( ge * e + gs * lx * sign( ph ) ) / max( d, 1e-3 ) * dh + ge * dl ) * kj;
				float pilin = 0.5 + 0.5 * sin( 6.2831853 * ( st / 0.62 + e / 0.5 ) ), halus = 1.0 - smoothstep( 0.08, 0.22, fj ), bayang = ( 1.0 - smoothstep( R, R + 0.42, d ) ) * ( 1.0 - benang ) * dekat, lubang = ( 1.0 - smoothstep( 0.10, 0.34, length( vec2( abs( ph ) - 1.62, e ) ) ) ) * dekat, jl = dot( diffuseColor.rgb, vec3( 0.2126, 0.7152, 0.0722 ) );
				diffuseColor.rgb *= 1.0 - kj * ( 0.30 * bayang + 0.35 * lubang + 0.10 * exp( - e * e / 1.2 ) * ( 1.0 - benang ) );
				diffuseColor.rgb = mix( diffuseColor.rgb, diffuseColor.rgb * mix( 1.55, 0.97, smoothstep( 0.02, 0.35, jl ) ) + 0.012, benang * kj );
				diffuseColor.rgb *= 1.0 - 0.16 * ( 1.0 - pilin ) * benang * halus * kj;
				diffuseColor.rgb *= 1.0 - 0.17 * ( 1.0 - dekat ) * kj * ( 1.0 - smoothstep( 0.35 + 0.4 * fj, 0.5 + 0.9 * fj, ae ) ) * clamp( 1.1 / ( 0.4 + fj ), 0.0, 1.0 );      // dari jauh: garis halus
			}
		}
	}`;

// alat dari jaket3d.js: { S, url, loader, shadows, meshes, mats, buatMat, warnai(bahan, part, hex), tebalkan, lupakan(geometri), berubah(), garisBadan, garisSaku, bayangTex }
export async function buatSaku({ S, url, loader, shadows, meshes, mats, buatMat, warnai, tebalkan, lupakan, berubah, garisBadan, garisSaku, bayangTex }) {
  const info = await fetch(url('saku.json')).then((r) => { if (!r.ok) throw new Error('jaket3d: saku.json tidak ditemukan'); return r.json(); }), { pustaka, tengah } = info;
  const JENIS = info.jenis, jenisSaku = (id) => JENIS.find((j) => j.id === id), SELA = info.sela_cm, daftar = [], wujud = new Map(), lembaran = new Map(), grup = new THREE.Group(), tebal = { f: 0 }, bayangKanvas = bayangTex.image; let nomor = 0, permukaan = null, bentukKini = null; grup.name = 'Saku';
  const BAHAN = { Saku: 'Saku', TutupSaku: 'TutupSaku', Kancing: 'Kancing', Ritsleting: 'PitaResleting', Gigi: 'Resleting', Kepala: 'Logam', Celah: 'Lubang' }, KUNCI_WARNA = { Saku: 'saku', TutupSaku: 'tutup', Kancing: 'kancing', Ritsleting: 'ritsleting', Gigi: 'ritsleting' }, WARNA = Object.keys(info.warna), sendiri = new Map();
  function bahanUntuk(e, part) {              // bahan bersama, atau salinan berwarna sendiri untuk saku ini
    const hex = e.warna?.[KUNCI_WARNA[part]]; if (!hex) return mats[BAHAN[part]].luar;
    const nama = `${e.id}:${part}`; let m = sendiri.get(nama); if (!m) sendiri.set(nama, (m = { bahan: buatMat(BAHAN[part], false), hex: '' })); m.dipakai = true; if (m.hex !== hex) { m.hex = hex; warnai(m.bahan, BAHAN[part], hex); } return m.bahan;
  }

  function buatPermukaan(P, buf) {
    const D = new Int16Array(buf), kp = 1 / P.skala.posisi, kn = 1 / P.skala.normal, ka = 1 / P.skala.ao, kb = 1 / P.skala.batas, L = P.langkah_cm, wx = [0, 0, 0, 0], wy = [0, 0, 0, 0], dx = [0, 0, 0, 0], dy = [0, 0, 0, 0];
    const bobot = (t, w, d) => { const t2 = t * t, t3 = t2 * t; w[0] = -0.5 * t + t2 - 0.5 * t3; w[1] = 1 - 2.5 * t2 + 1.5 * t3; w[2] = 0.5 * t + 2 * t2 - 1.5 * t3; w[3] = -0.5 * t2 + 0.5 * t3; d[0] = -0.5 + 2 * t - 1.5 * t2; d[1] = -5 * t + 4.5 * t2; d[2] = 0.5 + 4 * t - 4.5 * t2; d[3] = -t + 1.5 * t2; };
    return {
      // X, Y = cm kanvas -> h: 0-2 posisi, 3-5 normal, 6 AO, 7-9 arah kanan pola, 10-12 arah atas pola (belum dinormalkan)
      ambil(pn, X, Y, h) {
        const p = P.panel[pn], fx_ = (X - p.x0) / L, fy = (Y - p.y0) / L, i = Math.max(1, Math.min(p.nx - 3, Math.floor(fx_))), j = Math.max(1, Math.min(p.ny - 3, Math.floor(fy)));
        bobot(Math.max(-0.5, Math.min(1.5, fx_ - i)), wx, dx); bobot(Math.max(-0.5, Math.min(1.5, fy - j)), wy, dy); h.fill(0);
        for (let b = 0; b < 4; b++) for (let a = 0; a < 4; a++) {
          const q = p.awal + ((j + b - 1) * p.nx + i + a - 1) * 8, w = wx[a] * wy[b], u = dx[a] * wy[b], v = -wx[a] * dy[b];
          for (let e = 0; e < 3; e++) { const c = D[q + e]; h[e] += w * c; h[7 + e] += u * c; h[10 + e] += v * c; h[3 + e] += w * D[q + 3 + e]; }
          h[6] += w * D[q + 6];
        }
        for (let e = 0; e < 3; e++) { h[e] *= kp; h[7 + e] *= kp; h[10 + e] *= kp; h[3 + e] *= kn; } h[6] = Math.max(0, Math.min(1, h[6] * ka)); return h;
      },
      batas(pn, X, Y) {                      // cm sampai daerah terlarang: resleting, leher & kerah, jahitan keliling, kelim (negatif = melanggar)
        const p = P.panel[pn], fx_ = (X - p.x0) / L, fy = (Y - p.y0) / L, i = Math.floor(fx_), j = Math.floor(fy); if (i < 0 || j < 0 || i >= p.nx - 1 || j >= p.ny - 1) return -9;
        const u = fx_ - i, v = fy - j, g = (a, b) => D[p.awal + ((j + b) * p.nx + i + a) * 8 + 7]; return (g(0, 0) * (1 - u) * (1 - v) + g(1, 0) * u * (1 - v) + g(0, 1) * (1 - u) * v + g(1, 1) * u * v) * kb;
      },
    };
  }
  const _h = new Float64Array(13), jepit = (v, a, b) => Math.max(a, Math.min(b, v));
  const LANDAI = 0.12, RL = 1 / (1 - LANDAI);
  const ramp = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t < LANDAI ? (t * t * RL) / (2 * LANDAI) : t > 1 - LANDAI ? 1 - ((1 - t) * (1 - t) * RL) / (2 * LANDAI) : (t - LANDAI / 2) * RL);
  const lereng = (t) => (t <= 0 || t >= 1 ? 0 : t < LANDAI ? (t * RL) / LANDAI : t > 1 - LANDAI ? ((1 - t) * RL) / LANDAI : RL);
  const keadaan = (e) => (e.tutup === 'tanpa' ? 'tanpa' : 'bertutup'), ukuranNormal = (e) => jenisSaku(e.jenis).ukuran[e.ukuran];
  const ukuranPakai = (e) => { const n = ukuranNormal(e); return [e.lebar ?? n.lebar_cm, e.tinggi ?? n.tinggi_cm, e.tinggiLuar ?? null]; };      // yang ketiga: tinggi sisi luar bila dibedakan
  function lambung(P) {                       // segi banyak cembung terluar
    const Q = P.map((p) => [...p]).sort((a, b) => a[0] - b[0] || a[1] - b[1]), H = [], c = (o_, a, b) => (a[0] - o_[0]) * (b[1] - o_[1]) - (a[1] - o_[1]) * (b[0] - o_[0]);
    for (const q of [Q, [...Q].reverse()]) { const h = []; for (const p of q) { while (h.length > 1 && c(h[h.length - 2], h[h.length - 1], p) <= 0) h.pop(); h.push(p); } H.push(...h.slice(0, -1)); }
    return H;
  }
  const regangan = new Map();
  function regang(e) {
    const j = jenisSaku(e.jenis), [W, Hd, HL] = ukuranPakai(e), H = HL == null ? Hd : (Hd + HL) / 2, serong = HL == null ? 0 : (HL - Hd) / W, kd = keadaan(e), kunci = [j.id, W, Hd, HL, kd, e.sudut].join('|'); let R = regangan.get(kunci); if (R) return R;
    const { x: zx = [], y: zb, y0, t: zt, h: h0, naik = 0.5, m } = j.lentur, [W0, H0, T0] = j.dasar, a = (W - W0) / 2, dH = H - H0, zy = kd === 'tanpa' && y0 ? y0 : zb;
    const dT = zt && kd !== 'tanpa' ? jepit(0.286 * dH, -0.8 * (zt[1] - zt[0]), 0.35 * T0) : 0, dB = zy ? dH - dT : 0, g = h0 == null ? 1 : jepit(Math.min(W / W0, H / H0), 0.45, 1.2), hb = (h0 ?? 0) / 100;
    const fx = (x) => { const q = Math.abs(x); let d = 0; for (const [p, r, w] of zx) d += w * ramp((q - p) / (r - p)); return x + Math.sign(x) * a * d; }, gx = (x) => { const q = Math.abs(x); let d = 0; for (const [p, r, w] of zx) d += (w * lereng((q - p) / (r - p))) / (r - p); return Math.max(1, 1 + a * d); };      // bagian yang dipadatkan: arah cahaya tetap, supaya kerutnya tidak menajam
    const fy = (y, X = 0) => y - (1 - naik) * dH + (zy ? (dB + serong * X) * ramp((y - zy[0]) / (zy[1] - zy[0])) : 0) + (dT ? dT * ramp((y - zt[0]) / (zt[1] - zt[0])) : 0), gy = (y, X = 0) => Math.max(1, 1 + (zy ? ((dB + serong * X) * lereng((y - zy[0]) / (zy[1] - zy[0]))) / (zy[1] - zy[0]) : 0) + (dT ? (dT * lereng((y - zt[0]) / (zt[1] - zt[0]))) / (zt[1] - zt[0]) : 0));
    const putar = m ? (u, v) => [m[0] * u + m[1] * v, m[2] * u + m[3] * v] : (u, v) => [u, v];      // cerminan: kebalikannya dirinya sendiri
    // mulut saku yang membuka (lentur.mulut = setengah lebar, setengah tinggi, bukaan; cm): bentuk aslinya diganti bentuk yang sama pada tinggi barunya -> [tambahan tinggi di atas kain (m), kemiringan asli x & y, kemiringan baru x & y]
    const mu = j.lentur.mulut, mulut = !mu || (Math.abs(dH) < 1e-6 && !serong) ? null : (x, y, X, Y) => {
      const [w, h, b] = mu, e_ = 1 - Math.min(1, Math.abs(x / w)) ** 3, e1 = (-3 * x * Math.abs(x)) / w ** 3, t = jepit((y + h) / (2 * h), 0, 1), h1 = 2 * h + dB + serong * X, T = jepit((Y + h + (1 - naik) * dH) / h1, 0, 1), g1 = jepit(h1 / (2 * h), 0.5, 1.15), p0 = t ** 1.6, p1 = T ** 1.6, q1 = 1.6 * T ** 0.6;
      return [(b * e_ * (g1 * p1 - p0)) / 100, b * e1 * p0, (b * e_ * 1.6 * t ** 0.6) / (2 * h), b * ((g1 > 0.5 && g1 < 1.15 ? (serong / (2 * h)) * e_ * p1 : 0) + (g1 * e1 * p1) / gx(x) - (g1 * e_ * q1 * T * serong) / h1), (g1 * b * e_ * q1) / h1];
    };
    const titik = (u, v) => { const [x, y] = putar(u, v), X = fx(x); return putar(X, fy(y, X)); }, P = (L) => L.map(([u, v]) => titik(u, v)), jh = Array.isArray(j.jahit) ? j.jahit : j.jahit?.[e.sudut] || [];
    R = { kunci, W, H: Hd, HL, mulut, serong: (y) => (serong && zy ? serong * ramp((y - zy[0]) / (zy[1] - zy[0])) : 0), T: kd === 'tanpa' || !T0 ? 0 : T0 + dT, tetap: Math.abs(a) < 1e-6 && Math.abs(dH) < 1e-6 && !serong, buka: a, g, titik, putar, gx, gy, fh: (h) => (h > hb && g !== 1 ? hb + (h - hb) * g : h), dh: (h) => (h > hb ? g : 1), bentuk: P(j.bentuk[kd]), jahit: jh.map(P), area: j.area?.[kd] ? P(j.area[kd]) : null, lembar: new Map() };
    R.ruang = R.jahit.length ? lambung([...R.bentuk, ...R.jahit.flat()]) : R.bentuk; if (regangan.size > 60) regangan.delete(regangan.keys().next().value); regangan.set(kunci, R); return R;
  }
  function lembarRegang(nama, R) {            // lembar pustaka pada ukuran R
    const B = lembaran.get(nama), gigi = pustaka.gigi[nama], kaku = pustaka.kaku[nama]; if (!B || (R.tetap && !gigi)) return B; let Q = R.lembar.get(nama); if (Q) return Q;
    const { n } = B, pos = new Float32Array(n * 3), nrm = B.nrm.slice(), lok = new Float32Array(n * 2);
    if (kaku) {                                // kancing, kepala ritsleting: hanya pindah tempat
      const dekat = new Uint8Array(n), alas = kaku.map(() => 1e9); for (let i = 0; i < n; i++) { let d = 1e9; kaku.forEach(([u, v], k) => { const q = Math.hypot(B.pos[3 * i] * 100 - u, B.pos[3 * i + 1] * 100 - v); if (q < d) { d = q; dekat[i] = k; } }); alas[dekat[i]] = Math.min(alas[dekat[i]], B.pos[3 * i + 2]); }
      const G = kaku.map(([u, v], k) => { const p = R.titik(u, v); return [(p[0] - u) / 100, (p[1] - v) / 100, R.fh(alas[k]) - alas[k]]; }); for (let i = 0; i < n; i++) { const d = G[dekat[i]]; for (let q = 0; q < 3; q++) pos[3 * i + q] = B.pos[3 * i + q] + d[q]; lok[2 * i] = B.lok[2 * i] + d[0]; lok[2 * i + 1] = B.lok[2 * i + 1] + d[1]; }
    } else if (gigi) {                         // gigi ritsleting: jaraknya tetap, yang di luar bukaan disembunyikan
      const [jr, tepi] = gigi, y = (R.titik(0, 0)[1]) / 100; for (let i = 0; i < n; i++) { const c = (Math.round((B.pos[3 * i] * 100) / jr - 0.5) + 0.5) * jr, ada = Math.abs(c) < tepi + R.buka - 0.4 * jr; pos[3 * i] = ada ? B.pos[3 * i] : c / 100; pos[3 * i + 1] = (ada ? B.pos[3 * i + 1] : 0) + y; pos[3 * i + 2] = ada ? B.pos[3 * i + 2] : -0.003; lok[2 * i] = pos[3 * i]; lok[2 * i + 1] = pos[3 * i + 1]; }
    } else for (let i = 0; i < n; i++) {
      const u = B.pos[3 * i] * 100, v = B.pos[3 * i + 1] * 100, h = B.pos[3 * i + 2], p = R.titik(u, v), l = R.titik(B.lok[2 * i] * 100, B.lok[2 * i + 1] * 100), [x, y] = R.putar(u, v), a = R.dh(h);
      pos[3 * i] = p[0] / 100; pos[3 * i + 1] = p[1] / 100; pos[3 * i + 2] = R.fh(h); lok[2 * i] = l[0] / 100; lok[2 * i + 1] = l[1] / 100;
      const [X, Y] = R.putar(p[0], p[1]), nz = nrm[3 * i + 2], [z1, ax, ay, bx, by] = R.mulut && !nama.endsWith('-celah') ? R.mulut(x, y, X, Y) : [0, 0, 0, 0, 0]; pos[3 * i + 2] += z1;
      const [nx, ny] = R.putar(nrm[3 * i], nrm[3 * i + 1]), ry = ((ny + ay * nz) * a) / R.gy(y, X), q = R.putar(((nx + ax * nz) * a) / R.gx(x) - R.serong(y) * ry - bx * nz, ry - by * nz), k = 1 / (Math.hypot(q[0], q[1], nrm[3 * i + 2]) || 1); nrm[3 * i] = q[0] * k; nrm[3 * i + 1] = q[1] * k; nrm[3 * i + 2] *= k;
    }
    Q = { ...B, pos, nrm, lok, st: null }; R.lembar.set(nama, Q); return Q;
  }
  // letak satu sisi: cermin, sudut supaya tepi atas saku mendatar di badan, dan fungsi lokal (m) -> bidang pola (cm)
  const seberang = ({ pola, x }) => ({ pola, x: 2 * tengah[pola] - x });
  function letakkan(e, lawan = false) {
    const { pola, x } = lawan ? seberang(e) : e, y = e.y, tegak = e.arah === 'tegak', luar = tegak && Math.abs(x - tengah[pola]) < 14, cermin = (x < tengah[pola]) !== luar, k = cermin ? -1 : 1; let a = 0, b = 0;      // tegak: dekat garis tengah kantongnya ke arah luar, selain itu ke arah tengah
    for (const [i, j] of [[0, 0], [-4, 0], [4, 0], [0, -4], [0, 4]]) { permukaan.ambil(pola, x + i, y + j, _h); a -= _h[8]; b += _h[11]; }
    const dasar = Math.atan2(a, b), th = dasar - (tegak ? (k * Math.PI) / 2 : 0), c = Math.cos(th), s = Math.sin(th);
    return { pola, x, y, cermin, th, dasar, c, s, k, X: (u, v) => x + 100 * (k * u * c - v * s), Y: (u, v) => y - 100 * (k * u * s + v * c) };
  }
  const syarat = (e, s) => !s || s.split(' ').every((q) => (q === 'bertutup' ? e.tutup !== 'tanpa' : q === 'tanpa' ? e.tutup === 'tanpa' : q === 'lipit' ? e.lipit : q === 'polos' ? !e.lipit : q === 'bis' ? false : q === 'kancing' || q === 'besi' ? e.kunci === q : q === 'mendatar' || q === 'tegak' ? e.arah === q : q === e.sudut));
  const keKanvas = (P, l) => P.map(([u, v]) => [l.X(u / 100, v / 100), l.Y(u / 100, v / 100)]), tapak = (e, l) => keKanvas(regang(e).bentuk, l);      // segi banyak cembung di kanvas (cm)
  const ruang = (e, l) => keKanvas(regang(e).ruang, l);      // tempat yang dipakai: tapak + jahitan kantong di badan
  function renggang(A, B) {                   // jarak pisah dua segi banyak cembung (negatif = bertumpuk)
    let m = -1e9;
    for (const [P, Q] of [[A, B], [B, A]]) {
      let cx = 0, cy = 0; for (const p of P) { cx += p[0] / P.length; cy += p[1] / P.length; }
      for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; let nx = (q[1] - p[1]) / l, ny = -(q[0] - p[0]) / l; if ((cx - p[0]) * nx + (cy - p[1]) * ny > 0) { nx = -nx; ny = -ny; } let d = 1e9; for (const r of Q) d = Math.min(d, (r[0] - p[0]) * nx + (r[1] - p[1]) * ny); m = Math.max(m, d); }
    }
    return m;
  }
  const sisiSisi = (e) => (e.pasangan ? [letakkan(e), letakkan(e, true)] : [letakkan(e)]);
  function sah(e, lain) {                     // di dalam batas badan dan tidak menabrak saku lain
    const L = sisiSisi(e), T = L.map((l) => ruang(e, l));
    for (let q = 0; q < L.length; q++) {
      const P = T[q]; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]))); for (let t = 0; t < n; t++) if (permukaan.batas(L[q].pola, a[0] + ((b[0] - a[0]) * t) / n, a[1] + ((b[1] - a[1]) * t) / n) < -0.12) return false; }
      for (const t of lain) if (t.pola === L[q].pola && renggang(P, t.poly) < SELA) return false;
    }
    return !(T.length === 2 && L[0].pola === L[1].pola && renggang(T[0], T[1]) < SELA);
  }
  const tapakLain = (e) => daftar.filter((d) => d.id !== e.id).flatMap((d) => sisiSisi(d).map((l) => ({ pola: l.pola, poly: ruang(d, l) })));
  function cariTempat(e, jauh = 8) {
    const lain = tapakLain(e); if (sah(e, lain)) return { x: e.x, y: e.y };
    for (let r = 0.4; r <= jauh; r = Math.max(r + 0.4, r * 1.18)) {
      const n = Math.min(40, Math.max(16, Math.round(r * 6)));
      for (let i = 0; i < n; i++) {
        const a = (2 * Math.PI * i) / n, ux = Math.cos(a), uy = Math.sin(a); if (!sah({ ...e, x: e.x + r * ux, y: e.y + r * uy }, lain)) continue;
        let lo = r / 1.18 - 0.4, hi = r; for (let q = 0; q < 4; q++) { const m = 0.5 * (lo + hi); if (m > 0 && sah({ ...e, x: e.x + m * ux, y: e.y + m * uy }, lain)) hi = m; else lo = m; }
        return { x: e.x + hi * ux, y: e.y + hi * uy };
      }
    }
    return null;
  }
  function aoTutup(e, nama, R) {
    const A = lembaran.get(nama), lembarKunci = jenisSaku(e.jenis).bagian.find(([n]) => /-(kancing|jepret)$/.test(n))?.[0], K = A.part === 'TutupSaku' && A.desain && pustaka.kaku[lembarKunci]; if (!K) return null;
    const jarak = (P, T, i) => { let d = 9; for (const [u, v] of T) d = Math.min(d, Math.hypot(P[3 * i] * 100 - u, P[3 * i + 1] * 100 - v)); return d; };
    if (A.noda === undefined) { A.noda = false; for (let i = 0; i < A.n; i++) if (A.nrm[3 * i + 2] > 0.5 && A.warna[4 * i] < 0.85 && jarak(A.pos, K, i) < 0.6) { A.noda = true; break; } }
    const pakai = e.kunci === 'kancing' || e.kunci === 'besi'; if (pakai === A.noda) return null;
    const { pos } = lembarRegang(nama, R), T = K.map(([u, v]) => R.titik(u, v)), ao = new Float32Array(A.n), hal = (t) => { t = jepit(t, 0, 1); return t * t * (3 - 2 * t); };
    for (let i = 0; i < A.n; i++) { const w = A.warna[4 * i], d = A.nrm[3 * i + 2] > 0.3 ? jarak(pos, T, i) : 9; ao[i] = pakai ? w * (1 - 0.6 * (1 - hal((d - 0.15) / 0.95))) : w + (1 - w) * (1 - hal((d - 1.1) / 0.35)); } return ao;
  }
  function tekuk(mesh, B, l, ao) {             // lembar datar -> permukaan badan di letak l
    const g = mesh.geometry, P = g.attributes.position.array, N = g.attributes.normal.array, U = g.attributes.uv.array, C = g.attributes.color.array, h = _h, { c, s, k } = l;
    for (let i = 0; i < B.n; i++) {
      const u = B.pos[3 * i], v = B.pos[3 * i + 1], t = B.pos[3 * i + 2]; permukaan.ambil(l.pola, l.X(u, v), l.Y(u, v), h);
      const nl = 1 / (Math.hypot(h[3], h[4], h[5]) || 1), a = h[3] * nl, b = h[4] * nl, d = h[5] * nl, xl = 1 / (Math.hypot(h[7], h[8], h[9]) || 1), yl = 1 / (Math.hypot(h[10], h[11], h[12]) || 1);
      P[3 * i] = h[0] + a * t; P[3 * i + 1] = h[1] + b * t; P[3 * i + 2] = h[2] + d * t;
      const n0 = k * B.nrm[3 * i], n1 = B.nrm[3 * i + 1], q = B.nrm[3 * i + 2], m0 = (n0 * c - n1 * s) * xl, m1 = (n0 * s + n1 * c) * yl; let x = m0 * h[7] + m1 * h[10] + q * a, y = m0 * h[8] + m1 * h[11] + q * b, z = m0 * h[9] + m1 * h[12] + q * d; const r = 1 / (Math.hypot(x, y, z) || 1);
      N[3 * i] = x * r; N[3 * i + 1] = y * r; N[3 * i + 2] = z * r;
      const lu = B.lok[2 * i], lv = B.lok[2 * i + 1]; U[2 * i] = l.X(lu, lv) / S; U[2 * i + 1] = l.Y(lu, lv) / S; C[4 * i] = C[4 * i + 1] = (ao ? ao[i] : B.warna[4 * i]) * h[6];
    }
    for (const a of ['position', 'normal', 'uv', 'color']) g.attributes[a].needsUpdate = true;
    Object.assign(mesh.userData, { P0: null, N0: null, isi: 0 }); if (tebal.f) tebalkan(mesh, tebal.f); else { g.boundingBox = null; g.computeBoundingSphere(); } lupakan(g);      // jaket yang berisi: saku ikut mengembang dengan medan yang sama
  }
  function kotakRekat(e, R) {                 // cm di bingkai saku: tinggi pusat, setengah lebar & tinggi kotak, jarak pusat kotak dari tengah tutup (0 = satu kotak)
    const y = jenisSaku(e.jenis).tutup_y; if (e.kunci !== 'perekat' || !y || e.tutup === 'tanpa') return null; const a = R.titik(0, y[0])[1], T = R.titik(0, y[1])[1] - a, h = jepit((T - 2.15) / 2, 0.45, 1), w = Math.min(2, R.W / 2 - 1.9); return { v: a + 1.3 + h, w, h, s: R.W >= 15 ? R.W / 2 - 1.7 - w : 0 };
  }
  function rapikan(e) {                        // isi bagian yang kosong / tidak cocok dengan jenisnya
    const j = jenisSaku(e.jenis) || JENIS[0], u = Object.keys(j.ukuran); e.jenis = j.id; if (!tengah[e.pola]) e.pola = 'depan';
    if (!u.includes(e.ukuran)) e.ukuran = u.includes('kecil') ? (e.pola === 'depan' && e.y < 44 ? 'kecil' : 'besar') : u[0];
    for (const k of ['sudut', 'tutup', 'kunci']) if (!j[k].length) e[k] = 'tetap'; else if (!j[k].includes(e[k])) e[k] = j[`${k}_bawaan`];
    if (!j.arah.length) e.arah = 'tetap'; else if (!j.arah.includes(e.arah)) e.arah = j.arah[0];
    const w = Object.entries(e.warna || {}).filter(([k, v]) => WARNA.includes(k) && v); e.warna = w.length ? Object.fromEntries(w) : null;
    for (const [k, n] of [['lebar', 'lebar_cm'], ['tinggi', 'tinggi_cm']]) { const b = j.batas[k], v = Number(e[k]), v1 = e[k] == null || !b || !Number.isFinite(v) ? null : Math.round(jepit(v, b[0], b[1]) * 10) / 10; e[k] = v1 == null || Math.abs(v1 - j.ukuran[e.ukuran][n]) < 0.049 ? null : v1; }
    e.lipit = j.lipit ? e.lipit !== false : false; e.pasangan = e.pasangan !== false; return e;
  }
  // --- pustaka ---
  const simpanLembar = (nama, d) => { const bal = d.idx.slice(); for (let i = 0; i < bal.length; i += 3) { const t = bal[i]; bal[i] = bal[i + 1]; bal[i + 1] = t; } lembaran.set(nama, { ...d, ubin: pustaka.lembar[nama], idx: new THREE.BufferAttribute(d.idx, 1), bal: new THREE.BufferAttribute(bal, 1) }); };
  {                                            // saku miring berlis: kisi tinggi -> lembar; x', y' = bidang lisnya sendiri, dimiringkan dengan cerminan m
    const { p, q, h } = info.lis, m = jenisSaku('lis').lentur.m, np = p.length, nq = q.length, n = np * nq, pos = new Float32Array(n * 3), lok = new Float32Array(n * 2), warna = new Float32Array(n * 4).fill(1), idx = [];
    for (let i = 0; i < np; i++) for (let j = 0; j < nq; j++) { const k = i * nq + j, x = -q[j], y = -p[i], u = (m[0] * x + m[1] * y) / 100, v = (m[2] * x + m[3] * y) / 100; pos.set([u, v, h[i][j] * 1e-5], 3 * k); lok.set([u, v], 2 * k); if (i < np - 1 && j < nq - 1) idx.push(k, k + nq, k + 1, k + 1, k + nq, k + nq + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); let nrm = g.attributes.normal.array; if (nrm[3 * ((np >> 1) * nq + (nq >> 1)) + 2] < 0) { nrm = nrm.map((v) => -v); for (let i = 0; i < idx.length; i += 3) [idx[i], idx[i + 1]] = [idx[i + 1], idx[i]]; } g.dispose();
    simpanLembar('lis-badan', { n, pos, nrm, warna, lok, idx: Uint32Array.from(idx), part: 'Saku', desain: true });
  }
  function muatLembar(root) {
    const V = new THREE.Vector3(); root.updateMatrixWorld(true);
    root.traverse((c) => {
      if (!c.isMesh) return; const g = c.geometry, n = g.attributes.position.count, A = (a, k) => { const h = new Float32Array(n * k), t = g.attributes[a], f = ['getX', 'getY', 'getZ', 'getW']; for (let i = 0; i < n; i++) for (let e = 0; e < k; e++) h[i * k + e] = t[f[e]](i); return h; };
      const nama = c.name || c.parent.name, pos = A('position', 3), uv = A('uv', 2), lok = new Float32Array(n * 2), warna = A('color', 4); if (pustaka.lembar[nama] === undefined) return;
      for (let i = 0; i < n; i++) { V.fromArray(pos, 3 * i).applyMatrix4(c.matrixWorld).toArray(pos, 3 * i); if (nama === 'bibir-celah') pos[3 * i + 2] += 0.0003; lok[2 * i] = (uv[2 * i] - 0.5) * 1.5; lok[2 * i + 1] = (0.5 - uv[2 * i + 1]) * 1.5; }
      const part = (c.material.name || '').split('_')[0]; if (BAHAN[part]) simpanLembar(nama, { n, pos, nrm: A('normal', 3), warna, lok, idx: Uint32Array.from(g.index.array), part, desain: warna[1] > 0.5 && (part === 'Saku' || part === 'TutupSaku') }); c.material.dispose(); g.dispose();
    });
  }
  let janji = null, lengkap = false; const perluPustaka = (L) => !lengkap && L.some((e) => e.jenis !== 'lis');
  // unduh semua jenis saku; tunggu ini selesai sebelum memakai jenis selain saku miring berlis
  const siapkanSaku = () => (janji ??= loader.loadAsync(url(info.glb)).then((g) => { muatLembar(g.scene); lengkap = true; }).catch((e) => { janji = null; throw e; }));
  // garis luar tiap lapis saku (kantong, tutup; cm di bingkai saku), sedikit masuk: untuk bayangan sentuhnya
  function siluet(e) {
    const R = regang(e), kunci = `${e.tutup}|${e.arah}|${e.lipit}`; R.siluet ??= new Map(); let L = R.siluet.get(kunci); if (L) return L; const G = new Map();
    for (const [nama, s] of jenisSaku(e.jenis).bagian) { const B = syarat(e, s) && lembaran.get(nama) ? lembarRegang(nama, R) : null; if (!B || pustaka.kaku[nama] || pustaka.gigi[nama]) continue; const Q = G.get(B.part) || []; for (let i = 0; i < B.n; i++) Q.push([B.pos[3 * i] * 100, B.pos[3 * i + 1] * 100]); G.set(B.part, Q); }
    L = [...G.values()].map(lambung).map((P) => { const cx = P.reduce((a, p) => a + p[0], 0) / P.length, cy = P.reduce((a, p) => a + p[1], 0) / P.length; return P.map(([x, y]) => { const d = Math.hypot(x - cx, y - cy) || 1, f = Math.max(0, 1 - 0.12 / d); return [cx + (x - cx) * f, cy + (y - cy) * f]; }); }); R.siluet.set(kunci, L); return L;
  }
  function gambarBayang(L) {                   // hanya kaburannya yang dipakai (bentuknya digambar di luar kanvas): memudar halus tanpa tepi
    const x = bayangKanvas.getContext('2d'), k = bayangKanvas.width / S, jauh = 2 * bayangKanvas.width; x.save(); x.fillStyle = '#000'; x.fillRect(0, 0, bayangKanvas.width, bayangKanvas.height); x.globalCompositeOperation = 'lighten'; x.shadowOffsetX = jauh;
    for (const [e, l] of L) { const [kuat, lebar] = jenisSaku(e.jenis).bayang; x.shadowColor = `rgb(${Math.round(255 * kuat)},0,0)`; x.shadowBlur = lebar * k * 2; for (const P of siluet(e)) { x.beginPath(); for (const [u, v] of P) x.lineTo(l.X(u / 100, v / 100) * k - jauh, l.Y(u / 100, v / 100) * k); x.closePath(); x.fill(); } }
    x.restore(); bayangTex.needsUpdate = true;
  }
  let sigUbin = '', letakUbin = new Map(), sigGaris = '';
  function aturUbin() {                        // garis jahitan tiap saku disusun berdampingan di satu bidang; disusun ulang hanya bila daftar atau ukurannya berubah
    const U = [], ada = new Set(); for (const e of daftar) { const R = regang(e); for (const [n, s] of jenisSaku(e.jenis).bagian) { const u = pustaka.lembar[n], k = `${e.id}:${u}`; if (u == null || !syarat(e, s) || ada.has(k)) continue; ada.add(k); const [x0, x1, y0, y1] = pustaka.ubin[u].kotak, P = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(([a, b]) => R.titik(a, b)), X = P.map((p) => p[0]), Y = P.map((p) => p[1]), S0 = [Math.min(...X), Math.min(...Y)]; U.push({ k, u, R, S0, w: Math.max(...X) - S0[0] + 1.5, h: Math.max(...Y) - S0[1] + 1.5 }); } }
    const sig = U.map((t) => t.k + t.R.kunci).join(';');
    if (sig !== sigUbin) {
      sigUbin = sig; const T = new Map(); let x = 0, y = 2.5, b = 0; garisSaku.D.fill(99); garisSaku.best.fill(1e9); U.sort((p, q) => q.h - p.h);
      for (const t of U) { if (x + t.w > S) { x = 0; y += b; b = 0; } if (y + t.h > S) { console.warn('jaket3d: terlalu banyak saku besar, sebagian jahitan tidak digambar'); break; } t.o = [x + 0.75 - t.S0[0], y + 0.75 - t.S0[1]]; x += t.w; b = Math.max(b, t.h); T.set(t.k, t.o); for (const g of pustaka.ubin[t.u].garis) { const L = new Array(g.length); for (let i = 0; i < g.length; i += 2) { const p = t.R.titik(g[i], g[i + 1]); L[i] = p[0] + t.o[0]; L[i + 1] = p[1] + t.o[1]; } tambahGaris(garisSaku, L); } }
      garisSaku.tex.needsUpdate = true; letakUbin = T;
    }
    for (const w of wujud.values()) for (const m of w.jala) {
      const d = m.userData, o = d.ubin == null ? null : letakUbin.get(`${d.saku}:${d.ubin}`), e = d.part === 'TutupSaku' ? daftar.find((q) => q.id === d.saku) : null, sg = `${d.regang.kunci}|${o}|${e?.kunci}`; if (d.sigUbin === sg) continue; d.sigUbin = sg; const A = m.geometry.attributes.uv1;
      if (e) { const r = o && kotakRekat(e, d.regang), B = m.geometry.attributes.rekat, v = r ? [o[0] * 10, (r.v + o[1]) * 10, r.w * 10, r.h * 10 + 64 * Math.round(r.s * 40)] : [0, 0, 0, 0]; for (let i = 0; i < B.count; i++) B.array.set(v, 4 * i); B.needsUpdate = true; }
      const q = lembarRegang(m.name, d.regang).lok; if (!o) A.array.fill(0.5 / S); else for (let i = 0; i < q.length; i += 2) { A.array[i] = (q[i] * 100 + o[0]) / S; A.array[i + 1] = (q[i + 1] * 100 + o[1]) / S; } A.needsUpdate = true;
    }
  }
  function lepasWujud(w) { for (const m of w.jala) { grup.remove(m); m.geometry.dispose(); const i = meshes.indexOf(m); if (i >= 0) meshes.splice(i, 1); } }
  function terapkanSaku(semua = false) {
    for (const m of sendiri.values()) m.dipakai = false; const pakai = new Set(), L = []; let kotor = semua;
    for (const e of daftar) sisiSisi(e).forEach((l, q) => {
      const kunci = `${e.id}${q ? 'c' : 'u'}`; pakai.add(kunci); L.push([e, l]); let w = wujud.get(kunci); const R = regang(e), lbr = jenisSaku(e.jenis).bagian.filter(([, s]) => syarat(e, s)).map(([n]) => n), sigL = lbr.join() + l.cermin, sigT = `${R.kunci},${e.kunci},${l.pola},${l.x.toFixed(3)},${l.y.toFixed(3)},${l.th.toFixed(5)}`;
      if (w && w.sigL !== sigL) { lepasWujud(w); w = null; }
      if (!w) {
        w = { sigL, sigT: '', jala: [] }; wujud.set(kunci, w);
        for (const n of lbr) {
          const B = lembaran.get(n); if (!B) continue; const g = new THREE.BufferGeometry(), A = (a, k, isi) => g.setAttribute(a, new THREE.BufferAttribute(isi || new Float32Array(B.n * k), k)); A('position', 3); A('normal', 3); A('uv', 2); A('uv1', 2); A('rekat', 4); A('color', 4, B.warna.slice()); g.setIndex(l.cermin ? B.bal : B.idx);
          const m = new THREE.Mesh(g, mats[BAHAN[B.part]].luar); m.name = n; m.castShadow = m.receiveShadow = shadows; m.userData = { part: B.part, outer: B.desain, potongan: 'saku', saku: e.id, cermin: !!q, ubin: B.ubin, regang: R }; w.jala.push(m); grup.add(m); meshes.push(m);
        }
      }
      for (const m of w.jala) m.material = bahanUntuk(e, m.userData.part);
      if (semua || w.sigT !== sigT) { w.sigT = sigT; kotor = true; for (const m of w.jala) { m.userData.regang = R; tekuk(m, lembarRegang(m.name, R), l, aoTutup(e, m.name, R)); } }
    });
    for (const [k, w] of wujud) if (!pakai.has(k)) { lepasWujud(w); wujud.delete(k); kotor = true; }
    for (const [k, m] of sendiri) if (!m.dipakai) { m.bahan.dispose(); sendiri.delete(k); } aturUbin();
    // jahitan kantong yang tembus ke badan
    const gr = L.flatMap(([e, l]) => regang(e).jahit.map((j) => j.flatMap(([u, v]) => [l.X(u / 100, v / 100), l.Y(u / 100, v / 100)]))), sg = JSON.stringify(gr.map((g) => [g.length, ...g.slice(0, 6), ...g.slice(-2)].map((v) => +v.toFixed(2))));
    if (sg !== sigGaris) { sigGaris = sg; garisBadan.D.fill(99); garisBadan.best.fill(1e9); for (const g of gr) tambahGaris(garisBadan, g); garisBadan.tex.needsUpdate = true; }
    if (kotor) gambarBayang(L); berubah(kotor);
  }
  // --- API ---
  const salin = (e) => ({ ...e, warna: e.warna && { ...e.warna } }), getSaku = () => daftar.map(salin), cari = (id) => daftar.find((d) => d.id === id);
  // seluruh susunan sekaligus; null = susunan bawaan jaket, [] = tanpa saku
  async function setSaku(list) { const L = list || info.bawaan; if (perluPustaka(L)) await siapkanSaku(); daftar.length = 0; for (const e of L) daftar.push(rapikan({ ...e, id: e.id ?? ++nomor })); nomor = Math.max(nomor, 0, ...daftar.map((e) => +e.id || 0)); terapkanSaku(); return getSaku(); }
  // tanpa x, y: dicarikan tempat kosong. Kembali id, atau null bila tidak ada tempat
  function tambahSaku(opt = {}) {
    if (perluPustaka([{ jenis: 'lis', ...opt }])) throw new Error('jaket3d: tunggu siapkanSaku() dulu'); const id = ++nomor, coba = (e, jauh) => { const p = cariTempat(e, jauh); if (!p) return null; Object.assign(e, p); daftar.push(e); terapkanSaku(); return e.id; };
    if (opt.x != null && opt.y != null) return coba(rapikan({ pola: 'depan', ...opt, id }), 30);
    for (const jauh of [1.6, 6]) for (const t of info.tempat) for (const u of opt.ukuran ? [opt.ukuran] : [undefined, 'kecil']) { const h = coba(rapikan({ ...opt, id, pola: t.pola, x: t.x, y: t.y, ukuran: u }), jauh); if (h != null) return h; }
    return null;
  }
  // ganti jenis / sudut / tutup / kunci / arah / lipit / ukuran / lebar / tinggi / warna / sisi ('kiri' | 'kanan' | 'keduanya'). lebar, tinggi null = ukuran normal; warna: { saku: '#..' } menambah, { saku: null } = ikut warna umum lagi.
  // Bila tidak muat di tempatnya, digeser ke tempat sah terdekat; lebar & tinggi berhenti di ukuran terbesar yang masih muat. false = tidak ada tempat (tidak diubah)
  function ubahSaku(id, opt = {}) {
    const e = cari(id); if (!e) return false; if (opt.jenis && perluPustaka([opt])) throw new Error('jaket3d: tunggu siapkanSaku() dulu');
    const { sisi, ...lain } = opt, b = { ...e, ...lain, id }, ganti = opt.jenis && opt.jenis !== e.jenis; if (opt.warna) b.warna = { ...e.warna, ...opt.warna };
    if (ganti) for (const k of ['tutup', 'kunci', 'sudut', 'lipit']) if (opt[k] == null) b[k] = null; if (ganti && b.lipit == null) b.lipit = true; if (ganti || opt.ukuran) { b.lebar = opt.lebar ?? null; b.tinggi = opt.tinggi ?? null; } if (ganti && !opt.ukuran) b.ukuran = null;
    if (sisi === 'keduanya') b.pasangan = true; else if (sisi) { b.pasangan = false; if (Math.abs(b.x - tengah[b.pola]) < 1) b.x = tengah[b.pola] + 12; if (kiriKanan(b) !== sisi) Object.assign(b, seberang(b)); }
    rapikan(b); if (Object.keys(opt).every((k) => k === 'warna' || k === 'kunci')) { Object.assign(e, b); terapkanSaku(); return true; }      // letaknya tidak berubah
    if (!ganti && !sisi && !opt.ukuran && (opt.lebar != null || opt.tinggi != null)) {      // penggeser ukuran: tumbuh sampai mentok
      let p = cariTempat(b, 2.5);
      if (!p) { const [w0, h0] = ukuranPakai(e), [w1, h1] = ukuranPakai(b); let lo = 0, hi = 1, baik = null; for (let q = 0; q < 6; q++) { const t = 0.5 * (lo + hi), c = rapikan({ ...b, lebar: w0 + (w1 - w0) * t, tinggi: h0 + (h1 - h0) * t }), z = cariTempat(c, 2.5); if (z) { baik = [c, z]; lo = t; } else hi = t; } if (!baik) return false; Object.assign(b, baik[0]); p = baik[1]; }
      Object.assign(e, b, p); terapkanSaku(); return true;
    }
    let p = cariTempat(b, 14); if (!p && !opt.ukuran && jenisSaku(b.jenis).ukuran.kecil && b.ukuran === 'besar') { b.ukuran = 'kecil'; p = cariTempat(b, 14); } if (!p) return false; Object.assign(e, b, p); terapkanSaku(); return true;
  }
  // pindahkan pusat saku; { cermin: true } = x, y milik sisi pasangannya. Kembali letak yang dipakai (tempat sah terdekat) atau null
  function geserSaku(id, { pola, x, y, cermin = false }) { const e = cari(id); if (!e || (pola && !tengah[pola])) return null; const b = { ...e, pola: pola || e.pola, x, y }; if (cermin && e.pasangan) Object.assign(b, seberang(b)); const p = cariTempat(b, 8); if (!p) return null; Object.assign(e, { pola: b.pola }, p); terapkanSaku(); return salin(e); }
  function hapusSaku(id) { const i = daftar.findIndex((d) => d.id === id); if (i < 0) return false; daftar.splice(i, 1); terapkanSaku(); return true; }
  // ukuran yang dipakai (cm): tinggi termasuk tutup; tampak = tinggi yang terlihat bila tanpa tutup; batas = [terkecil, terbesar] atau null bila tidak bisa diatur
  function ukuranSaku(id) { const e = cari(id); if (!e) return null; const j = jenisSaku(e.jenis), R = regang(e), kurang = e.tutup === 'tanpa' ? j.tanpa_kurang || 0 : 0; return { lebar: R.W, tinggi: R.H, tampak: Math.round((R.H - kurang) * 10) / 10, kurang, khusus: e.lebar != null || e.tinggi != null, batas: j.batas }; }
  const kiriKanan = ({ pola, x }) => (Math.abs(x - tengah[pola]) < 1 ? 'tengah' : (x > tengah[pola]) === (pola === 'depan') ? 'kiri' : 'kanan');      // sisi pemakai
  // letak tiap sisi di bidang pola: pusat, sudut (derajat), tapak (cm), sisi pemakai
  const letakSaku = (id) => { const e = cari(id); return e ? sisiSisi(e).map((l, q) => ({ pola: l.pola, x: l.x, y: l.y, sudut: (-l.dasar * 180) / Math.PI, cermin: !!q, sisi: kiriKanan(l), tapak: tapak(e, l) })) : []; };
  // dipakai jaket3d.js: permukaan badan untuk bentuk bawah yang dipilih, dan tebal isian
  const muatan = {}, muatPermukaan = (b) => (muatan[b] ??= fetch(url(info.permukaan.berkas.replace('{bawah}', b))).then((r) => { if (!r.ok) throw new Error('jaket3d: peta permukaan tidak termuat'); return r.arrayBuffer(); }).then((d) => { muatan[b].peta = buatPermukaan(info.permukaan, d); }).catch((e) => { delete muatan[b]; throw e; }));
  const pasangBentuk = (b, f) => { const lama = tebal.f; tebal.f = f; if (bentukKini !== b) { bentukKini = b; permukaan = muatan[b].peta; if (daftar.length) terapkanSaku(true); } else if (lama !== f) for (const w of wujud.values()) for (const m of w.jala) tebalkan(m, f); };
  return { info, grup, muatPermukaan, pasangBentuk, bahan: () => [...sendiri.entries()].map(([k, m]) => ({ part: BAHAN[k.split(':')[1]], bahan: m.bahan })), dispose: () => { for (const m of sendiri.values()) m.bahan.dispose(); garisBadan.tex.dispose(); garisSaku.tex.dispose(); bayangTex.dispose(); }, api: { siapkanSaku, getSaku, setSaku, tambahSaku, ubahSaku, geserSaku, hapusSaku, ukuranSaku, letakSaku } };
}
