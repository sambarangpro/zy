// ==========================================================
// Pengaturan cahaya panggung 3D: satu tombol "Cahaya" berisi terang/gelap
// dan (khusus model berpita reflektif) cahaya malam. Hanya pratinjau —
// tidak disimpan di desain/pesanan; tingkat terang diingat per perangkat.
// ==========================================================
import { useEffect, useRef, useState } from 'react'
import { Moon, RotateCcw, Sun } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { local } from '@/lib/kv'
import { cn, isTouch } from '@/lib/utils'

const KEY = 'zy_cahaya_3d'
/** Layar HP cenderung lebih redup, jadi bawaannya sedikit lebih terang. */
export const DEFAULT_LIGHT = isTouch ? 1.25 : 1
export const LIGHT_MIN = 0.6
export const LIGHT_MAX = 2

export function useLight() {
  const [light, setLightState] = useState(() => {
    const v = local.get<number>(KEY, DEFAULT_LIGHT)
    return Number.isFinite(v) ? Math.min(LIGHT_MAX, Math.max(LIGHT_MIN, v)) : DEFAULT_LIGHT
  })
  const setLight = (v: number) => {
    setLightState(v)
    local.set(KEY, v)
  }
  return [light, setLight] as const
}

export function LightControl({
  light,
  onLight,
  night,
  onNight,
}: {
  light: number
  onLight: (v: number) => void
  /** Tanpa onNight = model tidak punya pita reflektif, pilihan cahaya malam disembunyikan. */
  night?: boolean
  onNight?: (on: boolean) => void
}) {
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const away = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false)
    }
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('pointerdown', away)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('pointerdown', away)
      document.removeEventListener('keydown', esc)
    }
  }, [open])

  const pct = Math.round(light * 100)
  return (
    <div ref={box} className="relative">
      <Button
        variant={open || night ? 'primary' : 'ghost'}
        size="icon-sm"
        title="Cahaya"
        aria-label="Cahaya"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        {night ? <Moon /> : <Sun />}
      </Button>
      {open && (
        <div role="dialog" aria-label="Pengaturan cahaya" className="absolute top-full right-0 z-40 mt-2 w-60 space-y-4 rounded-2xl border border-border bg-background/95 p-4 shadow-xl backdrop-blur">
          <label className="block">
            <span className="mb-2 flex items-center justify-between text-xs text-muted-foreground">
              Terang
              <span className="text-foreground tabular-nums">{pct}%</span>
            </span>
            <div className="flex items-center gap-2">
              <Sun className="size-3.5 shrink-0 text-muted-foreground/60" />
              <input
                type="range"
                min={LIGHT_MIN}
                max={LIGHT_MAX}
                step={0.05}
                value={light}
                onChange={(e) => onLight(Number(e.target.value))}
                className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-foreground/10 accent-foreground"
              />
              <Sun className="size-5 shrink-0 text-foreground" />
            </div>
          </label>
          <button
            type="button"
            onClick={() => onLight(DEFAULT_LIGHT)}
            disabled={Math.abs(light - DEFAULT_LIGHT) < 0.001}
            className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-muted-foreground transition-colors hover:text-foreground disabled:cursor-default disabled:opacity-40"
          >
            <RotateCcw className="size-3.5" /> Kembalikan bawaan
          </button>
          {onNight && (
            <div className="flex items-center justify-between gap-3 border-t border-border pt-3">
              <span className="text-xs">
                Cahaya malam
                <span className="block text-[0.68rem] text-muted-foreground">Lihat pantulan pita reflektif</span>
              </span>
              <button
                role="switch"
                aria-checked={!!night}
                aria-label="Cahaya malam"
                onClick={() => onNight(!night)}
                className={cn('relative h-6 w-11 shrink-0 cursor-pointer rounded-full transition-colors', night ? 'bg-foreground' : 'bg-foreground/15')}
              >
                <span className={cn('absolute top-0.5 left-0.5 size-5 rounded-full bg-background shadow transition-transform', night && 'translate-x-5')} />
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
