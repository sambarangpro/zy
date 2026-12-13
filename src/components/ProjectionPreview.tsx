// ==========================================================
// Editor owner: gambar uji di satu titik cetak, digambar datar di sisinya dan
// ikut tampil (dibungkus ke kain) di sisi lain yang bisa melihatnya — memakai
// perhitungan yang sama dengan Studio pelanggan.
// ==========================================================
import { useEffect, useRef, useState } from 'react'
import type { GarmentRig, ViewSide } from '@/types'
import { loadImage } from '@/lib/assets'
import { drawWrapped, wrapCells } from '@/lib/garmentRig'

export interface TestArt {
  src: string
  /** Sisi & pusat titik tempat gambar uji ditaruh (pecahan 0–1). */
  side: ViewSide
  x: number
  y: number
  /** Ukuran kotak titik (pecahan lebar & tinggi foto). */
  zoneW: number
  zoneH: number
}

interface Props {
  rig: GarmentRig | null
  side: ViewSide
  test: TestArt
  /** Tinggi ÷ lebar foto sisi ini. */
  aspect: number
  /** Foto sisi ini, untuk memotong gambar mengikuti siluet baju. */
  maskUrl?: string | null
}

export function ProjectionPreview({ rig, side, test, aspect, maskUrl }: Props) {
  const ref = useRef<HTMLCanvasElement>(null)
  const [img, setImg] = useState<HTMLImageElement | null>(null)

  useEffect(() => {
    let alive = true
    loadImage(test.src)
      .then((i) => alive && setImg(i))
      .catch(() => alive && setImg(null))
    return () => {
      alive = false
    }
  }, [test.src])

  useEffect(() => {
    const c = ref.current
    if (!c) return
    const W = 900
    const H = Math.round(W * aspect)
    if (c.width !== W || c.height !== H) {
      c.width = W
      c.height = H
    }
    const g = c.getContext('2d')!
    g.clearRect(0, 0, W, H)
    if (!img) return

    const ratio = img.naturalHeight / img.naturalWidth || 1
    const from = rig?.views[test.side]
    // Lebar gambar (pecahan lebar foto asal) agar muat 75% kotak titik.
    const w = Math.min(test.zoneW * 0.75, (test.zoneH * (from?.aspect ?? aspect) * 0.75) / ratio)
    const art = (px: number) => {
      const a = document.createElement('canvas')
      a.width = Math.max(1, Math.round(w * px))
      a.height = Math.max(1, Math.round(w * px * ratio))
      a.getContext('2d')!.drawImage(img, 0, 0, a.width, a.height)
      return a
    }
    if (test.side === side) {
      const a = art(W)
      g.drawImage(a, test.x * W - a.width / 2, test.y * H - a.height / 2)
      return
    }
    const to = rig?.views[side]
    if (!rig || !from || !to) return
    const px = (W * to.k) / from.k
    const a = art(px)
    drawWrapped(g, W, H, wrapCells(rig, { side: test.side, x: test.x, y: test.y, w: a.width / px, h: a.height / px }, side), a)
  }, [rig, side, test, aspect, img])

  return (
    <canvas
      ref={ref}
      className="pointer-events-none absolute inset-0 z-28 h-full w-full"
      style={
        maskUrl
          ? {
              WebkitMaskImage: `url("${maskUrl}")`,
              maskImage: `url("${maskUrl}")`,
              WebkitMaskSize: '100% 100%',
              maskSize: '100% 100%',
              WebkitMaskRepeat: 'no-repeat',
              maskRepeat: 'no-repeat',
            }
          : undefined
      }
    />
  )
}
