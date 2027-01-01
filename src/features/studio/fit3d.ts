// ==========================================================
// Bentuk baju 3D mengikuti ukuran penjahit (lib/fit.ts), sama untuk semua model.
// Berkas penampilnya tidak diubah: titik-titik modelnya ditukar dengan yang sudah dibentuk hanya selama
// gambarnya dirender dan saat titik sentuh dicari. Di luar itu penampil tetap melihat model ukuran L, jadi
// letak saku, logo, dan potongan warna dihitung seperti biasa.
// Semua hitungan dalam cm di ruang model (y ke atas, x = 0 di tengah badan).
// ==========================================================
import type { ViewSide } from '@/types'
import type { DesignShirt } from '@/lib/design'
import { fitFields, fitOf, modelFit, shownSleeve, type DesignFit, type FitId } from '@/lib/fit'
import { polaFor, type Model3DSpec, type Viewer3D } from '@/lib/model3d'

type P3 = [number, number, number]
type P2 = [number, number]

/** Titik acuan tiap model, diukur dari modelnya. Ganti bila bentuk dasar modelnya berubah. */
interface Marks {
  /** Titik bahu tertinggi di leher (panjang baju diukur dari sini). */
  neck: number
  /** Ujung bahu dan ketiak di sisi kiri: x, y. */
  shoulder: P2
  armpit: P2
  /** Batas badan & lengan: sekian cm ke luar tiap turun 1 cm dari ketiak. */
  apart: number
  /** Kampuh lubang lengan paling jauh sekian cm di luar garis bahu–ketiak. */
  bulge: number
  /** Setengah lebar badan pada 30, 36, 46, 55, dan 70 cm di bawah leher. */
  half: [number, number, number, number, number]
  /** Tengah ujung lengan panjang; kosong = tanpa lengan. */
  wrist?: P3
}
const MARKS: Record<Exclude<Model3DSpec['viewer'], 'jersey' | 'lanyard'>, Marks> = {
  kaos: { neck: 145.9, shoulder: [26, 137], armpit: [19.3, 112.2], apart: 0.27, bulge: 1.1, half: [19, 18.4, 18.2, 18.2, 20.2], wrist: [40.5, 79.5, 0.5] },
  pdh: { neck: 148.1, shoulder: [22.3, 140.4], armpit: [19.3, 115.8], apart: 0.27, bulge: 1.1, half: [18.8, 18.8, 19.6, 20, 20.7], wrist: [37.8, 82, 4] },
  kemeja: { neck: 148.1, shoulder: [22.3, 140.4], armpit: [19.3, 115.8], apart: 0.27, bulge: 1.1, half: [18.8, 18.8, 19.6, 20, 20.7], wrist: [37.8, 82, 4] },
  alma: { neck: 147.3, shoulder: [23, 140.3], armpit: [17.9, 114.1], apart: 0.14, bulge: 1.7, half: [18, 17.8, 17.9, 18.5, 20], wrist: [31.5, 79.5, 4] },
  polo: { neck: 147.6, shoulder: [26.1, 137.1], armpit: [19.3, 115.5], apart: 0.27, bulge: 1.1, half: [18.9, 18.5, 19, 19.8, 21.5], wrist: [40.4, 79.5, 0.5] },
  // Panjangnya sampai ujung ban bawah, lengannya sampai ujung manset
  jaket: { neck: 147.6, shoulder: [26, 136.7], armpit: [19.3, 114.1], apart: 0.27, bulge: 1.1, half: [19.7, 19.3, 20.6, 20.6, 21.6], wrist: [38.3, 77.9, 0] },
  // Panjangnya sampai ujung rib, lengannya juga
  hoodie: { neck: 147.6, shoulder: [26.2, 136.7], armpit: [19.3, 114.1], apart: 0.27, bulge: 1.1, half: [19.8, 19.4, 21, 21, 18.4], wrist: [38.8, 77.9, 0] },
  sweater: { neck: 147.6, shoulder: [26.2, 136.4], armpit: [19.3, 114.1], apart: 0.27, bulge: 1.1, half: [19.7, 19.6, 21.1, 21, 18.1], wrist: [38.8, 77.9, 0] },
  rompi: { neck: 146.2, shoulder: [22.2, 140], armpit: [20, 118.5], apart: 0.27, bulge: 1.1, half: [21.3, 20.8, 20.3, 20.3, 20.2] },
}
const HALF_AT = [30, 36, 46, 55, 70]
/** Lingkar perut diukur sekian cm di bawah leher. */
const BELLY = 50
/** Badan melebar & menebal terhadap garis tegak ini. */
const AXIS_Z = -0.5
/** Lengan mulai mengikuti ukurannya sendiri sesudah sekian cm dari lubang lengan, supaya kampuhnya tetap menyambung. */
const BLEND = 11

const smooth = (t: number) => {
  const c = t < 0 ? 0 : t > 1 ? 1 : t
  return c * c * (3 - 2 * c)
}
/** Nilai berubah halus di antara ketinggian [y, nilai] (dari atas ke bawah). */
function along(y: number, stops: P2[]) {
  if (y >= stops[0]![0]) return stops[0]![1]
  for (let i = 1; i < stops.length; i++) {
    const [y0, a] = stops[i - 1]!
    const [y1, b] = stops[i]!
    if (y >= y1) return a + (b - a) * smooth((y0 - y) / (y0 - y1))
  }
  return stops[stops.length - 1]![1]
}

export interface Shape {
  key: string
  marks: Marks
  /** Titik model → titik baju jadi; `w` = seberapa jauh titik itu ikut lengan (0 = badan, 1 = lengan). */
  move(x: number, y: number, z: number, w: number, out: P3): void
  /** Bagian lengan untuk titik mana pun; `part` = bagian yang sudah pasti badan atau lengan. */
  weight(x: number, y: number, part?: 'body' | 'sleeve'): number
  /** Skala badan di ketinggian y, dan kebalikan perubahan tingginya. */
  widthAt(y: number): number
  heightOf(y: number): number
  fromHeight(h: number): number
  /** Skala kain di sekitar satu titik pola: [mendatar, tegak]. */
  scaleAt(model: Model3DSpec, side: ViewSide, yCm: number): P2
  /** Tinggi & lebar bajunya dibanding ukuran bawaan. */
  tall: number
  broad: number
  half(y: number): number
  /** Titik di tengah lengan, t cm dari bahu (ukuran L), dan jari-jari lengannya di sana. */
  arm(t: number, across: number): P3
  armLength: number
}

/** Bentuk baju untuk satu susunan ukuran (kosong = ukuran bawaan, dipakai garis ukurnya saja). */
export function shapeOf(model: Model3DSpec, used: DesignFit, shirt?: DesignShirt): Shape {
  // Jersey & lanyard tidak pernah sampai di sini: tidak punya ukuran penjahit (fitFields kosong)
  const m = MARKS[model.viewer as keyof typeof MARKS]
  const base = modelFit(model, shirt)
  const size = (id: FitId) => used[id] ?? base[id] ?? 1
  const ratio = (id: FitId) => (used[id] && base[id] ? used[id]! / base[id]! : 1)
  const [sx, sy] = m.shoulder
  const [ax, ay] = m.armpit
  const belly = m.neck - BELLY
  const hip = m.neck - Math.min(70, base.panjang! - 5)
  const chest = ratio('dada')
  const wide: P2[] = [[sy + 5, 1 + (ratio('bahu') - 1) * 0.35], [sy - 3, ratio('bahu')], [ay - 1, chest], [belly, ratio('perut')], [hip, ratio('pinggul')]]
  const deep: P2[] = [[sy + 6, 1], [ay - 1, chest], [belly, ratio('perut')], [hip, ratio('pinggul')]]
  // Panjang baju berubah di bawah ketiak; seluruh bajunya lalu digeser supaya tetap di tengah kanvas
  const upper = m.neck - ay
  const stretch = (size('panjang') - upper) / (base.panjang! - upper)
  const lift = (size('panjang') - base.panjang!) / 2
  const heightOf = (y: number) => (y > ay ? y : ay - (ay - y) * stretch) + lift
  const fromHeight = (h: number) => (h - lift > ay ? h - lift : ay - (ay - h + lift) / stretch)
  const widthAt = (y: number) => along(y, wide)
  const half = (y: number) => {
    const d = m.neck - y
    let i = 1
    while (i < 4 && d > HALF_AT[i]!) i++
    const k = Math.max(0, Math.min(1, (d - HALF_AT[i - 1]!) / (HALF_AT[i]! - HALF_AT[i - 1]!)))
    return m.half[i - 1]! + (m.half[i]! - m.half[i - 1]!) * k
  }

  // Lengan: sumbu dari bahu ke pergelangan
  const J: P3 = [sx - 1.2, sy - 1.5, -0.5]
  const W = m.wrist ?? [sx, 80, 0]
  const armSpan = Math.hypot(W[0] - J[0], W[1] - J[1], W[2] - J[2])
  const A: P3 = [(W[0] - J[0]) / armSpan, (W[1] - J[1]) / armSpan, (W[2] - J[2]) / armSpan]
  const armLength = Math.min(armSpan, (shownSleeve(model) ?? armSpan) - 2)
  const long = base.lengan ? (size('lengan') - 3) / (base.lengan - 3) : 1
  const girth = ratio('lingkarLengan')
  const jx = J[0] * widthAt(J[1])
  const jy = heightOf(J[1])
  const jz = AXIS_Z + (J[2] - AXIS_Z) * along(J[1], deep)
  // Badan yang melebar mendorong lengannya sedikit ke luar, supaya tidak saling menembus
  let turn = 0
  for (let t = 32; t <= armLength; t += 4) {
    const y0 = J[1] + A[1] * t
    const thick = 8.5 - (t / armSpan) * 3
    const gap = J[0] + A[0] * t - thick - half(y0)
    const y1 = fromHeight(jy + A[1] * t * long)
    const inner = jx + A[0] * t * long - thick * girth
    turn = Math.max(turn, (half(y1) * widthAt(y1) + Math.min(gap, 2) - 1.5 - inner) / (t * long))
  }
  turn = Math.min(turn, 0.5)
  const cos = Math.cos(turn)
  const sin = Math.sin(turn)

  const nl = Math.hypot(sy - ay, sx - ax)
  const nx = (sy - ay) / nl
  const ny = -(sx - ax) / nl
  const weight = (x: number, y: number, part?: 'body' | 'sleeve') => {
    if (part === 'body' || !m.wrist) return 0
    const X = Math.abs(x)
    if (!part && X < ax + Math.max(0, ay - y) * m.apart) return 0
    return smooth(((X - ax) * nx + (y - ay) * ny - m.bulge) / BLEND)
  }
  const move = (x: number, y: number, z: number, w: number, out: P3) => {
    const bx = x * along(y, wide)
    const by = heightOf(y)
    const bz = AXIS_Z + (z - AXIS_Z) * along(y, deep)
    if (!w) {
      out[0] = bx
      out[1] = by
      out[2] = bz
      return
    }
    const s = x < 0 ? -1 : 1
    const dx = x * s - J[0]
    const dy = y - J[1]
    const dz = z - J[2]
    const t = dx * A[0] + dy * A[1] + dz * A[2]
    // Seluruh lengan sampai mansetnya ikut membesar atau mengecil
    const g = girth
    const ex = A[0] * t * long + (dx - A[0] * t) * g
    const ey = A[1] * t * long + (dy - A[1] * t) * g
    const ez = A[2] * t * long + (dz - A[2] * t) * g
    out[0] = bx + ((jx + ex * cos - ey * sin) * s - bx) * w
    out[1] = by + (jy + ex * sin + ey * cos - by) * w
    out[2] = bz + (jz + ez - bz) * w
  }
  const arm = (t: number, across: number): P3 => {
    // Tegak lurus sumbu lengan di bidang depan, `across` cm ke arah luar
    const n = Math.hypot(A[0], A[1])
    const out: P3 = [0, 0, 0]
    move(J[0] + A[0] * t + (-A[1] / n) * across, J[1] + A[1] * t + (A[0] / n) * across, J[2] + A[2] * t, 1, out)
    return out
  }

  return {
    key: JSON.stringify([model.viewer, model.sleeve, base, used]),
    marks: m,
    move,
    weight,
    widthAt,
    heightOf,
    fromHeight,
    scaleAt(spec, side, yCm) {
      const down = yCm - spec.info.pola[polaFor(spec, side)].rect_cm[1]
      if (side === 'left' || side === 'right') {
        if (!m.wrist) return [chest, 1]
        return [girth, long]
      }
      const y = m.neck - down
      return [widthAt(y), y > ay ? 1 : stretch]
    },
    tall: size('panjang') / base.panjang!,
    broad: m.wrist ? (jx + (A[0] * cos - A[1] * sin) * armLength * long) / (J[0] + A[0] * armLength) : Math.max(widthAt(belly), widthAt(hip)),
    half,
    arm,
    armLength,
  }
}

// ---------------------------------------------------------------
// Memasang bentuk ke penampil
// ---------------------------------------------------------------
interface Attr {
  count: number
  array: Float32Array
  version: number
  needsUpdate: boolean
  /** Titik yang disimpan berselang-seling dengan data lain (kain bis): langkah & awalnya di larik bersama. */
  data?: { stride: number; version: number }
  offset?: number
}
type AttrClass = new (array: Float32Array, itemSize: number) => Attr
const stepOf = (a: Attr) => a.data?.stride ?? 3
const versionOf = (a: Attr) => a.data?.version ?? a.version
interface Sphere {
  center: { x: number; y: number; z: number }
  radius: number
}
interface Geometry {
  uuid: string
  attributes: Record<string, Attr | undefined>
  index: { array: ArrayLike<number> } | null
  boundingSphere: Sphere | null
  computeBoundingSphere(): void
}
interface Matrix {
  elements: number[]
}
interface Item {
  geometry?: Geometry
  material?: { name: string } | { name: string }[]
  userData: { saku?: number; cermin?: boolean; [k: string]: unknown }
  matrixWorld: Matrix
  raycast(...args: unknown[]): void
}
interface Scene {
  traverse(fn: (o: Item) => void): void
  updateMatrixWorld(force?: boolean): void
}
interface Inner {
  scene: Scene
  model: { matrixWorld: Matrix }
  camera: { aspect: number; zoom: number; updateProjectionMatrix(): void; position: { x: number; y: number; z: number }; matrixWorldInverse: Matrix; projectionMatrix: Matrix; updateMatrixWorld(): void }
  controls: { target: { x: number; y: number; z: number } }
  renderer: { domElement: HTMLCanvasElement; render(...args: unknown[]): void }
}

/** Titik yang sudah dibentuk disimpan bersama geometrinya, jadi ikut dibuang saat geometrinya dibuang. */
const SHAPED = 'position_ukuran'
interface Shaped {
  source: Attr
  version: number
  key: string
  sphere: Sphere | null
}

interface Fitter {
  shape: Shape | null
  /** Garis ukurnya tampil: kameranya diberi ruang sekian kali (0 = tanpa garis). Rompi pendek, jadi bingkainya lebih rapat dari yang lain. */
  lines: number
  frames: Set<() => void>
  distance(): number
}
const fitters = new WeakMap<object, Fitter>()

const isBody = (name: string) => /^(Badan_|Depan_|Belakang_|Kerah_|Ban_|Kupluk_|TaliKupluk_|Ritsleting_|Gigi_|Kepala_)/.test(name)
const materialName = (o: Item) => (Array.isArray(o.material) ? o.material[0] : o.material)?.name ?? ''

function fitterOf(viewer: Viewer3D): Fitter {
  const known = fitters.get(viewer)
  if (known) return known
  const v = viewer as unknown as Inner
  const done = new WeakMap<Geometry, Shaped>()
  const wrapped = new WeakSet<Item>()
  /** Baju besar memang tampak lebih besar; kameranya baru menjauh kalau bajunya tidak muat lagi. Kanvas tegak (HP) dibatasi lebarnya. */
  const distance = () => {
    const narrow = v.camera.aspect < 0.8
    return Math.max(1, (f.shape?.tall ?? 1) / (narrow ? 1.3 : 1.1), (f.shape?.broad ?? 1) / (narrow ? 1.04 : 1.3)) * (f.lines && (narrow ? 1.3 : f.lines) || 1)
  }
  const f: Fitter = { shape: null, lines: 0, frames: new Set(), distance }
  /** Kelas titik biasa, diambil dari modelnya supaya pustaka 3D tidak perlu dimuat dari sini. */
  let Plain: AttrClass | null = null
  let surface: { sources: Attr[]; at: (angle: number, y: number) => number } | null = null

  /** Matriks titik geometri → cm di ruang model (model hanya digeser, tidak diputar). */
  const toModel = (o: Item) => {
    const e = o.matrixWorld.elements
    const m = v.model.matrixWorld.elements
    return { e, ox: m[12]!, oy: m[13]!, oz: m[14]! }
  }
  const items = () => {
    const list: { o: Item; g: Geometry }[] = []
    v.scene.traverse((o) => {
      const g = o.geometry
      const p = g?.attributes.position
      if (!p?.count || !o.material) return
      if (!p.data) Plain ??= p.constructor as AttrClass
      list.push({ o, g: g! })
    })
    return list
  }

  /** Jarak permukaan badan dari sumbunya (cm) per arah & ketinggian: saku yang ukurannya dipertahankan tetap menempel di kain. */
  const surfaceOf = (list: { o: Item; g: Geometry }[]) => {
    const body = list.filter((x) => /^(Badan|Depan|Belakang)_Luar$/.test(materialName(x.o)))
    const sources = body.map((x) => x.g.attributes.position!)
    if (surface && surface.sources.length === sources.length && sources.every((s, i) => s === surface!.sources[i])) return surface.at
    // Petak 1 derajat x 0,5 cm, mulai 60 cm dari bawah; tiap segitiga kainnya mengisi petak yang dilewatinya
    const N = 360
    const H = 180
    const r = new Float32Array(N * H)
    for (const { o, g } of body) {
      const { e, ox, oy, oz } = toModel(o)
      const source = g.attributes.position!
      const a = source.array
      const u = new Float32Array(source.count)
      const h = new Float32Array(source.count)
      const d = new Float32Array(source.count)
      for (let n = 0, i = source.offset ?? 0; n < source.count; n++, i += stepOf(source)) {
        const x = (e[0]! * a[i]! + e[4]! * a[i + 1]! + e[8]! * a[i + 2]! + e[12]! - ox) * 100
        const y = (e[1]! * a[i]! + e[5]! * a[i + 1]! + e[9]! * a[i + 2]! + e[13]! - oy) * 100
        const z = (e[2]! * a[i]! + e[6]! * a[i + 1]! + e[10]! * a[i + 2]! + e[14]! - oz) * 100 - AXIS_Z
        u[n] = (Math.atan2(x, z) / (2 * Math.PI)) * N
        h[n] = (y - 60) * 2
        d[n] = Math.hypot(x, z)
      }
      const index = g.index?.array
      const count = index?.length ?? u.length
      for (let i = 0; i < count; i += 3) {
        const [p, q, s] = index ? [index[i]!, index[i + 1]!, index[i + 2]!] : [i, i + 1, i + 2]
        const u0 = u[p]!
        const near = (v: number) => v - Math.round((v - u0) / N) * N
        const u1 = near(u[q]!)
        const u2 = near(u[s]!)
        const area = (u1 - u0) * (h[s]! - h[p]!) - (u2 - u0) * (h[q]! - h[p]!)
        if (Math.abs(area) < 1e-9) continue
        for (let row = Math.max(0, Math.ceil(Math.min(h[p]!, h[q]!, h[s]!))); row <= Math.min(H - 1, Math.max(h[p]!, h[q]!, h[s]!)); row++)
          for (let col = Math.ceil(Math.min(u0, u1, u2)); col <= Math.max(u0, u1, u2); col++) {
            const k1 = ((col - u0) * (h[s]! - h[p]!) - (u2 - u0) * (row - h[p]!)) / area
            const k2 = ((u1 - u0) * (row - h[p]!) - (col - u0) * (h[q]! - h[p]!)) / area
            if (k1 < -1e-4 || k2 < -1e-4 || k1 + k2 > 1.0001) continue
            const c = row * N + (((col % N) + N) % N)
            r[c] = Math.max(r[c]!, d[p]! + (d[q]! - d[p]!) * k1 + (d[s]! - d[p]!) * k2)
          }
      }
    }
    // Petak kosong (celah kampuh, leher) mengikuti tetangga terdekatnya
    for (let row = 0; row < H; row++)
      for (let col = 0; col < N; col++) {
        const c = row * N + col
        for (let k = 1; k < 12 && !r[c]; k++) r[c] = r[row * N + ((col + k) % N)]! || r[row * N + ((col - k + N) % N)]! || r[Math.max(0, row - k) * N + col]! || r[Math.min(H - 1, row + k) * N + col]!
      }
    const at = (angle: number, y: number) => {
      const w = ((((angle / (2 * Math.PI)) * N) % N) + N) % N
      const t = Math.max(0, Math.min(H - 1.001, (y - 60) * 2))
      const i = Math.floor(t)
      const j = Math.floor(w)
      const q = (a: number, b: number) => r[a * N + (b % N)]!
      const fu = w - j
      const fh = t - i
      return (q(i, j) * (1 - fu) + q(i, j + 1) * fu) * (1 - fh) + (q(i + 1, j) * (1 - fu) + q(i + 1, j + 1) * fu) * fh
    }
    surface = { sources, at }
    return at
  }

  /** Bentuk ulang satu geometri; `hold` = pusat saku yang ukurannya dipertahankan. */
  const reshape = (o: Item, g: Geometry, source: Attr, shape: Shape, hold: P2 | null, at: ((angle: number, y: number) => number) | null) => {
    let out = g.attributes[SHAPED]
    if (!out || out.count !== source.count) out = g.attributes[SHAPED] = new Plain!(new Float32Array(source.count * 3), 3)
    const { e, ox, oy, oz } = toModel(o)
    const a = source.array
    const b = out.array
    const name = materialName(o)
    const part = name.startsWith('Lengan') ? 'sleeve' : isBody(name) ? 'body' : undefined
    const p: P3 = [0, 0, 0]
    // Kebalikan matriks benda (geser, putar & skala seragam)
    const s2 = e[0]! ** 2 + e[1]! ** 2 + e[2]! ** 2 || 1
    for (let n = 0, i = source.offset ?? 0; n < source.count; n++, i += stepOf(source)) {
      let x = (e[0]! * a[i]! + e[4]! * a[i + 1]! + e[8]! * a[i + 2]! + e[12]! - ox) * 100
      let y = (e[1]! * a[i]! + e[5]! * a[i + 1]! + e[9]! * a[i + 2]! + e[13]! - oy) * 100
      let z = (e[2]! * a[i]! + e[6]! * a[i + 1]! + e[10]! * a[i + 2]! + e[14]! - oz) * 100
      if (hold && at) {
        const angle = Math.atan2(x, z - AXIS_Z)
        const off = Math.hypot(x, z - AXIS_Z) - at(angle, y)
        y = shape.fromHeight(shape.heightOf(hold[1]) + y - hold[1])
        const turned = hold[0] + (angle - hold[0]) / shape.widthAt(y)
        // Tebalnya tetap, dan kain sakunya sedikit di atas kain badan
        const r = at(turned, y) + (off + 0.05) / shape.widthAt(y)
        x = Math.sin(turned) * r
        z = AXIS_Z + Math.cos(turned) * r
      }
      shape.move(x, y, z, hold ? 0 : shape.weight(x, y, part), p)
      const X = p[0] / 100 + ox - e[12]!
      const Y = p[1] / 100 + oy - e[13]!
      const Z = p[2] / 100 + oz - e[14]!
      b[n * 3] = (e[0]! * X + e[1]! * Y + e[2]! * Z) / s2
      b[n * 3 + 1] = (e[4]! * X + e[5]! * Y + e[6]! * Z) / s2
      b[n * 3 + 2] = (e[8]! * X + e[9]! * Y + e[10]! * Z) / s2
    }
    out.needsUpdate = true
    // Batas untuk sinar sentuh & pemotongan layar
    const old = g.boundingSphere
    g.attributes.position = out
    g.boundingSphere = null
    g.computeBoundingSphere()
    done.set(g, { source, version: versionOf(source), key: shape.key, sphere: g.boundingSphere })
    g.attributes.position = source
    g.boundingSphere = old
  }

  /** Pusat tiap saku di badan: [arah, ketinggian] di tengah kotak seluruh bagiannya. */
  const pocketCenters = (list: { o: Item; g: Geometry }[]) => {
    const boxes = new Map<string, [number, number, number, number]>()
    for (const { o, g } of list) {
      if (o.userData.saku === undefined) continue
      const id = `${o.userData.saku}|${!!o.userData.cermin}`
      const box = boxes.get(id) ?? [Infinity, -Infinity, Infinity, -Infinity]
      const { e, ox, oy, oz } = toModel(o)
      const source = g.attributes.position!
      const a = source.array
      for (let n = 0, i = source.offset ?? 0; n < source.count; n += 3, i += stepOf(source) * 3) {
        const x = (e[0]! * a[i]! + e[4]! * a[i + 1]! + e[8]! * a[i + 2]! + e[12]! - ox) * 100
        const y = (e[1]! * a[i]! + e[5]! * a[i + 1]! + e[9]! * a[i + 2]! + e[13]! - oy) * 100
        const z = (e[2]! * a[i]! + e[6]! * a[i + 1]! + e[10]! * a[i + 2]! + e[14]! - oz) * 100
        const angle = Math.atan2(x, z - AXIS_Z)
        box[0] = Math.min(box[0], angle)
        box[1] = Math.max(box[1], angle)
        box[2] = Math.min(box[2], y)
        box[3] = Math.max(box[3], y)
      }
      boxes.set(id, box)
    }
    return boxes
  }

  const fresh = (g: Geometry, shape: Shape) => {
    const d = done.get(g)
    const source = g.attributes.position!
    return d && d.source === source && d.version === versionOf(source) && d.key === shape.key
  }

  /** Tukar semua titik dengan yang sudah dibentuk; mengembalikan fungsi untuk memulihkannya. */
  const swap = (only?: Item) => {
    const shape = f.shape
    if (!shape) return null
    const list = only ? [{ o: only, g: only.geometry! }] : items()
    const stale = only ? [] : list.filter((x) => !fresh(x.g, shape))
    if (stale.length) {
      v.scene.updateMatrixWorld()
      const pockets = stale.some((x) => x.o.userData.saku !== undefined) ? pocketCenters(list) : null
      const at = pockets && surfaceOf(list)
      for (const { o, g } of stale) {
        const box = pockets?.get(`${o.userData.saku}|${!!o.userData.cermin}`)
        const center: P2 | null = box ? [(box[0] + box[1]) / 2, (box[2] + box[3]) / 2] : null
        // Saku di lengan ikut bentuk lengannya; saku yang melingkari punggung (arahnya terputus) juga
        const held = center && box![1] - box![0] < Math.PI / 2 && at && !shape.weight(Math.sin(center[0]) * at(center[0], center[1]) * 1.05, center[1]) ? center : null
        reshape(o, g, g.attributes.position!, shape, held, at || null)
        if (!wrapped.has(o)) {
          wrapped.add(o)
          const cast = o.raycast
          o.raycast = function (this: Item, ...args: unknown[]) {
            const back = swap(this)
            try {
              cast.apply(this, args)
            } finally {
              back?.()
            }
          }
        }
      }
    }
    const undo: [Geometry, Attr, Sphere | null][] = []
    for (const { g } of list) {
      const d = done.get(g)
      const source = g.attributes.position!
      if (!d || d.source !== source || g.attributes[SHAPED] === source) continue
      undo.push([g, source, g.boundingSphere])
      g.attributes.position = g.attributes[SHAPED]
      g.attributes[SHAPED] = source
      g.boundingSphere = d.sphere
    }
    return () => {
      for (const [g, source, sphere] of undo) {
        g.attributes[SHAPED] = g.attributes.position
        g.attributes.position = source
        g.boundingSphere = sphere
      }
    }
  }

  const render = v.renderer.render
  v.renderer.render = function (this: unknown, ...args: unknown[]) {
    // Lewat pembesaran lensa, jadi arah & jarak kamera penampilnya tidak ikut diubah
    const zoom = 1 / f.distance()
    if (Math.abs(v.camera.zoom - zoom) > 1e-4) {
      v.camera.zoom = zoom
      v.camera.updateProjectionMatrix()
    }
    const back = swap()
    try {
      render.apply(this, args)
    } finally {
      back?.()
    }
    if (args[0] === v.scene) for (const fn of f.frames) fn()
  }
  fitters.set(viewer, f)
  return f
}

/** Pasang ukuran ke penampil. `lines` = garis ukurnya sedang ditampilkan, jadi kameranya diberi ruang. */
export function applyFit(viewer: Viewer3D, model: Model3DSpec, fit: DesignFit | undefined, shirt?: DesignShirt, lines = false) {
  if (!fitters.has(viewer) && !fit && !lines) return
  const f = fitterOf(viewer)
  const used = fitOf(model, fit, shirt)
  const shape = used ? shapeOf(model, used, shirt) : null
  const room = lines ? (model.viewer === 'rompi' ? 1.3 : 1.12) : 0
  if (shape?.key === f.shape?.key && room === f.lines) return
  f.shape = shape
  f.lines = room
  viewer.requestRender()
}

/** Dipanggil sesudah tiap gambar; mengembalikan fungsi untuk berhenti. */
export function onFitFrame(viewer: Viewer3D, fn: () => void) {
  const f = fitterOf(viewer)
  f.frames.add(fn)
  return () => {
    f.frames.delete(fn)
  }
}

// ---------------------------------------------------------------
// Garis ukur
// ---------------------------------------------------------------
export interface FitLine {
  id: FitId
  text: string
  a: P2
  b: P2
  /** Letak tulisannya, dan bagian mana dari tulisan itu yang menempel di sana. */
  at: P2
  align: 'center' | 'left' | 'right'
}
const LINE = '#F26522'
/** Tinggi kotak tulisannya (piksel). */
const high = (small: boolean) => (small ? 16 : 21)

/** Garis ukur di layar (piksel kanvas selebar `width`); kosong bila bajunya sedang dilihat dari samping. */
export function fitLines(viewer: Viewer3D, model: Model3DSpec, fit: DesignFit | undefined, shirt: DesignShirt | undefined, width: number, height: number): { lines: FitLine[]; small: boolean } {
  const v = viewer as unknown as Inner
  const used = fitOf(model, fit, shirt) ?? {}
  const shape = shapeOf(model, used, shirt)
  const small = width < 520 || height < 420
  const { position: c } = v.camera
  const { target: t } = v.controls
  const facing = Math.cos(Math.atan2(c.x - t.x, c.z - t.z))
  if (Math.abs(facing) < 0.8) return { lines: [], small }
  const front = facing > 0 ? 1 : -1
  v.camera.updateMatrixWorld()
  const M = v.model.matrixWorld.elements
  const V = v.camera.matrixWorldInverse.elements
  const R = v.camera.projectionMatrix.elements
  const screen = ([x, y, z]: P3): P2 => {
    const w: P3 = [x / 100 + M[12]!, y / 100 + M[13]!, z / 100 + M[14]!]
    const e = [0, 1, 2].map((i) => V[i]! * w[0] + V[i + 4]! * w[1] + V[i + 8]! * w[2] + V[i + 12]!)
    const q = [0, 1, 3].map((i) => R[i]! * e[0]! + R[i + 4]! * e[1]! + R[i + 8]! * e[2]! + R[i + 12]!)
    return [((q[0]! / q[2]! + 1) / 2) * width, ((1 - q[1]! / q[2]!) / 2) * height]
  }
  const m = shape.marks
  const base = modelFit(model, shirt)
  const fields = new Map(fitFields(model, shirt).map((x) => [x.id, x]))
  const text = (id: FitId) => {
    const x = fields.get(id)!
    return `${small ? x.short : x.name} ${(used[id] ?? x.base).toLocaleString('id-ID')}`
  }
  const lines: FitLine[] = []
  const add = (id: FitId, a: P3, b: P3, dx = 0, dy = 0, align: FitLine['align'] = 'center') => {
    const p = screen(a)
    const q = screen(b)
    lines.push({ id, text: text(id), a: p, b: q, at: [(p[0] + q[0]) / 2 + dx, (p[1] + q[1]) / 2 + dy], align })
  }
  const up = small ? -11 : -15
  const across = (id: FitId, y: number) => {
    const x = shape.half(y) * shape.widthAt(y)
    const h = shape.heightOf(y)
    add(id, [-x, h, 13 * front], [x, h, 13 * front], 0, up)
  }
  across('dada', m.armpit[1] - 2)
  across('perut', m.neck - BELLY)
  across('pinggul', m.neck - Math.min(70, base.panjang! - 5))
  const top = shape.heightOf(m.neck)
  const shoulder = (base.bahu! / 2) * shape.widthAt(m.shoulder[1] - 3)
  add('bahu', [-shoulder, top + 5.5, 0], [shoulder, top + 5.5, 0], 0, up)
  // Garis tegak di sebelah kiri layar, di luar lengan
  const wrist = shape.arm(shape.armLength, 0)
  const side = -Math.max(m.wrist ? wrist[0] + 13 : 0, shape.half(100) * shape.widthAt(100) + 12) * front
  add('panjang', [side, top, 0], [side, top - (used.panjang ?? base.panjang!), 0])
  if (base.lengan) {
    const right = (p: P3): P3 => [p[0] * front, p[1], p[2]]
    add('lengan', right(shape.arm(0, 13)), right(shape.arm(shape.armLength, 13)), 0, 0, 'left')
    const r = (base.lingkarLengan! / Math.PI / 2) * 1.35
    const left = (p: P3): P3 => [-p[0] * front, p[1], 9 * front]
    const at = Math.min(17, shape.armLength - 4)
    add('lingkarLengan', left(shape.arm(at, r)), left(shape.arm(at, -r)))
    // Tulisannya di luar lengan, di atas ujung garisnya
    const last = lines[lines.length - 1]!
    last.at = [last.a[0] + 4, last.a[1] - high(small) * 0.8]
    last.align = 'right'
  }
  return { lines, small }
}

/** Garis & tulisannya di kanvas 2D (lapisan di atas baju, dan gambar untuk SPK). `k` = piksel kanvas per piksel layar. */
export function paintFitLines(ctx: CanvasRenderingContext2D, { lines, small }: { lines: FitLine[]; small: boolean }, k = 1) {
  const font = small ? 10 : 12
  const tall = high(small)
  ctx.save()
  ctx.scale(k, k)
  ctx.strokeStyle = LINE
  ctx.lineWidth = small ? 1.3 : 1.6
  for (const { a, b } of lines) {
    const n = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
    const tx = (-(b[1] - a[1]) / n) * 5
    const ty = ((b[0] - a[0]) / n) * 5
    ctx.beginPath()
    ctx.moveTo(a[0], a[1])
    ctx.lineTo(b[0], b[1])
    for (const p of [a, b]) {
      ctx.moveTo(p[0] - tx, p[1] - ty)
      ctx.lineTo(p[0] + tx, p[1] + ty)
    }
    ctx.stroke()
  }
  ctx.font = `600 ${font}px Inter, sans-serif`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const W = ctx.canvas.width / k
  for (const l of lines) {
    const w = ctx.measureText(l.text).width + tall * 0.8
    const middle = l.at[0] + (l.align === 'left' ? w / 2 - tall / 2 : l.align === 'right' ? tall / 2 - w / 2 : 0)
    const x = Math.max(w / 2 + 3, Math.min(W - w / 2 - 3, middle))
    ctx.fillStyle = LINE
    ctx.beginPath()
    ctx.roundRect(x - w / 2, l.at[1] - tall / 2, w, tall, tall / 2)
    ctx.fill()
    ctx.fillStyle = '#fff'
    ctx.fillText(l.text, x, l.at[1] + 0.5)
  }
  ctx.restore()
}
