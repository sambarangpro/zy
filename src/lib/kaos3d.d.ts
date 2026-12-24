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
  /** 9.0 / 5.4: 'auto' = pilihan yang punya model gantung tampil tergantung; false = tidak pernah. */
  hanger?: 'auto' | false
  /** Tombol uji bawaan 'Putar di kait | Geser di rel' (situs membuat tombolnya sendiri). */
  hangerButtons?: boolean
  /** 9.1 / 5.5: bingkai tetap saat tergantung — tinggi kain (kerah–kelim) & letak kerah, bagian tinggi kanvas (0..1). */
  hangerFit?: HangerFit | null
  mannequin?: boolean
  mannequinParts?: { badan?: boolean; kepala?: boolean; tiang?: boolean }
  labelLogo?: 'auto' | false | string
  /** Model awal (8.0+): 'kaos' (O-neck) atau 'raglan'. */
  model?: KaosModelId
  /** Lengan awal (7.0+): 'pendek', '34' atau 'panjang'. */
  sleeve?: SleeveId
}

export type KaosModelId = 'kaos' | 'raglan'
export type SleeveId = 'pendek' | '34' | 'panjang'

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
  renderer: { domElement: HTMLCanvasElement; getPixelRatio(): number; toneMappingExposure: number }
  camera: { position: Vec3; aspect: number }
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
  setHanging(on: boolean): Promise<boolean>
  isHanging(): boolean
  hasHanging(): boolean
  setSwingMode(mode: 'putar' | 'geser'): void
  getSwingMode(): 'putar' | 'geser'
  setDesignVisible(on: boolean): void
  setKnitStrength(v: number): void
  setFabricGrain(v: number): void
  setWashed(v: number): void
  setLabelLogo(src: string | CanvasImageSource | null): Promise<boolean>
  setMannequinVisible(on: boolean): Promise<void>
  setMannequinParts(parts: { badan?: boolean; kepala?: boolean; tiang?: boolean }): void
  isMannequinVisible(): boolean
  /** Pilihan lengan model aktif (urut: pendek, 3/4, panjang). */
  readonly SLEEVES: { id: SleeveId; nama: string }[]
  getSleeve(): SleeveId
  /** Muat & tukar lengan; info, maskImage dan ukuran designCanvas ikut berganti. Gambar ulang desain sesudahnya. */
  setSleeve(id: SleeveId): Promise<KaosInfo>
  readonly MODELS: { id: KaosModelId; nama: string }[]
  getModel(): KaosModelId
  setModel(id: KaosModelId, sleeve?: SleeveId): Promise<KaosInfo>
}

export function createKaos3D(container: HTMLElement, options?: Kaos3DOptions): Promise<Kaos3D>

/** Titik 3D three.js (cukup yang dipakai situs). */
export interface Vec3 {
  x: number
  y: number
  z: number
  set(x: number, y: number, z: number): unknown
}

export interface HangerFit {
  garmentHeight: number
  garmentTop?: number
  top?: number
}
