// ==========================================================
// Pilihan PDH (pdh3d.js 6.4): kerah, lidah bahu, ventilasi, lidah punggung, bis kain, dan tampilan
// kainnya. Daftar pilihan dibaca dari data model (pdh.json) dan pengaturannya dari desain, jadi
// halaman pesanan & harga tidak perlu memuat modul 3D.
// Mengubahnya di penampil ada di features/studio/shirtOps.ts.
// ==========================================================
import { isPiece, type BackFlap, type ClothBis, type Design, type DesignPockets, type DesignShirt, type ReflectiveLayer, type ReflectivePlacement } from '@/lib/design'
import { cm, piecesText, REFLECTIVE_OPTIONS, type Model3DSpec } from '@/lib/model3d'
import { pocketUsesSlot } from '@/lib/pockets'
import { vestTexts, type VestInfo } from '@/lib/vest'

export interface ShirtCollar {
  id: string
  nama: string
  keterangan: string
  gambar: string
  /** Kerah yang tingginya bisa diatur (Shanghai). */
  tinggi: { min_cm: number; maks_cm: number; langkah_cm: number; bawaan_cm: number } | null
}

/** Bagian pdh.json yang dipakai menu, harga, dan pesanan. */
export interface ShirtInfo {
  /** Tampilan kain di 3D: 'drill' | 'ripstop'. */
  kain: { pilihan: { id: string; nama: string; keterangan: string; gambar: string }[]; bawaan: string }
  kerah: { pilihan: ShirtCollar[]; bawaan: string }
  ventilasi: VestInfo['ventilasi'] & { dalam_lancip_cm: number }
  bis: { letak: Record<ReflectivePlacement, string>; lebar_cm: [number, number]; maks_potongan: number }
  lidah_bahu: { nama: string; ukuran: { panjang_cm: number; lebar_cm: number } }
  lidah_punggung: {
    nama: string
    sisi: Record<BackFlap['sisi'], string>
    arah: Record<BackFlap['arah'], string>
    kunci: Record<BackFlap['kunci'], string>
    batas: { panjang: [number, number]; lebar: [number, number] }
  }
}

export const shirtInfo = (model: Model3DSpec) => model.info as unknown as ShirtInfo

/** Pilihan PDH desain ini; desain yang belum mengubahnya = susunan awal. null = bukan PDH. */
export const shirtOf = (model: Model3DSpec | undefined, saved?: DesignShirt): DesignShirt | null => (model?.shirt ? (saved ?? model.shirt) : null)

export const shirtCollarOf = (model: Model3DSpec, s: DesignShirt) => {
  const list = shirtInfo(model).kerah.pilihan
  return list.find((k) => k.id === s.kerah) ?? list[0]!
}

/** Bahan di daftar harga → tampilan kainnya di 3D: ripstop berkotak kecil, bahan lain drill. */
export const shirtLook = (fabricId?: string) => (/ripstop/i.test(fabricId ?? '') ? 'ripstop' : 'drill')
export const shirtLookOf = (model: Model3DSpec, fabricId?: string) => {
  const { pilihan } = shirtInfo(model).kain
  return pilihan.find((k) => k.id === shirtLook(fabricId)) ?? pilihan[0]!
}

/** Banyaknya lidah punggung yang dipasang. */
export const backFlapCount = (s: DesignShirt) => ({ tanpa: 0, kiri: 1, kanan: 1, keduanya: 2 })[s.lidahPunggung.sisi]

// ---------- Bis kain ----------
/** Letak bis kain melingkar yang dipakai (kosong = tanpa). */
export const clothBisPlacements = (b: ClothBis) => (b.on ? REFLECTIVE_OPTIONS.placements.filter((l) => b.placements[l.id]) : [])

function clothBisText(b: ClothBis, layers: Design['layers']) {
  const pieces = layers.filter((l) => isPiece(l, true) && !l.hidden) as ReflectiveLayer[]
  const rings = clothBisPlacements(b)
  if (!rings.length && !pieces.length) return ''
  const parts = [rings.map((l) => l.name.toLowerCase()).join(', '), pieces.length > 0 && piecesText(pieces)].filter(Boolean)
  return `Bis kain ${cm(b.widthCm)} warna ${b.color.toUpperCase()}; ${parts.join('; ')}`
}

// ---------- Warna ----------
/** Bagian warna yang benar-benar ada pada PDH ini (lidah punggung hanya bila dipakai, dst.). */
export function shirtSlotUsed(model: Model3DSpec, s: DesignShirt, pockets: DesignPockets, slot: string) {
  switch (slot) {
    case 'epaulette':
      return s.lidahBahu
    case 'backFlap':
      return backFlapCount(s) > 0
    case 'pocket':
    case 'flap':
    case 'zipper':
      return pocketUsesSlot(model, pockets, slot)
    case 'snaps':
      return pockets.list.some((e) => e.arah && e.arah !== 'tetap') || (backFlapCount(s) > 0 && s.lidahPunggung.kunci === 'besi') || pocketUsesSlot(model, pockets, slot)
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

/** Pilihan PDH untuk ringkasan, WhatsApp & lembar produksi (bahan ditulis sendiri). Isinya sama dengan lembar pesanan di demo paket. */
export function shirtTexts(model: Model3DSpec | undefined, design: Pick<Design, 'shirt' | 'layers'>): string[] {
  const s = shirtOf(model, design.shirt)
  if (!model || !s) return []
  const info = shirtInfo(model)
  const collar = shirtCollarOf(model, s)
  const flap = info.lidah_bahu.ukuran
  const v = s.ventilasi
  const net = `puring jala ${v.warna.toUpperCase()}`
  const back = s.lidahPunggung
  return [
    model.sleeve === 'gulung' && 'Lengan panjang digulung, ditahan tali pengait berkancing',
    `${collar.nama}${collar.tinggi && s.tinggiKerah ? ` ${cm(s.tinggiKerah)}` : ''}`,
    s.lidahBahu ? `Lidah bahu berkancing ${cm(flap.panjang_cm).replace(' cm', '')} × ${cm(flap.lebar_cm)}` : 'Tanpa lidah bahu',
    v.jenis === 'tegak' &&
      `Ventilasi celah tegak kiri & kanan punggung: panjang ${cm(v.tegak.panjang)}, ±${cm(v.tegak.x - s.hitung.celahMasuk)} dari garis tengah, tengah celah ±${cm(fromHem(model, v.tegak.y))} dari ujung bawah, ${net}`,
    v.jenis !== 'tanpa' &&
      v.jenis !== 'tegak' &&
      `Ventilasi punggung ${info.ventilasi.jenis[v.jenis].toLowerCase()}: tepi kain ±${cm(fromHem(model, v[v.jenis].y + s.hitung.celahTurun))} dari ujung bawah${v.jenis === 'lancip' ? ` (ujung runcingnya ${cm(info.ventilasi.dalam_lancip_cm)} lebih rendah)` : ''}, ${net}`,
    back.sisi !== 'tanpa' &&
      `Lidah punggung ${info.lidah_punggung.sisi[back.sisi].toLowerCase()}: ${cm(back.panjang).replace(' cm', '')} × ${cm(back.lebar)}, ${info.lidah_punggung.arah[back.arah].toLowerCase()}, dikunci ${info.lidah_punggung.kunci[back.kunci].toLowerCase()}, tengahnya ±${cm(back.x)} dari garis tengah dan ±${cm(fromHem(model, back.y))} dari ujung bawah`,
    clothBisText(s.bis, design.layers),
  ].filter((t): t is string => !!t)
}

/** Pilihan model (rompi atau PDH) untuk ringkasan pesanan, WhatsApp & lembar produksi; model lain kosong. */
export const modelTexts = (model: Model3DSpec | undefined, design: Pick<Design, 'vest' | 'shirt' | 'layers'>) => (model?.vest ? vestTexts(model, design) : shirtTexts(model, design))
