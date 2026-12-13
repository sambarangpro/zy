import { useMemo, useRef, useState } from 'react'
import { ArrowRight, Shirt, Palette, PackageCheck, ShieldCheck, Scissors, Truck, Sparkles } from 'lucide-react'
import { useApp } from '@/app/store'
import { navigate } from '@/app/router'
import { Button, Chip, Eyebrow } from '@/components/ui/button'
import { CATEGORY_LABEL, type Product } from '@/lib/catalog'
import { rupiah } from '@/lib/format'
import type { GarmentType } from '@/types'
import { Rack, type RackHandle } from './Rack'

const FILTERS: { key: 'semua' | GarmentType; label: string }[] = [
  { key: 'semua', label: 'Semua' },
  { key: 'kaos', label: 'Kaos' },
  { key: 'polo', label: 'Polo' },
  { key: 'kemeja', label: 'Kemeja' },
  { key: 'pdh', label: 'PDH' },
  { key: 'jaket', label: 'Jaket' },
  { key: 'hoodie', label: 'Hoodie' },
  { key: 'rompi', label: 'Rompi' },
]

const STEPS = [
  { icon: Shirt, title: 'Pilih di rak', text: 'Geser rak dan pilih model seragam yang paling mendekati kebutuhan Anda.' },
  { icon: Palette, title: 'Desain di Studio', text: 'Ganti warna kain, pasang logo, nama, dan bendera. Harga langsung terhitung.' },
  { icon: PackageCheck, title: 'Pesan & diproduksi', text: 'Isi jumlah per ukuran, kirim lewat WhatsApp. Kami buatkan SPK dan mulai jahit.' },
]

const PROMISES = [
  { icon: ShieldCheck, title: 'Bahan original', text: 'Drill, combed, lacoste, fleece bersertifikat pabrik.' },
  { icon: Scissors, title: 'Jahitan rapi', text: 'Obras & bartack di titik rawan sobek.' },
  { icon: Sparkles, title: 'Bordir & sablon', text: 'Bordir komputer, plastisol, dan DTF.' },
  { icon: Truck, title: 'Kirim seluruh Indonesia', text: 'Minimal 12 pcs, gratis desain.' },
]

export function RackPage({ category }: { category?: string }) {
  const { catalog, design, setLastProductId, ready } = useApp()
  const valid = FILTERS.some((f) => f.key === category) ? (category as GarmentType) : 'semua'
  const [filter, setFilter] = useState<'semua' | GarmentType>(valid)
  const items = useMemo(() => (filter === 'semua' ? catalog : catalog.filter((p) => p.category === filter)), [catalog, filter])
  const available = useMemo(() => new Set(catalog.map((p) => p.category)), [catalog])

  const start = Math.floor((items.length - 1) / 2)
  const [focus, setFocus] = useState(start)
  const rack = useRef<RackHandle>(null)
  const product: Product | undefined = items[Math.min(focus, items.length - 1)]

  const colorsOf = (p: Product) => design(p).colors
  const saved = product ? design(product).updatedAt > 0 : false

  const open = (index: number) => {
    const p = items[index]
    if (!p) return
    const img = rack.current?.focusedImage()
    if (img) img.style.viewTransitionName = 'garment'
    setLastProductId(p.id)
    navigate({ name: 'studio', productId: p.id })
  }

  return (
    <div className="relative">
      <section className="mx-auto flex max-w-7xl flex-col gap-5 px-4 pt-6 sm:px-6 md:flex-row md:items-end md:justify-between md:pt-10">
        <div className="max-w-xl">
          <Eyebrow>Koleksi seragam · ZY Clothes</Eyebrow>
          <h1 className="mt-3 font-serif text-[2.6rem] leading-[0.95] tracking-[-0.01em] sm:text-6xl">
            Pilih dari rak,
            <br />
            <em className="text-foreground/55">desain sendiri.</em>
          </h1>
        </div>
        <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 md:mx-0 md:flex-wrap md:justify-end md:px-0">
          {FILTERS.filter((f) => f.key === 'semua' || available.has(f.key)).map((f) => (
            <Chip
              key={f.key}
              active={filter === f.key}
              onClick={() => {
                setFilter(f.key)
                const next = f.key === 'semua' ? catalog : catalog.filter((p) => p.category === f.key)
                setFocus(Math.floor((next.length - 1) / 2))
              }}
            >
              {f.label}
            </Chip>
          ))}
        </div>
      </section>

      <div className="relative mt-4 sm:mt-6">
        {items.length > 0 && ready ? (
          <Rack
            key={filter}
            ref={rack}
            items={items}
            colorsOf={colorsOf}
            initialIndex={Math.floor((items.length - 1) / 2)}
            onFocusChange={setFocus}
            onOpen={open}
            className="h-[clamp(340px,50dvh,600px)] animate-in fade-in duration-500 sm:h-[min(60dvh,600px)] sm:min-h-[380px]"
          />
        ) : (
          <div className="grid h-[clamp(340px,50dvh,600px)] place-items-center text-sm text-muted-foreground sm:h-[min(60dvh,600px)]">
            {ready ? (
              'Belum ada model di kategori ini.'
            ) : (
              <span className="flex w-full flex-col items-center gap-3 self-start pt-8">
                <span className="h-[5px] w-[104%] rounded-full bg-[linear-gradient(to_bottom,#bdbdbd,#fbfbfb_32%,#9a9a9a_78%,#6f6f6f)] opacity-60" />
                <span className="animate-pulse">Menata rak…</span>
              </span>
            )}
          </div>
        )}
        {/* Garis lantai */}
        <div className="mx-auto -mt-2 h-px max-w-5xl bg-gradient-to-r from-transparent via-foreground/15 to-transparent" />
      </div>

      {product && (
        <section key={product.id} className="mx-auto grid max-w-5xl gap-6 px-4 pt-6 pb-14 animate-in fade-in slide-in-from-bottom-2 duration-500 sm:px-6 md:grid-cols-[1fr_auto] md:items-end md:pt-8">
          <div className="text-center md:text-left">
            <Eyebrow>
              {CATEGORY_LABEL[product.category]} · {String(focus + 1).padStart(2, '0')} / {String(items.length).padStart(2, '0')}
            </Eyebrow>
            <h2 className="mt-2 font-serif text-4xl leading-none sm:text-5xl">{product.name}</h2>
            <p className="mx-auto mt-3 max-w-lg text-[0.95rem] leading-relaxed text-muted-foreground md:mx-0">{product.description}</p>
            <div className="mt-4 flex flex-wrap justify-center gap-1.5 md:justify-start">
              {product.details.map((d) => (
                <span key={d} className="rounded-full border border-foreground/10 px-3 py-1 text-xs text-foreground/70">
                  {d}
                </span>
              ))}
            </div>
          </div>
          <div className="flex flex-col items-center gap-3 md:items-end">
            <p className="text-sm text-muted-foreground">
              mulai <span className="font-serif text-3xl text-foreground tabular-nums">{rupiah(product.basePrice)}</span> / pcs
            </p>
            <div className="flex gap-2">
              <Button size="lg" onClick={() => open(focus)} className="group">
                {saved ? 'Lanjutkan desain' : 'Desain di Studio'}
                <ArrowRight className="transition-transform duration-300 group-hover:translate-x-1" />
              </Button>
            </div>
            {saved && <span className="text-xs text-muted-foreground">Desain Anda tersimpan otomatis</span>}
          </div>
        </section>
      )}

      <section className="border-t border-border bg-card/50">
        <div className="mx-auto grid max-w-7xl gap-10 px-4 py-14 sm:px-6 md:grid-cols-3">
          {STEPS.map((step, i) => (
            <div key={step.title} className="flex gap-4">
              <span className="font-serif text-4xl leading-none text-foreground/25 tabular-nums">0{i + 1}</span>
              <div>
                <h3 className="flex items-center gap-2 font-medium">
                  <step.icon className="size-4 text-foreground/60" /> {step.title}
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{step.text}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto grid max-w-7xl grid-cols-2 gap-x-6 gap-y-8 px-4 py-12 sm:px-6 lg:grid-cols-4">
        {PROMISES.map((p) => (
          <div key={p.title}>
            <p.icon className="size-5 text-foreground/70" strokeWidth={1.5} />
            <h4 className="mt-3 text-sm font-medium">{p.title}</h4>
            <p className="mt-1 text-sm text-muted-foreground">{p.text}</p>
          </div>
        ))}
      </section>
    </div>
  )
}
