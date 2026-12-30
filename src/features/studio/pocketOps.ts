// ==========================================================
// Mengubah saku lewat penampil 3D (jas almamater, rompi, PDH, kemeja, jaket). Penampil yang menentukan letak sahnya
// (tidak menabrak saku lain, lapel, kancing, atau jahitan); hasilnya disalin ke desain.
// ==========================================================
import type { DesignLayer, DesignPockets, PocketCloth, PocketEntry } from '@/lib/design'
import { cmToLayer, layerCm, POLA_SIDE, polaFor, polaWidth, sidePolaOf, type Model3DSpec, type PocketSpot, type Pola, type Viewer3D } from '@/lib/model3d'
import { fullPockets, isArm, pocketSide, usedExtraColors } from '@/lib/pockets'

const round = (v: number, d = 100) => Math.round(v * d) / d

/** Isinya sama; angka boleh berselisih sangat kecil (letak dihitung ulang penampil saat lengan / kerah diganti). */
export const near = (a: unknown, b: unknown): boolean => {
  if (typeof a === 'number' && typeof b === 'number') return Math.abs(a - b) < 0.02
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return (a ?? null) === (b ?? null)
  const x = a as Record<string, unknown>
  const y = b as Record<string, unknown>
  return [...new Set([...Object.keys(x), ...Object.keys(y)])].every((k) => near(x[k], y[k]))
}

/** Susunan sakunya sama; nomor sakunya boleh lain (penampil memberi nomor baru saat kembali ke susunan awal). */
export const samePockets = (a: PocketEntry[], b: PocketEntry[]) => near(fullPockets(a).map((e) => ({ ...e, id: 0 })), fullPockets(b).map((e) => ({ ...e, id: 0 })))

/** Ujung bawah baju (cm di atlas) tepat di bawah titik x, menurut kain yang sedang dipakai; model tanpa garis pola: dasar polanya. */
function hemAt(v: Viewer3D, model: Model3DSpec, pola: Pola, x: number) {
  const [, top, , height] = model.info.pola[pola]!.rect_cm
  const edge = (model.jaket ? v.info.garis_pola : v.getGarisPola?.())?.[pola] ?? []
  let y = 0
  edge.forEach(([a, b], i) => {
    const [c, d] = edge[(i + 1) % edge.length]!
    if ((a - x) * (c - x) <= 0 && a !== c) y = Math.max(y, b + ((d - b) * (x - a)) / (c - a))
  })
  return y || top + height
}

/** Kain saku yang disambung dari beberapa warna: ukuran tiap potongan & letak sambungannya, untuk penjahit. */
function pocketCloth(model: Model3DSpec, e: PocketEntry, spot: PocketSpot): PocketCloth | undefined {
  if (!spot.potongan || !usedExtraColors(model, e).length) return undefined
  return {
    pieces: spot.potongan.map((p) => ({ key: p.kunci, hex: e.warna?.[p.kunci] ?? null, w: round(p.lebarCm, 10), h: round(p.tinggiCm, 10) })),
    joins: Object.fromEntries(Object.entries(spot.ukur ?? {}).map(([k, ends]) => [k, ends.map((q) => ({ tepi: q.tepi, cm: round(q.cm, 10) }))])),
  }
}

/** Susunan saku yang sedang terpasang di penampil, beserta titik cetak & jarak jahitnya, untuk disimpan di desain. */
export function snapshotPockets(v: Viewer3D, model: Model3DSpec): DesignPockets {
  const list = v.getSaku?.() ?? []
  const place: DesignPockets['place'] = {}
  for (const e of list) {
    const spot = v.letakSaku?.(e.id)[0]
    const pola = spot && model.info.pola[spot.pola]
    if (!spot || !pola) continue
    const top = pola.rect_cm[1]
    const room = spot.ruang ?? spot.tapak
    const ys = room.map(([, y]) => y)
    const cloth = pocketCloth(model, e, spot)
    place[e.id] = {
      inner: round(Math.min(...room.map(([x]) => Math.abs(x - (pola.garis_tengah_x_cm ?? 0)))), 10),
      bottom: round(hemAt(v, model, spot.pola, spot.x) - Math.max(...ys), 10),
      ...(isArm(spot.pola) ? { top: round(Math.min(...ys) - top, 10) } : {}),
      ...(cloth ? { cloth } : {}),
    }
  }
  const areas = (v.getAreaCetak?.() ?? []).map((a) => ({ ...a, x_cm: round(a.x_cm), y_cm: round(a.y_cm), w_cm: round(a.w_cm), h_cm: round(a.h_cm) }))
  return { list, areas, place }
}

/** Saku desain → penampil (kosong = susunan awal). Isi yang sama tidak dibangun ulang. Jaket: ditunggu bila pustaka sakunya baru diunduh. */
export function applyPockets(v: Viewer3D, model: Model3DSpec, pockets?: DesignPockets) {
  if (!model.pockets || !v.setSaku || !v.getSaku) return
  const { list } = pockets ?? model.pockets
  if (near(fullPockets(v.getSaku()), fullPockets(list))) return
  // PDH, kemeja & jaket: susunan awal juga dikirim sebagai daftar, supaya nomor sakunya tetap
  return v.setSaku(pockets || model.shirt || model.jaket ? list : null)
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
  /** Lebar logo (cm) & pecahan pola yang tersimpan sekarang. */
  widthCm: number
  w: number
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
    const { cx, cy, w } = layerCm(model, l)
    const index = spots.findIndex((s) => sidePolaOf(s.pola) === polaFor(model, l.side) && inside(s.tapak, cx, cy))
    return index < 0 ? [] : [{ layerId: l.id, index, count: spots.length, spot: spots[index]!, x: cx, y: cy, widthCm: w, w: l.w, rotation: l.rotation }]
  })
  return { id, entry, logos }
}

/** Letak baru logo-logo itu setelah sakunya berubah (id lapisan → perubahan). */
export function carryLogos(v: Viewer3D, model: Model3DSpec, start: PocketStart): Map<string, Partial<DesignLayer>> {
  const out = new Map<string, Partial<DesignLayer>>()
  const spots = v.letakSaku?.(start.id) ?? []
  for (const c of start.logos) {
    // Jumlah sisinya berubah (Keduanya ↔ Kanan / Kiri): logo tetap di sisi tempatnya; sisi yang hilang meninggalkan logonya di kain
    const s = c.count === spots.length ? spots[c.index] : spots.find((a) => a.pola === c.spot.pola && pocketSide(model, a) === pocketSide(model, c.spot))
    if (!s) continue
    const turn = s.sudut - c.spot.sudut
    const r = (turn * Math.PI) / 180
    const dx = c.x - c.spot.x
    const dy = c.y - c.spot.y
    const side = POLA_SIDE[s.pola] ?? 'front'
    const at = cmToLayer(model, side, s.x + dx * Math.cos(r) - dy * Math.sin(r), s.y + dx * Math.sin(r) + dy * Math.cos(r))
    // Pindah ke pola yang lebarnya lain (dada → lengan): ukuran logonya tetap dalam cm
    const w = c.widthCm / polaWidth(model, side)
    out.set(c.layerId, { side, ...at, ...(Math.abs(w - c.w) > 1e-6 ? { w } : {}), rotation: round(c.rotation + turn, 10) })
  }
  return out
}
