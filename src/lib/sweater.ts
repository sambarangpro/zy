// ==========================================================
// Pilihan sweater: tanpa saku atau saku kanguru, dan kalimatnya untuk pesanan. Daftarnya dari data model (info.pilihan).
// Tidak memuat three.js; yang dijalankan di penampil 3D ada di features/studio/sweaterOps.ts.
// ==========================================================
import type { Design, DesignSweater } from '@/lib/design'
import type { Model3DSpec } from '@/lib/model3d'

interface SweaterInfo {
  pilihan: { saku: { id: string; nama: string }[] }
}
export const sweaterInfo = (model: Model3DSpec) => model.info as unknown as SweaterInfo
export const sweaterOf = (model: Model3DSpec | undefined, s?: DesignSweater) => (model?.sweater ? (s ?? model.sweater) : undefined)

/** Sweaternya bersaku? */
export const sweaterPocket = (s: DesignSweater) => s.saku !== 'tanpa'

/** Pilihan sweater untuk ringkasan, WhatsApp & lembar produksi. */
export function sweaterTexts(model: Model3DSpec, design: Pick<Design, 'sweater'>): string[] {
  const s = sweaterOf(model, design.sweater)
  const pocket = s && sweaterInfo(model).pilihan.saku.find((x) => x.id === s.saku)
  return pocket ? [pocket.nama] : []
}
