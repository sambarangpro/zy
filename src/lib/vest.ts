// ==========================================================
// Pilihan rompi (rompi3d.js 1.6): kain, kerah, tengah depan, kupluk, lidah bahu, belahan,
// ventilasi, bis & pita. Daftar pilihan dibaca dari data model (rompi.json) dan pengaturannya
// dari desain, jadi halaman pesanan & harga tidak perlu memuat modul 3D.
// Mengubahnya di penampil ada di features/studio/vestOps.ts.
// ==========================================================
import type { Design, DesignPockets, DesignVest, HoodState, TapeCloth, VestEdge, VestTape, VestVent } from '@/lib/design'
import { twoColors } from '@/lib/cuts'
import { cm, REFLECTIVE_OPTIONS, type Model3DSpec } from '@/lib/model3d'
import { pocketUsesSlot } from '@/lib/pockets'

export interface VestCollar {
  id: string
  nama: string
  keterangan: string
  gambar: string
  /** Ada daun / kain kerahnya (warna bagian "Kerah"). */
  punya_kerah: boolean
  /** Kerah tinggi: batas tingginya; di bawah `ritsleting_di_atas_cm` ritsletingnya berhenti di lingkar leher. */
  tinggi?: { min_cm: number; maks_cm: number; langkah_cm: number; bawaan_cm: number; ritsleting_di_atas_cm: number }
  lidah: { ukuran: { panjang_cm: number; lebar_cm: number } }
}

/** Bagian rompi.json yang dipakai menu, harga, dan pesanan. */
export interface VestInfo {
  kain: { pilihan: { id: string; nama: string; keterangan: string; gambar: string }[]; bawaan: string }
  kerah: { pilihan: VestCollar[]; bawaan: string }
  depan: { tutup: Record<DesignVest['depan']['tutup'], string>; kancing: Record<DesignVest['depan']['kancing'], string>; penutup: { nama: string } }
  kupluk: { nama: string; keadaan: Record<HoodState, string>; keadaan_bawaan: HoodState }
  belahan: { nama: string; panjang_cm: number }
  ventilasi: { jenis: Record<VestVent, string>; batas: Record<'utuh' | 'lurus' | 'lancip' | 'panjang', [number, number]>; warna: string }
  bis: { letak: Record<VestEdge, string>; lebar_cm: [number, number] }
  pita: { bahan: Record<TapeCloth, { nama: string; lebar_cm: [number, number]; lebar_bawaan: number; arah: VestTape['arah'][]; warna?: string }>; sisi: Record<VestTape['sisi'], string>; warna: string; maks: number; sambungan: { letak: [number, number]; miring: [number, number]; bawaan: NonNullable<VestTape['sambungan']> } }
}

export const vestInfo = (model: Model3DSpec) => model.info as unknown as VestInfo

/** Pilihan rompi desain ini; desain yang belum mengubahnya = susunan awal. null = bukan rompi. */
export const vestOf = (model: Model3DSpec | undefined, saved?: DesignVest): DesignVest | null => (model?.vest ? (saved ?? model.vest) : null)

export const collarOf = (model: Model3DSpec, v: DesignVest) => {
  const list = vestInfo(model).kerah.pilihan
  return list.find((k) => k.id === v.kerah) ?? list[0]!
}
export const fabricOf = (model: Model3DSpec, v: DesignVest) => {
  const list = vestInfo(model).kain.pilihan
  return list.find((k) => k.id === v.kain) ?? list[0]!
}

/** Letak reflektif tepi yang dipakai (kosong = tanpa reflektif). */
export const vestEdges = (model: Model3DSpec, v: DesignVest) => (v.bis.jenis === 'tanpa' ? [] : (Object.keys(vestInfo(model).bis.letak) as VestEdge[]).filter((k) => v.bis.letak[k]))

// ---------- Bis & pita ----------
/** "Bis kain mendatar", "Nilon", "Reflektif tegak". */
export function tapeName(model: Model3DSpec, t: Pick<VestTape, 'bahan' | 'arah'>) {
  const b = vestInfo(model).pita.bahan[t.bahan]
  return b.arah.length > 1 ? `${b.nama} ${t.arah}` : b.nama
}
export const TAPE_SIDE: Record<VestTape['arah'], Record<VestTape['sisi'], string>> = {
  mendatar: { keduanya: 'Keliling', depan: 'Depan saja', belakang: 'Belakang saja' },
  tegak: { keduanya: 'Depan & belakang', depan: 'Depan saja', belakang: 'Belakang saja' },
}
/** Letak pita untuk penjahit. */
function tapePlace(v: DesignVest, t: VestTape) {
  const at = v.hitung.pita[t.id]
  const move = at?.geser ?? 0
  if (t.arah === 'mendatar') return `tengahnya ±${cm((t.tinggi ?? 0) + move)} dari ujung bawah`
  const x = (t.x ?? 0) + move
  return at?.bawah != null && at.bawah < x - 0.15
    ? `${at.tepiBahu ? 'di tepi bahu, ' : ''}±${cm(x)} dari garis tengah di bahu, menyusuri lubang lengan, ±${cm(at.bawah)} di dada ke bawah`
    : `±${cm(x)} dari garis tengah`
}
/** Bis dua warna: kedua warnanya, letak & kemiringan sambungannya. Isinya sama dengan teksSambung() di demo paket. */
function tapeColors(model: Model3DSpec, t: VestTape) {
  const s = t.sambungan
  if (!t.warna2 || !s) return t.warna.toUpperCase()
  if (t.arah === 'tegak')
    return `${t.warna.toUpperCase()} di bawah dan ${t.warna2.toUpperCase()} di atas, sambungan di ${Math.round(s.letak)}% dari ujung bawah, ${s.miring ? `miring ${Math.abs(s.miring)}°, naik ke sisi ${s.miring > 0 ? 'luar' : 'dalam'}` : 'mendatar'}`
  // 0..100% = selebar badan depan, dilihat dari luar (kanan pemakai lebih dulu)
  const x = ((s.letak - 50) / 50) * model.info.pola.depan_kiri!.rect_cm[2]
  const from = `${cm(Math.abs(x))} dari garis tengah`
  return twoColors(t.warna, t.warna2, s.cermin ? `sambungan ±${from} di kiri dan kanan` : Math.abs(x) < 0.3 ? 'sambungan di garis tengah' : `sambungan ±${from} di sisi ${x > 0 ? 'kiri' : 'kanan'} pemakai`, s.miring)
}
export function tapeText(model: Model3DSpec, v: DesignVest, t: VestTape) {
  const name = tapeName(model, t)
  const edge = REFLECTIVE_OPTIONS.edgeColors.find((c) => c.id === t.tepi.warna)
  const where = { tanpa: '', atas: t.arah === 'tegak' ? 'di sisi luar' : 'di atas', bawah: t.arah === 'tegak' ? 'di sisi dalam' : 'di bawah', keduanya: t.arah === 'tegak' ? 'di dua sisi' : 'di atas & bawah' }[t.tepi.posisi]
  return [
    `${t.bahan === 'kain' ? name : `Pita ${name.toLowerCase()}`} ${cm(t.lebarCm)}`,
    t.bahan === 'reflektif' ? where && `tepi ${edge?.name.toLowerCase()} ${cm(t.tepi.lebarCm)} ${where}` : tapeColors(model, t),
    `${t.arah === 'tegak' ? 'kiri & kanan, ' : ''}${TAPE_SIDE[t.arah][t.sisi].toLowerCase()}`,
    tapePlace(v, t),
    t.arah === 'tegak' && (t.panjangCm == null ? 'sampai ujung bawah' : `panjang ${cm(t.panjangCm)}`),
  ]
    .filter(Boolean)
    .join(', ')
}

// ---------- Warna ----------
/** Bagian warna yang benar-benar ada pada rompi ini (kupluk hanya bila dipakai, dst.). */
export function vestSlotUsed(model: Model3DSpec, v: DesignVest, pockets: DesignPockets, slot: string) {
  const zip = v.depan.tutup === 'ritsleting'
  const bareButtons = v.depan.tutup === 'kancing' && !v.depan.penutup
  switch (slot) {
    case 'collar':
      return collarOf(model, v).punya_kerah
    case 'epaulette':
      return v.lidahBahu
    case 'hood':
    case 'hoodInner':
      return !!v.kupluk
    case 'zipper':
      return zip || !!v.kupluk || pocketUsesSlot(model, pockets, slot)
    case 'snaps':
      return zip || (bareButtons && v.depan.kancing === 'besi') || !!v.kupluk || pockets.list.some((e) => e.arah && e.arah !== 'tetap') || pocketUsesSlot(model, pockets, slot)
    case 'buttons':
      return v.lidahBahu || (bareButtons && v.depan.kancing === 'kancing') || pocketUsesSlot(model, pockets, slot)
    case 'pocket':
    case 'flap':
      return pocketUsesSlot(model, pockets, slot)
    default:
      return true
  }
}

// ---------- Kalimat untuk pesanan ----------
/** Pilihan rompi untuk ringkasan, WhatsApp & lembar produksi (kain ditulis sebagai "Bahan"). Isinya sama dengan teksLengkap() di demo paket. */
export function vestTexts(model: Model3DSpec | undefined, design: Pick<Design, 'vest'>): string[] {
  const v = vestOf(model, design.vest)
  if (!model || !v) return []
  const info = vestInfo(model)
  const collar = collarOf(model, v)
  const h = v.tinggiKerah
  const flap = collar.lidah.ukuran
  const [, by = 0, , bh = 0] = model.info.pola.belakang!.rect_cm
  const fromBottom = (y: number) => cm(Math.round((by + bh - y) * 2) / 2)
  const vent = v.ventilasi
  const edges = vestEdges(model, v)
  return [
    `${collar.nama}${collar.tinggi && h ? ` ${cm(h)}, ${v.depan.tutup === 'kancing' ? 'kancing' : 'ritsleting'} ${h <= collar.tinggi.ritsleting_di_atas_cm ? 'berhenti di lingkar leher (gaya Shanghai)' : 'sampai ujung kerah'}` : ''}`,
    `Tengah depan: ${
      v.depan.tutup === 'kancing'
        ? v.depan.penutup
          ? 'berkancing, tertutup kain penutup dari sisi kiri'
          : `${v.hitung.kancing ? `${v.hitung.kancing} ` : ''}${info.depan.kancing[v.depan.kancing].toLowerCase()}`
        : `ritsleting penuh${v.depan.penutup ? ', tertutup kain penutup dari sisi kiri' : ''}`
    }`,
    v.kupluk && 'Kupluk dengan ritsleting di belakang leher, bisa dilepas',
    v.lidahBahu ? `Lidah bahu berkancing ${cm(flap.panjang_cm).replace(' cm', '')} × ${cm(flap.lebar_cm)}` : 'Tanpa lidah bahu',
    v.belahan && `${info.belahan.nama} ${cm(info.belahan.panjang_cm)} di tengah bawah punggung`,
    vent.jenis === 'tegak' && `Ventilasi celah tegak kiri & kanan punggung: panjang ${cm(vent.tegak.panjang)}, ±${cm(vent.tegak.x - v.hitung.celahMasuk)} dari garis tengah, puring jala ${vent.warna.toUpperCase()}`,
    vent.jenis !== 'tanpa' && vent.jenis !== 'tegak' && `Ventilasi punggung ${info.ventilasi.jenis[vent.jenis].toLowerCase()}: tepi kain ±${fromBottom(vent[vent.jenis].y)} dari ujung bawah, puring jala ${vent.warna.toUpperCase()}`,
    ...v.pita.map((t) => tapeText(model, v, t)),
    edges.length > 0 &&
      `Reflektif di tepi, lebar ${cm(v.bis.lebarCm)}: ${edges
        .map((k) => `${info.bis.letak[k].toLowerCase()}${k === 'saku' ? ' (0,8 cm)' : k === 'leher' && v.hitung.lebarKerahCm < v.bis.lebarCm - 0.02 ? ` (kerah ${cm(v.hitung.lebarKerahCm)})` : ''}`)
        .join(' + ')}`,
  ].filter((t): t is string => !!t)
}
