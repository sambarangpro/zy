// Alat bantu titik cetak di editor 3D Admin: penggaris cm & garis sejajar (menempel saat diseret).
import type { PrintZone, ViewSide } from '@/types'
import { polaFor, type Model3DSpec, type Place } from '@/lib/model3d'

/** Kotak pola satu sisi + titik acuan (cm di atlas): garis tengah baju & titik leher (lengan: tepi atas/bahu). */
export interface ZoneFrame {
  rx: number
  ry: number
  rw: number
  rh: number
  /** Garis tengah (x) */
  ox: number
  /** Titik leher / bahu (y) */
  oy: number
}

export function zoneFrame(model: Model3DSpec, at: ViewSide | Place): ZoneFrame {
  const p = model.info.pola[polaFor(model, at)]!
  const [rx, ry, rw, rh] = p.rect_cm
  return { rx, ry, rw, rh, ox: p.garis_tengah_x_cm ?? rx + rw / 2, oy: p.titik_leher_cm?.[1] ?? p.titik_bahu_cm?.[1] ?? ry }
}

/** Pusat & tepi titik dalam cm atlas. */
function zoneCmBox(f: ZoneFrame, z: Pick<PrintZone, 'x' | 'y' | 'width' | 'height'>) {
  const w = (z.width / 100) * f.rw
  const h = (z.height / 100) * f.rh
  const cx = f.rx + (z.x / 100) * f.rw
  const cy = f.ry + (z.y / 100) * f.rh
  return { cx, cy, w, h }
}

/** Jarak tengah titik ke garis tengah baju & ke titik leher/bahu (cm). */
export function zoneOffsetCm(model: Model3DSpec, z: PrintZone) {
  const f = zoneFrame(model, z)
  const b = zoneCmBox(f, z)
  return { dx: b.cx - f.ox, dy: b.cy - f.oy }
}

/** Letak (persen pola) dari jarak ke garis tengah & titik leher/bahu. */
export function zoneFromOffsetCm(model: Model3DSpec, z: PrintZone, dx: number, dy: number) {
  const f = zoneFrame(model, z)
  return { x: ((f.ox + dx - f.rx) / f.rw) * 100, y: ((f.oy + dy - f.ry) / f.rh) * 100 }
}

/** Garis sejajar yang dilewati titik (cm atlas, di sisi titik itu). */
export interface ZoneGuides {
  xs: number[]
  ys: number[]
}

const SNAP_CM = 0.8
const SAME_CM = 0.05
const OPPOSITE: Partial<Record<ViewSide, ViewSide>> = { left: 'right', right: 'left' }

/**
 * Letakkan titik di (x, y) persen pola; bila snap, menempel ke titik lain yang hampir sejajar:
 * tinggi sama (atas/tengah/bawah), lurus tegak, simetris terhadap garis tengah, atau tepat di garis tengah.
 * Lengan kiri & kanan saling dicocokkan (diukur dari bahu & garis tengah lengan masing-masing).
 */
export function alignZone(model: Model3DSpec, zone: PrintZone, all: PrintZone[], x: number, y: number, snap: boolean) {
  const f = zoneFrame(model, zone)
  const me = zoneCmBox(f, { ...zone, x, y })
  // Titik lain dalam cm atlas sisi ini (lengan seberang: diukur dari bahu & garis tengah lengannya)
  const others: { cx: number; mx: number; cy: number; h: number }[] = []
  for (const o of all) {
    if (o.id === zone.id) continue
    if (o.side === zone.side && o.pola === zone.pola) {
      const b = zoneCmBox(f, o)
      others.push({ cx: b.cx, mx: 2 * f.ox - b.cx, cy: b.cy, h: b.h })
    } else if (o.side === OPPOSITE[zone.side]) {
      const g = zoneFrame(model, o)
      const b = zoneCmBox(g, o)
      others.push({ cx: f.ox + (b.cx - g.ox), mx: f.ox - (b.cx - g.ox), cy: f.oy + (b.cy - g.oy), h: b.h })
    }
  }
  // Tengah titik ini bila sejajar dengan tengah / atas / bawah titik lain (urutan = prioritas garis)
  const yOptions = (o: (typeof others)[number]) => [
    { at: o.cy, line: o.cy },
    { at: o.cy - o.h / 2 + me.h / 2, line: o.cy - o.h / 2 },
    { at: o.cy + o.h / 2 - me.h / 2, line: o.cy + o.h / 2 },
  ]
  const candX = [f.ox, ...others.flatMap((o) => [o.cx, o.mx])]
  const candY = others.flatMap(yOptions).map((c) => c.at)
  let cx = me.cx
  let cy = me.cy
  if (snap) {
    const bx = nearest(candX, cx)
    if (bx !== null && Math.abs(bx - cx) < SNAP_CM) cx = bx
    const by = nearest(candY, cy)
    if (by !== null && Math.abs(by - cy) < SNAP_CM) cy = by
  }
  const xs = new Set<number>()
  const ys = new Set<number>()
  if (Math.abs(cx - f.ox) < SAME_CM) xs.add(f.ox)
  for (const o of others) {
    if (Math.abs(o.cx - cx) < SAME_CM) xs.add(round2(cx))
    // Simetris: garis titik ini, garis tengah baju, & garis titik pasangannya
    if (Math.abs(o.mx - cx) < SAME_CM && Math.abs(cx - f.ox) > SAME_CM) [cx, f.ox, o.cx].forEach((v) => xs.add(round2(v)))
    const m = yOptions(o).find((c) => Math.abs(c.at - cy) < SAME_CM)
    if (m) ys.add(round2(m.line))
  }
  const guides: ZoneGuides = { xs: [...xs], ys: [...ys] }
  return { x: ((cx - f.rx) / f.rw) * 100, y: ((cy - f.ry) / f.rh) * 100, guides }
}

const round2 = (v: number) => Math.round(v * 100) / 100
function nearest(list: number[], v: number) {
  let best: number | null = null
  for (const c of list) if (best === null || Math.abs(c - v) < Math.abs(best - v)) best = c
  return best
}

/** Gambar penggaris (cm dari garis tengah & titik leher/bahu) dan garis sejajar di kanvas desain 3D. */
export function drawZoneAids(ctx: CanvasRenderingContext2D, size: number, model: Model3DSpec, zone: PrintZone, guides: ZoneGuides) {
  const k = size / model.info.atlas.sisi_cm
  const f = zoneFrame(model, zone)
  const b = zoneCmBox(f, zone)
  ctx.save()
  ctx.setTransform(k, 0, 0, k, 0, 0)
  ctx.beginPath()
  ctx.rect(f.rx, f.ry, f.rw, f.rh)
  ctx.clip()

  // Garis sejajar: oranye dengan tepi putih
  const line = (x0: number, y0: number, x1: number, y1: number) => {
    for (const [w, c] of [
      [0.3, 'rgba(255,255,255,0.9)'],
      [0.13, '#f97316'],
    ] as const) {
      ctx.lineWidth = w
      ctx.strokeStyle = c
      ctx.beginPath()
      ctx.moveTo(x0, y0)
      ctx.lineTo(x1, y1)
      ctx.stroke()
    }
  }
  for (const x of guides.xs) line(x, f.ry, x, f.ry + f.rh)
  for (const y of guides.ys) line(f.rx, y, f.rx + f.rw, y)

  // Penggaris: pita putih bergaris cm, mendatar di atas titik & tegak di kiri titik
  const band = 1.1
  const hy = Math.max(f.ry + 0.2, b.cy - b.h / 2 - 1.6 - band)
  const vx = Math.max(f.rx + 0.2, b.cx - b.w / 2 - 1.6 - band)
  ctx.fillStyle = 'rgba(255,255,255,0.82)'
  ctx.fillRect(f.rx, hy, f.rw, band)
  ctx.fillRect(vx, f.ry, band, f.rh)
  ctx.strokeStyle = 'rgba(0,0,0,0.85)'
  ctx.fillStyle = 'rgba(0,0,0,0.9)'
  ctx.font = `600 0.62px sans-serif`
  ctx.textBaseline = 'middle'
  ctx.lineWidth = 0.06
  const label = (n: number) => String(Math.abs(Math.round(n)))
  // Mendatar: 0 di garis tengah baju
  ctx.textAlign = 'center'
  for (let d = Math.ceil(f.rx - f.ox); f.ox + d <= f.rx + f.rw; d++) {
    const x = f.ox + d
    const big = d % 5 === 0
    ctx.beginPath()
    ctx.moveTo(x, hy + band)
    ctx.lineTo(x, hy + band - (big ? 0.55 : 0.28))
    ctx.stroke()
    if (big) ctx.fillText(label(d), x, hy + 0.3)
  }
  // Tegak: 0 di titik leher (lengan: bahu)
  ctx.textAlign = 'left'
  for (let d = Math.ceil(f.ry - f.oy); f.oy + d <= f.ry + f.rh; d++) {
    const y = f.oy + d
    const big = d % 5 === 0
    ctx.beginPath()
    ctx.moveTo(vx + band, y)
    ctx.lineTo(vx + band - (big ? 0.55 : 0.28), y)
    ctx.stroke()
    if (big && d !== 0) ctx.fillText(label(d), vx + 0.05, y)
  }
  // Penanda tengah titik di kedua penggaris
  ctx.fillStyle = '#f97316'
  ctx.beginPath()
  ctx.moveTo(b.cx, hy + band)
  ctx.lineTo(b.cx - 0.4, hy + band + 0.55)
  ctx.lineTo(b.cx + 0.4, hy + band + 0.55)
  ctx.fill()
  ctx.beginPath()
  ctx.moveTo(vx + band, b.cy)
  ctx.lineTo(vx + band + 0.55, b.cy - 0.4)
  ctx.lineTo(vx + band + 0.55, b.cy + 0.4)
  ctx.fill()
  ctx.restore()
}
