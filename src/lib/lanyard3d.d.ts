// Deklarasi tipe untuk lanyard3d.js 1.1 (penampil lanyard 3D: tali 2 × 90 cm, kait, stopper & kartu; three.js).
// Modulnya disalin apa adanya dari paket_3d_lanyard (bersama kait.js & unggah.js); perbaikan dikerjakan di paketnya.
// Studio memakainya lewat createLanyard() di features/studio/lanyardOps.ts, yang menyamakannya dengan penampil lain.
import type { Viewer3D } from './model3d'

export type LanyardPola = 'tali_luar' | 'tali_dalam' | 'kartu_depan' | 'kartu_belakang'
export type LanyardView = 'depan' | 'belakang' | 'samping' | 'tali' | 'kait' | 'kartu'

export interface LanyardViewer extends Pick<Viewer3D, 'renderer' | 'camera' | 'controls' | 'screenshot' | 'requestRender' | 'dispose' | 'updateDesign' | 'setPartColor'> {
  scene: unknown
  model: { getObjectByName(name: string): { material: { map: { image: HTMLCanvasElement; version: number } } } | undefined }
  setHook(id: string): void
  getHook(): string
  /** '' = tanpa stopper. */
  setStopper(id: string): void
  getStopper(): string
  clearDesign(): void
  /** x, y = titik tengah (cm di bidang desain); `ulang` = jarak antar titik tengah bila gambarnya berulang (cm). */
  drawLayer(src: CanvasImageSource, opt: { pola: LanyardPola; x?: number; y?: number; w: number; h?: number; rot?: number; ulang?: number }): void
  pick(clientX: number, clientY: number): { xCm: number; yCm: number; pola: LanyardPola | null; point: { x: number; y: number; z: number } } | null
  setView(name: LanyardView, ms?: number): void
  setViewNow(name: LanyardView): void
}

export function createLanyard3D(container: HTMLElement, options?: { shadows?: 'auto' | boolean; colors?: Partial<Record<string, string>>; hook?: string; stopper?: string }): Promise<LanyardViewer>
