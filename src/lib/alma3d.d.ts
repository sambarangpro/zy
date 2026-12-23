// Deklarasi tipe untuk alma3d.js 1.3.1 (penampil jas almamater 3D, bis timbul, saku pilihan, three.js).
// Modulnya disalin apa adanya dari paket_3d_alma; perbaikan dikerjakan di paketnya.
import type { PocketArea, PocketEntry } from './design'
import type { DrawLayerOptions, Model3DInfo, PickHit3D, PocketPatch, PocketSpot, View3D } from './model3d'
import type { ColorInfo, Vec3 } from './pdh3d'

export type AlmaPart = 'Badan' | 'Lengan' | 'Kerah' | 'Saku' | 'TutupSaku' | 'Kancing' | 'KancingBesi' | 'Furing'

export const PARTS: AlmaPart[]
export const FABRIC_PARTS: AlmaPart[]
export const TECHNIQUES: Record<string, string>
export const STITCHES: Record<string, string>
export const THREAD_SIZES: Record<string, string>
export function analyzeColors(src: CanvasImageSource, max?: number): ColorInfo[]

/** Bis (list tepi) timbul. Nama kuncinya sama dengan setBis() di paket. */
export interface AlmaBis {
  aktif: boolean
  warna: string
  lebarCm: number
  /** Saku atas (dada) & saku bawah: sakelar dan bentuk sendiri-sendiri. */
  sakuAtas: boolean
  sakuBawah: boolean
  bentukAtas: 'U' | 'atas'
  bentukBawah: 'U' | 'atas'
  lengan: 0 | 1 | 2
  lenganLetakCm: number
  lenganJarakCm: number
}

export interface Alma3DOptions {
  baseUrl?: string
  draco?: boolean
  dracoDecoderPath?: string
  quality?: 'auto' | '2k' | '4k'
  designSize?: number
  shadows?: 'auto' | boolean
  pan?: boolean
  colors?: Partial<Record<string, string>>
  bis?: Partial<AlmaBis> | null
  /** Susunan saku awal; null = bawaan jas, [] = tanpa saku. */
  saku?: Partial<PocketEntry>[] | null
  weaveStrength?: number
  aoStrength?: number
  fabricGrain?: number
  labelLogo?: 'auto' | false | string
}

export interface Alma3D {
  info: Model3DInfo
  PARTS: AlmaPart[]
  FABRIC_PARTS: AlmaPart[]
  renderer: { domElement: HTMLCanvasElement; getPixelRatio(): number; toneMappingExposure: number }
  camera: { position: Vec3 }
  controls: {
    enabled: boolean
    target: Vec3
    enablePan: boolean
    screenSpacePanning: boolean
    update(): boolean
    addEventListener(type: string, fn: () => void): void
    removeEventListener(type: string, fn: () => void): void
  }
  designCanvas: HTMLCanvasElement
  designCtx: CanvasRenderingContext2D
  maskImage: HTMLImageElement
  pxPerCm: number
  cmToPx(cm: number): number
  setPartColor(part: string, hex: string): void
  setFabricColor(hex: string): void
  getColors(): Record<string, string>
  setBis(opt: Partial<AlmaBis>): AlmaBis & { lebarSakuCm: number; lenganLetakMaksCm: number }
  getBis(): AlmaBis & { lebarSakuCm: number; lenganLetakMaksCm: number }
  getSaku(): PocketEntry[]
  setSaku(list: PocketEntry[] | null): PocketEntry[]
  tambahSaku(opt?: PocketPatch): number | null
  ubahSaku(id: number, opt: PocketPatch): boolean
  geserSaku(id: number, to: { pola: string; x: number; y: number; cermin?: boolean }): PocketEntry | null
  hapusSaku(id: number): boolean
  letakSaku(id: number): PocketSpot[]
  ukuranSaku(id: number): { lebar: number; tinggi: number; tampak: number; kurang: number; tutup: number; khusus: boolean } | null
  kelompokSaku(id: number): 'atas' | 'bawah' | null
  getAreaCetak(): PocketArea[]
  updateDesign(): void
  clearDesign(): void
  drawLayer(src: CanvasImageSource, opt: DrawLayerOptions): boolean
  analyzeColors(src: CanvasImageSource, max?: number): ColorInfo[]
  pick(clientX: number, clientY: number, opt?: { badan?: boolean }): (PickHit3D & { colorPart: string }) | null
  panelAt(xCm: number, yCm: number): string | null
  setView(name: View3D, ms?: number): void
  setViewNow(name: View3D): void
  setDragMode(mode: 'putar' | 'geser'): void
  getDragMode(): 'putar' | 'geser'
  screenshot(opts?: { scale?: number; type?: string }): string
  requestRender(): void
  dispose(): void
  setDesignVisible(on: boolean): void
  setWeaveStrength(v: number): void
  setFabricGrain(v: number): void
  setLabelLogo(src: string | CanvasImageSource | null): Promise<boolean>
}

export function createAlma3D(container: HTMLElement, options?: Alma3DOptions): Promise<Alma3D>
