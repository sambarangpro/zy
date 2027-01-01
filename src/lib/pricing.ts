// ==========================================================
// SATU rumus harga untuk Studio, form pesanan, WhatsApp, dan SPK.
// ==========================================================
import type { FabricOption, PrintZone } from '@/types'
import { FABRICS } from '@/data/garments'
import type { Product } from '@/lib/catalog'
import { isBrand, type Design, type DesignLayer, type DesignReflective, type PocketEntry, type TextLayer } from '@/lib/design'
import { fabricGroups } from '@/lib/colorGroups'
import { cutsOf, visibleCuts } from '@/lib/cuts'
import { jerseyOf, TEAM, usedMotifs } from '@/lib/jersey'
import { cm, jerseyNeck, reflectivePlacements } from '@/lib/model3d'
import { lanyardInfo, lanyardOf } from '@/lib/lanyard'
import { HOODIE_FABRICS, hoodieName, hoodieOf } from '@/lib/hoodie'
import { sweaterOf, sweaterPocket } from '@/lib/sweater'
import { jaketFabrics, jaketName, jaketOf } from '@/lib/jaket'
import { openingName, poloFabrics, poloOf, poloStripes } from '@/lib/polo'
import { bisPlaces, hasFlap, pocketsOf, usedExtraColors } from '@/lib/pockets'
import { backFlapCount, clothBisPlacements, shirtCollarOf, shirtInfo, shirtOf } from '@/lib/shirt'
import { vestEdges, vestInfo, vestOf } from '@/lib/vest'

export const SIZES = ['S', 'M', 'L', 'XL', 'XXL', '3XL', 'Custom'] as const
export type Size = (typeof SIZES)[number]

export const SIZE_SURCHARGE: Record<Size, number> = {
  S: 0,
  M: 0,
  L: 0,
  XL: 0,
  XXL: 5000,
  '3XL': 10000,
  Custom: 15000,
}

/** Tarif cetak berdasarkan lebar logo (di luar titik yang ditentukan admin). */
const SIZE_TIERS = [
  { maxW: 0.16, label: 'Logo kecil (±10 cm)', price: 10000 },
  { maxW: 0.26, label: 'A5 (15×21 cm)', price: 15000 },
  { maxW: 0.36, label: 'A4 (21×30 cm)', price: 20000 },
  { maxW: 0.5, label: 'A3 (30×42 cm)', price: 35000 },
  { maxW: Infinity, label: 'A3+ (32×48 cm)', price: 45000 },
]

/**
 * Bahan yang ditawarkan & harga bajunya per pcs dengan bahan itu.
 * Rompi, kemeja, polo, jaket, hoodie & sweater: kain yang bisa ditampilkan di 3D-nya, harga dasar + tambahan tiap kain dari Dasbor Admin.
 */
export function fabricsFor(product: Product): FabricOption[] {
  const own = ownFabrics(product)
  if (own)
    return own.kinds.map((k) => ({
      id: k.id,
      name: k.nama,
      category: product.category,
      description: k.keterangan,
      basePrice: product.basePrice + (own.prices?.[k.id] ?? 0),
    }))
  // Jersey: toko belum menentukan daftar kainnya
  if (product.model3d?.jersey) return [{ id: 'jersey', name: 'Bahan jersey', category: 'jersey', description: 'Jenis kainnya dipastikan bersama admin lewat WhatsApp.', basePrice: product.basePrice }]
  // Lanyard: satu bahan saja, jadi tidak ditawarkan sebagai pilihan (lihat OrderPage)
  if (product.model3d?.lanyard) return [{ id: 'lanyard', name: 'Lanyard', category: 'lanyard', description: '', basePrice: product.basePrice }]
  const list = FABRICS.filter((f) => f.category === product.category)
  return list.length ? list : FABRICS.filter((f) => f.category === 'kemeja')
}

/** Kain & tambahan harganya bila pilihannya dari modelnya sendiri, bukan dari daftar bahan toko. */
function ownFabrics({ model3d: model, vestPrices, shirtPrices, poloPrices, jaketPrices }: Product) {
  if (model?.vest) return { kinds: vestInfo(model).kain.pilihan, prices: vestPrices?.fabrics }
  if (model?.polo) return { kinds: poloFabrics(model), prices: poloPrices?.fabrics }
  if (model?.jaket) return { kinds: jaketFabrics(model), prices: jaketPrices?.fabrics }
  // Sweater & hoodie sama-sama fleece
  if (model?.hoodie || model?.sweater) return { kinds: HOODIE_FABRICS, prices: undefined }
  return model?.ownFabrics ? { kinds: shirtInfo(model).kain.pilihan, prices: shirtPrices?.fabrics } : undefined
}

/** Bahan desain ini bila dipilih di Studio (rompi, PDH, kemeja, polo, jaket); produk lain memilihnya di halaman pesanan. */
export const designFabric = (product: Product, design: Pick<Design, 'vest' | 'shirt' | 'polo' | 'jaket'>) =>
  vestOf(product.model3d, design.vest)?.kain ?? shirtOf(product.model3d, design.shirt)?.bahan ?? poloOf(product.model3d, design.polo)?.bahan ?? jaketOf(product.model3d, design.jaket)?.kain

/** Harga kain: harga dasar produk + selisih bahan yang dipilih terhadap bahan termurah. */
export function garmentPrice(product: Product, fabricId?: string) {
  const list = fabricsFor(product)
  if (ownFabrics(product)) return list.find((f) => f.id === fabricId)?.basePrice ?? Math.min(...list.map((f) => f.basePrice))
  const cheapest = Math.min(...list.map((f) => f.basePrice))
  const fabric = list.find((f) => f.id === fabricId) ?? list.find((f) => f.basePrice === cheapest)
  return product.basePrice + Math.max(0, (fabric?.basePrice ?? cheapest) - cheapest)
}

/** Titik cetak tempat logo berada (yang paling kecil bila bertumpuk, mis. dada di dalam area A3). */
export function zoneAt(layer: Pick<DesignLayer, 'side' | 'pola' | 'x' | 'y'> & Partial<Pick<TextLayer, 'name' | 'team'>>, zones: PrintZone[]) {
  // Nama & nomor pemain tetap titiknya sendiri walau digeser di bagian yang sama (di bawah tudung, nama turun ke area nomor)
  const own = layer.team && Object.values(TEAM).find((t) => t.name === layer.name)?.zone
  const mine = own && zones.find((z) => z.id === own && z.side === layer.side && z.pola === layer.pola)
  if (mine) return mine
  return zones
    .filter(
      (z) =>
        z.side === layer.side &&
        z.pola === layer.pola &&
        Math.abs(layer.x * 100 - z.x) <= z.width / 2 &&
        Math.abs(layer.y * 100 - z.y) <= z.height / 2,
    )
    .sort((a, b) => a.width * a.height - b.width * b.height)[0]
}

export interface LayerPrice {
  price: number
  label: string
}

/** Titik kecil (dada, lengan, tengkuk) berharga tetap; area besar (A3) dihitung dari ukuran logo, maksimal harga area. */
const FIXED_ZONE_MAX_WIDTH = 30

export function layerPrice(layer: DesignLayer, product: Product): LayerPrice {
  // Pita reflektif & bis kain potongan: harga admin per potongan, berapa pun panjangnya
  if (layer.type === 'pita') return layer.cloth ? { price: product.shirtPrices?.clothBisPiece ?? 0, label: 'Per potongan bis kain' } : { price: product.reflectivePiecePrice ?? 0, label: 'Per potongan pita' }
  const base = placementPrice(layer, product)
  // Tambahan teknik (PDH 3D): tetap per titik, diatur owner di Dasbor Admin
  const extra = layer.finish ? (product.finishPrices?.[layer.finish] ?? 0) : 0
  return extra > 0 ? { ...base, price: base.price + extra } : base
}

/** Harga menurut letak & ukuran saja (tanpa tambahan teknik). */
function placementPrice(layer: DesignLayer, product: Product): LayerPrice {
  // Lanyard: cetak tali & kartunya sudah termasuk harga dasarnya
  if (product.model3d?.lanyard) return { price: 0, label: product.model3d.sideNames![layer.side] }
  const zone = zoneAt(layer, product.printZones)
  // Jersey: gambarnya ikut tercetak bersama kainnya, jadi hanya harga titik dari Admin yang dihitung; logo ZY selalu ada
  if (product.model3d?.jersey) return { price: isBrand(layer) ? 0 : (zone?.price ?? 0), label: zone?.name ?? (layer.pola ? 'Celana' : 'Letak bebas') }
  // Lebar disetarakan ke sisi depan (lengan model 3D lebih sempit, jadi 0,2 di lengan ≠ 0,2 di dada).
  const w = layer.w * (product.sideScale?.[layer.side] ?? 1)
  const tier = SIZE_TIERS.find((t) => w <= t.maxW)!
  if (zone && zone.price > 0) {
    if (zone.width <= FIXED_ZONE_MAX_WIDTH) {
      return { price: zone.price, label: zone.maxSizeCm ? `${zone.name} · ${zone.maxSizeCm}` : zone.name }
    }
    return { price: Math.min(tier.price, zone.price), label: `${zone.name.replace(/\s*\(.*\)/, '')} · ${tier.label}` }
  }
  return { price: tier.price, label: tier.label }
}

/** Pita reflektif melingkar per pcs: harga admin per letak × jumlah letak yang dipilih (potongan dihitung di layerPrice). */
export function reflectiveCostPerPcs(product: Product, reflective?: DesignReflective) {
  if (!product.model3d?.reflective) return 0
  return reflectivePlacements(reflective).length * (product.reflectivePrice ?? 0)
}

/** Bis jas per pcs: harga admin untuk tepi jas, saku atas, saku bawah, dan tiap baris lengan yang dipakai. */
export function bisCostPerPcs(product: Product, design: Pick<Design, 'bis' | 'pockets'>) {
  if (!product.model3d?.bis) return 0
  const at = bisPlaces(product.model3d, design)
  const p = product.bisPrices ?? {}
  return (at.edge ? (p.edge ?? 0) : 0) + (at.top.length ? (p.pocketsTop ?? 0) : 0) + (at.bottom.length ? (p.pocketsBottom ?? 0) : 0) + at.sleeveRows * (p.sleeveRow ?? 0)
}

/**
 * Saku per pcs (jas, rompi, PDH, kemeja), dibandingkan dengan susunan awal yang sudah termasuk harga bajunya: yang ditambahkan
 * hanya kelebihannya (mengurangi saku tidak mengurangi harga). Pasangan kanan & kiri dihitung 2 saku.
 */
export function pocketCostPerPcs(product: Product, design: Pick<Design, 'pockets'>) {
  const model = product.model3d
  const now = pocketsOf(model, design.pockets)
  if (!model?.pockets || !now) return 0
  const { kinds = {}, locks = {}, colors = 0 } = product.pocketPrices ?? {}
  const over = (price: (e: PocketEntry) => number) => {
    const sum = (list: PocketEntry[]) => list.reduce((n, e) => n + (e.pasangan ? 2 : 1) * price(e), 0)
    return Math.max(0, sum(now.list) - sum(model.pockets!.list))
  }
  return over((e) => kinds[e.jenis] ?? 0) + over((e) => (hasFlap(model, e) ? (locks[e.kunci] ?? 0) : 0)) + over((e) => (usedExtraColors(model, e).length ? colors : 0))
}

/** Pilihan rompi yang menambah harga per pcs (kain sudah masuk harga bahan); hanya yang dipakai. */
export function vestCosts(product: Product, design: Pick<Design, 'vest'>): LayerPrice[] {
  const model = product.model3d
  const v = vestOf(model, design.vest)
  if (!model || !v) return []
  const p = product.vestPrices ?? {}
  return [
    { label: 'Kupluk', price: v.kupluk ? (p.hood ?? 0) : 0 },
    { label: vestInfo(model).belahan.nama, price: v.belahan ? (p.slit ?? 0) : 0 },
    { label: 'Ventilasi punggung', price: v.ventilasi.jenis !== 'tanpa' ? (p.vent ?? 0) : 0 },
    { label: 'Bis & pita', price: v.pita.reduce((n, t) => n + (p.tapes?.[t.bahan] ?? 0), 0) },
    { label: 'Reflektif di tepi', price: vestEdges(model, v).reduce((n, k) => n + (p.edges?.[k] ?? 0), 0) },
  ]
}

/** Pilihan PDH / kemeja yang menambah harga per pcs (bahan sudah masuk harga kain); hanya yang dipakai. */
export function shirtCosts(product: Product, design: Pick<Design, 'shirt'>): LayerPrice[] {
  const model = product.model3d
  const s = shirtOf(model, design.shirt)
  if (!model || !s) return []
  const p = product.shirtPrices ?? {}
  return [
    { label: shirtCollarOf(model, s).nama, price: p.collars?.[s.kerah] ?? 0 },
    { label: 'Ventilasi punggung', price: s.ventilasi && s.ventilasi.jenis !== 'tanpa' ? (p.vent ?? 0) : 0 },
    { label: 'Lidah punggung', price: backFlapCount(s) * (p.backFlap ?? 0) },
    { label: `Badan dipanjangkan ${cm(s.ujung?.tambahCm ?? 0)}`, price: Math.round((s.ujung?.tambahCm ?? 0) * (p.lengthPerCm ?? 0)) },
    { label: 'Belahan samping', price: s.ujung?.belahanCm ? (p.sideSlit ?? 0) : 0 },
    { label: 'Bis kain', price: clothBisPlacements(s.bis).length * (p.clothBis ?? 0) },
  ]
}

/** Potongan warna per pcs: tiap potongan kain berwarna sendiri, dan tiap garis potong yang diberi bis. */
export function cutCosts(product: Product, design: Pick<Design, 'cuts'>): LayerPrice[] {
  const c = cutsOf(product.model3d, design.cuts)
  if (!c) return []
  const { piece = 0, piping = 0 } = product.cutPrices ?? {}
  const piped = visibleCuts(c).filter((g) => g.bis).length
  return [
    { label: `Potongan warna (${c.hasil.kain.length})`, price: c.hasil.kain.length * piece },
    { label: `Bis garis potong (${piped})`, price: piped * piping },
  ]
}

/** Pilihan jersey yang menambah harga per pcs (baju saja / celana saja sudah masuk harga dasarnya); hanya yang dipakai. */
export function jerseyCosts(product: Product, design: Pick<Design, 'jersey'>): LayerPrice[] {
  const model = product.model3d
  const j = jerseyOf(model, design.jersey)
  if (!model || !j) return []
  const p = product.jerseyPrices ?? {}
  const shirt = j.tampil !== 'celana'
  return [
    { label: `Kerah ${jerseyNeck(model, j).nama}`, price: shirt ? (p.collars?.[j.kerah] ?? 0) : 0 },
    { label: 'Potongan raglan', price: shirt && j.potongan === 'raglan' ? (p.raglan ?? 0) : 0 },
    { label: `Ujung lengan ${j.ujung}`, price: shirt ? (p.cuffs?.[j.ujung] ?? 0) : 0 },
    { label: 'Cetak motif', price: (shirt && j.pola) || usedMotifs(j).length ? (p.print ?? 0) : 0 },
  ]
}

/** Pilihan kaos polo yang menambah harga per pcs (bahan sudah masuk harga kain); hanya yang dipakai. */
export function poloCosts(product: Product, design: Pick<Design, 'polo'>): LayerPrice[] {
  const model = product.model3d
  const s = poloOf(model, design.polo)
  if (!model || !s) return []
  const p = product.poloPrices ?? {}
  const stripes = poloStripes(s)
  return [
    { label: `Bagian depan ${openingName(model, s)}`, price: p.openings?.[s.bukaan] ?? 0 },
    { label: 'Ujung lengan rib', price: s.ujung === 'rib' ? (p.cuff ?? 0) : 0 },
    { label: 'Saku dada', price: s.saku ? (p.pocket ?? 0) : 0 },
    { label: `Garis rajutan (${stripes.length})`, price: stripes.length * (p.stripe ?? 0) },
  ]
}

/** Pilihan jaket yang menambah harga per pcs (bahan sudah masuk harga kain, sakunya dihitung sendiri). */
export function jaketCosts(product: Product, design: Pick<Design, 'jaket'>): LayerPrice[] {
  const model = product.model3d
  const j = jaketOf(model, design.jaket)
  if (!model || !j) return []
  const p = product.jaketPrices ?? {}
  return [
    { label: `Ketebalan ${jaketName(model, 'ketebalan', j.ketebalan)}`, price: p.thickness?.[j.ketebalan] ?? 0 },
    { label: `Kerah ${jaketName(model, 'kerah', j.kerah)}`, price: p.collars?.[j.kerah] ?? 0 },
    { label: `Kupluk ${jaketName(model, 'kupluk', j.kupluk)}`, price: p.hoods?.[j.kupluk] ?? 0 },
    { label: `Ujung lengan ${jaketName(model, 'lengan', j.lengan)}`, price: p.cuffs?.[j.lengan] ?? 0 },
    { label: `Bagian bawah ${jaketName(model, 'bawah', j.bawah)}`, price: p.hems?.[j.bawah] ?? 0 },
  ]
}

/** Model hoodie yang menambah harga per pcs. */
export function hoodieCosts(product: Product, design: Pick<Design, 'hoodie'>): LayerPrice[] {
  const model = product.model3d
  const h = hoodieOf(model, design.hoodie)
  return model && h ? [{ label: `Model ${hoodieName(model, h)}`, price: product.hoodiePrices?.models?.[h.model] ?? 0 }] : []
}

/** Pilihan sweater yang menambah harga per pcs. */
export function sweaterCosts(product: Product, design: Pick<Design, 'sweater'>): LayerPrice[] {
  const s = sweaterOf(product.model3d, design.sweater)
  return s && sweaterPocket(s) ? [{ label: 'Saku kanguru', price: product.sweaterPrices?.pocket ?? 0 }] : []
}

/** Kait & stopper lanyard yang menambah harga per pcs. */
export function lanyardCosts(product: Product, design: Pick<Design, 'lanyard'>): LayerPrice[] {
  const model = product.model3d
  const l = lanyardOf(model, design.lanyard)
  if (!model || !l) return []
  const info = lanyardInfo(model)
  const stopper = info.stopper.find((s) => s.id === l.stopper)
  return [
    { label: info.kait.find((k) => k.id === l.kait)?.nama ?? 'Kait', price: product.lanyardPrices?.hooks?.[l.kait] ?? 0 },
    ...(stopper ? [{ label: `Stopper ${stopper.nama.toLowerCase()}`, price: product.lanyardPrices?.stoppers?.[stopper.id] ?? 0 }] : []),
  ]
}

/** Tambahan harga menurut jumlah warna kain (3 warna tidak pernah lebih murah dari 2 warna). */
export function colorPriceFor(product: Product, count: number) {
  const { two = 0, more = 0 } = product.colorPrices ?? {}
  return count >= 3 ? Math.max(two, more) : count === 2 ? two : 0
}

/** Jumlah warna kain desain ini (kancing & furing tidak dihitung) dan tambahan harganya per pcs. */
export function fabricColors(product: Product, design: Pick<Design, 'colors' | 'seams' | 'pockets' | 'vest' | 'shirt' | 'cuts' | 'jersey'>) {
  const count = fabricGroups(product, design).length
  return { count, label: count >= 3 ? 'Kain 3 warna atau lebih' : `Kain ${count} warna`, price: colorPriceFor(product, count) }
}

/** Bagian desain yang memengaruhi harga baju (di luar sablon/bordir). */
export type GarmentDesign = Pick<Design, 'colors' | 'seams' | 'reflective' | 'bis' | 'pockets' | 'vest' | 'shirt' | 'cuts' | 'jersey' | 'polo' | 'jaket' | 'hoodie' | 'sweater' | 'lanyard'>

/** Pilihan model yang menambah harga (rompi / PDH / kemeja / jersey / polo / jaket / hoodie / sweater / lanyard) dan potongan warnanya. */
const modelCosts = (product: Product, design: GarmentDesign) => [...vestCosts(product, design), ...shirtCosts(product, design), ...cutCosts(product, design), ...jerseyCosts(product, design), ...poloCosts(product, design), ...jaketCosts(product, design), ...hoodieCosts(product, design), ...sweaterCosts(product, design), ...lanyardCosts(product, design)]

/** Tambahan pada baju (warna kain, pita reflektif melingkar, saku, bis, pilihan model, potongan warna), masuk harga baju per pcs. */
export function trimCostPerPcs(product: Product, design: GarmentDesign) {
  return fabricColors(product, design).price + reflectiveCostPerPcs(product, design.reflective) + pocketCostPerPcs(product, design) + bisCostPerPcs(product, design) + modelCosts(product, design).reduce((n, c) => n + c.price, 0)
}

/** Tambahan baju yang ditulis sebagai baris sendiri di rincian harga (hanya yang ada harganya). */
export function garmentExtras(product: Product, design: GarmentDesign): LayerPrice[] {
  return [
    fabricColors(product, design),
    { label: 'Tambahan saku', price: pocketCostPerPcs(product, design) },
    { label: 'Bis', price: bisCostPerPcs(product, design) },
    ...modelCosts(product, design),
  ].flatMap(({ label, price }) => (price > 0 ? [{ label, price }] : []))
}

export function printCostPerPcs(layers: DesignLayer[], product: Product) {
  return layers.filter((l) => !l.hidden).reduce((sum, l) => sum + layerPrice(l, product).price, 0)
}

export function discountTier(product: Product, qty: number) {
  if (qty >= 100) return { label: 'Grosir besar (≥100 pcs)', perPcs: product.discounts.d100 }
  if (qty >= 50) return { label: 'Partai (50–99 pcs)', perPcs: product.discounts.d50 }
  if (qty >= 12) return { label: 'Lusinan (12–49 pcs)', perPcs: product.discounts.d12 }
  return { label: 'Satuan (1–11 pcs)', perPcs: 0 }
}

export interface Quote {
  qty: number
  garment: number
  /** Bagian dari `garment` yang ditulis sendiri: kain lebih dari satu warna, saku, bis, pilihan model, potongan warna. */
  extras: LayerPrice[]
  print: number
  unit: number
  surcharge: number
  discountLabel: string
  discountPerPcs: number
  discount: number
  subtotal: number
  total: number
  average: number
}

export function quote(
  product: Product,
  layers: DesignLayer[],
  sizes: Partial<Record<Size, number>>,
  fabricId: string | undefined,
  design: GarmentDesign,
): Quote {
  const qty = SIZES.reduce((n, s) => n + (sizes[s] ?? 0), 0)
  // Warna kain, pita reflektif, saku & bis masuk harga baju per pcs
  const garment = garmentPrice(product, fabricId) + trimCostPerPcs(product, design)
  const print = printCostPerPcs(layers, product)
  const unit = garment + print
  const surcharge = SIZES.reduce((n, s) => n + (sizes[s] ?? 0) * SIZE_SURCHARGE[s], 0)
  const tier = discountTier(product, qty)
  const discount = qty * tier.perPcs
  const subtotal = qty * unit + surcharge
  const total = Math.max(0, subtotal - discount)
  return {
    qty,
    garment,
    extras: garmentExtras(product, design),
    print,
    unit,
    surcharge,
    discountLabel: tier.label,
    discountPerPcs: tier.perPcs,
    discount,
    subtotal,
    total,
    average: qty ? Math.round(total / qty) : 0,
  }
}
