// ==========================================================
// Lanyard: pilihan kait & stopper, desain jadi kiriman pelanggan untuk tiap bidang, letak awal logonya, dan kalimatnya untuk pesanan.
// Empat bidangnya memakai nama sisi Studio yang sudah ada: front = tali luar, back = tali dalam, left = kartu depan, right = kartu belakang.
// Tidak memuat three.js; yang dijalankan di penampil 3D ada di features/studio/lanyardOps.ts.
// ==========================================================
import type { ViewSide } from '@/types'
import { layerAspect, type Design, type DesignLanyard, type DesignLayer, type ImageLayer, type LanyardArt } from '@/lib/design'
import { jerseyFiles } from '@/lib/jersey'
import { polaAspect, polaWidth, type Model3DSpec } from '@/lib/model3d'

interface Option {
  id: string
  nama: string
}
export const lanyardInfo = (model: Model3DSpec) => (model.info as unknown as { pilihan: { kait: Option[]; stopper: Option[] } }).pilihan
export const lanyardOf = (model: Model3DSpec | undefined, l?: DesignLanyard) => (model?.lanyard ? (l ?? model.lanyard) : undefined)

/** Ukuran lanyard ZY (cm). */
export const LANYARD_SIZE = 'Tali 2 × 90 cm, kartu 5,4 × 8,6 cm'
const SIDES: ViewSide[] = ['front', 'back', 'left', 'right']
export const onStrap = (side: ViewSide) => side === 'front' || side === 'back'

/** Jarak pengulangan gambar di sepanjang tali (cm); 0 = sekali saja. Kartu tidak pernah berulang. */
export const repeatOf = (model: Model3DSpec, l: DesignLayer) => (model.lanyard && onStrap(l.side) && l.repeatCm) || 0

/** Jarak mendatar (cm) dari titik tengah gambar; pada gambar yang berulang, dari salinan terdekatnya. */
export const nearestCopy = (l: DesignLayer, dx: number) => (l.repeatCm ? dx - Math.round(dx / l.repeatCm) * l.repeatCm : dx)
const firstRepeat = (cm: number) => Math.max(10, Math.ceil(cm + 4))

/** Lebar terbesar (cm) gambar dengan rasio tinggi/lebar & putaran ini supaya utuh di bidangnya. */
export function lanyardMaxCm(side: ViewSide, aspect: number, rotation = 0) {
  const sin = Math.abs(Math.sin((rotation * Math.PI) / 180))
  const cos = Math.abs(Math.cos((rotation * Math.PI) / 180))
  const [w, h] = onStrap(side) ? [90, 2] : [5.4, 8.6]
  return Math.min(w / (cos + aspect * sin), h / (sin + aspect * cos))
}

/** Letak & ukuran awal gambar baru: di tali berulang, di kartu sekali di tengah. */
export function lanyardSpot(model: Model3DSpec, side: ViewSide, aspect: number): Pick<DesignLayer, 'side' | 'x' | 'y' | 'w' | 'repeatCm'> {
  const cm = onStrap(side) ? Math.min(30, 1.3 / aspect) : Math.min(4, 6 / aspect)
  return { side, x: 0.5, y: 0.5, w: cm / polaWidth(model, side), repeatCm: onStrap(side) ? firstRepeat(cm) : undefined }
}

/** Gambar yang diseret ke bidang lain: ukurannya tetap selama muat; yang baru sampai di tali ikut berulang. */
export function lanyardDrop(model: Model3DSpec, l: DesignLayer, side: ViewSide): Pick<DesignLayer, 'w' | 'repeatCm'> {
  const cm = Math.min(l.w * polaWidth(model, l), lanyardMaxCm(side, layerAspect(l), l.rotation))
  return { w: cm / polaWidth(model, side), repeatCm: l.repeatCm ?? (onStrap(side) ? firstRepeat(cm) : undefined) }
}

/** Ruang kosong paling sedikit di antara dua gambar di tali (cm). */
const GAP = 1.5
/**
 * Pasang gambar baru. Di tali, logo & teks yang berulang berjajar bergantian: jarak ulangnya disamakan (dilebarkan bila perlu),
 * dan yang baru menempati ruang kosong terlebar, jadi tidak bertumpuk.
 */
export function addToStrap(model: Model3DSpec, layers: DesignLayer[], added: DesignLayer): DesignLayer[] {
  const row = layers.filter((l) => l.side === added.side && !l.hidden && repeatOf(model, l))
  if (!repeatOf(model, added) || !row.length) return [...layers, added]
  const cm = (l: DesignLayer) => l.w * polaWidth(model, l)
  const need = cm(added) + GAP * 2
  for (let every = Math.max(added.repeatCm!, ...row.map((l) => l.repeatCm!)); every <= 90; every++) {
    // Tepi kiri & kanan tiap gambar di satu jarak ulang, mulai dari gambar pertama
    const from = row[0]!.x * 90
    const spans = row.map((l) => ({ at: (((l.x * 90 - from) % every) + every) % every, half: cm(l) / 2 })).sort((a, b) => a.at - b.at)
    const gaps = spans.map((s, i) => {
      const next = spans[i + 1] ?? { at: spans[0]!.at + every, half: spans[0]!.half }
      return { start: s.at + s.half, room: next.at - next.half - s.at - s.half }
    })
    const best = gaps.reduce((a, b) => (b.room > a.room ? b : a))
    if (best.room < need) continue
    const at = from + best.start + best.room / 2
    const x = (at > 90 ? at - Math.ceil((at - 90) / every) * every : at) / 90
    return [...layers.map((l) => (row.includes(l) ? { ...l, repeatCm: every } : l)), { ...added, x, repeatCm: every }]
  }
  return [...layers, added]
}

/** Desain jadi pelanggan sebagai lapisan paling bawah, pas seukuran bidangnya. Hanya untuk digambar: tidak bisa diketuk & tidak masuk daftar desain. */
export function fullArt(model: Model3DSpec | undefined, design: Pick<Design, 'lanyard'>): ImageLayer[] {
  const art = lanyardOf(model, design.lanyard)?.desain
  if (!model || !art) return []
  return SIDES.flatMap((side) => {
    const { src, name = '' } = art[side] ?? {}
    return src ? [{ id: `jadi_${side}`, type: 'image' as const, full: true, side, src, name, aspect: polaAspect(model, side), x: 0.5, y: 0.5, w: 1, rotation: 0, flipX: false, opacity: 1, technique: 'printing' as const }] : []
  })
}

/** Nama berkas desain jadi satu bidang: yang tampil, lalu yang hanya untuk dicetak. */
export const artNames = (a?: LanyardArt) => [a?.name, a?.print].filter((n): n is string => !!n)

/** Pilihan & berkas desain lanyard untuk ringkasan, WhatsApp & lembar produksi. */
export function lanyardTexts(model: Model3DSpec, design: Pick<Design, 'lanyard'>): string[] {
  const l = lanyardOf(model, design.lanyard)
  if (!l) return []
  const info = lanyardInfo(model)
  const stopper = info.stopper.find((s) => s.id === l.stopper)
  return [
    LANYARD_SIZE,
    info.kait.find((k) => k.id === l.kait)?.nama ?? '',
    stopper ? `Stopper ${stopper.nama.toLowerCase()}` : 'Tanpa stopper',
    ...SIDES.flatMap((s) => {
      const files = artNames(l.desain?.[s])
      return files.length ? [`Desain jadi ${model.sideNames![s].toLowerCase()}: ${files.join(', ')}`] : []
    }),
  ].filter(Boolean)
}

/** Berkas asli yang perlu dilampirkan pelanggan di WhatsApp: motif / pola jersey, atau desain jadi lanyard. */
export function designFiles(model: Model3DSpec | undefined, design: Pick<Design, 'jersey' | 'lanyard'>): string[] {
  const l = lanyardOf(model, design.lanyard)
  return l ? [...new Set(SIDES.flatMap((s) => artNames(l.desain?.[s])))] : jerseyFiles(model, design)
}
