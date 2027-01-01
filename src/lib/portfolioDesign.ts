// ==========================================================
// Desain Studio di portofolio: disalin pemilik toko ke satu pesanan (Dasbor Admin), lalu bisa dipakai lagi
// oleh pengunjung lewat tombol "Gunakan desain ini" di halaman Portofolio.
// ==========================================================
import type { PortfolioItem, ViewSide } from '@/types'
import { assetUrl } from '@/lib/assets'
import { productFor, type Product } from '@/lib/catalog'
import { fingerprint } from '@/lib/cloud'
import { fabricGroups } from '@/lib/colorGroups'
import { isBrand, isPita, upgradeDesign, type Design, type DesignLayer } from '@/lib/design'

/** Pita, bis kain, dan logo ZY bukan milik klien, itu bagian dari model bajunya. */
const ours = (l: DesignLayer) => isPita(l) || isBrand(l)
/** Ada logo atau tulisan klien? Berkas pola jersey & desain jadi lanyard juga: isinya bisa memuat logo mereka. */
export const hasMarks = (d: Design) => !!d.jersey?.pola || Object.keys(d.lanyard?.desain ?? {}).length > 0 || d.layers.some((l) => !ours(l))
export function withoutMarks(d: Design): Design {
  const pola = d.jersey?.pola
  return { ...d, layers: d.layers.filter(ours), ...(pola && { colors: pola.colors, jersey: { ...d.jersey!, pola: undefined } }), ...(d.lanyard && { lanyard: { ...d.lanyard, desain: undefined } }) }
}

/** Produk Studio untuk desain di pesanan ini; undefined = tanpa desain, atau modelnya sudah tidak ada di Studio. */
export function designProduct(catalog: Product[], item: PortfolioItem): Product | undefined {
  const p = item.design && catalog.find((x) => x.id === item.design!.productId)
  return p && !p.showcaseOnly ? p : undefined
}

/** Desain siap dibuka di Studio, seolah baru disimpan. Gambar yang tersimpan di folder situs dicari dari alamat situsnya. */
export const reusable = (d: Design): Design =>
  upgradeDesign({
    ...d,
    updatedAt: Date.now(),
    layers: d.layers.map((l) => (l.type === 'image' ? { ...l, src: assetUrl(l.src)! } : l)),
    ...(d.lanyard?.desain && { lanyard: { ...d.lanyard, desain: Object.fromEntries(Object.entries(d.lanyard.desain).map(([side, art]) => [side, { ...art, src: assetUrl(art.src) }])) } }),
  })

/** Isinya sama? Kapan disimpannya tidak dihitung. */
export const sameDesign = (a: Design, b: Design) => fingerprint({ ...a, updatedAt: 0 }) === fingerprint({ ...b, updatedAt: 0 })

/** Tiga warna kain pertama desain ini (badan dulu), untuk titik warna di kartu portofolio. */
export function designColors(product: Product, design: Design): PortfolioItem['colors'] {
  const [body = '#ffffff', collar = body, accent = collar] = fabricGroups(productFor(product, design), design).map((g) => g.hex)
  return { body, collar, sleeves: body, pocket: body, accent }
}

/** Kotak yang berisi gambar (tidak tembus pandang). */
function inkBox(c: HTMLCanvasElement) {
  const { data } = c.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, c.width, c.height)
  let x0 = c.width, y0 = c.height, x1 = -1, y1 = -1
  for (let y = 0; y < c.height; y++)
    for (let x = 0; x < c.width; x++)
      if (data[(y * c.width + x) * 4 + 3]! > 8) {
        if (x < x0) x0 = x
        if (x > x1) x1 = x
        if (y < y0) y0 = y
        y1 = y
      }
  return x1 < 0 ? { x0: 0, y0: 0, x1: c.width - 1, y1: c.height - 1 } : { x0, y0, x1, y1 }
}

/** Tampak depan lalu belakang, tanpa latar. Ruang kosongnya dibuang sama banyak, jadi ukuran bajunya tetap sebanding. */
export async function designShots(product: Product, design: Design): Promise<string[]> {
  const { renderSides } = await import('@/features/studio/exportSheet')
  const parts = await renderSides(productFor(product, design), design, 900)
  const shots = (['front', 'back'] as ViewSide[]).flatMap((side) => parts.find((p) => p.side === side)?.canvas ?? [])
  const boxes = shots.map(inkBox)
  const top = Math.min(...boxes.map((b) => b.y0))
  const height = Math.max(...boxes.map((b) => b.y1)) - top + 1
  return shots.map((shot, i) => {
    const { x0, x1 } = boxes[i]!
    const out = document.createElement('canvas')
    out.width = x1 - x0 + 1
    out.height = height
    out.getContext('2d')!.drawImage(shot, -x0, -top)
    // Safari belum bisa menulis WebP: hasilnya PNG
    return out.toDataURL('image/webp', 0.88)
  })
}
