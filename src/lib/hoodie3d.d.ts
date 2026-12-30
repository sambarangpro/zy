// Deklarasi tipe untuk hoodie3d.js 1.0 (penampil hoodie 3D: jumper / resleting, kupluk dipakai / diturunkan; three.js).
// Modulnya disalin apa adanya dari paket_3d_hoodie (bersama teknik.js); perbaikan dikerjakan di paketnya.
// Fungsi penampilnya tercatat di Viewer3D (model3d.ts).
import type { DesignHoodie } from './design'
import type { Viewer3D } from './model3d'

export interface Hoodie3DOptions {
  baseUrl?: string
  dracoDecoderPath?: string
  quality?: 'auto' | '2k' | '4k'
  shadows?: 'auto' | boolean
  pxPerCm?: number
  pilihan?: Partial<DesignHoodie>
  colors?: Partial<Record<string, string>>
}

export function createHoodie3D(container: HTMLElement, options?: Hoodie3DOptions): Promise<Viewer3D>
