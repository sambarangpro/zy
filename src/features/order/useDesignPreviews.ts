import { useEffect, useState } from 'react'
import type { NameRow } from '@/app/store'
import type { ViewSide } from '@/types'
import type { Product } from '@/lib/catalog'
import { cutsOf } from '@/lib/cuts'
import type { Design } from '@/lib/design'
import { fitOf } from '@/lib/fit'
import type { CutMap } from '@/features/studio/cutMap'
import { renderSides } from '@/features/studio/exportSheet'

export interface DesignPreview {
  side: ViewSide
  src: string
  /** Lebar ÷ tinggi gambar setelah dipangkas. */
  aspect: number
}

/**
 * Gambar tiap sisi desain untuk ringkasan pesanan, SPK & invoice: semua sisi (termasuk tampak samping),
 * tepi kosong di sekeliling baju dipangkas agar baju tampil sebesar mungkin.
 */
export function useDesignPreviews(product: Product | undefined, design: Design | undefined, height = 1100) {
  const [previews, setPreviews] = useState<DesignPreview[]>([])
  const key = design ? `${design.updatedAt}|${JSON.stringify(design.colors)}|${design.layers.length}` : ''
  useEffect(() => {
    if (!product || !design) return
    let alive = true
    renderSides(product, design, height, true)
      .then((parts) => {
        if (!alive) return
        setPreviews(
          parts.map((p) => {
            const c = trim(p.canvas)
            return { side: p.side, src: c.toDataURL('image/png'), aspect: c.width / c.height }
          }),
        )
      })
      .catch(() => alive && setPreviews([]))
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [product, key, height])
  return previews
}

/** Peta potongan warna untuk SPK: null = desainnya tanpa potongan warna (atau petanya gagal dibuat), undefined = masih disiapkan. */
export function useCutMap(product: Product, design: Design, wanted: boolean) {
  const model = product.model3d
  const needed = wanted && !!cutsOf(model, design.cuts)
  const [map, setMap] = useState<CutMap | null>()
  useEffect(() => {
    if (!needed) return
    let alive = true
    import('@/features/studio/render3d')
      .then((m) => m.render3DCutMap(model!, design))
      .catch(() => null)
      .then((m) => alive && setMap(m))
    return () => {
      alive = false
    }
  }, [needed, model, design])
  return needed ? map : null
}

/**
 * Gambar baju tiap orang yang diukur (garis ukurnya ikut), dibuat satu per satu di belakang layar.
 * Hasilnya per id: undefined = masih disiapkan, null = gambarnya gagal dibuat. Orang yang ukurannya sama berbagi gambar.
 */
export function useFitPhotos(product: Product, design: Design, people: NameRow[]) {
  const model = product.model3d
  const look = `${product.id}|${model?.sleeve ?? ''}|${design.updatedAt}`
  const wanted = people.flatMap((r) => {
    const fit = fitOf(model, r.fit, design.shirt)
    return fit ? [{ id: r.id, key: `${look}|${JSON.stringify(fit)}`, fit }] : []
  })
  const [done, setDone] = useState<Record<string, string | null>>({})
  const next = wanted.find((w) => done[w.key] === undefined)
  useEffect(() => {
    if (!next || !model) return
    let alive = true
    // Angka yang masih diketik tidak langsung digambar
    const timer = window.setTimeout(() => {
      void import('@/features/studio/render3d')
        .then((m) => m.render3DFit(model, design, next.fit))
        .then((c) => trim(c).toDataURL('image/png'))
        .catch(() => null)
        .then((src) => alive && setDone((d) => ({ ...Object.fromEntries(Object.entries(d).filter(([k]) => k.startsWith(look))), [next.key]: src })))
    }, 50)
    return () => {
      alive = false
      window.clearTimeout(timer)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [next?.key, model])
  return Object.fromEntries(wanted.map((w) => [w.id, done[w.key]])) as Record<string, string | null | undefined>
}

/** Pangkas tepi kosong (transparan atau sewarna latar di pojok), sisakan sedikit ruang. */
function trim(src: HTMLCanvasElement) {
  const { width: W, height: H } = src
  let data: Uint8ClampedArray
  try {
    data = src.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, W, H).data
  } catch {
    return src
  }
  const bg = [data[0]!, data[1]!, data[2]!, data[3]!]
  const empty = (i: number) =>
    data[i + 3]! < 12 || (Math.abs(data[i]! - bg[0]!) + Math.abs(data[i + 1]! - bg[1]!) + Math.abs(data[i + 2]! - bg[2]!) < 24 && Math.abs(data[i + 3]! - bg[3]!) < 12)
  let x0 = W, y0 = H, x1 = -1, y1 = -1
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++)
      if (!empty((y * W + x) * 4)) {
        if (x < x0) x0 = x
        if (x > x1) x1 = x
        if (y < y0) y0 = y
        if (y > y1) y1 = y
      }
  if (x1 < 0) return src
  const pad = Math.round(Math.max(x1 - x0, y1 - y0) * 0.02)
  x0 = Math.max(0, x0 - pad)
  y0 = Math.max(0, y0 - pad)
  x1 = Math.min(W - 1, x1 + pad)
  y1 = Math.min(H - 1, y1 + pad)
  const out = document.createElement('canvas')
  out.width = x1 - x0 + 1
  out.height = y1 - y0 + 1
  out.getContext('2d')!.drawImage(src, x0, y0, out.width, out.height, 0, 0, out.width, out.height)
  return out
}
