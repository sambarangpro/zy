// ==========================================================
// Editor owner untuk mockup 3D bawaan (kaos, PDH). Tidak ada foto atau masker yang
// diunggah: bentuk dan letak titik cetak sudah dari modelnya. Yang diatur di sini
// hanya nama, kategori, deskripsi, warna dasar, harga, diskon, dan harga tiap titik.
// Pratinjau 3D-nya memakai penampil yang sama dengan Studio pelanggan.
// ==========================================================
import { useEffect, useMemo, useRef, useState } from 'react'
import { Box, Eye, Save, Upload, X } from 'lucide-react'
import type { MockupTemplate, PrintZone, ViewSide } from '@/types'
import { MODELS_3D, modelVariant, SIDE_VIEW, SLEEVE_LABEL, sleevesOf, zones3d, type Model3DKey, type SleeveId, type Viewer3D } from '@/lib/model3d'
import { SIDE_LABEL, zonesOf3D } from '@/lib/catalog'
import { isTouch } from '@/lib/utils'
import { FINISHES, FINISH_LABEL, type Finish } from '@/lib/design'
import { applyColors, createViewer, drawDesign3D, turnTo } from '@/features/studio/render3d'

interface Props {
  item: MockupTemplate
  onClose: () => void
  /** Simpan; `openStudio` = lanjut buka kanvas pelanggan setelah tersimpan. */
  onSave: (mockup: MockupTemplate, openStudio: boolean) => void
}

const SIDES: ViewSide[] = ['front', 'back', 'left', 'right']

const CATEGORIES = ['Kaos / T-Shirt', 'Polo Shirt', 'Kemeja PDH/PDL', 'Kemeja Formal', 'Jaket / Hoodie', 'Rompi K3', 'Jas / Blazer']

const rupiah = (n: number) => 'Rp ' + (n || 0).toLocaleString('id-ID')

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
      job = import('@/features/studio/render3d').then((m) => m.render3DFront(model, { body: color }, 480))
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

/** Baca foto gantungan, perkecil ke maks. 1200 px, simpan sebagai WebP transparan (puluhan KB, bukan MB)
 *  supaya file data situs tetap ringan di HP. Browser yang tak bisa menulis WebP tetap dapat PNG. */
function readHangerPhoto(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('Gagal membaca file'))
    reader.onload = () => {
      const raw = reader.result as string
      const img = new Image()
      img.onerror = () => reject(new Error('File bukan gambar'))
      img.onload = () => {
        const MAX = 1200
        const k = Math.min(1, MAX / Math.max(img.naturalWidth, img.naturalHeight))
        const c = document.createElement('canvas')
        c.width = Math.round(img.naturalWidth * k)
        c.height = Math.round(img.naturalHeight * k)
        const ctx = c.getContext('2d')
        if (!ctx) return resolve(raw)
        ctx.drawImage(img, 0, 0, c.width, c.height)
        const webp = c.toDataURL('image/webp', 0.9)
        resolve(webp.startsWith('data:image/webp') ? webp : c.toDataURL('image/png'))
      }
      img.src = raw
    }
    reader.readAsDataURL(file)
  })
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
  const [preview, setPreview] = useState<SleeveId | undefined>(sleeves[0])
  const [shownSleeve, setShownSleeve] = useState<SleeveId | undefined>(sleeves[0])
  const view = modelVariant(model, preview)
  const shortIds = useMemo(() => new Set(zones3d(modelVariant(model, sleeves[0])).map((z) => z.id)), [model, sleeves])
  // Foto gantungan untuk rak beranda (menggantikan ilustrasi bawaan)
  const [hangerFront, setHangerFront] = useState(item.hangerFrontImg)
  const [hangerSide, setHangerSide] = useState(item.hangerSideImg)
  const [hangerBack, setHangerBack] = useState(item.hangerBackImg)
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
    if (k && status === 'ready') applyColors(k, model, { body: baseColor })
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

  // Garis bantu titik cetak: semua, atau hanya yang sedang dipilih. Letaknya dari lengan yang dipratinjau.
  const shownZones = useMemo(() => {
    const byId = new Map(zones.map((z) => [z.id, z]))
    return zones3d(view)
      .filter((z) => byId.has(z.id) && (!selectedZone || z.id === selectedZone))
      .map((z) => ({ ...z, name: byId.get(z.id)!.name, price: byId.get(z.id)!.price }))
  }, [zones, selectedZone, view])
  const switching = !!preview && shownSleeve !== preview
  useEffect(() => {
    const k = kaosRef.current
    if (!k || status !== 'ready' || switching) return
    const id = requestAnimationFrame(() => {
      drawDesign3D(k.designCtx, k.designCanvas.width, view, [], { images: new Map() }, { mask: k.maskImage, zones: shownZones })
      k.updateDesign()
    })
    return () => cancelAnimationFrame(id)
  }, [status, switching, view, shownZones])

  const updateZone = (id: string, patch: Partial<PrintZone>) =>
    setZones((prev) => prev.map((z) => (z.id === id ? { ...z, ...patch } : z)))

  const pickZone = (z: PrintZone) => {
    setSelectedZone((prev) => (prev === z.id ? null : z.id))
    setSide(z.side)
    // Titik lengan bawah tidak ada di lengan pendek: pratinjau pindah ke lengan panjang
    if (preview && !zones3d(view).some((x) => x.id === z.id)) setPreview(sleeves[sleeves.length - 1])
  }

  const pickHanger = (target: 'front' | 'side' | 'back') => {
    hangerTarget.current = target
    hangerInput.current?.click()
  }
  const onHangerFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    readHangerPhoto(file).then(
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
        discount12: Number(d12) || 0,
        discount50: Number(d50) || 0,
        discount100: Number(d100) || 0,
        printZones: zones.map((z) => ({ ...z, name: z.name.trim() || z.id, price: Number(z.price) || 0 })),
        finishPrices: model.effects ? Object.fromEntries(FINISHES.map((f) => [f, Number(finishPrices[f]) || 0])) : item.finishPrices,
        sleevePrices: sleeves.length ? Object.fromEntries(sleeves.map((s) => [s, Number(sleevePrices[s]) || 0])) : item.sleevePrices,
        reflectivePrice: model.reflective ? Number(reflectivePrice) || 0 : item.reflectivePrice,
        reflectivePiecePrice: model.reflective ? Number(reflectivePiecePrice) || 0 : item.reflectivePiecePrice,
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
            Mockup 3D · {category} · {zones.length} titik cetak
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
              {SIDE_LABEL[s]}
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
        <main className="relative h-[42%] shrink-0 overflow-hidden bg-background lg:h-auto lg:flex-1">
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
              {isTouch
                ? 'Geser untuk memutar · dua jari untuk menggeser · ketuk titik di daftar untuk melihat letaknya'
                : 'Seret untuk memutar · klik kanan untuk menggeser · klik titik di daftar untuk melihat letaknya'}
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
                <p className="text-[10px] text-muted-foreground">Tampil di rak, Studio, dan form pesanan</p>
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
                <span className="block text-[11px] font-semibold">Warna dasar kain</span>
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
          </section>

          <section className="space-y-2.5 border-b border-border p-4">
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
                      <img src={src} alt={`Gantungan ${label}`} className="h-full w-full object-contain p-1" />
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
          </section>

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

          <section className="space-y-2 p-4">
            <div>
              <p className="text-[12px] font-semibold">Titik cetak & harga</p>
              <p className="text-[10px] text-muted-foreground">Letak & ukuran mengikuti model 3D; ubah nama dan harganya di sini.</p>
            </div>
            {SIDES.map((s) => {
              const list = zones.filter((z) => z.side === s)
              if (!list.length) return null
              return (
                <div key={s} className="space-y-1.5">
                  <p className="pt-1.5 text-[10px] font-medium tracking-[0.18em] text-muted-foreground uppercase">{SIDE_LABEL[s]}</p>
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
                          {sleeves.length > 1 && !shortIds.has(z.id) && ' · hanya lengan 3/4 & panjang'}
                        </p>
                      </div>
                    )
                  })}
                </div>
              )
            })}
          </section>
        </aside>
      </div>
    </div>
  )
}
