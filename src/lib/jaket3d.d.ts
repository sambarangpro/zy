// Deklarasi tipe untuk jaket3d.js 1.1 (penampil jaket 3D: kain, ketebalan, kerah, kupluk, ujung lengan, bagian bawah, saku; three.js).
// Modulnya disalin apa adanya dari paket_3d_jaket (bersama saku.js & teknik.js); perbaikan dikerjakan di paketnya.
// Fungsi penampilnya tercatat di Viewer3D (model3d.ts).
import type { DesignJaket, PocketEntry } from './design'
import type { Viewer3D } from './model3d'

export interface Jaket3DOptions {
  baseUrl?: string
  dracoDecoderPath?: string
  quality?: 'auto' | '2k' | '4k'
  shadows?: 'auto' | boolean
  pxPerCm?: number
  pilihan?: Partial<DesignJaket>
  /** null = saku bawaan jaketnya, [] = tanpa saku. */
  saku?: PocketEntry[] | null
  colors?: Partial<Record<string, string>>
}

export function createJaket3D(container: HTMLElement, options?: Jaket3DOptions): Promise<Viewer3D>
