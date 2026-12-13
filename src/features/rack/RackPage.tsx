// ==========================================================
// BERANDA — langsung rak gantungan baju (tanpa judul panjang di atasnya).
// ==========================================================
import { useEffect, useMemo, useState } from 'react'
import { ArrowRight, Award, ShieldCheck, Truck } from 'lucide-react'
import ClothingRailHero, { type GarmentKind as RailKind, type RailGarment } from '@/components/ui/product-rail-gallery'
import { useApp } from '@/app/store'
import { navigate } from '@/app/router'
import { Button } from '@/components/ui/button'
import type { Product } from '@/lib/catalog'
import { rupiah, rupiahShort } from '@/lib/format'
import { loadImage } from '@/lib/assets'
import { garmentSvg, svgDataUrl } from '@/features/garment-art/art-svg'

const LABELS = { front: 'Depan', back: 'Belakang', close: 'Tutup', show: 'Tampilkan' }

const PROMISES = [
  { icon: Award, title: 'Bahan original', text: 'Drill, combed, dan lacoste dari pabrik resmi.' },
  { icon: ShieldCheck, title: 'Garansi jahitan', text: 'Perbaikan gratis bila ada cacat produksi.' },
  { icon: Truck, title: 'Kirim seluruh Indonesia', text: 'Kargo hemat untuk pesanan lusinan.' },
]

/** Model yang sudah punya gambar bawaan di komponen rak. */
const BUILT_IN: RailKind[] = ['tee', 'knit', 'hoodie', 'shirt', 'jacket', 'coat']

// ----------------------------------------------------------
// Foto gantung dari admin diseragamkan ke kanvas 200 × 310 yang sama,
// supaya baju tidak berubah ukuran saat berputar dari samping ke depan.
// ----------------------------------------------------------
const RAIL_RATIO = 200 / 310
const MAX_FIT_H = 960
const fittedCache = new Map<string, Promise<(string | undefined)[]>>()

function fitPhotoSet(srcs: (string | undefined)[]) {
  const key = srcs.map((s) => (s ? `${s.length}:${s.slice(0, 64)}:${s.slice(-64)}` : '')).join('|')
  const cached = fittedCache.get(key)
  if (cached) return cached
  const job = (async () => {
    try {
      const imgs = await Promise.all(srcs.map((s) => (s ? loadImage(s) : Promise.resolve(null))))
      const real = imgs.filter((i): i is HTMLImageElement => !!i)
      if (!real.length) return srcs
      const w = Math.max(...real.map((i) => i.naturalWidth))
      const h = Math.max(...real.map((i) => i.naturalHeight), w / RAIL_RATIO)
      const canvasW = h * RAIL_RATIO
      const k = Math.min(1, MAX_FIT_H / h)
      return await Promise.all(
        imgs.map(async (img, idx) => {
          if (!img) return srcs[idx]
          const canvas = document.createElement('canvas')
          canvas.width = Math.round(canvasW * k)
          canvas.height = Math.round(h * k)
          const ctx = canvas.getContext('2d')
          if (!ctx) return srcs[idx]
          ctx.imageSmoothingQuality = 'high'
          const dw = img.naturalWidth * k
          const dh = img.naturalHeight * k
          ctx.drawImage(img, (canvas.width - dw) / 2, 0, dw, dh)
          const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/png'))
          return blob ? URL.createObjectURL(blob) : srcs[idx]
        }),
      )
    } catch {
      return srcs
    }
  })()
  fittedCache.set(key, job)
  return job
}

/** Ubah satu produk katalog menjadi baju di rak. */
async function toRailItem(p: Product, colors: Record<string, string>): Promise<RailGarment | null> {
  const base = { id: p.id, name: p.name, description: p.description, details: p.details, tag: rupiahShort(p.basePrice) }
  if (p.source.type === 'art') {
    const kind = p.source.kind
    if ((BUILT_IN as string[]).includes(kind)) {
      return { ...base, kind: kind as RailKind, color: colors.body, trim: colors.trim }
    }
    // Polo & rompi: digambar dengan mesin ilustrasi yang sama, lalu dipasang sebagai gambar.
    const c = { body: colors.body ?? '#222222', sleeves: colors.sleeves, trim: colors.trim }
    return {
      ...base,
      image: svgDataUrl(garmentSvg({ kind, face: 'front', colors: c })),
      backImage: svgDataUrl(garmentSvg({ kind, face: 'back', colors: c })),
      sideImage: svgDataUrl(garmentSvg({ kind, face: 'side', colors: c })),
      color: colors.body,
    }
  }
  // Foto asli dari Dasbor Admin (sudah termasuk gantungannya)
  const front = p.rackFront ?? p.source.mockup.frontImg
  if (!front || !(await loadImage(front).then(() => true, () => false))) return null
  const [image, sideImage] = await fitPhotoSet([front, p.rackSide])
  return { ...base, image, sideImage, hanger: p.rackFront ? 'none' : undefined }
}

export function RackPage() {
  const { catalog, design, ready, setLastProductId } = useApp()
  const [items, setItems] = useState<RailGarment[] | null>(null)

  const colorKey = catalog.map((p) => JSON.stringify(design(p).colors)).join('|')
  useEffect(() => {
    if (!ready) return
    let alive = true
    Promise.all(catalog.map((p) => toRailItem(p, design(p).colors))).then((list) => {
      if (alive) setItems(list.filter((i): i is RailGarment => i !== null))
    })
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [catalog, ready, colorKey])

  const byId = useMemo(() => new Map(catalog.map((p) => [p.id, p])), [catalog])
  const startingPrice = Math.min(...catalog.map((p) => p.basePrice))

  const open = (item: RailGarment) => {
    setLastProductId(item.id)
    navigate({ name: 'studio', productId: item.id })
  }

  return (
    <div className="flex flex-1 flex-col">
      <div className="flex min-h-[calc(100svh-4rem)] flex-col justify-center py-4">
        {items ? (
          <ClothingRailHero
            items={items}
            hanger="wood"
            autoplay
            interval={2800}
            labels={LABELS}
            caption="Geser rak, sentuh baju untuk melihatnya."
            detailAction={(item) => {
              const p = byId.get(item.id)
              return (
                <>
                  <Button size="lg" onClick={() => open(item)} className="group">
                    {p && design(p).updatedAt > 0 ? 'Lanjutkan desain' : 'Desain seragam ini'}
                    <ArrowRight className="transition-transform duration-300 group-hover:translate-x-1" />
                  </Button>
                  {p && <span className="self-center text-xs text-muted-foreground">mulai {rupiah(p.basePrice)} / pcs</span>}
                </>
              )
            }}
          />
        ) : (
          <div className="h-[420px]" aria-hidden="true" />
        )}
      </div>

      <section className="mx-auto grid w-full max-w-6xl gap-6 border-t border-border px-4 py-8 sm:grid-cols-3 sm:px-8">
        {PROMISES.map(({ icon: Icon, title, text }) => (
          <div key={title} className="flex items-start gap-3">
            <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
            <div>
              <p className="text-[13px] font-medium">{title}</p>
              <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{text}</p>
            </div>
          </div>
        ))}
        {Number.isFinite(startingPrice) && (
          <p className="text-xs text-muted-foreground sm:col-span-3">Harga mulai {rupiah(startingPrice)} / pcs · diskon bertingkat untuk pesanan lusinan.</p>
        )}
      </section>
    </div>
  )
}
