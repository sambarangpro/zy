// ==========================================================
// Pilihan PDH (pdh3d.js 6.5) & kemeja (kemeja3d.js 1.3.1): kerah, bis kain, dan tampilan kainnya; PDH juga
// lidah bahu, ventilasi & lidah punggung, kemeja juga ujung bawah. Daftar pilihan dibaca dari data model
// (pdh.json, kemeja.json) dan pengaturannya dari desain, jadi halaman pesanan & harga tidak perlu memuat modul 3D.
// Mengubahnya di penampil ada di features/studio/shirtOps.ts.
// ==========================================================
import { isPiece, type BackFlap, type ClothBis, type Design, type DesignPockets, type DesignShirt, type ReflectiveLayer, type ReflectivePlacement, type ShirtHem } from '@/lib/design'
import { cutTexts, twoColors } from '@/lib/cuts'
import { jerseyTexts } from '@/lib/jersey'
import { hoodieTexts } from '@/lib/hoodie'
import { sweaterTexts } from '@/lib/sweater'
import { lanyardTexts } from '@/lib/lanyard'
import { jaketTexts } from '@/lib/jaket'
import { poloTexts } from '@/lib/polo'
import { cm, piecesText, REFLECTIVE_OPTIONS, type Model3DSpec } from '@/lib/model3d'
import { andList, pocketUsesSlot } from '@/lib/pockets'
import { vestTexts, type VestInfo } from '@/lib/vest'

export interface ShirtCollar {
  id: string
  nama: string
  keterangan: string
  gambar: string
  /** Kerah yang tingginya bisa diatur (Shanghai). */
  tinggi: { min_cm: number; maks_cm: number; langkah_cm: number; bawaan_cm: number } | null
}

/** Bagian pdh.json / kemeja.json yang dipakai menu, harga, dan pesanan. */
export interface ShirtInfo {
  /** Tampilan kain di 3D: PDH 'drill' | 'ripstop', kemeja 'tropical' | 'drill'. */
  kain: { pilihan: { id: string; nama: string; keterangan: string; gambar: string }[]; bawaan: string }
  kerah: { pilihan: ShirtCollar[]; bawaan: string }
  bis: {
    letak: Record<ReflectivePlacement, string>
    lebar_cm: [number, number]
    maks_potongan: number
    /** Bisnya bisa dua warna. */
    sambungan?: { letak: [number, number]; miring: [number, number] }
    bawaan: ClothBis
  }
  /** Hanya PDH. */
  ventilasi?: VestInfo['ventilasi'] & { dalam_lancip_cm: number }
  lidah_bahu?: { nama: string; ukuran: { panjang_cm: number; lebar_cm: number } }
  lidah_punggung?: {
    nama: string
    sisi: Record<BackFlap['sisi'], string>
    arah: Record<BackFlap['arah'], string>
    kunci: Record<BackFlap['kunci'], string>
    batas: { panjang: [number, number]; lebar: [number, number] }
  }
  /** Hanya kemeja. */
  ujung_bawah?: {
    tambah_cm: [number, number]
    langkah_cm: number
    belahan: { batas_cm: [number, number]; bawaan_cm: number; langkah_cm: number; kelim_cm: number }
    bentuk: Record<ShirtHem['bentuk'], { nama: string }>
  }
}

export const shirtInfo = (model: Model3DSpec) => model.info as unknown as ShirtInfo

/** Pilihan PDH / kemeja desain ini; desain yang belum mengubahnya = susunan awal. null = produk lain. */
export function shirtOf(model: Model3DSpec | undefined, saved?: DesignShirt): DesignShirt | null {
  const first = model?.shirt
  if (!first || !saved) return first ?? null
  // Desain PDH dari sebelum versi 6.5 belum mengenal bis dua warna
  return first.bis.sambungan && !saved.bis.sambungan ? { ...saved, bis: { ...first.bis, ...saved.bis } } : saved
}

export const shirtCollarOf = (model: Model3DSpec, s: DesignShirt) => {
  const list = shirtInfo(model).kerah.pilihan
  return list.find((k) => k.id === s.kerah) ?? list[0]!
}

/** Bahan di daftar harga → tampilan kainnya di 3D: yang namanya ada di bahan itu ("ripstop-drill" → ripstop), selain itu kain bawaan modelnya. */
export const shirtLookOf = (model: Model3DSpec, fabricId = '') => {
  const { pilihan, bawaan } = shirtInfo(model).kain
  const id = pilihan.find((k) => k.id !== bawaan && fabricId.toLowerCase().includes(k.id))?.id ?? bawaan
  return pilihan.find((k) => k.id === id) ?? pilihan[0]!
}
export const shirtLook = (model: Model3DSpec, fabricId?: string) => shirtLookOf(model, fabricId).id

/** Banyaknya lidah punggung yang dipasang. */
export const backFlapCount = (s: DesignShirt) => ({ tanpa: 0, kiri: 1, kanan: 1, keduanya: 2 })[s.lidahPunggung?.sisi ?? 'tanpa']

// ---------- Bis kain ----------
/** Letak bis kain melingkar yang dipakai (kosong = tanpa). */
export const clothBisPlacements = (b: ClothBis) => (b.on ? REFLECTIVE_OPTIONS.placements.filter((l) => b.placements[l.id]) : [])

/** Panjang bis bahu di badan depan (cm) yang ditempuh letak sambungan 0–100%, dari bawah sampai jahitan bahu (rumus penampil). */
const STRAP_CM = 26

/** Warna bis kain; dua warna: letak sambungannya diukur dari garis tengah badan, garis tengah lengan & jahitan bahu. */
function clothBisColor(model: Model3DSpec, b: ClothBis, { onBody, onArms, onShoulders, onPieces }: Record<'onBody' | 'onArms' | 'onShoulders' | 'onPieces', boolean>) {
  if (!b.color2 || !b.sambungan) return b.color.toUpperCase()
  const { letak, miring, cermin, letakLengan } = b.sambungan
  const d = ((letak - 50) / 100) * model.info.pola.depan!.rect_cm[2]
  // Rumus penampil: 0–100% = kiri ke kanan gambar tampak depan, yaitu separuh lebar pola lengan dari garis tengahnya ke arah depan
  const half = model.info.pola.lengan_kiri!.rect_cm[2] / 2
  const left = half * (1 - letakLengan / 100)
  const right = cermin ? left : half - left
  const at = [
    onBody && (Math.abs(d) < 0.3 ? 'di garis tengah badan' : `${cm(Math.abs(d))} dari garis tengah badan di ${cermin ? 'kiri dan kanan' : `sisi ${d > 0 ? 'kiri' : 'kanan'} pemakai`}`),
    onArms && `${Math.abs(left - right) < 0.3 ? cm(left) : `${cm(left)} (lengan kiri) dan ${cm(right)} (lengan kanan)`} dari garis tengah lengan ke arah depan`,
    onShoulders && (letak > 99 ? 'di jahitan bahu' : `${cm((1 - letak / 100) * STRAP_CM)} dari jahitan bahu ke arah depan`),
    onPieces && `di ${Math.round(letak)}% panjang tiap potongannya`,
  ].filter((t): t is string => !!t)
  return twoColors(b.color, b.color2, `sambungan ${andList(at)}`, miring)
}

function clothBisText(model: Model3DSpec, b: ClothBis, layers: Design['layers']) {
  const pieces = layers.filter((l) => isPiece(l, true) && !l.hidden) as ReflectiveLayer[]
  const rings = clothBisPlacements(b)
  if (!rings.length && !pieces.length) return ''
  const parts = [rings.map((l) => l.name.toLowerCase()).join(', '), pieces.length > 0 && piecesText(pieces)].filter(Boolean)
  const has = (...ids: string[]) => rings.some((l) => ids.includes(l.id))
  const where = { onBody: has('dada', 'pinggang'), onArms: has('lengan'), onShoulders: has('bahu'), onPieces: pieces.length > 0 }
  return `Bis kain ${cm(b.widthCm)} warna ${clothBisColor(model, b, where)}; ${parts.join('; ')}`
}

// ---------- Warna ----------
/** Bagian warna yang benar-benar ada pada PDH / kemeja ini (lidah punggung hanya bila dipakai, dst.). */
export function shirtSlotUsed(model: Model3DSpec, s: DesignShirt, pockets: DesignPockets, slot: string) {
  switch (slot) {
    case 'epaulette':
      return !!s.lidahBahu
    case 'backFlap':
      return backFlapCount(s) > 0
    case 'pocket':
    case 'flap':
    case 'zipper':
      return pocketUsesSlot(model, pockets, slot)
    case 'snaps':
      return pockets.list.some((e) => e.arah && e.arah !== 'tetap') || (backFlapCount(s) > 0 && s.lidahPunggung?.kunci === 'besi') || pocketUsesSlot(model, pockets, slot)
    default:
      return true
  }
}

// ---------- Kalimat untuk pesanan ----------
/** Ketinggian di atlas → cm dari ujung bawah punggung, dibulatkan 0,5 cm seperti ukuran di lembar jahit. */
export function fromHem(model: Model3DSpec, y: number) {
  const [, top, , height] = model.info.pola.belakang!.rect_cm
  return Math.round((top + height - y) * 2) / 2
}

/** "75,7 cm", atau tiap sisinya bila ujung bawahnya melengkung. */
export const lengthText = ({ depan, belakang, sisi }: ShirtHem['panjangCm']) => (depan === belakang && depan === sisi ? cm(depan) : `depan ${cm(depan)}, belakang ${cm(belakang)}, samping ${cm(sisi)}`)

/** Kemeja: ujung bawah & belahan samping. */
function hemTexts(info: ShirtInfo, u?: ShirtHem) {
  const H = info.ujung_bawah
  if (!H || !u) return []
  return [
    `Ujung bawah ${H.bentuk[u.bentuk].nama.toLowerCase()}, ${u.tambahCm ? `dipanjangkan ${cm(u.tambahCm)}` : 'panjang bawaan'} (${lengthText(u.panjangCm)})${u.kancingTambahan ? ', kancing depan bertambah satu' : ''}`,
    u.belahanCm > 0 && `Belahan samping kiri dan kanan: tinggi ${cm(u.belahanCm)}, tepi dilipat ${cm(H.belahan.kelim_cm)}`,
  ]
}

/** Pilihan PDH / kemeja untuk ringkasan, WhatsApp & lembar produksi (bahan ditulis sendiri). Isinya sama dengan lembar pesanan di demo paket. */
export function shirtTexts(model: Model3DSpec | undefined, design: Pick<Design, 'shirt' | 'layers'>): string[] {
  const s = shirtOf(model, design.shirt)
  if (!model || !s) return []
  const info = shirtInfo(model)
  const collar = shirtCollarOf(model, s)
  const flap = info.lidah_bahu?.ukuran
  const v = s.ventilasi
  const V = info.ventilasi
  const net = `puring jala ${v?.warna.toUpperCase()}`
  const back = s.lidahPunggung
  const B = info.lidah_punggung
  const { celahMasuk = 0, celahTurun = 0 } = s.hitung ?? {}
  return [
    model.sleeve === 'gulung' && 'Lengan panjang digulung, ditahan tali pengait berkancing',
    `${collar.nama}${collar.tinggi && s.tinggiKerah ? ` ${cm(s.tinggiKerah)}` : ''}`,
    ...hemTexts(info, s.ujung),
    flap && (s.lidahBahu ? `Lidah bahu berkancing ${cm(flap.panjang_cm).replace(' cm', '')} × ${cm(flap.lebar_cm)}` : 'Tanpa lidah bahu'),
    v?.jenis === 'tegak' &&
      `Ventilasi celah tegak kiri & kanan punggung: panjang ${cm(v.tegak.panjang)}, ±${cm(v.tegak.x - celahMasuk)} dari garis tengah, tengah celah ±${cm(fromHem(model, v.tegak.y))} dari ujung bawah, ${net}`,
    v &&
      V &&
      v.jenis !== 'tanpa' &&
      v.jenis !== 'tegak' &&
      `Ventilasi punggung ${V.jenis[v.jenis].toLowerCase()}: tepi kain ±${cm(fromHem(model, v[v.jenis].y + celahTurun))} dari ujung bawah${v.jenis === 'lancip' ? ` (ujung runcingnya ${cm(V.dalam_lancip_cm)} lebih rendah)` : ''}, ${net}`,
    back &&
      B &&
      back.sisi !== 'tanpa' &&
      `Lidah punggung ${B.sisi[back.sisi].toLowerCase()}: ${cm(back.panjang).replace(' cm', '')} × ${cm(back.lebar)}, ${B.arah[back.arah].toLowerCase()}, dikunci ${B.kunci[back.kunci].toLowerCase()}, tengahnya ±${cm(back.x)} dari garis tengah dan ±${cm(fromHem(model, back.y))} dari ujung bawah`,
    clothBisText(model, s.bis, design.layers),
  ].filter((t): t is string => !!t)
}

/** Pilihan model (rompi, PDH, kemeja, jersey, polo, jaket, hoodie, sweater, lanyard) dan potongan warnanya untuk ringkasan pesanan, WhatsApp & lembar produksi; model lain kosong. */
export const modelTexts = (model: Model3DSpec | undefined, design: Pick<Design, 'vest' | 'shirt' | 'cuts' | 'layers' | 'jersey' | 'polo' | 'jaket' | 'hoodie' | 'sweater' | 'lanyard'>) => [...(model?.lanyard ? lanyardTexts(model, design) : model?.sweater ? sweaterTexts(model, design) : model?.hoodie ? hoodieTexts(model, design) : model?.jaket ? jaketTexts(model, design) : model?.jersey ? jerseyTexts(model, design) : model?.polo ? poloTexts(model, design) : model?.vest ? vestTexts(model, design) : shirtTexts(model, design)), ...cutTexts(model, design.cuts)]
