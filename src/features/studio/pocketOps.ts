// ==========================================================
// Mengubah saku lewat penampil 3D (jas almamater, rompi). Penampil yang menentukan letak sahnya
// (tidak menabrak saku lain, lapel, kancing, atau jahitan); hasilnya disalin ke desain.
// ==========================================================
import type { DesignLayer, DesignPockets, PocketEntry } from '@/lib/design'
import { cmToLayer, layerCm, POLA_SIDE, polaFor, sidePolaOf, type Model3DSpec, type PocketSpot, type Viewer3D } from '@/lib/model3d'

const round = (v: number, d = 100) => Math.round(v * d) / d

/** Susunan saku yang sedang terpasang di penampil, beserta titik cetak & jarak jahitnya, untuk disimpan di desain. */
export function snapshotPockets(v: Viewer3D, model: Model3DSpec): DesignPockets {
  const list = v.getSaku?.() ?? []
  const place: DesignPockets['place'] = {}
  for (const e of list) {
    const spot = v.letakSaku?.(e.id)[0]
    const pola = spot && model.info.pola[spot.pola]
    if (!spot || !pola) continue
    const [, top, , height] = pola.rect_cm
    place[e.id] = {
      inner: round(Math.min(...spot.ruang.map(([x]) => Math.abs(x - (pola.garis_tengah_x_cm ?? 0)))), 10),
      bottom: round(top + height - Math.max(...spot.ruang.map(([, y]) => y)), 10),
    }
  }
  const areas = (v.getAreaCetak?.() ?? []).map((a) => ({ ...a, x_cm: round(a.x_cm), y_cm: round(a.y_cm), w_cm: round(a.w_cm), h_cm: round(a.h_cm) }))
  return { list, areas, place }
}

/** Saku desain → penampil (kosong = susunan awal). Isi yang sama tidak dibangun ulang. */
export function applyPockets(v: Viewer3D, model: Model3DSpec, pockets?: DesignPockets) {
  if (!model.pockets || !v.setSaku || !v.getSaku) return
  if (JSON.stringify(v.getSaku()) === JSON.stringify((pockets ?? model.pockets).list)) return
  v.setSaku(pockets?.list ?? null)
}

// ---------- Logo di atas saku ikut pindah bersama sakunya ----------
function inside(poly: [number, number][], x: number, y: number) {
  let t = 0
  for (let i = 0; i < poly.length; i++) {
    const [a, b] = poly[i]!
    const [c, d] = poly[(i + 1) % poly.length]!
    t += Math.sign((c - a) * (y - b) - (d - b) * (x - a))
  }
  return Math.abs(t) === poly.length
}

/** Letak logo terhadap sakunya sebelum saku diubah. */
interface CarriedLogo {
  layerId: string
  /** Sisi ke berapa dari saku (0 = asli, 1 = cermin) dan banyaknya sisi waktu itu. */
  index: number
  count: number
  spot: PocketSpot
  x: number
  y: number
  rotation: number
}

/** Titik awal satu perubahan: selama penggeser / saku diseret, tiap langkah dihitung dari sini agar tidak merayap. */
export interface PocketStart {
  id: number
  entry: PocketEntry
  logos: CarriedLogo[]
}

export function startPocket(v: Viewer3D, model: Model3DSpec, layers: DesignLayer[], id: number): PocketStart | null {
  const entry = v.getSaku?.().find((e) => e.id === id)
  const spots = v.letakSaku?.(id)
  if (!entry || !spots) return null
  const logos = layers.flatMap((l): CarriedLogo[] => {
    if (l.type === 'pita') return []
    const { cx, cy } = layerCm(model, l)
    const index = spots.findIndex((s) => sidePolaOf(s.pola) === polaFor(model, l.side) && inside(s.tapak, cx, cy))
    return index < 0 ? [] : [{ layerId: l.id, index, count: spots.length, spot: spots[index]!, x: cx, y: cy, rotation: l.rotation }]
  })
  return { id, entry, logos }
}

/** Letak baru logo-logo itu setelah sakunya berubah (id lapisan → perubahan). */
export function carryLogos(v: Viewer3D, model: Model3DSpec, start: PocketStart): Map<string, Partial<DesignLayer>> {
  const out = new Map<string, Partial<DesignLayer>>()
  const spots = v.letakSaku?.(start.id) ?? []
  for (const c of start.logos) {
    const s = c.count === spots.length ? spots[c.index] : spots.find((a) => a.pola === c.spot.pola)
    if (!s) continue
    const turn = s.sudut - c.spot.sudut
    const r = (turn * Math.PI) / 180
    const dx = c.x - c.spot.x
    const dy = c.y - c.spot.y
    const side = POLA_SIDE[s.pola] ?? 'front'
    const at = cmToLayer(model, side, s.x + dx * Math.cos(r) - dy * Math.sin(r), s.y + dx * Math.sin(r) + dy * Math.cos(r))
    out.set(c.layerId, { side, ...at, rotation: round(c.rotation + turn, 10) })
  }
  return out
}
