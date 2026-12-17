// ==========================================================
// Katalog seragam: gabungan model ilustrasi bawaan + mockup foto dari Dasbor Admin.
// Satu daftar yang sama dipakai rak hanger, Studio, dan form pesanan.
// ==========================================================
import type { GarmentType, MockupTemplate, PrintZone, ViewSide } from '@/types'
import type { GarmentKind } from '@/features/garment-art/art-data'
import { FABRICS, PRINT_ZONES } from '@/data/garments'
import { assetUrl } from '@/lib/assets'
import { KAOS_ONECK, sideScale3d, zones3d, type Model3DSpec } from '@/lib/model3d'

export type ProductSource =
  | { type: 'art'; kind: GarmentKind }
  | { type: 'photo'; mockup: MockupTemplate }

/** Bagian kain yang bisa diganti warnanya. */
export interface ColorSlot {
  key: string
  label: string
  default: string
}

export interface Product {
  id: string
  category: GarmentType
  name: string
  description: string
  details: string[]
  /** Harga dasar per pcs dengan bahan termurah. */
  basePrice: number
  source: ProductSource
  /** Model 3D untuk kanvas Studio (rak tetap memakai ilustrasi dari `source`). */
  model3d?: Model3DSpec
  /** Skala lebar tiap sisi terhadap depan (tarif ukuran logo); kosong = sama semua. */
  sideScale?: Partial<Record<ViewSide, number>>
  colorSlots: ColorSlot[]
  sides: ViewSide[]
  printZones: PrintZone[]
  /** Foto gantung (rak) untuk produk foto. */
  rackFront?: string
  rackSide?: string
  discounts: { d12: number; d50: number; d100: number }
}

export const CATEGORY_LABEL: Record<GarmentType, string> = {
  pdh: 'PDH / PDL',
  kemeja: 'Kemeja',
  kaos: 'Kaos',
  polo: 'Polo',
  jaket: 'Jaket',
  hoodie: 'Hoodie & Sweater',
  rompi: 'Rompi',
}

const DEFAULT_DISCOUNTS = { d12: 5000, d50: 10000, d100: 15000 }

const cheapestFabric = (category: GarmentType) =>
  Math.min(...FABRICS.filter((f) => f.category === category).map((f) => f.basePrice), Infinity)

/** Titik sablon standar untuk ilustrasi (hanya depan & belakang). */
const ART_ZONES: PrintZone[] = PRINT_ZONES.filter(
  (z) => (z.side === 'front' || z.side === 'back') && !/lengan|bahu/i.test(z.name),
).map((z) => ({
  ...z,
  // Siluet ilustrasi lebih sempit dari foto: rapatkan titik dada.
  x: z.x === 68 ? 64 : z.x === 32 ? 36 : z.x,
  y: z.y === 32 ? 30 : z.y,
}))

function artSlots(kind: GarmentKind, body: string, sleeves: string, trim: string): ColorSlot[] {
  const slots: ColorSlot[] = [{ key: 'body', label: 'Badan', default: body }]
  if (kind !== 'vest') slots.push({ key: 'sleeves', label: 'Lengan', default: sleeves })
  const trimLabel: Partial<Record<GarmentKind, string>> = {
    tee: 'Kerah rib',
    polo: 'Kerah & manset',
    knit: 'Rib & kerah',
    hoodie: 'Rib & tali',
    shirt: 'Kancing',
    jacket: 'Kancing',
    coat: 'Kancing',
    vest: 'Pita scotlite',
  }
  slots.push({ key: 'trim', label: trimLabel[kind] ?? 'Aksen', default: trim })
  return slots
}

interface ArtSeed {
  id: string
  category: GarmentType
  kind: GarmentKind
  name: string
  description: string
  details: string[]
  body: string
  sleeves?: string
  trim: string
  /** Kanvas Studio memakai model 3D ini (4 sisi, titik cetak dari modelnya). */
  model3d?: Model3DSpec
}

const ART_SEEDS: ArtSeed[] = [
  {
    id: 'kaos',
    category: 'kaos',
    kind: 'tee',
    name: 'Kaos Combed',
    description: 'Kaos harian untuk komunitas, event, dan merchandise. Sablon plastisol atau DTF.',
    details: ['Combed 24s / 30s', 'Sablon & DTF', 'Pratinjau 3D'],
    body: '#1d1d1f',
    trim: '#1d1d1f',
    model3d: KAOS_ONECK,
  },
  {
    id: 'polo',
    category: 'polo',
    kind: 'polo',
    name: 'Polo Shirt Wangki',
    description: 'Polo kantor dan komunitas dengan kerah rib dan plaket kancing. Bordir logo di dada.',
    details: ['Lacoste CVC / Cotton', 'Bordir komputer', 'Kerah rib'],
    body: '#1f4d3a',
    trim: '#173a2c',
  },
  {
    id: 'kemeja',
    category: 'kemeja',
    kind: 'shirt',
    name: 'Kemeja Kantor',
    description: 'Kemeja kerja rapi untuk kantor, sekolah, dan instansi. Dua saku dada bertutup.',
    details: ['Taipan Tropical', 'Saku flap', 'Lengan panjang'],
    body: '#a9cbe3',
    trim: '#e8e6df',
  },
  {
    id: 'pdh',
    category: 'pdh',
    kind: 'shirt',
    name: 'Kemeja PDH / PDL',
    description: 'Seragam dinas berkerah dengan dua saku flap. Siap bordir nama dan logo instansi.',
    details: ['American Drill', 'Bordir nama', 'Saku flap'],
    body: '#c2b08a',
    trim: '#3b3326',
  },
  {
    id: 'rompi',
    category: 'rompi',
    kind: 'vest',
    name: 'Rompi Lapangan',
    description: 'Rompi proyek dan komunitas dengan saku tempel dan pita scotlite reflektif.',
    details: ['Taslan / Drill', 'Scotlite reflektif', 'Saku tempel'],
    body: '#3f4a2e',
    trim: '#c9ccce',
  },
  {
    id: 'jaket',
    category: 'jaket',
    kind: 'jacket',
    name: 'Jaket Bomber',
    description: 'Jaket angkatan dan organisasi dengan furing dakron hangat dan empat saku.',
    details: ['Taslan + quilting', 'Bordir punggung', 'Saku dalam'],
    body: '#1f2a44',
    trim: '#c9c3b6',
  },
  {
    id: 'hoodie',
    category: 'hoodie',
    kind: 'hoodie',
    name: 'Hoodie Fleece',
    description: 'Hoodie tebal untuk angkatan, komunitas, dan merchandise brand.',
    details: ['Fleece 280 GSM', 'Saku kanguru', 'Tali serut'],
    body: '#a3a7ad',
    trim: '#8b8f95',
  },
  {
    id: 'sweater',
    category: 'hoodie',
    kind: 'knit',
    name: 'Sweater Crewneck',
    description: 'Sweater crewneck dengan rib di leher, manset, dan pinggang.',
    details: ['Fleece cotton', 'Rib elastis', 'Sablon / bordir'],
    body: '#6e2433',
    trim: '#5a1d2a',
  },
  {
    id: 'jas-lab',
    category: 'jaket',
    kind: 'coat',
    name: 'Jas Lab',
    description: 'Jas laboratorium dan praktik untuk kampus, klinik, dan SMK.',
    details: ['American Drill', 'Kancing depan', 'Saku samping'],
    body: '#f2f1ec',
    trim: '#d9d6cc',
  },
]

function artProduct(seed: ArtSeed): Product {
  return {
    id: seed.id,
    category: seed.category,
    name: seed.name,
    description: seed.description,
    details: seed.details,
    basePrice: cheapestFabric(seed.category === 'kemeja' ? 'kemeja' : seed.category),
    source: { type: 'art', kind: seed.kind },
    model3d: seed.model3d,
    sideScale: seed.model3d ? sideScale3d(seed.model3d) : undefined,
    colorSlots: artSlots(seed.kind, seed.body, seed.sleeves ?? seed.body, seed.trim),
    sides: seed.model3d ? ['front', 'back', 'left', 'right'] : ['front', 'back'],
    printZones: seed.model3d ? zones3d(seed.model3d.info) : ART_ZONES,
    discounts: DEFAULT_DISCOUNTS,
  }
}

function categoryOf(m: MockupTemplate): GarmentType {
  const c = `${m.category} ${m.name}`.toLowerCase()
  if (/pdh|pdl|dinas/.test(c)) return 'pdh'
  if (/polo/.test(c)) return 'polo'
  if (/kaos|t-?shirt/.test(c)) return 'kaos'
  if (/rompi|vest/.test(c)) return 'rompi'
  if (/hoodie|sweater/.test(c)) return 'hoodie'
  if (/jaket|bomber|jacket/.test(c)) return 'jaket'
  return 'kemeja'
}

function photoProduct(m: MockupTemplate): Product {
  const category = categoryOf(m)
  const sides = (['front', 'back', 'left', 'right'] as ViewSide[]).filter((s) => m[`${s}Img` as const])
  // Satukan bagian kain lintas sisi berdasarkan groupId (atau nama).
  const slots = new Map<string, ColorSlot>()
  slots.set('base', { key: 'base', label: 'Seluruh kain', default: m.defaultBaseColor || '#ffffff' })
  for (const part of m.colorParts ?? []) {
    const key = part.groupId || part.name
    if (!slots.has(key)) slots.set(key, { key, label: part.name, default: part.defaultColor || '#ffffff' })
  }
  const name = m.name.trim().length < 6 ? `Kemeja ${m.category || m.name}` : m.name
  return {
    id: `m-${m.id}`,
    category,
    name,
    description:
      m.description ||
      'Seragam dinas berkerah dengan lidah pundak dan dua saku flap. Siap bordir nama dan logo instansi.',
    details: [CATEGORY_LABEL[category], 'Foto asli', `${sides.length} sisi`],
    basePrice: m.basePrice || cheapestFabric(category),
    source: { type: 'photo', mockup: m },
    colorSlots: [...slots.values()],
    sides: sides.length ? sides : ['front'],
    printZones: m.printZones?.length ? m.printZones : PRINT_ZONES,
    rackFront: assetUrl(m.hangerFrontImg),
    rackSide: assetUrl(m.hangerSideImg),
    discounts: {
      d12: m.discount12 ?? DEFAULT_DISCOUNTS.d12,
      d50: m.discount50 ?? DEFAULT_DISCOUNTS.d50,
      d100: m.discount100 ?? DEFAULT_DISCOUNTS.d100,
    },
  }
}

/**
 * Susun katalog. Mockup foto menggantikan ilustrasi dengan kategori yang sama
 * (mis. foto PDH asli menggantikan ilustrasi PDH), dan mockup contoh ("demo_")
 * disembunyikan bila sudah ada mockup asli.
 */
export function buildCatalog(mockups: MockupTemplate[]): Product[] {
  const real = mockups.filter((m) => !m.id.startsWith('demo_'))
  const usable = (real.length ? real : mockups).filter((m) => m.frontImg)
  const photos = usable.map(photoProduct)
  const photoCats = new Set(photos.map((p) => p.category))
  const arts = ART_SEEDS.filter((s) => !(s.kind === 'shirt' && s.category === 'pdh' && photoCats.has('pdh'))).map(
    artProduct,
  )
  // Urutan rak: foto asli di tengah agar jadi pusat perhatian.
  const mid = Math.floor(arts.length / 2)
  return [...arts.slice(0, mid), ...photos, ...arts.slice(mid)]
}

export function defaultColors(product: Product): Record<string, string> {
  return Object.fromEntries(product.colorSlots.map((s) => [s.key, s.default]))
}

export const SIDE_LABEL: Record<ViewSide, string> = {
  front: 'Depan',
  back: 'Belakang',
  left: 'Kiri',
  right: 'Kanan',
}
