// ==========================================================
// Rak gantungan butik.
// Baju tergantung menyamping & berdesakan seperti di toko; baju yang dipilih
// "ditarik keluar" ke tengah dan berputar menghadap depan. Rak bisa digeser
// (seret / tombol / panah keyboard), baju berayun mengikuti gerakan rak.
// ==========================================================
import { forwardRef, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import type { Product } from '@/lib/catalog'
import { rupiahShort } from '@/lib/format'
import { cn } from '@/lib/utils'
import { useRackVisual } from './useRackVisual'

export interface RackHandle {
  go: (index: number) => void
  /** Elemen gambar depan baju yang sedang dipilih (untuk animasi pindah ke Studio). */
  focusedImage: () => HTMLImageElement | null
}

interface RackProps {
  items: Product[]
  colorsOf: (p: Product) => Record<string, string>
  initialIndex: number
  onFocusChange: (index: number) => void
  onOpen: (index: number) => void
  className?: string
}

const RAIL_Y = 34
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
const hash = (i: number) => {
  const s = Math.sin(i * 127.1 + 311.7) * 43758.5453
  return s - Math.floor(s)
}

interface Swing {
  angle: number
  vel: number
}

export const Rack = forwardRef<RackHandle, RackProps>(function Rack({ items, colorsOf, initialIndex, onFocusChange, onOpen, className }, ref) {
  const stage = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ w: 0, h: 0 })
  const n = items.length

  // Semua keadaan gerak disimpan di ref agar animasi tidak memicu render ulang React.
  const s = useRef({
    pos: initialIndex + 2.6,
    target: initialIndex,
    vel: 0,
    railVel: 0,
    dragging: false,
    dragStartX: 0,
    dragStartPos: 0,
    dragMoved: 0,
    samples: [] as { t: number; x: number }[],
    hover: -1,
    focus: -1,
    raf: 0,
    last: 0,
    swings: [] as Swing[],
  })
  const els = useRef<(HTMLDivElement | null)[]>([])
  const swingEls = useRef<(HTMLDivElement | null)[]>([])
  const frontEls = useRef<(HTMLImageElement | null)[]>([])
  const shadeEls = useRef<(HTMLDivElement | null)[]>([])
  const tagEls = useRef<(HTMLDivElement | null)[]>([])

  const onFocusRef = useRef(onFocusChange)
  onFocusRef.current = onFocusChange

  // Ukuran baju mengikuti ukuran panggung
  useLayoutEffect(() => {
    const el = stage.current
    if (!el) return
    const ro = new ResizeObserver(([entry]) => {
      const r = entry!.contentRect
      setSize({ w: r.width, h: r.height })
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const W = Math.max(150, Math.min(size.w * 0.54, (size.h - RAIL_Y - 28) / 1.62, 330))
  const unit = W * 0.4 // jarak seret (px) untuk pindah satu baju

  const geom = useRef({ W, unit })
  geom.current = { W, unit }

  const paint = useCallback(() => {
    const st = s.current
    const { W } = geom.current
    for (let i = 0; i < n; i++) {
      const el = els.current[i]
      if (!el) continue
      const d = i - st.pos
      const ad = Math.abs(d)
      const f = smooth(0, 1, 1 - ad) // 1 = menghadap depan penuh
      const near = Math.min(ad, 1)
      const far = Math.max(ad - 1, 0)
      const x = Math.sign(d) * (W * 0.62 * near + far * W * 0.25)
      const turn = -Math.sign(d) * (1 - f) * 64 // baju di samping miring menghadap tengah
      const z = -(1 - f) * W * 0.55 - far * W * 0.04
      const lift = st.hover === i && f < 0.5 ? -8 : 0
      const fade = 1 - smooth(4.4, 6.8, ad)
      el.style.transform = `translate3d(${x.toFixed(1)}px, ${lift}px, ${z.toFixed(1)}px) rotateY(${turn.toFixed(2)}deg)`
      el.style.zIndex = String(200 - Math.round(ad * 10))
      el.style.opacity = fade.toFixed(3)
      el.style.visibility = fade < 0.01 ? 'hidden' : 'visible'

      const shade = shadeEls.current[i]
      if (shade) shade.style.opacity = ((1 - f) * 0.32 + far * 0.04).toFixed(3)
      const tag = tagEls.current[i]
      if (tag) tag.style.opacity = smooth(0.82, 1, f).toFixed(3)
      const sw = swingEls.current[i]
      const swing = st.swings[i]
      if (sw && swing) sw.style.transform = `rotate(${swing.angle.toFixed(2)}deg)`
    }
  }, [n])

  const tick = useCallback(
    (now: number) => {
      const st = s.current
      const dt = Math.min(0.05, Math.max(0.001, (now - (st.last || now - 16)) / 1000))
      st.last = now
      const prevPos = st.pos

      if (!st.dragging) {
        // Pegas menuju baju sasaran
        const k = 70
        const c = 2 * Math.sqrt(k) * 0.92
        st.vel += ((st.target - st.pos) * k - st.vel * c) * dt
        st.pos += st.vel * dt
      }

      // Ayunan: digerakkan oleh percepatan rak (seperti bandul)
      const railVel = (st.pos - prevPos) / dt
      const railAcc = (railVel - st.railVel) / dt
      st.railVel = railVel
      let moving = st.dragging || Math.abs(st.target - st.pos) > 0.0005 || Math.abs(st.vel) > 0.0005
      const { unit } = geom.current
      for (let i = 0; i < n; i++) {
        const sw = (st.swings[i] ??= { angle: 0, vel: 0 })
        const h = hash(i)
        const k = 20 + h * 6
        const coupling = 0.045 * (0.75 + h * 0.5)
        const acc = -k * sw.angle - 1.7 * sw.vel + railAcc * unit * coupling * 0.02
        sw.vel += acc * dt
        sw.angle = Math.max(-13, Math.min(13, sw.angle + sw.vel * dt))
        if (Math.abs(sw.angle) > 0.02 || Math.abs(sw.vel) > 0.05) moving = true
      }

      const focus = Math.max(0, Math.min(n - 1, Math.round(st.pos)))
      if (focus !== st.focus) {
        st.focus = focus
        onFocusRef.current(focus)
      }
      paint()
      st.raf = moving ? requestAnimationFrame(tick) : 0
      if (!moving) st.last = 0
    },
    [n, paint],
  )

  const kick = useCallback(() => {
    const st = s.current
    if (!st.raf) st.raf = requestAnimationFrame(tick)
  }, [tick])

  const go = useCallback(
    (index: number) => {
      const st = s.current
      st.target = Math.max(0, Math.min(n - 1, index))
      kick()
    },
    [n, kick],
  )

  useImperativeHandle(ref, () => ({
    go,
    focusedImage: () => frontEls.current[s.current.focus] ?? null,
  }))

  // Mulai animasi masuk & gambar ulang saat ukuran berubah
  useEffect(() => {
    paint()
    kick()
  }, [W, paint, kick])

  useEffect(
    () => () => {
      cancelAnimationFrame(s.current.raf)
      s.current.raf = 0
      s.current.last = 0
    },
    [],
  )

  // ---- Seret dengan jari / mouse ----
  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return
    const st = s.current
    st.dragging = true
    st.dragStartX = e.clientX
    st.dragStartPos = st.pos
    st.dragMoved = 0
    st.vel = 0
    st.samples = [{ t: performance.now(), x: e.clientX }]
    ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
    kick()
  }
  const onPointerMove = (e: React.PointerEvent) => {
    const st = s.current
    if (!st.dragging) return
    const dx = e.clientX - st.dragStartX
    st.dragMoved = Math.max(st.dragMoved, Math.abs(dx))
    let pos = st.dragStartPos - dx / geom.current.unit
    // Efek karet di ujung rak
    if (pos < 0) pos = -(1 - 1 / (1 + -pos * 0.8)) * 0.9
    if (pos > n - 1) pos = n - 1 + (1 - 1 / (1 + (pos - n + 1) * 0.8)) * 0.9
    st.pos = pos
    const now = performance.now()
    st.samples.push({ t: now, x: e.clientX })
    while (st.samples.length > 2 && now - st.samples[0]!.t > 100) st.samples.shift()
  }
  const endDrag = (e: React.PointerEvent) => {
    const st = s.current
    if (!st.dragging) return
    st.dragging = false
    const a = st.samples[0]!
    const b = st.samples[st.samples.length - 1]!
    const v = b.t > a.t ? -((b.x - a.x) / (b.t - a.t)) * 1000 / geom.current.unit : 0 // baju per detik
    st.vel = v * 0.6
    go(Math.round(st.pos + v * 0.2))

    // Ketukan tanpa seret = pilih baju yang diketuk
    if (st.dragMoved < 6 && e.type === 'pointerup') {
      const hit = (document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null)?.closest<HTMLElement>('[data-rack-index]')
      if (hit) {
        const i = Number(hit.dataset.rackIndex)
        if (i === st.focus && Math.abs(st.pos - i) < 0.2) onOpen(i)
        else go(i)
      }
    }
  }

  const onKeyDown = (e: React.KeyboardEvent) => {
    const st = s.current
    if (e.key === 'ArrowRight') go(st.target + 1)
    else if (e.key === 'ArrowLeft') go(st.target - 1)
    else if (e.key === 'Home') go(0)
    else if (e.key === 'End') go(n - 1)
    else if (e.key === 'Enter' || e.key === ' ') onOpen(st.focus)
    else return
    e.preventDefault()
  }

  // Geser dengan trackpad dua jari (horizontal) tanpa membajak gulir halaman
  const wheelAcc = useRef(0)
  const onWheel = (e: React.WheelEvent) => {
    if (Math.abs(e.deltaX) < Math.abs(e.deltaY) * 1.2) return
    wheelAcc.current += e.deltaX
    const step = geom.current.unit * 0.9
    if (Math.abs(wheelAcc.current) > step) {
      go(s.current.target + Math.sign(wheelAcc.current))
      wheelAcc.current = 0
    }
  }

  const nudge = (i: number, dir: number) => {
    const sw = (s.current.swings[i] ??= { angle: 0, vel: 0 })
    sw.vel += dir * 22
    kick()
  }

  return (
    <div className={cn('relative', className)}>
      <div
        ref={stage}
        tabIndex={0}
        role="group"
        aria-roledescription="rak baju"
        aria-label="Rak seragam. Geser atau gunakan tombol panah untuk memilih."
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onKeyDown={onKeyDown}
        onWheel={onWheel}
        className="relative h-full cursor-grab touch-pan-y overflow-hidden outline-none select-none [perspective:1500px] [perspective-origin:50%_30%] active:cursor-grabbing"
      >
        {/* Lampu sorot lembut di belakang baju terpilih */}
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_42%_60%_at_50%_42%,oklch(1_0_0/0.95),transparent_70%)]" />
        {/* Batang rak */}
        <div className="pointer-events-none absolute inset-x-[-2%] z-[300]" style={{ top: RAIL_Y - 3 }}>
          <div className="h-[5px] rounded-full bg-[linear-gradient(to_bottom,#bdbdbd,#fbfbfb_32%,#9a9a9a_78%,#6f6f6f)] shadow-[0_6px_10px_-4px_rgb(0_0_0/0.35)]" />
        </div>
        <div className="pointer-events-none absolute top-0 left-[3%] z-[301] h-[38px] w-[7px] rounded-b-sm bg-[linear-gradient(to_right,#8a8a8a,#e9e9e9,#8a8a8a)]" />
        <div className="pointer-events-none absolute top-0 right-[3%] z-[301] h-[38px] w-[7px] rounded-b-sm bg-[linear-gradient(to_right,#8a8a8a,#e9e9e9,#8a8a8a)]" />

        {size.w > 0 &&
          items.map((p, i) => (
            <div
              key={p.id}
              ref={(el) => {
                els.current[i] = el
              }}
              className="absolute left-1/2 will-change-transform [transform-style:preserve-3d]"
              style={{ top: RAIL_Y - 6, width: W, marginLeft: -W / 2, transformOrigin: '50% 0' }}
            >
              <div
                ref={(el) => {
                  swingEls.current[i] = el
                }}
                className="relative"
                style={{ transformOrigin: '50% 4px' }}
              >
                <RackGarment
                  product={p}
                  colors={colorsOf(p)}
                  index={i}
                  width={W}
                  frontRef={(el) => (frontEls.current[i] = el)}
                  shadeRef={(el) => (shadeEls.current[i] = el)}
                  onReady={() => {
                    paint()
                  }}
                  onHover={(on) => {
                    s.current.hover = on ? i : -1
                    if (on) nudge(i, i > s.current.pos ? 1 : -1)
                    kick()
                  }}
                />
                {/* Label harga gantung */}
                <div
                  ref={(el) => {
                    tagEls.current[i] = el
                  }}
                  className="pointer-events-none absolute"
                  style={{ left: '64%', top: W * 0.2, opacity: 0 }}
                >
                  <div className="ml-[5px] h-8 w-px origin-top -rotate-12 bg-foreground/35" />
                  <div className="-mt-1 rotate-[7deg] rounded-[3px] border border-foreground/10 bg-[#fbfaf6] px-2 pt-1.5 pb-1 text-center shadow-[0_6px_14px_-6px_rgb(0_0_0/0.35)]">
                    <div className="mx-auto mb-1 size-1 rounded-full bg-foreground/25" />
                    <div className="text-[9px] tracking-[0.18em] text-muted-foreground uppercase">mulai</div>
                    <div className="text-[11px] font-semibold tabular-nums">{rupiahShort(p.basePrice)}</div>
                  </div>
                </div>
              </div>
            </div>
          ))}
      </div>

      <button
        aria-label="Baju sebelumnya"
        onClick={() => go(s.current.target - 1)}
        className="absolute top-1/2 left-2 z-[400] hidden size-11 -translate-y-1/2 cursor-pointer place-items-center rounded-full border border-foreground/10 bg-background/80 text-foreground/70 backdrop-blur transition hover:border-foreground/30 hover:text-foreground sm:grid lg:left-6"
      >
        <ChevronLeft className="size-5" />
      </button>
      <button
        aria-label="Baju berikutnya"
        onClick={() => go(s.current.target + 1)}
        className="absolute top-1/2 right-2 z-[400] hidden size-11 -translate-y-1/2 cursor-pointer place-items-center rounded-full border border-foreground/10 bg-background/80 text-foreground/70 backdrop-blur transition hover:border-foreground/30 hover:text-foreground sm:grid lg:right-6"
      >
        <ChevronRight className="size-5" />
      </button>
    </div>
  )
})

interface GarmentProps {
  product: Product
  colors: Record<string, string>
  index: number
  width: number
  frontRef: (el: HTMLImageElement | null) => void
  shadeRef: (el: HTMLDivElement | null) => void
  onHover: (on: boolean) => void
  onReady: () => void
}

function RackGarment({ product, colors, index, width, frontRef, shadeRef, onHover, onReady }: GarmentProps) {
  const visual = useRackVisual(product, colors)
  const readyRef = useRef(onReady)
  readyRef.current = onReady
  useEffect(() => {
    if (visual) readyRef.current()
  }, [visual])
  const height = width * (visual?.frontAspect ?? 1.59)
  const mask = visual ? `url("${visual.front}") center top / contain no-repeat` : undefined
  return (
    <div
      data-rack-index={index}
      role="button"
      aria-label={product.name}
      onPointerEnter={(e) => e.pointerType === 'mouse' && onHover(true)}
      onPointerLeave={(e) => e.pointerType === 'mouse' && onHover(false)}
      className="relative"
      style={{ height }}
    >
      {visual && (
        <>
          <img
            ref={frontRef}
            src={visual.front}
            alt={product.name}
            draggable={false}
            className="absolute inset-0 size-full object-contain object-top [filter:drop-shadow(0_22px_20px_rgb(0_0_0/0.14))_drop-shadow(0_2px_3px_rgb(0_0_0/0.12))]"
          />
          {/* Bayangan saat baju miring (mengikuti bentuk baju) */}
          <div
            ref={shadeRef}
            className="pointer-events-none absolute inset-0 bg-[linear-gradient(90deg,#000_0%,#000_40%,#0006_100%)]"
            style={{ mask, WebkitMask: mask, opacity: 0 }}
          />
        </>
      )}
    </div>
  )
}
