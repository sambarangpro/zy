// ==========================================================
// BERANDA — logo, rak gantungan baju, lalu tombol Konsultasi. Tanpa header.
// ==========================================================
import { useEffect, useMemo, useState } from 'react'
import { ArrowRight, MessageCircle } from 'lucide-react'
import ClothingRailHero, { type GarmentKind as RailKind, type RailGarment } from '@/components/ui/product-rail-gallery'
import { hangingSleeve, modelVariant } from '@/lib/model3d'
import { useApp } from '@/app/store'
import { navigate } from '@/app/router'
import { Button } from '@/components/ui/button'
import { ZyLogo } from '@/components/brand/ZyLogo'
import { waLink } from '@/app/Shell'
import type { Product } from '@/lib/catalog'
import { rupiah, rupiahShort } from '@/lib/format'
import { assetUrl, loadImage } from '@/lib/assets'
import { fitPhotoSet } from './fitPhotos'
import { garmentSvg, svgDataUrl } from '@/features/garment-art/art-svg'

const LABELS = { front: 'Depan', back: 'Belakang', close: 'Tutup', show: 'Tampilkan' }

/** Model yang sudah punya gambar bawaan di komponen rak. */
const BUILT_IN: RailKind[] = ['tee', 'knit', 'hoodie', 'shirt', 'jacket', 'coat']

/**
 * Pop-up Koleksi: model 3D yang tergantung di gantungan kayu ZY CLOTHES dengan warna desain pelanggan
 * (seret = gantungan berputar & kain berayun). Studio tetap memakai mockup 3D biasa tanpa gantungan.
 */
function hanging3D(p: Product, colors: Record<string, string>): RailGarment['viewer3d'] {
  const sleeve = hangingSleeve(p.model3d)
  if (!p.model3d || !sleeve) return undefined
  const model = modelVariant(p.model3d, sleeve)
  // Kain (kerah–kelim) setinggi frame 360 di kotak pop-up 200:310, jadi ukurannya tidak melompat saat berganti ke 3D
  const hangerFit = model.viewer === 'pdh' ? { garmentTop: 0.113, garmentHeight: 0.676 } : { garmentTop: 0.116, garmentHeight: 0.688 }
  return async (el) => {
    const { applyColors, createViewer, turnTo } = await import('@/features/studio/render3d')
    const v = await createViewer(el, model, { hanger: 'auto', hangerFit })
    applyColors(v, model, colors)
    return { turn: (side) => turnTo(v, side === 'back' ? 'belakang' : 'depan'), dispose: () => v.dispose() }
  }
}

/** Ubah satu produk katalog menjadi baju di rak. */
async function toRailItem(p: Product, colors: Record<string, string>): Promise<RailGarment | null> {
  const base = { id: p.id, name: p.name, description: p.description, details: p.details, tag: rupiahShort(p.basePrice), viewer3d: hanging3D(p, colors) }
  // Putaran 360° dari model 3D: baju berputar sungguhan di rak & tampilan detail, gantungan kayu ikut berputar
  if (p.model3d?.spin360) return { ...base, spin: assetUrl(p.model3d.spin360) }
  if (p.source.type === 'art' && !p.rackFront) {
    const kind = p.source.kind
    // Lengan beda warna (mis. raglan) tidak bisa digambar ilustrasi rak bawaan: pakai mesin ilustrasi
    const twoTone = !!colors.sleeves && colors.sleeves.toLowerCase() !== (colors.body ?? '').toLowerCase()
    if ((BUILT_IN as string[]).includes(kind) && !twoTone) {
      return { ...base, kind: kind as RailKind, color: colors.body, trim: colors.trim }
    }
    // Polo, rompi & kaos dua warna: digambar dengan mesin ilustrasi yang sama, lalu dipasang sebagai gambar.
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
  const front = p.rackFront ?? (p.source.type === 'photo' ? p.source.mockup.frontImg : undefined)
  if (!front || !(await loadImage(front).then(() => true, () => false))) return null
  const [image, sideImage, backImage] = await fitPhotoSet([front, p.rackSide, p.rackBack])
  return { ...base, image, sideImage, backImage, hanger: p.rackFront ? 'none' : undefined }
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

  const open = (item: RailGarment) => {
    setLastProductId(item.id)
    navigate({ name: 'studio', productId: item.id })
  }

  const logo = (
    <h1>
      <ZyLogo className="flex-col gap-3" markClassName="size-10 sm:size-11" wordClassName="text-sm sm:text-base tracking-[0.42em] pl-[0.42em]" />
    </h1>
  )

  return (
    <div className="flex flex-1 flex-col">
      {items ? (
        <ClothingRailHero
          items={items}
          hanger="wood"
          autoplay
          interval={2800}
          labels={LABELS}
          brand={logo}
          caption="Geser rak, sentuh baju untuk melihatnya."
          action={
            <a href={waLink()} target="_blank" rel="noreferrer">
              <Button size="lg">
                <MessageCircle /> Konsultasi
              </Button>
            </a>
          }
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
        <div className="flex h-[560px] justify-center pt-12" aria-hidden="true">
          {logo}
        </div>
      )}
    </div>
  )
}
