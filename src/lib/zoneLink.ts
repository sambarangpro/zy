// ==========================================================
// Titik cetak tertaut antar sisi.
//
// Satu tempat di baju (dada kiri, patch lengan, punggung) sering terlihat dari
// lebih dari satu foto. Owner cukup membuat titik di satu sisi lalu menekan
// "Hubungkan"; letak, kemiringan, dan lengkung kain di sisi lain dihitung dari
// model badan sederhana yang diukur dari siluet keempat foto:
//   - badan  = elips (setengah lebar a, setengah tebal b)
//   - lengan = tabung elips di kiri & kanan badan
// Logo yang ditaruh di satu titik lalu digambar ulang di titik pasangannya:
// dipampatkan sesuai sudut, melengkung mengikuti kain, dan bagian yang
// membelakangi kamera tidak digambar.
//
// Arah (dilihat dari atas, x = kiri pemakai, z = depan pemakai):
//   depan  : kamera di +z, kanan gambar = +x
//   belakang: kamera di −z, kanan gambar = −x
//   kiri   : kamera di +x (sisi kiri pemakai), kanan gambar = −z (punggung)
//   kanan  : kamera di −x, kanan gambar = +z
// Sudut kemiringan (rotationY) positif = permukaan menghadap ke kanan gambar,
// sama dengan rotateY di CSS.
// ==========================================================
import type { GarmentRig, PrintZone, RigView, ViewSide } from '@/types'
import { loadImage } from '@/lib/assets'

export const LINK_SIDES: ViewSide[] = ['front', 'back', 'left', 'right']
const SIDE_NAME: Record<ViewSide, string> = { front: 'depan', back: 'belakang', left: 'kiri', right: 'kanan' }
const DEG = Math.PI / 180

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
export async function measureRig(images: Partial<Record<ViewSide, string | undefined>>): Promise<GarmentRig | null> {
  const sil: Partial<Record<ViewSide, Silhouette>> = {}
  await Promise.all(
    LINK_SIDES.map(async (s) => {
      const src = images[s]
      if (!src) return
      try {
        sil[s] = readSilhouette(await loadImage(src))
      } catch {
        /* foto rusak: lewati sisi ini */
      }
    }),
  )
  const present = LINK_SIDES.filter((s) => sil[s] && sil[s]!.bottom > sil[s]!.top)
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

// ---------------------------------------------------------------
// 2. Titik di permukaan model
// ---------------------------------------------------------------
type Part = 'torso' | 'sleeveL' | 'sleeveR'
interface Anchor {
  part: Part
  /** Sudut keliling (rad): 0 = menghadap depan, 90° = menghadap kiri pemakai. */
  t: number
  /** Ketinggian (satuan model, dari atas baju). */
  y: number
}

function sleeveAxis(rig: GarmentRig, y: number) {
  const { top, bottom, axis } = rig.sleeve
  const f = clamp((y - top) / (bottom - top || 1), 0, 1) * (axis.length - 1)
  const i = Math.floor(f)
  const j = Math.min(axis.length - 1, i + 1)
  return axis[i]! + (axis[j]! - axis[i]!) * (f - i)
}

/**
 * Penampang: superelips |x/rx|^n + |z/rz|^n = 1. Badan n = 4 (dada & punggung rata,
 * sisi membulat — cocok dengan foto: saku dada di samping tampak ±separuh lebarnya);
 * lengan n = 2 (elips biasa).
 */
function profile(xs: number[] | undefined, y: number, y1: number | undefined, fallback: number) {
  if (!xs?.length || !y1) return fallback
  const f = clamp(y / y1, 0, 1) * (xs.length - 1)
  const i = Math.floor(f)
  const j = Math.min(xs.length - 1, i + 1)
  return xs[i]! + (xs[j]! - xs[i]!) * (f - i)
}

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

/** Posisi, arah hadap, dan jari-jari lengkung (satuan model) di satu titik permukaan. */
function surface(rig: GarmentRig, { part, t, y }: Anchor) {
  const sec = section(rig, part, y)
  const { p, n } = pointOn(sec, t)
  // Jari-jari lengkung = panjang busur ÷ perubahan arah hadap (dihitung numerik).
  const h = 0.6 * DEG
  const A = pointOn(sec, t - h)
  const B = pointOn(sec, t + h)
  const turn = Math.abs(Math.atan2(A.n[0] * B.n[1] - A.n[1] * B.n[0], dot(A.n, B.n)))
  const rho = turn > 1e-6 ? Math.min(20, Math.hypot(B.p[0] - A.p[0], B.p[1] - A.p[1]) / turn) : 20
  return { p, n, rho }
}

/** Titik model dilihat dari satu sisi. */
function seen(rig: GarmentRig, side: ViewSide, anchor: Anchor) {
  const v = rig.views[side]
  if (!v) return null
  const { p, n, rho } = surface(rig, anchor)
  const cam = CAMERA[side]
  const { X, Y } = toImage(v, dot(p, cam.r), anchor.y)
  return { X, Y, psi: Math.atan2(dot(n, cam.r), dot(n, cam.d)), rho, view: v }
}

/** Cari titik model di balik posisi (X, Y) pada foto satu sisi. */
function anchorAt(rig: GarmentRig, side: ViewSide, X: number, Y: number): Anchor | null {
  const v = rig.views[side]
  if (!v) return null
  const { u, y } = toModel(v, X, Y)
  const cam = CAMERA[side]
  let part: Part = 'torso'
  if (y >= rig.sleeve.top && y <= rig.sleeve.bottom) {
    if (side === 'front' || side === 'back') {
      if (Math.abs(u) > section(rig, 'torso', y).rx * 0.95) part = u * cam.r[0] > 0 ? 'sleeveL' : 'sleeveR'
    } else if (Math.abs(u - rig.sleeve.z * cam.r[1]) <= rig.sleeve.rz) {
      part = side === 'left' ? 'sleeveL' : 'sleeveR'
    }
  }
  let best = 0
  let err = Infinity
  for (let i = 0; i < 720; i++) {
    const t = -Math.PI + (i * Math.PI) / 360
    const s = surface(rig, { part, t, y })
    if (dot(s.n, cam.d) <= 0) continue
    const e = Math.abs(dot(s.p, cam.r) - u)
    if (e < err) {
      err = e
      best = t
    }
  }
  return { part, t: best, y }
}

// ---------------------------------------------------------------
// 3. Proyeksi busur kain ↔ lebar tampak
// ---------------------------------------------------------------
/** Panjang busur a (dari jangkar) → geseran tampak di foto. */
export function apparent(a: number, psi: number, rho: number) {
  return rho > 0 ? rho * (Math.sin(psi + a / rho) - Math.sin(psi)) : a * Math.cos(psi)
}
/** Geseran tampak dx → panjang busur kain (kebalikan apparent). */
export function arcOf(dx: number, psi: number, rho: number) {
  if (!(rho > 0)) return dx / Math.max(Math.cos(psi), 0.2)
  const s = clamp(Math.sin(psi) + dx / rho, -1, 1)
  const phi = Math.abs(psi) > Math.PI / 2 ? Math.sign(psi) * Math.PI - Math.asin(s) : Math.asin(s)
  return rho * (phi - psi)
}

const anchorX = (z: PrintZone) => (z.x + (z.anchorDx ?? 0)) / 100

// ---------------------------------------------------------------
// 4. Hubungkan titik
// ---------------------------------------------------------------
const baseName = (name: string) => name.replace(/\s*·\s*dari .*$/i, '').trim()

/**
 * Hubungkan titik-titik ke sisi lain. `ids` kosong = semua titik.
 * Titik buatan owner yang letaknya dekat dengan hasil hitungan dipakai ulang
 * (nama & harga tetap); sisanya dibuat otomatis (derived).
 */
export function linkZones(zones: PrintZone[], rig: GarmentRig, ids?: string[]): PrintZone[] {
  const sides = LINK_SIDES.filter((s) => rig.views[s])
  const chosen = new Set(zones.filter((z) => !z.derived && (!ids || ids.includes(z.id))).map((z) => z.id))
  const regroup = new Set(zones.filter((z) => chosen.has(z.id) && z.linkId).map((z) => z.linkId!))
  // Buang hasil hitungan lama dari grup yang dihitung ulang.
  let list = zones
    .filter((z) => !(z.derived && (!ids || (z.linkId && regroup.has(z.linkId)))))
    .map((z) => ({ ...z }))
  for (const z of list) {
    if (z.linkId && (!ids || regroup.has(z.linkId))) {
      delete z.linkId
      delete z.anchorDx
    }
  }

  // Titik yang paling menghadap kamera jadi induk.
  const facing = (z: PrintZone) => {
    const an = anchorAt(rig, z.side, anchorX(z), z.y / 100)
    const me = an && seen(rig, z.side, an)
    return me ? Math.abs(me.psi) : Math.PI
  }
  const order = list.filter((z) => chosen.has(z.id)).sort((p, q) => facing(p) - facing(q))
  const used = new Set<string>()
  const extra: PrintZone[] = []

  for (const m of order) {
    if (used.has(m.id)) continue
    const anchor = anchorAt(rig, m.side, anchorX(m), m.y / 100)
    const me = anchor && seen(rig, m.side, anchor)
    if (!anchor || !me) continue
    // Lebar titik sebagai busur kain (satuan model) & tingginya.
    const hw = m.width / 200
    const s0 = arcOf(-hw, me.psi, me.rho * me.view.k) / me.view.k
    const s1 = arcOf(hw, me.psi, me.rho * me.view.k) / me.view.k
    const hModel = ((m.height / 100) * me.view.aspect) / me.view.k
    const linkId = `lk_${m.id}`
    let members = 0

    for (const side of sides) {
      if (side === m.side) continue
      const tv = seen(rig, side, anchor)
      if (!tv) continue
      const cam = CAMERA[side]
      const armBand = side === 'left' || side === 'right'
      const inArmRows = anchor.y >= rig.sleeve.top && anchor.y <= rig.sleeve.bottom
      const uAnchor = toModel(tv.view, tv.X, tv.Y).u
      const xs: number[] = []
      for (let i = 0; i <= 32; i++) {
        const a = s0 + ((s1 - s0) * i) / 32
        if (Math.cos(tv.psi + a / tv.rho) < 0.12) continue
        const dx = apparent(a, tv.psi, tv.rho)
        // Badan yang tertutup lengan pada foto samping tidak dihitung.
        if (anchor.part === 'torso' && armBand && inArmRows && Math.abs(uAnchor + dx - rig.sleeve.z * cam.r[1]) < rig.sleeve.rz * 0.9) continue
        xs.push(dx * tv.view.k)
      }
      if (xs.length < 2) continue
      const lo = Math.min(...xs)
      const hi = Math.max(...xs)
      if (hi - lo < 0.015) continue

      const patch: Partial<PrintZone> = {
        linkId,
        side,
        x: round((tv.X + (lo + hi) / 2) * 100),
        y: round(tv.Y * 100),
        width: round(clamp((hi - lo) * 100 + 1, 3, 90)),
        height: round(clamp(((hModel * tv.view.k) / tv.view.aspect) * 100, 3, 90)),
        anchorDx: round(-((lo + hi) / 2) * 100, 2),
        rotationY: Math.round(tv.psi / DEG),
        radius: round(tv.rho * tv.view.k * 100, 2),
        rotationX: m.rotationX ?? 0,
      }
      const near = list
        .filter((z) => z.side === side && !z.derived && z.id !== m.id && !used.has(z.id) && !z.linkId)
        .map((z) => ({ z, d: Math.hypot(z.x - patch.x!, (z.y - patch.y!) * tv.view.aspect) }))
        .filter((o) => o.d < 12)
        .sort((p, q) => p.d - q.d)[0]
      if (near) {
        Object.assign(near.z, patch, { rotationZ: 0 })
        used.add(near.z.id)
      } else {
        extra.push({
          id: `pz_${m.id}_${side}`,
          name: `${baseName(m.name)} · dari ${SIDE_NAME[side]}`,
          price: m.price,
          maxSizeCm: m.maxSizeCm,
          description: m.description,
          enableAutoClipping: true,
          rotationZ: 0,
          derived: true,
          ...(patch as Omit<PrintZone, 'id' | 'name' | 'price' | 'derived'>),
        } as PrintZone)
      }
      members++
    }

    // Titik tanpa pasangan dibiarkan apa adanya (kemiringan buatan owner tetap).
    if (members > 0) {
      m.linkId = linkId
      m.rotationY = Math.round(me.psi / DEG)
      m.radius = round(me.rho * me.view.k * 100, 2)
    }
    used.add(m.id)
  }
  list = [...list, ...extra]
  return list
}

/** Lepas tautan satu grup: titik turunan dihapus, titik owner tetap. */
export function unlinkZones(zones: PrintZone[], linkId: string): PrintZone[] {
  return zones
    .filter((z) => !(z.derived && z.linkId === linkId))
    .map((z) => {
      if (z.linkId !== linkId) return z
      const rest = { ...z }
      delete rest.linkId
      delete rest.anchorDx
      return rest
    })
}

/** Titik pasangan (di sisi lain) dari satu titik. */
export const linkedZones = (zones: PrintZone[], zone: PrintZone) =>
  zone.linkId ? zones.filter((z) => z.linkId === zone.linkId && z.id !== zone.id) : []

/** Induk grup: titik buatan owner yang paling menghadap kamera. */
export function groupSource(zones: PrintZone[], linkId: string) {
  const group = zones.filter((z) => z.linkId === linkId)
  const pool = group.some((z) => !z.derived) ? group.filter((z) => !z.derived) : group
  return pool.reduce<PrintZone | undefined>((b, z) => (!b || Math.abs(z.rotationY ?? 0) < Math.abs(b.rotationY ?? 0) ? z : b), undefined)
}

// ---------------------------------------------------------------
// 5. Gambar karya di titik pasangan
// ---------------------------------------------------------------
/** Titik bertaut paling kecil yang memuat posisi (x, y) di satu sisi. */
export function linkedZoneAt(zones: PrintZone[], side: ViewSide, x: number, y: number) {
  return zones
    .filter((z) => z.side === side && z.linkId && Math.abs(x * 100 - z.x) <= z.width / 2 && Math.abs(y * 100 - z.y) <= z.height / 2)
    .sort((p, q) => p.width * p.height - q.width * q.height)[0]
}

export interface LinkedPlacement {
  /** Pusat karya di sisi asal (0–1). */
  x: number
  y: number
}

/**
 * Gambar ulang karya dari titik `from` ke titik pasangannya `to` (di sisi kanvas ini).
 * `makeArt(pxPerUnit)` harus mengembalikan kanvas berisi karya datar (sudah diputar)
 * di tengahnya, dengan skala pxPerUnit piksel per satu lebar foto sisi asal.
 */
export function drawOnLinkedZone(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  from: PrintZone,
  to: PrintZone,
  rig: GarmentRig | undefined,
  place: LinkedPlacement,
  makeArt: (pxPerUnit: number) => HTMLCanvasElement | null,
) {
  const vs = rig?.views[from.side]
  const vt = rig?.views[to.side]
  const kr = (vt?.k ?? 1) / (vs?.k ?? 1)
  const aspectS = vs?.aspect ?? H / W
  // Letak karya relatif terhadap jangkar titik asal → panjang busur kain.
  const dx = place.x - anchorX(from)
  const dy = (place.y - from.y / 100) * aspectS
  const s = arcOf(dx, (from.rotationY ?? 0) * DEG, (from.radius ?? 0) / 100) * kr
  const art = makeArt(W * kr)
  if (!art || !art.width || !art.height) return

  const psi = (to.rotationY ?? 0) * DEG
  const rho = (to.radius ?? 0) / 100
  const pitch = Math.cos(clamp(to.rotationX ?? 0, -80, 80) * DEG)
  const bw = art.width
  const bh = art.height
  const alpha = ctx.globalAlpha

  ctx.save()
  ctx.translate((to.x / 100) * W, (to.y / 100) * H)
  ctx.rotate((to.rotationZ ?? 0) * DEG)
  // Hanya di dalam kotak titik (bagian yang tertutup lengan / di balik tepi tidak tampil).
  ctx.beginPath()
  ctx.rect((-to.width / 200) * W, (-to.height / 200) * H, (to.width / 100) * W, (to.height / 100) * H)
  ctx.clip()
  ctx.translate(((to.anchorDx ?? 0) / 100) * W, 0)
  const top = dy * kr * pitch * W - (bh * pitch) / 2
  const N = clamp(Math.round(bw / 3), 12, 96)
  for (let i = 0; i < N; i++) {
    const p0 = (bw * i) / N
    const p1 = (bw * (i + 1)) / N
    const a0 = s + (p0 - bw / 2) / W
    const a1 = s + (p1 - bw / 2) / W
    const c = Math.cos(rho > 0 ? psi + (a0 + a1) / 2 / rho : psi)
    if (c <= 0.02) continue
    const x0 = apparent(a0, psi, rho) * W
    const x1 = apparent(a1, psi, rho) * W
    if (x1 <= x0) continue
    ctx.globalAlpha = alpha * Math.min(1, c * 5)
    ctx.drawImage(art, p0, 0, p1 - p0, bh, x0, top, x1 - x0 + 0.6, bh * pitch)
  }
  ctx.restore()
  ctx.globalAlpha = alpha
}
