import { cn } from '@/lib/utils'

/**
 * Logo ZY Clothes — tanda "Z" geometris + tulisan ZYCLOTHES.
 * Mengikuti warna teks (currentColor), jadi monokrom otomatis.
 */
export function ZyMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 100 100" aria-hidden="true" className={cn('size-6', className)} fill="currentColor" stroke="currentColor" strokeWidth="5" strokeLinejoin="round">
      <path d="M6,6 L45,6 L25.5,40 Z" />
      <path d="M58,6 L94,6 L42,94 L6,94 Z" />
      <path d="M55,94 L94,94 L74.5,60 Z" />
    </svg>
  )
}

export function ZyLogo({ className, markClassName, wordClassName, compact = false }: { className?: string; markClassName?: string; wordClassName?: string; compact?: boolean }) {
  return (
    <span className={cn('inline-flex items-center gap-2.5 text-foreground', className)} aria-label="ZY Clothes">
      <ZyMark className={cn('size-6', markClassName)} />
      {!compact && (
        <span className={cn('font-logo text-[1.05rem] leading-none font-light tracking-[0.16em] uppercase', wordClassName)}>Zyclothes</span>
      )}
    </span>
  )
}
