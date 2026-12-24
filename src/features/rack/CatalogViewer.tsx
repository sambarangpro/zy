// ==========================================================
// Katalog produk (dari rak & pop-upnya → "Lihat katalog"): foto model & varian dari editor produk,
// lalu foto pesanan asli berjenis sama dari Portofolio (Dasbor Admin). Geser untuk foto berikutnya.
// ==========================================================
import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ChevronLeft, ChevronRight, MessageCircle, X } from 'lucide-react'
import type { CatalogPhoto } from '@/types'
import { Button } from '@/components/ui/button'
import { waLink } from '@/app/Shell'
import { cn } from '@/lib/utils'

export function CatalogViewer({ name, photos, onClose }: { name: string; photos: CatalogPhoto[]; onClose: () => void }) {
  const [index, setIndex] = useState(0)
  const strip = useRef<HTMLDivElement>(null)
  const closeBtn = useRef<HTMLButtonElement>(null)
  const photo = photos[index]

  const go = useCallback(
    (i: number) => {
      const el = strip.current
      const next = Math.max(0, Math.min(photos.length - 1, i))
      el?.scrollTo({ left: next * el.clientWidth, behavior: 'smooth' })
      setIndex(next)
    },
    [photos.length],
  )

  // Tombol keyboard ditangani di sini saja, supaya Esc tidak ikut menutup pop-up rak di belakangnya.
  useEffect(() => {
    closeBtn.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      e.stopPropagation()
      if (e.key === 'Escape') {
        e.preventDefault()
        onClose()
      } else if (e.key === 'ArrowLeft') go(index - 1)
      else if (e.key === 'ArrowRight') go(index + 1)
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [go, index, onClose])

  const ask = photo?.caption ? `Halo ZY Clothes, saya mau tanya ${name} (${photo.caption}).` : `Halo ZY Clothes, saya mau tanya ${name}, model di katalog foto ke-${index + 1}.`

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Katalog ${name}`}
      className="fixed inset-0 z-[60] flex flex-col bg-background text-foreground animate-in fade-in duration-300"
      onKeyDown={(e) => e.stopPropagation()}
    >
      <div className="flex items-center justify-between gap-3 px-5 pt-4 pb-2">
        <div className="min-w-0">
          <p className="text-[11px] tracking-[0.2em] text-muted-foreground uppercase">Katalog</p>
          <h3 className="truncate text-lg font-medium tracking-tight">{name}</h3>
        </div>
        <button
          ref={closeBtn}
          type="button"
          onClick={onClose}
          className="inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-full px-3 py-1.5 text-xs font-medium text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
        >
          Kembali <X className="size-3.5" />
        </button>
      </div>

      <div className="relative min-h-0 flex-1">
        <div
          ref={strip}
          className="no-scrollbar flex size-full snap-x snap-mandatory overflow-x-auto"
          onScroll={(e) => {
            const el = e.currentTarget
            const i = Math.round(el.scrollLeft / Math.max(1, el.clientWidth))
            if (i !== index) setIndex(i)
          }}
        >
          {photos.map((p, i) => (
            <div key={i} className="grid size-full shrink-0 snap-center place-items-center px-4 py-2">
              <img src={p.src} alt={p.caption || `${name} — model ${i + 1}`} loading={i < 2 ? 'eager' : 'lazy'} className="max-h-full max-w-full rounded-2xl object-contain" />
            </div>
          ))}
        </div>
        {photos.length > 1 && (
          <>
            <NavBtn label="Foto sebelumnya" side="left" disabled={index === 0} onClick={() => go(index - 1)}>
              <ChevronLeft />
            </NavBtn>
            <NavBtn label="Foto berikutnya" side="right" disabled={index === photos.length - 1} onClick={() => go(index + 1)}>
              <ChevronRight />
            </NavBtn>
          </>
        )}
      </div>

      <div className="mx-auto flex w-full max-w-3xl flex-col items-center gap-3 px-5 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))] text-center">
        <p className="min-h-5 text-sm">
          <span className="mr-2 tabular-nums text-xs text-muted-foreground">
            {index + 1} / {photos.length}
          </span>
          {photo?.caption}
        </p>
        {photos.length > 1 && (
          <div className="no-scrollbar flex max-w-full gap-2 overflow-x-auto px-1 py-1">
            {photos.map((p, i) => (
              <button
                key={i}
                type="button"
                aria-label={`Foto ${i + 1}${p.caption ? `: ${p.caption}` : ''}`}
                onClick={() => go(i)}
                className={cn('size-14 shrink-0 cursor-pointer overflow-hidden rounded-xl border-2 bg-foreground/5 transition-[border-color,opacity]', i === index ? 'border-foreground' : 'border-transparent opacity-60 hover:opacity-100')}
              >
                <img src={p.src} alt="" loading="lazy" className="size-full object-cover" />
              </button>
            ))}
          </div>
        )}
        <a href={waLink(ask)} target="_blank" rel="noreferrer">
          <Button size="lg">
            <MessageCircle /> Tanya model ini
          </Button>
        </a>
      </div>
    </div>,
    document.body,
  )
}

function NavBtn({ label, side, disabled, onClick, children }: { label: string; side: 'left' | 'right'; disabled: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      disabled={disabled}
      className={cn(
        'absolute top-1/2 hidden size-11 -translate-y-1/2 cursor-pointer place-items-center rounded-full border border-border bg-background/90 shadow-sm backdrop-blur transition-opacity hover:bg-background disabled:pointer-events-none disabled:opacity-0 sm:grid [&_svg]:size-5',
        side === 'left' ? 'left-4' : 'right-4',
      )}
    >
      {children}
    </button>
  )
}
