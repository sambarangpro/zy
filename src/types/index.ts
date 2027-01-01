import type { Design, Finish } from '@/lib/design'

// 4 Sudut Pandang (Depan, Belakang, Kiri, Kanan)
export type ViewSide = 'front' | 'back' | 'left' | 'right'

export type GarmentType = 'pdh' | 'kaos' | 'rompi' | 'kemeja' | 'polo' | 'jaket' | 'hoodie' | 'jas' | 'jersey' | 'lanyard' | 'topi' | 'selempang' | 'bendera' | 'aksesori'

export interface GarmentColorParts {
  body: string
  collar: string
  sleeves: string
  pocket: string
  accent?: string
  [key: string]: string | undefined
}

export interface FabricOption {
  id: string
  name: string
  category: GarmentType
  basePrice: number
  description: string
  tag?: string
  recommendedFor?: string
  badge?: string
}

export type PrintSizeCategory =
  | 'Logo Kecil (≤10×10cm)'
  | 'Sablon A5 (15×21cm)'
  | 'Sablon A4 (21×30cm)'
  | 'Sablon A3 (30×42cm)'
  | 'Sablon A3+ (32×48cm)'

export interface CanvasGraphic {
  id: string
  type: 'image' | 'text'
  side: ViewSide
  content: string // image dataUrl or text string
  x: number // percentage 0-100
  y: number // percentage 0-100
  viewPositions?: Partial<Record<ViewSide, { x: number; y: number }>> // independen koordinat per tampak (depan, belakang, samping) agar pergeseran di satu sisi tidak menggeser sisi lain
  scale: number // 0.2 to 2.5
  scaleX?: number // for flip horizontal (-1 or 1)
  scaleY?: number // for flip vertical (-1 or 1)
  rotation: number // degrees -180 to 180 (rotasi 2D / Z-axis)
  rotationX?: number // degrees -85 to 85 (perspektif 3D vertikal / pitch)
  rotationY?: number // degrees -85 to 85 (perspektif Y menyamping 3D / yaw)
  rotationZ?: number // degrees -180 to 180 (alias eksplisit untuk Z-axis)
  enableAutoClipping?: boolean // auto clipping mask mengikuti siluet kain blangko
  textColor?: string
  fontFamily?: string
  fontSize?: number
  technique: 'sablon' | 'bordir'
  label?: string
  sizeCategory?: PrintSizeCategory
  calculatedPrice?: number
  zIndex?: number
  opacity?: number // 0 to 100
  blendMode?: 'normal' | 'multiply' | 'screen' | 'overlay'
  isLocked?: boolean
}

export interface StudioLighting {
  brightness: number // -50 to 50
  contrast: number // -50 to 50
  saturation: number // -50 to 50
  shadowDepth: number // 0 to 100 (percentage)
}

export interface ColorablePart {
  id: string
  name: string // e.g. "Kerah", "Saku Dada", "Kancing", "Garis Kancing", "Badan Utama", "Lengan"
  side: ViewSide // 'front' | 'back' | 'left' | 'right'
  defaultColor: string // Hex code e.g. '#1e293b'
  maskImg?: string // DataURL or image URL of isolated transparent PNG / SVG mask
  groupId?: string // Link across 4 sides (e.g. 'part_group_1', 'kerah', etc.)
  icon?: string // ID icon bagian pakaian (e.g. 'collar', 'pocket', 'buttons', dll.)
}

// Definisi Titik Garis Panduan Area Sablon Aman (Print Safe Zones)
export interface PrintZone {
  id: string
  name: string
  x: number // percentage (0 - 100) center x
  y: number // percentage (0 - 100) center y
  width: number // percentage (0 - 100)
  height: number // percentage (0 - 100)
  side: ViewSide // 'front' | 'back' | 'left' | 'right'
  price: number // Harga sablon / cetak pada titik ini (Rp)
  maxSizeCm?: string // Ukuran fisik misal "10×10 cm", "A4 (21×30 cm)", "A3 (30×42 cm)"
  description?: string
  rotationX?: number // degrees -85 to 85 (kemiringan sudut pandang X vertikal / pitch)
  rotationY?: number // degrees -85 to 85 (kemiringan sudut pandang Y menyamping 3D / yaw)
  rotationZ?: number // degrees -180 to 180 (sudut putar 2D bidang kain / roll)
  enableAutoClipping?: boolean // aktifkan clipping mask otomatis mengikuti siluet kain baju
  /** Model 3D: letak & ukuran diatur sendiri di Dasbor Admin (tanpa ini letak & ukuran selalu dari modelnya). */
  custom?: boolean
  /** Model 3D: titik buatan Admin (tidak ada di modelnya), jadi bisa dihapus. */
  added?: boolean
  /** Jersey: pola kaki celana tempat titik ini berada (sisi depan & belakang punya lebih dari satu pola); kosong = pola sisinya. */
  pola?: string
  /** Model 3D: lengan yang dipratinjau saat letaknya diatur; di lengan lain jaraknya dalam cm tetap sama. */
  sleeve?: string
}

/** Model 3D: tambahan harga per pcs bila kain memakai lebih dari satu warna, diisi di Dasbor Admin. */
export interface ColorPrices {
  /** Kain 2 warna. */
  two?: number
  /** Kain 3 warna atau lebih. */
  more?: number
}

/** Satu foto katalog produk: model/varian lain, dengan keterangan singkat. */
export interface CatalogPhoto {
  src: string
  caption?: string
}

/** Jas almamater: tambahan harga bis per pcs, diisi di Dasbor Admin. Kosong = Rp 0. */
export interface BisPrices {
  /** Tepi jas (kerah, lapel, tepi depan & kelim). */
  edge?: number
  /** Semua saku atas (dada). */
  pocketsTop?: number
  /** Semua saku bawah. */
  pocketsBottom?: number
  /** Tiap baris bis lengan (melingkar di kedua lengan). */
  sleeveRow?: number
}

/**
 * Jas, rompi, PDH, kemeja & jaket: harga saku, diisi di Dasbor Admin; dihitung per saku (kanan & kiri = 2). Kosong = Rp 0.
 * Susunan saku awal sudah termasuk harga bajunya, jadi hanya kelebihannya yang ditambahkan.
 */
export interface PocketPrices {
  /** Menurut jenis saku (info.saku.jenis[].id). */
  kinds?: Partial<Record<string, number>>
  /** Menurut pengunci tutup ('kancing' | 'perekat' | 'besi'). */
  locks?: Partial<Record<string, number>>
  /** PDH & kemeja: tambahan untuk tiap saku yang kain atau tutupnya disambung dari beberapa warna. */
  colors?: number
}

/** Rompi: tambahan harga per pcs untuk pilihannya, diisi di Dasbor Admin. Kosong = Rp 0. */
export interface VestPrices {
  /** Menurut jenis kain (info.kain.pilihan[].id). */
  fabrics?: Partial<Record<string, number>>
  hood?: number
  /** Belahan V terbalik. */
  slit?: number
  /** Ventilasi punggung (jenis mana pun). */
  vent?: number
  /** Per bis / pita di badan, menurut bahannya ('kain' | 'nilon' | 'garis' | 'reflektif'). */
  tapes?: Partial<Record<string, number>>
  /** Reflektif di tepi, per letak ('leher' | 'lengan' | 'bawah' | 'saku'). */
  edges?: Partial<Record<string, number>>
}

/** PDH & kemeja: tambahan harga pilihan modelnya per pcs (diisi di Dasbor Admin). Kosong = Rp 0. */
export interface ShirtPrices {
  /** Kemeja: menurut jenis kain (info.kain.pilihan[].id). */
  fabrics?: Partial<Record<string, number>>
  /** Menurut kerahnya (info.kerah.pilihan[].id). */
  collars?: Partial<Record<string, number>>
  /** Ventilasi punggung (jenis mana pun). */
  vent?: number
  /** Lidah punggung, per buah (kiri & kanan = 2). */
  backFlap?: number
  /** Kemeja: badan dipanjangkan, per cm. */
  lengthPerCm?: number
  /** Kemeja: belahan di kedua sampingnya. */
  sideSlit?: number
  /** Bis kain melingkar, per letak. */
  clothBis?: number
  /** Satu potongan bis kain, berapa pun panjangnya. */
  clothBisPiece?: number
}

/** Model dengan potongan warna (PDH & kemeja): tambahan harga per pcs, diisi di Dasbor Admin. Kosong = Rp 0. */
export interface CutPrices {
  /** Tiap potongan kain yang diberi warna sendiri. */
  piece?: number
  /** Bis kain di sepanjang satu garis potong. */
  piping?: number
}

/** Jersey: harga pilihannya per pcs, diisi di Dasbor Admin; harga dasarnya = satu setel. */
export interface JerseyPrices {
  /** Harga baju saja & celana saja (bukan tambahan); kosong = sama dengan satu setel. */
  shirt?: number
  shorts?: number
  /** Tambahan menurut kerahnya (info.kerah[].id). */
  collars?: Partial<Record<string, number>>
  raglan?: number
  /** Tambahan menurut ujung lengannya ('rib' | 'karet'). */
  cuffs?: Partial<Record<string, number>>
  /** Bergambar motif, atau dicetak dari satu berkas pola cutting. */
  print?: number
}

/** Kaos polo: tambahan harga pilihannya per pcs, diisi di Dasbor Admin. Kosong = Rp 0. */
export interface PoloPrices {
  /** Menurut bahannya (info.kain[].id). */
  fabrics?: Partial<Record<string, number>>
  /** Menurut bagian depannya (info.bukaan[].id). */
  openings?: Partial<Record<string, number>>
  /** Ujung lengan rib. */
  cuff?: number
  pocket?: number
  /** Garis rajutan, per letak (kerah, rib lengan). */
  stripe?: number
}

/** Jaket: tambahan harga pilihannya per pcs, diisi di Dasbor Admin. Kosong = Rp 0. Kuncinya = id di info.pilihan & info.kain. */
export interface JaketPrices {
  fabrics?: Partial<Record<string, number>>
  thickness?: Partial<Record<string, number>>
  collars?: Partial<Record<string, number>>
  hoods?: Partial<Record<string, number>>
  cuffs?: Partial<Record<string, number>>
  hems?: Partial<Record<string, number>>
}

/** Hoodie: tambahan harga menurut modelnya per pcs, diisi di Dasbor Admin. Kosong = Rp 0. */
export interface HoodiePrices {
  /** Kuncinya = id di info.pilihan.model ('jumper', 'resleting'). */
  models?: Partial<Record<string, number>>
}

/** Sweater: tambahan harga pilihannya per pcs, diisi di Dasbor Admin. Kosong = Rp 0. */
export interface SweaterPrices {
  /** Saku kanguru. */
  pocket?: number
}

/** Lanyard: tambahan harga pilihannya per pcs, diisi di Dasbor Admin. Kosong = Rp 0. */
export interface LanyardPrices {
  /** Kuncinya = id di info.pilihan.kait ('standar', 'oval', 'kotak'). */
  hooks?: Partial<Record<string, number>>
  /** Kuncinya = id di info.pilihan.stopper ('lingkaran', 'gesper'). */
  stoppers?: Partial<Record<string, number>>
}

/** Ukuran satu foto sisi pada model badan (semua dalam pecahan 0–1). */
export interface RigView {
  /** Garis tengah badan (pecahan lebar foto). */
  cx: number
  /** Ujung atas baju (pecahan tinggi foto). */
  top: number
  /** Skala foto ini dibanding foto depan (1 = sama). */
  k: number
  /** Tinggi ÷ lebar foto. */
  aspect: number
}

/**
 * Model badan sederhana yang diukur dari siluet 4 foto: badan = superelips,
 * lengan = tabung di kiri & kanan. Satuan = lebar foto depan.
 */
export interface GarmentRig {
  views: Partial<Record<ViewSide, RigView>>
  torso: {
    a: number
    b: number
    /** Profil per ketinggian (0 → y1, satuan model): setengah lebar, setengah tebal, dan geser depan–belakang. */
    y1?: number
    half?: number[]
    depth?: number[]
    mid?: number[]
  }
  sleeve: { rx: number; rz: number; z: number; top: number; bottom: number; axis: number[] }
}

// Model Mockup Seragam Custom yang dibuat oleh pengguna di Dashboard
export interface MockupTemplate {
  id: string
  name: string
  category: string // 'Kaos' | 'Kemeja' | 'PDH' | 'Rompi' | 'Polo' | 'Jaket' | dll
  basePrice: number
  description?: string

  // === GAMBAR KANVAS (untuk editor Studio Canvas — flat/datar, tanpa hanger) ===
  frontImg?: string // DataURL or Image URL
  backImg?: string
  leftImg?: string
  rightImg?: string

  // === GAMBAR HANGER / SHOWROOM (untuk tampilan Rak Gantungan 3D — realistis dengan hanger) ===
  hangerFrontImg?: string // PNG transparan tampak depan seragam + hanger (untuk showroom)
  hangerSideImg?: string  // PNG transparan tampak samping seragam + hanger (untuk showroom)
  hangerBackImg?: string  // PNG transparan tampak belakang + hanger (tampilan detail rak; kosong = pakai depan)

  enableClippingMask?: boolean // metode clipping mask otomatis
  defaultBaseColor?: string // Warna dasar keseluruhan seragam (di bawah semua layer)
  colorParts?: ColorablePart[] // Area / bagian baju yang bisa diganti warnanya secara instan
  printZones?: PrintZone[] // Garis panduan sablon (posisi, ukuran, dan harga tiap titik diatur owner)
  discount12?: number // default: 5000
  discount50?: number // default: 10000
  discount100?: number // default: 15000
  /** Mockup 3D bawaan (kunci model, mis. "kaos-oneck"): tanpa foto & masker; nama, harga, dan harga titik cetak diatur di sini. */
  model3d?: string
  /** Model 3D dengan efek teknik (PDH): tambahan harga per titik untuk tiap teknik, di atas harga titik cetak. Kosong = Rp 0. */
  finishPrices?: Partial<Record<Finish, number>>
  /** Model 3D: tambahan harga per pcs menurut lengan ('pendek' | '34' | 'panjang'), diisi di Dasbor Admin. */
  sleevePrices?: Partial<Record<string, number>>
  /** PDH: tambahan harga pita reflektif melingkar per letak per pcs, diisi di Dasbor Admin. Kosong = Rp 0. */
  reflectivePrice?: number
  /** PDH: harga satu potongan pita reflektif per pcs (berapa pun panjangnya), diisi di Dasbor Admin. Kosong = Rp 0. */
  reflectivePiecePrice?: number
  /** Jas almamater: tambahan harga bis per letak per pcs. */
  bisPrices?: BisPrices
  /** Jas, rompi, PDH, kemeja & jaket: harga saku tambahan & pengunci tutupnya. */
  pocketPrices?: PocketPrices
  /** Rompi: tambahan harga kain, kupluk, belahan, ventilasi, bis & pita. */
  vestPrices?: VestPrices
  /** PDH & kemeja: tambahan harga kerah, bis kain & pilihan khususnya masing-masing per pcs. Kosong = Rp 0. */
  shirtPrices?: ShirtPrices
  /** Model dengan potongan warna: harga per potongan kain berwarna & bis di garisnya. */
  cutPrices?: CutPrices
  /** Jersey: harga baju saja, celana saja & tambahan tiap pilihannya. */
  jerseyPrices?: JerseyPrices
  /** Kaos polo: tambahan harga bahan, bagian depan, rib, saku & garis rajutan. */
  poloPrices?: PoloPrices
  /** Jaket: tambahan harga bahan, ketebalan, kerah, kupluk, ujung lengan & bagian bawah. */
  jaketPrices?: JaketPrices
  /** Hoodie: tambahan harga menurut modelnya (jumper, resleting). */
  hoodiePrices?: HoodiePrices
  /** Sweater: tambahan harga saku kanguru. */
  sweaterPrices?: SweaterPrices
  /** Lanyard: tambahan harga kait & stopper. */
  lanyardPrices?: LanyardPrices
  /** Model 3D: tambahan harga kain lebih dari satu warna per pcs. Kosong = Rp 0. */
  colorPrices?: ColorPrices
  /** Katalog model & varian (pop-up rak → "Lihat katalog"). Path "/catalog/…" atau data URL (belum terbit). */
  catalogPhotos?: CatalogPhoto[]
  createdAt: number
}

export interface SizeBreakdown {
  S: number
  M: number
  L: number
  XL: number
  XXL: number
  '3XL': number
  Custom: number
}

export interface OrderData {
  mockupId: string
  mockupName: string
  sizes: SizeBreakdown
  technique: 'bordir' | 'sablon' | 'kombinasi'
  customerName: string
  customerPhone: string
  customerCompany: string
  customerAddress: string
  targetDate: string
  notes: string
  graphics: CanvasGraphic[]
}

export interface PortfolioItem {
  id: string
  title: string
  /** Nama klien; kosong = tidak disebut. */
  client: string
  category: GarmentType | string
  fabric: string
  technique: string
  quantity: number
  /** Foto hasil produksi (opsional, tanpa orang). Kosong = digambar otomatis dari warnanya. */
  imageUrl?: string
  /** Foto dokumentasi pesanan (foto pertama = sampul). Path "/portfolio/…" atau data URL (belum terbit). */
  photos?: string[]
  /** Desain Studio pesanan ini, supaya bisa dipakai lagi oleh pengunjung ("Gunakan desain ini"); kosong = tanpa desain. */
  design?: Design
  /** Gambar desain itu tanpa latar: tampak depan, lalu belakang. */
  designShots?: string[]
  rating?: number
  description: string
  colors: GarmentColorParts
}
