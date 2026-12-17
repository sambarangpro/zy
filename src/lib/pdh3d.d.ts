// Deklarasi tipe untuk pdh3d.js (penampil PDH lengan panjang 3D, three.js).
// Modulnya disalin apa adanya dari paket_3d_pdh; perbaikan dikerjakan di paketnya.
import type { Model3DInfo, PickHit3D, SeamSide, SeamState, View3D } from './model3d'

export type PDHPart = 'Badan' | 'LenganKanan' | 'LenganKiri' | 'Kerah' | 'Manset' | 'Saku' | 'TutupSaku' | 'LidahBahu' | 'Kancing'

export const PARTS: PDHPart[]
export const FABRIC_PARTS: PDHPart[]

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
  backSeam?: boolean
  seams?: Partial<Record<SeamSide, { on?: boolean; heightCm?: number; color?: string | null }>>
  colors?: Partial<Record<string, string>>
  weaveStrength?: number
  aoStrength?: number
  fabricGrain?: number
  mannequin?: boolean
  mannequinParts?: { badan?: boolean; kepala?: boolean; tiang?: boolean }
}

export interface PDH3D {
  info: Model3DInfo
  PARTS: PDHPart[]
  FABRIC_PARTS: PDHPart[]
  TOP_PARTS: string[]
  renderer: { domElement: HTMLCanvasElement; getPixelRatio(): number }
  controls: { enabled: boolean }
  designCanvas: HTMLCanvasElement
  designCtx: CanvasRenderingContext2D
  maskImage: HTMLImageElement
  pxPerCm: number
  cmToPx(cm: number): number
  setPartColor(part: string, hex: string): void
  setFabricColor(hex: string): void
  getColors(): Record<string, string>
  setSeam(side: SeamSide | 'punggung', opt: { on?: boolean; heightCm?: number; color?: string | null }): SeamState | null
  getSeam(side: SeamSide | 'punggung'): SeamState | null
  updateDesign(): void
  pick(clientX: number, clientY: number): (PickHit3D & { colorPart: string }) | null
  panelAt(xCm: number, yCm: number): string | null
  setView(name: View3D, ms?: number): void
  setDragMode(mode: 'putar' | 'geser'): void
  getDragMode(): 'putar' | 'geser'
  screenshot(opts?: { scale?: number; type?: string }): string
  requestRender(): void
  dispose(): void
  setBackSeam(on: boolean): Promise<void>
  getBackSeam(): boolean
  setDesignVisible(on: boolean): void
  setWeaveStrength(v: number): void
  setFabricGrain(v: number): void
  setMannequinVisible(on: boolean): Promise<void>
  setMannequinParts(parts: { badan?: boolean; kepala?: boolean; tiang?: boolean }): void
  isMannequinVisible(): boolean
}

export function createPDH3D(container: HTMLElement, options?: PDH3DOptions): Promise<PDH3D>
