// ==========================================================
// Logo ikut tampil di sisi lain baju.
//
// Dari siluet keempat foto diukur model badan sederhana:
//   - badan  = superelips (dada & punggung rata, sisi membulat), lebar & tebal per ketinggian
//   - lengan = tabung elips di kiri & kanan badan
// Logo yang ditaruh di satu sisi dicari letaknya di permukaan model, lalu
// "dibungkus" ke kain: setiap irisan logo digambar di sisi lain sesuai sudut
// pandangnya. Bagian yang membelakangi kamera atau tertutup lengan/badan tidak digambar.
//
// Arah (dilihat dari atas, x = kiri pemakai, z = depan pemakai):
//   depan   : kamera di +z, kanan gambar = +x
//   belakang: kamera di −z, kanan gambar = −x
//   kiri    : kamera di +x (sisi kiri pemakai), kanan gambar = −z (punggung)
//   kanan   : kamera di −x, kanan gambar = +z
// ==========================================================
import type { GarmentRig, RigView, ViewSide } from '@/types'
import { loadImage } from '@/lib/assets'

const SIDES: ViewSide[] = ['front', 'back', 'left', 'right']

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))
const round = (v: number, d = 1) => Math.round(v * 10 ** d) / 10 ** d
function quantile(xs: number[], q: number) {
  const s = xs.filter(Number.isFinite).sort((a, b) => a - b)
  return s.length ? s[Math.min(s.length - 1, Math.floor(s.length * q))]! : NaN
}

type Vec = [number, number] // (x, z)
const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1]
const unit = (v: Vec): Vec => {
  const l = Math.hypot(v[0], v[1]) || 1
  return [v[0] / l, v[1] / l]
}
/** d = arah dari baju ke kamera, r = arah kanan gambar. */
const CAMERA: Record<ViewSide, { d: Vec; r: Vec }> = {
  front: { d: [0, 1], r: [1, 0] },
  back: { d: [0, -1], r: [-1, 0] },
  left: { d: [1, 0], r: [0, -1] },
  right: { d: [-1, 0], r: [0, 1] },
}

// ---------------------------------------------------------------
// 1. Ukur siluet foto
// ---------------------------------------------------------------
type Run = [number, number]
interface Silhouette {
  aspect: number
  rows: Run[][]
  /** Ujung atas & bawah baju (pecahan tinggi foto). */
  top: number
  bottom: number
}

function readSilhouette(img: HTMLImageElement): Silhouette {
  const w = 240
  const h = Math.max(1, Math.round((w * img.naturalHeight) / img.naturalWidth))
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const g = c.getContext('2d', { willReadFrequently: true })!
  g.drawImage(img, 0, 0, w, h)
  const px = g.getImageData(0, 0, w, h).data
  let clear = 0
  for (let i = 3; i < px.length; i += 4) if (px[i]! < 128) clear++
  const useAlpha = clear > w * h * 0.02
  // Foto tanpa transparansi: warna rata-rata keempat pojok dianggap latar.
  const bg = [0, 0, 0]
  for (const [x, y] of [[0, 0], [w - 1, 0], [0, h - 1], [w - 1, h - 1]] as const) {
    const i = (y * w + x) * 4
    for (let j = 0; j < 3; j++) bg[j]! += px[i + j]! / 4
  }
  const solid = (i: number) =>
    useAlpha
      ? px[i + 3]! >= 128
      : Math.abs(px[i]! - bg[0]!) + Math.abs(px[i + 1]! - bg[1]!) + Math.abs(px[i + 2]! - bg[2]!) > 45

  const rows: Run[][] = []
  let top = -1
  let bottom = -1
  for (let y = 0; y < h; y++) {
    const runs: Run[] = []
    let start = -1
    let count = 0
    for (let x = 0; x <= w; x++) {
      const on = x < w && solid((y * w + x) * 4)
      if (on) {
        count++
        if (start < 0) start = x
      } else if (start >= 0) {
        const prev = runs[runs.length - 1]
        // gabungkan celah ≤ 2 piksel (jahitan, garis tipis)
        if (prev && start / w - prev[1] <= 2 / w) prev[1] = x / w
        else runs.push([start / w, x / w])
        start = -1
      }
    }
    rows.push(runs)
    if (count > w * 0.02) {
      if (top < 0) top = y
      bottom = y
    }
  }
  return { aspect: img.naturalHeight / img.naturalWidth, rows, top: Math.max(0, top) / h, bottom: (bottom + 1) / h }
}

/** Baris siluet pada ketinggian v (0 = atas baju, 1 = bawah baju). */
const rowAt = (s: Silhouette, v: number) =>
  s.rows[clamp(Math.round((s.top + v * (s.bottom - s.top)) * s.rows.length), 0, s.rows.length - 1)]!
const spanOf = (runs: Run[]): Run | null => (runs.length ? [runs[0]![0], runs[runs.length - 1]![1]] : null)
const steps = (from: number, to: number, n = 24) => Array.from({ length: n }, (_, i) => from + ((to - from) * i) / (n - 1))

/** Ubah posisi di foto (pecahan) ↔ koordinat model (satuan = lebar foto acuan). */
const toModel = (v: RigView, X: number, Y: number) => ({ u: (X - v.cx) / v.k, y: ((Y - v.top) * v.aspect) / v.k })
const toImage = (v: RigView, u: number, y: number) => ({ X: v.cx + u * v.k, Y: v.top + (y * v.k) / v.aspect })

/** Ukur model badan dari foto-foto sisi. Null bila foto tidak bisa dibaca. */
async function measureRig(images: Partial<Record<ViewSide, string | undefined>>): Promise<GarmentRig | null> {
  const sil: Partial<Record<ViewSide, Silhouette>> = {}
  await Promise.all(
    SIDES.map(async (s) => {
      const src = images[s]
      if (!src) return
      try {
        sil[s] = readSilhouette(await loadImage(src))
      } catch {
        /* foto rusak: lewati sisi ini */
      }
    }),
  )
  const present = SIDES.filter((s) => sil[s] && sil[s]!.bottom > sil[s]!.top)
  const ref = sil[present[0]!]
  if (!ref) return null
  const refH = (ref.bottom - ref.top) * ref.aspect
  // Foto render 3D biasanya diambil dengan kamera yang sama → skala & tinggi identik.
  const sameCamera = present.every((s) => {
    const v = sil[s]!
    return Math.abs(v.aspect / ref.aspect - 1) < 0.02 && Math.abs(((v.bottom - v.top) * v.aspect) / refH - 1) < 0.08
  })

  const views: GarmentRig['views'] = {}
  for (const s of present) {
    const v = sil[s]!
    const faceOn = s === 'front' || s === 'back'
    const mids = steps(faceOn ? 0.1 : 0.3, 0.92)
      .map((t) => spanOf(rowAt(v, t)))
      .filter((r): r is Run => !!r)
      .map(([a, b]) => (a + b) / 2)
    views[s] = {
      cx: quantile(mids, 0.5) || 0.5,
      top: sameCamera ? ref.top : v.top,
      k: sameCamera ? 1 : ((v.bottom - v.top) * v.aspect) / refH,
      aspect: v.aspect,
    }
  }

  // Badan: setengah lebar dari foto depan/belakang (dekat keliman, di bawah manset).
  const faces = (['front', 'back'] as const).filter((s) => sil[s])
  const halfW: number[] = []
  const armW: number[] = []
  for (const s of faces) {
    const v = sil[s]!
    const view = views[s]!
    for (const t of steps(0.5, 0.985, 30)) {
      const runs = rowAt(v, t)
      const body = runs.find(([a, b]) => a <= view.cx && view.cx <= b)
      if (body) halfW.push((body[1] - body[0]) / 2 / view.k)
      if (runs.length >= 3) {
        armW.push((runs[0]![1] - runs[0]![0]) / 2 / view.k, (runs[runs.length - 1]![1] - runs[runs.length - 1]![0]) / 2 / view.k)
      }
    }
  }
  const a = quantile(halfW, 0.25) || 0.27
  // Tebal badan dari foto samping.
  const depth: number[] = []
  for (const s of ['left', 'right'] as const) {
    const v = sil[s]
    if (!v) continue
    for (const t of steps(0.35, 0.85)) {
      const sp = spanOf(rowAt(v, t))
      if (sp) depth.push((sp[1] - sp[0]) / 2 / views[s]!.k)
    }
  }
  // Siluet samping ikut memuat tonjolan saku & kain punggung yang menggantung: kurangi sedikit.
  const b = clamp((quantile(depth, 0.5) || a * 0.85) * 0.92, a * 0.45, a)
  const rx = clamp(quantile(armW, 0.5) || a * 0.3, a * 0.15, a * 0.5)
  const rz = clamp(b * 0.5, rx * 0.9, rx * 1.8)

  // Profil badan per ketinggian (kemeja menggantung: dada atas lebih tipis dari bagian bawah).
  const yMax = Math.max(...present.map((s) => ((sil[s]!.bottom - sil[s]!.top) * sil[s]!.aspect) / views[s]!.k))
  const ys = steps(0, yMax, 41)
  const rowAtY = (s: ViewSide, y: number) => {
    const v = sil[s]!
    const view = views[s]!
    return v.rows[clamp(Math.round((view.top + (y * view.k) / view.aspect) * v.rows.length), 0, v.rows.length - 1)]!
  }
  const fill = (xs: number[], fallback: number) => {
    const idx = xs.map((x, i) => (Number.isFinite(x) ? i : -1)).filter((i) => i >= 0)
    if (!idx.length) return xs.map(() => fallback)
    return xs.map((x, i) => {
      if (Number.isFinite(x)) return round(x, 4)
      const near = idx.reduce((b, j) => (Math.abs(j - i) < Math.abs(b - i) ? j : b), idx[0]!)
      return round(xs[near]!, 4)
    })
  }
  const half = ys.map((y) => {
    const vals = faces.flatMap((s) => {
      const runs = rowAtY(s, y)
      const view = views[s]!
      const body = runs.find(([p, q]) => p <= view.cx && view.cx <= q)
      // Hanya baris tempat lengan terpisah dari badan (atau sudah di bawah manset).
      return body && (runs.length >= 3 || runs.length === 1) && (body[1] - body[0]) / 2 / view.k < a * 1.15
        ? [(body[1] - body[0]) / 2 / view.k]
        : []
    })
    return vals.length ? vals.reduce((p, q) => p + q, 0) / vals.length : NaN
  })
  const depthMid = ys.map((y) => {
    const vals = (['left', 'right'] as const).flatMap((s) => {
      if (!sil[s]) return []
      const sp = spanOf(rowAtY(s, y))
      const view = views[s]!
      if (!sp || sp[1] - sp[0] < 0.02) return []
      const m = ((sp[0] + sp[1]) / 2 - view.cx) / view.k
      return [{ b: (sp[1] - sp[0]) / 2 / view.k, z: s === 'left' ? -m : m }]
    })
    return vals.length
      ? { b: vals.reduce((p, q) => p + q.b, 0) / vals.length, z: vals.reduce((p, q) => p + q.z, 0) / vals.length }
      : { b: NaN, z: NaN }
  })

  // Lengan: baris foto depan yang lebih lebar dari badan.
  let sTop = 0.12
  let sBottom = 0.95
  let axis = Array.from({ length: 21 }, () => a + rx * 0.6)
  const face = faces[0]
  if (face) {
    const v = sil[face]!
    const view = views[face]!
    const yOf = (t: number) => ((t * (v.bottom - v.top)) * v.aspect) / view.k
    const outer = (t: number) => {
      const sp = spanOf(rowAt(v, t))
      return sp ? Math.max(view.cx - sp[0], sp[1] - view.cx) / view.k : 0
    }
    const ts = steps(0, 1, 80).filter((t) => outer(t) > a * 1.12)
    if (ts.length > 3) {
      const t0 = ts[0]!
      const t1 = ts[ts.length - 1]!
      sTop = yOf(t0)
      sBottom = yOf(t1)
      axis = steps(t0, t1, 21).map((t) => Math.max(a * 0.9, outer(t) - rx))
    } else {
      sTop = yOf(sTop)
      sBottom = yOf(sBottom)
    }
  }
  const torso: GarmentRig['torso'] = { a: round(a, 4), b: round(b, 4), y1: round(yMax, 4), half: fill(half, a) }
  if (depthMid.some((d) => Number.isFinite(d.b))) {
    torso.depth = fill(depthMid.map((d) => d.b), b)
    torso.mid = fill(depthMid.map((d) => d.z), 0)
  }
  return { views, torso, sleeve: { rx: round(rx, 4), rz: round(rz, 4), z: 0, top: round(sTop, 4), bottom: round(sBottom, 4), axis: axis.map((x) => round(x, 4)) } }
}


const rigCache = new Map<string, Promise<GarmentRig | null>>()
const srcKey = (s?: string) => (s ? `${s.length}:${s.slice(0, 80)}:${s.slice(-80)}` : '')

/** Model badan untuk satu set foto (diukur sekali, lalu disimpan di memori). */
export function rigFor(images: Partial<Record<ViewSide, string | undefined>>): Promise<GarmentRig | null> {
  const key = SIDES.map((s) => srcKey(images[s])).join('|')
  let hit = rigCache.get(key)
  if (!hit) {
    hit = measureRig(images).catch(() => null)
    rigCache.set(key, hit)
    if (rigCache.size > 12) rigCache.delete(rigCache.keys().next().value!)
  }
  return hit
}

// ---------------------------------------------------------------
// 2. Permukaan model
// ---------------------------------------------------------------
type Part = 'torso' | 'sleeveL' | 'sleeveR'
interface Anchor {
  part: Part
  /** Sudut keliling (rad): 0 = menghadap depan, 90° = menghadap kiri pemakai. */
  t: number
  /** Ketinggian (satuan model, dari atas baju). */
  y: number
  /** Jarak titik ke permukaan model (satuan model); besar = di luar baju. */
  err: number
}

function sleeveAxis(rig: GarmentRig, y: number) {
  const { top, bottom, axis } = rig.sleeve
  const f = clamp((y - top) / (bottom - top || 1), 0, 1) * (axis.length - 1)
  const i = Math.floor(f)
  const j = Math.min(axis.length - 1, i + 1)
  return axis[i]! + (axis[j]! - axis[i]!) * (f - i)
}

/** Nilai profil (lebar/tebal per ketinggian) di ketinggian y. */
function profile(xs: number[] | undefined, y: number, y1: number | undefined, fallback: number) {
  if (!xs?.length || !y1) return fallback
  const f = clamp(y / y1, 0, 1) * (xs.length - 1)
  const i = Math.floor(f)
  const j = Math.min(xs.length - 1, i + 1)
  return xs[i]! + (xs[j]! - xs[i]!) * (f - i)
}

/**
 * Penampang: superelips |x/rx|^n + |z/rz|^n = 1. Badan n = 4 (dada & punggung rata,
 * sisi membulat — cocok dengan foto: saku dada di samping tampak ±separuh lebarnya);
 * lengan n = 2 (elips biasa).
 */
function section(rig: GarmentRig, part: Part, y: number) {
  const T = rig.torso
  return part === 'torso'
    ? { rx: profile(T.half, y, T.y1, T.a), rz: profile(T.depth, y, T.y1, T.b), cx: 0, cz: profile(T.mid, y, T.y1, 0), n: 4 }
    : { rx: rig.sleeve.rx, rz: rig.sleeve.rz, cx: (part === 'sleeveL' ? 1 : -1) * sleeveAxis(rig, y), cz: rig.sleeve.z, n: 2 }
}

function pointOn(sec: ReturnType<typeof section>, t: number) {
  const sin = Math.sin(t)
  const cos = Math.cos(t)
  const e = 2 / sec.n
  const f = (2 * (sec.n - 1)) / sec.n
  const p: Vec = [sec.cx + sec.rx * Math.sign(sin) * Math.abs(sin) ** e, sec.cz + sec.rz * Math.sign(cos) * Math.abs(cos) ** e]
  const n = unit([(Math.sign(sin) * Math.abs(sin) ** f) / sec.rx, (Math.sign(cos) * Math.abs(cos) ** f) / sec.rz])
  return { p, n }
}

type Section = ReturnType<typeof section>
const inSleeveRows = (rig: GarmentRig, y: number) => y >= rig.sleeve.top && y <= rig.sleeve.bottom

/** Cari titik permukaan di balik posisi (X, Y) pada foto satu sisi. */
function anchorAt(rig: GarmentRig, side: ViewSide, X: number, Y: number): Anchor | null {
  const v = rig.views[side]
  if (!v) return null
  const { u, y } = toModel(v, X, Y)
  const cam = CAMERA[side]
  let part: Part = 'torso'
  if (inSleeveRows(rig, y)) {
    if (side === 'front' || side === 'back') {
      if (Math.abs(u) > section(rig, 'torso', y).rx * 0.95) part = u * cam.r[0] > 0 ? 'sleeveL' : 'sleeveR'
    } else if (Math.abs(u - rig.sleeve.z * cam.r[1]) <= rig.sleeve.rz) {
      part = side === 'left' ? 'sleeveL' : 'sleeveR'
    }
  }
  const sec = section(rig, part, y)
  let best = 0
  if (part !== 'torso') {
    // Lengan (tabung): jarak dari garis tengah lengan di foto → sudut keliling secara linear.
    // Logo di tepi lengan = di sisi luar lengan (90°), tidak terlalu peka pada selisih 1–2 piksel di tepi.
    const half = Math.abs(cam.r[0]) * sec.rx + Math.abs(cam.r[1]) * sec.rz
    const f = (u - dot([sec.cx, sec.cz], cam.r)) / half
    const phi = clamp(f, -1, 1) * (Math.PI / 2)
    const want: Vec = [Math.cos(phi) * cam.d[0] + Math.sin(phi) * cam.r[0], Math.cos(phi) * cam.d[1] + Math.sin(phi) * cam.r[1]]
    let score = -Infinity
    for (let i = 0; i < 720; i++) {
      const t = -Math.PI + (i * Math.PI) / 360
      const d = dot(pointOn(sec, t).n, want)
      if (d > score) {
        score = d
        best = t
      }
    }
    return { part, t: best, y, err: Math.max(0, Math.abs(f) - 1) * half }
  }
  // Badan: titik permukaan yang menghadap kamera dan jatuh tepat di posisi ini.
  let err = Infinity
  for (let i = 0; i < 720; i++) {
    const t = -Math.PI + (i * Math.PI) / 360
    const s = pointOn(sec, t)
    if (dot(s.n, cam.d) <= 0) continue
    const e = Math.abs(dot(s.p, cam.r) - u)
    if (e < err) {
      err = e
      best = t
    }
  }
  return { part, t: best, y, err }
}

/** Keliling penampang sebagai tabel panjang busur (untuk berjalan di kain sejauh s). */
interface Ring {
  pts: Vec[]
  nrm: Vec[]
  len: number[]
  total: number
}
const RING_N = 360
function ringOf(sec: Section): Ring {
  const pts: Vec[] = []
  const nrm: Vec[] = []
  const len: number[] = []
  let acc = 0
  for (let i = 0; i <= RING_N; i++) {
    const { p, n } = pointOn(sec, -Math.PI + (i * 2 * Math.PI) / RING_N)
    if (i > 0) acc += Math.hypot(p[0] - pts[i - 1]![0], p[1] - pts[i - 1]![1])
    pts.push(p)
    nrm.push(n)
    len.push(acc)
  }
  return { pts, nrm, len, total: acc }
}
function arcAt(r: Ring, t: number) {
  const f = (((t + Math.PI) / (2 * Math.PI)) % 1) * RING_N
  const i = Math.floor(f)
  return r.len[i]! + (r.len[i + 1]! - r.len[i]!) * (f - i)
}
function atArc(r: Ring, s: number) {
  const x = ((s % r.total) + r.total) % r.total
  let lo = 0
  let hi = RING_N
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if (r.len[mid]! <= x) lo = mid
    else hi = mid
  }
  const f = (x - r.len[lo]!) / (r.len[hi]! - r.len[lo]! || 1)
  const a = r.pts[lo]!
  const b = r.pts[hi]!
  const p: Vec = [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]
  const n = unit([r.nrm[lo]![0] + (r.nrm[hi]![0] - r.nrm[lo]![0]) * f, r.nrm[lo]![1] + (r.nrm[hi]![1] - r.nrm[lo]![1]) * f])
  return { p, n }
}

/** Apakah titik p (bagian `part`) tertutup bagian lain bila dilihat dari kamera `cam`. */
function covered(rig: GarmentRig, part: Part, p: Vec, y: number, cam: { d: Vec }) {
  const others: Part[] = part === 'torso' ? ['sleeveL', 'sleeveR'] : ['torso', part === 'sleeveL' ? 'sleeveR' : 'sleeveL']
  const along = cam.d[0] !== 0 ? 0 : 1
  const across = 1 - along
  const dir = cam.d[along]!
  for (const q of others) {
    if (q !== 'torso' && !inSleeveRows(rig, y)) continue
    const sec = section(rig, q, y)
    const c: Vec = [sec.cx, sec.cz]
    const r: Vec = [sec.rx, sec.rz]
    const off = Math.abs(p[across] - c[across]) / r[across]
    if (off >= 1) continue
    const ext = r[along] * (1 - off ** sec.n) ** (1 / sec.n)
    if ((c[along] + dir * ext - p[along]) * dir > 0.004) return true
  }
  return false
}

// ---------------------------------------------------------------
// 3. Bungkus logo ke kain & gambar di sisi lain
// ---------------------------------------------------------------
export interface WrapSource {
  /** Sisi tempat logo ditaruh & pusatnya (pecahan foto 0–1). */
  side: ViewSide
  x: number
  y: number
  /** Lebar & tinggi kotak logo (pecahan LEBAR foto sisi asal). */
  w: number
  h: number
}

/** Satu potongan logo: kotak sumber (pecahan 0–1 logo) → kotak tujuan (pecahan foto sisi tujuan). */
export interface WrapCell {
  sx0: number
  sx1: number
  sy0: number
  sy1: number
  X0: number
  X1: number
  Y0: number
  Y1: number
  alpha: number
}

/**
 * Potongan-potongan logo yang terlihat dari sisi `to`. Kosong bila logo tidak
 * terlihat dari sana (membelakangi kamera, tertutup, atau di luar baju).
 */
export function wrapCells(rig: GarmentRig, src: WrapSource, to: ViewSide): WrapCell[] {
  const vs = rig.views[src.side]
  const vt = rig.views[to]
  if (!vs || !vt || src.side === to || !(src.w > 0) || !(src.h > 0)) return []
  const an = anchorAt(rig, src.side, src.x, src.y)
  if (!an || an.err > 0.06) return []
  const cam = CAMERA[to]
  const wM = src.w / vs.k
  const hM = src.h / vs.k
  const N = clamp(Math.round(wM / 0.004), 8, 64)
  const M = clamp(Math.round(hM / 0.015), 1, 16)
  const cells: WrapCell[] = []
  for (let j = 0; j < M; j++) {
    const y0 = an.y + (j / M - 0.5) * hM
    const y1 = an.y + ((j + 1) / M - 0.5) * hM
    const yc = (y0 + y1) / 2
    const ring = ringOf(section(rig, an.part, yc))
    const s0 = arcAt(ring, an.t)
    // Kanan logo = kanan bila permukaan dilihat dari luar (normal diputar −90°).
    const here = atArc(ring, s0)
    const ahead = atArc(ring, s0 + 0.002)
    const dir = dot([ahead.p[0] - here.p[0], ahead.p[1] - here.p[1]], [here.n[1], -here.n[0]]) >= 0 ? 1 : -1
    const Y0 = toImage(vt, 0, y0).Y
    const Y1 = toImage(vt, 0, y1).Y
    let prev: { X: number; vis: number; hidden: boolean } | null = null
    for (let i = 0; i <= N; i++) {
      const q = atArc(ring, s0 + dir * (i / N - 0.5) * wM)
      const cur = {
        X: toImage(vt, dot(q.p, cam.r), yc).X,
        vis: dot(q.n, cam.d),
        hidden: covered(rig, an.part, q.p, yc, cam),
      }
      if (prev) {
        const vis = (prev.vis + cur.vis) / 2
        if (vis > 0.03 && !prev.hidden && !cur.hidden && cur.X > prev.X) {
          cells.push({ sx0: (i - 1) / N, sx1: i / N, sy0: j / M, sy1: (j + 1) / M, X0: prev.X, X1: cur.X, Y0, Y1, alpha: Math.min(1, vis * 8) })
        }
      }
      prev = cur
    }
  }
  return cells
}

/** Luas tampak (pecahan foto) — untuk memutuskan apakah logo "terlihat". */
export const wrapArea = (cells: WrapCell[]) => cells.reduce((n, c) => n + (c.X1 - c.X0) * (c.Y1 - c.Y0), 0)

/** Gambar logo (kanvas datar) yang sudah dibungkus ke kain di kanvas sisi tujuan (W×H piksel). */
export function drawWrapped(ctx: CanvasRenderingContext2D, W: number, H: number, cells: WrapCell[], art: CanvasImageSource & { width: number; height: number }) {
  const alpha = ctx.globalAlpha
  for (const c of cells) {
    // Tepi dibulatkan ke piksel agar potongan bersebelahan tidak menyisakan garis.
    const x0 = Math.round(c.X0 * W)
    const x1 = Math.round(c.X1 * W)
    const y0 = Math.round(c.Y0 * H)
    const y1 = Math.round(c.Y1 * H)
    if (x1 <= x0 || y1 <= y0) continue
    ctx.globalAlpha = alpha * c.alpha
    ctx.drawImage(art, c.sx0 * art.width, c.sy0 * art.height, (c.sx1 - c.sx0) * art.width, (c.sy1 - c.sy0) * art.height, x0, y0, x1 - x0, y1 - y0)
  }
  ctx.globalAlpha = alpha
}
