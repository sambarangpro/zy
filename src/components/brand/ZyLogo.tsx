import { cn } from '@/lib/utils'

/**
 * Logo ZY Clothes — tanda "Z" geometris + tulisan ZYCLOTHES.
 * Memakai warna brand (hitam pada tema hitam putih, oranye pada tema oranye).
 */

type Pt = readonly [number, number]

/** Bentuk dasar tanda Z: segitiga kiri-atas, pita miring, segitiga kanan-bawah. */
const SHAPES: Pt[][] = [
  [[6, 6], [45, 6], [25.5, 40]],
  [[58, 6], [94, 6], [42, 94], [6, 94]],
  [[55, 94], [94, 94], [74.5, 60]],
]

/** Sudut dibuat sedikit membulat (tidak kaku): tiap sudut dipotong lalu diganti lengkungan halus. */
function roundedPath(points: Pt[], radius: number) {
  const n = points.length
  const toward = (from: Pt, to: Pt): Pt => {
    const dx = to[0] - from[0]
    const dy = to[1] - from[1]
    const len = Math.hypot(dx, dy)
    const k = Math.min(radius, len / 2) / len
    return [from[0] + dx * k, from[1] + dy * k]
  }
  const f = (v: number) => +v.toFixed(2)
  let d = ''
  points.forEach((p, i) => {
    const a = toward(p, points[(i + n - 1) % n])
    const b = toward(p, points[(i + 1) % n])
    d += `${i ? 'L' : 'M'}${f(a[0])},${f(a[1])} Q${p[0]},${p[1]} ${f(b[0])},${f(b[1])} `
  })
  return `${d}Z`
}

const ZY_MARK_PATHS = SHAPES.map((shape) => roundedPath(shape, 7))

export function ZyMark({ className, style }: { className?: string; style?: React.CSSProperties }) {
  return (
    <svg viewBox="0 0 100 100" aria-hidden="true" className={cn('size-6', className)} style={style} fill="currentColor" stroke="currentColor" strokeWidth="5" strokeLinejoin="round">
      {ZY_MARK_PATHS.map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  )
}

export function ZyLogo({ className, markClassName, wordClassName, compact = false }: { className?: string; markClassName?: string; wordClassName?: string; compact?: boolean }) {
  return (
    <span className={cn('inline-flex items-center gap-2.5 text-brand', className)} aria-label="ZY Clothes">
      <ZyMark className={cn('size-6', markClassName)} />
      {!compact && (
        <span className={cn('font-logo text-[1.05rem] leading-none font-light tracking-[0.16em] uppercase', wordClassName)}>Zyclothes</span>
      )}
    </span>
  )
}
