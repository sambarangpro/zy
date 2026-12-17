// ==========================================================
// Mockup 3D (kaos O-neck): peta sisi Studio → pola di atlas desain, titik cetak,
// dan ukuran lapisan dalam cm. Penggambarannya ada di features/studio/render3d.ts.
//
// Atlas desain = satu kanvas 128×128 cm (x ke kanan, y ke bawah) berisi pola depan,
// belakang, lengan kiri, lengan kanan, dan kerah. Lapisan Studio tetap memakai
// koordinat 0–1, tetapi relatif terhadap kotak pola sisinya (bukan foto).
// ==========================================================
import type { PrintZone, ViewSide } from '@/types'
import { layerAspect, type DesignLayer } from '@/lib/design'
import raw from '@/data/kaos-oneck.json'

export type Pola = 'depan' | 'belakang' | 'lengan_kanan' | 'lengan_kiri' | 'kerah'
export type Part = 'Badan' | 'LenganKanan' | 'LenganKiri' | 'Kerah'
export type View3D = 'depan' | 'belakang' | 'kiri' | 'kanan'

export interface KaosInfo {
  nama: string
  atlas: { sisi_cm: number }
  /** Kotak tiap pola di atlas: [x, y, lebar, tinggi] cm. */
  pola: Record<Pola, { rect_cm: [number, number, number, number]; garis_tengah_x_cm?: number }>
  area_cetak: { id: string; nama: string; pola: Pola; x_cm: number; y_cm: number; w_cm: number; h_cm: number }[]
  model: { glb: string; glb_draco: string }
  tekstur: Record<string, unknown>
  [key: string]: unknown
}

export interface Model3DSpec {
  /** Folder aset model di public/ (diawali "/", disesuaikan dengan BASE_URL saat dimuat). */
  baseUrl: string
  info: KaosInfo
  /** Bagian model yang diwarnai oleh tiap slot warna produk (body, sleeves, trim). */
  parts: Record<string, Part[]>
}

export const SIDE_POLA: Record<ViewSide, Pola> = { front: 'depan', back: 'belakang', left: 'lengan_kiri', right: 'lengan_kanan' }
export const POLA_SIDE: Partial<Record<Pola, ViewSide>> = { depan: 'front', belakang: 'back', lengan_kiri: 'left', lengan_kanan: 'right' }
export const SIDE_VIEW: Record<ViewSide, View3D> = { front: 'depan', back: 'belakang', left: 'kiri', right: 'kanan' }

/** Titik cetak yang dipakai (nama & harga sama dengan produk lain); area A4 di JSON tidak ditampilkan. */
const ZONE_META: Record<string, { name: string; price: number }> = {
  dada_kiri: { name: 'Dada Kiri', price: 15000 },
  dada_kanan: { name: 'Dada Kanan', price: 15000 },
  depan_a3: { name: 'Depan penuh', price: 35000 },
  tengkuk: { name: 'Tengkuk', price: 10000 },
  punggung_a3: { name: 'Punggung penuh', price: 45000 },
  lengan_kiri: { name: 'Lengan Kiri', price: 15000 },
  lengan_kanan: { name: 'Lengan Kanan', price: 15000 },
}

/** area_cetak (cm di atlas) → titik cetak persen terhadap kotak pola sisinya. */
export function zones3d(info: KaosInfo): PrintZone[] {
  const zones: PrintZone[] = []
  for (const a of info.area_cetak) {
    const meta = ZONE_META[a.id]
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
  baseUrl: '/models/kaos-oneck/',
  info: raw as unknown as KaosInfo,
  parts: { body: ['Badan'], sleeves: ['LenganKanan', 'LenganKiri'], trim: ['Kerah'] },
}

/** Semua model 3D yang tersedia; kuncinya disimpan di MockupTemplate.model3d. */
export const MODELS_3D = { 'kaos-oneck': KAOS_ONECK } as const
export type Model3DKey = keyof typeof MODELS_3D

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
    if (Math.abs(lx) <= b.w / 2 + padCm && Math.abs(ly) <= b.h / 2 + padCm) return l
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
