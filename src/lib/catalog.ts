// ==========================================================
// Katalog seragam: gabungan model ilustrasi bawaan + mockup foto dari Dasbor Admin.
// Satu daftar yang sama dipakai rak hanger, Studio, dan form pesanan.
//
// Model 3D (kaos) juga tampil di Dasbor Admin sebagai mockup bawaan: nama, harga,
// diskon, dan harga titik cetaknya diambil dari rekaman admin bila sudah disimpan.
// ==========================================================
import type { BisPrices, CatalogPhoto, ColorPrices, CutPrices, GarmentType, HoodiePrices, JaketPrices, JerseyPrices, LanyardPrices, MockupTemplate, PocketPrices, PoloPrices, PrintZone, ShirtPrices, SweaterPrices, VestPrices, ViewSide } from '@/types'
import type { Design, Finish } from '@/lib/design'
import type { GarmentKind } from '@/features/garment-art/art-data'
import { FABRICS, PRINT_ZONES } from '@/data/garments'
import { assetUrl } from '@/lib/assets'
import { jerseyOf, jerseySlotLabel, jerseyZones } from '@/lib/jersey'
import { hoodieOf, hoodieSlotUsed, hoodieZones } from '@/lib/hoodie'
import { sweaterOf, sweaterPocket } from '@/lib/sweater'
import { jaketOf, jaketSlotLabel } from '@/lib/jaket'
import { poloOf, poloSlotLabel } from '@/lib/polo'
import { allZones3d, MODELS_3D, modelVariant, RAGLAN_GREY, sideScale3d, SLEEVE_LABEL, sleevesOf, zoneOnSleeve, zones3d, type Model3DKey, type Model3DSlot, type Model3DSpec, type SleeveId } from '@/lib/model3d'
import { pocketSlotUsed, pocketsOf, pocketZones } from '@/lib/pockets'
import { shirtOf, shirtSlotUsed } from '@/lib/shirt'
import { vestOf, vestSlotUsed } from '@/lib/vest'

export type ProductSource =
  | { type: 'art'; kind: GarmentKind }
  | { type: 'photo'; mockup: MockupTemplate }

/** Bagian kain yang bisa diganti warnanya. */
export interface ColorSlot {
  key: string
  label: string
  default: string
  /** Mengikuti warna bagian lain selama belum diberi warna sendiri (lihat Model3DSlot). */
  follow?: Model3DSlot['follow']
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
  /** Tambahan harga per titik menurut teknik (hanya model 3D berefek, diisi di Dasbor Admin). */
  finishPrices?: Partial<Record<Finish, number>>
  /** Tambahan harga per pcs menurut lengan (diisi di Dasbor Admin). */
  sleevePrices?: Partial<Record<SleeveId, number>>
  /** PDH: tambahan harga pita reflektif melingkar per letak per pcs (diisi di Dasbor Admin). */
  reflectivePrice?: number
  /** PDH: harga satu potongan pita reflektif per pcs, berapa pun panjangnya (diisi di Dasbor Admin). */
  reflectivePiecePrice?: number
  /** Jas almamater: tambahan harga bis per letak per pcs (diisi di Dasbor Admin). */
  bisPrices?: BisPrices
  /** Jas, rompi, PDH & kemeja: harga saku tambahan & pengunci tutupnya. */
  pocketPrices?: PocketPrices
  /** Rompi: tambahan harga kain, kupluk, belahan, ventilasi, bis & pita. */
  vestPrices?: VestPrices
  /** PDH & kemeja: tambahan harga kerah, bis kain & pilihan khususnya masing-masing. */
  shirtPrices?: ShirtPrices
  /** Model dengan potongan warna: harga per potongan kain berwarna & bis di garisnya. */
  cutPrices?: CutPrices
  /** Jersey: harga baju saja, celana saja & tambahan tiap pilihannya. */
  jerseyPrices?: JerseyPrices
  /** Kaos polo: tambahan harga bahan & pilihan modelnya. */
  poloPrices?: PoloPrices
  /** Jaket: tambahan harga bahan, ketebalan & pilihan modelnya. */
  jaketPrices?: JaketPrices
  /** Hoodie: tambahan harga menurut modelnya. */
  hoodiePrices?: HoodiePrices
  /** Sweater: tambahan harga saku kanguru. */
  sweaterPrices?: SweaterPrices
  /** Lanyard: tambahan harga kait & stopper. */
  lanyardPrices?: LanyardPrices
  /** Model 3D: tambahan harga kain lebih dari satu warna per pcs (diisi di Dasbor Admin). */
  colorPrices?: ColorPrices
  /** Kaos, PDH & kemeja: lengan yang dipakai produk ini (diisi productFor). */
  sleeve?: SleeveId
  /**
   * Hanya etalase: tampil di rak & pop-up dengan tombol Konsultasi, belum bisa didesain
   * di Studio (mis. menunggu model 3D-nya).
   */
  showcaseOnly?: boolean
  /**
   * Harga dasarnya masih Rp 0, jadi pembeli belum bisa mendesainnya sampai diisi di Dasbor Admin: 'hidden' = belum tampil
   * sama sekali, 'consult' = fotonya tetap di rak dengan tombol Konsultasi.
   */
  unpriced?: 'hidden' | 'consult'
  /** Bukan pakaian: tempatnya di etalase aksesori, bukan di rak baju. */
  shelf?: 'stand' | 'hang'
  /** Foto gantung (rak) untuk produk foto. */
  rackFront?: string
  rackSide?: string
  rackBack?: string
  /** Perbesaran foto gantungan di rak. */
  rackScale?: number
  /** Foto katalog model & varian (sudah lewat assetUrl). */
  catalogPhotos?: CatalogPhoto[]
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
  jas: 'Jas & Almamater',
  jersey: 'Jersey',
  lanyard: 'Lanyard',
  topi: 'Topi',
  selempang: 'Selempang',
  bendera: 'Bendera',
  aksesori: 'Aksesori',
}

/** Bukan pakaian: dipajang di etalase aksesori di bawah rak baju, berdiri di papannya atau tergantung di bawahnya. */
const SHELF: Partial<Record<GarmentType, 'stand' | 'hang'>> = { topi: 'stand', lanyard: 'hang', selempang: 'hang', bendera: 'hang', aksesori: 'hang' }

/** Kategori Dasbor Admin yang hanya punya foto etalase (belum ada model 3D-nya), jadi pemesanannya lewat konsultasi. */
export const ACCESSORY_CATEGORIES = ['Topi', 'Selempang', 'Bendera', 'Aksesori lain']
export const isAccessory = (category?: string) => ACCESSORY_CATEGORIES.includes(category ?? '')

const DEFAULT_DISCOUNTS = { d12: 5000, d50: 10000, d100: 15000 }

/** Harga bahan termurah kategori itu; tanpa daftar bahan (mis. jas) = bahan kemeja, sama dengan fabricsFor(). */
const cheapestFabric = (category: GarmentType) => {
  // Jersey, polo & jaket: harganya hanya dari Dasbor Admin
  if (category === 'jersey' || category === 'polo' || category === 'jaket') return 0
  const own = FABRICS.filter((f) => f.category === category)
  return Math.min(...(own.length ? own : FABRICS.filter((f) => f.category === 'kemeja')).map((f) => f.basePrice))
}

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
  model3d?: Model3DKey
  /** Hanya menggantikan foto yang namanya cocok; untuk dua produk yang sekategori (hoodie & sweater). */
  named?: RegExp
  /** Foto gantungan bawaan: /showrooms/<nama>_front|side|back_hanger.webp (dipakai sampai Admin menyimpan versinya). */
  hanger?: string
  /** Perbesaran foto gantungan di rak, supaya ukurannya sebanding dengan baju lain. */
  rackScale?: number
  /** Potongan harga partai bawaan; kosong = DEFAULT_DISCOUNTS. */
  discounts?: Product['discounts']
  /** Selama harga dasarnya belum diisi (lihat Product.unpriced); kosong = 'hidden'. */
  unpriced?: Product['unpriced']
}

const hangerOf = (seed: ArtSeed, side: 'front' | 'side' | 'back') => seed.hanger && `/showrooms/${seed.hanger}_${side}_hanger.webp`

const ART_SEEDS: ArtSeed[] = [
  {
    id: 'kaos',
    category: 'kaos',
    kind: 'tee',
    name: 'Kaos O-neck',
    description: 'Kaos harian untuk komunitas, event, dan merchandise. Sablon plastisol atau DTF.',
    details: ['Combed 24s / 30s', 'Lengan pendek, 3/4, panjang', 'Pratinjau 3D'],
    body: '#ffffff',
    trim: '#ffffff',
    model3d: 'kaos-oneck',
  },
  {
    id: 'kaos-raglan',
    category: 'kaos',
    kind: 'tee',
    name: 'Kaos Raglan',
    description: 'Kaos raglan dua warna: lengan menyambung sampai kerah. Cocok untuk komunitas, olahraga, dan event.',
    details: ['Combed 24s / 30s', 'Lengan pendek, 3/4, panjang', 'Pratinjau 3D'],
    body: '#ffffff',
    sleeves: RAGLAN_GREY,
    trim: RAGLAN_GREY,
    model3d: 'kaos-raglan',
  },
  {
    id: 'polo',
    category: 'polo',
    kind: 'polo',
    name: 'Kaos Polo',
    description: 'Kaos polo berkerah untuk kantor, komunitas, dan event. Bordir atau sablon logo di dada.',
    details: ['Kancing atau resleting', 'Bordir atau sablon', 'Pratinjau 3D'],
    body: '#ffffff',
    trim: '#ffffff',
    model3d: 'polo',
    hanger: 'polo',
    // Fotonya sudah lama di rak: tetap di sana selama harganya belum diisi
    unpriced: 'consult',
  },
  {
    id: 'kemeja',
    category: 'kemeja',
    kind: 'shirt',
    name: 'Kemeja Kantor',
    description: 'Kemeja kerja rapi untuk kantor, sekolah, dan instansi. Dua saku dada bertutup.',
    details: ['Tropical / Drill', 'Potongan warna bebas', 'Pratinjau 3D'],
    body: '#ffffff',
    trim: '#e8e6df',
    model3d: 'kemeja-kantor',
  },
  {
    id: 'pdh',
    category: 'pdh',
    kind: 'shirt',
    name: 'Kemeja PDH / PDL',
    description: 'Seragam dinas berkerah dengan dua saku flap. Siap bordir nama dan logo instansi.',
    details: ['American Drill', 'Bordir nama', 'Pratinjau 3D'],
    body: '#ffffff',
    trim: '#3b3326',
    model3d: 'pdh-lengan-panjang',
  },
  {
    id: 'almamater',
    category: 'jas',
    kind: 'coat',
    name: 'Jas Almamater',
    description: 'Jas almamater untuk kampus, sekolah, dan organisasi. Bordir logo di dada.',
    details: ['Kerah lapel, 2 kancing', 'Bis tepi timbul', 'Pratinjau 3D'],
    body: '#ffffff',
    trim: '#c9c7c2',
    model3d: 'jas-almamater',
  },
  {
    id: 'rompi',
    category: 'rompi',
    kind: 'vest',
    name: 'Rompi Lapangan',
    description: 'Rompi proyek dan komunitas dengan saku tempel dan pita scotlite reflektif.',
    details: ['Pilihan kerah, saku & pita', 'Reflektif', 'Pratinjau 3D'],
    body: '#ffffff',
    trim: '#c9ccce',
    model3d: 'rompi',
  },
  {
    id: 'jersey',
    category: 'jersey',
    kind: 'tee',
    name: 'Jersey Bola & Futsal',
    description: 'Jersey tim satu setel, baju saja, atau celana saja. Warna, motif, nama, dan nomor pemain bisa diatur sendiri.',
    details: ['12 pilihan kerah', 'Nama & nomor pemain', 'Pratinjau 3D'],
    body: '#ffffff',
    trim: '#ffffff',
    model3d: 'jersey',
    hanger: 'jersey',
    // Lengannya melebar, jadi fotonya disimpan sedikit lebih kecil supaya muat; di rak jadi sama besar dengan Kaos
    rackScale: 1.06,
  },
  {
    id: 'jaket',
    category: 'jaket',
    kind: 'jacket',
    name: 'Jaket',
    description: 'Jaket beritsleting untuk kantor, organisasi, dan komunitas. Bordir logo di dada atau punggung.',
    details: ['Pilihan kerah & kupluk', 'Saku bisa diatur', 'Pratinjau 3D'],
    body: '#ffffff',
    trim: '#ffffff',
    model3d: 'jaket',
    hanger: 'jaket',
    // Sama dengan polo: fotonya tetap di rak selama harganya belum diisi
    unpriced: 'consult',
  },
  {
    id: 'hoodie',
    category: 'hoodie',
    kind: 'hoodie',
    name: 'Hoodie',
    description: 'Hoodie fleece untuk angkatan, komunitas, dan event. Sablon atau bordir logo di dada atau punggung.',
    details: ['Jumper atau resleting', 'Saku kanguru', 'Pratinjau 3D'],
    body: '#ffffff',
    trim: '#ffffff',
    model3d: 'hoodie',
    named: /hoodie/i,
    hanger: 'hoodie',
    // Sama dengan polo & jaket: fotonya tetap di rak selama harganya belum diisi
    unpriced: 'consult',
  },
  {
    id: 'sweater',
    category: 'hoodie',
    kind: 'knit',
    name: 'Sweater Crewneck',
    description: 'Sweater crewneck dengan rib di leher, manset, dan pinggang.',
    details: ['Leher bulat', 'Saku kanguru opsional', 'Pratinjau 3D'],
    body: '#ffffff',
    trim: '#ffffff',
    model3d: 'sweater',
    named: /^(?!.*hoodie).*(sweater|crewneck)/i,
    hanger: 'sweater',
    // Sama dengan hoodie: fotonya tetap di rak selama harganya belum diisi
    unpriced: 'consult',
  },
  {
    id: 'lanyard',
    category: 'lanyard',
    kind: 'tee',
    name: 'Lanyard & ID Card',
    description: 'Tali lanyard 2 cm dengan kartu ID, dicetak sesuai desain Anda di kedua sisinya.',
    details: ['Tali 2 × 90 cm', 'Kartu 5,4 × 8,6 cm', 'Pratinjau 3D'],
    body: '#ffffff',
    trim: '#ffffff',
    model3d: 'lanyard',
    hanger: 'lanyard',
    // Potongan harga baju (Rp 5.000–15.000 per pcs) bisa melebihi harga lanyardnya: mulai dari nol, diisi di Dasbor Admin
    discounts: { d12: 0, d50: 0, d100: 0 },
    unpriced: 'consult',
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

/**
 * Titik cetak model 3D: letak & ukuran dari modelnya, nama & harga dari rekaman admin bila ada
 * (agar perubahan model tidak merusak data tersimpan). Letak & ukuran yang diatur sendiri
 * di Dasbor Admin (custom) dipakai apa adanya.
 */
export function withSavedZone(z: PrintZone, saved?: PrintZone): PrintZone {
  if (!saved) return z
  const named = { ...z, name: saved.name || z.name, price: saved.price }
  return saved.custom ? { ...named, x: saved.x, y: saved.y, width: saved.width, height: saved.height, maxSizeCm: saved.maxSizeCm, custom: true, sleeve: saved.sleeve } : named
}
/** Semua titik satu produk 3D (semua lengan): titik dari modelnya, lalu titik tambahan Admin. */
export function zonesOf3D(key: Model3DKey, record?: MockupTemplate): PrintZone[] {
  const saved = record?.printZones ?? []
  return [...allZones3d(MODELS_3D[key]).map((z) => withSavedZone(z, saved.find((p) => p.id === z.id))), ...saved.filter((p) => p.added)]
}
/** Titik yang ada di lengan ini saja, dengan letak untuk lengan ini. Dipakai Studio, pesanan, dan editor Admin. */
export function zonesOnSleeve(model: Model3DSpec, all: PrintZone[]): PrintZone[] {
  const base = zones3d(model).map((z) => {
    const saved = all.find((p) => p.id === z.id)
    // Letak yang diatur sendiri tapi tidak muat di lengan ini → letak bawaan, nama & harga tetap
    return withSavedZone(z, saved?.custom ? (zoneOnSleeve(saved, model) ?? { ...saved, custom: false }) : saved)
  })
  return [...base, ...all.filter((z) => z.added).flatMap((z) => zoneOnSleeve(z, model) ?? [])]
}

/** Harga dasar bawaan; produk yang menunggu harga dari Admin mulai dari Rp 0. */
const seedPrice = (seed: ArtSeed) => (seed.unpriced ? 0 : cheapestFabric(seed.category))

function artProduct(seed: ArtSeed, record?: MockupTemplate): Product {
  const discounts = seed.discounts ?? DEFAULT_DISCOUNTS
  const model = seed.model3d ? MODELS_3D[seed.model3d] : undefined
  const base = record?.defaultBaseColor
  const basePrice = record?.basePrice || seedPrice(seed)
  return {
    id: seed.id,
    category: seed.category,
    name: record?.name.trim() || seed.name,
    description: record?.description || seed.description,
    details: seed.details,
    basePrice,
    unpriced: basePrice ? undefined : (seed.unpriced ?? 'hidden'),
    shelf: SHELF[seed.category],
    source: { type: 'art', kind: seed.kind },
    model3d: model,
    sideScale: model ? sideScale3d(model) : undefined,
    colorSlots: model
      ? model.slots.map((s) => ({ key: s.key, label: s.label, default: s.fabric ? base || s.default : s.default, follow: s.follow }))
      : artSlots(seed.kind, base || seed.body, base || seed.sleeves || seed.body, base || seed.trim),
    sides: model ? ['front', 'back', 'left', 'right'] : ['front', 'back'],
    printZones: seed.model3d ? zonesOf3D(seed.model3d, record) : ART_ZONES,
    finishPrices: model?.effects ? record?.finishPrices : undefined,
    sleevePrices: sleevesOf(model).length ? record?.sleevePrices : undefined,
    reflectivePrice: model?.reflective ? record?.reflectivePrice : undefined,
    reflectivePiecePrice: model?.reflective ? record?.reflectivePiecePrice : undefined,
    bisPrices: model?.bis ? record?.bisPrices : undefined,
    pocketPrices: model?.pockets ? record?.pocketPrices : undefined,
    vestPrices: model?.vest ? record?.vestPrices : undefined,
    shirtPrices: model?.shirt ? record?.shirtPrices : undefined,
    cutPrices: model?.cuts ? record?.cutPrices : undefined,
    jerseyPrices: model?.jersey ? record?.jerseyPrices : undefined,
    poloPrices: model?.polo ? record?.poloPrices : undefined,
    jaketPrices: model?.jaket ? record?.jaketPrices : undefined,
    hoodiePrices: model?.hoodie ? record?.hoodiePrices : undefined,
    sweaterPrices: model?.sweater ? record?.sweaterPrices : undefined,
    lanyardPrices: model?.lanyard ? record?.lanyardPrices : undefined,
    colorPrices: model ? record?.colorPrices : undefined,
    // Foto gantungan dari admin menggantikan ilustrasi di rak
    rackFront: assetUrl(record ? record.hangerFrontImg : hangerOf(seed, 'front')),
    rackSide: assetUrl(record ? record.hangerSideImg : hangerOf(seed, 'side')),
    rackBack: assetUrl(record ? record.hangerBackImg : hangerOf(seed, 'back')),
    rackScale: seed.rackScale,
    catalogPhotos: catalogPhotosOf(record),
    discounts: record
      ? {
          d12: record.discount12 ?? discounts.d12,
          d50: record.discount50 ?? discounts.d50,
          d100: record.discount100 ?? discounts.d100,
        }
      : discounts,
  }
}

/** Nama kategori seperti pilihan di Dasbor Admin. */
const ADMIN_CATEGORY: Partial<Record<GarmentType, string>> = { kaos: 'Kaos / T-Shirt', polo: 'Polo Shirt', pdh: 'Kemeja PDH/PDL' }

/** Foto ini sejenis dengan model 3D itu? Nama yang tidak dikenal (mis. "Celana") bukan kemeja: tetap tampil sebagai produknya sendiri. */
const sameKind = (s: ArtSeed, m: MockupTemplate) => !!s.model3d && !m.model3d && s.category === knownCategoryOf(m) && (!s.named || s.named.test(m.name))

/**
 * Model 3D yang menggantikan mockup foto ini di katalog (foto PDH → PDH 3D), atau undefined.
 * Mockup fotonya tetap tersimpan dan tampil di Dasbor Admin.
 */
export function replacementOf(m: MockupTemplate) {
  const seed = ART_SEEDS.find((s) => sameKind(s, m))
  return seed?.model3d ? { productId: seed.id, title: MODELS_3D[seed.model3d].title } : undefined
}
const replacedBy3D = (m: MockupTemplate) => !!replacementOf(m)

/**
 * Rekaman admin bawaan untuk tiap model 3D (dipakai bila admin belum menyimpan versinya sendiri).
 * Bila model 3D menggantikan mockup foto (mis. PDH), harga, deskripsi, diskon, foto
 * gantungan, dan foto katalognya diambil dari mockup foto itu, jadi katalog & rak tetap sama seperti sebelumnya.
 */
export function builtinMockups(stored: MockupTemplate[] = []): MockupTemplate[] {
  return ART_SEEDS.filter((s) => s.model3d).map((s) => {
    const photos = stored.filter((m) => sameKind(s, m))
    const donor = photos.find((m) => !m.id.startsWith('demo_')) ?? photos[0]
    const discounts = s.discounts ?? DEFAULT_DISCOUNTS
    return {
      id: s.id,
      model3d: s.model3d,
      // Etalase (baru foto gantungan) yang jadi 3D: namanya di rak tetap
      name: (donor && !donor.frontImg && donor.name.trim()) || s.name,
      category: ADMIN_CATEGORY[s.category] ?? CATEGORY_LABEL[s.category],
      basePrice: donor?.basePrice || seedPrice(s),
      description: donor?.description || s.description,
      defaultBaseColor: s.body,
      printZones: zonesOf3D(s.model3d!),
      hangerFrontImg: donor ? donor.hangerFrontImg : hangerOf(s, 'front'),
      hangerSideImg: donor ? donor.hangerSideImg : hangerOf(s, 'side'),
      hangerBackImg: donor ? donor.hangerBackImg : hangerOf(s, 'back'),
      catalogPhotos: donor?.catalogPhotos,
      discount12: donor?.discount12 ?? discounts.d12,
      discount50: donor?.discount50 ?? discounts.d50,
      discount100: donor?.discount100 ?? discounts.d100,
      createdAt: 0,
    }
  })
}

/**
 * Daftar mockup untuk Dasbor Admin: model 3D bawaan di depan, lalu mockup foto. Etalase yang id-nya sama dengan
 * model 3D-nya (rompi) sudah menjadi kartu 3D itu, jadi tidak tampil dua kali.
 */
export function withBuiltinMockups(stored: MockupTemplate[]): MockupTemplate[] {
  const models = builtinMockups(stored).map((b) => stored.find((m) => m.model3d === b.model3d) ?? b)
  return [...models, ...stored.filter((m) => !m.model3d && !models.some((b) => b.id === m.id))]
}

/** Id produk katalog untuk satu rekaman mockup (model 3D memakai id yang sama; foto yang digantikan → model 3D-nya). */
export function productIdOf(m: MockupTemplate): string {
  return m.model3d ? m.id : (replacementOf(m)?.productId ?? `m-${m.id}`)
}

/** Foto katalog rekaman ini, path-nya siap dipakai (situs di sub-folder). */
function catalogPhotosOf(m?: MockupTemplate): CatalogPhoto[] | undefined {
  const list = m?.catalogPhotos?.filter((p) => p.src).map((p) => ({ ...p, src: assetUrl(p.src)! }))
  return list?.length ? list : undefined
}

function knownCategoryOf(m: MockupTemplate): GarmentType | undefined {
  // Dari kategorinya saja: "PDH bordir bendera" tetap PDH
  if (isAccessory(m.category)) return m.category === 'Aksesori lain' ? 'aksesori' : (m.category.toLowerCase() as GarmentType)
  const c = `${m.category} ${m.name}`.toLowerCase()
  if (/lanyard|id ?card/.test(c)) return 'lanyard'
  if (/pdh|pdl|dinas/.test(c)) return 'pdh'
  if (/jersey|futsal/.test(c)) return 'jersey'
  if (/almamater|blazer|\bjas\b/.test(c)) return 'jas'
  if (/polo/.test(c)) return 'polo'
  if (/kaos|t-?shirt/.test(c)) return 'kaos'
  if (/rompi|vest/.test(c)) return 'rompi'
  if (/hoodie|sweater/.test(c)) return 'hoodie'
  if (/jaket|bomber|jacket/.test(c)) return 'jaket'
  return /kemeja|\bshirt\b/.test(c) ? 'kemeja' : undefined
}
const categoryOf = (m: MockupTemplate): GarmentType => knownCategoryOf(m) ?? 'kemeja'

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
    rackBack: assetUrl(m.hangerBackImg),
    catalogPhotos: catalogPhotosOf(m),
    discounts: {
      d12: m.discount12 ?? DEFAULT_DISCOUNTS.d12,
      d50: m.discount50 ?? DEFAULT_DISCOUNTS.d50,
      d100: m.discount100 ?? DEFAULT_DISCOUNTS.d100,
    },
  }
}

/** Produk etalase saja: rekaman yang punya foto gantungan tapi belum punya foto/model untuk Studio. */
function showcaseProduct(m: MockupTemplate): Product {
  const category = categoryOf(m)
  return {
    id: `m-${m.id}`,
    category,
    name: m.name,
    description: m.description ?? '',
    details: [CATEGORY_LABEL[category], isAccessory(m.category) ? 'Pesan lewat konsultasi' : 'Desain 3D segera hadir'],
    basePrice: m.basePrice || 0,
    source: { type: 'photo', mockup: m },
    colorSlots: [{ key: 'base', label: 'Seluruh kain', default: m.defaultBaseColor || '#ffffff' }],
    sides: ['front'],
    printZones: [],
    showcaseOnly: true,
    shelf: SHELF[category],
    rackFront: assetUrl(m.hangerFrontImg || (isAccessory(m.category) ? m.frontImg : undefined)),
    rackSide: assetUrl(m.hangerSideImg),
    rackBack: assetUrl(m.hangerBackImg),
    catalogPhotos: catalogPhotosOf(m),
    discounts: {
      d12: m.discount12 ?? DEFAULT_DISCOUNTS.d12,
      d50: m.discount50 ?? DEFAULT_DISCOUNTS.d50,
      d100: m.discount100 ?? DEFAULT_DISCOUNTS.d100,
    },
  }
}

/**
 * Susun katalog: hanya produk milik toko, yaitu model 3D (kaos, PDH, kemeja, …) dan mockup foto dari Dasbor Admin.
 * Ilustrasi contoh bawaan (polo, rompi, jaket, dll.) tidak ditampilkan. Model 3D menggantikan mockup foto
 * berkategori sama (PDH 3D menggantikan foto PDH), dan mockup contoh ("demo_") disembunyikan bila sudah
 * ada mockup asli.
 */
export function buildCatalog(mockups: MockupTemplate[]): Product[] {
  const models = mockups.filter((m) => m.model3d)
  const photoMockups = mockups.filter((m) => !m.model3d)
  const real = photoMockups.filter((m) => !m.id.startsWith('demo_'))
  const usable = (real.length ? real : photoMockups).filter((m) => m.frontImg && !isAccessory(m.category))
  const replacing = new Set(ART_SEEDS.filter((s) => usable.some((m) => sameKind(s, m))).map((s) => s.id))
  const photos = usable.filter((m) => !replacedBy3D(m)).map(photoProduct)
  // Etalase saja (belum bisa didesain): paling ujung rak
  const showcase = real.filter((m) => (isAccessory(m.category) ? m.frontImg || m.hangerFrontImg : !m.frontImg && m.hangerFrontImg) && !replacedBy3D(m)).map(showcaseProduct)
  const arts = ART_SEEDS.filter((s) => s.model3d).map((s) =>
    artProduct(s, s.model3d ? models.find((m) => m.model3d === s.model3d) : undefined),
  )
  // Urutan rak: foto asli (atau model 3D penggantinya) di tengah agar jadi pusat perhatian.
  const centre = arts.filter((p) => replacing.has(p.id))
  const rest = arts.filter((p) => !centre.includes(p))
  const mid = Math.floor(rest.length / 2)
  return [...rest.slice(0, mid), ...centre, ...photos, ...rest.slice(mid), ...showcase]
}

/** Katalog untuk pembeli: produk yang harga dasarnya belum diisi hanya bisa dibuka Admin (lihat Product.unpriced). */
export const forBuyers = (catalog: Product[]): Product[] =>
  catalog.flatMap((p) => (!p.unpriced ? p : p.unpriced === 'consult' ? { ...p, showcaseOnly: true, details: [CATEGORY_LABEL[p.category], 'Desain 3D segera hadir'] } : []))

/** Jas, rompi, PDH & kemeja: titik cetak & bagian warna mengikuti saku (dan pilihan model) yang terpasang. Hasilnya disimpan per susunan. */
const pocketCache = new WeakMap<Product, WeakMap<object, WeakMap<object, Product>>>()
function productForPockets(product: Product, model: Model3DSpec, design: Pick<Design, 'pockets' | 'vest' | 'shirt'>): Product {
  const pockets = pocketsOf(model, design.pockets)!
  const vest = vestOf(model, design.vest)
  const shirt = shirtOf(model, design.shirt)
  const options = vest ?? shirt ?? pockets
  let byProduct = pocketCache.get(product)
  if (!byProduct) pocketCache.set(product, (byProduct = new WeakMap()))
  let byPockets = byProduct.get(pockets)
  if (!byPockets) byProduct.set(pockets, (byPockets = new WeakMap()))
  let out = byPockets.get(options)
  if (!out) {
    out = {
      ...product,
      colorSlots: product.colorSlots.filter((s) => (vest ? vestSlotUsed(model, vest, pockets, s.key) : shirt ? shirtSlotUsed(model, shirt, pockets, s.key) : pocketSlotUsed(model, pockets, s.key))),
      printZones: pocketZones(model, product.printZones, design.pockets),
    }
    byPockets.set(options, out)
  }
  return out
}

/** Kaos, PDH & kemeja: model, titik cetak & skala sisi dari lengan itu, dan harga dasar + tambahan lengannya. */
const sleeveCache = new WeakMap<Product, Map<SleeveId, Product>>()
function productForSleeve(product: Product, base: Model3DSpec, sleeve?: string): Product {
  if (!sleevesOf(base).length) return product
  const model = modelVariant(base, sleeve)
  const id = model.sleeve!
  let byProduct = sleeveCache.get(product)
  if (!byProduct) sleeveCache.set(product, (byProduct = new Map()))
  const hit = byProduct.get(id)
  if (hit) return hit
  const out: Product = {
    ...product,
    model3d: model,
    sleeve: id,
    sideScale: sideScale3d(model),
    basePrice: product.basePrice + (product.sleevePrices?.[id] ?? 0),
    // Bagian warna yang tidak ada di lengan ini disembunyikan (mis. PDH lengan pendek tanpa Manset)
    colorSlots: product.colorSlots.filter((s) => {
      const parts = model.parts[s.key]
      return !model.info.bagian || !parts || parts.some((p) => model.info.bagian!.some((b) => b.id === p))
    }),
    printZones: zonesOnSleeve(model, product.printZones),
  }
  byProduct.set(id, out)
  return out
}

/** Jersey: harga, bagian warna & titik cetak untuk satu setel, baju saja, atau celana saja, dan namanya menurut kerah & potongannya. */
const jerseyCache = new WeakMap<Product, Map<string, Product>>()
function productForJersey(product: Product, model: Model3DSpec, design: Pick<Design, 'jersey'>): Product {
  const j = jerseyOf(model, design.jersey)!
  const key = [j.tampil, j.kerah, j.tali, j.potongan, j.ujung, !!j.pola].join('|')
  let byProduct = jerseyCache.get(product)
  if (!byProduct) jerseyCache.set(product, (byProduct = new Map()))
  let out = byProduct.get(key)
  if (!out) {
    const { shirt, shorts } = product.jerseyPrices ?? {}
    const arm = product.sleevePrices?.[product.sleeve!] ?? 0
    const set = product.basePrice - arm
    out = {
      ...product,
      basePrice: j.tampil === 'celana' ? shorts || set : (j.tampil === 'baju' && shirt ? shirt : set) + arm,
      // Celana saja: tanpa lengan
      sleeve: j.tampil === 'celana' ? undefined : product.sleeve,
      colorSlots: product.colorSlots.flatMap((s) => {
        const label = jerseySlotLabel(model, j, s.key, s.label)
        return label ? [{ ...s, label }] : []
      }),
      printZones: jerseyZones(j, product.printZones),
    }
    byProduct.set(key, out)
  }
  return out
}

/** Kaos polo: bagian warna mengikuti pilihannya (rib lengan, saku, kancing atau resleting). */
const poloCache = new WeakMap<Product, Map<string, Product>>()
function productForPolo(product: Product, model: Model3DSpec, design: Pick<Design, 'polo'>): Product {
  const p = poloOf(model, design.polo)!
  const key = [p.ujung, p.saku, p.bukaan].join('|')
  let byProduct = poloCache.get(product)
  if (!byProduct) poloCache.set(product, (byProduct = new Map()))
  let out = byProduct.get(key)
  if (!out) {
    out = {
      ...product,
      colorSlots: product.colorSlots.flatMap((s) => {
        const label = poloSlotLabel(p, s.key, s.label)
        return label ? [{ ...s, label }] : []
      }),
    }
    byProduct.set(key, out)
  }
  return out
}

/** Jaket: bagian warna mengikuti pilihan & sakunya (rib, manset, ban, kupluk, tutup saku, …). */
const jaketCache = new WeakMap<Product, Map<string, Product>>()
function productForJaket(product: Product, model: Model3DSpec, design: Pick<Design, 'jaket' | 'pockets'>): Product {
  const j = jaketOf(model, design.jaket)!
  const pockets = pocketsOf(model, design.pockets)!
  const colorSlots = product.colorSlots.flatMap((s) => {
    const label = jaketSlotLabel(model, j, pockets, s.key, s.label)
    return label ? [{ ...s, label }] : []
  })
  const key = colorSlots.map((s) => s.label).join('|')
  let byProduct = jaketCache.get(product)
  if (!byProduct) jaketCache.set(product, (byProduct = new Map()))
  let out = byProduct.get(key)
  if (!out) byProduct.set(key, (out = { ...product, colorSlots }))
  return out
}

/** Hoodie: jumper tanpa warna resleting, model resleting tanpa titik cetak di tengah dada. */
const hoodieCache = new WeakMap<Product, Map<string, Product>>()
function productForHoodie(product: Product, model: Model3DSpec, design: Pick<Design, 'hoodie'>): Product {
  const h = hoodieOf(model, design.hoodie)!
  let byProduct = hoodieCache.get(product)
  if (!byProduct) hoodieCache.set(product, (byProduct = new Map()))
  let out = byProduct.get(h.model)
  if (!out) byProduct.set(h.model, (out = { ...product, colorSlots: product.colorSlots.filter((s) => hoodieSlotUsed(h, s.key)), printZones: hoodieZones(model, h, product.printZones) }))
  return out
}

/** Sweater: warna saku hanya bila bersaku. */
const plainCache = new WeakMap<Product, Product>()
function productForSweater(product: Product, model: Model3DSpec, design: Pick<Design, 'sweater'>): Product {
  if (sweaterPocket(sweaterOf(model, design.sweater)!)) return product
  let out = plainCache.get(product)
  if (!out) plainCache.set(product, (out = { ...product, colorSlots: product.colorSlots.filter((s) => s.key !== 'pocket') }))
  return out
}

/**
 * Produk menurut desainnya: lengan (kaos, PDH, kemeja, jersey, polo), lalu saku & pilihan modelnya (jas, rompi, PDH, kemeja, jersey, polo, jaket, hoodie, sweater). Produk tanpa
 * pilihan itu dikembalikan apa adanya. Hasilnya disimpan, jadi pemanggilan yang sama memberi objek yang sama.
 */
export function productFor(product: Product, design: Pick<Design, 'sleeve' | 'pockets' | 'vest' | 'shirt' | 'jersey' | 'polo' | 'jaket' | 'hoodie' | 'sweater'>): Product {
  if (!product.model3d) return product
  const out = productForSleeve(product, product.model3d, design.sleeve)
  if (out.model3d?.jersey) return productForJersey(out, out.model3d, design)
  if (out.model3d?.polo) return productForPolo(out, out.model3d, design)
  if (out.model3d?.jaket) return productForJaket(out, out.model3d, design)
  if (out.model3d?.hoodie) return productForHoodie(out, out.model3d, design)
  if (out.model3d?.sweater) return productForSweater(out, out.model3d, design)
  return out.model3d?.pockets ? productForPockets(out, out.model3d, design) : out
}

/** Nama produk beserta lengannya ("Kaos Raglan · Lengan panjang") untuk pesanan, WhatsApp, dan lembar produksi. */
export function productLabel(product: Product) {
  return product.sleeve ? `${product.name} · ${SLEEVE_LABEL[product.sleeve]}` : product.name
}

/** Warna awal desain baru. Bagian yang mengikuti bagian lain sengaja tidak diisi. */
export function defaultColors(product: Product): Record<string, string> {
  return Object.fromEntries(product.colorSlots.filter((s) => !s.follow).map((s) => [s.key, s.default]))
}

export const SIDE_LABEL: Record<ViewSide, string> = {
  front: 'Depan',
  back: 'Belakang',
  left: 'Kiri',
  right: 'Kanan',
}
/** Nama satu sisi produk ini (lanyard: Tali luar, Kartu depan, …). */
export const sideName = (product: Pick<Product, 'model3d'>, side: ViewSide) => (product.model3d?.sideNames ?? SIDE_LABEL)[side]
