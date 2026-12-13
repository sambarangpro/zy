// ==========================================================
// Pratinjau titik bertaut di editor owner: gambar uji (atau lambang contoh)
// yang ditaruh di satu titik digambar ulang di titik pasangannya pada sisi
// yang sedang dibuka — memakai perhitungan yang sama dengan Studio pelanggan.
// ==========================================================
import { useEffect, useRef, useState } from 'react'
import type { GarmentRig, PrintZone, ViewSide } from '@/types'
import { loadImage } from '@/lib/assets'
import { drawOnLinkedZone, groupSource } from '@/lib/zoneLink'

/** Lambang contoh (perisai) untuk pratinjau bila owner belum memilih gambar uji. */
const SAMPLE_EMBLEM =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="14 4 72 92"><defs><linearGradient id="s" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#1e3a8a"/><stop offset=".5" stop-color="#2563eb"/><stop offset="1" stop-color="#1d4ed8"/></linearGradient><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fef08a"/><stop offset=".5" stop-color="#eab308"/><stop offset="1" stop-color="#ca8a04"/></linearGradient></defs><path d="M50 6 L84 20 L84 54 Q84 84 50 94 Q16 84 16 54 L16 20 Z" fill="url(#s)" stroke="url(#g)" stroke-width="3.5"/><polygon points="50,22 53.5,33 65,33 55.7,40 59.2,51 50,44.5 40.8,51 44.3,40 35,33 46.5,33" fill="url(#g)"/><rect x="25" y="56" width="50" height="13" rx="2.5" fill="#dc2626" stroke="#fbbf24"/><text x="50" y="65.5" text-anchor="middle" fill="#fff" font-size="6" font-weight="700" font-family="sans-serif">SABLON / BORDIR</text></svg>`,
  )

interface Props {
  zones: PrintZone[]
  side: ViewSide
  rig?: GarmentRig
  /** Gambar uji owner & titik tempat ia ditaruh. */
  testArt: { src: string; zoneId: string } | null
  /** Tampilkan lambang contoh di titik bertaut lainnya. */
  showSamples: boolean
  /** Tinggi ÷ lebar foto sisi ini. */
  aspect: number
  /** Foto sisi ini, untuk memotong gambar mengikuti siluet baju. */
  maskUrl?: string | null
}

export function LinkedZonePreview({ zones, side, rig, testArt, showSamples, aspect, maskUrl }: Props) {
  const ref = useRef<HTMLCanvasElement>(null)
  const [images, setImages] = useState<Record<string, HTMLImageElement>>({})

  const srcs = [SAMPLE_EMBLEM, ...(testArt ? [testArt.src] : [])]
  useEffect(() => {
    let alive = true
    Promise.all(srcs.map((s) => loadImage(s).then((img) => [s, img] as const).catch(() => null))).then((list) => {
      if (!alive) return
      setImages(Object.fromEntries(list.filter((x): x is readonly [string, HTMLImageElement] => !!x)))
    })
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [testArt?.src])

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

    const testZone = testArt ? zones.find((z) => z.id === testArt.zoneId) : undefined
    const groups = new Set(zones.filter((z) => z.linkId).map((z) => z.linkId!))
    const jobs: { source: PrintZone; img: HTMLImageElement }[] = []
    if (testZone && images[testArt!.src]) jobs.push({ source: testZone, img: images[testArt!.src]! })
    if (showSamples && images[SAMPLE_EMBLEM]) {
      for (const id of groups) {
        if (testZone?.linkId === id) continue
        const source = groupSource(zones, id)
        if (source) jobs.push({ source, img: images[SAMPLE_EMBLEM]! })
      }
    }

    for (const { source, img } of jobs) {
      const ratio = img.naturalHeight / img.naturalWidth || 1
      const sAspect = rig?.views[source.side]?.aspect ?? aspect
      // Lebar gambar (pecahan lebar foto) agar muat 75% kotak titik induk.
      const w = Math.min((source.width / 100) * 0.75, ((source.height / 100) * sAspect * 0.75) / ratio)
      const place = { x: (source.x + (source.anchorDx ?? 0)) / 100, y: source.y / 100 }
      const art = (px: number) => {
        const a = document.createElement('canvas')
        a.width = Math.max(1, Math.round(w * px))
        a.height = Math.max(1, Math.round(w * px * ratio))
        a.getContext('2d')!.drawImage(img, 0, 0, a.width, a.height)
        return a
      }
      if (source.side === side) {
        // Titik asal di sisi ini: hanya gambar uji yang digambar di sini (lambang contoh sudah tampil).
        if (img !== images[SAMPLE_EMBLEM] || testZone?.id === source.id) {
          const a = art(W)
          g.drawImage(a, place.x * W - a.width / 2, place.y * H - a.height / 2)
        }
        continue
      }
      for (const to of zones.filter((z) => z.side === side && z.linkId && z.linkId === source.linkId)) {
        drawOnLinkedZone(g, W, H, source, to, rig, place, art)
      }
    }
  }, [zones, side, rig, testArt, showSamples, aspect, images])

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
