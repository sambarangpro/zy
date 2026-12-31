// Deklarasi tipe untuk sweater3d.js 1.0 (penampil sweater crewneck 3D: tanpa saku / saku kanguru; three.js).
// Modulnya disalin apa adanya dari paket_3d_sweater (bersama teknik.js); perbaikan dikerjakan di paketnya.
// Fungsi penampilnya tercatat di Viewer3D (model3d.ts).
import type { DesignSweater } from './design'
import type { Viewer3D } from './model3d'

export interface Sweater3DOptions {
  baseUrl?: string
  dracoDecoderPath?: string
  quality?: 'auto' | '2k' | '4k'
  shadows?: 'auto' | boolean
  pxPerCm?: number
  pilihan?: Partial<DesignSweater>
  colors?: Partial<Record<string, string>>
}

export function createSweater3D(container: HTMLElement, options?: Sweater3DOptions): Promise<Viewer3D>
