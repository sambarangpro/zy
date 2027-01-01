// ==========================================================
// Editor owner untuk mockup 3D bawaan (kaos, PDH, kemeja, jas, rompi, jersey, polo, jaket). Tidak ada foto atau masker yang
// diunggah: bentuk baju & letak bawaan titik cetak dari modelnya. Yang diatur di sini:
// nama, kategori, deskripsi, warna dasar, harga, diskon, harga tambahan (lengan, teknik,
// pita reflektif, bis, saku, pilihan model, potongan warna, jersey), serta nama, harga, letak, dan ukuran tiap titik cetak.
// Pratinjau 3D-nya memakai penampil yang sama dengan Studio pelanggan.
// ==========================================================
import { useEffect, useMemo, useRef, useState } from 'react'
import { Box, Eye, Move, Plus, RotateCcw, Save, Trash2, Upload, X } from 'lucide-react'
import type { BisPrices, CatalogPhoto, ColorPrices, CutPrices, HoodiePrices, JaketPrices, JerseyPrices, LanyardPrices, MockupTemplate, PocketPrices, PoloPrices, PrintZone, ShirtPrices, SweaterPrices, VestPrices, ViewSide } from '@/types'
import { baseColors, MODELS_3D, modelVariant, NON_FABRIC_SLOTS, placeOf, polaFor, SIDE_POLA, SIDE_VIEW, SLEEVE_LABEL, sleevesOf, zoneOnSleeve, zones3d, type Model3DKey, type Place, type SleeveId, type Viewer3D } from '@/lib/model3d'
import { sideName, zonesOf3D, zonesOnSleeve } from '@/lib/catalog'
import { LANYARD_SIZE, lanyardInfo } from '@/lib/lanyard'
import { cutPiping } from '@/lib/cuts'
import { pocketInfo, pocketName, priceZone } from '@/lib/pockets'
import { shirtInfo } from '@/lib/shirt'
import { jerseyInfo, jerseyNecks } from '@/lib/jersey'
import { hoodieInfo } from '@/lib/hoodie'
import { jaketInfo } from '@/lib/jaket'
import { poloFabrics, poloInfo } from '@/lib/polo'
import { vestInfo } from '@/lib/vest'
import { assetUrl } from '@/lib/assets'
import { isTouch, lowerFirst } from '@/lib/utils'
import { FINISHES, FINISH_LABEL, type Finish } from '@/lib/design'
import { applyColors, createViewer, drawDesign3D, turnTo } from '@/features/studio/render3d'
import { CatalogPhotosEditor } from './CatalogPhotosEditor'
import { normalizeHangerPhoto } from '@/lib/photo'
import { alignZone, drawZoneAids, zoneFrame, zoneFromOffsetCm, zoneOffsetCm } from './zoneAids'

interface Props {
  item: MockupTemplate
  onClose: () => void
  /** Simpan; `openStudio` = lanjut buka kanvas pelanggan setelah tersimpan. */
  onSave: (mockup: MockupTemplate, openStudio: boolean) => void
}

const SIDES: ViewSide[] = ['front', 'back', 'left', 'right']

const CATEGORIES = ['Kaos / T-Shirt', 'Polo Shirt', 'Kemeja PDH/PDL', 'Kemeja Formal', 'Jaket / Hoodie', 'Rompi K3', 'Jas / Blazer', 'Jersey', 'Lanyard']

const rupiah = (n: number) => 'Rp ' + (n || 0).toLocaleString('id-ID')
const cmNum = (v: number) => Math.round(v * 10) / 10
const cmStr = (v: number) => cmNum(v).toLocaleString('id-ID', { maximumFractionDigits: 1 })
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))

/** Kolom harga kecil "+Rp …" yang sama untuk semua harga tambahan. */
function PriceInput({ value, onChange, label, plus = true }: { value: number; onChange: (v: number) => void; label: string; plus?: boolean }) {
  return (
    <span className="flex items-center gap-1 rounded-lg border border-border bg-background px-1.5 py-1 text-[11px] tabular-nums">
      <span className="text-muted-foreground">{plus ? '+Rp' : 'Rp'}</span>
      <input
        type="number"
        min={0}
        step={1000}
        value={value}
        onClick={(e) => e.stopPropagation()}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-16 bg-transparent text-right font-bold outline-none"
        aria-label={label}
      />
    </span>
  )
}

type PriceRow = [name: string, value: number | undefined, set: (v: number) => void]
type PriceGroup = [title: string, rows: PriceRow[]]
const optionGroup = (title: string, rows: PriceRow[]): PriceGroup => [title, rows]

/** Bagian harga pilihan model (rompi, PDH, kemeja): beberapa kelompok baris "+Rp …". */
function OptionPrices({ title, hint, note, groups }: { title: string; hint: string; note: string; groups: PriceGroup[] }) {
  return (
    <section className="space-y-2 border-b border-border p-4">
      <div>
        <p className="text-[12px] font-semibold">{title}</p>
        <p className="text-[10px] text-muted-foreground">{hint}</p>
      </div>
      {groups.map(([group, rows]) => (
        <div key={group} className="space-y-1.5">
          <p className="pt-1.5 text-[10px] font-medium tracking-[0.18em] text-muted-foreground uppercase">{group}</p>
          {rows.map(([name, value, set]) => (
            <div key={name} className="flex items-center justify-between gap-2 rounded-xl border border-border bg-card px-2.5 py-2">
              <span className="min-w-0 truncate text-[12px] font-semibold">{name}</span>
              <PriceInput value={value ?? 0} onChange={set} label={`Tambahan harga ${group.toLowerCase()} ${name}`} />
            </div>
          ))}
        </div>
      ))}
      <p className="text-[10px] text-muted-foreground">{note}</p>
    </section>
  )
}

// ---------------------------------------------------------------
// Sampul kartu: tangkapan tampak depan model 3D (dirender sekali per warna, lalu diingat)
// ---------------------------------------------------------------
const thumbCache = new Map<string, Promise<string>>()

export function Mockup3DThumb({ item, className }: { item: MockupTemplate; className?: string }) {
  const color = item.defaultBaseColor || '#ffffff'
  const key = `${item.model3d}|${color}`
  const model = MODELS_3D[item.model3d as Model3DKey]
  const [src, setSrc] = useState<string | null>(null)
  useEffect(() => {
    let alive = true
    let job = thumbCache.get(key)
    if (!job) {
      job = import('@/features/studio/render3d').then((m) => m.render3DFront(model, baseColors(model, color), 480))
      thumbCache.set(key, job)
      job.catch(() => thumbCache.delete(key))
    }
    job.then(
      (s) => alive && setSrc(s),
      () => {},
    )
    return () => {
      alive = false
    }
  }, [key, model, color])
  if (!src) {
    return (
      <div className="flex h-full w-full items-center justify-center gap-2 text-[11px] text-muted-foreground">
        <span className="size-3 animate-spin rounded-full border-2 border-foreground/20 border-t-foreground" />
        Menyiapkan {model.label} 3D…
      </div>
    )
  }
  return <img src={src} alt={item.name} className={className} />
}

const field =
  'w-full rounded-xl border border-border bg-card px-3 py-2 text-[13px] font-medium outline-none transition-colors focus:border-foreground/40'

export function Mockup3DEditor({ item, onClose, onSave }: Props) {
  const key = item.model3d as Model3DKey
  const model = MODELS_3D[key]

  const [name, setName] = useState(item.name)
  const [category, setCategory] = useState(item.category || CATEGORIES[0])
  const [description, setDescription] = useState(item.description ?? '')
  const [basePrice, setBasePrice] = useState(item.basePrice)
  const [baseColor, setBaseColor] = useState(item.defaultBaseColor || '#ffffff')
  const [d12, setD12] = useState(item.discount12 ?? 5000)
  const [d50, setD50] = useState(item.discount50 ?? 10000)
  const [d100, setD100] = useState(item.discount100 ?? 15000)
  const [zones, setZones] = useState<PrintZone[]>(() => zonesOf3D(key, item))
  const [finishPrices, setFinishPrices] = useState<Partial<Record<Finish, number>>>(item.finishPrices ?? {})
  // Kaos: tambahan harga per lengan; lengan yang sedang dipratinjau (titik lengan bawah hanya ada di 3/4 & panjang)
  const sleeves = sleevesOf(model)
  const [sleevePrices, setSleevePrices] = useState<Partial<Record<string, number>>>(item.sleevePrices ?? {})
  // PDH: tambahan harga pita reflektif per letak per pcs
  const [reflectivePrice, setReflectivePrice] = useState(item.reflectivePrice ?? 0)
  const [reflectivePiecePrice, setReflectivePiecePrice] = useState(item.reflectivePiecePrice ?? 0)
  // Jas: tambahan harga bis per letak
  const [bisPrices, setBisPrices] = useState<BisPrices>(item.bisPrices ?? {})
  // Jas: harga per saku (jenis) & pengunci tutupnya
  const [pocketPrices, setPocketPrices] = useState<PocketPrices>(item.pocketPrices ?? {})
  const pockets = model.pockets ? pocketInfo(model) : null
  // Rompi: tambahan harga kain, kupluk, belahan, ventilasi, bis & pita
  const vest = model.vest ? vestInfo(model) : null
  const [vestPrices, setVestPrices] = useState<VestPrices>(item.vestPrices ?? {})
  // PDH & kemeja: tambahan harga kerah, bis kain, dan pilihan khususnya masing-masing
  const shirt = model.shirt ? shirtInfo(model) : null
  const [shirtPrices, setShirtPrices] = useState<ShirtPrices>(item.shirtPrices ?? {})
  // Jersey: harga baju saja & celana saja, tambahan harga kerah, raglan, ujung lengan & cetak motif
  const jersey = model.jersey ? jerseyInfo(model) : null
  const [jerseyPrices, setJerseyPrices] = useState<JerseyPrices>(item.jerseyPrices ?? {})
  // Kaos polo: tambahan harga bahan, bagian depan, rib, saku & garis rajutan
  const polo = model.polo ? poloInfo(model) : null
  const [poloPrices, setPoloPrices] = useState<PoloPrices>(item.poloPrices ?? {})
  // Jaket: tambahan harga bahan, ketebalan, kerah, kupluk, ujung lengan & bagian bawah
  const jaket = model.jaket ? jaketInfo(model) : null
  const [jaketPrices, setJaketPrices] = useState<JaketPrices>(item.jaketPrices ?? {})
  // Hoodie: tambahan harga menurut modelnya
  const hoodie = model.hoodie ? hoodieInfo(model) : null
  const [hoodiePrices, setHoodiePrices] = useState<HoodiePrices>(item.hoodiePrices ?? {})
  // Sweater: tambahan harga saku kanguru
  const [sweaterPrices, setSweaterPrices] = useState<SweaterPrices>(item.sweaterPrices ?? {})
  // Lanyard: tambahan harga kait & stopper
  const lanyard = model.lanyard ? lanyardInfo(model) : null
  const [lanyardPrices, setLanyardPrices] = useState<LanyardPrices>(item.lanyardPrices ?? {})
  // Potongan warna: per potongan kain & bis di garisnya
  const [cutPrices, setCutPrices] = useState<CutPrices>(item.cutPrices ?? {})
  const lockIds = pockets ? Object.keys(pockets.kunci).filter((id) => id !== 'tanpa') : []
  // Tambahan harga kain lebih dari satu warna
  const [colorPrices, setColorPrices] = useState<ColorPrices>(item.colorPrices ?? {})
  const [preview, setPreview] = useState<SleeveId | undefined>(sleeves[0])
  const [shownSleeve, setShownSleeve] = useState<SleeveId | undefined>(sleeves[0])
  const view = modelVariant(model, preview)
  /** Titik yang tidak ada di lengan bawaan (lengan pendek). */
  const longOnly = (z: PrintZone) => {
    const short = modelVariant(model, sleeves[0])
    return z.added ? !zoneOnSleeve(z, short) : !zones3d(short).some((x) => x.id === z.id)
  }
  // Foto gantungan untuk rak beranda (menggantikan ilustrasi bawaan)
  const [hangerFront, setHangerFront] = useState(item.hangerFrontImg)
  const [hangerSide, setHangerSide] = useState(item.hangerSideImg)
  const [hangerBack, setHangerBack] = useState(item.hangerBackImg)
  // Katalog model & varian (pop-up rak → "Lihat katalog")
  const [catalogPhotos, setCatalogPhotos] = useState<CatalogPhoto[]>(item.catalogPhotos ?? [])
  const hangerInput = useRef<HTMLInputElement>(null)
  const hangerTarget = useRef<'front' | 'side' | 'back'>('front')
  const [selectedZone, setSelectedZone] = useState<string | null>(null)
  const [side, setSide] = useState<ViewSide>('front')

  const box = useRef<HTMLDivElement>(null)
  const kaosRef = useRef<Viewer3D | null>(null)
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')

  // Penampil 3D
  useEffect(() => {
    const el = box.current
    if (!el) return
    let alive = true
    let kaos: Viewer3D | null = null
    createViewer(el, model)
      .then((k) => {
        if (!alive) {
          k.dispose()
          return
        }
        kaos = k
        kaosRef.current = k
        setStatus('ready')
      })
      .catch(() => alive && setStatus('error'))
    return () => {
      alive = false
      kaosRef.current = null
      kaos?.dispose()
    }
  }, [model])

  useEffect(() => {
    const k = kaosRef.current
    if (k && status === 'ready') applyColors(k, model, { colors: baseColors(model, baseColor) })
  }, [status, model, baseColor])

  useEffect(() => {
    if (status === 'ready' && kaosRef.current) turnTo(kaosRef.current, SIDE_VIEW[side])
  }, [status, side])

  // Ganti lengan pratinjau (kaos): penampil yang sama, model lengan itu
  useEffect(() => {
    const k = kaosRef.current
    if (status !== 'ready' || !preview || !k?.setSleeve) return
    let alive = true
    k.setSleeve(preview).then(() => alive && setShownSleeve(preview)).catch(() => alive && setStatus('error'))
    return () => {
      alive = false
    }
  }, [status, preview])

  // Garis bantu titik cetak: semua, atau hanya yang sedang dipilih. Letak bawaan dari lengan yang dipratinjau;
  // titik yang diatur sendiri (custom) memakai letak & ukurannya.
  const viewZones = useMemo(() => zonesOnSleeve(view, zones), [zones, view])
  /** Titik dengan letak & ukuran di lengan yang dipratinjau. */
  const shownOf = (z: PrintZone) => viewZones.find((x) => x.id === z.id) ?? z
  const shownZones = useMemo(() => viewZones.filter((z) => !selectedZone || z.id === selectedZone), [viewZones, selectedZone])
  // Titik terpilih: penggaris cm + garis oranye bila sejajar dengan titik lain
  const selZone = selectedZone ? viewZones.find((z) => z.id === selectedZone) : undefined
  const aids = useMemo(() => (selZone ? alignZone(view, selZone, viewZones, selZone.x, selZone.y, false).guides : null), [view, selZone, viewZones])
  const switching = !!preview && shownSleeve !== preview
  useEffect(() => {
    const k = kaosRef.current
    if (!k || status !== 'ready' || switching) return
    const id = requestAnimationFrame(() => {
      drawDesign3D(k.designCtx, k.designCanvas.width, view, [], { images: new Map() }, { mask: k.maskImage, zones: shownZones, viewer: model.lanyard && k })
      if (selZone && aids) drawZoneAids(k.designCtx, k.designCanvas.width, view, selZone, aids)
      k.updateDesign()
    })
    return () => cancelAnimationFrame(id)
  }, [status, switching, model.lanyard, view, shownZones, selZone, aids])

  const updateZone = (id: string, patch: Partial<PrintZone>) =>
    setZones((prev) => prev.map((z) => (z.id === id ? { ...z, ...patch } : z)))

  /** Ukuran kotak pola satu sisi (cm), dari lengan yang dipratinjau. */
  const polaRect = (at: Place) => view.info.pola[polaFor(view, at)]!.rect_cm
  /** Letak & ukuran titik dalam cm (pusat dari kiri-atas pola). */
  const zoneCm = (z: PrintZone) => {
    const [, , rw, rh] = polaRect(z)
    return { w: (z.width / 100) * rw, h: (z.height / 100) * rh }
  }
  /** Ubah ukuran (cm): tetap di dalam pola, label "maks." ikut. */
  const resizeZone = (z: PrintZone, wCm: number, hCm: number) => {
    const [, , rw, rh] = polaRect(z)
    const w = clamp(wCm, 1, rw)
    const h = clamp(hCm, 1, rh)
    const width = (w / rw) * 100
    const height = (h / rh) * 100
    const shown = shownOf(z)
    updateZone(z.id, {
      width,
      height,
      x: clamp(shown.x, width / 2, 100 - width / 2),
      y: clamp(shown.y, height / 2, 100 - height / 2),
      sleeve: preview,
      maxSizeCm: `${cmStr(w)}×${cmStr(h)} cm`,
      custom: true,
    })
  }
  /** Kembali ke letak & ukuran dari model 3D. */
  const resetZone = (id: string) => {
    const base = zones3d(view).find((z) => z.id === id)
    if (base) setZones((prev) => prev.map((z) => (z.id === id ? { ...base, name: z.name, price: z.price } : z)))
  }

  /** Titik baru di garis tengah sisi ini, tidak tepat di atas titik lain; langsung terpilih agar bisa digeser. */
  const addZone = (s: ViewSide) => {
    const f = zoneFrame(view, s)
    const arm = s === 'left' || s === 'right'
    const cm = Math.min(arm ? 8 : 10, f.rw, f.rh)
    const width = (cm / f.rw) * 100
    const height = (cm / f.rh) * 100
    const others = viewZones.filter((z) => z.side === s && !z.pola).map((z) => ({ x: (z.x / 100) * f.rw, y: (z.y / 100) * f.rh }))
    const x = f.ox - f.rx
    const free = (y: number) => others.every((o) => Math.hypot(o.x - x, o.y - y) >= 4)
    const start = f.oy - f.ry + (arm ? 11 : 15)
    let y = start
    while (!free(y) && y + 5 + cm / 2 <= f.rh) y += 5
    if (!free(y)) y = start
    const z: PrintZone = {
      id: `adm_${Date.now().toString(36)}`,
      name: 'Titik baru',
      side: s,
      price: jersey ? 0 : 10000,
      x: clamp((x / f.rw) * 100, width / 2, 100 - width / 2),
      y: clamp((y / f.rh) * 100, height / 2, 100 - height / 2),
      width,
      height,
      maxSizeCm: `${cmStr(cm)}×${cmStr(cm)} cm`,
      enableAutoClipping: true,
      custom: true,
      added: true,
      sleeve: preview,
    }
    setZones((prev) => [...prev, z])
    setSelectedZone(z.id)
    setSide(s)
  }
  const removeZone = (id: string) => {
    setZones((prev) => prev.filter((z) => z.id !== id))
    setSelectedZone(null)
  }

  // Seret kotak titik yang dipilih di model 3D (di luar kotak = memutar baju seperti biasa)
  const drag = useRef<{ id: string; pointerId: number; ox: number; oy: number } | null>(null)
  const zoneHit = (e: React.PointerEvent, z: PrintZone) => {
    const hit = kaosRef.current?.pick(e.clientX, e.clientY)
    const at = hit?.pola && placeOf(hit.pola)
    if (!hit || !at || at.side !== z.side || at.pola !== z.pola) return null
    const [rx, ry, rw, rh] = polaRect(z)
    return { xCm: hit.xCm, yCm: hit.yCm, rx, ry, rw, rh }
  }
  const onPointerDownCapture = (e: React.PointerEvent) => {
    const k = kaosRef.current
    const z = selZone
    if (!k || !z || e.button > 0 || status !== 'ready') return
    const h = zoneHit(e, z)
    if (!h) return
    const cx = h.rx + (z.x / 100) * h.rw
    const cy = h.ry + (z.y / 100) * h.rh
    const pad = 1.5
    if (Math.abs(h.xCm - cx) > (z.width / 200) * h.rw + pad || Math.abs(h.yCm - cy) > (z.height / 200) * h.rh + pad) return
    drag.current = { id: z.id, pointerId: e.pointerId, ox: h.xCm - cx, oy: h.yCm - cy }
    k.controls.enabled = false
    ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
  }
  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current
    const z = d && zones.find((x) => x.id === d.id)
    if (!d || !z || e.pointerId !== d.pointerId) return
    const h = zoneHit(e, z)
    if (!h) return
    // Ukuran yang tampil (lengan pratinjau); menempel ke titik lain yang hampir sejajar (tahan Alt = bebas)
    const shown = shownOf(z)
    const a = alignZone(view, shown, viewZones, ((h.xCm - d.ox - h.rx) / h.rw) * 100, ((h.yCm - d.oy - h.ry) / h.rh) * 100, !e.altKey)
    updateZone(z.id, {
      x: clamp(a.x, shown.width / 2, 100 - shown.width / 2),
      y: clamp(a.y, shown.height / 2, 100 - shown.height / 2),
      width: shown.width,
      height: shown.height,
      maxSizeCm: shown.custom ? shown.maxSizeCm : `${cmStr(zoneCm(shown).w)}×${cmStr(zoneCm(shown).h)} cm`,
      sleeve: preview,
      custom: true,
    })
  }
  /** Pindahkan titik ke jarak tertentu (cm) dari garis tengah & titik leher/bahu. */
  const placeZone = (z: PrintZone, dx: number, dy: number) => {
    const shown = shownOf(z)
    const p = zoneFromOffsetCm(view, shown, dx, dy)
    updateZone(z.id, {
      x: clamp(p.x, shown.width / 2, 100 - shown.width / 2),
      y: clamp(p.y, shown.height / 2, 100 - shown.height / 2),
      width: shown.width,
      height: shown.height,
      maxSizeCm: shown.custom ? shown.maxSizeCm : `${cmStr(zoneCm(shown).w)}×${cmStr(zoneCm(shown).h)} cm`,
      sleeve: preview,
      custom: true,
    })
  }
  const onPointerUp = (e: React.PointerEvent) => {
    if (drag.current?.pointerId !== e.pointerId) return
    drag.current = null
    if (kaosRef.current) kaosRef.current.controls.enabled = true
  }

  const pickZone = (z: PrintZone) => {
    setSelectedZone((prev) => (prev === z.id ? null : z.id))
    setSide(z.side)
    // Titik lengan bawah tidak ada di lengan pendek: pratinjau pindah ke lengan yang memuatnya
    if (preview && !viewZones.some((x) => x.id === z.id)) setPreview(sleeves.find((s) => s === z.sleeve) ?? sleeves[sleeves.length - 1])
  }

  const pickHanger = (target: 'front' | 'side' | 'back') => {
    hangerTarget.current = target
    hangerInput.current?.click()
  }
  const onHangerFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    normalizeHangerPhoto(file).then(
      (url) => {
        const set = { front: setHangerFront, side: setHangerSide, back: setHangerBack }[hangerTarget.current]
        set(url)
      },
      (err: Error) => alert(err.message),
    )
  }

  const save = (openStudio: boolean) => {
    if (!name.trim()) {
      alert('Mohon isi nama model terlebih dahulu.')
      return
    }
    onSave(
      {
        ...item,
        name: name.trim(),
        category,
        description: description.trim(),
        basePrice: Number(basePrice) || item.basePrice,
        defaultBaseColor: baseColor,
        hangerFrontImg: hangerFront,
        hangerSideImg: hangerSide,
        hangerBackImg: hangerBack,
        catalogPhotos: catalogPhotos.length ? catalogPhotos : undefined,
        discount12: Number(d12) || 0,
        discount50: Number(d50) || 0,
        discount100: Number(d100) || 0,
        printZones: zones.map((z) => ({ ...z, name: z.name.trim() || (z.added ? 'Titik tambahan' : z.id), price: Number(z.price) || 0 })),
        finishPrices: model.effects ? Object.fromEntries(FINISHES.map((f) => [f, Number(finishPrices[f]) || 0])) : item.finishPrices,
        sleevePrices: sleeves.length ? Object.fromEntries(sleeves.map((s) => [s, Number(sleevePrices[s]) || 0])) : item.sleevePrices,
        reflectivePrice: model.reflective ? Number(reflectivePrice) || 0 : item.reflectivePrice,
        reflectivePiecePrice: model.reflective ? Number(reflectivePiecePrice) || 0 : item.reflectivePiecePrice,
        bisPrices: model.bis
          ? { edge: Number(bisPrices.edge) || 0, pocketsTop: Number(bisPrices.pocketsTop) || 0, pocketsBottom: Number(bisPrices.pocketsBottom) || 0, sleeveRow: Number(bisPrices.sleeveRow) || 0 }
          : item.bisPrices,
        pocketPrices: pockets
          ? {
              kinds: Object.fromEntries(pockets.jenis.map((k) => [k.id, Number(pocketPrices.kinds?.[k.id]) || 0])),
              locks: Object.fromEntries(lockIds.map((id) => [id, Number(pocketPrices.locks?.[id]) || 0])),
              ...(pockets.sambungan ? { colors: Number(pocketPrices.colors) || 0 } : {}),
            }
          : item.pocketPrices,
        vestPrices: vest
          ? {
              fabrics: Object.fromEntries(vest.kain.pilihan.map((k) => [k.id, Number(vestPrices.fabrics?.[k.id]) || 0])),
              hood: Number(vestPrices.hood) || 0,
              slit: Number(vestPrices.slit) || 0,
              vent: Number(vestPrices.vent) || 0,
              tapes: Object.fromEntries(Object.keys(vest.pita.bahan).map((k) => [k, Number(vestPrices.tapes?.[k]) || 0])),
              edges: Object.fromEntries(Object.keys(vest.bis.letak).map((k) => [k, Number(vestPrices.edges?.[k]) || 0])),
            }
          : item.vestPrices,
        shirtPrices: shirt
          ? {
              ...(model.ownFabrics ? { fabrics: Object.fromEntries(shirt.kain.pilihan.map((k) => [k.id, Number(shirtPrices.fabrics?.[k.id]) || 0])) } : {}),
              collars: Object.fromEntries(shirt.kerah.pilihan.map((k) => [k.id, Number(shirtPrices.collars?.[k.id]) || 0])),
              ...(shirt.ventilasi ? { vent: Number(shirtPrices.vent) || 0 } : {}),
              ...(shirt.lidah_punggung ? { backFlap: Number(shirtPrices.backFlap) || 0 } : {}),
              ...(shirt.ujung_bawah ? { lengthPerCm: Number(shirtPrices.lengthPerCm) || 0, sideSlit: Number(shirtPrices.sideSlit) || 0 } : {}),
              clothBis: Number(shirtPrices.clothBis) || 0,
              clothBisPiece: Number(shirtPrices.clothBisPiece) || 0,
            }
          : item.shirtPrices,
        jerseyPrices: jersey
          ? {
              shirt: Number(jerseyPrices.shirt) || 0,
              shorts: Number(jerseyPrices.shorts) || 0,
              collars: Object.fromEntries(jerseyNecks(model).map((k) => [k.id, Number(jerseyPrices.collars?.[k.id]) || 0])),
              raglan: Number(jerseyPrices.raglan) || 0,
              cuffs: Object.fromEntries(jersey.ujung_lengan.map((u) => [u.id, Number(jerseyPrices.cuffs?.[u.id]) || 0])),
              print: Number(jerseyPrices.print) || 0,
            }
          : item.jerseyPrices,
        poloPrices: polo
          ? {
              fabrics: Object.fromEntries(polo.kain.map((k) => [k.id, Number(poloPrices.fabrics?.[k.id]) || 0])),
              openings: Object.fromEntries(polo.bukaan.map((b) => [b.id, Number(poloPrices.openings?.[b.id]) || 0])),
              cuff: Number(poloPrices.cuff) || 0,
              pocket: Number(poloPrices.pocket) || 0,
              stripe: Number(poloPrices.stripe) || 0,
            }
          : item.poloPrices,
        jaketPrices: jaket
          ? {
              fabrics: Object.fromEntries(jaket.kain.map((k) => [k.id, Number(jaketPrices.fabrics?.[k.id]) || 0])),
              thickness: Object.fromEntries(jaket.pilihan.ketebalan.map((k) => [k.id, Number(jaketPrices.thickness?.[k.id]) || 0])),
              collars: Object.fromEntries(jaket.pilihan.kerah.map((k) => [k.id, Number(jaketPrices.collars?.[k.id]) || 0])),
              hoods: Object.fromEntries(jaket.pilihan.kupluk.filter((k) => k.id !== 'tanpa').map((k) => [k.id, Number(jaketPrices.hoods?.[k.id]) || 0])),
              cuffs: Object.fromEntries(jaket.pilihan.lengan.map((k) => [k.id, Number(jaketPrices.cuffs?.[k.id]) || 0])),
              hems: Object.fromEntries(jaket.pilihan.bawah.map((k) => [k.id, Number(jaketPrices.hems?.[k.id]) || 0])),
            }
          : item.jaketPrices,
        hoodiePrices: hoodie ? { models: Object.fromEntries(hoodie.pilihan.model.map((k) => [k.id, Number(hoodiePrices.models?.[k.id]) || 0])) } : item.hoodiePrices,
        sweaterPrices: model.sweater ? { pocket: Number(sweaterPrices.pocket) || 0 } : item.sweaterPrices,
        lanyardPrices: lanyard
          ? {
              hooks: Object.fromEntries(lanyard.kait.map((k) => [k.id, Number(lanyardPrices.hooks?.[k.id]) || 0])),
              stoppers: Object.fromEntries(lanyard.stopper.map((s) => [s.id, Number(lanyardPrices.stoppers?.[s.id]) || 0])),
            }
          : item.lanyardPrices,
        cutPrices: model.cuts ? { piece: Number(cutPrices.piece) || 0, piping: Number(cutPrices.piping) || 0 } : item.cutPrices,
        colorPrices: { two: Number(colorPrices.two) || 0, more: Number(colorPrices.more) || 0 },
        createdAt: item.createdAt || Date.now(),
      },
      openStudio,
    )
  }

  return (
    <div className="fixed inset-0 z-50 flex h-[100dvh] w-screen flex-col overflow-hidden bg-background font-body text-[13px] text-foreground antialiased select-none">
      <input ref={hangerInput} type="file" accept="image/png,image/*" onChange={onHangerFile} className="hidden" />
      {/* HP & tablet tegak: dua baris (judul + simpan, lalu tombol sisi); layar lebar: satu baris */}
      <header className="z-50 flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2 border-b border-border bg-background/90 px-3 py-2 backdrop-blur-xl lg:h-16 lg:flex-nowrap lg:px-4 lg:py-0">
        <button
          type="button"
          onClick={onClose}
          className="grid size-9 shrink-0 cursor-pointer place-items-center rounded-full text-muted-foreground transition-colors hover:bg-foreground/5 hover:text-foreground"
          title="Tutup editor"
        >
          <X className="size-4" />
        </button>
        <div className="min-w-0 flex-1 lg:flex-none lg:shrink">
          <p className="truncate text-[10px] font-medium tracking-[0.2em] text-muted-foreground uppercase">
            Mockup 3D · {category}{!lanyard && ` · ${zones.length} titik cetak`}
          </p>
          <h1 className="truncate font-display text-lg leading-tight">{name || model.title}</h1>
        </div>

        {/* Baris sendiri di bawah judul (HP & tablet), di tengah header pada layar lebar */}
        <div className="order-last flex w-full shrink-0 justify-center lg:order-none lg:w-auto">
        <div className="flex w-full items-center gap-0.5 rounded-full border border-border bg-card p-1 sm:max-w-md lg:w-auto lg:max-w-none">
          {SIDES.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => {
                setSide(s)
                setSelectedZone(null)
              }}
              className={`flex-1 cursor-pointer rounded-full px-3.5 py-1.5 text-[12px] font-medium whitespace-nowrap transition-colors lg:flex-none ${
                side === s ? 'bg-foreground text-background' : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              {sideName({ model3d: model }, s)}
            </button>
          ))}
        </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => save(true)}
            className="flex h-9 cursor-pointer items-center gap-1.5 rounded-full border border-border bg-card px-3 text-[12px] font-medium whitespace-nowrap transition-colors hover:bg-foreground/5"
            title="Simpan lalu lihat seperti yang dilihat pelanggan"
          >
            <Eye className="size-3.5" />
            <span className="hidden xl:inline">Pratinjau</span>
          </button>
          <button
            type="button"
            onClick={() => save(false)}
            className="flex h-9 cursor-pointer items-center gap-1.5 rounded-full bg-foreground px-4 text-[12px] font-medium whitespace-nowrap text-background transition-colors hover:bg-foreground/85"
          >
            <Save className="size-3.5" />
            Simpan
          </button>
        </div>
      </header>

      {/* HP & tablet tegak: model 3D di atas, pengaturan di bawahnya; layar lebar: berdampingan */}
      <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden lg:flex-row">
        {/* Pratinjau 3D */}
        <main
          className="relative h-[42%] shrink-0 overflow-hidden bg-background lg:h-auto lg:flex-1"
          onPointerDownCapture={onPointerDownCapture}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
        >
          <div ref={box} className="absolute inset-0" />
          {status === 'loading' && (
            <div className="pointer-events-none absolute inset-0 grid place-items-center">
              <div className="flex items-center gap-2 rounded-full border border-border bg-card/90 px-4 py-2 text-xs text-muted-foreground shadow-sm">
                <span className="size-3 animate-spin rounded-full border-2 border-foreground/20 border-t-foreground" />
                Menyiapkan {model.label} 3D…
              </div>
            </div>
          )}
          {status === 'error' && (
            <div className="absolute inset-0 grid place-items-center p-6 text-center text-xs text-muted-foreground">
              Model 3D tidak bisa dimuat. Periksa koneksi lalu buka lagi editor ini.
            </div>
          )}
          {status === 'ready' && (
            <div className="pointer-events-none absolute bottom-3 left-1/2 w-max max-w-[calc(100%-1.5rem)] -translate-x-1/2 rounded-2xl border border-border bg-card/90 px-3.5 py-1.5 text-center text-[11px] leading-snug text-balance text-muted-foreground shadow-sm lg:bottom-4">
              {selectedZone
                ? 'Seret kotak titik untuk memindahkannya · seret di luar kotak untuk memutar baju'
                : isTouch
                  ? 'Geser untuk memutar · dua jari untuk menggeser · ketuk titik di daftar untuk mengatur letaknya'
                  : `Seret untuk memutar · klik kanan untuk menggeser${lanyard ? '' : ' · klik titik di daftar untuk mengatur letaknya'}`}
            </div>
          )}
        </main>

        {/* Pengaturan */}
        <aside className="z-30 flex min-h-0 w-full flex-1 flex-col overflow-y-auto overscroll-contain border-t border-border bg-background lg:w-[360px] lg:flex-none lg:shrink-0 lg:border-t-0 lg:border-l">
          <section className="space-y-3 border-b border-border p-4">
            <div className="flex items-center gap-2">
              <span className="grid size-7 place-items-center rounded-lg bg-secondary text-foreground">
                <Box className="size-3.5" />
              </span>
              <div>
                <p className="text-[12px] font-semibold">Identitas & harga</p>
                <p className="text-[10px] text-muted-foreground">Tampil di {lanyard ? '' : 'rak, '}Studio{lanyard ? ' dan' : ', dan'} form pesanan</p>
              </div>
            </div>

            <label className="block">
              <span className="mb-1 block text-[11px] font-semibold">Nama model</span>
              <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Contoh: Kaos Combed 30s" className={field} />
            </label>

            <div className="grid grid-cols-2 gap-2.5">
              <label className="block">
                <span className="mb-1 block text-[11px] font-semibold">Kategori</span>
                <select value={category} onChange={(e) => setCategory(e.target.value)} className={field}>
                  {(CATEGORIES.includes(category) ? CATEGORIES : [category, ...CATEGORIES]).map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="mb-1 block text-[11px] font-semibold">Harga dasar (Rp)</span>
                <input
                  type="number"
                  min={0}
                  step={1000}
                  value={basePrice}
                  onChange={(e) => setBasePrice(Number(e.target.value))}
                  className={`${field} tabular-nums`}
                />
              </label>
            </div>
            {model.jersey && !basePrice && (
              <p className="rounded-xl border border-border bg-secondary px-3 py-2 text-[11px] font-semibold">
                Belum tampil untuk pembeli. Isi harga dasar lalu simpan, jersey langsung muncul di rak.
              </p>
            )}

            {lanyard && (
              <p className="rounded-xl border border-border bg-secondary px-3 py-2 text-[11px] font-semibold">
                Tidak digantung di rak: menunggu etalase khusus lanyard, topi, dan lainnya. Sementara itu dibuka dari Dasbor lewat “Buka di Kanvas Desain”.
              </p>
            )}

            {(model.polo || model.jaket || model.hoodie || model.sweater) && !basePrice && (
              <p className="rounded-xl border border-border bg-secondary px-3 py-2 text-[11px] font-semibold">
                Pembeli baru melihat fotonya di rak. Isi harga dasar lalu simpan, {model.label} langsung bisa didesain.
              </p>
            )}

            <label className="block">
              <span className="mb-1 block text-[11px] font-semibold">Deskripsi</span>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={3}
                placeholder="Kalimat singkat yang tampil di rak"
                className={`${field} resize-none leading-relaxed`}
              />
            </label>

            <label className="flex items-center justify-between gap-3">
              <span>
                <span className="block text-[11px] font-semibold">Warna dasar {lanyard ? 'tali' : 'kain'}</span>
                <span className="block text-[10px] text-muted-foreground">Warna awal saat pelanggan membuka {model.label}</span>
              </span>
              <span className="flex items-center gap-2 rounded-full border border-border bg-card py-1 pr-3 pl-1">
                <input
                  type="color"
                  value={baseColor}
                  onChange={(e) => setBaseColor(e.target.value)}
                  className="size-6 cursor-pointer rounded-full border-0 bg-transparent p-0"
                  aria-label="Warna dasar"
                />
                <span className="text-[11px] font-medium tabular-nums uppercase">{baseColor}</span>
              </span>
            </label>

            <div className="space-y-2 rounded-xl border border-border bg-secondary p-3">
              <span className="block text-[11px] font-semibold">Potongan harga satuan (diskon kuantitas)</span>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    ['Min. 12 pcs', d12, setD12],
                    ['Min. 50 pcs', d50, setD50],
                    ['Min. 100 pcs', d100, setD100],
                  ] as const
                ).map(([label, value, set]) => (
                  <label key={label} className="block">
                    <span className="mb-0.5 block text-[10px] text-muted-foreground">{label}</span>
                    <input
                      type="number"
                      min={0}
                      step={1000}
                      value={value}
                      onChange={(e) => set(Number(e.target.value))}
                      className="w-full rounded-lg border border-border bg-card px-2 py-1.5 text-xs font-bold tabular-nums outline-none focus:border-foreground/40"
                    />
                  </label>
                ))}
              </div>
            </div>

            {!lanyard && <div className="space-y-2 rounded-xl border border-border bg-secondary p-3">
              <div>
                <span className="block text-[11px] font-semibold">Tambahan harga kain lebih dari 1 warna</span>
                <span className="block text-[10px] text-muted-foreground">
                  Per pcs, bila pelanggan memakai warna kain berbeda (mis. badan & lengan).
                  {model.slots.some((s) => NON_FABRIC_SLOTS.includes(s.key)) &&
                    ` ${model.slots.filter((s) => NON_FABRIC_SLOTS.includes(s.key)).map((s) => s.label).join(' & ')} tidak dihitung.`}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    ['two', '2 warna'],
                    ['more', '3 warna atau lebih'],
                  ] as const
                ).map(([k, label]) => (
                  <label key={k} className="block">
                    <span className="mb-0.5 block text-[10px] text-muted-foreground">{label} (+Rp)</span>
                    <input
                      type="number"
                      min={0}
                      step={1000}
                      value={colorPrices[k] ?? 0}
                      onChange={(e) => setColorPrices((p) => ({ ...p, [k]: Number(e.target.value) }))}
                      className="w-full rounded-lg border border-border bg-card px-2 py-1.5 text-xs font-bold tabular-nums outline-none focus:border-foreground/40"
                    />
                  </label>
                ))}
              </div>
            </div>}
          </section>

          {/* Foto & katalog hanya tampil lewat rak: lanyard menunggu etalasenya sendiri */}
          {!lanyard && <section className="space-y-2.5 border-b border-border p-4">
            <div>
              <p className="text-[12px] font-semibold">Foto gantungan untuk rak beranda</p>
              <p className="text-[10px] text-muted-foreground">
                PNG transparan {model.label} di gantungan. Depan & samping untuk rak; belakang untuk tampilan detail
                (kosong = pakai depan). Tanpa foto depan = ilustrasi bawaan.
              </p>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  ['front', 'Depan', hangerFront, setHangerFront],
                  ['side', 'Samping', hangerSide, setHangerSide],
                  ['back', 'Belakang', hangerBack, setHangerBack],
                ] as const
              ).map(([target, label, src, set]) => (
                <div key={target} className="rounded-xl border border-border bg-card p-2">
                  <span className="mb-1.5 block text-[11px] font-semibold">{label}</span>
                  {src ? (
                    <div className="group relative flex h-28 items-center justify-center overflow-hidden rounded-lg border border-border bg-secondary">
                      <img src={assetUrl(src)} alt={`Gantungan ${label}`} className="h-full w-full object-contain p-1" />
                      <div className="absolute inset-0 flex items-center justify-center gap-1.5 bg-foreground/50 opacity-0 transition-opacity group-hover:opacity-100">
                        <button type="button" onClick={() => pickHanger(target)} className="cursor-pointer rounded bg-card px-2 py-1 text-[10px] font-bold">
                          Ganti
                        </button>
                        <button type="button" onClick={() => set(undefined)} className="cursor-pointer rounded bg-destructive px-2 py-1 text-[10px] font-bold text-white">
                          Hapus
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => pickHanger(target)}
                      className="flex h-28 w-full cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed border-border bg-secondary/50 p-2 text-center transition-colors hover:border-foreground/30 hover:bg-foreground/5"
                    >
                      <Upload className="mb-1 size-5" />
                      <span className="text-[11px] font-bold">Unggah {label}</span>
                      <span className="mt-0.5 text-[9px] text-muted-foreground">PNG + gantungan</span>
                    </button>
                  )}
                </div>
              ))}
            </div>
          </section>}

          {!lanyard && <CatalogPhotosEditor value={catalogPhotos} onChange={setCatalogPhotos} />}

          {sleeves.length > 1 && (
            <section className="space-y-2 border-b border-border p-4">
              <div>
                <p className="text-[12px] font-semibold">Tambahan harga per lengan</p>
                <p className="text-[10px] text-muted-foreground">Ditambahkan ke harga dasar per pcs sesuai lengan pilihan pelanggan. Ketuk satu lengan untuk melihatnya di pratinjau.</p>
              </div>
              <div className="space-y-1.5">
                {sleeves.map((s) => (
                  <div
                    key={s}
                    onClick={() => setPreview(s)}
                    className={`flex cursor-pointer items-center justify-between gap-2 rounded-xl border bg-card px-2.5 py-2 transition-colors ${
                      preview === s ? 'border-foreground ring-1 ring-foreground/20' : 'border-border hover:border-foreground/30'
                    }`}
                  >
                    <span className="min-w-0 truncate text-[12px] font-semibold">{SLEEVE_LABEL[s]}</span>
                    <span className="flex items-center gap-1 rounded-lg border border-border bg-background px-1.5 py-1 text-[11px] tabular-nums">
                      <span className="text-muted-foreground">+Rp</span>
                      <input
                        type="number"
                        min={0}
                        step={1000}
                        value={sleevePrices[s] ?? 0}
                        onClick={(e) => e.stopPropagation()}
                        onChange={(e) => setSleevePrices((p) => ({ ...p, [s]: Number(e.target.value) }))}
                        className="w-16 bg-transparent text-right font-bold outline-none"
                        aria-label={`Tambahan harga ${SLEEVE_LABEL[s]}`}
                      />
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}

          {model.reflective && (
            <section className="space-y-2 border-b border-border p-4">
              <div>
                <p className="text-[12px] font-semibold">Harga pita reflektif</p>
                <p className="text-[10px] text-muted-foreground">Ditambahkan ke harga per pcs: pita melingkar untuk setiap letak yang dipilih (dada, pinggang, lengan, bahu), potongan pita untuk setiap potongan berapa pun panjangnya.</p>
              </div>
              <div className="flex items-center justify-between gap-2 rounded-xl border border-border bg-card px-2.5 py-2">
                <span className="min-w-0 truncate text-[12px] font-semibold">Melingkar, per letak</span>
                <span className="flex items-center gap-1 rounded-lg border border-border bg-background px-1.5 py-1 text-[11px] tabular-nums">
                  <span className="text-muted-foreground">+Rp</span>
                  <input
                    type="number"
                    min={0}
                    step={1000}
                    value={reflectivePrice}
                    onChange={(e) => setReflectivePrice(Number(e.target.value))}
                    className="w-16 bg-transparent text-right font-bold outline-none"
                    aria-label="Tambahan harga pita reflektif per letak"
                  />
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 rounded-xl border border-border bg-card px-2.5 py-2">
                <span className="min-w-0 truncate text-[12px] font-semibold">Potongan, per potongan</span>
                <span className="flex items-center gap-1 rounded-lg border border-border bg-background px-1.5 py-1 text-[11px] tabular-nums">
                  <span className="text-muted-foreground">+Rp</span>
                  <input
                    type="number"
                    min={0}
                    step={1000}
                    value={reflectivePiecePrice}
                    onChange={(e) => setReflectivePiecePrice(Number(e.target.value))}
                    className="w-16 bg-transparent text-right font-bold outline-none"
                    aria-label="Harga satu potongan pita reflektif"
                  />
                </span>
              </div>
            </section>
          )}

          {pockets && (
            <section className="space-y-2 border-b border-border p-4">
              <div>
                <p className="text-[12px] font-semibold">Harga saku</p>
                <p className="text-[10px] text-muted-foreground">
                  Harga per saku; saku kanan & kiri dihitung 2. Susunan awal ({model.pockets!.list.map((e) => `${e.pasangan ? 2 : 1} ${lowerFirst(pocketName(model, e))}`).join(' + ')}) sudah termasuk harga {model.label}. Bila pelanggan menambah atau mengganti saku, hanya selisihnya yang ditambahkan per pcs. Mengurangi saku tidak mengurangi harga.
                </p>
              </div>
              {pockets.jenis.map((k) => (
                <div key={k.id} className="flex items-center justify-between gap-2 rounded-xl border border-border bg-card px-2.5 py-1.5">
                  <span className="flex min-w-0 items-center gap-2">
                    <img src={assetUrl(model.baseUrl + k.gambar)} alt="" className="size-8 shrink-0 rounded-lg border border-border object-cover" />
                    <span className="min-w-0 text-[12px] leading-tight font-semibold">{k.nama}</span>
                  </span>
                  <PriceInput plus={false} value={pocketPrices.kinds?.[k.id] ?? 0} onChange={(v) => setPocketPrices((p) => ({ ...p, kinds: { ...p.kinds, [k.id]: v } }))} label={`Harga ${k.nama}`} />
                </div>
              ))}
              <p className="pt-1.5 text-[10px] font-medium tracking-[0.18em] text-muted-foreground uppercase">Pengunci tutup, per saku</p>
              {lockIds.map((id) => (
                <div key={id} className="flex items-center justify-between gap-2 rounded-xl border border-border bg-card px-2.5 py-2">
                  <span className="min-w-0 truncate text-[12px] font-semibold">{pockets.kunci[id]}</span>
                  <PriceInput value={pocketPrices.locks?.[id] ?? 0} onChange={(v) => setPocketPrices((p) => ({ ...p, locks: { ...p.locks, [id]: v } }))} label={`Tambahan harga pengunci ${pockets.kunci[id]}`} />
                </div>
              ))}
              {pockets.sambungan && (
                <>
                  <p className="pt-1.5 text-[10px] font-medium tracking-[0.18em] text-muted-foreground uppercase">Warna kain saku</p>
                  <div className="flex items-center justify-between gap-2 rounded-xl border border-border bg-card px-2.5 py-2">
                    <span className="min-w-0 text-[12px] leading-tight font-semibold">Lebih dari satu warna, per saku</span>
                    <PriceInput value={pocketPrices.colors ?? 0} onChange={(v) => setPocketPrices((p) => ({ ...p, colors: v }))} label="Tambahan harga saku lebih dari satu warna" />
                  </div>
                </>
              )}
              {!model.jaket && <p className="text-[10px] text-muted-foreground">Sablon atau bordir di atas saku memakai harga titik {zones.filter((z) => z.id === priceZone(model, 'kiri') || z.id === priceZone(model, 'kanan')).map((z) => z.name).join(' dan ')} di bagian Titik cetak & harga.</p>}
            </section>
          )}

          {vest && (
            <OptionPrices
              title="Harga pilihan rompi"
              hint="Ditambahkan ke harga dasar per pcs bila pelanggan memilihnya. Kerah, tengah depan, kain penutup, dan lidah bahu tidak menambah harga."
              note="Pita kiri & kanan dihitung satu garis."
              groups={[
                ['Bahan kain', vest.kain.pilihan.map((k) => [k.nama, vestPrices.fabrics?.[k.id], (v) => setVestPrices((p) => ({ ...p, fabrics: { ...p.fabrics, [k.id]: v } }))])],
                [
                  'Tambahan',
                  [
                    [vest.kupluk.nama, vestPrices.hood, (v) => setVestPrices((p) => ({ ...p, hood: v }))],
                    [vest.belahan.nama, vestPrices.slit, (v) => setVestPrices((p) => ({ ...p, slit: v }))],
                    ['Ventilasi punggung', vestPrices.vent, (v) => setVestPrices((p) => ({ ...p, vent: v }))],
                  ],
                ],
                ['Bis & pita, per garis', Object.entries(vest.pita.bahan).map(([id, b]) => [b.nama, vestPrices.tapes?.[id], (v) => setVestPrices((p) => ({ ...p, tapes: { ...p.tapes, [id]: v } }))])],
                ['Reflektif di tepi, per letak', Object.entries(vest.bis.letak).map(([id, nama]) => [nama, vestPrices.edges?.[id], (v) => setVestPrices((p) => ({ ...p, edges: { ...p.edges, [id]: v } }))])],
              ]}
            />
          )}

          {shirt && (
            <OptionPrices
              title={`Harga pilihan ${model.label}`}
              hint={`Ditambahkan ke harga dasar per pcs bila pelanggan memilihnya. ${shirt.lidah_bahu ? 'Melepas lidah bahu tidak mengubah harga; harga tiap bahan mengikuti daftar kain.' : 'Ujung bawah melengkung atau lurus tidak mengubah harga.'}`}
              note="Bis di dada, pinggang, lengan, dan bahu masing-masing dihitung satu letak."
              groups={[
                ...(model.ownFabrics ? [optionGroup('Bahan kain', shirt.kain.pilihan.map((k) => [k.nama, shirtPrices.fabrics?.[k.id], (v) => setShirtPrices((p) => ({ ...p, fabrics: { ...p.fabrics, [k.id]: v } }))]))] : []),
                ['Kerah', shirt.kerah.pilihan.map((k) => [k.nama, shirtPrices.collars?.[k.id], (v) => setShirtPrices((p) => ({ ...p, collars: { ...p.collars, [k.id]: v } }))])],
                ...(shirt.ventilasi
                  ? [
                      optionGroup('Punggung', [
                        ['Ventilasi punggung', shirtPrices.vent, (v) => setShirtPrices((p) => ({ ...p, vent: v }))],
                        ['Lidah punggung, per buah', shirtPrices.backFlap, (v) => setShirtPrices((p) => ({ ...p, backFlap: v }))],
                      ]),
                    ]
                  : []),
                ...(shirt.ujung_bawah
                  ? [
                      optionGroup('Ujung bawah', [
                        ['Dipanjangkan, per cm', shirtPrices.lengthPerCm, (v) => setShirtPrices((p) => ({ ...p, lengthPerCm: v }))],
                        ['Belahan samping', shirtPrices.sideSlit, (v) => setShirtPrices((p) => ({ ...p, sideSlit: v }))],
                      ]),
                    ]
                  : []),
                [
                  'Bis kain',
                  [
                    ['Melingkar, per letak', shirtPrices.clothBis, (v) => setShirtPrices((p) => ({ ...p, clothBis: v }))],
                    ['Potongan, per potongan', shirtPrices.clothBisPiece, (v) => setShirtPrices((p) => ({ ...p, clothBisPiece: v }))],
                  ],
                ],
              ]}
            />
          )}

          {jersey && (
            <>
              <section className="space-y-2 border-b border-border p-4">
                <div>
                  <p className="text-[12px] font-semibold">Harga kalau tidak satu setel</p>
                  <p className="text-[10px] text-muted-foreground">Harga dasar di atas untuk satu setel (baju dan celana). Rp 0 = sama dengan harga satu setel.</p>
                </div>
                {(
                  [
                    ['shirt', 'Baju saja'],
                    ['shorts', 'Celana saja'],
                  ] as const
                ).map(([k, label]) => (
                  <div key={k} className="flex items-center justify-between gap-2 rounded-xl border border-border bg-card px-2.5 py-2">
                    <span className="min-w-0 truncate text-[12px] font-semibold">{label}</span>
                    <PriceInput plus={false} value={jerseyPrices[k] ?? 0} onChange={(v) => setJerseyPrices((p) => ({ ...p, [k]: v }))} label={`Harga ${label}`} />
                  </div>
                ))}
              </section>
              <OptionPrices
                title="Harga pilihan jersey"
                hint="Ditambahkan ke harga per pcs untuk setiap pilihan yang dipakai pelanggan."
                note="Rp 0 = tanpa tambahan. Harga nama, nomor, dan logo diatur per titik di bawah."
                groups={[
                  optionGroup('Kerah', jerseyNecks(model).map((k) => [k.nama, jerseyPrices.collars?.[k.id], (v) => setJerseyPrices((p) => ({ ...p, collars: { ...p.collars, [k.id]: v } }))])),
                  optionGroup('Potongan', [['Raglan', jerseyPrices.raglan, (v) => setJerseyPrices((p) => ({ ...p, raglan: v }))]]),
                  optionGroup('Ujung lengan', jersey.ujung_lengan.map((u) => [u.nama, jerseyPrices.cuffs?.[u.id], (v) => setJerseyPrices((p) => ({ ...p, cuffs: { ...p.cuffs, [u.id]: v } }))])),
                  optionGroup('Printing', [['Cetak motif', jerseyPrices.print, (v) => setJerseyPrices((p) => ({ ...p, print: v }))]]),
                ]}
              />
            </>
          )}

          {polo && (
            <OptionPrices
              title="Harga pilihan kaos polo"
              hint="Ditambahkan ke harga dasar per pcs untuk setiap pilihan yang dipakai pelanggan."
              note="Rp 0 = tanpa tambahan. Garis di kerah dan di rib lengan masing-masing dihitung satu letak."
              groups={[
                optionGroup('Bahan kain', poloFabrics(model).map((k) => [k.nama, poloPrices.fabrics?.[k.id], (v) => setPoloPrices((p) => ({ ...p, fabrics: { ...p.fabrics, [k.id]: v } }))])),
                optionGroup('Bagian depan', polo.bukaan.map((b) => [b.nama, poloPrices.openings?.[b.id], (v) => setPoloPrices((p) => ({ ...p, openings: { ...p.openings, [b.id]: v } }))])),
                optionGroup('Tambahan', [
                  ['Ujung lengan rib', poloPrices.cuff, (v) => setPoloPrices((p) => ({ ...p, cuff: v }))],
                  ['Saku dada', poloPrices.pocket, (v) => setPoloPrices((p) => ({ ...p, pocket: v }))],
                  ['Garis rajutan, per letak', poloPrices.stripe, (v) => setPoloPrices((p) => ({ ...p, stripe: v }))],
                ]),
              ]}
            />
          )}

          {jaket && (
            <OptionPrices
              title="Harga pilihan jaket"
              hint="Ditambahkan ke harga dasar per pcs untuk setiap pilihan yang dipakai pelanggan."
              note="Rp 0 = tanpa tambahan. Harga sakunya di bagian Harga saku."
              groups={[
                optionGroup('Bahan kain', jaket.kain.map((k) => [k.nama, jaketPrices.fabrics?.[k.id], (v) => setJaketPrices((p) => ({ ...p, fabrics: { ...p.fabrics, [k.id]: v } }))])),
                optionGroup('Ketebalan', jaket.pilihan.ketebalan.map((k) => [k.nama, jaketPrices.thickness?.[k.id], (v) => setJaketPrices((p) => ({ ...p, thickness: { ...p.thickness, [k.id]: v } }))])),
                optionGroup('Kerah', jaket.pilihan.kerah.map((k) => [k.nama, jaketPrices.collars?.[k.id], (v) => setJaketPrices((p) => ({ ...p, collars: { ...p.collars, [k.id]: v } }))])),
                optionGroup('Kupluk', jaket.pilihan.kupluk.filter((k) => k.id !== 'tanpa').map((k) => [k.nama, jaketPrices.hoods?.[k.id], (v) => setJaketPrices((p) => ({ ...p, hoods: { ...p.hoods, [k.id]: v } }))])),
                optionGroup('Ujung lengan', jaket.pilihan.lengan.map((k) => [k.nama, jaketPrices.cuffs?.[k.id], (v) => setJaketPrices((p) => ({ ...p, cuffs: { ...p.cuffs, [k.id]: v } }))])),
                optionGroup('Bagian bawah', jaket.pilihan.bawah.map((k) => [k.nama, jaketPrices.hems?.[k.id], (v) => setJaketPrices((p) => ({ ...p, hems: { ...p.hems, [k.id]: v } }))])),
              ]}
            />
          )}

          {hoodie && (
            <OptionPrices
              title="Harga pilihan hoodie"
              hint="Ditambahkan ke harga dasar per pcs menurut model yang dipilih pelanggan."
              note="Rp 0 = tanpa tambahan."
              groups={[optionGroup('Model', hoodie.pilihan.model.map((k) => [k.nama, hoodiePrices.models?.[k.id], (v) => setHoodiePrices((p) => ({ ...p, models: { ...p.models, [k.id]: v } }))]))]}
            />
          )}

          {model.sweater && (
            <OptionPrices
              title="Harga pilihan sweater"
              hint="Ditambahkan ke harga dasar per pcs bila dipilih pelanggan."
              note="Rp 0 = tanpa tambahan."
              groups={[optionGroup('Tambahan', [['Saku kanguru', sweaterPrices.pocket, (v) => setSweaterPrices({ pocket: v })]])]}
            />
          )}

          {lanyard && (
            <OptionPrices
              title="Harga pilihan lanyard"
              hint={`Ditambahkan ke harga dasar per pcs bila dipilih pelanggan. ${LANYARD_SIZE}; cetak di semua sisinya sudah termasuk harga dasar.`}
              note="Rp 0 = tanpa tambahan."
              groups={[
                optionGroup('Kait', lanyard.kait.map((k) => [k.nama, lanyardPrices.hooks?.[k.id], (v) => setLanyardPrices((p) => ({ ...p, hooks: { ...p.hooks, [k.id]: v } }))])),
                optionGroup('Stopper', lanyard.stopper.map((s) => [s.nama, lanyardPrices.stoppers?.[s.id], (v) => setLanyardPrices((p) => ({ ...p, stoppers: { ...p.stoppers, [s.id]: v } }))])),
              ]}
            />
          )}

          {model.cuts && (
            <OptionPrices
              title="Harga potongan warna"
              hint="Ditambahkan ke harga per pcs. Yang dihitung hanya potongan kain yang diberi warna sendiri."
              note="Tambahan harga kain lebih dari 1 warna tetap dihitung terpisah."
              groups={[
                optionGroup('Potongan warna', [
                  ['Per potongan kain', cutPrices.piece, (v) => setCutPrices((p) => ({ ...p, piece: v }))],
                  ...(cutPiping(model) ? [['Bis di garisnya, per garis', cutPrices.piping, (v: number) => setCutPrices((p) => ({ ...p, piping: v }))] as PriceRow] : []),
                ]),
              ]}
            />
          )}

          {model.bis && (
            <section className="space-y-2 border-b border-border p-4">
              <div>
                <p className="text-[12px] font-semibold">Harga bis</p>
                <p className="text-[10px] text-muted-foreground">Ditambahkan ke harga per pcs untuk setiap letak bis yang dipilih pelanggan. Bis saku dihitung sekali untuk semua saku di letak itu, bis lengan per baris.</p>
              </div>
              {(
                [
                  ['edge', 'Tepi jas (kerah, lapel, kelim)'],
                  ['pocketsTop', 'Saku atas (dada)'],
                  ['pocketsBottom', 'Saku bawah'],
                  ['sleeveRow', 'Lengan, per baris'],
                ] as const
              ).map(([k, label]) => (
                <div key={k} className="flex items-center justify-between gap-2 rounded-xl border border-border bg-card px-2.5 py-2">
                  <span className="min-w-0 truncate text-[12px] font-semibold">{label}</span>
                  <PriceInput value={bisPrices[k] ?? 0} onChange={(v) => setBisPrices((p) => ({ ...p, [k]: v }))} label={`Harga bis ${label}`} />
                </div>
              ))}
            </section>
          )}

          {model.effects && (
            <section className="space-y-2 border-b border-border p-4">
              <div>
                <p className="text-[12px] font-semibold">Tambahan harga per teknik</p>
                <p className="text-[10px] text-muted-foreground">Ditambahkan ke harga titik cetak, untuk tiap gambar. Rp 0 = tanpa tambahan; “Tanpa efek” selalu tanpa tambahan.</p>
              </div>
              <div className="space-y-1.5">
                {FINISHES.map((f) => (
                  <label key={f} className="flex items-center justify-between gap-2 rounded-xl border border-border bg-card px-2.5 py-2">
                    <span className="min-w-0 truncate text-[12px] font-semibold">{FINISH_LABEL[f]}</span>
                    <span className="flex items-center gap-1 rounded-lg border border-border bg-background px-1.5 py-1 text-[11px] tabular-nums">
                      <span className="text-muted-foreground">+Rp</span>
                      <input
                        type="number"
                        min={0}
                        step={1000}
                        value={finishPrices[f] ?? 0}
                        onChange={(e) => setFinishPrices((p) => ({ ...p, [f]: Number(e.target.value) }))}
                        className="w-16 bg-transparent text-right font-bold outline-none"
                        aria-label={`Tambahan harga ${FINISH_LABEL[f]}`}
                      />
                    </span>
                  </label>
                ))}
              </div>
            </section>
          )}

          {!lanyard && <section className="space-y-2 p-4">
            <div>
              <p className="text-[12px] font-semibold">Titik cetak & harga</p>
              <p className="text-[10px] text-muted-foreground">
                Ubah nama dan harga tiap titik. Ketuk satu titik untuk mengatur ukurannya, lalu seret kotaknya di model 3D untuk memindahkan. Ketuk Tambah untuk membuat titik baru di sisi itu.
              </p>
            </div>
            {SIDES.filter((s) => model.info.pola[SIDE_POLA[s]]).map((s) => {
              const list = zones.filter((z) => z.side === s)
              return (
                <div key={s} className="space-y-1.5">
                  <div className="flex items-end justify-between gap-2 pt-1.5">
                    <p className="text-[10px] font-medium tracking-[0.18em] text-muted-foreground uppercase">{sideName({ model3d: model }, s)}</p>
                    <button
                      type="button"
                      onClick={() => addZone(s)}
                      aria-label={`Tambah titik di sisi ${sideName({ model3d: model }, s)}`}
                      className="flex shrink-0 cursor-pointer items-center gap-1 rounded-full border border-border bg-card px-2.5 py-1 text-[10px] font-medium hover:border-foreground/35"
                    >
                      <Plus className="size-3" /> Tambah
                    </button>
                  </div>
                  {list.map((z) => {
                    const on = selectedZone === z.id
                    return (
                      <div
                        key={z.id}
                        onClick={() => pickZone(z)}
                        className={`cursor-pointer rounded-xl border p-2.5 transition-colors ${
                          on ? 'border-foreground bg-card ring-1 ring-foreground/20' : 'border-border bg-card hover:border-foreground/30'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <input
                            value={z.name}
                            onClick={(e) => e.stopPropagation()}
                            onChange={(e) => updateZone(z.id, { name: e.target.value })}
                            className="min-w-0 flex-1 rounded-lg border border-transparent bg-transparent px-1.5 py-1 text-[12px] font-semibold outline-none hover:border-border focus:border-foreground/40"
                            aria-label="Nama titik cetak"
                          />
                          <span className="flex items-center gap-1 rounded-lg border border-border bg-background px-1.5 py-1 text-[11px] tabular-nums">
                            <span className="text-muted-foreground">Rp</span>
                            <input
                              type="number"
                              min={0}
                              step={1000}
                              value={z.price}
                              onClick={(e) => e.stopPropagation()}
                              onChange={(e) => updateZone(z.id, { price: Number(e.target.value) })}
                              className="w-16 bg-transparent text-right font-bold outline-none"
                              aria-label="Harga titik cetak"
                            />
                          </span>
                        </div>
                        <p className="mt-1 px-1.5 text-[10px] text-muted-foreground">
                          Maks. {z.maxSizeCm ?? '—'} · {rupiah(z.price)} per pcs
                          {z.added ? ' · titik tambahan' : z.custom && ' · letak diatur sendiri'}
                          {sleeves.length > 1 && longOnly(z) && ' · hanya lengan 3/4 & panjang'}
                        </p>
                        {on && !viewZones.some((x) => x.id === z.id) && (
                          <p className="mt-2.5 border-t border-border px-1.5 pt-2.5 text-[10px] text-muted-foreground">
                            Titik ini tidak ada di lengan yang sedang dipratinjau. Pilih lengan yang lebih panjang untuk mengaturnya.
                          </p>
                        )}
                        {on && viewZones.some((x) => x.id === z.id) && (
                          <div onClick={(e) => e.stopPropagation()} className="mt-2.5 space-y-2 border-t border-border px-1.5 pt-2.5">
                            <div className="grid grid-cols-2 gap-2">
                              {(['w', 'h'] as const).map((dim) => {
                                const size = zoneCm(shownOf(z))
                                return (
                                  <label key={dim} className="block">
                                    <span className="mb-0.5 block text-[10px] text-muted-foreground">{dim === 'w' ? 'Lebar' : 'Tinggi'} (cm)</span>
                                    <input
                                      type="number"
                                      min={1}
                                      step={0.5}
                                      value={cmNum(size[dim])}
                                      onChange={(e) => {
                                        const v = Number(e.target.value)
                                        if (v > 0) resizeZone(z, dim === 'w' ? v : size.w, dim === 'h' ? v : size.h)
                                      }}
                                      className="w-full rounded-lg border border-border bg-background px-2 py-1.5 text-xs font-bold tabular-nums outline-none focus:border-foreground/40"
                                    />
                                  </label>
                                )
                              })}
                            </div>
                            {(() => {
                              const shown = viewZones.find((x) => x.id === z.id)
                              if (!shown) return null
                              const off = zoneOffsetCm(view, shown)
                              const from = z.pola ? 'pinggang' : z.side === 'left' || z.side === 'right' ? 'bahu' : 'leher'
                              return (
                                <div className="grid grid-cols-2 gap-2">
                                  <label className="block">
                                    <span className="mb-0.5 block text-[10px] text-muted-foreground">Ke garis tengah (cm)</span>
                                    <input
                                      type="number"
                                      min={0}
                                      step={0.5}
                                      value={cmNum(Math.abs(off.dx))}
                                      onChange={(e) => {
                                        const v = Number(e.target.value)
                                        if (v >= 0) placeZone(z, off.dx < 0 ? -v : v, off.dy)
                                      }}
                                      className="w-full rounded-lg border border-border bg-background px-2 py-1.5 text-xs font-bold tabular-nums outline-none focus:border-foreground/40"
                                    />
                                  </label>
                                  <label className="block">
                                    <span className="mb-0.5 block text-[10px] text-muted-foreground">Turun dari {from} (cm)</span>
                                    <input
                                      type="number"
                                      step={0.5}
                                      value={cmNum(off.dy)}
                                      onChange={(e) => {
                                        const v = Number(e.target.value)
                                        if (Number.isFinite(v)) placeZone(z, off.dx, v)
                                      }}
                                      className="w-full rounded-lg border border-border bg-background px-2 py-1.5 text-xs font-bold tabular-nums outline-none focus:border-foreground/40"
                                    />
                                  </label>
                                </div>
                              )
                            })()}
                            <p className="text-[10px] leading-snug text-muted-foreground">
                              Penggaris cm muncul di baju (0 = garis tengah & {z.pola ? 'pinggang' : z.side === 'left' || z.side === 'right' ? 'bahu' : 'leher'}). Saat diseret, titik menempel ke titik lain yang sejajar atau simetris; garis oranye menandakan sudah sejajar.
                            </p>
                            <div className="flex items-center justify-between gap-2">
                              <span className="flex items-center gap-1.5 text-[10px] text-muted-foreground">
                                <Move className="size-3" /> Seret kotaknya di model 3D untuk memindahkan
                              </span>
                              {z.added && (
                                <button
                                  type="button"
                                  onClick={() => removeZone(z.id)}
                                  className="flex shrink-0 cursor-pointer items-center gap-1 rounded-full border border-border px-2 py-1 text-[10px] font-medium hover:border-foreground/35"
                                >
                                  <Trash2 className="size-3" /> Hapus titik
                                </button>
                              )}
                              {z.custom && !z.added && (
                                <button
                                  type="button"
                                  onClick={() => resetZone(z.id)}
                                  className="flex shrink-0 cursor-pointer items-center gap-1 rounded-full border border-border px-2 py-1 text-[10px] font-medium hover:border-foreground/35"
                                >
                                  <RotateCcw className="size-3" /> Bawaan
                                </button>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              )
            })}
          </section>}
        </aside>
      </div>
    </div>
  )
}
