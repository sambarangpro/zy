// Deklarasi tipe untuk pdh3d.js 5.3 (penampil PDH 3D lengan panjang / pendek, pita reflektif melingkar & potongan, three.js).
// Modulnya disalin apa adanya dari paket_3d_pdh; perbaikan dikerjakan di paketnya.
import type { DesignReflective } from './design'
import type { ReflectivePiece } from './model3d'
import type { DrawLayerOptions, Model3DInfo, PickHit3D, SeamSide, SeamState, SleeveId, View3D } from './model3d'

export type PDHPart = 'Badan' | 'LenganKanan' | 'LenganKiri' | 'Kerah' | 'Manset' | 'Saku' | 'TutupSaku' | 'LidahBahu' | 'Kancing'

export const PARTS: PDHPart[]
export const FABRIC_PARTS: PDHPart[]
/** Nama teknik, jenis tusukan, dan tebal benang (4.8). */
export const TECHNIQUES: Record<string, string>
export const STITCHES: Record<string, string>
export const THREAD_SIZES: Record<string, string>

export interface ColorInfo {
  hex: string
  /** Bagian luas gambar (0–1). */
  share: number
  /** Perkiraan lebar garis warna itu sebagai bagian dari lebar gambar. */
  stroke: number
}
/** Daftar warna sebuah gambar (maks. `max`), dari yang terluas. */
export function analyzeColors(src: CanvasImageSource, max?: number): ColorInfo[]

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
  /** 9.0 / 5.4: 'auto' = pilihan yang punya model gantung tampil tergantung; false = tidak pernah. */
  hanger?: 'auto' | false
  /** Tombol uji bawaan 'Putar di kait | Geser di rel' (situs membuat tombolnya sendiri). */
  hangerButtons?: boolean
  /** 9.1 / 5.5: bingkai tetap saat tergantung — tinggi kain (kerah–kelim) & letak kerah, bagian tinggi kanvas (0..1). */
  hangerFit?: HangerFit | null
  mannequin?: boolean
  mannequinParts?: { badan?: boolean; kepala?: boolean; tiang?: boolean }
  /** Logo di label leher belakang (5.0): 'auto' = dari pdh.json, false = polos, atau URL gambar 5:6. */
  labelLogo?: 'auto' | false | string
  /** Pilihan lengan (5.1): 'panjang' (bawaan) atau 'pendek'. */
  sleeve?: SleeveId
  /** Pita reflektif awal (5.2), bentuknya sama dengan setReflective. */
  reflective?: Partial<DesignReflective> | null
}

/** Pilihan & batas pita reflektif (5.2). */
export const REFLECTIVE: {
  placements: { id: string; nama: string }[]
  widthCm: { min: number; max: number; step: number }
  edgePositions: { id: string; nama: string }[]
  edgeColors: { id: string; nama: string; hex: string }[]
  edgeWidthCm: { min: number; max: number; step: number }
  /** 5.3: arah & panjang pita potongan (max null = tanpa batas atas), paling banyak maxPieces. */
  orientations: { id: string; nama: string }[]
  lengthCm: { min: number; max: number | null; step: number }
  maxPieces: number
}

export interface PDH3D {
  info: Model3DInfo
  /** Pilihan lengan (5.1). */
  SLEEVES: { id: SleeveId; nama: string }[]
  /** Pita reflektif (5.2): opsi boleh sebagian; tetap berlaku sesudah setSleeve. */
  REFLECTIVE: typeof REFLECTIVE
  setReflective(opt: Partial<DesignReflective> & { pieces?: ReflectivePiece[] }): void
  getReflective(): DesignReflective
  /** Cahaya malam: lampu diredupkan, pita memantulkan cahaya dari arah kamera (hanya pratinjau). */
  setNightView(on: boolean): void
  isNightView(): boolean
  getSleeve(): SleeveId
  /** Ganti lengan: `info` dan `maskImage` berganti; gambar ulang desain sesudahnya. */
  setSleeve(id: SleeveId): Promise<Model3DInfo>
  PARTS: PDHPart[]
  FABRIC_PARTS: PDHPart[]
  TOP_PARTS: string[]
  renderer: { domElement: HTMLCanvasElement; getPixelRatio(): number; toneMappingExposure: number }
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
  setPartColor(part: string, hex: string): void
  setFabricColor(hex: string): void
  getColors(): Record<string, string>
  setSeam(side: SeamSide | 'punggung', opt: { on?: boolean; heightCm?: number; color?: string | null }): SeamState | null
  getSeam(side: SeamSide | 'punggung'): SeamState | null
  updateDesign(): void
  pick(clientX: number, clientY: number): (PickHit3D & { colorPart: string }) | null
  panelAt(xCm: number, yCm: number): string | null
  setView(name: View3D, ms?: number): void
  setViewNow(name: View3D): void
  clearDesign(): void
  drawLayer(src: CanvasImageSource, opt: DrawLayerOptions): boolean
  analyzeColors(src: CanvasImageSource, max?: number): ColorInfo[]
  setDragMode(mode: 'putar' | 'geser'): void
  getDragMode(): 'putar' | 'geser'
  screenshot(opts?: { scale?: number; type?: string }): string
  requestRender(): void
  dispose(): void
  setHanging(on: boolean): Promise<boolean>
  isHanging(): boolean
  hasHanging(): boolean
  setSwingMode(mode: 'putar' | 'geser'): void
  getSwingMode(): 'putar' | 'geser'
  setBackSeam(on: boolean): Promise<void>
  getBackSeam(): boolean
  setDesignVisible(on: boolean): void
  setWeaveStrength(v: number): void
  setFabricGrain(v: number): void
  setMannequinVisible(on: boolean): Promise<void>
  setMannequinParts(parts: { badan?: boolean; kepala?: boolean; tiang?: boolean }): void
  isMannequinVisible(): boolean
  /** Ganti logo label leher (5.0): URL, kanvas/gambar, atau null untuk label polos. */
  setLabelLogo(src: string | CanvasImageSource | null): Promise<boolean>
}

export function createPDH3D(container: HTMLElement, options?: PDH3DOptions): Promise<PDH3D>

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
