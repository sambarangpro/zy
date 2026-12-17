// ==========================================================
// Mesin gambar 3D: lapisan desain → kanvas atlas model (kaos / PDH), dan tangkapan
// layar tiap sisi (unduhan & pratinjau pesanan) lewat penampil tersembunyi.
// Dipakai Stage3D (layar), exportSheet, dan Dasbor Admin, jadi hasilnya sama.
// ==========================================================
import type { PrintZone, ViewSide } from '@/types'
import type { Product } from '@/lib/catalog'
import type { Design, DesignLayer } from '@/lib/design'
import { assetUrl } from '@/lib/assets'
import { layerCm, seamInfo, SEAM_SIDES, SIDE_POLA, SIDE_VIEW, YOKE_KEY, type Model3DSpec, type View3D, type Viewer3D } from '@/lib/model3d'
import { loadLayerAssets, paintLayer, type LayerAssets } from './render'

export interface ViewerOptions {
  quality?: 'auto' | '2k' | '4k'
  shadows?: 'auto' | boolean
}

/** Buat penampil 3D di dalam `container` (three.js & modul model dimuat saat pertama kali dibutuhkan). */
export async function createViewer(container: HTMLElement, model: Model3DSpec, options: ViewerOptions = {}): Promise<Viewer3D> {
  const common = { baseUrl: assetUrl(model.baseUrl)!, dracoDecoderPath: assetUrl('/draco/')!, ...options }
  if (model.viewer === 'pdh') {
    const { createPDH3D } = await import('@/lib/pdh3d')
    return createPDH3D(container, common)
  }
  const { createKaos3D } = await import('@/lib/kaos3d')
  return createKaos3D(container, { ...common, info: model.info })
}

/**
 * Warna slot produk → bagian model, lalu garis jahitan badan (PDH):
 * sakelar & tinggi dari `seams`, warna bagian atas dari colors.yoke_* (kosong = ikut badan).
 */
export function applyColors(v: Viewer3D, model: Model3DSpec, colors: Record<string, string>, seams?: Design['seams']) {
  const fallback = colors.body ?? colors.base ?? '#ffffff'
  for (const [slot, parts] of Object.entries(model.parts)) {
    const hex = colors[slot] ?? model.slots.find((s) => s.key === slot)?.default ?? fallback
    for (const p of parts) v.setPartColor(p, hex)
  }
  if (!v.setSeam) return
  for (const side of SEAM_SIDES) {
    const info = seamInfo(model, side)
    if (!info) continue
    const s = seams?.[side]
    v.setSeam(side, { on: s?.on ?? info.aktif_bawaan, heightCm: s?.heightCm ?? info.turun_cm.bawaan, color: colors[YOKE_KEY[side]] ?? null })
  }
}

const nextFrame = () => new Promise<void>((r) => requestAnimationFrame(() => r()))

/** Putar kamera langsung ke satu arah (untuk tangkapan layar). */
async function viewNow(v: Viewer3D, view: View3D) {
  if (v.setViewNow) {
    v.setViewNow(view)
    return
  }
  // pdh3d.js belum punya setViewNow: animasi 1 ms selesai dalam dua frame
  v.setView(view, 1)
  for (let i = 0; i < 3; i++) await nextFrame()
}

export interface DrawDesignOptions {
  /** Masker potongan pola (kaos.maskImage): desain hanya di atas kain. */
  mask: CanvasImageSource
  /** Titik cetak yang digambar sebagai garis bantu (kosong = tidak ada). */
  zones?: PrintZone[]
  /** Lapisan terpilih diberi kotak putus-putus. */
  selectedId?: string | null
}

/** Gambar semua lapisan ke kanvas atlas (size × size piksel = sisi_cm × sisi_cm). */
export function drawDesign3D(
  ctx: CanvasRenderingContext2D,
  size: number,
  model: Model3DSpec,
  layers: DesignLayer[],
  assets: LayerAssets,
  { mask, zones = [], selectedId = null }: DrawDesignOptions,
) {
  const k = size / model.info.atlas.sisi_cm
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = 1
  ctx.globalCompositeOperation = 'source-over'
  ctx.clearRect(0, 0, size, size)

  for (const l of layers) {
    if (l.hidden) continue
    const [rx, ry, rw, rh] = model.info.pola[SIDE_POLA[l.side]].rect_cm
    const b = layerCm(model, l)
    ctx.save()
    ctx.beginPath()
    ctx.rect(rx * k, ry * k, rw * k, rh * k)
    ctx.clip()
    ctx.translate(b.cx * k, b.cy * k)
    ctx.globalAlpha = l.opacity
    paintLayer(ctx, l, b.w * k, assets)
    ctx.restore()
  }
  // Potong mengikuti potongan pola
  ctx.globalCompositeOperation = 'destination-in'
  ctx.drawImage(mask, 0, 0, size, size)
  ctx.globalCompositeOperation = 'source-over'

  // Garis bantu (hanya di layar): garis gelap tipis dengan tepi terang agar terbaca di kain apa pun
  const guide = (draw: () => void) => {
    ctx.setLineDash([0.5 * k, 0.35 * k])
    ctx.lineWidth = Math.max(2, 0.16 * k)
    ctx.strokeStyle = 'rgba(255,255,255,0.85)'
    draw()
    ctx.lineWidth = Math.max(1, 0.07 * k)
    ctx.strokeStyle = 'rgba(0,0,0,0.8)'
    draw()
    ctx.setLineDash([])
  }
  for (const z of zones) {
    const [rx, ry, rw, rh] = model.info.pola[SIDE_POLA[z.side]].rect_cm
    const x = (rx + ((z.x - z.width / 2) / 100) * rw) * k
    const y = (ry + ((z.y - z.height / 2) / 100) * rh) * k
    guide(() => ctx.strokeRect(x, y, (z.width / 100) * rw * k, (z.height / 100) * rh * k))
  }
  const sel = selectedId ? layers.find((l) => l.id === selectedId && !l.hidden) : null
  if (sel) {
    const b = layerCm(model, sel)
    ctx.save()
    ctx.translate(b.cx * k, b.cy * k)
    ctx.rotate((sel.rotation * Math.PI) / 180)
    const pad = 0.4 * k
    guide(() => ctx.strokeRect(-b.w / 2 * k - pad, -b.h / 2 * k - pad, b.w * k + pad * 2, b.h * k + pad * 2))
    ctx.restore()
  }
}

// ---------------------------------------------------------------
// Penampil tersembunyi untuk tangkapan layar (unduhan & pratinjau pesanan)
// ---------------------------------------------------------------
interface Hidden {
  box: HTMLDivElement
  kaos: Viewer3D
  model: Model3DSpec
}
let hidden: Hidden | null = null
let queue: Promise<unknown> = Promise.resolve()

async function hiddenViewer(model: Model3DSpec): Promise<Hidden> {
  if (hidden?.model === model) return hidden
  if (hidden) {
    hidden.kaos.dispose()
    hidden.box.remove()
    hidden = null
  }
  const box = document.createElement('div')
  box.style.cssText = 'position:fixed;left:-10000px;top:0;width:600px;height:760px;pointer-events:none;visibility:hidden'
  document.body.appendChild(box)
  try {
    const kaos = await createViewer(box, model, { quality: '2k', shadows: true })
    hidden = { box, kaos, model }
    return hidden
  } catch (err) {
    box.remove()
    throw err
  }
}

function decode(dataUrl: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('Tangkapan layar 3D gagal dibaca'))
    img.src = dataUrl
  })
}

/** Tangkapan tampak depan tanpa desain (sampul kartu di Dasbor Admin). Hasil: data URL PNG. */
export function render3DFront(model: Model3DSpec, colors: Record<string, string>, height: number) {
  const job = queue.then(async () => {
    const { kaos, box } = await hiddenViewer(model)
    applyColors(kaos, model, colors)
    drawDesign3D(kaos.designCtx, kaos.designCanvas.width, model, [], { images: new Map() }, { mask: kaos.maskImage })
    kaos.updateDesign()
    await viewNow(kaos, 'depan')
    const scale = height / (Math.max(1, box.clientHeight) * kaos.renderer.getPixelRatio())
    return kaos.screenshot({ scale })
  })
  queue = job.catch(() => null)
  return job
}

/** Gambar sisi-sisi produk 3D (depan & belakang selalu; lengan bila ada desainnya). */
export function render3DSides(product: Product, design: Design, height: number) {
  const job = queue.then(async () => {
    const model = product.model3d
    if (!model) throw new Error('bukan produk 3D')
    const { kaos, box } = await hiddenViewer(model)
    applyColors(kaos, model, design.colors, design.seams)
    const layers = design.layers.filter((l) => !l.hidden)
    const assets = await loadLayerAssets(layers)
    drawDesign3D(kaos.designCtx, kaos.designCanvas.width, model, layers, assets, { mask: kaos.maskImage })
    kaos.updateDesign()

    const used = new Set(layers.map((l) => l.side))
    const sides = product.sides.filter((s) => s === 'front' || s === 'back' || used.has(s))
    const scale = height / (Math.max(1, box.clientHeight) * kaos.renderer.getPixelRatio())
    const out: { side: ViewSide; canvas: HTMLCanvasElement }[] = []
    for (const side of sides) {
      await viewNow(kaos, SIDE_VIEW[side])
      const img = await decode(kaos.screenshot({ scale }))
      const c = document.createElement('canvas')
      c.width = img.naturalWidth
      c.height = img.naturalHeight
      c.getContext('2d')!.drawImage(img, 0, 0)
      out.push({ side, canvas: c })
    }
    return out
  })
  queue = job.catch(() => null)
  return job
}
