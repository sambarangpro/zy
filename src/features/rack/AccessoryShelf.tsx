// ==========================================================
// ETALASE AKSESORI — rak papan kayu di bawah rak baju: topi berdiri di atas papan, sedangkan
// lanyard, selempang, bendera, dan lainnya tergantung di pasaknya.
// ==========================================================
import { useCallback, useId, useRef, useState, type ReactNode } from 'react'
import { GarmentDetail, type ClothingRailHeroLabels, type RailGarment, type RailSound } from '@/components/ui/product-rail-gallery'

export interface ShelfItem extends RailGarment {
  /** Foto yang bagian kosongnya sudah dibuang (trimPhotoSet). */
  image: string
}

interface Props {
  items: ShelfItem[]
  labels: ClothingRailHeroLabels
  detailAction: (item: RailGarment) => ReactNode
  onSound?: (sound: RailSound) => void
}

/** Warna kayu & pasak logamnya sama dengan ujung rak baju. */
const WOOD = { plank: 'linear-gradient(to bottom, #ecd2ab 0%, #d9b17f 35%, #c0925c 100%)', board: 'linear-gradient(to bottom, #c99d68 0%, #d3a974 100%)', peg: 'radial-gradient(circle at 35% 30%, #ffffff 0%, #d9dde1 45%, #8e949b 100%)' }
const DETAIL_RATIO = 200 / 310

export function AccessoryShelf({ items, labels, detailAction, onSound }: Props) {
  const uid = useId()
  const buttons = useRef(new Map<string, HTMLButtonElement>())
  const [openId, setOpenId] = useState<string | null>(null)
  const [lifted, setLifted] = useState(false)
  const standing = items.filter((i) => i.standing)
  const hanging = items.filter((i) => !i.standing)
  const ordered = [...standing, ...hanging]
  const openIndex = ordered.findIndex((i) => i.id === openId)
  const openItem = openIndex < 0 ? null : ordered[openIndex]

  const panOf = (id: string) => {
    const r = buttons.current.get(id)?.getBoundingClientRect()
    return r ? Math.max(-1, Math.min(1, ((r.left + r.width / 2) / window.innerWidth) * 2 - 1)) : 0
  }

  /** Kotak seukuran bingkai pop-up (200 × 310) tempat barang itu sekarang berada di rak. */
  const source = useCallback(() => {
    const button = openId ? buttons.current.get(openId) : undefined
    const r = button?.querySelector('img')?.getBoundingClientRect()
    if (!r) return null
    const h = Math.max(r.height, r.width / DETAIL_RATIO)
    const w = h * DETAIL_RATIO
    return new DOMRect(r.left + (r.width - w) / 2, button!.dataset.standing ? r.top + (r.height - h) / 2 : r.top, w, h)
  }, [openId])

  if (!items.length) return null

  const piece = (item: ShelfItem) => (
    <button
      key={item.id}
      ref={(node) => {
        if (node) buttons.current.set(item.id, node)
        else buttons.current.delete(item.id)
      }}
      type="button"
      data-standing={item.standing || undefined}
      aria-haspopup="dialog"
      onClick={() => {
        onSound?.({ type: 'take', pan: panOf(item.id) })
        setOpenId(item.id)
      }}
      className="group relative flex cursor-pointer flex-col items-center rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      {item.standing ? (
        <>
          <span className="mb-2 text-xs text-muted-foreground transition-colors group-hover:text-foreground">{item.name}</span>
          <img
            src={item.image}
            alt=""
            draggable={false}
            className={`max-h-28 max-w-40 select-none transition-transform duration-300 ease-out group-hover:-translate-y-1 motion-reduce:transition-none ${lifted && item.id === openId ? 'opacity-0' : ''}`}
          />
        </>
      ) : (
        <>
          <span
            aria-hidden="true"
            className="absolute left-1/2 top-[22px] size-4 -translate-x-1/2 rounded-full"
            style={{ background: WOOD.peg }}
          />
          <img
            src={item.image}
            alt=""
            draggable={false}
            className={`relative mt-[13px] max-h-[300px] max-w-44 origin-top select-none transition-transform duration-500 ease-out group-hover:rotate-2 motion-reduce:transition-none sm:max-h-[340px] sm:max-w-52 ${lifted && item.id === openId ? 'opacity-0' : ''}`}
          />
          <span className="mt-4 text-xs text-muted-foreground transition-colors group-hover:text-foreground">{item.name}</span>
        </>
      )}
    </button>
  )

  return (
    <section aria-labelledby={`${uid}-judul`} className="relative isolate w-full pb-16 pt-10 text-foreground sm:pb-20 sm:pt-14">
      {/* Menyambung latar rak baju di atasnya, lalu memudar */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10" style={{ background: 'linear-gradient(to bottom, color-mix(in oklab, var(--color-foreground) 5%, transparent), transparent 45%)' }} />
      <header className="px-6 text-center">
        <h2 id={`${uid}-judul`} className="text-xl font-medium tracking-tight sm:text-2xl">
          Aksesori
        </h2>
        <p className="mt-1.5 text-sm text-muted-foreground">Sentuh barangnya untuk melihat lebih dekat.</p>
      </header>
      {/* Barangnya lebih lebar dari layar: raknya digeser ke samping */}
      <div className="mt-7 overflow-x-auto overflow-y-hidden px-4 py-1">
        <div className="mx-auto w-max min-w-72 sm:min-w-[26rem]">
          {standing.length > 0 && <div className="flex items-end justify-center gap-8 px-10 sm:gap-12">{standing.map(piece)}</div>}
          <div aria-hidden="true" className="h-3.5 rounded-[4px]" style={{ background: WOOD.plank }} />
          <div className="relative min-h-11">
            <div aria-hidden="true" className="absolute inset-x-3 top-0 h-11 rounded-b-[4px]" style={{ background: WOOD.board }} />
            {hanging.length > 0 && <div className="relative flex items-start justify-center gap-8 px-10 sm:gap-12">{hanging.map(piece)}</div>}
          </div>
        </div>
      </div>

      {openItem && (
        <GarmentDetail
          uid={uid}
          item={openItem}
          index={openIndex}
          total={items.length}
          hanger="none"
          labels={labels}
          reduced={window.matchMedia('(prefers-reduced-motion: reduce)').matches}
          action={detailAction(openItem)}
          source={source}
          onLift={setLifted}
          onSound={onSound}
          onClose={() => {
            onSound?.({ type: 'hang', pan: panOf(openItem.id) })
            buttons.current.get(openItem.id)?.focus({ preventScroll: true })
            setOpenId(null)
          }}
        />
      )}
    </section>
  )
}
