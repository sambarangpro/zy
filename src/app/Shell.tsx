import { useEffect, useState, type ReactNode } from 'react'
import { Menu, MessageCircle, Ruler, X, Lock, LockOpen } from 'lucide-react'
import { ZyLogo } from '@/components/brand/ZyLogo'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { SHOP } from '@/config/shop'
import { hrefOf, navigate, type Route } from './router'
import { useApp } from './store'

export const waLink = (text = 'Halo ZY Clothes, saya mau konsultasi seragam.') =>
  `https://wa.me/${SHOP.whatsapp}?text=${encodeURIComponent(text)}`

interface ShellProps {
  route: Route
  children: ReactNode
  onOpenSizeGuide: () => void
  /** Studio memakai layar penuh: tanpa footer. */
  bare?: boolean
  /** Beranda: tanpa header, langsung rak. */
  home?: boolean
}

export function Shell({ route, children, onOpenSizeGuide, bare, home }: ShellProps) {
  const { lastProductId, catalog, admin } = useApp()
  const [menuOpen, setMenuOpen] = useState(false)
  const [scrolled, setScrolled] = useState(false)

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])
  useEffect(() => setMenuOpen(false), [route])

  const studioId = lastProductId && catalog.some((p) => p.id === lastProductId) ? lastProductId : catalog[0]?.id
  const links: { label: string; route: Route; active: boolean }[] = [
    { label: 'Koleksi', route: { name: 'rack' }, active: route.name === 'rack' },
    { label: 'Studio', route: { name: 'studio', productId: studioId }, active: route.name === 'studio' },
    { label: 'Pesanan', route: { name: 'order' }, active: route.name === 'order' },
    { label: 'Portofolio', route: { name: 'portfolio' }, active: route.name === 'portfolio' },
  ]
  if (admin) links.push({ label: 'Admin', route: { name: 'admin' }, active: route.name === 'admin' })

  const go = (e: React.MouseEvent, r: Route) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey) return
    e.preventDefault()
    navigate(r)
  }

  return (
    <div className="flex min-h-dvh flex-col">
      {!home && (
      <header
        className={cn(
          'sticky top-0 z-50 transition-[background-color,box-shadow,backdrop-filter] duration-300',
          // Studio di HP: layar penuh untuk kanvas (Studio punya tombol kembali ke Koleksi sendiri)
          bare && 'max-md:hidden',
          scrolled || bare || menuOpen ? 'bg-background/85 shadow-[0_1px_0_var(--border)] backdrop-blur-xl' : 'bg-transparent',
        )}
      >
        <div className={cn('mx-auto flex h-16 items-center gap-6 px-4 sm:px-6', bare ? 'max-w-none lg:px-6' : 'max-w-7xl')}>
          <a href={hrefOf({ name: 'rack' })} onClick={(e) => go(e, { name: 'rack' })} className="shrink-0">
            <ZyLogo markClassName="size-[1.35rem]" />
          </a>

          <nav className="mx-auto hidden items-center gap-1 md:flex" aria-label="Menu utama">
            {links.map((l) => (
              <a
                key={l.label}
                href={hrefOf(l.route)}
                onClick={(e) => go(e, l.route)}
                aria-current={l.active ? 'page' : undefined}
                className={cn(
                  'relative rounded-full px-4 py-2 text-sm transition-colors',
                  l.active ? 'text-foreground' : 'text-foreground/55 hover:text-foreground',
                )}
              >
                {l.label}
                <span
                  className={cn(
                    'absolute inset-x-4 -bottom-0.5 h-px origin-left bg-brand transition-transform duration-500 ease-boutique',
                    l.active ? 'scale-x-100' : 'scale-x-0',
                  )}
                />
              </a>
            ))}
          </nav>

          <div className="ml-auto flex items-center gap-1.5 md:ml-0">
            <Button variant="ghost" size="sm" onClick={onOpenSizeGuide} className="hidden lg:inline-flex">
              <Ruler /> Panduan ukuran
            </Button>
            <a href={waLink()} target="_blank" rel="noreferrer" className="hidden sm:block">
              <Button size="sm">
                <MessageCircle /> Konsultasi
              </Button>
            </a>
            <Button variant="ghost" size="icon" className="md:hidden" aria-label={menuOpen ? 'Tutup menu' : 'Buka menu'} onClick={() => setMenuOpen((o) => !o)}>
              {menuOpen ? <X /> : <Menu />}
            </Button>
          </div>
        </div>

        {menuOpen && (
          <nav className="border-t border-border px-4 pt-2 pb-5 animate-in slide-in-from-top-2 fade-in duration-200 md:hidden" aria-label="Menu utama">
            {links.map((l) => (
              <a
                key={l.label}
                href={hrefOf(l.route)}
                onClick={(e) => go(e, l.route)}
                className={cn('flex items-center justify-between border-b border-border/70 py-3.5 font-display text-[1.7rem] leading-none', l.active ? 'text-foreground' : 'text-foreground/60')}
              >
                {l.label}
                {l.active && <span className="size-1.5 rounded-full bg-brand" />}
              </a>
            ))}
            <div className="mt-4 flex gap-2">
              <Button variant="outline" size="md" className="flex-1" onClick={onOpenSizeGuide}>
                <Ruler /> Panduan ukuran
              </Button>
              <a href={waLink()} target="_blank" rel="noreferrer" className="flex-1">
                <Button size="md" className="w-full">
                  <MessageCircle /> WhatsApp
                </Button>
              </a>
            </div>
          </nav>
        )}
      </header>
      )}

      <main className="flex flex-1 flex-col">{children}</main>

      {!bare && (
        <footer className="mt-auto border-t border-border">
          <div className="mx-auto grid max-w-7xl gap-8 px-4 py-10 sm:px-6 md:grid-cols-[1.4fr_1fr_1fr]">
            <div className="space-y-3">
              <ZyLogo />
              <p className="max-w-sm text-sm leading-relaxed text-muted-foreground">
                Konveksi seragam kantor, sekolah, komunitas, dan instansi. Pilih model di rak, desain sendiri di Studio, kami jahitkan.
              </p>
            </div>
            <div className="space-y-1.5 text-sm">
              <p className="mb-2 text-xs tracking-[0.2em] text-muted-foreground uppercase">Workshop</p>
              <p>{SHOP.address}</p>
              <p className="text-muted-foreground">{SHOP.hours}</p>
            </div>
            <div className="space-y-1.5 text-sm">
              <p className="mb-2 text-xs tracking-[0.2em] text-muted-foreground uppercase">Kontak</p>
              <a href={waLink()} target="_blank" rel="noreferrer" className="block underline-offset-4 hover:underline">
                WhatsApp {SHOP.whatsappDisplay}
              </a>
            </div>
          </div>
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 border-t border-border/70 px-4 py-4 text-xs text-muted-foreground sm:px-6">
            <span>© {new Date().getFullYear()} ZY Clothes</span>
            <a
              href={hrefOf({ name: 'admin' })}
              onClick={(e) => go(e, { name: 'admin' })}
              className="inline-flex items-center gap-1.5 rounded-full px-2 py-1 hover:bg-foreground/5 hover:text-foreground"
            >
              {admin ? <LockOpen className="size-3.5" /> : <Lock className="size-3.5" />}
              Admin
            </a>
          </div>
        </footer>
      )}
    </div>
  )
}
