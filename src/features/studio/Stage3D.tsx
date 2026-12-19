// ==========================================================
// Panggung Studio 3D: kaos / PDH yang bisa diputar; logo/teks diseret langsung di kain.
// Dipakai untuk produk yang punya model 3D (product.model3d); produk foto & ilustrasi
// tetap memakai Stage (2D). Ukuran & putaran lapisan diatur lewat panel "Ubah".
// ==========================================================
import { useEffect, useRef, useState } from 'react'
import type { ViewSide } from '@/types'
import type { Product } from '@/lib/catalog'
import type { Design, DesignLayer } from '@/lib/design'
import { cmToLayer, layerAtCm, layerCm, POLA_SIDE, SIDE_POLA, SIDE_VIEW, type Model3DSpec, type SwingMode, type Viewer3D } from '@/lib/model3d'
import { clamp } from '@/lib/format'
import { cn, isTouch } from '@/lib/utils'
import { loadLayerAssets, type LayerAssets } from './render'
import { applyColors, createViewer, drawDesign3D, turnTo } from './render3d'

interface Stage3DProps {
  product: Product
  model: Model3DSpec
  side: ViewSide
  colors: Record<string, string>
  /** Garis jahitan badan (PDH). */
  seams?: Design['seams']
  /** Pita reflektif (PDH). */
  reflective?: Design['reflective']
  /** Pratinjau cahaya malam (PDH, tidak disimpan). */
  night?: boolean
  layers: DesignLayer[]
  selectedId: string | null
  onSelect: (id: string | null) => void
  onPreview: (id: string, patch: Partial<DesignLayer>) => void
  onCommit: () => void
  showZones: boolean
  onDropFiles: (files: File[]) => void
  /** Ukuran/posisi sedang digeser (belum dilepas): efek bordir digambar cepat. */
  draft?: boolean
  className?: string
}

/** Seretan lapisan: jarak titik sentuh ke pusat logo (cm) agar logo tidak melompat. */
interface Drag {
  id: string
  pointerId: number
  ox: number
  oy: number
}

export function Stage3D({ product, model, side, colors, seams, reflective, night = false, layers, selectedId, onSelect, onPreview, onCommit, showZones, onDropFiles, draft = false, className }: Stage3DProps) {
  const wrap = useRef<HTMLDivElement>(null)
  const box = useRef<HTMLDivElement>(null)
  const kaosRef = useRef<Viewer3D | null>(null)
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [error, setError] = useState('')
  const [assets, setAssets] = useState<LayerAssets>({ images: new Map() })
  const [dragging, setDragging] = useState(false)
  const [dragOver, setDragOver] = useState(false)
  const drag = useRef<Drag | null>(null)
  const press = useRef<{ pointerId: number; x: number; y: number; target: string | null } | null>(null)
  /** Lengan yang sedang tampil di penampil (kaos); beda dengan model.sleeve = sedang diganti. */
  const [shownSleeve, setShownSleeve] = useState<string | undefined>(model.sleeve)
  const switching = !!model.sleeve && shownSleeve !== model.sleeve
  /** Baju tampil di gantungan kayu (kaos 9.0 / PDH 5.4), dicek lagi tiap ganti lengan. */
  const [hanging, setHanging] = useState(false)
  const [swing, setSwing] = useState<SwingMode>('putar')

  // Penampil 3D (three.js dimuat saat pertama kali). Ganti lengan tidak membuat penampil baru.
  const baseKey = `${model.viewer}|${model.kaosModel ?? ''}|${model.baseUrl}`
  useEffect(() => {
    const el = box.current
    if (!el) return
    let alive = true
    let kaos: Viewer3D | null = null
    setStatus('loading')
    createViewer(el, model)
      .then((k) => {
        if (!alive) {
          k.dispose()
          return
        }
        kaos = k
        kaosRef.current = k
        setShownSleeve(k.getSleeve?.() ?? model.sleeve)
        setStatus('ready')
      })
      .catch((err: unknown) => {
        if (!alive) return
        setError(err instanceof Error ? err.message : String(err))
        setStatus('error')
      })
    return () => {
      alive = false
      kaosRef.current = null
      kaos?.dispose()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [baseKey])

  // Ganti lengan (kaos): muat model lengan itu, lalu desain digambar ulang di atlas barunya
  useEffect(() => {
    const k = kaosRef.current
    const want = model.sleeve
    if (status !== 'ready' || !k?.setSleeve || !want || k.getSleeve?.() === want) {
      if (status === 'ready' && want && k?.getSleeve?.() === want) setShownSleeve(want)
      return
    }
    let alive = true
    k.setSleeve(want)
      .then(() => alive && kaosRef.current === k && setShownSleeve(k.getSleeve?.() ?? want))
      .catch((err: unknown) => {
        if (!alive) return
        setError(err instanceof Error ? err.message : String(err))
        setStatus('error')
      })
    return () => {
      alive = false
    }
  }, [status, model.sleeve])

  // Tampilan gantung: seret memutar gantungan di kait atau mendorongnya di rel
  useEffect(() => {
    const k = kaosRef.current
    setHanging(status === 'ready' && !switching && !!k?.isHanging?.())
  }, [status, switching, shownSleeve])
  useEffect(() => {
    if (status === 'ready') kaosRef.current?.setSwingMode?.(swing)
  }, [status, swing])

  // Warna kain & garis jahitan
  const colorKey = JSON.stringify([colors, seams, reflective])
  useEffect(() => {
    const k = kaosRef.current
    if (k && status === 'ready') applyColors(k, model, colors, seams, reflective)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, model, colorKey])

  // Cahaya malam (pratinjau pantulan pita reflektif)
  useEffect(() => {
    const k = kaosRef.current
    if (k && status === 'ready') k.setNightView?.(night)
  }, [status, night])

  // Arah pandang mengikuti tombol sisi; sesudah ganti lengan (model gantung ↔ biasa) sisi itu dipasang lagi
  useEffect(() => {
    if (status === 'ready' && kaosRef.current) turnTo(kaosRef.current, SIDE_VIEW[side])
  }, [status, side, shownSleeve])

  // Gambar logo & font
  const assetKey = layers.map((l) => (l.type === 'image' ? l.src.slice(-40) : l.type === 'text' ? `${l.font}${l.weight}` : '')).join('|')
  useEffect(() => {
    let alive = true
    loadLayerAssets(layers, assets).then((a) => alive && setAssets(a))
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [assetKey])

  // Gambar ulang atlas desain
  const zonesVisible = showZones || dragging
  useEffect(() => {
    const k = kaosRef.current
    if (!k || status !== 'ready' || switching) return
    const id = requestAnimationFrame(() => {
      drawDesign3D(k.designCtx, k.designCanvas.width, model, layers, assets, {
        mask: k.maskImage,
        zones: zonesVisible ? product.printZones : [],
        selectedId,
        viewer: k,
        draft: draft || dragging,
      })
      k.updateDesign()
    })
    return () => cancelAnimationFrame(id)
  }, [status, switching, model, layers, assets, selectedId, zonesVisible, product.printZones, draft, dragging])

  // ---- Sentuhan: ketuk logo = pilih; seret logo yang SUDAH dipilih = pindah; seret di tempat lain = putar;
  //      klik kanan / Shift + seret / dua jari = geser kanvas ----
  const onPointerDownCapture = (e: React.PointerEvent) => {
    const k = kaosRef.current
    if (!k || e.button > 0 || drag.current || switching || !box.current?.contains(e.target as Node)) return
    const hit = k.pick(e.clientX, e.clientY)
    const target = hit?.pola ? layerAtCm(model, layers, hit.pola, hit.xCm, hit.yCm) : null
    press.current = { pointerId: e.pointerId, x: e.clientX, y: e.clientY, target: target?.id ?? null }
    // Logo belum dipilih: tekanan ini hanya memilih (saat dilepas) atau memutar baju (bila diseret)
    if (!hit || !target || target.id !== selectedId || target.locked || e.shiftKey) return
    const b = layerCm(model, target)
    drag.current = { id: target.id, pointerId: e.pointerId, ox: hit.xCm - b.cx, oy: hit.yCm - b.cy }
    k.controls.enabled = false
    wrap.current?.setPointerCapture(e.pointerId)
    setDragging(true)
  }

  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current
    const k = kaosRef.current
    if (!d || !k || e.pointerId !== d.pointerId) return
    const hit = k.pick(e.clientX, e.clientY)
    const to = hit?.pola ? POLA_SIDE[hit.pola] : undefined
    const layer = layers.find((l) => l.id === d.id)
    if (!hit || !to || !layer) return
    if (to === layer.side) {
      const p = cmToLayer(model, to, hit.xCm - d.ox, hit.yCm - d.oy)
      onPreview(d.id, { x: clamp(p.x, 0, 1), y: clamp(p.y, 0, 1) })
    } else {
      // Pindah ke pola lain (mis. dari dada ke lengan): ukuran cm dipertahankan, logo dipegang di tengah.
      const wFrom = model.info.pola[SIDE_POLA[layer.side]].rect_cm[2]
      const wTo = model.info.pola[SIDE_POLA[to]].rect_cm[2]
      d.ox = 0
      d.oy = 0
      const p = cmToLayer(model, to, hit.xCm, hit.yCm)
      onPreview(d.id, { side: to, x: clamp(p.x, 0, 1), y: clamp(p.y, 0, 1), w: (layer.w * wFrom) / wTo })
    }
  }

  const onPointerUp = (e: React.PointerEvent) => {
    const d = drag.current
    if (d && e.pointerId === d.pointerId) {
      drag.current = null
      if (kaosRef.current) kaosRef.current.controls.enabled = true
      setDragging(false)
      onCommit()
    } else if (press.current && e.pointerId === press.current.pointerId && Math.hypot(e.clientX - press.current.x, e.clientY - press.current.y) < 6) {
      onSelect(press.current.target) // ketuk logo = pilih; ketuk kain kosong = batal pilih
    }
    if (press.current?.pointerId === e.pointerId) press.current = null
  }

  return (
    <div
      ref={wrap}
      className={cn(
        'relative min-h-0 touch-none overflow-hidden transition-colors duration-500 select-none',
        night && 'bg-[#0b0d12]',
        dragging ? 'cursor-grabbing' : 'cursor-grab',
        className,
      )}
      onPointerDownCapture={onPointerDownCapture}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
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
      <div ref={box} className={cn('absolute inset-0 transition-opacity duration-500', status === 'ready' ? 'opacity-100' : 'opacity-0')} />

      {status === 'loading' && (
        <div className="absolute inset-0 grid place-items-center">
          <div className="flex flex-col items-center gap-3 text-sm text-muted-foreground">
            <span className="size-6 animate-spin rounded-full border-2 border-foreground/15 border-t-foreground" />
            Menyiapkan {model.label} 3D…
          </div>
        </div>
      )}
      {status === 'ready' && switching && (
        <div className="pointer-events-none absolute inset-x-0 top-1/2 grid place-items-center">
          <span className="flex items-center gap-2 rounded-full border border-border bg-background/90 px-3.5 py-1.5 text-xs text-muted-foreground shadow-sm backdrop-blur">
            <span className="size-3.5 animate-spin rounded-full border-2 border-foreground/15 border-t-foreground" />
            Memuat lengan…
          </span>
        </div>
      )}
      {status === 'error' && (
        <div className="absolute inset-0 grid place-items-center p-6 text-center text-sm text-muted-foreground">
          <p>
            {model.title} tidak bisa ditampilkan di perangkat ini.
            <br />
            <span className="text-xs">{error}</span>
          </p>
        </div>
      )}
      {status === 'ready' && (
        <p className="pointer-events-none absolute top-2 left-1/2 w-max max-w-[calc(100%-1.5rem)] -translate-x-1/2 rounded-2xl bg-background/80 px-3 py-1 text-center text-[0.68rem] leading-snug text-balance text-muted-foreground backdrop-blur">
          {hanging
            ? `${isTouch ? 'Geser' : 'Seret'} untuk ${swing === 'geser' ? 'mendorong di rel' : 'memutar gantungan'} · ${isTouch ? 'ketuk' : 'pilih'} logo dulu untuk memindahkannya`
            : isTouch
              ? 'Geser untuk memutar · dua jari untuk menggeser · ketuk logo dulu untuk memindahkannya'
              : 'Seret untuk memutar · klik kanan untuk menggeser · pilih logo dulu untuk memindahkannya'}
        </p>
      )}
      {hanging && (
        <div role="radiogroup" aria-label="Seret baju" className="absolute bottom-2 left-1/2 flex -translate-x-1/2 rounded-full border border-foreground/10 bg-background/80 p-1 backdrop-blur">
          {(
            [
              ['putar', 'Putar di kait'],
              ['geser', 'Geser di rel'],
            ] as const
          ).map(([m, label]) => (
            <button
              key={m}
              role="radio"
              aria-checked={swing === m}
              onClick={() => setSwing(m)}
              className={cn(
                'h-7 cursor-pointer rounded-full px-3 text-xs whitespace-nowrap transition-colors',
                swing === m ? 'bg-foreground text-background' : 'text-foreground/60 hover:text-foreground',
              )}
            >
              {label}
            </button>
          ))}
        </div>
      )}

      {dragOver && (
        <div className="pointer-events-none absolute inset-3 grid place-items-center rounded-3xl border-2 border-dashed border-foreground/40 bg-background/70 text-sm font-medium backdrop-blur-sm">
          Lepaskan untuk memasang logo
        </div>
      )}
    </div>
  )
}
