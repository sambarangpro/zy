// ==========================================================
// Panggung Studio: kanvas baju + kotak seleksi yang bisa diseret,
// diperbesar (pojok / cubit dua jari) dan diputar.
// ==========================================================
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { RotateCw } from 'lucide-react'
import type { GarmentRig, PrintZone, ViewSide } from '@/types'
import type { Product } from '@/lib/catalog'
import { layerAspect, type DesignLayer } from '@/lib/design'
import { rupiahShort, clamp } from '@/lib/format'
import { zoneAt } from '@/lib/pricing'
import { cn } from '@/lib/utils'
import { garmentBase, loadLayerAssets, productRig, renderSide, type GarmentBase, type LayerAssets } from './render'

interface StageProps {
  product: Product
  side: ViewSide
  colors: Record<string, string>
  layers: DesignLayer[]
  selectedId: string | null
  onSelect: (id: string | null) => void
  onPreview: (id: string, patch: Partial<DesignLayer>) => void
  onCommit: () => void
  showZones: boolean
  onDropFiles: (files: File[]) => void
  className?: string
}

type Mode =
  | { kind: 'move'; id: string; ox: number; oy: number; startX: number; startY: number }
  | { kind: 'scale'; id: string; cx: number; cy: number; d0: number; w0: number }
  | { kind: 'rotate'; id: string; cx: number; cy: number }
  | { kind: 'pinch'; id: string; d0: number; a0: number; w0: number; r0: number }

export function Stage({ product, side, colors, layers, selectedId, onSelect, onPreview, onCommit, showZones, onDropFiles, className }: StageProps) {
  const wrap = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [area, setArea] = useState({ w: 0, h: 0 })
  const [base, setBase] = useState<GarmentBase | null>(null)
  const [assets, setAssets] = useState<LayerAssets>({ images: new Map() })
  const [mode, setMode] = useState<Mode | null>(null)
  const [rig, setRig] = useState<GarmentRig | null>(null)
  const [dragOver, setDragOver] = useState(false)
  const pointers = useRef(new Map<number, { x: number; y: number }>())

  // Ukuran area tersedia
  useLayoutEffect(() => {
    const el = wrap.current
    if (!el) return
    const ro = new ResizeObserver(([e]) => setArea({ w: e!.contentRect.width, h: e!.contentRect.height }))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  // Dasar kain (async, yang terbaru menang)
  const colorKey = JSON.stringify(colors)
  useEffect(() => {
    let alive = true
    garmentBase(product, side, colors)
      .then((b) => alive && setBase(b))
      .catch(() => alive && setBase(null))
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [product, side, colorKey])

  // Model badan (logo dari sisi lain ikut tampil di sisi ini)
  useEffect(() => {
    let alive = true
    productRig(product).then((r) => alive && setRig(r))
    return () => {
      alive = false
    }
  }, [product])

  // Gambar logo & font
  const assetKey = layers.map((l) => (l.type === 'image' ? `${l.blend ?? ''}${l.src.slice(-40)}` : l.type === 'text' ? `${l.font}${l.weight}` : '')).join('|')
  useEffect(() => {
    let alive = true
    loadLayerAssets(layers, assets).then((a) => alive && setAssets(a))
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [assetKey])

  const aspect = base ? base.h / base.w : product.source.type === 'art' ? 310 / 200 : 1.34
  const pad = 16
  const dh = Math.max(0, Math.min(area.h - pad * 2, (area.w - pad * 2) * aspect))
  const dw = dh / aspect

  // Gambar ulang kanvas
  useEffect(() => {
    const c = canvasRef.current
    if (!c || !base || dw < 10) return
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    const W = Math.round(dw * dpr)
    const H = Math.round(dh * dpr)
    if (c.width !== W || c.height !== H) {
      c.width = W
      c.height = H
    }
    const id = requestAnimationFrame(() => {
      renderSide(c.getContext('2d')!, { base, layers, side, assets, width: W, height: H, fast: mode !== null && mode.kind !== 'rotate', rig })
    })
    return () => cancelAnimationFrame(id)
  }, [base, layers, side, assets, dw, dh, mode, rig])

  const sideLayers = useMemo(() => layers.filter((l) => l.side === side), [layers, side])
  const selected = sideLayers.find((l) => l.id === selectedId) ?? null
  const zones = product.printZones.filter((z) => z.side === side)

  // ---- Koordinat ----
  const local = (e: { clientX: number; clientY: number }) => {
    const r = canvasRef.current!.getBoundingClientRect()
    return { x: e.clientX - r.left, y: e.clientY - r.top }
  }
  const boxOf = (l: DesignLayer) => {
    const w = l.w * dw
    return { cx: l.x * dw, cy: l.y * dh, w, h: w * layerAspect(l) }
  }
  const hit = (p: { x: number; y: number }) => {
    for (let i = sideLayers.length - 1; i >= 0; i--) {
      const l = sideLayers[i]!
      if (l.hidden) continue
      const b = boxOf(l)
      const a = (-l.rotation * Math.PI) / 180
      const dx = p.x - b.cx
      const dy = p.y - b.cy
      const lx = dx * Math.cos(a) - dy * Math.sin(a)
      const ly = dx * Math.sin(a) + dy * Math.cos(a)
      if (Math.abs(lx) <= b.w / 2 + 6 && Math.abs(ly) <= b.h / 2 + 6) return l
    }
    return null
  }

  const onPointerDown = (e: React.PointerEvent) => {
    if (!base) return
    const p = local(e)
    pointers.current.set(e.pointerId, p)
    ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)

    // Dua jari di atas logo terpilih = cubit untuk ubah ukuran & putar
    if (pointers.current.size === 2 && selected && !selected.locked) {
      const [a, b] = [...pointers.current.values()] as [{ x: number; y: number }, { x: number; y: number }]
      setMode({ kind: 'pinch', id: selected.id, d0: Math.hypot(b.x - a.x, b.y - a.y), a0: Math.atan2(b.y - a.y, b.x - a.x), w0: selected.w, r0: selected.rotation })
      return
    }
    const handle = (e.target as HTMLElement).closest<HTMLElement>('[data-handle]')?.dataset.handle
    if (handle && selected && !selected.locked) {
      const b = boxOf(selected)
      if (handle === 'rotate') setMode({ kind: 'rotate', id: selected.id, cx: b.cx, cy: b.cy })
      else setMode({ kind: 'scale', id: selected.id, cx: b.cx, cy: b.cy, d0: Math.max(4, Math.hypot(p.x - b.cx, p.y - b.cy)), w0: selected.w })
      return
    }
    const target = hit(p)
    if (!target) {
      onSelect(null)
      return
    }
    onSelect(target.id)
    if (!target.locked) setMode({ kind: 'move', id: target.id, ox: p.x - target.x * dw, oy: p.y - target.y * dh, startX: p.x, startY: p.y })
  }

  const [snapX, setSnapX] = useState(false)
  const onPointerMove = (e: React.PointerEvent) => {
    if (!pointers.current.has(e.pointerId)) return
    const p = local(e)
    pointers.current.set(e.pointerId, p)
    if (!mode) return
    if (mode.kind === 'move') {
      let x = (p.x - mode.ox) / dw
      const y = (p.y - mode.oy) / dh
      const snap = Math.abs(x - 0.5) < 0.012
      if (snap) x = 0.5
      setSnapX(snap)
      onPreview(mode.id, { x: clamp(x, -0.1, 1.1), y: clamp(y, -0.1, 1.1) })
    } else if (mode.kind === 'scale') {
      const d = Math.hypot(p.x - mode.cx, p.y - mode.cy)
      onPreview(mode.id, { w: clamp((mode.w0 * d) / mode.d0, 0.03, 1.2) })
    } else if (mode.kind === 'rotate') {
      let deg = (Math.atan2(p.y - mode.cy, p.x - mode.cx) * 180) / Math.PI + 90
      deg = ((deg + 540) % 360) - 180
      const near = Math.round(deg / 45) * 45
      if (Math.abs(deg - near) < 4 || e.shiftKey) deg = e.shiftKey ? Math.round(deg / 15) * 15 : near
      onPreview(mode.id, { rotation: Math.round(deg * 10) / 10 })
    } else if (mode.kind === 'pinch' && pointers.current.size >= 2) {
      const [a, b] = [...pointers.current.values()] as [{ x: number; y: number }, { x: number; y: number }]
      const d = Math.hypot(b.x - a.x, b.y - a.y)
      const ang = Math.atan2(b.y - a.y, b.x - a.x)
      onPreview(mode.id, { w: clamp((mode.w0 * d) / Math.max(10, mode.d0), 0.03, 1.2), rotation: Math.round((mode.r0 + ((ang - mode.a0) * 180) / Math.PI) * 10) / 10 })
    }
  }
  const onPointerUp = (e: React.PointerEvent) => {
    pointers.current.delete(e.pointerId)
    if (mode && (mode.kind !== 'pinch' || pointers.current.size < 2)) {
      setMode(null)
      setSnapX(false)
      onCommit()
    }
  }

  const activeZone = selected && mode ? zoneAt(selected, zones) : selected ? zoneAt(selected, zones) : undefined
  const zonesVisible = showZones || mode?.kind === 'move'

  return (
    <div
      ref={wrap}
      className={cn('relative grid min-h-0 place-items-center overflow-hidden', className)}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) {
          e.preventDefault()
          setDragOver(true)
        }
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => {
        e.preventDefault()
        setDragOver(false)
        const files = [...e.dataTransfer.files].filter((f) => f.type.startsWith('image/'))
        if (files.length) onDropFiles(files)
      }}
    >
      <div className="relative" style={{ width: dw, height: dh }}>
        <canvas ref={canvasRef} className={cn('absolute inset-0 size-full transition-opacity duration-300', base ? 'opacity-100' : 'opacity-0')} />
        {!base && <div className="absolute inset-0 grid place-items-center text-sm text-muted-foreground">Menyiapkan kain…</div>}

        {/* Lapisan interaksi */}
        <div
          className={cn('absolute inset-0 touch-none select-none', mode?.kind === 'move' ? 'cursor-grabbing' : 'cursor-default')}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
        >
          {/* Titik cetak */}
          {zonesVisible &&
            zones.map((z) => <ZoneBox key={z.id} zone={z} active={activeZone?.id === z.id} />)}

          {snapX && <div className="pointer-events-none absolute inset-y-0 left-1/2 w-px bg-foreground/50" />}

          {selected && !selected.hidden && <SelectionBox layer={selected} box={boxOf(selected)} busy={!!mode} />}
        </div>
      </div>

      {dragOver && (
        <div className="pointer-events-none absolute inset-3 grid place-items-center rounded-3xl border-2 border-dashed border-foreground/40 bg-background/70 text-sm font-medium backdrop-blur-sm">
          Lepaskan untuk memasang logo
        </div>
      )}
    </div>
  )
}

function ZoneBox({ zone, active }: { zone: PrintZone; active: boolean }) {
  return (
    <div
      className={cn(
        'pointer-events-none absolute rounded-md border border-dashed transition-colors duration-200',
        active ? 'border-foreground bg-foreground/[0.06]' : 'border-foreground/35',
      )}
      style={{ left: `${zone.x - zone.width / 2}%`, top: `${zone.y - zone.height / 2}%`, width: `${zone.width}%`, height: `${zone.height}%` }}
    >
      <span
        className={cn(
          'absolute -top-2 left-1 rounded-full px-1.5 py-px text-[9px] leading-tight font-medium whitespace-nowrap transition-colors',
          active ? 'bg-foreground text-background' : 'bg-background/90 text-foreground/70',
        )}
      >
        {zone.name.replace(/\s*\(.*\)/, '')} · {rupiahShort(zone.price)}
      </span>
    </div>
  )
}

function SelectionBox({ layer, box, busy }: { layer: DesignLayer; box: { cx: number; cy: number; w: number; h: number }; busy: boolean }) {
  const handle = 'absolute size-3.5 rounded-full border-2 border-foreground bg-background shadow-sm pointer-events-auto'
  return (
    <div
      className="pointer-events-none absolute"
      style={{ left: box.cx, top: box.cy, width: box.w, height: box.h, transform: `translate(-50%, -50%) rotate(${layer.rotation}deg)` }}
    >
      <div className={cn('absolute -inset-1.5 rounded-sm border border-foreground/80', layer.locked && 'border-dashed')} />
      {!layer.locked && !busy && (
        <>
          {[
            ['-left-3.5 -top-3.5', 'nwse-resize'],
            ['-right-3.5 -top-3.5', 'nesw-resize'],
            ['-left-3.5 -bottom-3.5', 'nesw-resize'],
            ['-right-3.5 -bottom-3.5', 'nwse-resize'],
          ].map(([pos, cursor]) => (
            <span key={pos} data-handle="scale" className={cn(handle, pos, 'before:absolute before:-inset-3 before:content-[""]')} style={{ cursor }} />
          ))}
          <span className="absolute -top-9 left-1/2 h-5 w-px -translate-x-1/2 bg-foreground/60" />
          <span
            data-handle="rotate"
            className="pointer-events-auto absolute -top-[3.1rem] left-1/2 grid size-7 -translate-x-1/2 cursor-grab place-items-center rounded-full border border-foreground/20 bg-background shadow-md before:absolute before:-inset-2 before:content-['']"
          >
            <RotateCw className="size-3.5" />
          </span>
        </>
      )}
    </div>
  )
}
