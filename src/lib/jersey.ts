// ==========================================================
// Pilihan jersey bola / futsal: apa yang dipilih pembeli (satu setel, baju, atau celana; kerah, potongan, ujung lengan,
// motif, satu berkas pola cutting), logo ZY yang selalu ada, nama & nomor pemain, dan kalimatnya untuk pesanan.
// Tidak memuat three.js. Yang dijalankan di penampil 3D ada di features/studio/jerseyOps.ts.
// ==========================================================
import type { PrintZone } from '@/types'
import { isBrand, teamWidthCm, type Design, type DesignJersey, type DesignLayer, type ImageLayer, type JerseyCuff, type JerseyCut, type JerseyMotif, type JerseyPart, type JerseyShow, type TextLayer } from '@/lib/design'
import { cm, cmToLayer, isShorts, jerseyNeck, placeOf, polaFor, polaWidth, slotColors, type JerseyNeck, type Model3DSpec, type Place } from '@/lib/model3d'
import { luminance } from '@/features/garment-art/art-data'
import { lowerFirst } from '@/lib/utils'

type Named<T extends string = string> = { id: T; nama: string }
interface JerseyInfo {
  kerah: JerseyNeck[]
  potongan: Named<JerseyCut>[]
  ujung_lengan: Named<JerseyCuff>[]
  tampil: Named<JerseyShow>[]
  logo_zy: { gambar: string; pola: string; x_cm: number; y_cm: number; lebar_cm: number; tinggi_cm: number }
}
export const jerseyInfo = (model: Model3DSpec) => model.info as unknown as JerseyInfo
/** Kerah yang ditawarkan (tudung di pundak = posisi lain hoodie, bukan kerah sendiri). */
export const jerseyNecks = (model: Model3DSpec) => jerseyInfo(model).kerah.filter((k) => !k.posisi_dari)
export const jerseyOf = (model: Model3DSpec | undefined, j?: DesignJersey) => (model?.jersey ? (j ?? model.jersey) : undefined)

export const JERSEY_PARTS: { id: JerseyPart; name: string }[] = [
  { id: 'depan', name: 'Badan depan' },
  { id: 'belakang', name: 'Badan belakang' },
  { id: 'lengan', name: 'Kedua lengan' },
  { id: 'celana_kanan', name: 'Celana kanan' },
  { id: 'celana_kiri', name: 'Celana kiri' },
  { id: 'kerah', name: 'Kerah' },
]
const partIsShorts = (id: JerseyPart) => id === 'celana_kanan' || id === 'celana_kiri'
const shown = (j: DesignJersey, shorts: boolean) => j.tampil !== (shorts ? 'baju' : 'celana')
/** Bagian yang bisa diberi motif sekarang: yang dibuat, dan (memakai berkas pola) hanya celananya. */
export const motifParts = (j: DesignJersey) => JERSEY_PARTS.filter((p) => shown(j, partIsShorts(p.id)) && (partIsShorts(p.id) || !j.pola))
/** Motif yang benar-benar tercetak. */
export const usedMotifs = (j: DesignJersey) => motifParts(j).flatMap((p) => (j.motif?.[p.id] ? [{ ...p, motif: j.motif[p.id]! }] : []))

// ---------- Warna & titik cetak ----------
const SHIRT_SLOTS = ['body', 'back', 'sleeves', 'sleeveLeft', 'cuffs', 'collar', 'collar2', 'hoodCord']
/** Nama bagian warna di jersey ini; undefined = bagiannya tidak dipakai. */
export function jerseySlotLabel(model: Model3DSpec, j: DesignJersey, slot: string, label: string): string | undefined {
  if (!shown(j, !SHIRT_SLOTS.includes(slot))) return undefined
  const neck = jerseyNeck(model, j)
  switch (slot) {
    case 'body':
    case 'back':
      return j.pola ? undefined : label
    case 'sleeves':
    case 'sleeveLeft':
      return j.pola ? undefined : j.potongan === 'raglan' ? label.replace('Lengan', 'Lengan & bahu') : label
    case 'cuffs':
      return j.ujung === 'rib' ? label : undefined
    case 'collar':
      return neck.utama ?? label
    case 'collar2':
      return neck.kedua?.nama
    case 'hoodCord':
      return neck.tali && j.tali ? label : undefined
    default:
      return label
  }
}
export const jerseyZones = (j: DesignJersey, zones: PrintZone[]) => zones.filter((z) => shown(j, isShorts(z.pola)))

const SLOT_OF: Record<string, string> = { depan: 'body', belakang: 'back', lengan_kanan: 'sleeves', lengan_kiri: 'sleeveLeft', celana_depan_kanan: 'shorts', celana_belakang_kanan: 'shorts', celana_depan_kiri: 'shortsLeft', celana_belakang_kiri: 'shortsLeft' }
/** Hitam atau putih, mana yang terbaca di atas warna ini. */
export const inkFor = (hex: string) => (luminance(hex) > 0.45 ? '#0a0a0c' : '#ffffff')
const PART_OF: Record<string, JerseyPart> = { body: 'depan', back: 'belakang', sleeves: 'lengan', sleeveLeft: 'lengan', shorts: 'celana_kanan', shortsLeft: 'celana_kiri' }
/** Hitam atau putih yang terbaca di tempat itu: di atas motif atau berkas polanya, atau di atas kainnya. */
export function inkOn(model: Model3DSpec, design: Pick<Design, 'colors' | 'jersey'>, at: Place) {
  const slot = SLOT_OF[polaFor(model, at)] ?? 'body'
  const { pola, motif } = design.jersey ?? {}
  return inkFor((isShorts(at.pola) ? undefined : pola?.tones?.[slot]) ?? motif?.[PART_OF[slot]!]?.tone ?? slotColors(model, design)[slot]!)
}

// ---------- Logo ZY ----------
/** Lebar logo ZY yang diperbolehkan (cm). */
export const BRAND_CM = { min: 3, max: 12 }
/** Tempat bawaan: dada kanan pemakainya; celana saja = depan kaki kiri, di seberang nomornya. */
function brandSpot(model: Model3DSpec, j: DesignJersey) {
  const zy = jerseyInfo(model).logo_zy
  if (j.tampil !== 'celana') return { ...placeOf(zy.pola)!, ...cmToLayer(model, placeOf(zy.pola)!, zy.x_cm, zy.y_cm) }
  const a = model.info.area_cetak.find((z) => z.id === 'nomor_celana_kiri')!
  const at = placeOf(a.pola)!
  return { ...at, ...cmToLayer(model, at, a.x_cm + a.w_cm / 2, a.y_cm + a.h_cm / 2) }
}
/** Desain jersey selalu memuat logo ZY, di bagian yang dibuat, dan paling atas supaya tidak tertutup gambar lain. */
export function withBrand(model: Model3DSpec | undefined, design: Design): Design {
  const j = jerseyOf(model, design.jersey)
  if (!model || !j) return design
  const zy = jerseyInfo(model).logo_zy
  const src = model.baseUrl + zy.gambar
  const was = design.layers.find(isBrand)
  const old = was?.home && shown(j, isShorts(was.home.pola)) ? { ...was, pola: undefined, ...was.home, home: undefined } : was
  const fits = old && shown(j, isShorts(old.pola))
  if (fits && old.src === src && design.layers.at(-1) === old) return design
  const spot = fits ? {} : { pola: undefined, ...brandSpot(model, j) }
  const next: ImageLayer = old
    ? { ...old, src, ...(!fits && { home: { side: old.side, pola: old.pola, x: old.x, y: old.y, w: old.w } }), ...spot }
    : { id: 'zy', type: 'image', brand: true, name: 'Logo ZY', src, aspect: zy.tinggi_cm / zy.lebar_cm, w: 0, x: 0.5, y: 0.5, side: 'front', rotation: 0, flipX: false, opacity: 1, technique: 'printing', ...spot }
  if (!fits) next.w = (old ? old.w * polaWidth(model, old) : zy.lebar_cm) / polaWidth(model, next)
  return { ...design, layers: [...design.layers.filter((l) => !isBrand(l)), next] }
}
/** Logo ZY tetap yang terakhir (paling atas) sesudah daftar gambarnya berubah. */
export const brandLast = (layers: DesignLayer[]) => {
  const i = layers.findIndex(isBrand)
  return i < 0 || i === layers.length - 1 ? layers : [...layers.filter((_, n) => n !== i), layers[i]!]
}

/**
 * Lapisan yang ikut dibuat: di bagian yang dipesan saja (celana saja = tanpa logo di baju), dan logo ZY tanpa warna sendiri
 * memakai hitam atau putih yang terbaca di kainnya. Produk lain: semua lapisannya.
 */
export function shownLayers(model: Model3DSpec | undefined, design: Design): DesignLayer[] {
  const j = jerseyOf(model, design.jersey)
  if (!model || !j) return design.layers
  return design.layers.filter((l) => shown(j, isShorts(l.pola))).map((l) => (isBrand(l) && !l.tint ? { ...l, tint: inkOn(model, design, l) } : l))
}

// ---------- Nama & nomor pemain ----------
export type TeamSpot = 'nama' | 'punggung' | 'dada' | 'celana'
export const TEAM: Record<TeamSpot, { label: string; name: string; zone: string; team: NonNullable<TextLayer['team']> }> = {
  nama: { label: 'Nama punggung', name: 'Nama punggung', zone: 'z3_nama_punggung', team: { kind: 'nama', capCm: 6, maxCm: 32 } },
  punggung: { label: 'Nomor punggung', name: 'Nomor punggung', zone: 'z3_nomor_punggung', team: { kind: 'nomor', capCm: 24, maxCm: 34 } },
  dada: { label: 'Nomor dada', name: 'Nomor dada', zone: 'z3_nomor_dada', team: { kind: 'nomor', capCm: 9, maxCm: 20 } },
  celana: { label: 'Nomor celana', name: 'Nomor celana', zone: 'z3_nomor_celana_kanan', team: { kind: 'nomor', capCm: 9, maxCm: 18 } },
}
/** Tudung yang jatuh di pundak menutupi ±12 cm punggung: nama & nomor punggung turun sekian cm. */
const HOOD_DROP_CM = 9
/** Tinggi bawaan nama / nomor (0–1) di kerah ini. */
export const teamY = (model: Model3DSpec, j: DesignJersey, zone: PrintZone) => zone.y / 100 + (zone.side === 'back' && !zone.pola && jerseyNeck(model, j).tali ? HOOD_DROP_CM / model.info.pola.belakang!.rect_cm[3] : 0)
/** Kerah diganti dari atau ke hoodie: nama & nomor punggung yang masih di tempat bawaannya ikut turun / naik. */
export function followHood(model: Model3DSpec, from: DesignJersey, to: DesignJersey, zones: PrintZone[], layers: DesignLayer[]) {
  const spots = Object.values(TEAM).flatMap((t) => zones.filter((z) => z.id === t.zone && z.side === 'back' && !z.pola))
  return layers.map((l) => {
    const zone = l.type === 'text' && l.team && l.side === 'back' && !l.pola ? spots.find((z) => Math.abs(teamY(model, from, z) - l.y) < 1e-6) : undefined
    return zone ? { ...l, y: teamY(model, to, zone) } : l
  })
}

const fitted = (model: Model3DSpec, l: TextLayer): TextLayer => ({ ...l, w: teamWidthCm(l) / polaWidth(model, l) })
/**
 * Ubah satu lapisan. Nama & nomor pemain: tinggi hurufnya tetap walau tulisannya diganti, dan semua nomor di jersey itu
 * selalu sama. Logo ZY dijaga dalam batas ukurannya. Produk lain: perubahannya dipasang apa adanya.
 */
export function patchLayer(model: Model3DSpec | undefined, layers: DesignLayer[], id: string, p: Partial<DesignLayer>): DesignLayer[] {
  const me = layers.find((l) => l.id === id)
  if (!me) return layers
  let next = { ...me, ...p } as DesignLayer
  if (model && isBrand(next)) next = { ...next, w: Math.min(BRAND_CM.max, Math.max(BRAND_CM.min, next.w * polaWidth(model, next))) / polaWidth(model, next) }
  const team = me.type === 'text' ? me.team : undefined
  const { text } = p as Partial<TextLayer>
  if (model && team && next.type === 'text') {
    if (p.w !== undefined) {
      // Lebarnya digeser: ukuran itu berlaku juga untuk tulisan berikutnya
      const k = (p.w * polaWidth(model, next)) / (me.w * polaWidth(model, me))
      next = { ...next, team: { ...team, capCm: team.capCm * k, maxCm: team.maxCm * k } }
    } else if (['text', 'font', 'weight', 'letterSpacing'].some((key) => key in p)) next = fitted(model, next)
  }
  return layers.map((l) => {
    if (l.id === id) return next
    return model && text !== undefined && team?.kind === 'nomor' && l.type === 'text' && l.team?.kind === 'nomor' ? fitted(model, { ...l, text }) : l
  })
}

// ---------- Kalimat untuk pesanan ----------
const shift = (n: number, plus: string, minus: string) => (Math.abs(n) >= 0.1 ? `geser ${cm(Math.abs(n))} ke ${n > 0 ? plus : minus}` : '')
const motifText = (m: JerseyMotif) => [m.scale !== 1 && `ukuran ${Math.round(m.scale * 100)}%`, shift(m.x, 'kanan', 'kiri'), shift(m.y, 'bawah', 'atas')].filter(Boolean).join(', ')

/** Pilihan jersey untuk ringkasan, WhatsApp & lembar produksi. */
export function jerseyTexts(model: Model3DSpec, design: Pick<Design, 'jersey'>): string[] {
  const j = jerseyOf(model, design.jersey)
  if (!j) return []
  const info = jerseyInfo(model)
  const neck = jerseyNeck(model, j)
  const shirt = j.tampil !== 'celana'
  // Motif yang sama di beberapa bagian ditulis sekali
  const motifs = new Map<string, string[]>()
  for (const { name, motif } of usedMotifs(j)) {
    const detail = motifText(motif)
    const key = `“${motif.name}”${detail ? ` (${detail})` : ''}`
    motifs.set(key, [...(motifs.get(key) ?? []), lowerFirst(name)])
  }
  return [
    j.tampil === 'setelan' ? 'Satu setel: baju dan celana' : info.tampil.find((t) => t.id === j.tampil)!.nama,
    shirt && (neck.tali ? `${neck.nama} ${j.tali ? 'dengan tali' : 'tanpa tali'}` : /^kerah/i.test(neck.nama) ? neck.nama : `Kerah ${neck.nama}`),
    shirt && (j.potongan === 'raglan' ? 'Potongan raglan' : 'Potongan lengan biasa'),
    shirt && `Ujung lengan ${info.ujung_lengan.find((u) => u.id === j.ujung)!.nama.toLowerCase()}`,
    shirt && j.pola && `Baju dicetak dari berkas pola cutting “${j.pola.name}” (pola ${j.pola.cut === 'raglan' ? 'raglan' : 'lengan biasa'})`,
    ...[...motifs].map(([key, parts]) => `Motif ${key}: ${parts.join(', ')}`),
  ].filter((t): t is string => !!t)
}
/** Desain ini memakai berkas (motif / pola cutting) yang aslinya perlu dikirim ke toko. */
export const jerseyFiles = (model: Model3DSpec | undefined, design: Pick<Design, 'jersey'>) => {
  const j = jerseyOf(model, design.jersey)
  return j ? [...new Set([...(j.pola && j.tampil !== 'celana' ? [j.pola.name] : []), ...usedMotifs(j).map((m) => m.motif.name)])] : []
}
