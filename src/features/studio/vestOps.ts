// ==========================================================
// Pilihan rompi di penampil 3D ↔ desain. Penampil yang menentukan hasil sahnya (saku yang bergeser,
// pita yang dinaikkan, celah yang tidak muat); hasilnya disalin ke desain lewat snapshotVest().
// ==========================================================
import type { Design, DesignLayer, DesignVest, VestTape } from '@/lib/design'
import { clipPola, cmToLayer, layerCm, type ItemId, type Model3DSpec, type Pola, type Viewer3D } from '@/lib/model3d'
import { layerAspect } from '@/lib/design'
import { applyCuts, snapshotCuts } from './cutOps'
import { applyPockets, carryLogos, snapshotPockets, startPocket, type PocketStart } from './pocketOps'

export const isTapeId = (id: ItemId | null): id is string => typeof id === 'string' && id.startsWith('p_')
export const isVentId = (id: ItemId | null) => id === 'ventilasi'

/** Pilihan yang sedang terpasang di penampil, untuk disimpan di desain. Urutan kuncinya tetap (dipakai membandingkan). */
export function snapshotVest(v: Viewer3D): DesignVest {
  const vent = v.getVentilasi!()
  const bis = v.getBis!() as DesignVest['bis'] & { lebarKerahCm: number }
  const depan = v.getDepan!()
  const pita = v.getPita!()
  const sizes: DesignVest['hitung']['pita'] = {}
  for (const t of pita) {
    const u = v.ukuranPita?.(t.id)
    if (u) sizes[t.id] = { geser: u.geser, ...(u.bawah != null ? { bawah: u.bawah } : {}), ...(u.tepiBahu ? { tepiBahu: true } : {}) }
  }
  return {
    kain: v.getKain!(),
    kerah: v.getKerah!(),
    tinggiKerah: v.getTinggiKerah!(),
    depan: { tutup: depan.tutup, kancing: depan.kancing, penutup: depan.penutup },
    kupluk: v.getKupluk!()?.keadaan ?? null,
    lidahBahu: v.getLidahBahu!(),
    belahan: v.getBelahan!(),
    ventilasi: {
      jenis: vent.jenis,
      utuh: { y: vent.utuh.y },
      lurus: { y: vent.lurus.y },
      lancip: { y: vent.lancip.y },
      tegak: { x: vent.tegak.x, y: vent.tegak.y, panjang: vent.tegak.panjang },
      warna: vent.warna,
    },
    bis: { jenis: bis.jenis, letak: { leher: bis.letak.leher, lengan: bis.letak.lengan, bawah: bis.letak.bawah, saku: bis.letak.saku }, lebarCm: bis.lebarCm },
    pita: pita.map(
      (t): VestTape => ({
        id: t.id,
        bahan: t.bahan,
        arah: t.arah,
        sisi: t.sisi,
        lebarCm: t.lebarCm,
        warna: t.warna,
        ...(t.warna2 && t.sambungan ? { warna2: t.warna2, sambungan: { letak: t.sambungan.letak, miring: t.sambungan.miring, cermin: t.sambungan.cermin } } : {}),
        tepi: { posisi: t.tepi.posisi, warna: t.tepi.warna, lebarCm: t.tepi.lebarCm },
        panjangCm: t.panjangCm,
        tinggi: t.tinggi,
        x: t.x,
      }),
    ),
    hitung: { kancing: depan.jumlahKancing, lebarKerahCm: bis.lebarKerahCm, celahMasuk: vent.masuk, pita: sizes },
  }
}

/** Pilihan, saku & potongan warna yang sedang terpasang di penampil, siap digabung ke desain. */
export const snapshotVestDesign = (v: Viewer3D, model: Model3DSpec): Pick<Design, 'vest' | 'pockets' | 'cuts'> => ({ vest: snapshotVest(v), pockets: snapshotPockets(v, model), cuts: snapshotCuts(v, model) })

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
/** Pilihannya saja, tanpa hitungan penampil. */
const choices = (v: DesignVest) => ({ ...v, hitung: undefined })
export const vestApplied = (v: Viewer3D, model: Model3DSpec, vest?: DesignVest) => same(choices(snapshotVest(v)), choices(vest ?? model.vest!))

/** Bagian desain yang menentukan bentuk rompinya (di luar warna & gambar). Garis jahitan ikut membagi potongan warna. */
type VestDesign = Partial<Pick<Design, 'vest' | 'pockets' | 'cuts' | 'seams'>>

/** Saku & potongan warna desain → penampil, tanpa memuat berkas. */
export function applyPocketsAndCuts(v: Viewer3D, model: Model3DSpec, design: VestDesign) {
  applyPockets(v, model, design.pockets)
  applyCuts(v, model, design)
}

/**
 * Pilihan, saku & potongan warna desain → penampil (kosong = susunan awal). Kerah dan kupluk memuat berkas, jadi hasilnya ditunggu.
 * Saku dilepas dulu supaya belahan & celah punggung tidak terhalang susunan lama, lalu dipasang persis seperti tersimpan.
 */
export async function applyVest(v: Viewer3D, model: Model3DSpec, design: VestDesign) {
  const vest = design.vest ?? model.vest!
  if (vestApplied(v, model, vest)) return applyPocketsAndCuts(v, model, design)
  if (v.getKerah!() !== vest.kerah) await v.setKerah!(vest.kerah)
  if (vest.tinggiKerah !== null && v.getTinggiKerah!() !== vest.tinggiKerah) await v.setTinggiKerah!(vest.tinggiKerah)
  if ((v.getKupluk!()?.keadaan ?? null) !== vest.kupluk) await v.setKupluk!(vest.kupluk ? { keadaan: vest.kupluk } : null)
  const now = snapshotVest(v)
  v.setSaku!([])
  if (now.kain !== vest.kain) v.setKain!(vest.kain)
  if (!same(now.depan, vest.depan)) v.setDepan!(vest.depan)
  if (now.lidahBahu !== vest.lidahBahu) v.setLidahBahu!(vest.lidahBahu)
  if (now.belahan !== vest.belahan) v.setBelahan!(vest.belahan)
  if (!same(now.ventilasi, vest.ventilasi)) v.setVentilasi!(vest.ventilasi)
  if (!same(now.bis, vest.bis)) v.setBis!(vest.bis)
  if (!same(now.pita, vest.pita)) v.setPita!(vest.pita)
  v.setSaku!((design.pockets ?? model.pockets!).list)
  applyCuts(v, model, design)
}

/** Pilihan awal penampil, supaya kerah & kupluk desain ini langsung termuat (tidak memuat kerah bawaan dulu). */
export function vestStart(model: Model3DSpec, { vest, pockets }: VestDesign = {}) {
  const v = vest ?? model.vest!
  // Potongan warna menyusul di applyCuts, sesudah garis jahitannya terpasang
  return {
    kain: v.kain,
    kerah: v.kerah,
    tinggiKerah: v.tinggiKerah,
    depan: v.depan,
    kupluk: v.kupluk ? { keadaan: v.kupluk } : null,
    lidahBahu: v.lidahBahu,
    belahan: v.belahan,
    ventilasi: v.ventilasi.jenis === 'tanpa' ? null : v.ventilasi,
    bis: v.bis.jenis === 'tanpa' ? null : v.bis,
    pita: v.pita,
    saku: (pockets ?? model.pockets!).list,
  }
}

// ---------- Logo yang terpotong garis leher / tertutup daun kerah ----------
type Outline = [number, number][]
interface CollarOutline {
  id: string
  tertutup_kerah?: Partial<Record<Pola, Outline>>
}
const within = (P: Outline, x: number, y: number) => {
  let d = false
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
    const [ax, ay] = P[i]!
    const [bx, by] = P[j]!
    if (by > y !== ay > y && x < bx + ((y - by) * (ax - bx)) / (ay - by)) d = !d
  }
  return d
}
const GRID = Array.from({ length: 225 }, (_, i): [number, number] => [(2 * (i % 15)) / 14 - 1, (2 * Math.floor(i / 15)) / 14 - 1]).sort((a, b) => Math.hypot(...b) - Math.hypot(...a))

interface Box {
  pola: Pola
  x: number
  y: number
  w: number
  aspect: number
  rot: number
}
/** Garis tepi pola rompi & kemeja, disimpan selama kerah, lengan & ujung bawahnya sama (freeSpot memakainya ratusan kali). */
const outlines = new WeakMap<Viewer3D, { key: string; value: Record<string, Outline> }>()
function outlineOf(v: Viewer3D, pola: Pola) {
  const key = JSON.stringify([v.getKerah?.(), v.getSleeve?.(), v.getUjungBawah?.()])
  let hit = outlines.get(v)
  if (hit?.key !== key) outlines.set(v, (hit = { key, value: v.getGarisPola!() }))
  return hit.value[pola]
}
/** Bagian kotak logo (0..1) yang di luar kain badan atau di balik daun kerah yang sedang terpasang. */
function cutPart(v: Viewer3D, b: Box) {
  const cloth = v.getGarisPola && outlineOf(v, b.pola)
  if (!cloth) return 0
  const collar = (v.info as unknown as { kerah: { pilihan: CollarOutline[] } }).kerah.pilihan.find((k) => k.id === v.getKerah!())
  const flap = collar?.tertutup_kerah?.[b.pola]
  const r = (b.rot * Math.PI) / 180
  const c = Math.cos(r)
  const s = Math.sin(r)
  const hw = b.w / 2 + 0.3
  const hh = (b.w * b.aspect) / 2 + 0.3
  let n = 0
  for (const [u, t] of GRID) {
    const x = b.x + u * hw * c - t * hh * s
    const y = b.y + u * hw * s + t * hh * c
    if (!within(cloth, x, y) || (flap && within(flap, x, y))) n++
  }
  return n / GRID.length
}
const boxOf = (model: Model3DSpec, l: DesignLayer): Box => {
  const b = layerCm(model, l)
  return { pola: clipPola(model, l, b.cx), x: b.cx, y: b.cy, w: b.w, aspect: layerAspect(l), rot: l.rotation }
}

/** Keadaan sebelum satu perubahan rompi / PDH / kemeja: logo di atas tiap saku, dan seberapa terpotong logo di badan. */
export interface VestStart {
  pockets: PocketStart[]
  cut: Map<string, number>
  spots: string
}
const pocketSpots = (v: Viewer3D) => JSON.stringify(v.getSaku!().map((e) => [e.id, e.x, e.y, e.lebar]))

export function startVest(v: Viewer3D, model: Model3DSpec, layers: DesignLayer[]): VestStart {
  return {
    pockets: v.getSaku!().flatMap((e) => startPocket(v, model, layers, e.id) ?? []),
    cut: new Map(layers.map((l) => [l.id, cutPart(v, boxOf(model, l))])),
    spots: pocketSpots(v),
  }
}

/** Sesudah perubahan: logo ikut sakunya, dan logo yang baru terpotong digeser atau dikecilkan secukupnya. */
export function finishVest(v: Viewer3D, model: Model3DSpec, start: VestStart, layers: DesignLayer[]) {
  const moved = new Map<string, Partial<DesignLayer>>()
  for (const p of start.pockets) for (const [id, patch] of carryLogos(v, model, p)) moved.set(id, patch)
  let fitted = false
  for (const l of layers) {
    if (l.type === 'pita') continue
    const at = { ...l, ...moved.get(l.id) } as DesignLayer
    const limit = (start.cut.get(l.id) ?? 0) + 0.01
    const b = boxOf(model, at)
    if (cutPart(v, b) <= limit) continue
    const free = freeSpot(v, b, limit)
    if (!free) continue
    moved.set(l.id, { ...moved.get(l.id), ...cmToLayer(model, at.side, free.x, free.y), w: at.w * free.scale })
    fitted = true
  }
  return { moved, fitted, pocketsMoved: start.spots !== pocketSpots(v) }
}
/** Tempat terdekat (paling jauh 6 cm) yang tidak memotong logonya; bila tidak ada, dicoba makin kecil. */
function freeSpot(v: Viewer3D, b: Box, limit: number) {
  for (let scale = 1; scale > 0.35; scale -= 0.1)
    for (let r = 0; r <= 6; r += 0.25)
      for (let i = 0; i < (r ? 24 : 1); i++) {
        const q = { ...b, w: b.w * scale, x: b.x + r * Math.cos((i * Math.PI) / 12), y: b.y + r * Math.sin((i * Math.PI) / 12) }
        if (cutPart(v, q) <= limit) return { x: q.x, y: q.y, scale }
      }
  return null
}

/** Ada logo di punggung yang kena bagian ini (kupluk di punggung / belahan). */
export function coveredBy(v: Viewer3D, model: Model3DSpec, layers: DesignLayer[], part: 'kupluk' | 'belahan') {
  const area = v.letakSaku?.(part)[0]?.tapak
  if (!area) return false
  return layers.some((l) => {
    if (l.hidden || l.type === 'pita') return false
    const b = boxOf(model, l)
    if (b.pola !== 'belakang') return false
    const r = (b.rot * Math.PI) / 180
    const hw = b.w / 2
    const hh = (b.w * b.aspect) / 2
    return GRID.some(([u, t]) => within(area, b.x + u * hw * Math.cos(r) - t * hh * Math.sin(r), b.y + u * hw * Math.sin(r) + t * hh * Math.cos(r)))
  })
}
