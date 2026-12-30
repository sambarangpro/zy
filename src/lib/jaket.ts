// ==========================================================
// Pilihan jaket: kain, ketebalan, kerah, kupluk, ujung lengan, bagian bawah, dan kalimatnya untuk pesanan. Semua
// daftarnya dari data model (info.pilihan & info.kain). Tidak memuat three.js; yang dijalankan di penampil 3D ada di
// features/studio/jaketOps.ts, sakunya di lib/pockets.ts.
// ==========================================================
import type { Design, DesignJaket, DesignPockets } from '@/lib/design'
import type { Model3DSpec } from '@/lib/model3d'
import { pocketUsesSlot } from '@/lib/pockets'

type Named = { id: string; nama: string }
interface JaketInfo {
  /** `ketebalan` = ketebalan yang lazim untuk kain itu. */
  kain: (Named & { ketebalan: string })[]
  pilihan: {
    kerah: Named[]
    kupluk: { id: DesignJaket['kupluk']; nama: string; kerah: string[]; keadaan: string[] }[]
    keadaan: Record<string, string>
    lengan: Named[]
    ketebalan: Named[]
    bawah: Named[]
  }
}
export const jaketInfo = (model: Model3DSpec) => model.info as unknown as JaketInfo
export const jaketOf = (model: Model3DSpec | undefined, j?: DesignJaket) => (model?.jaket ? (j ?? model.jaket) : undefined)

const FABRIC_HINT: Record<string, string> = { drill: 'Kain drill yang tebal dan tidak mengilap.', parasut: 'Kain parasut yang ringan dan sedikit mengilap.' }
export const jaketFabrics = (model: Model3DSpec) => jaketInfo(model).kain.map((k) => ({ ...k, keterangan: FABRIC_HINT[k.id] ?? '' }))

/** "Manset kain" → "manset kain"; nama satu huruf ("O (bundar)") tetap. */
const lower = (s: string) => s.replace(/^\p{Lu}(?=\p{Ll})/u, (c) => c.toLowerCase())
/** Nama pilihan yang dipakai, untuk ditulis di tengah kalimat. */
export const jaketName = (model: Model3DSpec, group: 'kerah' | 'kupluk' | 'lengan' | 'ketebalan' | 'bawah', id: string) => lower((jaketInfo(model).pilihan[group] as Named[]).find((x) => x.id === id)?.nama ?? id)

/** Kupluk yang ada untuk kerah ini. */
export const hoodsFor = (model: Model3DSpec, kerah: string) => jaketInfo(model).pilihan.kupluk.filter((k) => k.kerah.includes(kerah))
/**
 * Terapkan pilihan baru. Kupluk yang tidak ada di kerah barunya diganti yang lepas pasang, dan ketebalan mengikuti
 * kain barunya selama pembeli belum memilih ketebalan lain.
 */
export function withJaket(model: Model3DSpec, now: DesignJaket, p: Partial<DesignJaket>): DesignJaket {
  const { kain } = jaketInfo(model)
  const usual = (id: string) => kain.find((k) => k.id === id)?.ketebalan
  const next = { ...now, ...p }
  if (p.kain && !p.ketebalan && now.ketebalan === usual(now.kain)) next.ketebalan = usual(p.kain) ?? next.ketebalan
  const hoods = hoodsFor(model, next.kerah)
  const hood = hoods.find((k) => k.id === next.kupluk) ?? hoods.find((k) => k.id === 'lepas')!
  next.kupluk = hood.id
  if (!next.keadaan || !hood.keadaan.includes(next.keadaan)) next.keadaan = hood.keadaan[0] ?? null
  return next
}

/** Nama bagian warna di jaket ini; undefined = bagiannya tidak ada pada pilihan & saku yang dipakai. */
export function jaketSlotLabel(model: Model3DSpec, j: DesignJaket, pockets: DesignPockets, slot: string, label: string): string | undefined {
  const used: Partial<Record<string, boolean>> = {
    cuffs: ['manset', 'karet', 'perekat'].includes(j.lengan),
    band: j.bawah !== 'rib',
    rib: j.kerah === 'bomber' || j.lengan === 'rib' || j.bawah === 'rib',
    // Kupluk permanen di kerah O menggantikan kerahnya
    collar: j.kerah !== 'bomber' && !(j.kerah === 'o' && j.kupluk === 'permanen'),
    hood: j.kupluk !== 'tanpa',
    hoodCord: j.kupluk !== 'tanpa',
    pocket: pocketUsesSlot(model, pockets, 'pocket'),
    flap: pocketUsesSlot(model, pockets, 'flap'),
    buttons: pocketUsesSlot(model, pockets, 'buttons'),
  }
  if (used[slot] === false) return undefined
  return slot.startsWith('hood') && j.keadaan === 'disimpan' ? `${label} (di dalam kerah)` : label
}

/** Pilihan jaket untuk ringkasan, WhatsApp & lembar produksi (bahan & sakunya ditulis sendiri). */
export function jaketTexts(model: Model3DSpec, design: Pick<Design, 'jaket'>): string[] {
  const j = jaketOf(model, design.jaket)
  if (!j) return []
  return [
    `Ketebalan ${jaketName(model, 'ketebalan', j.ketebalan)}`,
    `Kerah ${jaketName(model, 'kerah', j.kerah)}`,
    j.kupluk === 'tanpa' ? 'Tanpa kupluk' : `Kupluk ${jaketName(model, 'kupluk', j.kupluk)}`,
    `Ujung lengan ${jaketName(model, 'lengan', j.lengan)}`,
    `Bagian bawah ${jaketName(model, 'bawah', j.bawah)}`,
  ]
}
