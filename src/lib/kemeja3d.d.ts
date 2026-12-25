// Deklarasi tipe untuk kemeja3d.js 1.3.1 (penampil Kemeja 3D: lengan, kerah, kain, ujung bawah & belahan samping, saku,
// bis kain dua warna, potongan warna; three.js).
// Modulnya disalin apa adanya dari paket_3d_kemeja; perbaikan dikerjakan di paketnya.
// Fungsi penampilnya tercatat di Viewer3D (model3d.ts).
import type { ClothBis, DesignCuts, PocketEntry, ShirtHem } from './design'
import type { ReflectivePiece, SleeveId, Viewer3D } from './model3d'

export const PARTS: string[]
export const FABRIC_PARTS: string[]

/** Pilihan awal kemeja memakai bentuk yang sama dengan setter-nya. */
export interface Kemeja3DOptions {
  /** Folder aset model (kemeja_draco.glb, kemeja.json, tekstur/). */
  baseUrl?: string
  draco?: boolean
  dracoDecoderPath?: string
  quality?: 'auto' | '2k' | '4k'
  /** Resolusi kanvas desain (2048 ≈ 13,7 px/cm). */
  designSize?: number
  shadows?: 'auto' | boolean
  /** Kanvas bisa digeser (klik kanan / Shift + seret, dua jari di HP). */
  pan?: boolean
  /** Bagian tinggi kanvas yang diisi kemejanya (0,45–1,5). */
  bingkai?: number | ((width: number, height: number) => number)
  /** false = jarak kamera tidak disesuaikan sendiri saat kanvasnya berubah ukuran (di situs: keepFraming). */
  bingkaiOtomatis?: boolean
  colors?: Partial<Record<string, string>>
  seams?: Partial<Record<'depan' | 'belakang', { on?: boolean; heightCm?: number; color?: string | null }>>
  /** Logo di label leher belakang: 'auto' = dari kemeja.json, false = polos, atau URL gambar 5:6. */
  labelLogo?: 'auto' | false | string
  sleeve?: SleeveId
  /** 'kemeja' (bawaan) | 'shanghai'. */
  kerah?: string
  /** Tinggi kerah Shanghai (cm); null = bawaan. */
  tinggiKerah?: number | null
  /** 'tropical' (bawaan) | 'drill'. */
  kain?: string
  ujungBawah?: Partial<Pick<ShirtHem, 'bentuk' | 'tambahCm' | 'belahanCm'>> | null
  /** Susunan saku awal; null = satu saku dada kiri, [] = tanpa saku. */
  saku?: PocketEntry[] | null
  bis?: (Partial<ClothBis> & { pieces?: ReflectivePiece[] }) | null
  potongan?: Pick<DesignCuts, 'garis' | 'warna'> | null
}

export function createKemeja3D(container: HTMLElement, options?: Kemeja3DOptions): Promise<Viewer3D>
