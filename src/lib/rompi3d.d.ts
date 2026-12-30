// Deklarasi tipe untuk rompi3d.js 1.6 (penampil rompi 3D: kain, kerah, saku, pita, ventilasi, kupluk, potongan warna; three.js).
// Modulnya disalin apa adanya dari paket_3d_rompi; perbaikan dikerjakan di paketnya.
// Fungsi penampilnya tercatat di Viewer3D (model3d.ts).
import type { DesignCuts, DesignVest, PocketEntry } from './design'
import type { Viewer3D } from './model3d'

export const PARTS: string[]
export const FABRIC_PARTS: string[]

/** Pilihan awal rompi memakai bentuk yang sama dengan setter-nya. */
export interface Rompi3DOptions extends Partial<Pick<DesignVest, 'kain' | 'kerah' | 'lidahBahu' | 'belahan' | 'pita' | 'depan'>> {
  baseUrl?: string
  draco?: boolean
  dracoDecoderPath?: string
  quality?: 'auto' | '2k' | '4k'
  designSize?: number
  shadows?: 'auto' | boolean
  pan?: boolean
  /** Jarak pandang: 0.6 = memenuhi kanvas, 0.76 = ada ruang untuk tombol di atas & bawah kanvas (HP). */
  bingkai?: number
  tinggiKerah?: number | null
  kupluk?: { keadaan: NonNullable<DesignVest['kupluk']> } | null
  ventilasi?: Partial<DesignVest['ventilasi']> | null
  bis?: Partial<DesignVest['bis']> | null
  /** Susunan saku awal; null = bawaan rompi, [] = tanpa saku. */
  saku?: PocketEntry[] | null
  /** Potongan warna awal; null = tanpa. */
  potongan?: Pick<DesignCuts, 'garis' | 'warna'> | null
  colors?: Partial<Record<string, string>>
  labelLogo?: 'auto' | false | string
}

export function createRompi3D(container: HTMLElement, options?: Rompi3DOptions): Promise<Viewer3D>
