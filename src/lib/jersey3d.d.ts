// Deklarasi tipe untuk jersey3d.js 1.2 (penampil jersey 3D: setelan, kerah, lengan, motif, pola cutting; three.js).
// Modulnya disalin apa adanya dari paket_3d_jersey; perbaikan dikerjakan di paketnya.
// Fungsi penampilnya tercatat di Viewer3D (model3d.ts).
import type { JerseyCuff, JerseyCut, JerseyShow } from './design'
import type { SleeveId, Viewer3D } from './model3d'

export interface Jersey3DOptions {
  baseUrl?: string
  draco?: boolean
  dracoDecoderPath?: string
  quality?: 'auto' | '2k' | '4k'
  shadows?: 'auto' | boolean
  pxPerCm?: number
  neck?: string
  sleeve?: SleeveId
  show?: JerseyShow
  cut?: JerseyCut
  cuff?: JerseyCuff
  tuck?: boolean
  drawstring?: boolean
  colors?: Partial<Record<string, string>>
}

export function createJersey3D(container: HTMLElement, options?: Jersey3DOptions): Promise<Viewer3D>
