import { useEffect, useState } from 'react'
import type { ViewSide } from '@/types'
import type { Product } from '@/lib/catalog'
import type { Design } from '@/lib/design'
import { renderSides } from '@/features/studio/exportSheet'

/** Gambar kecil tiap sisi desain (untuk ringkasan pesanan & SPK). */
export function useDesignPreviews(product: Product | undefined, design: Design | undefined, height = 480) {
  const [previews, setPreviews] = useState<{ side: ViewSide; src: string }[]>([])
  const key = design ? `${design.updatedAt}|${JSON.stringify(design.colors)}|${design.layers.length}` : ''
  useEffect(() => {
    if (!product || !design) return
    let alive = true
    renderSides(product, design, height)
      .then((parts) => {
        if (alive) setPreviews(parts.map((p) => ({ side: p.side, src: p.canvas.toDataURL('image/png') })))
      })
      .catch(() => alive && setPreviews([]))
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [product, key, height])
  return previews
}
