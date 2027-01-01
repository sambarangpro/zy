import { useLayoutEffect, useRef } from 'react'
import { cn } from '@/lib/utils'

/** Latar pilihan aktif yang bergeser ke tombol ber-`data-on` di deretan yang sama (deretannya `relative`, tombolnya juga). */
export function Glide({ on, className }: { on: string; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null)
  const placed = useRef(false)
  useLayoutEffect(() => {
    const el = ref.current!
    const row = el.parentElement!
    const put = () => {
      const b = row.querySelector<HTMLElement>('[data-on=true]')
      el.style.opacity = b ? '1' : '0'
      if (!b) return
      // Pertama kali langsung di tempatnya
      if (!placed.current) el.style.transition = 'none'
      el.style.width = `${b.offsetWidth}px`
      el.style.height = `${b.offsetHeight}px`
      el.style.transform = `translate(${b.offsetLeft}px, ${b.offsetTop}px)`
      if (placed.current) return
      void el.offsetWidth
      el.style.transition = ''
      placed.current = b.offsetWidth > 0
    }
    put()
    const ro = new ResizeObserver(put)
    ro.observe(row)
    return () => ro.disconnect()
  }, [on])
  return <span ref={ref} aria-hidden className={cn('pointer-events-none absolute top-0 left-0 rounded-full bg-foreground transition-[transform,width,height,opacity] duration-300 ease-boutique', className)} />
}
