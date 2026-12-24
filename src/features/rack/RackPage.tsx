// ==========================================================
// BERANDA — logo, rak gantungan baju, lalu tombol Konsultasi (+ Lihat katalog baju yang di depan). Tanpa header.
// ==========================================================
import { useEffect, useMemo, useState } from 'react'
import { ArrowRight, Images, MessageCircle, Volume2, VolumeX } from 'lucide-react'
import ClothingRailHero, { type GarmentKind as RailKind, type RailGarment } from '@/components/ui/product-rail-gallery'
import { useApp } from '@/app/store'
import { navigate } from '@/app/router'
import { Button } from '@/components/ui/button'
import { ZyLogo } from '@/components/brand/ZyLogo'
import { waLink } from '@/app/Shell'
import { catalogPhotosByProduct, type Product } from '@/lib/catalog'
import { rupiah } from '@/lib/format'
import { loadImage } from '@/lib/assets'
import { fitPhotoSet } from './fitPhotos'
import { armRackSound, playRail, setRackSound, useRackSound, useRackVolume } from './rackSound'
import { garmentSvg, svgDataUrl } from '@/features/garment-art/art-svg'
import { usePortfolio } from '@/features/portfolio/usePortfolio'
import { CatalogViewer } from './CatalogViewer'

const LABELS = { front: 'Depan', back: 'Belakang', close: 'Tutup', show: 'Tampilkan' }

/** Model yang sudah punya gambar bawaan di komponen rak. */
const BUILT_IN: RailKind[] = ['tee', 'knit', 'hoodie', 'shirt', 'jacket', 'coat']

/** Ubah satu produk katalog menjadi baju di rak. */
async function toRailItem(p: Product, colors: Record<string, string>): Promise<RailGarment | null> {
  const base = { id: p.id, name: p.name, description: p.description, details: p.details }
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
  if (!front) return null
  // Semua sisi mulai diunduh bersamaan, tidak menunggu foto depan selesai dulu
  const fitted = fitPhotoSet([front, p.rackSide, p.rackBack])
  if (!(await loadImage(front).then(() => true, () => false))) return null
  const [image, sideImage, backImage] = await fitted
  return { ...base, image, sideImage, backImage, hanger: p.rackFront ? 'none' : undefined }
}

export function RackPage() {
  const { catalog, design, ready, setLastProductId } = useApp()
  const [items, setItems] = useState<RailGarment[] | null>(null)
  const sound = useRackSound()
  const volume = useRackVolume()
  useEffect(armRackSound, [])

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
  const orders = usePortfolio()
  const photos = useMemo(() => catalogPhotosByProduct(catalog, orders ?? []), [catalog, orders])
  const [catalogOf, setCatalogOf] = useState<Product | null>(null)

  /** Tombol "Lihat katalog" (di bawah rak & di pop-up), bila produk itu punya foto katalog atau foto pesanan. */
  const catalogButton = (p: Product | undefined) => {
    const count = p && photos.get(p.id)?.length
    return count ? (
      <Button size="lg" variant="outline" onClick={() => setCatalogOf(p)}>
        <Images /> <span className="sm:hidden">Katalog</span>
        <span className="hidden sm:inline">Lihat katalog</span>
        <span className="text-xs text-muted-foreground tabular-nums">{count}</span>
      </Button>
    ) : null
  }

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
    <div className="relative flex flex-1 flex-col">
      {volume > 0 && (
        <button
          type="button"
          onClick={() => setRackSound(!sound)}
          aria-label={sound ? 'Matikan suara rak' : 'Nyalakan suara rak'}
          title={sound ? 'Matikan suara rak' : 'Nyalakan suara rak'}
          className="absolute right-3 top-3 z-20 grid size-10 cursor-pointer place-items-center rounded-full text-muted-foreground transition-colors hover:bg-foreground/5 hover:text-foreground sm:right-5 sm:top-5 [&_svg]:size-[18px]"
        >
          {sound ? <Volume2 /> : <VolumeX />}
        </button>
      )}
      {items ? (
        <ClothingRailHero
          items={items}
          hanger="wood"
          autoplay
          interval={2800}
          labels={LABELS}
          onSound={playRail}
          brand={logo}
          caption="Geser rak, sentuh baju untuk melihatnya."
          action={(current) => (
            // Konsultasi + katalog baju yang sedang di depan rak, supaya pengunjung baru langsung
            // melihat foto model & varian tanpa harus tahu bajunya bisa diketuk
            <div className="flex items-center justify-center gap-3">
              <a href={waLink()} target="_blank" rel="noreferrer">
                <Button size="lg">
                  <MessageCircle /> Konsultasi
                </Button>
              </a>
              {current && catalogButton(byId.get(current.id))}
            </div>
          )}
          detailAction={(item) => {
            const p = byId.get(item.id)
            if (p?.showcaseOnly)
              return (
                <>
                  <a href={waLink(`Halo ZY Clothes, saya mau tanya ${p.name}.`)} target="_blank" rel="noreferrer">
                    <Button size="lg">
                      <MessageCircle /> Konsultasi
                    </Button>
                  </a>
                  {catalogButton(p)}
                  {p.basePrice > 0 && <span className="self-center text-xs text-muted-foreground">mulai {rupiah(p.basePrice)} / pcs</span>}
                </>
              )
            return (
              <>
                <Button size="lg" onClick={() => open(item)} className="group">
                  {p && design(p).updatedAt > 0 ? 'Lanjutkan desain' : 'Desain seragam ini'}
                  <ArrowRight className="transition-transform duration-300 group-hover:translate-x-1" />
                </Button>
                {catalogButton(p)}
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
      {catalogOf && <CatalogViewer name={catalogOf.name} photos={photos.get(catalogOf.id) ?? []} onClose={() => setCatalogOf(null)} />}
    </div>
  )
}
