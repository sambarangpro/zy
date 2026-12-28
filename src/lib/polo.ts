// ==========================================================
// Pilihan kaos polo: bagian depan, bahan, ujung lengan, saku dada, garis rajutan, dan kalimatnya untuk pesanan.
// Tidak memuat three.js. Yang dijalankan di penampil 3D ada di features/studio/poloOps.ts.
// ==========================================================
import type { Design, DesignPolo } from '@/lib/design'
import { cm, type Model3DSpec } from '@/lib/model3d'

type Named<T extends string = string> = { id: T; nama: string }
interface PoloInfo {
  bukaan: Named[]
  kain: Named[]
  ujung_lengan: Named<DesignPolo['ujung']>[]
  saku: { jenis: string }
  tekstur: { garis: { jarak_cm: number; lebar_cm: number } }
}
export const poloInfo = (model: Model3DSpec) => model.info as unknown as PoloInfo
export const poloOf = (model: Model3DSpec | undefined, p?: DesignPolo) => (model?.polo ? (p ?? model.polo) : undefined)

const FABRIC_HINT: Record<string, string> = { polo: 'Kain polo berpori.', combed: 'Katun combed yang halus.' }
export const poloFabrics = (model: Model3DSpec) => poloInfo(model).kain.map((k) => ({ ...k, keterangan: FABRIC_HINT[k.id] ?? '' }))
export const openingName = (model: Model3DSpec, p: DesignPolo) => (poloInfo(model).bukaan.find((b) => b.id === p.bukaan)?.nama ?? p.bukaan).toLowerCase()

/** Nama bagian warna di polo ini; undefined = bagiannya tidak dipakai. */
export function poloSlotLabel(p: DesignPolo, slot: string, label: string): string | undefined {
  if (slot === 'cuffs' && p.ujung !== 'rib') return undefined
  if (slot === 'pocket' && !p.saku) return undefined
  return slot === 'buttons' && p.bukaan === 'ritsleting' ? 'Resleting' : label
}

/** Garis rajutan yang benar-benar dibuat; yang di lengan hanya ada pada ujung lengan rib. */
export const poloStripes = (p: DesignPolo) =>
  [
    { name: 'kerah', color: p.garis.kerah },
    { name: 'rib lengan', color: p.ujung === 'rib' ? p.garis.manset : null },
  ].flatMap(({ name, color }) => (color ? [{ name, color }] : []))

/** Pilihan polo untuk ringkasan, WhatsApp & lembar produksi (bahannya ditulis sendiri). */
export function poloTexts(model: Model3DSpec, design: Pick<Design, 'polo'>): string[] {
  const p = poloOf(model, design.polo)
  if (!p) return []
  const info = poloInfo(model)
  const { jarak_cm, lebar_cm } = info.tekstur.garis
  return [
    `Bagian depan: ${openingName(model, p)}`,
    `Ujung lengan ${info.ujung_lengan.find((u) => u.id === p.ujung)!.nama.toLowerCase()}`,
    p.saku ? info.saku.jenis : 'Tanpa saku',
    ...poloStripes(p).map((s) => `Garis rajutan di ${s.name}: lebar ${cm(lebar_cm)}, ${cm(jarak_cm)} dari tepi, warna ${s.color.toUpperCase()}`),
  ]
}
