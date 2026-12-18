// Unduh gambar desain: semua sisi dalam satu lembar PNG (untuk dikirim ke pelanggan / produksi).
import type { ViewSide } from '@/types'
import { productLabel, SIDE_LABEL, type Product } from '@/lib/catalog'
import type { Design } from '@/lib/design'
import { colorGroups } from '@/lib/colorGroups'
import { productRig, renderToCanvas, sidesShowing } from './render'

/** Gambar setiap sisi yang dipakai (sisi tanpa desain tetap disertakan bila depan/belakang). */
/** Sisi yang digambar: depan & belakang + sisi berdesain; `allSides` = semua sisi (SPK/invoice). */
export async function renderSides(product: Product, design: Design, height: number, allSides = false) {
  // Produk 3D: tangkapan layar model (three.js hanya dimuat bila perlu)
  if (product.model3d) return (await import('./render3d')).render3DSides(product, design, height, allSides)
  const used = sidesShowing(design.layers, await productRig(product))
  const sides = product.sides.filter((s) => allSides || s === 'front' || s === 'back' || used.has(s))
  const canvases = await Promise.all(sides.map((s) => renderToCanvas(product, s, design.colors, design.layers, height)))
  return sides.map((side, i) => ({ side, canvas: canvases[i]! }))
}

export async function exportDesignSheet(product: Product, design: Design) {
  const H = 1500
  const parts = await renderSides(product, design, H)
  if (document.fonts) await document.fonts.load('300 60px Outfit').catch(() => null)
  const gap = 80
  const pad = 110
  const top = 200
  const width = pad * 2 + parts.reduce((n, p) => n + p.canvas.width, 0) + gap * (parts.length - 1)
  const height = top + H + 170
  const sheet = document.createElement('canvas')
  sheet.width = width
  sheet.height = height
  const g = sheet.getContext('2d')!
  g.fillStyle = '#f6f5f1'
  g.fillRect(0, 0, width, height)
  g.fillStyle = '#141414'
  g.font = '300 34px Outfit, Inter, sans-serif'
  g.textBaseline = 'alphabetic'
  ;(g as CanvasRenderingContext2D & { letterSpacing?: string }).letterSpacing = '8px'
  g.fillText('ZYCLOTHES', pad, 110)
  ;(g as CanvasRenderingContext2D & { letterSpacing?: string }).letterSpacing = '0px'
  g.font = '300 60px Outfit, Inter, sans-serif'
  g.textAlign = 'right'
  g.fillText(productLabel(product), width - pad, 120)
  g.textAlign = 'left'

  let x = pad
  for (const { side, canvas } of parts) {
    g.drawImage(canvas, x, top)
    g.fillStyle = '#6b6b6b'
    g.font = '500 26px Inter, sans-serif'
    g.textAlign = 'center'
    g.fillText(SIDE_LABEL[side as ViewSide].toUpperCase(), x + canvas.width / 2, top + H + 70)
    g.textAlign = 'left'
    x += canvas.width + gap
  }

  // Keterangan warna
  g.font = '400 24px Inter, sans-serif'
  let cx = pad
  // Satu keterangan per warna: kode + bagian yang memakainya
  for (const grp of colorGroups(product, design)) {
    const hex = grp.hex
    g.fillStyle = hex
    g.beginPath()
    g.arc(cx + 14, height - 58, 14, 0, Math.PI * 2)
    g.fill()
    g.strokeStyle = 'rgba(0,0,0,0.2)'
    g.stroke()
    g.fillStyle = '#3a3a3a'
    const label = `${grp.code ? `${grp.code} ` : ''}${hex.toUpperCase()} · ${grp.parts.join(', ')}`
    g.fillText(label, cx + 38, height - 50)
    cx += 38 + g.measureText(label).width + 44
  }

  const blob = await new Promise<Blob | null>((r) => sheet.toBlob(r, 'image/png'))
  if (!blob) return
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `desain-${product.id}.png`
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 4000)
}
