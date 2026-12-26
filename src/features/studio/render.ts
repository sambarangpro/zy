// ==========================================================
// Mesin gambar Studio — dipakai untuk layar DAN unduhan, jadi hasilnya sama.
//
// Urutan:
// 1. Kain berwarna (ilustrasi SVG, atau foto yang diwarnai ulang per bagian).
// 2. Logo/teks digambar di lapisan terpisah (efek sablon / bordir).
// 3. Lapisan dipotong mengikuti siluet baju (tidak keluar dari kain).
// 4. Lapisan dikalikan dengan peta lipatan kain → logo ikut lekuk & bayangan baju.
// Logo yang ditaruh di satu sisi ikut tampil (dibungkus ke kain) di sisi lain yang bisa melihatnya.
// ==========================================================
import type { ColorablePart, GarmentRig, ViewSide } from '@/types'
import type { Product } from '@/lib/catalog'
import { layerAspect, TEXT_BOX, textBoxMetrics, type DesignLayer, type ImageLayer, type TextLayer } from '@/lib/design'
import { drawWrapped, rigFor, wrapArea, wrapCells } from '@/lib/garmentRig'
import { garmentSvg, silhouetteSvg, svgDataUrl } from '@/features/garment-art/art-svg'
import { VB_H, VB_W } from '@/features/garment-art/art-data'
import { assetUrl, blendImage, loadImage } from '@/lib/assets'

export interface GarmentBase {
  /** Lebar & tinggi bidang (piksel kerja). */
  w: number
  h: number
  colored: HTMLCanvasElement
  /** Peta lipatan netral (abu-abu), untuk dikalikan ke logo. */
  shade: HTMLCanvasElement
  /** Siluet baju (alfa). */
  mask: HTMLCanvasElement
}

const canvas = (w: number, h: number) => {
  const c = document.createElement('canvas')
  c.width = Math.max(1, Math.round(w))
  c.height = Math.max(1, Math.round(h))
  return c
}
const ctx2d = (c: HTMLCanvasElement) => c.getContext('2d', { willReadFrequently: false })!

/** Rasio tinggi/lebar bidang gambar untuk satu sisi produk. */
export function sideImage(product: Product, side: ViewSide): string | undefined {
  if (product.source.type !== 'photo') return undefined
  const m = product.source.mockup
  return assetUrl(m[`${side}Img` as const] || m.frontImg)
}

// ---------------------------------------------------------------
// 1. Dasar kain
// ---------------------------------------------------------------
const baseCache = new Map<string, Promise<GarmentBase>>()

export function garmentBase(product: Product, side: ViewSide, colors: Record<string, string>, workHeight = 1400): Promise<GarmentBase> {
  const key = `${product.id}|${side}|${workHeight}|${JSON.stringify(colors)}`
  const hit = baseCache.get(key)
  if (hit) return hit
  const job = product.source.type === 'art' ? artBase(product, side, colors, workHeight) : photoBase(product, side, colors, workHeight)
  baseCache.set(key, job)
  job.catch(() => baseCache.delete(key))
  // Batasi ukuran cache
  if (baseCache.size > 24) baseCache.delete(baseCache.keys().next().value!)
  return job
}

async function artBase(product: Product, side: ViewSide, colors: Record<string, string>, workHeight: number): Promise<GarmentBase> {
  if (product.source.type !== 'art') throw new Error('bukan ilustrasi')
  const kind = product.source.kind
  const face = side === 'back' ? 'back' : 'front'
  const h = workHeight
  const w = Math.round((h * VB_W) / VB_H)
  const [colored, white, sil] = await Promise.all([
    loadImage(svgDataUrl(garmentSvg({ kind, face, colors: { body: colors.body ?? '#ffffff', sleeves: colors.sleeves, trim: colors.trim }, width: w, height: h }))),
    loadImage(svgDataUrl(garmentSvg({ kind, face, colors: { body: '#ffffff', sleeves: '#ffffff', trim: '#f4f4f4' }, width: w, height: h }))),
    loadImage(svgDataUrl(silhouetteSvg(kind, face, w, h))),
  ])
  const c = canvas(w, h)
  ctx2d(c).drawImage(colored, 0, 0, w, h)
  const m = canvas(w, h)
  ctx2d(m).drawImage(sil, 0, 0, w, h)
  const s = canvas(w, h)
  ctx2d(s).drawImage(white, 0, 0, w, h)
  return { w, h, colored: c, shade: normalizeShade(s), mask: m }
}

async function photoBase(product: Product, side: ViewSide, colors: Record<string, string>, workHeight: number): Promise<GarmentBase> {
  if (product.source.type !== 'photo') throw new Error('bukan foto')
  const mockup = product.source.mockup
  const src = sideImage(product, side)
  if (!src) throw new Error('foto sisi tidak ada')
  const photo = await loadImage(src)
  const k = Math.min(1, workHeight / photo.naturalHeight)
  const w = Math.round(photo.naturalWidth * k)
  const h = Math.round(photo.naturalHeight * k)

  const parts = (mockup.colorParts ?? []).filter((p) => p.side === side && p.maskImg)
  const masks = await Promise.all(parts.map((p) => loadImage(p.maskImg!).catch(() => null)))

  const out = canvas(w, h)
  const o = ctx2d(out)
  o.drawImage(photo, 0, 0, w, h)

  // Warna dasar seluruh kain (kecuali bagian yang punya warna sendiri)
  const base = colors.base ?? mockup.defaultBaseColor ?? '#ffffff'
  const tmp = canvas(w, h)
  const t = ctx2d(tmp)
  if (base.toLowerCase() !== '#ffffff') {
    t.drawImage(photo, 0, 0, w, h)
    t.globalCompositeOperation = 'source-in'
    t.fillStyle = base
    t.fillRect(0, 0, w, h)
    t.globalCompositeOperation = 'destination-out'
    masks.forEach((m) => m && t.drawImage(m, 0, 0, w, h))
    o.globalCompositeOperation = 'multiply'
    o.drawImage(tmp, 0, 0)
  }
  // Bagian-bagian (kerah, saku, dll.)
  parts.forEach((part: ColorablePart, i) => {
    const m = masks[i]
    if (!m) return
    const color = colors[part.groupId || part.name] ?? part.defaultColor ?? '#ffffff'
    if (color.toLowerCase() === '#ffffff') return
    t.globalCompositeOperation = 'source-over'
    t.clearRect(0, 0, w, h)
    t.drawImage(m, 0, 0, w, h)
    t.globalCompositeOperation = 'source-in'
    t.fillStyle = color
    t.fillRect(0, 0, w, h)
    o.globalCompositeOperation = 'multiply'
    o.drawImage(tmp, 0, 0)
  })
  o.globalCompositeOperation = 'destination-in'
  o.drawImage(photo, 0, 0, w, h)
  o.globalCompositeOperation = 'source-over'

  const mask = canvas(w, h)
  ctx2d(mask).drawImage(photo, 0, 0, w, h)
  const shade = canvas(w, h)
  ctx2d(shade).drawImage(photo, 0, 0, w, h)
  return { w, h, colored: out, shade: normalizeShade(shade), mask }
}

/** Ubah gambar jadi abu-abu & cerahkan agar kain "normal" = putih (hanya lipatan yang gelap). */
function normalizeShade(c: HTMLCanvasElement) {
  const g = c.getContext('2d', { willReadFrequently: true })!
  const img = g.getImageData(0, 0, c.width, c.height)
  const px = img.data
  const hist = new Uint32Array(256)
  let count = 0
  for (let i = 0; i < px.length; i += 4) {
    if (px[i + 3]! < 200) continue
    const l = Math.round(0.299 * px[i]! + 0.587 * px[i + 1]! + 0.114 * px[i + 2]!)
    hist[l]!++
    count++
  }
  // Persentil 85 dianggap "kain terang normal"
  let acc = 0
  let ref = 255
  for (let v = 0; v < 256; v++) {
    acc += hist[v]!
    if (acc >= count * 0.85) {
      ref = Math.max(40, v)
      break
    }
  }
  for (let i = 0; i < px.length; i += 4) {
    const l = 0.299 * px[i]! + 0.587 * px[i + 1]! + 0.114 * px[i + 2]!
    const v = Math.min(255, (l / ref) * 255)
    // Lembutkan: 75% lipatan, 25% rata
    const soft = 255 - (255 - v) * 0.75
    px[i] = px[i + 1] = px[i + 2] = soft
  }
  g.putImageData(img, 0, 0)
  return c
}

// ---------------------------------------------------------------
// 2. Lapisan desain
// ---------------------------------------------------------------
let stitchTile: HTMLCanvasElement | null = null
function stitchPattern(ctx: CanvasRenderingContext2D, scale: number) {
  if (!stitchTile) {
    stitchTile = canvas(8, 8)
    const t = ctx2d(stitchTile)
    t.strokeStyle = 'rgba(0,0,0,0.28)'
    t.lineWidth = 1.1
    for (let i = -8; i < 16; i += 3) {
      t.beginPath()
      t.moveTo(i, 0)
      t.lineTo(i + 8, 8)
      t.stroke()
    }
    t.strokeStyle = 'rgba(255,255,255,0.22)'
    t.lineWidth = 0.6
    for (let i = -7; i < 16; i += 3) {
      t.beginPath()
      t.moveTo(i, 0)
      t.lineTo(i + 8, 8)
      t.stroke()
    }
  }
  const p = ctx.createPattern(stitchTile, 'repeat')!
  p.setTransform(new DOMMatrix().scale(Math.max(0.5, scale)))
  return p
}

export function textFont(layer: TextLayer, px: number) {
  return `${layer.weight} ${px}px "${layer.font}", sans-serif`
}

/** Gambar satu teks agar lebarnya = width piksel. Mengembalikan tinggi. */
function drawText(ctx: CanvasRenderingContext2D, layer: TextLayer, width: number) {
  const lines = layer.text.split('\n')
  ctx.font = textFont(layer, 100)
  const measure = (l: string) => ctx.measureText(l).width + Math.max(0, l.length - 1) * layer.letterSpacing * 100
  const widest = Math.max(...lines.map(measure), 1)
  const B = layer.box ? textBoxMetrics(layer) : null
  const k = width / (widest + (B ? 2 * B.padX * 100 : 0))
  const size = 100 * k
  const lineH = size * 1.18
  if (B) {
    // Kotak luar papan nama: garis persegi panjang, ruang & sudutnya bisa diatur, warna sama dengan teks
    const lw = TEXT_BOX.stroke * size
    const bw = width - lw
    const bh = lines.length * lineH + 2 * B.padY * size - lw
    ctx.strokeStyle = layer.color
    ctx.lineWidth = lw
    ctx.beginPath()
    ctx.roundRect(-bw / 2, -bh / 2, bw, bh, Math.min(B.round * Math.min(bw, bh) / 2, bw / 2, bh / 2))
    ctx.stroke()
  }
  ctx.font = textFont(layer, size)
  ctx.fillStyle = layer.color
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'center'
  const spacing = layer.letterSpacing * size
  if ('letterSpacing' in ctx) (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${spacing}px`
  const total = lines.length * lineH
  lines.forEach((l, i) => ctx.fillText(l, spacing / 2, -total / 2 + lineH * (i + 0.5)))
  if ('letterSpacing' in ctx) (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = '0px'
  return total
}

/** Gambar logo siap digambar: foto asli, atau hasil campuran latar (multiply/screen). */
export type LayerImage = HTMLImageElement | HTMLCanvasElement

export interface LayerAssets {
  images: Map<string, LayerImage>
}

/** Kunci gambar lapisan di LayerAssets (gambar yang sama dengan campuran berbeda = kunci berbeda). */
export const imageKey = (l: Pick<ImageLayer, 'src' | 'blend'>) => (l.blend ? `${l.blend}:${l.src}` : l.src)

/** Muat semua gambar logo yang dipakai lapisan. */
export async function loadLayerAssets(layers: DesignLayer[], prev?: LayerAssets): Promise<LayerAssets> {
  const images = new Map(prev?.images)
  const fonts = new Set<string>()
  await Promise.all(
    layers.map(async (l) => {
      if (l.type === 'image' && !images.has(imageKey(l))) {
        try {
          // Logo ZY ada di folder situs, bukan unggahan
          const img = await loadImage(l.brand ? assetUrl(l.src)! : l.src)
          images.set(imageKey(l), (l.blend && blendImage(img, l.blend)) || img)
        } catch {
          /* gambar rusak: lewati */
        }
      }
      if (l.type === 'text') fonts.add(`${l.weight} 40px "${l.font}"`)
    }),
  )
  if (document.fonts) await Promise.all([...fonts].map((f) => document.fonts.load(f).catch(() => null)))
  return { images }
}

/** Gambar satu warna (logo ZY) dalam warna pilihannya; warna terakhir tiap gambar diingat. */
const tints = new WeakMap<LayerImage, { hex: string; canvas: HTMLCanvasElement }>()
function tinted(img: LayerImage, hex: string) {
  const old = tints.get(img)
  if (old?.hex === hex) return old.canvas
  const c = old?.canvas ?? canvas(img instanceof HTMLImageElement ? img.naturalWidth : img.width, img instanceof HTMLImageElement ? img.naturalHeight : img.height)
  const g = ctx2d(c)
  g.globalCompositeOperation = 'copy'
  g.drawImage(img, 0, 0)
  g.globalCompositeOperation = 'source-in'
  g.fillStyle = hex
  g.fillRect(0, 0, c.width, c.height)
  tints.set(img, { hex, canvas: c })
  return c
}

/** Gambar satu lapisan berpusat di (0,0) dengan lebar `width` piksel (sudah diputar & dibalik). */
export function paintLayer(ctx: CanvasRenderingContext2D, layer: DesignLayer, width: number, assets: LayerAssets) {
  ctx.save()
  ctx.rotate((layer.rotation * Math.PI) / 180)
  if (layer.flipX) ctx.scale(-1, 1)
  if (layer.type === 'image') {
    const img = assets.images.get(imageKey(layer))
    if (img) {
      const height = width * layer.aspect
      ctx.drawImage(layer.tint ? tinted(img, layer.tint) : img, -width / 2, -height / 2, width, height)
    }
  } else if (layer.type === 'text') {
    drawText(ctx, layer, width)
  }
  // Pita reflektif potongan hanya ada di PDH 3D: dirender penampil (setReflective), bukan digambar di sini
  ctx.restore()
}

function drawLayer(ctx: CanvasRenderingContext2D, layer: DesignLayer, W: number, H: number, assets: LayerAssets) {
  ctx.save()
  ctx.translate(layer.x * W, layer.y * H)
  paintLayer(ctx, layer, layer.w * W, assets)
  ctx.restore()
}

/** Lebar & tinggi kotak lapisan setelah diputar (pecahan lebar foto). */
function layerBox(layer: DesignLayer) {
  const w = layer.w
  const h = w * layerAspect(layer)
  const r = (layer.rotation * Math.PI) / 180
  return { w: Math.abs(w * Math.cos(r)) + Math.abs(h * Math.sin(r)), h: Math.abs(w * Math.sin(r)) + Math.abs(h * Math.cos(r)) }
}

/** Lapisan digambar datar di kanvas tersendiri (untuk dibungkus ke sisi lain). */
function layerArt(layer: DesignLayer, pxPerUnit: number, assets: LayerAssets) {
  const box = layerBox(layer)
  if (!(layer.w * pxPerUnit >= 1)) return null
  const c = canvas(box.w * pxPerUnit, box.h * pxPerUnit)
  const g = ctx2d(c)
  g.translate(c.width / 2, c.height / 2)
  paintLayer(g, layer, layer.w * pxPerUnit, assets)
  return c
}

/** Model badan produk foto (diukur dari foto keempat sisi; null untuk ilustrasi). */
export function productRig(product: Product): Promise<GarmentRig | null> {
  if (product.source.type !== 'photo') return Promise.resolve(null)
  const m = product.source.mockup
  const url = (s?: string) => (s ? assetUrl(s) : undefined)
  return rigFor({ front: url(m.frontImg), back: url(m.backImg), left: url(m.leftImg), right: url(m.rightImg) })
}

const SIDES: ViewSide[] = ['front', 'back', 'left', 'right']

/** Sisi mana saja yang menampilkan lapisan (langsung, atau terlihat dari samping/belakang). */
export function sidesShowing(layers: DesignLayer[], rig?: GarmentRig | null) {
  const shown = layers.filter((l) => !l.hidden)
  const sides = new Set<ViewSide>(shown.map((l) => l.side))
  if (rig) {
    for (const l of shown) {
      for (const s of SIDES) {
        if (!sides.has(s) && wrapArea(wrapCells(rig, { side: l.side, x: l.x, y: l.y, ...layerBox(l) }, s)) > 0.0002) sides.add(s)
      }
    }
  }
  return sides
}

export interface RenderOptions {
  base: GarmentBase
  layers: DesignLayer[]
  side: ViewSide
  assets: LayerAssets
  /** Lebar & tinggi kanvas tujuan (piksel). */
  width: number
  height: number
  /** Kekuatan lipatan pada logo (0–1). */
  fold?: number
  /** Saat diseret: lewati efek berat agar tetap mulus. */
  fast?: boolean
  /** Model badan: logo dari sisi lain ikut tampil bila terlihat dari sisi ini. */
  rig?: GarmentRig | null
}

let scratchA: HTMLCanvasElement | null = null
let scratchB: HTMLCanvasElement | null = null
const scratch = (which: 'a' | 'b', w: number, h: number) => {
  let c = which === 'a' ? scratchA : scratchB
  if (!c || c.width !== w || c.height !== h) {
    c = canvas(w, h)
    if (which === 'a') scratchA = c
    else scratchB = c
  }
  const g = ctx2d(c)
  g.setTransform(1, 0, 0, 1, 0, 0)
  g.globalAlpha = 1
  g.globalCompositeOperation = 'source-over'
  g.clearRect(0, 0, w, h)
  return c
}

export function renderSide(target: CanvasRenderingContext2D, { base, layers, side, assets, width: W, height: H, fold = 0.8, fast, rig }: RenderOptions) {
  target.save()
  target.setTransform(1, 0, 0, 1, 0, 0)
  target.clearRect(0, 0, W, H)
  target.drawImage(base.colored, 0, 0, W, H)

  // Lapisan sisi ini (datar) + lapisan sisi lain yang terlihat dari sini (dibungkus ke kain).
  const jobs: { layer: DesignLayer; paint: (c: CanvasRenderingContext2D) => void }[] = []
  for (const layer of layers) {
    if (layer.hidden) continue
    if (layer.side === side) {
      jobs.push({ layer, paint: (c) => drawLayer(c, layer, W, H, assets) })
      continue
    }
    const from = rig?.views[layer.side]
    const to = rig?.views[side]
    if (!rig || !from || !to) continue
    // Skala logo mengikuti skala foto sisi tujuan.
    const px = (W * to.k) / from.k
    const art = layerArt(layer, px, assets)
    if (!art) continue
    const cells = wrapCells(rig, { side: layer.side, x: layer.x, y: layer.y, w: art.width / px, h: art.height / px }, side)
    if (cells.length) jobs.push({ layer, paint: (c) => drawWrapped(c, W, H, cells, art) })
  }
  if (jobs.length) {
    const L = scratch('a', W, H)
    const l = ctx2d(L)
    for (const { layer, paint } of jobs) {
      if (layer.technique === 'bordir' && !fast) {
        // Bordir: tekstur benang + timbul (bayangan)
        const T = scratch('b', W, H)
        const t = ctx2d(T)
        t.globalAlpha = layer.opacity
        paint(t)
        t.globalAlpha = 1
        t.globalCompositeOperation = 'source-atop'
        t.fillStyle = stitchPattern(t, W / 900)
        t.fillRect(0, 0, W, H)
        l.save()
        l.shadowColor = 'rgba(0,0,0,0.45)'
        l.shadowBlur = Math.max(1, W / 500)
        l.shadowOffsetX = W / 1400
        l.shadowOffsetY = W / 900
        l.drawImage(T, 0, 0)
        l.restore()
      } else {
        l.globalAlpha = layer.opacity * (layer.technique === 'sablon' ? 0.97 : 1)
        paint(l)
        l.globalAlpha = 1
      }
    }
    // Potong mengikuti siluet baju
    l.globalCompositeOperation = 'destination-in'
    l.drawImage(base.mask, 0, 0, W, H)
    // Lipatan kain ikut tampak di atas logo
    if (fold > 0) {
      const S = scratch('b', W, H)
      const s = ctx2d(S)
      s.drawImage(base.shade, 0, 0, W, H)
      s.globalCompositeOperation = 'destination-in'
      s.drawImage(L, 0, 0)
      l.globalCompositeOperation = 'multiply'
      l.globalAlpha = fold
      l.drawImage(S, 0, 0)
      l.globalAlpha = 1
    }
    l.globalCompositeOperation = 'source-over'
    target.drawImage(L, 0, 0)
  }
  target.restore()
}

/** Gambar satu sisi ke kanvas baru (untuk unduhan / pratinjau pesanan). */
export async function renderToCanvas(product: Product, side: ViewSide, colors: Record<string, string>, layers: DesignLayer[], height: number) {
  const base = await garmentBase(product, side, colors, Math.max(height, 900))
  const assets = await loadLayerAssets(layers.filter((l) => !l.hidden))
  const rig = await productRig(product)
  const width = Math.round((height * base.w) / base.h)
  const c = canvas(width, height)
  renderSide(ctx2d(c), { base, layers, side, assets, width, height, rig })
  return c
}
