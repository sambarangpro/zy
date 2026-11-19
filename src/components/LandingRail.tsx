import * as React from 'react'
import { ArrowRight, Ruler, ShieldCheck, Truck, Award } from 'lucide-react'
import ClothingRailHero, { type RailGarment } from '@/components/ui/product-rail-gallery'
import type { GarmentType, MockupTemplate } from '@/types'

// ==========================================================
// HALAMAN DEPAN — rak gantungan baju interaktif
// ==========================================================

interface LandingRailProps {
  mockups: MockupTemplate[]
  onSelectMockup: (mockupId: string) => void
  onSelectGarment: (garment: GarmentType) => void
  onOpenCanvas: () => void
  onOpenPortfolio: () => void
  onOpenSizeChart: () => void
}

/** Baju di rak: ilustrasi bawaan (kayu) atau foto mockup dari Dasbor Admin. */
type LandingItem = RailGarment & ({ mockupId: string } | { garment: GarmentType })

const rupiahShort = (n: number) =>
  n >= 1000 ? `Rp ${Math.round(n / 1000)}rb` : `Rp ${n}`

const rupiahFull = (n: number) => `Rp ${n.toLocaleString('id-ID')}`

/** Model jadi tanpa foto — digambar otomatis oleh komponen rak. */
const CURATED: LandingItem[] = [
  {
    id: 'kaos-hitam',
    garment: 'kaos',
    name: 'Kaos Combed 30s · Hitam',
    kind: 'tee',
    color: '#1d1d1f',
    tag: rupiahShort(75000),
    description: 'Kaos harian untuk komunitas, event, dan merchandise. Sablon plastisol atau DTF.',
    details: ['Cotton Combed 30s', 'Sablon / DTF', 'S – 3XL'],
  },
  {
    id: 'polo-hijau',
    garment: 'polo',
    name: 'Polo Shirt Wangki · Hijau Botol',
    kind: 'tee',
    color: '#1f4d3a',
    tag: rupiahShort(95000),
    description: 'Polo kantor dan komunitas, bordir logo di dada kiri.',
    details: ['Lacoste CVC 24s', 'Bordir komputer', 'Kerah rib'],
  },
  {
    id: 'kemeja-biru',
    garment: 'kemeja',
    name: 'Kemeja Kantor · Biru Langit',
    kind: 'shirt',
    color: '#a9cbe3',
    tag: rupiahShort(135000),
    description: 'Kemeja kerja rapi untuk kantor, sekolah, dan instansi.',
    details: ['Taipan Tropical', 'Saku dada', 'Lengan panjang'],
  },
  {
    id: 'jaket-navy',
    garment: 'jaket',
    name: 'Jaket Bomber · Navy',
    kind: 'jacket',
    color: '#1f2a44',
    trim: '#c9c3b6',
    tag: rupiahShort(185000),
    description: 'Jaket angkatan dan organisasi, furing dakron hangat.',
    details: ['Taslan + Quilting', 'Bordir punggung', 'Saku dalam'],
  },
  {
    id: 'hoodie-abu',
    garment: 'hoodie',
    name: 'Hoodie Fleece · Abu Misty',
    kind: 'hoodie',
    color: '#a3a7ad',
    tag: rupiahShort(175000),
    description: 'Hoodie tebal untuk angkatan, komunitas, dan merchandise brand.',
    details: ['Fleece 280 GSM', 'Saku kanguru', 'Tali serut'],
  },
  {
    id: 'sweater-maroon',
    garment: 'hoodie',
    name: 'Sweater Crewneck · Maroon',
    kind: 'knit',
    color: '#6e2433',
    tag: rupiahShort(165000),
    description: 'Sweater crewneck dengan rib di leher, manset, dan pinggang.',
    details: ['Fleece Cotton', 'Rib elastis', 'Sablon / bordir'],
  },
  {
    id: 'jas-putih',
    garment: 'jaket',
    name: 'Jas Lab · Putih',
    kind: 'coat',
    color: '#f2f1ec',
    trim: '#d9d6cc',
    tag: rupiahShort(150000),
    description: 'Jas laboratorium dan praktik untuk kampus, klinik, dan SMK.',
    details: ['American Drill', 'Kancing depan', 'Saku samping'],
  },
]

// ----------------------------------------------------------
// Foto mockup harus memakai kanvas & skala yang sama (rasio 200 × 310)
// supaya baju tidak berubah ukuran saat berputar dari samping ke depan.
// Foto yang diunggah admin ukurannya beragam, jadi diseragamkan di sini.
// ----------------------------------------------------------
const RAIL_RATIO = 200 / 310
const MAX_FIT_H = 960
const fittedCache = new Map<string, Promise<(string | undefined)[]>>()

/**
 * Alamat "/showrooms/x.png" di database berarti "folder public/showrooms".
 * Di GitHub Pages situs ada di sub-folder (/zy/), jadi alamatnya harus
 * disesuaikan dengan BASE_URL agar tidak 404.
 */
function assetUrl(src?: string) {
  if (!src || !src.startsWith('/') || src.startsWith('//')) return src
  const base = import.meta.env.BASE_URL.endsWith('/') ? import.meta.env.BASE_URL : `${import.meta.env.BASE_URL}/`
  return `${base}${src.slice(1)}`
}

function loadImage(src: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => resolve(img)
    img.onerror = reject
    img.src = src
  })
}

function fitPhotoSet(srcs: (string | undefined)[]) {
  const key = srcs.map((s) => (s ? `${s.length}:${s.slice(0, 64)}:${s.slice(-64)}` : '')).join('|')
  const cached = fittedCache.get(key)
  if (cached) return cached
  const job = (async () => {
    try {
      const imgs = await Promise.all(srcs.map((s) => (s ? loadImage(s) : Promise.resolve(null))))
      const real = imgs.filter((i): i is HTMLImageElement => !!i)
      if (!real.length) return srcs
      const w = Math.max(...real.map((i) => i.naturalWidth))
      const h = Math.max(...real.map((i) => i.naturalHeight), w / RAIL_RATIO)
      const canvasW = h * RAIL_RATIO
      const k = Math.min(1, MAX_FIT_H / h)
      return await Promise.all(
        imgs.map(async (img, idx) => {
          if (!img) return srcs[idx]
          const canvas = document.createElement('canvas')
          canvas.width = Math.round(canvasW * k)
          canvas.height = Math.round(h * k)
          const ctx = canvas.getContext('2d')
          if (!ctx) return srcs[idx]
          ctx.imageSmoothingQuality = 'high'
          const dw = img.naturalWidth * k
          const dh = img.naturalHeight * k
          ctx.drawImage(img, (canvas.width - dw) / 2, 0, dw, dh)
          const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/png'))
          return blob ? URL.createObjectURL(blob) : srcs[idx]
        }),
      )
    } catch {
      return srcs // gambar luar yang tidak bisa diproses: pakai apa adanya
    }
  })()
  fittedCache.set(key, job)
  return job
}

function useRailItems(mockups: MockupTemplate[]) {
  const photoMockups = React.useMemo(() => {
    const seen = new Set<string>()
    return mockups.filter((m) => {
      if (!m.hangerFrontImg || seen.has(m.hangerFrontImg)) return false
      seen.add(m.hangerFrontImg)
      return true
    })
  }, [mockups])

  const [photoItems, setPhotoItems] = React.useState<LandingItem[] | null>(null)

  React.useEffect(() => {
    let alive = true
    Promise.all(
      photoMockups.map(async (m): Promise<LandingItem | null> => {
        const front = assetUrl(m.hangerFrontImg)
        // Foto depan gagal dimuat → jangan tampilkan gantungan kosong di rak.
        if (!front || !(await loadImage(front).then(() => true, () => false))) return null
        const [image, sideImage] = await fitPhotoSet([front, assetUrl(m.hangerSideImg)])
        const name = m.name.trim().length < 6 ? `Kemeja ${m.category || m.name}` : m.name
        return {
          id: `mockup-${m.id}`,
          mockupId: m.id,
          name,
          image,
          sideImage,
          hanger: 'none',
          color: m.defaultBaseColor || '#ffffff',
          tag: m.basePrice ? rupiahShort(m.basePrice) : undefined,
          description:
            m.description ||
            'Seragam dinas berkerah dengan lidah pundak dan dua saku flap. Siap bordir nama & logo instansi.',
          details: [m.category || 'Seragam', 'Bisa didesain di Studio', 'Foto asli'],
        }
      }),
    ).then((list) => {
      if (alive) setPhotoItems(list.filter((item): item is LandingItem => item !== null))
    })
    return () => {
      alive = false
    }
  }, [photoMockups])

  return React.useMemo(() => {
    if (!photoItems) return null
    // Foto asli diletakkan di tengah rak agar jadi pusat perhatian.
    const mid = Math.ceil(CURATED.length / 2) - 1
    return [...CURATED.slice(0, mid), ...photoItems, ...CURATED.slice(mid)]
  }, [photoItems])
}

const LABELS = { front: 'Depan', back: 'Belakang', close: 'Tutup', show: 'Tampilkan' }

const PROMISES = [
  { icon: Award, title: 'Bahan original', text: 'Drill, combed, dan lacoste dari pabrik resmi.' },
  { icon: ShieldCheck, title: 'Garansi jahitan', text: 'Perbaikan gratis bila ada cacat produksi.' },
  { icon: Truck, title: 'Kirim seluruh Indonesia', text: 'Kargo hemat untuk pesanan lusinan.' },
]

export function LandingRail({
  mockups,
  onSelectMockup,
  onSelectGarment,
  onOpenCanvas,
  onOpenPortfolio,
  onOpenSizeChart,
}: LandingRailProps) {
  const items = useRailItems(mockups)

  const designThis = React.useCallback(
    (item: RailGarment) => {
      const found = items?.find((i) => i.id === item.id)
      if (!found) return onOpenCanvas()
      if ('mockupId' in found) onSelectMockup(found.mockupId)
      else onSelectGarment(found.garment)
    },
    [items, onOpenCanvas, onSelectMockup, onSelectGarment],
  )

  const startingPrice = Math.min(75000, ...mockups.map((m) => m.basePrice || Infinity))

  return (
    <div className="flex min-h-svh flex-col bg-background text-foreground">
      {/* Bilah atas */}
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-4 pt-5 sm:px-8">
        <div className="flex items-center gap-2.5">
          <span className="grid size-8 place-items-center rounded-lg bg-foreground text-[11px] font-bold tracking-wider text-background">
            ZY
          </span>
          <span className="text-sm font-semibold tracking-[0.18em]">ZY CLOTHES</span>
        </div>
        <nav className="flex items-center gap-1 sm:gap-2">
          <button
            type="button"
            onClick={onOpenPortfolio}
            className="hidden rounded-full px-3 py-2 text-[13px] text-muted-foreground transition-colors hover:text-foreground sm:inline-flex"
          >
            Portofolio
          </button>
          <button
            type="button"
            onClick={onOpenSizeChart}
            className="hidden items-center gap-1.5 rounded-full px-3 py-2 text-[13px] text-muted-foreground transition-colors hover:text-foreground sm:inline-flex"
          >
            <Ruler className="size-3.5" /> Panduan Ukuran
          </button>
          <button
            type="button"
            onClick={onOpenCanvas}
            className="rounded-full border border-border bg-card px-4 py-2 text-[13px] font-medium transition-colors hover:bg-secondary"
          >
            Studio Desain
          </button>
        </nav>
      </header>

      {/* Rak gantungan */}
      <main className="flex flex-1 flex-col justify-center">
        {items ? (
          <ClothingRailHero
            items={items}
            hanger="wood"
            autoplay
            interval={2800}
            labels={LABELS}
            eyebrow="Konveksi seragam · Bandung"
            heading="Pilih seragam dari rak, lalu desain sesuai identitas Anda."
            caption="Geser rak, sentuh baju untuk memutarnya, ketuk lagi untuk melihat bagian belakang."
            action={
              <div className="flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={onOpenCanvas}
                  className="inline-flex items-center gap-2 rounded-full bg-foreground px-5 py-2.5 text-sm font-medium text-background shadow-sm transition-[transform,box-shadow] hover:-translate-y-px hover:shadow-md"
                >
                  Mulai Desain <ArrowRight className="size-4" />
                </button>
                <button
                  type="button"
                  onClick={onOpenPortfolio}
                  className="rounded-full px-4 py-2.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
                >
                  Lihat hasil produksi
                </button>
              </div>
            }
            detailAction={(item) => (
              <>
                <button
                  type="button"
                  onClick={() => designThis(item)}
                  className="inline-flex items-center gap-2 rounded-full bg-foreground px-5 py-2.5 text-sm font-medium text-background shadow-sm transition-[transform,box-shadow] hover:-translate-y-px hover:shadow-md"
                >
                  Desain seragam ini <ArrowRight className="size-4" />
                </button>
                {item.tag && (
                  <span className="self-center text-xs text-muted-foreground">mulai {item.tag} / pcs</span>
                )}
              </>
            )}
          />
        ) : (
          <div className="h-[420px]" aria-hidden="true" />
        )}
      </main>

      {/* Janji layanan */}
      <footer className="mx-auto grid w-full max-w-6xl gap-6 border-t border-border px-4 py-8 sm:grid-cols-3 sm:px-8">
        {PROMISES.map(({ icon: Icon, title, text }) => (
          <div key={title} className="flex items-start gap-3">
            <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
            <div>
              <p className="text-[13px] font-medium">{title}</p>
              <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{text}</p>
            </div>
          </div>
        ))}
        <p className="text-xs text-muted-foreground sm:col-span-3">
          Harga mulai {rupiahFull(startingPrice)} / pcs · diskon bertingkat untuk pesanan lusinan.
        </p>
      </footer>
    </div>
  )
}
