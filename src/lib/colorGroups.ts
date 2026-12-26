// Warna kain dikelompokkan per warna: satu kode warna → daftar bagian yang memakainya.
// Dipakai di ringkasan pesanan, SPK, invoice, pesan WA dan gambar unduhan.
import { FABRIC_COLOR_DATABASE } from '@/data/fabricColors'
import type { Product } from '@/lib/catalog'
import { cutFabricColors } from '@/lib/cuts'
import type { Design } from '@/lib/design'
import { activeSeams, NON_FABRIC_SLOTS, slotColors } from '@/lib/model3d'
import { pocketFabricColors } from '@/lib/pockets'

/** Katalog warna kain (tanpa warna kembar). */
export const SWATCHES = [
  { name: 'Putih', code: 'PT-00', hex: '#ffffff' },
  ...FABRIC_COLOR_DATABASE.map((s) => ({ name: s.name, code: s.code, hex: s.hex })),
].filter((s, i, all) => all.findIndex((o) => o.hex.toLowerCase() === s.hex.toLowerCase()) === i)

export const swatchOf = (hex: string) => SWATCHES.find((s) => s.hex.toLowerCase() === hex.toLowerCase())

export interface ColorGroup {
  hex: string
  /** Nama & kode katalog; kosong = warna pilihan bebas. */
  name?: string
  code?: string
  parts: string[]
}

/** Semua bagian berwarna (termasuk bagian di atas garis jahitan yang aktif), dikelompokkan per warna. */
export function colorGroups(product: Product, design: Pick<Design, 'colors' | 'seams' | 'pockets' | 'vest' | 'shirt' | 'cuts' | 'jersey'>): ColorGroup[] {
  // Bagian tanpa warna sendiri mengikuti bagian lain (badan, lengan, lidah bahu, …)
  const followed = product.model3d && slotColors(product.model3d, design)
  const parts: { label: string; hex: string }[] = product.colorSlots.map((s) => ({ label: s.label, hex: design.colors[s.key] ?? (s.follow ? followed?.[s.key] : undefined) ?? s.default }))
  // Bagian di atas garis jahitan tepat setelah Badan (urutan sama dengan menu Warna)
  parts.splice(1, 0, ...activeSeams(product.model3d, design).map((g) => ({ label: g.part, hex: g.color })))
  // Saku yang diberi warna kain sendiri
  parts.push(...pocketFabricColors(product.model3d, design.pockets))
  // Potongan kain badan & lengan yang diberi warna sendiri
  parts.push(...cutFabricColors(product.model3d, design.cuts))
  const groups: ColorGroup[] = []
  for (const p of parts) {
    const hex = p.hex.toLowerCase()
    let g = groups.find((x) => x.hex === hex)
    if (!g) {
      const sw = swatchOf(hex)
      g = { hex, name: sw?.name, code: sw?.code, parts: [] }
      groups.push(g)
    }
    g.parts.push(p.label)
  }
  return groups
}

/** Warna kainnya saja: kancing, ritsleting, dan furing tidak dihitung. */
export const fabricGroups = (product: Product, design: Parameters<typeof colorGroups>[1]) =>
  colorGroups({ ...product, colorSlots: product.colorSlots.filter((s) => !NON_FABRIC_SLOTS.includes(s.key)) }, design)

/** "Orange ZY / Safety Lapangan · kode 701 · #FF5E00". */
export const colorName = (g: Pick<ColorGroup, 'hex' | 'name' | 'code'>) =>
  g.name ? `${g.name} · kode ${g.code} · ${g.hex.toUpperCase()}` : `Warna khusus ${g.hex.toUpperCase()}`
