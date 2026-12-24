import { useEffect, useMemo, useState } from 'react'
import { ArrowUpRight, MessageCircle, Star } from 'lucide-react'
import { useApp } from '@/app/store'
import { navigate } from '@/app/router'
import { waLink } from '@/app/Shell'
import { Button, Chip, Eyebrow } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { assetUrl } from '@/lib/assets'
import { loadPortfolio } from '@/services/portfolioStorage'
import { CLOUD_LATE_EVENT } from '@/lib/cloud'
import { CATEGORY_LABEL, defaultColors, productFor, productLabel, type Product } from '@/lib/catalog'
import type { Design } from '@/lib/design'
import { designProduct, reusable, sameDesign } from '@/lib/portfolioDesign'
import { renderToCanvas } from '@/features/studio/render'
import type { GarmentType, PortfolioItem } from '@/types'

/**
 * Warna proyek → slot warna produk. Dipakai untuk gambar kartu DAN tombol
 * "Buat yang mirip", jadi yang dilihat sama dengan yang dibuka di Studio.
 */
function portfolioColors(product: Product, item: PortfolioItem): Record<string, string> {
  const c = item.colors
  const colors = defaultColors(product)
  for (const slot of product.colorSlots) {
    const label = slot.label.toLowerCase()
    let pick: string | undefined
    if (slot.key === 'body' || slot.key === 'base') pick = c.body
    else if (slot.key === 'sleeves') pick = c.sleeves ?? c.body
    else if (label.includes('kerah')) pick = c.collar
    else if (label.includes('saku')) pick = c.pocket ?? c.body
    else if (slot.key === 'trim') pick = label.includes('kancing') || label.includes('scotlite') ? c.accent : c.collar
    else pick = c.body
    // Bagian yang sudah mengikuti badan (rompi) tidak perlu diberi warna sendiri
    if (pick && !(slot.follow && pick === c.body)) colors[slot.key] = pick
  }
  return colors
}

/** Gambar seragam proyek (tanpa orang), digambar dengan mesin Studio. Disimpan agar tidak digambar ulang. */
const shots = new Map<string, Promise<string | null>>()
function garmentShot(product: Product, item: PortfolioItem) {
  const key = `${item.id}:${product.id}`
  let job = shots.get(key)
  if (!job) {
    job = renderToCanvas(product, 'front', portfolioColors(product, item), [], 760)
      .then((canvas) => new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/png')))
      .then((blob) => (blob ? URL.createObjectURL(blob) : null))
      .catch(() => null)
    shots.set(key, job)
  }
  return job
}

function useGarmentShot(product: Product | undefined, item: PortfolioItem) {
  const [src, setSrc] = useState<string | null>(null)
  useEffect(() => {
    if (item.imageUrl || !product) return
    let alive = true
    garmentShot(product, item).then((url) => alive && setSrc(url))
    return () => {
      alive = false
    }
  }, [product, item])
  return item.imageUrl ?? src
}

/** Foto dokumentasi: geser ke samping untuk foto berikutnya (titik di bawah = jumlah foto). */
function PhotoGallery({ item, tall }: { item: PortfolioItem; tall: boolean }) {
  const photos = item.photos ?? []
  const [index, setIndex] = useState(0)
  return (
    <div className={`relative bg-foreground/5 ${tall ? 'aspect-[4/5]' : 'aspect-[4/3]'}`}>
      <div
        className="no-scrollbar flex size-full snap-x snap-mandatory overflow-x-auto"
        onScroll={(e) => {
          const el = e.currentTarget
          setIndex(Math.round(el.scrollLeft / Math.max(1, el.clientWidth)))
        }}
      >
        {photos.map((src, i) => (
          <img
            key={i}
            src={assetUrl(src)}
            alt={`${item.title} — foto ${i + 1}`}
            loading="lazy"
            className="size-full shrink-0 snap-center object-cover transition-transform duration-700 ease-boutique group-hover:scale-[1.02]"
          />
        ))}
      </div>
      {item.quantity > 0 && <span className="absolute top-3 left-3 rounded-full bg-background/90 px-2.5 py-1 text-[0.68rem] font-medium backdrop-blur">{item.quantity} pcs</span>}
      {photos.length > 1 && (
        <span className="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center gap-1.5">
          {photos.map((_, i) => (
            <span key={i} className={`h-1.5 rounded-full bg-white shadow transition-all ${i === index ? 'w-4' : 'w-1.5 opacity-60'}`} />
          ))}
        </span>
      )}
    </div>
  )
}

function GarmentPicture({ product, item, tall }: { product: Product | undefined; item: PortfolioItem; tall: boolean }) {
  const src = useGarmentShot(product, item)
  return (
    <div className={`relative grid place-items-center bg-[radial-gradient(120%_90%_at_50%_0%,color-mix(in_oklab,var(--color-foreground)_6%,transparent),transparent_70%)] ${tall ? 'aspect-[4/5]' : 'aspect-[4/3]'}`}>
      {src ? (
        <img
          src={src}
          alt={item.title}
          loading="lazy"
          className="h-[86%] w-auto object-contain drop-shadow-[0_14px_18px_rgb(0_0_0/0.16)] transition-transform duration-700 ease-boutique group-hover:scale-[1.04] animate-in fade-in duration-500"
        />
      ) : (
        <span className="h-[70%] w-[46%] animate-pulse rounded-[2rem] bg-foreground/5" aria-hidden="true" />
      )}
      {item.quantity > 0 && <span className="absolute top-3 left-3 rounded-full bg-background/90 px-2.5 py-1 text-[0.68rem] font-medium backdrop-blur">{item.quantity} pcs</span>}
    </div>
  )
}

const linkClass = 'inline-flex cursor-pointer items-center gap-1 text-sm font-medium underline-offset-4 hover:underline'

/** Desain 3D pesanan ini (depan & belakang) dengan tombol untuk memakainya lagi di Studio. */
function DesignPreview({ item, product, onUse }: { item: PortfolioItem; product: Product; onUse: () => void }) {
  const label = productLabel(productFor(product, item.design!))
  return (
    <div className="mt-5 rounded-2xl bg-foreground/[0.04] p-4">
      <div className="flex h-40 items-center justify-center gap-5">
        {item.designShots?.map((src, i) => (
          <img key={i} src={assetUrl(src)} alt={`Desain 3D ${label}, tampak ${i ? 'belakang' : 'depan'}`} loading="lazy" className="h-full w-auto max-w-[47%] object-contain" />
        ))}
      </div>
      <p className="mt-3 text-center text-xs text-muted-foreground">{label}</p>
      <Button className="mt-3 w-full" onClick={onUse}>
        Gunakan desain ini <ArrowUpRight />
      </Button>
    </div>
  )
}

export function PortfolioPage() {
  const { catalog, design, designsReady, saveDesign, setLastProductId } = useApp()
  // Pesanan asli dari Dasbor Admin (file terbit; di perangkat pemilik: drafnya bila ada)
  const [all, setAll] = useState<PortfolioItem[] | null>(null)
  useEffect(() => {
    let alive = true
    const load = () => void loadPortfolio().then((r) => alive && setAll(r.items))
    load()
    window.addEventListener(CLOUD_LATE_EVENT, load)
    return () => {
      alive = false
      window.removeEventListener(CLOUD_LATE_EVENT, load)
    }
  }, [])
  const list = useMemo(() => all ?? [], [all])
  const cats = useMemo(() => [...new Set(list.map((p) => p.category as GarmentType))], [list])
  const [filter, setFilter] = useState<GarmentType | 'semua'>('semua')
  const items = filter === 'semua' ? list : list.filter((p) => p.category === filter)
  const totalPcs = list.reduce((n, p) => n + (p.quantity || 0), 0)

  /** similar = model sejenis di katalog; studio = model desain 3D pesanan ini (bila ada desainnya). */
  const cards = items.map((item) => ({ item, similar: catalog.find((p) => p.category === item.category), studio: designProduct(catalog, item) }))

  const openStudio = (product: Product) => {
    setLastProductId(product.id)
    navigate({ name: 'studio', productId: product.id })
  }

  /** Buka Studio untuk model sejenis; warna proyek dipakai bila desain model itu masih kosong. */
  const applyStyle = (item: PortfolioItem, product: Product) => {
    const current = design(product)
    if (current.updatedAt === 0 && current.layers.length === 0) {
      saveDesign({ ...current, colors: { ...current.colors, ...portfolioColors(product, item) }, updatedAt: Date.now() })
    }
    openStudio(product)
  }

  /** Desain yang menunggu jawaban: pengunjung sudah punya desain sendiri untuk model yang sama. */
  const [replacing, setReplacing] = useState<{ item: PortfolioItem; product: Product } | null>(null)
  const applyDesign = (item: PortfolioItem, product: Product) => {
    saveDesign(reusable(item.design!))
    openStudio(product)
  }
  const pickDesign = (item: PortfolioItem, product: Product) => {
    const mine = design(product)
    // Desain portofolio yang dipasang tadi dan belum diubah bukan buatannya sendiri: langsung diganti
    const fromHere = (d: Design) => sameDesign(mine, { ...reusable(d), colors: { ...defaultColors(product), ...d.colors } })
    if (mine.updatedAt === 0 || list.some((p) => p.design?.productId === product.id && fromHere(p.design))) applyDesign(item, product)
    else setReplacing({ item, product })
  }

  // Desain pengunjung harus terbaca dulu, supaya tidak tertimpa tanpa ditanya
  if (all === null || !designsReady) return <div className="flex-1" />

  if (!list.length) {
    return (
      <div className="mx-auto flex max-w-md flex-1 flex-col items-center justify-center gap-4 px-6 py-24 text-center">
        <Eyebrow>Portofolio</Eyebrow>
        <h1 className="font-display text-5xl leading-none">Segera hadir</h1>
        <p className="text-muted-foreground">Dokumentasi pesanan seragam yang sudah kami kerjakan sedang disusun. Ingin melihat contoh hasil jahitan kami lebih dulu?</p>
        <div className="flex flex-wrap justify-center gap-2">
          <a href={waLink('Halo ZY Clothes, boleh lihat contoh hasil pesanan sebelumnya?')} target="_blank" rel="noreferrer">
            <Button>
              <MessageCircle /> Minta contoh lewat WhatsApp
            </Button>
          </a>
          <Button variant="outline" onClick={() => navigate({ name: 'rack' })}>
            Lihat koleksi
          </Button>
        </div>
      </div>
    )
  }

  return (
    <div className="mx-auto w-full max-w-7xl px-4 pt-8 pb-16 sm:px-6">
      <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
        <div>
          <Eyebrow>Portofolio</Eyebrow>
          <h1 className="mt-2 font-display text-5xl leading-[0.95] sm:text-6xl">
            {totalPcs > 0 ? (
              <>
                Sudah dipakai
                <br />
                <em className="text-foreground/45 not-italic">{totalPcs.toLocaleString('id-ID')}+ orang.</em>
              </>
            ) : (
              <>
                Hasil kerja
                <br />
                <em className="text-foreground/45 not-italic">ZY Clothes.</em>
              </>
            )}
          </h1>
        </div>
        <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 md:mx-0 md:px-0">
          <Chip active={filter === 'semua'} onClick={() => setFilter('semua')}>
            Semua
          </Chip>
          {cats.map((c) => (
            <Chip key={c} active={filter === c} onClick={() => setFilter(c)}>
              {CATEGORY_LABEL[c] ?? c}
            </Chip>
          ))}
        </div>
      </div>

      <div className="mt-10 columns-1 gap-5 sm:columns-2 lg:columns-3">
        {cards.map(({ item, similar, studio }, i) => (
          <article key={item.id} className="group mb-5 break-inside-avoid overflow-hidden rounded-[1.5rem] border border-border bg-card animate-in fade-in slide-in-from-bottom-2 duration-500" style={{ animationDelay: `${i * 60}ms`, animationFillMode: 'both' }}>
            {item.photos?.length ? <PhotoGallery item={item} tall={i % 3 === 1} /> : <GarmentPicture product={similar} item={item} tall={i % 3 === 1} />}
            <div className="p-5">
              {item.client && <p className="text-[0.68rem] tracking-[0.18em] text-muted-foreground uppercase">{item.client}</p>}
              <h2 className="mt-1.5 font-display text-2xl leading-tight">{item.title}</h2>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{item.description}</p>
              {(item.fabric || item.technique) && (
                <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-border pt-4 text-xs">
                  {item.fabric && (
                    <div>
                      <dt className="text-muted-foreground">Bahan</dt>
                      <dd className="mt-0.5">{item.fabric}</dd>
                    </div>
                  )}
                  {item.technique && (
                    <div>
                      <dt className="text-muted-foreground">Teknik</dt>
                      <dd className="mt-0.5">{item.technique}</dd>
                    </div>
                  )}
                </dl>
              )}
              <div className="mt-4 flex items-center justify-between">
                <span className="flex items-center gap-1.5">
                  {[...new Set([item.colors.body, item.colors.collar, item.colors.accent])].map((c, j) => (
                    <span key={j} className="size-4 rounded-full border border-foreground/15" style={{ background: c }} />
                  ))}
                  <span className="ml-2 flex text-foreground/70">
                    {Array.from({ length: item.rating ?? 0 }).map((_, j) => (
                      <Star key={j} className="size-3 fill-current" />
                    ))}
                  </span>
                </span>
                {!studio &&
                  (similar && !similar.showcaseOnly ? (
                    <button onClick={() => applyStyle(item, similar)} className={linkClass}>
                      Buat yang mirip <ArrowUpRight className="size-4" />
                    </button>
                  ) : (
                    // Modelnya belum bisa didesain di Studio: pesan lewat WhatsApp
                    <a href={waLink(`Halo ZY Clothes, saya mau pesan yang mirip "${item.title}" di halaman Portofolio.`)} target="_blank" rel="noreferrer" className={linkClass}>
                      Pesan yang mirip <ArrowUpRight className="size-4" />
                    </a>
                  ))}
              </div>
              {studio && <DesignPreview item={item} product={studio} onUse={() => pickDesign(item, studio)} />}
            </div>
          </article>
        ))}
      </div>

      <Dialog
        open={!!replacing}
        onClose={() => setReplacing(null)}
        title="Ganti desain Anda?"
        description={`Di Studio sudah ada desain ${replacing?.product.name} buatan Anda. Desain itu akan diganti dengan desain ini.`}
        className="sm:max-w-md"
      >
        <div className="flex flex-col gap-2 p-6 sm:flex-row-reverse">
          <Button className="sm:flex-1" onClick={() => replacing && applyDesign(replacing.item, replacing.product)}>
            Ganti desain saya
          </Button>
          <Button variant="outline" className="sm:flex-1" onClick={() => setReplacing(null)}>
            Batal
          </Button>
        </div>
      </Dialog>
    </div>
  )
}
