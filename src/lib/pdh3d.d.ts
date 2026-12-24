// Deklarasi tipe untuk pdh3d.js 6.5 (penampil PDH 3D: lengan, kerah, kain, saku, ventilasi, lidah bahu & punggung,
// pita reflektif, bis kain dua warna, potongan warna; three.js).
// Modulnya disalin apa adanya dari paket_3d_pdh; perbaikan dikerjakan di paketnya.
// Fungsi penampilnya tercatat di Viewer3D (model3d.ts).
import type { BackFlap, ClothBis, DesignCuts, DesignReflective, DesignVest, PocketEntry } from './design'
import type { ReflectivePiece, SleeveId, Viewer3D } from './model3d'

export const PARTS: string[]
export const FABRIC_PARTS: string[]
/** Nama teknik, jenis tusukan, dan tebal benang. */
export const TECHNIQUES: Record<string, string>
export const STITCHES: Record<string, string>
export const THREAD_SIZES: Record<string, string>

export interface ColorInfo {
  hex: string
  /** Bagian luas gambar (0–1). */
  share: number
  /** Perkiraan lebar garis warna itu sebagai bagian dari lebar gambar. */
  stroke: number
}
/** Daftar warna sebuah gambar (maks. `max`), dari yang terluas. */
export function analyzeColors(src: CanvasImageSource, max?: number): ColorInfo[]

/** Pilihan awal PDH memakai bentuk yang sama dengan setter-nya. */
export interface PDH3DOptions {
  /** Folder aset model (pdh_draco.glb, pdh.json, tekstur/). */
  baseUrl?: string
  draco?: boolean
  dracoDecoderPath?: string
  quality?: 'auto' | '2k' | '4k'
  /** Resolusi kanvas desain (2048 ≈ 13,7 px/cm). */
  designSize?: number
  shadows?: 'auto' | boolean
  /** Kanvas bisa digeser (klik kanan / Shift + seret, dua jari di HP). */
  pan?: boolean
  /** Bagian tinggi kanvas yang diisi PDH-nya (0,45–1,5). */
  bingkai?: number | ((width: number, height: number) => number)
  /** false = jarak kamera tidak disesuaikan sendiri saat kanvasnya berubah ukuran (di situs: keepFraming). */
  bingkaiOtomatis?: boolean
  colors?: Partial<Record<string, string>>
  /** 'auto' = lengan yang punya model gantung tampil tergantung; false (bawaan) = tidak pernah. */
  hanger?: 'auto' | false
  /** Bingkai tetap saat tergantung: tinggi kain (kerah–kelim) & letak kerah, bagian tinggi kanvas (0..1). */
  hangerFit?: { garmentHeight: number; garmentTop?: number; top?: number } | null
  /** Logo di label leher belakang: 'auto' = dari pdh.json, false = polos, atau URL gambar 5:6. */
  labelLogo?: 'auto' | false | string
  sleeve?: SleeveId
  /** 'kemeja' (bawaan) | 'shanghai'. */
  kerah?: string
  /** Tinggi kerah Shanghai (cm); null = bawaan. */
  tinggiKerah?: number | null
  /** 'drill' (bawaan) | 'ripstop'. */
  kain?: string
  lidahBahu?: boolean
  /** Susunan saku awal; null = dua saku dada bawaan, [] = tanpa saku. */
  saku?: PocketEntry[] | null
  ventilasi?: Partial<DesignVest['ventilasi']> | null
  lidahPunggung?: Partial<BackFlap> | null
  reflective?: (Partial<DesignReflective> & { pieces?: ReflectivePiece[] }) | null
  bis?: (Partial<ClothBis> & { pieces?: ReflectivePiece[] }) | null
  potongan?: Pick<DesignCuts, 'garis' | 'warna'> | null
}

export function createPDH3D(container: HTMLElement, options?: PDH3DOptions): Promise<Viewer3D>

/** Titik 3D three.js (cukup yang dipakai situs). */
export interface Vec3 {
  x: number
  y: number
  z: number
  set(x: number, y: number, z: number): unknown
}
