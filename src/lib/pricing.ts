// ==========================================================
// SATU rumus harga untuk Studio, form pesanan, WhatsApp, dan SPK.
// ==========================================================
import type { FabricOption, PrintZone } from '@/types'
import { FABRICS } from '@/data/garments'
import type { Product } from '@/lib/catalog'
import type { DesignBis, DesignLayer, DesignReflective } from '@/lib/design'
import { bisOf, reflectivePlacements } from '@/lib/model3d'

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

export function fabricsFor(product: Product): FabricOption[] {
  const list = FABRICS.filter((f) => f.category === product.category)
  return list.length ? list : FABRICS.filter((f) => f.category === 'kemeja')
}

/** Harga kain: harga dasar produk + selisih bahan yang dipilih terhadap bahan termurah. */
export function garmentPrice(product: Product, fabricId?: string) {
  const list = fabricsFor(product)
  const cheapest = Math.min(...list.map((f) => f.basePrice))
  const fabric = list.find((f) => f.id === fabricId) ?? list.find((f) => f.basePrice === cheapest)
  return product.basePrice + Math.max(0, (fabric?.basePrice ?? cheapest) - cheapest)
}

/** Titik cetak tempat logo berada (yang paling kecil bila bertumpuk, mis. dada di dalam area A3). */
export function zoneAt(layer: Pick<DesignLayer, 'side' | 'x' | 'y'>, zones: PrintZone[]) {
  return zones
    .filter(
      (z) =>
        z.side === layer.side &&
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
  // Pita reflektif potongan: harga admin per potongan, berapa pun panjangnya
  if (layer.type === 'pita') return { price: product.reflectivePiecePrice ?? 0, label: 'Per potongan pita' }
  const base = placementPrice(layer, product)
  // Tambahan teknik (PDH 3D): tetap per titik, diatur owner di Dasbor Admin
  const extra = layer.finish ? (product.finishPrices?.[layer.finish] ?? 0) : 0
  return extra > 0 ? { ...base, price: base.price + extra } : base
}

/** Harga menurut letak & ukuran saja (tanpa tambahan teknik). */
function placementPrice(layer: DesignLayer, product: Product): LayerPrice {
  const zone = zoneAt(layer, product.printZones)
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

/** Bis jas per pcs: harga admin untuk tepi jas, tepi saku, dan tiap baris lengan yang dipakai. */
export function bisCostPerPcs(product: Product, bis?: Partial<DesignBis>) {
  if (!product.model3d?.bis) return 0
  const b = bisOf(bis)
  const p = product.bisPrices ?? {}
  return (b.on ? (p.edge ?? 0) : 0) + (b.pockets ? (p.pockets ?? 0) : 0) + b.sleeveRows * (p.sleeveRow ?? 0)
}

/** Tambahan kain yang dijahit ke baju (pita reflektif melingkar + bis), masuk harga baju per pcs. */
export function trimCostPerPcs(product: Product, design: { reflective?: DesignReflective; bis?: Partial<DesignBis> }) {
  return reflectiveCostPerPcs(product, design.reflective) + bisCostPerPcs(product, design.bis)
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
  fabricId?: string,
  trims: { reflective?: DesignReflective; bis?: Partial<DesignBis> } = {},
): Quote {
  const qty = SIZES.reduce((n, s) => n + (sizes[s] ?? 0), 0)
  // Pita reflektif & bis dijahit ke baju, jadi masuk harga baju per pcs
  const garment = garmentPrice(product, fabricId) + trimCostPerPcs(product, trims)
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
