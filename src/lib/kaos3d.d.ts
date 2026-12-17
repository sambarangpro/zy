// Deklarasi tipe untuk kaos3d.js (penampil kaos O-neck 3D, three.js).
import type { KaosInfo, Part, Pola, View3D } from './model3d'

export const PARTS: Part[]
export const VIEWS: Record<View3D, [number, number, number]>

export interface Kaos3DOptions {
  /** Folder aset model (kaos_oneck_draco.glb, tekstur/). */
  baseUrl?: string
  draco?: boolean
  dracoDecoderPath?: string
  quality?: 'auto' | '2k' | '4k'
  /** Resolusi kanvas desain (2048 = 16 px/cm). */
  designSize?: number
  shadows?: 'auto' | boolean
  colors?: Partial<Record<Part, string>>
  knitStrength?: number
  aoStrength?: number
  fabricGrain?: number
  washed?: number
  mannequin?: boolean
  mannequinParts?: { badan?: boolean; kepala?: boolean; tiang?: boolean }
  labelLogo?: 'auto' | false | string
  /** Isi kaos_oneck.json yang sudah dimuat (tanpa fetch). */
  info?: KaosInfo
}

export interface PickHit {
  u: number
  v: number
  xCm: number
  yCm: number
  part: Part
  pola: Pola | null
  point: { x: number; y: number; z: number }
}

export interface Kaos3D {
  info: KaosInfo
  PARTS: Part[]
  renderer: { domElement: HTMLCanvasElement; getPixelRatio(): number }
  camera: { position: Vec3 }
  /** OrbitControls (three.js). */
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
  setPartColor(part: Part, hex: string): void
  getColors(): Partial<Record<Part, string>>
  updateDesign(): void
  pick(clientX: number, clientY: number): PickHit | null
  panelAt(xCm: number, yCm: number): Pola | null
  setView(name: View3D, ms?: number): void
  setViewNow(name: View3D): void
  screenshot(opts?: { scale?: number; type?: string }): string
  requestRender(): void
  dispose(): void
  setDesignVisible(on: boolean): void
  setKnitStrength(v: number): void
  setFabricGrain(v: number): void
  setWashed(v: number): void
  setLabelLogo(src: string | CanvasImageSource | null): Promise<boolean>
  setMannequinVisible(on: boolean): Promise<void>
  setMannequinParts(parts: { badan?: boolean; kepala?: boolean; tiang?: boolean }): void
  isMannequinVisible(): boolean
}

export function createKaos3D(container: HTMLElement, options?: Kaos3DOptions): Promise<Kaos3D>

/** Titik 3D three.js (cukup yang dipakai situs). */
export interface Vec3 {
  x: number
  y: number
  z: number
  set(x: number, y: number, z: number): unknown
}
