import { useEffect, useMemo, useState } from 'react'
import type { Product } from '@/lib/catalog'
import { garmentSvg, svgDataUrl, type GarmentColors } from '@/features/garment-art/art-svg'
import { loadImage } from '@/lib/assets'

/** Gambar gantung satu produk di rak (tampak depan + tampak samping). */
export interface RackVisual {
  front: string
  side: string
  /** Tinggi / lebar kotak tampak depan. */
  frontAspect: number
  /** Lebar kotak tampak samping dibanding lebar tampak depan (tinggi sama). */
  sideRatio: number
}

export const ART_ASPECT = 318 / 200

export function artRackVisual(product: Product, colors: Record<string, string>): RackVisual | null {
  if (product.source.type !== 'art') return null
  const c: GarmentColors = { body: colors.body ?? '#222', sleeves: colors.sleeves, trim: colors.trim }
  const kind = product.source.kind
  return {
    front: svgDataUrl(garmentSvg({ kind, face: 'front', colors: c, hanger: 'wood' })),
    side: svgDataUrl(garmentSvg({ kind, face: 'side', colors: c, hanger: 'wood' })),
    frontAspect: ART_ASPECT,
    sideRatio: 1,
  }
}

export function useRackVisual(product: Product, colors: Record<string, string>): RackVisual | null {
  const colorKey = JSON.stringify(colors)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const art = useMemo(() => artRackVisual(product, colors), [product, colorKey])
  const [photo, setPhoto] = useState<RackVisual | null>(null)

  useEffect(() => {
    if (product.source.type !== 'photo') return
    let alive = true
    const mockup = product.source.mockup
    const front = product.rackFront ?? mockup.frontImg
    const side = product.rackSide
    if (!front) return
    Promise.all([loadImage(front), side ? loadImage(side) : Promise.resolve(null)])
      .then(([f, s]) => {
        if (!alive) return
        const frontAspect = f.naturalHeight / f.naturalWidth
        setPhoto({
          front,
          side: side ?? front,
          frontAspect,
          sideRatio: s ? frontAspect * (s.naturalWidth / s.naturalHeight) : 0.34,
        })
      })
      .catch(() => alive && setPhoto(null))
    return () => {
      alive = false
    }
  }, [product])

  return art ?? photo
}
