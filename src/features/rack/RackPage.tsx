// ==========================================================
// BERANDA — logo, rak gantungan baju, lalu tombol Konsultasi (+ Portofolio & katalog baju yang di depan). Tanpa header.
// ==========================================================
import { useEffect, useMemo, useState } from 'react'
import { ArrowRight, BookImage, Images, MessageCircle, Volume2, VolumeX } from 'lucide-react'
import ClothingRailHero, { type GarmentKind as RailKind, type RailGarment } from '@/components/ui/product-rail-gallery'
import { useApp } from '@/app/store'
import { navigate } from '@/app/router'
import { Button } from '@/components/ui/button'
import { ZyLogo } from '@/components/brand/ZyLogo'
import { waLink } from '@/app/Shell'
import type { Product } from '@/lib/catalog'
import { rupiah } from '@/lib/format'
import { loadImage } from '@/lib/assets'
import { fitPhotoSet, trimPhotoSet } from './fitPhotos'
import { AccessoryShelf, type ShelfItem } from './AccessoryShelf'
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
  return { ...base, image, sideImage, backImage, hanger: p.rackFront ? 'none' : undefined, scale: p.rackFront ? p.rackScale : undefined }
}

/** Barang di etalase aksesori (lanyard, topi, dll.). */
async function toShelfItem(p: Product): Promise<ShelfItem | null> {
  if (!p.rackFront) return null
  const [image, backImage] = await trimPhotoSet(p.rackFront, p.rackBack, p.shelf === 'stand')
  if (!image || !(await loadImage(image).then(() => true, () => false))) return null
  return { id: p.id, name: p.name, description: p.description, details: p.details, image, backImage, standing: p.shelf === 'stand', oneSided: !backImage }
}

export function RackPage() {
  const { catalog, design, ready, setLastProductId } = useApp()
  const [items, setItems] = useState<RailGarment[] | null>(null)
  const [accessories, setAccessories] = useState<ShelfItem[]>([])
  const sound = useRackSound()
  const volume = useRackVolume()
  useEffect(armRackSound, [])

  const colorKey = catalog.map((p) => JSON.stringify(design(p).colors)).join('|')
  useEffect(() => {
    if (!ready) return
    let alive = true
    // Produk baru yang harganya belum diisi: tidak dipajang, juga saat Admin sedang masuk
    const shown = catalog.filter((p) => p.unpriced !== 'hidden')
    Promise.all(shown.filter((p) => !p.shelf).map((p) => toRailItem(p, design(p).colors)))
      .then((list) => {
        if (alive) setItems(list.filter((i): i is RailGarment => i !== null))
        // Sesudah rak bajunya tampil, supaya fotonya tidak berebut unduhan
        return Promise.all(shown.filter((p) => p.shelf).map(toShelfItem))
      })
      .then((list) => {
        if (alive) setAccessories(list.filter((i): i is ShelfItem => i !== null))
      })
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [catalog, ready, colorKey])

  const byId = useMemo(() => new Map(catalog.map((p) => [p.id, p])), [catalog])
  const orders = usePortfolio()
  const [catalogOf, setCatalogOf] = useState<Product | null>(null)

  /**
   * Tombol tambahan di bawah rak & di pop-up: "Lihat portofolio" bila ada pesanan berjenis sama (membuka halaman
   * Portofolio untuk jenis itu), dan "Lihat katalog" bila produk itu punya foto model & varian.
   */
  const moreButtons = (p: Product | undefined) => (
    <>
      {p && orders?.some((o) => o.category === p.category) && (
        <Button size="lg" variant="outline" onClick={() => navigate({ name: 'portfolio', category: p.category })}>
          <BookImage /> <span className="sm:hidden">Portofolio</span>
          <span className="hidden sm:inline">Lihat portofolio</span>
        </Button>
      )}
      {p?.catalogPhotos?.length ? (
        <Button size="lg" variant="outline" onClick={() => setCatalogOf(p)}>
          <Images /> <span className="sm:hidden">Katalog</span>
          <span className="hidden sm:inline">Lihat katalog</span>
          <span className="text-xs text-muted-foreground tabular-nums">{p.catalogPhotos.length}</span>
        </Button>
      ) : null}
    </>
  )

  const open = (item: RailGarment) => {
    setLastProductId(item.id)
    navigate({ name: 'studio', productId: item.id })
  }

  /** Tombol di pop-up satu barang, sama untuk rak baju dan etalase aksesori. */
  const detailAction = (item: RailGarment) => {
    const p = byId.get(item.id)
    if (p?.showcaseOnly)
      return (
        <>
          <a href={waLink(`Halo ZY Clothes, saya mau tanya ${p.name}.`)} target="_blank" rel="noreferrer">
            <Button size="lg">
              <MessageCircle /> Konsultasi
            </Button>
          </a>
          {moreButtons(p)}
          {p.basePrice > 0 && <span className="self-center text-xs text-muted-foreground">mulai {rupiah(p.basePrice)} / pcs</span>}
        </>
      )
    return (
      <>
        <Button size="lg" onClick={() => open(item)} className="group">
          {p && design(p).updatedAt > 0 ? 'Lanjutkan desain' : p?.model3d?.lanyard ? 'Desain lanyard ini' : 'Desain seragam ini'}
          <ArrowRight className="transition-transform duration-300 group-hover:translate-x-1" />
        </Button>
        {moreButtons(p)}
        {p && p.basePrice > 0 && <span className="self-center text-xs text-muted-foreground">mulai {rupiah(p.basePrice)} / pcs</span>}
      </>
    )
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
            // Konsultasi + portofolio/katalog baju yang sedang di depan rak, supaya pengunjung baru langsung
            // melihat hasil kerja ZY tanpa harus tahu bajunya bisa diketuk
            <div className="flex flex-wrap items-center justify-center gap-3">
              <a href={waLink()} target="_blank" rel="noreferrer">
                <Button size="lg">
                  <MessageCircle /> Konsultasi
                </Button>
              </a>
              {current && moreButtons(byId.get(current.id))}
            </div>
          )}
          detailAction={detailAction}
        />
      ) : (
        <div className="flex h-[560px] justify-center pt-12" aria-hidden="true">
          {logo}
        </div>
      )}
      {items && <AccessoryShelf items={accessories} labels={LABELS} detailAction={detailAction} onSound={playRail} />}
      {catalogOf?.catalogPhotos && <CatalogViewer name={catalogOf.name} photos={catalogOf.catalogPhotos} onClose={() => setCatalogOf(null)} />}
    </div>
  )
}
