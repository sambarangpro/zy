import { useMemo, useState } from 'react'
import { ArrowUpRight, Star } from 'lucide-react'
import { PORTFOLIO_ITEMS } from '@/data/portfolio'
import { useApp } from '@/app/store'
import { navigate } from '@/app/router'
import { Chip, Eyebrow } from '@/components/ui/button'
import { CATEGORY_LABEL } from '@/lib/catalog'
import type { GarmentType, PortfolioItem } from '@/types'

export function PortfolioPage() {
  const { catalog, design, saveDesign, setLastProductId } = useApp()
  const cats = useMemo(() => [...new Set(PORTFOLIO_ITEMS.map((p) => p.category as GarmentType))], [])
  const [filter, setFilter] = useState<GarmentType | 'semua'>('semua')
  const items = filter === 'semua' ? PORTFOLIO_ITEMS : PORTFOLIO_ITEMS.filter((p) => p.category === filter)
  const totalPcs = PORTFOLIO_ITEMS.reduce((n, p) => n + p.quantity, 0)

  /** Buka Studio untuk model sejenis; warna proyek dipakai bila desain model itu masih kosong. */
  const applyStyle = (item: PortfolioItem) => {
    const product = catalog.find((p) => p.category === item.category) ?? catalog[0]
    if (!product) return
    const current = design(product)
    if (current.updatedAt === 0 && current.layers.length === 0) {
      const colors = { ...current.colors }
      const map: Record<string, string | undefined> = {
        body: item.colors.body,
        base: item.colors.body,
        sleeves: item.colors.sleeves,
        trim: item.colors.collar,
      }
      for (const slot of product.colorSlots) if (map[slot.key]) colors[slot.key] = map[slot.key]!
      saveDesign({ ...current, colors, updatedAt: Date.now() })
    }
    setLastProductId(product.id)
    navigate({ name: 'studio', productId: product.id })
  }

  return (
    <div className="mx-auto w-full max-w-7xl px-4 pt-8 pb-16 sm:px-6">
      <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
        <div>
          <Eyebrow>Portofolio</Eyebrow>
          <h1 className="mt-2 font-serif text-5xl leading-[0.95] sm:text-6xl">
            Sudah dipakai
            <br />
            <em className="text-foreground/55">{totalPcs.toLocaleString('id-ID')}+ orang.</em>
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
        {items.map((item, i) => (
          <article key={item.id} className="group mb-5 break-inside-avoid overflow-hidden rounded-[1.5rem] border border-border bg-card animate-in fade-in slide-in-from-bottom-2 duration-500" style={{ animationDelay: `${i * 60}ms`, animationFillMode: 'both' }}>
            <div className="relative overflow-hidden">
              <img
                src={item.imageUrl}
                alt={item.title}
                loading="lazy"
                className={`w-full object-cover grayscale-[35%] transition-[transform,filter] duration-700 ease-boutique group-hover:scale-[1.03] group-hover:grayscale-0 ${i % 3 === 1 ? 'aspect-[4/5]' : 'aspect-[4/3]'}`}
                onError={(e) => ((e.currentTarget.parentElement as HTMLElement).style.display = 'none')}
              />
              <span className="absolute top-3 left-3 rounded-full bg-background/90 px-2.5 py-1 text-[0.68rem] font-medium backdrop-blur">{item.quantity} pcs</span>
            </div>
            <div className="p-5">
              <p className="text-[0.68rem] tracking-[0.18em] text-muted-foreground uppercase">{item.client}</p>
              <h2 className="mt-1.5 font-serif text-2xl leading-tight">{item.title}</h2>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{item.description}</p>
              <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-border pt-4 text-xs">
                <div>
                  <dt className="text-muted-foreground">Bahan</dt>
                  <dd className="mt-0.5">{item.fabric}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Teknik</dt>
                  <dd className="mt-0.5">{item.technique}</dd>
                </div>
              </dl>
              <div className="mt-4 flex items-center justify-between">
                <span className="flex items-center gap-1.5">
                  {[item.colors.body, item.colors.collar, item.colors.accent].map((c, j) => (
                    <span key={j} className="size-4 rounded-full border border-foreground/15" style={{ background: c }} />
                  ))}
                  <span className="ml-2 flex text-foreground/70">
                    {Array.from({ length: item.rating }).map((_, j) => (
                      <Star key={j} className="size-3 fill-current" />
                    ))}
                  </span>
                </span>
                <button onClick={() => applyStyle(item)} className="inline-flex cursor-pointer items-center gap-1 text-sm font-medium underline-offset-4 hover:underline">
                  Buat yang mirip <ArrowUpRight className="size-4" />
                </button>
              </div>
            </div>
          </article>
        ))}
      </div>
    </div>
  )
}
