// Deklarasi tipe untuk polo3d.js 1.1 (penampil kaos polo 3D: bagian depan, bahan, lengan, saku, garis rajutan; three.js).
// Modulnya disalin apa adanya dari paket_3d_polo (bersama teknik.js); perbaikan dikerjakan di paketnya.
// Fungsi penampilnya tercatat di Viewer3D (model3d.ts).
import type { SleeveId, Viewer3D } from './model3d'

export interface Polo3DOptions {
  baseUrl?: string
  dracoDecoderPath?: string
  quality?: 'auto' | '2k' | '4k'
  shadows?: 'auto' | boolean
  pxPerCm?: number
  opening?: string
  fabric?: string
  sleeve?: SleeveId
  cuff?: 'biasa' | 'rib'
  pocket?: boolean
  colors?: Partial<Record<string, string>>
  stripes?: Partial<Record<'Kerah' | 'Manset', string | null>>
}

export function createPolo3D(container: HTMLElement, options?: Polo3DOptions): Promise<Viewer3D>
