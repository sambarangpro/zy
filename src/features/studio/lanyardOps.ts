// ==========================================================
// Desain lanyard ↔ penampil 3D-nya. Penampilnya punya lembar gambar & nama bidang sendiri (tali_luar, kartu_depan, …);
// di sini disamakan dengan penampil baju: bidangnya memakai nama pola Studio, dan sisi kiri / kanan menjadi kartu depan / belakang.
// ==========================================================
import type { DesignLanyard, DesignLayer } from '@/lib/design'
import { repeatOf } from '@/lib/lanyard'
import type { LanyardPola, LanyardView, LanyardViewer } from '@/lib/lanyard3d'
import { layerCm, polaFor, type Model3DSpec, type Pola, type View3D, type Viewer3D } from '@/lib/model3d'

const SHEET: Partial<Record<Pola, LanyardPola>> = { depan: 'tali_luar', belakang: 'tali_dalam', lengan_kiri: 'kartu_depan', lengan_kanan: 'kartu_belakang' }
const PLACE = Object.fromEntries(Object.entries(SHEET).map(([pola, sheet]) => [sheet, pola])) as Record<LanyardPola, Pola>
const VIEW: Partial<Record<View3D, LanyardView>> = { belakang: 'belakang', kiri: 'kartu', kanan: 'kartu', kait: 'kait' }

/** Lembar cetak penampil: nama mesh-nya dan warna dasar yang melapisinya. */
const PAPERS = { tali: 'Tali', kartu: 'kartu_depan' } as const
type Paper = keyof typeof PAPERS
const PAPER_OF: Record<LanyardPola, Paper> = { tali_luar: 'tali', tali_dalam: 'tali', kartu_depan: 'kartu', kartu_belakang: 'kartu' }
/** Isi tiap lembar (gambar & letaknya) yang akan dicetak berikutnya. */
const contents = new WeakMap<LanyardViewer, Record<Paper, unknown[]>>()
const same = (a: unknown[] | undefined, b: unknown[]) => a?.length === b.length && b.every((v, i) => Object.is(v, a[i]))

/** Penampilnya selalu mencetak kedua lembar, dan mengirimnya ke kartu grafis itu bagian yang berat: lembar yang isinya sama tidak dikirim lagi. */
function sendChanged(k: LanyardViewer, colors: Map<string, string>) {
  const sent: Partial<Record<Paper, unknown[]>> = {}
  return (print: () => void) => {
    const maps = Object.entries(PAPERS).map(([paper, mesh]) => ({ paper: paper as Paper, map: k.model.getObjectByName(mesh)?.material.map }))
    const before = maps.map(({ map }) => map?.version ?? 0)
    print()
    maps.forEach(({ paper, map }, i) => {
      const now = [colors.get(paper === 'tali' ? 'Tali' : 'Kartu'), ...(contents.get(k)?.[paper] ?? [])]
      if (map && same(sent[paper], now)) map.version = before[i]!
      sent[paper] = now
    })
  }
}

const viewers = new WeakMap<Viewer3D, LanyardViewer>()
const own = (v: Viewer3D) => viewers.get(v)!

export async function createLanyard(container: HTMLElement, model: Model3DSpec, { kait, stopper }: DesignLanyard = model.lanyard!, shadows: 'auto' | boolean = 'auto'): Promise<Viewer3D> {
  const { createLanyard3D } = await import('@/lib/lanyard3d')
  const k = await createLanyard3D(container, { hook: kait, stopper, shadows })
  const colors = new Map<string, string>()
  const send = sendChanged(k, colors)
  const sheet = document.createElement('canvas')
  sheet.width = sheet.height = 1
  const setViewNow = (name: View3D) => {
    k.setViewNow(VIEW[name] ?? 'depan')
    if (name !== 'kanan') return
    // Kartu belakang: tampak kartu, dari seberangnya
    const { position: p } = k.camera
    const { target: t } = k.controls
    p.set(2 * t.x - p.x, p.y, 2 * t.z - p.z)
    k.controls.update()
    k.requestRender()
  }
  // Latar Studio (Backdrop) mengikuti `scene` & `model`-nya
  const v: Viewer3D & Pick<LanyardViewer, 'scene' | 'model'> = {
    info: model.info,
    scene: k.scene,
    model: k.model,
    renderer: k.renderer,
    camera: k.camera,
    controls: k.controls,
    // Gambarnya dicetak penampilnya sendiri (drawLanyard)
    designCanvas: sheet,
    designCtx: sheet.getContext('2d')!,
    maskImage: null,
    // Tiap panggilan mencetak ulang seluruh lembarnya, jadi warna yang sama dilewati
    setPartColor: (part, hex) => {
      if (!hex || colors.get(part) === hex) return
      colors.set(part, hex)
      send(() => k.setPartColor(part, hex))
    },
    updateDesign: () => send(k.updateDesign),
    pick: (x, y) => {
      const hit = k.pick(x, y)
      return hit && ({ ...hit, pola: hit.pola && PLACE[hit.pola] } as ReturnType<Viewer3D['pick']>)
    },
    setView: setViewNow,
    setViewNow,
    screenshot: k.screenshot,
    requestRender: k.requestRender,
    dispose: k.dispose,
  }
  viewers.set(v, k)
  return v
}

/** Kait & stopper desain → penampil (kosong = bawaan). */
export function applyLanyard(v: Viewer3D, model: Model3DSpec, { kait, stopper }: DesignLanyard = model.lanyard!) {
  const k = own(v)
  if (k.getHook() !== kait) k.setHook(kait)
  if (k.getStopper() !== stopper) k.setStopper(stopper)
}

/** Gambar setengah tembus pandang: penampilnya mencetak apa adanya, jadi tembusnya dilukis dulu. */
const faint = new WeakMap<object, { opacity: number; canvas: HTMLCanvasElement }>()
function faded(src: CanvasImageSource, opacity: number) {
  if (opacity >= 1) return src
  const old = faint.get(src)
  if (old?.opacity === opacity) return old.canvas
  const { width, height } = src instanceof HTMLImageElement ? { width: src.naturalWidth, height: src.naturalHeight } : (src as HTMLCanvasElement)
  const canvas = old?.canvas ?? Object.assign(document.createElement('canvas'), { width, height })
  const g = canvas.getContext('2d')!
  g.globalCompositeOperation = 'copy'
  g.globalAlpha = opacity
  g.drawImage(src, 0, 0)
  faint.set(src, { opacity, canvas })
  return canvas
}

/** Kotak putus-putus (cm) di sekeliling gambar terpilih: garis gelap dengan tepi terang. */
const frames = new Map<string, HTMLCanvasElement>()
function frame(w: number, h: number) {
  const key = `${w.toFixed(2)}x${h.toFixed(2)}`
  let c = frames.get(key)
  if (c) return c
  const px = 50
  c = Object.assign(document.createElement('canvas'), { width: Math.max(4, Math.round(w * px)), height: Math.max(4, Math.round(h * px)) })
  const g = c.getContext('2d')!
  g.setLineDash([0.3 * px, 0.2 * px])
  for (const [size, color] of [
    [0.12, 'rgba(255,255,255,0.85)'],
    [0.06, 'rgba(0,0,0,0.8)'],
  ] as const) {
    g.lineWidth = Math.max(1, size * px)
    g.strokeStyle = color
    g.strokeRect(0.07 * px, 0.07 * px, c.width - 0.14 * px, c.height - 0.14 * px)
  }
  if (frames.size > 40) frames.clear()
  frames.set(key, c)
  return c
}

/** Semua gambar desain → lembar cetak penampil; tampil sesudah updateDesign(). */
export function drawLanyard(v: Viewer3D, model: Model3DSpec, layers: DesignLayer[], source: (l: DesignLayer) => CanvasImageSource | null, selectedId: string | null) {
  const k = own(v)
  const content: Record<Paper, unknown[]> = { tali: [], kartu: [] }
  contents.set(k, content)
  const draw = (src: CanvasImageSource, opt: Parameters<LanyardViewer['drawLayer']>[1], opacity = 1) => {
    k.drawLayer(src, opt)
    content[PAPER_OF[opt.pola]].push(src, opacity, ...Object.values(opt))
  }
  k.clearDesign()
  for (const l of layers) {
    const src = l.hidden ? null : source(l)
    if (!src) continue
    const b = layerCm(model, l)
    draw(faded(src, l.opacity), { pola: SHEET[polaFor(model, l)]!, x: b.cx, y: b.cy, w: b.w, h: b.h, rot: l.rotation, ulang: repeatOf(model, l) }, l.opacity)
  }
  const sel = layers.find((l) => l.id === selectedId && !l.hidden)
  if (!sel) return
  const b = layerCm(model, sel)
  const [w, h] = [b.w + 0.3, b.h + 0.3]
  draw(frame(w, h), { pola: SHEET[polaFor(model, sel)]!, x: b.cx, y: b.cy, w, h, rot: sel.rotation, ulang: repeatOf(model, sel) })
}
