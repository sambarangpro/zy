// ==========================================================
// Pilihan hoodie: jumper atau resleting, cara kupluknya diperlihatkan, dan kalimatnya untuk pesanan. Daftarnya dari data
// model (info.pilihan). Tidak memuat three.js; yang dijalankan di penampil 3D ada di features/studio/hoodieOps.ts.
// ==========================================================
import type { PrintZone } from '@/types'
import type { Design, DesignHoodie, DesignLayer } from '@/lib/design'
import { layerCm, type Model3DSpec } from '@/lib/model3d'

type Named = { id: string; nama: string }
interface HoodieInfo {
  pilihan: { model: Named[]; kupluk: Named[] }
  /** `model` = titik cetak yang hanya ada di model itu (dada tengah: jumper). */
  area_cetak: { id: string; model?: string[] }[]
}
export const hoodieInfo = (model: Model3DSpec) => model.info as unknown as HoodieInfo
export const hoodieOf = (model: Model3DSpec | undefined, h?: DesignHoodie) => (model?.hoodie ? (h ?? model.hoodie) : undefined)

/** Kainnya satu; harganya = harga dasar. */
export const HOODIE_FABRICS = [{ id: 'fleece', nama: 'Fleece', keterangan: 'Kain fleece yang tebal.' }]

/** "Jumper" → "jumper", untuk ditulis di tengah kalimat. */
export const hoodieName = (model: Model3DSpec, h: DesignHoodie) => (hoodieInfo(model).pilihan.model.find((x) => x.id === h.model)?.nama ?? h.model).toLowerCase()

/** Resletingnya hanya ada di model resleting. */
export const hoodieSlotUsed = (h: DesignHoodie, slot: string) => slot !== 'zipper' || h.model === 'resleting'
/** Titik cetak yang ada di model ini. */
export function hoodieZones(model: Model3DSpec, h: DesignHoodie, zones: PrintZone[]) {
  const other = hoodieInfo(model).area_cetak.filter((a) => a.model && !a.model.includes(h.model))
  return other.length ? zones.filter((z) => !other.some((a) => z.id === `z3_${a.id}`)) : zones
}

/** Setengah lebar resleting beserta jahitannya (cm). */
const ZIP_HALF = 1.5
/** Lapisan depan yang terpotong resleting di tengah badan. */
export function zippedLayers(model: Model3DSpec, h: DesignHoodie, layers: DesignLayer[]) {
  if (h.model !== 'resleting') return []
  const [x, , w] = model.info.pola.depan!.rect_cm
  return layers.filter((l) => {
    if (l.side !== 'front' || l.hidden) return false
    const b = layerCm(model, l)
    const a = (l.rotation * Math.PI) / 180
    return Math.abs(b.cx - x - w / 2) < (b.w * Math.abs(Math.cos(a)) + b.h * Math.abs(Math.sin(a))) / 2 + ZIP_HALF
  })
}
/** Lapisan yang terpotong resleting pindah bersama ke satu titik cetak: susunannya tetap, dikecilkan sampai muat. */
export function besideZip(model: Model3DSpec, h: DesignHoodie, layers: DesignLayer[], zone: PrintZone): DesignLayer[] {
  const cut = zippedLayers(model, h, layers)
  if (!cut.length) return layers
  const [, , rw, rh] = model.info.pola.depan!.rect_cm
  const boxes = cut.map((l) => {
    const b = layerCm(model, l)
    const a = (l.rotation * Math.PI) / 180
    const w = (b.w * Math.abs(Math.cos(a)) + b.h * Math.abs(Math.sin(a))) / 2
    const t = (b.w * Math.abs(Math.sin(a)) + b.h * Math.abs(Math.cos(a))) / 2
    return [b.cx - w, b.cx + w, b.cy - t, b.cy + t] as const
  })
  const [x0, x1, y0, y1] = [Math.min(...boxes.map((b) => b[0])), Math.max(...boxes.map((b) => b[1])), Math.min(...boxes.map((b) => b[2])), Math.max(...boxes.map((b) => b[3]))]
  const k = Math.min(1, (((zone.width / 100) * rw) / (x1 - x0)) * 0.92, (((zone.height / 100) * rh) / (y1 - y0)) * 0.92)
  return layers.map((l) => {
    if (!cut.includes(l)) return l
    const b = layerCm(model, l)
    return { ...l, x: zone.x / 100 + ((b.cx - (x0 + x1) / 2) * k) / rw, y: zone.y / 100 + ((b.cy - (y0 + y1) / 2) * k) / rh, w: l.w * k }
  })
}

/** Pilihan hoodie untuk ringkasan, WhatsApp & lembar produksi (cara kupluknya diperlihatkan bukan bagian pesanan). */
export function hoodieTexts(model: Model3DSpec, design: Pick<Design, 'hoodie'>): string[] {
  const h = hoodieOf(model, design.hoodie)
  return h ? [`Model ${hoodieName(model, h)}`] : []
}
