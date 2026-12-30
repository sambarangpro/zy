// ==========================================================
// Saku yang bisa dipilih & digeser (jas almamater, rompi, PDH, kemeja, jaket): daftar pilihan, ukuran,
// titik cetak di atas saku, warna, bis saku, dan kalimat untuk pesanan. Semua dari data model
// (info.saku) dan dari desain, jadi halaman pesanan & harga tidak perlu memuat modul 3D.
// Mengubah sakunya sendiri (menambah, menggeser, …) ada di features/studio/pocketOps.ts.
// ==========================================================
import type { PrintZone, ViewSide } from '@/types'
import type { BisShape, Design, DesignPockets, Join, JoinEnd, PocketArea, PocketColorKey, PocketEntry, PocketJoin } from '@/lib/design'
import { adminPocketAreas, BIS_OPTIONS, bisOf, bisSleeveMaxCm, cm, cmToLayer, POLA_SIDE, SIDE_POLA, type Model3DInfo, type Model3DSpec, type Pola } from '@/lib/model3d'

/** Satu jenis saku (info.saku.jenis). */
export interface PocketKind {
  id: string
  nama: string
  nomor: number | null
  keterangan: string
  gambar: string
  sudut: string[]
  tutup: string[]
  kunci: string[]
  /** Rompi & PDH: saku ritsleting bisa mendatar atau tegak; lipit = bisa diberi lipit di tengah. */
  arah?: string[]
  lipit?: boolean
  ukuran: Record<string, { nama: string; lebar_cm: number; tinggi_cm: number }>
  batas: { lebar: [number, number] | null; tinggi: [number, number] | null }
  /** Tinggi yang hilang bila sakunya tanpa tutup (cm). */
  tanpa_kurang?: number
  /** 'tutup' = area cetaknya ada di tutup saku. */
  area_di?: string
  /** PDH & kemeja, saku bibir: tinggi sisi dalam & luarnya boleh berbeda. */
  sisi_beda?: boolean
  /** PDH & kemeja: banyaknya warna kain sakunya (kosong = 2). */
  warna_maks?: number
}

export interface PocketInfo {
  /** Batas kemiringan (derajat); kosong = sakunya tidak bisa dimiringkan (rompi, PDH). */
  putar_maks?: number
  jenis: PocketKind[]
  sudut: Record<string, string>
  kunci: Record<string, string>
  warna: Record<PocketColorKey, string>
  tempat: { nama: string; pola: Pola; x: number; y: number }[]
  /** Rompi, PDH & kemeja: kain sakunya bisa disambung dari beberapa warna; batas & letak awal sambungannya. */
  sambungan?: { letak: [number, number]; miring: [number, number]; bawaan: Join; bawaan3: Join }
}

export const pocketInfo = (model: Model3DSpec) => model.info.saku as PocketInfo
export const pocketKind = (model: Model3DSpec, e: Pick<PocketEntry, 'jenis'>) => {
  const kinds = pocketInfo(model).jenis
  return kinds.find((k) => k.id === e.jenis) ?? kinds[0]!
}

/** Saku dari desain yang disimpan sebelum ada saku lebih dari satu warna belum menyebut isian ini; artinya sama dengan bawaannya. */
export const fullPockets = (list: PocketEntry[]): PocketEntry[] => list.map((e) => ({ ...e, tinggiLuar: e.tinggiLuar ?? null, sambungan: e.sambungan ?? null, ikutPotongan: e.ikutPotongan ?? true }))

/** Susunan sakunya bukan lagi yang awal. Kemeja: jarak jahitnya bisa tersimpan sendiri (ujung bawahnya berubah) dengan saku yang masih sama. */
export const pocketsChanged = (model: Model3DSpec, saved?: DesignPockets) =>
  !!saved && !(JSON.stringify(fullPockets(saved.list)) === JSON.stringify(fullPockets(model.pockets?.list ?? [])) && JSON.stringify(saved.areas) === JSON.stringify(model.pockets?.areas))

/** Saku desain ini; desain tanpa data saku = susunan awal modelnya. null = model tanpa pilihan saku. */
export const pocketsOf = (model: Model3DSpec | undefined, saved?: DesignPockets): DesignPockets | null => (model?.pockets ? (saved ?? model.pockets) : null)

// ---------- Sifat satu saku ----------
const round1 = (v: number) => Math.round(v * 10) / 10
const cm1 = (v: number) => round1(v).toLocaleString('id-ID', { maximumFractionDigits: 1 })

export const hasFlap = (model: Model3DSpec, e: PocketEntry) => pocketKind(model, e).kunci.length > 0 && e.tutup !== 'tanpa'
/** Saku bibir & bobok: bisnya selalu satu garis di mulut saku, tanpa pilihan bentuk. */
export const slitPocket = (e: PocketEntry) => e.jenis === 'bibir' || e.jenis === 'bobok'
/** Pengaturan bis yang dipakai saku ini: 'top' = saku atas (dada), 'bottom' = saku bawah. */
export const pocketGroup = (model: Model3DSpec, e: PocketEntry): 'top' | 'bottom' =>
  e.y < ((model.info.bis as { batas_saku_atas_cm?: number } | undefined)?.batas_saku_atas_cm ?? 40) ? 'top' : 'bottom'

/** Ukuran yang dipakai (cm), sama dengan ukuranSaku() di penampil. height = tinggi yang terlihat. */
export function pocketSize(model: Model3DSpec, e: PocketEntry) {
  const k = pocketKind(model, e)
  const normal = k.ukuran[e.ukuran] ?? Object.values(k.ukuran)[0]!
  const less = e.tutup === 'tanpa' ? (k.tanpa_kurang ?? 0) : 0
  return {
    width: e.lebar ?? normal.lebar_cm,
    height: round1((e.tinggi ?? normal.tinggi_cm) - less),
    less,
    /** Saku bibir rompi, PDH & kemeja: tinggi sisi luarnya bila dibedakan. */
    outer: k.sisi_beda ? (e.tinggiLuar ?? null) : null,
    custom: e.lebar != null || e.tinggi != null || (e.tinggiLuar != null && e.tinggiLuar !== normal.tinggi_cm),
    limits: k.batas,
  }
}

/** Rompi, PDH, kemeja & jaket: sakunya dari pustaka yang sama (bernomor), dan juga bisa dipasang di punggung. */
export const wideChoice = (model: Model3DSpec) => !!(model.vest || model.shirt || model.jaket)
export const isArm = (pola: Pola) => pola === 'lengan_kiri' || pola === 'lengan_kanan'

/** Saku yang ditawarkan tombol "Tambah saku"; jenisnya langsung bisa diganti. */
export const newPocketKind = (model: Model3DSpec) => model.newPocket ?? (wideChoice(model) ? 'tempel_tutup' : 'bibir')

/** Tempat siap pakai di menu Saku. Rompi & PDH ditambah satu tempat tunggal di tengah punggung (di kemeja tempat itu berlipit). */
export const pocketSpots = (model: Model3DSpec): PocketInfo['tempat'] => [
  ...pocketInfo(model).tempat,
  ...(wideChoice(model) && model.viewer !== 'kemeja' ? [{ nama: 'Punggung tengah', pola: 'belakang' as Pola, x: centerX(model, 'belakang'), y: 40 }] : []),
]

const centerX = (model: Model3DSpec, pola: Pola) => model.info.pola[pola]?.garis_tengah_x_cm ?? 0
const OPPOSITE: Record<string, Pola> = { depan_kiri: 'depan_kanan', depan_kanan: 'depan_kiri', lengan_kiri: 'lengan_kanan', lengan_kanan: 'lengan_kiri' }
/** Letak cermin di sisi seberang. */
export const mirrored = (model: Model3DSpec, { pola, x }: { pola: Pola; x: number }) => {
  const other = OPPOSITE[pola] ?? pola
  return { pola: other, x: centerX(model, other) - (x - centerX(model, pola)) }
}
/** Jarak pusat saku dari garis tengah polanya (cm). */
export const fromCenter = (model: Model3DSpec, e: Pick<PocketEntry, 'pola' | 'x'>) => Math.abs(e.x - centerX(model, e.pola))

/** Kiri / kanan dilihat dari pemakainya; saku tunggal di punggung bisa tepat di tengah. */
export const pocketSide = (model: Model3DSpec, e: { pola: Pola; x: number }): 'kiri' | 'kanan' | 'tengah' => {
  // Pola yang memang milik satu sisi: belahan depan jas & rompi, dan lengan
  if (/_kiri$|_kanan$/.test(e.pola)) return e.pola.endsWith('_kiri') ? 'kiri' : 'kanan'
  // Pola dilihat dari luar: di punggung kanan pemakai ada di kanan, di depan (PDH) sebaliknya
  const d = (e.x - centerX(model, e.pola)) * (e.pola === 'belakang' ? 1 : -1)
  return Math.abs(d) <= 1 ? 'tengah' : d > 0 ? 'kanan' : 'kiri'
}
/** Batas "dada" & "tengah" (cm di atlas), sama dengan demo tiap paket. */
const areaLimits = (model: Model3DSpec) => (model.shirt ? [45, 56] : model.vest || model.jaket ? [44, 52] : [40, 52])
const areaWord = (model: Model3DSpec, e: PocketEntry) => {
  const [chest, middle] = areaLimits(model)
  return isArm(e.pola) ? 'lengan' : e.pola === 'belakang' ? 'punggung' : e.y < chest! ? 'dada' : e.y < middle! ? 'tengah' : 'bawah'
}
export const pocketPlace = (model: Model3DSpec, e: PocketEntry) => `${areaWord(model, e)} ${e.pasangan ? 'kanan & kiri' : pocketSide(model, e)}`
export const pocketName = (model: Model3DSpec, e: PocketEntry) => pocketKind(model, e).nama

// ---------- Warna ----------
/** Bagian berwarna yang ada di saku ini (sesuai jenis, tutup & penguncinya). */
export function pocketColorKeys(model: Model3DSpec, e: PocketEntry): PocketColorKey[] {
  const flap = hasFlap(model, e)
  const keys: PocketColorKey[] = []
  // Jas: di bawah tutup saku bobok tidak ada kain saku yang terlihat
  if (wideChoice(model) || e.jenis !== 'bobok_tutup') keys.push('saku')
  if (flap) keys.push('tutup')
  if (pocketKind(model, e).arah?.length) keys.push('ritsleting')
  // Jaket: kancing besinya selalu warna logam
  if (flap && (e.kunci === 'kancing' || e.kunci === 'besi') && pocketInfo(model).warna[e.kunci]) keys.push(e.kunci)
  return keys
}
/** Slot warna umum (menu Warna) untuk tiap bagian saku. */
export const POCKET_SLOT: Record<PocketColorKey, string> = { saku: 'pocket', saku2: 'pocket', saku3: 'pocket', tutup: 'flap', tutup2: 'flap', kancing: 'buttons', besi: 'snaps', ritsleting: 'zipper' }

/** Saku berstrip di tengah (warna ketiganya = warna umum saku): warna umumnya diganti, sisi luar stripnya ikut. */
export function recolorStrips(pockets: DesignPockets | undefined, from: string, to: string): DesignPockets | undefined {
  const strips = pockets?.list.filter((e) => !e.warna?.saku && e.warna?.saku3?.toLowerCase() === from.toLowerCase()).map((e) => e.id) ?? []
  if (!pockets || !strips.length || from.toLowerCase() === to.toLowerCase()) return pockets
  return {
    ...pockets,
    list: pockets.list.map((e) => (strips.includes(e.id) ? { ...e, warna: { ...e.warna, saku3: to } } : e)),
    place: Object.fromEntries(
      Object.entries(pockets.place).map(([id, p]) => [id, p.cloth && strips.includes(Number(id)) ? { ...p, cloth: { ...p.cloth, pieces: p.cloth.pieces.map((q) => (q.key === 'saku3' ? { ...q, hex: to } : q)) } } : p]),
    ),
  }
}

/** Warna kedua (dan ketiga) yang bisa disambung di kain saku / tutupnya; kosong = selalu satu warna. */
export const extraColorKeys = (model: Model3DSpec, e: PocketEntry, key: PocketColorKey): PocketColorKey[] => {
  if (!pocketInfo(model).sambungan) return []
  return key === 'tutup' ? ['tutup2'] : key === 'saku' ? ((pocketKind(model, e).warna_maks ?? 2) > 2 ? ['saku2', 'saku3'] : ['saku2']) : []
}
/** Warna tambahan yang sedang dipakai saku ini. */
export const usedExtraColors = (model: Model3DSpec, e: PocketEntry) => pocketColorKeys(model, e).flatMap((k) => extraColorKeys(model, e, k).filter((x) => e.warna?.[x]))
/** Nama bagian saku di menu & pesanan. */
export const pocketPartName = (model: Model3DSpec, e: PocketEntry, key: PocketColorKey) => {
  const { warna, sambungan } = pocketInfo(model)
  return key === 'saku' && e.jenis === 'bibir' && sambungan ? 'Bibir saku' : warna[key]
}
/** Sisi luar saku ini ada di kiri bila bajunya dilihat dari luar (gambar kecil susunan warnanya ikut dicerminkan). */
export const pocketFlipped = (model: Model3DSpec, e: PocketEntry) => (isArm(e.pola) ? e.pola === 'lengan_kanan' : e.x < centerX(model, e.pola))
/** Nama kedua sisi saku [dalam, luar]: di lengan depan & belakang, di tengah badan kiri & kanan dilihat dari luar. */
export const pocketEdges = (model: Model3DSpec, e: PocketEntry): [string, string] =>
  isArm(e.pola) ? ['depan', 'belakang'] : e.pasangan || pocketSide(model, e) !== 'tengah' ? ['dalam', 'luar'] : pocketFlipped(model, e) ? ['kanan', 'kiri'] : ['kiri', 'kanan']
const POCKET_ONLY = ['pocket', 'flap', 'snaps']

/** Ada saku yang memakai warna umum slot ini (tidak diberi warna sendiri). */
export const pocketUsesSlot = (model: Model3DSpec, pockets: DesignPockets, slot: string) =>
  pockets.list.some((e) => pocketColorKeys(model, e).some((k) => POCKET_SLOT[k] === slot && !e.warna?.[k]))

/** Slot warna umum yang terpakai: "Tutup saku" hilang bila tak ada saku bertutup yang ikut warna umum. */
export function pocketSlotUsed(model: Model3DSpec, pockets: DesignPockets, slot: string) {
  return !POCKET_ONLY.includes(slot) || pocketUsesSlot(model, pockets, slot)
}

/** Kain saku yang diberi warna sendiri, untuk daftar warna & hitungan warna kain. */
export function pocketFabricColors(model: Model3DSpec | undefined, saved?: DesignPockets): { label: string; hex: string }[] {
  const p = pocketsOf(model, saved)
  if (!model || !p) return []
  return p.list.flatMap((e) =>
    pocketColorKeys(model, e).flatMap((k) => {
      if (k !== 'saku' && k !== 'tutup') return []
      const name = `${k === 'tutup' ? 'Tutup saku' : 'Saku'} ${pocketPlace(model, e)}`
      return [k, ...extraColorKeys(model, e, k)].flatMap((c, i) => {
        const hex = e.warna?.[c]
        return hex ? [{ label: i ? `${name}, warna ${i > 1 ? 'ketiga' : 'kedua'}` : name, hex }] : []
      })
    }),
  )
}

// ---------- Titik cetak ----------
/** Titik bawaan Admin yang harganya berlaku untuk cetak di atas saku mana pun di sisi itu. */
export const priceZone = (model: Model3DSpec, side: 'kiri' | 'kanan' | 'tengah') => `z3_${model.shirt ? 'saku' : 'kantong'}_${side === 'kanan' ? 'kanan' : 'kiri'}`

/** Kotak satu area cetak dalam persen pola sisinya. */
function areaBox(model: Model3DSpec, side: ViewSide, a: PocketArea) {
  const [, , rw, rh] = model.info.pola[SIDE_POLA[side]]!.rect_cm
  const p = cmToLayer(model, side, a.x_cm + a.w_cm / 2, a.y_cm + a.h_cm / 2)
  return { x: p.x * 100, y: p.y * 100, width: (a.w_cm / rw) * 100, height: (a.h_cm / rh) * 100, maxSizeCm: /\(([^)]+)\)/.exec(a.nama)?.[1] }
}
/** "Dada Kiri (10×3 cm)" → "Dada Kiri". */
const areaName = (nama: string) => nama.replace(/\s*\(.*\)\s*$/, '')

/**
 * Titik cetak untuk susunan saku ini: titik badan yang tidak tertutup saku + titik di atas tiap saku.
 * Susunan awal (belum diubah pelanggan) memakai titik dari Dasbor Admin apa adanya; pada rompi ditambah
 * titik di sakunya yang lain, tanpa titik badan yang tertutup saku.
 */
export function pocketZones(model: Model3DSpec, zones: PrintZone[], changed?: DesignPockets): PrintZone[] {
  // Jaket: titik cetaknya tetap di mana pun sakunya; logo menyambung dari badan ke saku
  if (model.jaket) return zones
  const design = pocketsChanged(model, changed) ? changed : undefined
  const saved = design ?? (model.vest && model.pockets)
  if (!model.pockets || !saved) return zones
  const asAdmin = design ? [] : adminPocketAreas(saved)
  const isPocketZone = (z: PrintZone) => z.id === priceZone(model, 'kiri') || z.id === priceZone(model, 'kanan')
  // Rompi: kotak cetak badan ikut kerah yang dipakai. PDH: kotak punggung menghindari lidah punggung
  const placed = wideChoice(model) ? saved.areas : []
  const open = new Set(saved.areas.filter((a) => a.saku == null).map((a) => `z3_${a.id}`))
  const builtin = new Map(model.info.area_cetak.map((a) => [`z3_${a.id}`, a.nama]))
  const body = zones
    .filter((z) => (isPocketZone(z) ? asAdmin.length > 0 : z.custom || !builtin.has(z.id) || open.has(z.id)))
    .map((z) => {
      const a = !z.custom && !isPocketZone(z) && placed.find((p) => p.saku == null && `z3_${p.id}` === z.id)
      if (!a) return z
      // PDH: "Atas Saku Kiri" yang di bawahnya tidak ada saku lagi disebut "Dada Kiri"
      const renamed = model.shirt && areaName(a.nama) !== areaName(builtin.get(z.id) ?? a.nama)
      return { ...z, ...(renamed ? { name: areaName(a.nama) } : {}), ...areaBox(model, z.side, a) }
    })
  // PDH & kemeja: titik dada yang lebih besar hanya ada bila saku dadanya dilepas, titik kecil di atas saku hanya bila ada sakunya; harganya dari titik yang digantikannya
  const instead = (model.info as Model3DInfo & { area_badan?: { id: string; ganti?: string }[] }).area_badan ?? []
  for (const a of placed) {
    const side = POLA_SIDE[a.pola]
    const from = a.saku == null && !zones.some((x) => x.id === `z3_${a.id}`) && (instead.find((b) => b.id === a.id)?.ganti ?? instead.find((b) => b.ganti === a.id)?.id)
    const z = from && zones.find((x) => x.id === `z3_${from}`)
    if (z && side) body.push({ ...z, id: `z3_${a.id}`, name: areaName(a.nama), side, custom: undefined, sleeve: undefined, ...areaBox(model, side, a) })
  }
  const used = new Map<string, number>()
  const onPockets = saved.areas.flatMap((a): PrintZone[] => {
    const side = POLA_SIDE[a.pola]
    if (a.saku == null || !side || asAdmin.includes(a)) return []
    // "Di tutup saku bawah kiri (12,6×3,8 cm)" → nama & ukuran; nama kembar diberi nomor
    const base = areaName(a.nama).replace(/^Di\s+/i, '')
    const n = (used.get(base) ?? 0) + 1
    used.set(base, n)
    return [
      {
        id: `z3_${a.id}`,
        name: `${base.charAt(0).toUpperCase()}${base.slice(1)}${n > 1 ? ` ${n}` : ''}`,
        side,
        // Kemeja hanya punya harga "Saku Kiri": berlaku juga di sisi kanan
        price: (zones.find((z) => z.id === priceZone(model, pocketSide(model, { pola: a.pola, x: a.x_cm + a.w_cm / 2 }))) ?? zones.find(isPocketZone))?.price ?? 0,
        ...areaBox(model, side, a),
        rotationZ: a.rot || undefined,
        enableAutoClipping: true,
      },
    ]
  })
  return [...body, ...onPockets]
}

// ---------- Bis ----------
/** Letak bis yang benar-benar terpasang: bis saku hanya bila di kelompok itu ada sakunya. */
export function bisPlaces(model: Model3DSpec, design: Pick<Design, 'bis' | 'pockets'>) {
  const b = bisOf(design.bis)
  const list = pocketsOf(model, design.pockets)?.list ?? []
  const top = list.filter((e) => pocketGroup(model, e) === 'top')
  const bottom = list.filter((e) => pocketGroup(model, e) === 'bottom')
  return { edge: b.on, top: b.pocketsTop ? top : [], bottom: b.pocketsBottom ? bottom : [], sleeveRows: b.sleeveRows }
}

/** Catatan bis untuk ringkasan, WhatsApp & lembar produksi (kosong bila tanpa bis). Sama dengan ringkasan() di demo paket. */
export function bisText(model: Model3DSpec | undefined, design: Pick<Design, 'bis' | 'pockets'>): string {
  if (!model?.bis) return ''
  const p = bisOf(design.bis)
  const at = bisPlaces(model, design)
  const from = Math.min(p.sleeveFromCm, bisSleeveMaxCm(p))
  const pocket = (label: string, list: PocketEntry[], shape: BisShape) => {
    if (!list.length) return ''
    const lines = [list.some((e) => !slitPocket(e)) && (shape === 'atas' ? 'tepi atas saja' : 'bentuk U'), list.some(slitPocket) && 'garis mulut saku'].filter(Boolean)
    return `saku ${label} (${lines.join(' & ')}, ${cm(Math.min(p.widthCm, BIS_OPTIONS.pocketMaxCm))})`
  }
  const parts = [
    at.edge && 'kerah, lapel, tepi depan & kelim depan',
    pocket('atas', at.top, p.shapeTop),
    pocket('bawah', at.bottom, p.shapeBottom),
    at.sleeveRows > 0 &&
      `${at.sleeveRows} baris di lengan, ${from ? `${cm(from)} dari ujung lengan` : 'tepat di bibir lengan'}${at.sleeveRows === 2 ? `, jarak antar-baris ${cm(p.sleeveGapCm)}` : ''}`,
  ].filter(Boolean)
  return parts.length ? `Bis ${p.color}, lebar ${cm(p.widthCm)}: ${parts.join(' + ')}` : ''
}

// ---------- Kalimat untuk pesanan ----------
const tilt = (deg: number) => `${cm1(Math.abs(deg))}° (ujung samping ${deg > 0 ? 'naik' : 'turun'})`

/** Letak kedua ujung sambungan, seperti memakai penggaris: "tepi bawah 5 cm dan tepi atas 9 cm dari sisi dalam". */
function joinText([a, b]: JoinEnd[], [inner, outer]: [string, string]) {
  if (!a || !b) return ''
  const name = { atas: 'tepi atas', bawah: 'tepi bawah', dalam: `sisi ${inner}`, luar: `sisi ${outer}` }
  const from = (q: JoinEnd) => (q.tepi === 'atas' || q.tepi === 'bawah' ? `sisi ${inner}` : 'tepi bawah')
  return from(a) === from(b)
    ? `${name[a.tepi]} ${cm1(a.cm)} cm dan ${name[b.tepi]} ${cm1(b.cm)} cm dari ${from(a)}`
    : `${name[a.tepi]} ${cm1(a.cm)} cm dari ${from(a)}, ${name[b.tepi]} ${cm1(b.cm)} cm dari ${from(b)}`
}
export const andList = (list: string[]) => (list.length < 2 ? list.join('') : `${list.slice(0, -1).join(', ')}${list.length > 2 ? ',' : ''} dan ${list.at(-1)}`)

/** Warna khusus satu saku: bagiannya, dan letak sambungannya bila kainnya lebih dari satu warna. */
function pocketColorTexts(model: Model3DSpec, pockets: DesignPockets, e: PocketEntry): string[] {
  const cloth = pockets.place[e.id]?.cloth
  return pocketColorKeys(model, e).flatMap((k) => {
    const name = pocketPartName(model, e, k).toLowerCase()
    const pieces = cloth?.pieces.filter((p) => p.key.startsWith(k)) ?? []
    if (pieces.length < 2) return e.warna?.[k] ? [`${name} ${e.warna[k].toUpperCase()}`] : []
    const joins = [k, `${k}3`].flatMap((j) => (cloth?.joins[j as PocketJoin] ? [joinText(cloth.joins[j as PocketJoin]!, pocketEdges(model, e))] : []))
    return [`${name} ${andList(pieces.map((p) => `${p.hex?.toUpperCase() ?? 'ikut warna umum'} (${cm1(p.w)} × ${cm1(p.h)} cm)`))}, ${joins.length > 1 ? joins.map((j, i) => `sambungan ${i + 1}: ${j}`).join('; ') : `sambungan: ${joins[0]}`}`]
  })
}

/** Satu saku untuk ringkasan, WhatsApp & lembar produksi. Isinya sama dengan teksSaku() di demo paket. */
export function pocketText(model: Model3DSpec, pockets: DesignPockets, e: PocketEntry): { title: string; detail: string } {
  const info = pocketInfo(model)
  const k = pocketKind(model, e)
  const s = pocketSize(model, e)
  const at = pockets.place[e.id]
  const own = pocketColorTexts(model, pockets, e)
  const [inner, outer] = pocketEdges(model, e)
  const parts = [
    `${cm1(s.width)} × ${cm1(s.height)} cm${s.outer != null && s.outer !== s.height ? ` di sisi ${inner} dan ${cm1(s.outer)} cm di sisi ${outer}` : ''}${s.custom ? ' (ukuran khusus)' : ''}`,
    k.sudut.length > 0 && info.sudut[e.sudut]?.toLowerCase(),
    !!k.arah?.length && `ritsleting ${e.arah}`,
    k.lipit && (e.lipit ? 'berlipit di tengah' : 'tanpa lipit'),
    k.tutup.length > 0 && (e.tutup === 'tanpa' ? 'tanpa tutup' : 'pakai tutup'),
    hasFlap(model, e) && (e.kunci === 'tanpa' ? 'tutup tanpa pengunci' : `pengunci ${info.kunci[e.kunci]?.toLowerCase()}`),
    !!e.putar && `miring ${tilt(e.putar)}`,
    own.length > 0 && `warna khusus: ${own.join(', ')}`,
    at &&
      (at.top != null
        ? `tepi atas ±${cm1(at.top)} cm dari puncak lengan`
        : `${!e.pasangan && pocketSide(model, e) === 'tengah' ? 'tepat di tengah' : `tepi dalam ±${cm1(at.inner)} cm dari garis tengah`}, tepi bawah ±${cm1(at.bottom)} cm dari ${model.jaket ? 'jahitan bagian bawah' : 'ujung bawah'} ${model.label}`),
  ].filter(Boolean)
  return { title: `${k.nama}${wideChoice(model) && k.nomor ? ` (no. ${k.nomor})` : ''}, ${pocketPlace(model, e)}`, detail: parts.join(', ') }
}

/** Semua saku desain ini (model tanpa pilihan saku = kosong; semua saku dihapus = satu baris keterangan). */
export function pocketTexts(model: Model3DSpec | undefined, saved?: DesignPockets): { title: string; detail: string }[] {
  const p = pocketsOf(model, saved)
  if (!model || !p) return []
  return p.list.length ? p.list.map((e) => pocketText(model, p, e)) : [{ title: 'Tanpa saku', detail: '' }]
}
