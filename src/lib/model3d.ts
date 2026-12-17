// ==========================================================
// Mockup 3D (kaos O-neck, PDH lengan panjang): peta sisi Studio → pola di atlas
// desain, titik cetak, garis jahitan badan, dan ukuran lapisan dalam cm.
// Penggambarannya ada di features/studio/render3d.ts.
//
// Atlas desain = satu kanvas persegi (kaos 128 cm, PDH 150 cm; x ke kanan, y ke bawah)
// berisi pola depan, belakang, lengan kiri, lengan kanan, dan potongan kecil.
// Lapisan Studio tetap memakai koordinat 0–1, relatif terhadap kotak pola sisinya.
// ==========================================================
import type { PrintZone, ViewSide } from '@/types'
import { layerAspect, type Design, type DesignLayer, type Finish, type PatchStyle, type StitchColor, type ThreadSize } from '@/lib/design'
import kaosRaw from '@/data/kaos-oneck.json'
import pdhRaw from '@/data/pdh.json'

/** Nama pola di atlas (depan, belakang, lengan_kiri, lengan_kanan, kerah, manset_kiri, …). */
export type Pola = string
/** Bagian model kaos (PDH punya lebih banyak; lihat pdh3d.d.ts). */
export type Part = 'Badan' | 'LenganKanan' | 'LenganKiri' | 'Kerah'
export type View3D = 'depan' | 'belakang' | 'kiri' | 'kanan'
/** Sisi garis jahitan mendatar di badan: dada atau punggung. */
export type SeamSide = 'depan' | 'belakang'

/** Garis jahitan mendatar yang bisa diatur (pdh.json → pilihan.garis_jahitan). */
export interface SeamInfo {
  nama: string
  pola: Pola
  aktif_bawaan: boolean
  y_atas_pola_cm: number
  x_cm: [number, number]
  turun_cm: { bawaan: number; min: number; maks: number }
  bagian_warna: string
}

export interface SeamState {
  on: boolean
  heightCm: number
  color: string | null
  yCm: number
  minCm: number
  maxCm: number
  pola: Pola
  part: string
}

export interface Model3DInfo {
  nama: string
  atlas: { sisi_cm: number }
  /** Kotak tiap pola di atlas: [x, y, lebar, tinggi] cm. */
  pola: Record<Pola, { rect_cm: [number, number, number, number]; garis_tengah_x_cm?: number }>
  area_cetak: { id: string; nama: string; pola: Pola; x_cm: number; y_cm: number; w_cm: number; h_cm: number }[]
  model: { glb: string; glb_draco: string }
  tekstur: Record<string, unknown>
  pilihan?: { garis_jahitan?: Partial<Record<SeamSide, SeamInfo>> }
  [key: string]: unknown
}
/** Nama lama (kaos3d.d.ts). */
export type KaosInfo = Model3DInfo

export interface PickHit3D {
  u: number
  v: number
  xCm: number
  yCm: number
  part: string
  pola: Pola | null
  point: { x: number; y: number; z: number }
}

/** Titik 3D three.js (cukup yang dipakai situs). */
export interface Vec3Like {
  x: number
  y: number
  z: number
  set(x: number, y: number, z: number): unknown
}

/** Anggota penampil yang dipakai situs; kaos3d.js dan pdh3d.js sama-sama memenuhinya. */
export interface Viewer3D {
  info: Model3DInfo
  renderer: { domElement: HTMLCanvasElement; getPixelRatio(): number }
  camera: { position: Vec3Like }
  /** OrbitControls: "start" = pengguna mulai menyeret. */
  controls: {
    enabled: boolean
    target: Vec3Like
    enablePan: boolean
    screenSpacePanning: boolean
    update(): boolean
    addEventListener(type: 'start' | 'change', fn: () => void): void
    removeEventListener(type: 'start' | 'change', fn: () => void): void
  }
  designCanvas: HTMLCanvasElement
  designCtx: CanvasRenderingContext2D
  maskImage: HTMLImageElement
  setPartColor(part: string, hex: string): void
  updateDesign(): void
  pick(clientX: number, clientY: number): PickHit3D | null
  setView(name: View3D, ms?: number): void
  /** Pindah sudut pandang seketika (kaos3d.js, pdh3d.js 4.8+). */
  setViewNow?(name: View3D): void
  screenshot(opts?: { scale?: number; type?: string }): string
  requestRender(): void
  dispose(): void
  /** Hanya model yang punya garis jahitan badan (PDH). */
  setSeam?(side: SeamSide, opt: { on?: boolean; heightCm?: number; color?: string | null }): SeamState | null
  /** Hanya model yang kanvasnya bisa digeser (PDH). */
  setDragMode?(mode: 'putar' | 'geser'): void
  /** Hanya model dengan efek teknik (PDH 4.8+): kosongkan kanvas desain + efeknya. */
  clearDesign?(): void
  /** Hanya model dengan efek teknik: gambar satu lapisan beserta efek sablon/bordirnya. */
  drawLayer?(src: CanvasImageSource, opt: DrawLayerOptions): boolean
}

export interface DrawLayerOptions {
  /** Titik tengah & ukuran (cm di atlas), putaran (derajat), pola = batas potong. */
  x: number
  y: number
  w: number
  h?: number
  rot?: number
  pola?: Pola
  technique?: Finish
  colors?: StitchColor[]
  threadSize?: ThreadSize
  patch?: Partial<PatchStyle> & { marginMm?: number; borderMm?: number }
  /** Selama ukuran digeser: efek lama direntang (cepat). */
  draft?: boolean
}

/** Slot warna produk 3D. `fabric` = ikut "warna dasar kain" dari Dasbor Admin. */
export interface Model3DSlot {
  key: string
  label: string
  default: string
  fabric: boolean
}

export interface Model3DSpec {
  /** Kata untuk pesan di layar ("Menyiapkan kaos 3D…"). */
  label: string
  /** Judul pendek ("Kaos 3D"). */
  title: string
  /** Modul penampil yang dipakai. */
  viewer: 'kaos' | 'pdh'
  /** Folder aset model di public/ (diawali "/", disesuaikan dengan BASE_URL saat dimuat). */
  baseUrl: string
  info: Model3DInfo
  /** Slot warna produk (urutan tampil di panel Warna). */
  slots: Model3DSlot[]
  /** Bagian model yang diwarnai oleh tiap slot warna. */
  parts: Record<string, string[]>
  /** Titik cetak yang dipakai: nama & harga bawaan per id area_cetak (yang tidak ada di sini tidak ditampilkan). */
  zoneMeta: Record<string, { name: string; price: number }>
  /** Penampilnya bisa menampilkan efek teknik (sablon DTF/plastisol, bordir, bordir 3D, emblem). */
  effects: boolean
}

export const SIDE_POLA: Record<ViewSide, Pola> = { front: 'depan', back: 'belakang', left: 'lengan_kiri', right: 'lengan_kanan' }
export const POLA_SIDE: Partial<Record<Pola, ViewSide>> = { depan: 'front', belakang: 'back', lengan_kiri: 'left', lengan_kanan: 'right' }
export const SIDE_VIEW: Record<ViewSide, View3D> = { front: 'depan', back: 'belakang', left: 'kiri', right: 'kanan' }

/** area_cetak (cm di atlas) → titik cetak persen terhadap kotak pola sisinya. */
export function zones3d(model: Model3DSpec): PrintZone[] {
  const { info } = model
  const zones: PrintZone[] = []
  for (const a of info.area_cetak) {
    const meta = model.zoneMeta[a.id]
    const side = POLA_SIDE[a.pola]
    if (!meta || !side) continue
    const [rx, ry, rw, rh] = info.pola[a.pola].rect_cm
    zones.push({
      id: `z3_${a.id}`,
      name: meta.name,
      side,
      price: meta.price,
      x: ((a.x_cm + a.w_cm / 2 - rx) / rw) * 100,
      y: ((a.y_cm + a.h_cm / 2 - ry) / rh) * 100,
      width: (a.w_cm / rw) * 100,
      height: (a.h_cm / rh) * 100,
      maxSizeCm: /\(([^)]+)\)/.exec(a.nama)?.[1],
      enableAutoClipping: true,
    })
  }
  return zones
}

export const KAOS_ONECK: Model3DSpec = {
  label: 'kaos',
  title: 'Kaos 3D',
  viewer: 'kaos',
  baseUrl: '/models/kaos-oneck/',
  info: kaosRaw as unknown as Model3DInfo,
  slots: [
    { key: 'body', label: 'Badan', default: '#ffffff', fabric: true },
    { key: 'sleeves', label: 'Lengan', default: '#ffffff', fabric: true },
    { key: 'trim', label: 'Kerah rib', default: '#ffffff', fabric: true },
  ],
  parts: { body: ['Badan'], sleeves: ['LenganKanan', 'LenganKiri'], trim: ['Kerah'] },
  effects: false,
  // Area A4 di JSON tidak ditampilkan
  zoneMeta: {
    dada_kiri: { name: 'Dada Kiri', price: 15000 },
    dada_kanan: { name: 'Dada Kanan', price: 15000 },
    depan_a3: { name: 'Depan penuh', price: 35000 },
    tengkuk: { name: 'Tengkuk', price: 10000 },
    punggung_a3: { name: 'Punggung penuh', price: 45000 },
    lengan_kiri: { name: 'Lengan Kiri', price: 15000 },
    lengan_kanan: { name: 'Lengan Kanan', price: 15000 },
  },
}

/** Semua bagian PDH (termasuk kancing) mulai putih polos; warnanya dipilih pelanggan sendiri. */
const PDH_FABRIC = '#ffffff'

export const PDH_LENGAN_PANJANG: Model3DSpec = {
  label: 'PDH',
  title: 'PDH 3D',
  viewer: 'pdh',
  baseUrl: '/models/pdh/',
  info: pdhRaw as unknown as Model3DInfo,
  slots: [
    { key: 'body', label: 'Badan', default: PDH_FABRIC, fabric: true },
    { key: 'sleeves', label: 'Lengan', default: PDH_FABRIC, fabric: true },
    { key: 'collar', label: 'Kerah', default: PDH_FABRIC, fabric: true },
    { key: 'cuffs', label: 'Manset', default: PDH_FABRIC, fabric: true },
    { key: 'pocket', label: 'Saku', default: PDH_FABRIC, fabric: true },
    { key: 'flap', label: 'Tutup saku', default: PDH_FABRIC, fabric: true },
    { key: 'epaulette', label: 'Lidah bahu', default: PDH_FABRIC, fabric: true },
    { key: 'buttons', label: 'Kancing', default: '#ffffff', fabric: false },
  ],
  parts: {
    body: ['Badan'],
    sleeves: ['LenganKanan', 'LenganKiri'],
    collar: ['Kerah'],
    cuffs: ['Manset'],
    pocket: ['Saku'],
    flap: ['TutupSaku'],
    epaulette: ['LidahBahu'],
    buttons: ['Kancing'],
  },
  effects: true,
  zoneMeta: {
    atas_saku_kiri: { name: 'Atas Saku Kiri', price: 10000 },
    atas_saku_kanan: { name: 'Atas Saku Kanan', price: 10000 },
    saku_kiri: { name: 'Saku Kiri', price: 15000 },
    saku_kanan: { name: 'Saku Kanan', price: 15000 },
    lengan_kiri: { name: 'Lengan Kiri', price: 15000 },
    lengan_kanan: { name: 'Lengan Kanan', price: 15000 },
    punggung_atas: { name: 'Punggung Atas', price: 25000 },
    punggung: { name: 'Punggung', price: 45000 },
  },
}

/** Semua model 3D yang tersedia; kuncinya disimpan di MockupTemplate.model3d. */
export const MODELS_3D = { 'kaos-oneck': KAOS_ONECK, 'pdh-lengan-panjang': PDH_LENGAN_PANJANG } as const
export type Model3DKey = keyof typeof MODELS_3D

// ---------------------------------------------------------------
// Garis jahitan badan (PDH): sakelar + tinggi per sisi disimpan di Design.seams,
// warna badan di atas garis di Design.colors[YOKE_KEY[sisi]] (kosong = ikut badan).
// ---------------------------------------------------------------
export const SEAM_SIDES: SeamSide[] = ['depan', 'belakang']
export const YOKE_KEY: Record<SeamSide, string> = { depan: 'yoke_depan', belakang: 'yoke_belakang' }
export const SEAM_LABEL: Record<SeamSide, string> = { depan: 'Dada', belakang: 'Punggung' }
export const SEAM_SIDE_VIEW: Record<SeamSide, ViewSide> = { depan: 'front', belakang: 'back' }

export function seamInfo(model: Model3DSpec, side: SeamSide): SeamInfo | undefined {
  return model.info.pilihan?.garis_jahitan?.[side]
}

/** Garis jahitan yang dipakai satu desain (ringkasan pesanan & lembar produksi). */
export function activeSeams(model: Model3DSpec | undefined, design: Pick<Design, 'seams' | 'colors'>) {
  if (!model) return []
  const body = design.colors.body ?? model.slots[0]?.default ?? '#ffffff'
  return SEAM_SIDES.flatMap((side) => {
    const info = seamInfo(model, side)
    const s = design.seams?.[side]
    if (!info || !(s?.on ?? info.aktif_bawaan)) return []
    const heightCm = s?.heightCm ?? info.turun_cm.bawaan
    const color = design.colors[YOKE_KEY[side]] ?? body
    return [{ side, label: SEAM_LABEL[side], heightCm, color, text: `${heightCm.toLocaleString('id-ID', { maximumFractionDigits: 1 })} cm dari bahu` }]
  })
}

/** Rasio tinggi/lebar kotak pola satu sisi (pengganti rasio foto). */
export function polaAspect(model: Model3DSpec, side: ViewSide) {
  const [, , w, h] = model.info.pola[SIDE_POLA[side]].rect_cm
  return h / w
}

/** Titik tengah & ukuran lapisan dalam cm di atlas. */
export function layerCm(model: Model3DSpec, layer: DesignLayer) {
  const [rx, ry, rw, rh] = model.info.pola[SIDE_POLA[layer.side]].rect_cm
  const w = layer.w * rw
  return { cx: rx + layer.x * rw, cy: ry + layer.y * rh, w, h: w * layerAspect(layer) }
}

/** Titik cm di atlas → x, y (0–1) pada kotak pola sisi tersebut. */
export function cmToLayer(model: Model3DSpec, side: ViewSide, xCm: number, yCm: number) {
  const [rx, ry, rw, rh] = model.info.pola[SIDE_POLA[side]].rect_cm
  return { x: (xCm - rx) / rw, y: (yCm - ry) / rh }
}

/** Lapisan teratas (yang tampak) di bawah titik cm pada pola tertentu. */
export function layerAtCm(model: Model3DSpec, layers: DesignLayer[], pola: Pola, xCm: number, yCm: number, padCm = 0.6) {
  for (let i = layers.length - 1; i >= 0; i--) {
    const l = layers[i]!
    if (l.hidden || SIDE_POLA[l.side] !== pola) continue
    const b = layerCm(model, l)
    const a = (-l.rotation * Math.PI) / 180
    const dx = xCm - b.cx
    const dy = yCm - b.cy
    const lx = dx * Math.cos(a) - dy * Math.sin(a)
    const ly = dx * Math.sin(a) + dy * Math.cos(a)
    // Minimal 1 cm ke tiap arah, agar teks tipis & logo kecil mudah ditekan
    if (Math.abs(lx) <= Math.max(b.w / 2 + padCm, 1) && Math.abs(ly) <= Math.max(b.h / 2 + padCm, 1)) return l
  }
  return null
}

/** Lebar kotak pola satu sisi (cm) — 1,0 pada lapisan = selebar ini. */
export function polaWidth(model: Model3DSpec, side: ViewSide) {
  return model.info.pola[SIDE_POLA[side]].rect_cm[2]
}

/** Skala lebar tiap sisi terhadap depan, agar tarif ukuran logo dihitung dari ukuran fisiknya. */
export function sideScale3d(model: Model3DSpec): Record<ViewSide, number> {
  const front = polaWidth(model, 'front')
  return { front: 1, back: polaWidth(model, 'back') / front, left: polaWidth(model, 'left') / front, right: polaWidth(model, 'right') / front }
}
