// ==========================================================
// Pilihan PDH di penampil 3D ↔ desain. Penampil yang menentukan hasil sahnya (saku yang bergeser,
// celah yang diturunkan karena pita, lidah punggung yang tidak muat); hasilnya disalin ke desain.
// ==========================================================
import type { ClothBis, Design, DesignPockets, DesignShirt } from '@/lib/design'
import { reflectiveOf, tapePieces, type Model3DSpec, type Viewer3D } from '@/lib/model3d'
import { shirtLook } from '@/lib/shirt'
import { applyPockets, near, snapshotPockets } from './pocketOps'

/** Bagian desain yang menentukan bentuk PDH-nya (di luar warna & gambar). */
export type ShirtDesign = Partial<Pick<Design, 'shirt' | 'pockets' | 'reflective' | 'layers'>>

/** Pilihan yang sedang terpasang di penampil, untuk disimpan di desain. Urutan kuncinya tetap (dipakai membandingkan). */
export function snapshotShirt(v: Viewer3D, bahan?: string): DesignShirt {
  const vent = v.getVentilasi!()
  const flap = v.getLidahPunggung!()
  const { on, placements: p, widthCm, color } = v.getBis!() as unknown as ClothBis
  return {
    ...(bahan ? { bahan } : {}),
    kerah: v.getKerah!(),
    tinggiKerah: v.getTinggiKerah!(),
    lidahBahu: v.getLidahBahu!(),
    ventilasi: {
      jenis: vent.jenis,
      utuh: { y: vent.utuh.y },
      lurus: { y: vent.lurus.y },
      lancip: { y: vent.lancip.y },
      tegak: { x: vent.tegak.x, y: vent.tegak.y, panjang: vent.tegak.panjang },
      warna: vent.warna,
    },
    lidahPunggung: { sisi: flap.sisi, arah: flap.arah, kunci: flap.kunci, panjang: flap.panjang, lebar: flap.lebar, x: flap.x, y: flap.y },
    bis: { on, placements: { dada: p.dada, pinggang: p.pinggang, lengan: p.lengan, bahu: p.bahu }, widthCm, color },
    hitung: { celahMasuk: vent.masuk, celahTurun: vent.turun ?? 0 },
  }
}

/** Saku penampil untuk disimpan; masih susunan awal lengan ini = kosong (titik cetaknya persis seperti di Dasbor Admin). */
function savedPockets(v: Viewer3D, model: Model3DSpec): DesignPockets | undefined {
  const now = snapshotPockets(v, model)
  const first = model.pockets!
  return near(now.list, first.list) && near(now.areas, first.areas) ? undefined : now
}

/** Pilihannya saja, tanpa hitungan penampil; bahan yang tampilan kainnya sama dianggap sama, letak lidah punggung hanya berarti bila dipasang. */
const choices = ({ hitung: _hitung, bahan, lidahPunggung: flap, ...rest }: DesignShirt) => ({ ...rest, kain: shirtLook(bahan), lidahPunggung: flap.sisi === 'tanpa' ? null : flap })

/** Pilihan penampil untuk disimpan; masih susunan awal dan bahannya belum dipilih = kosong. */
function savedShirt(v: Viewer3D, model: Model3DSpec, bahan?: string): DesignShirt | undefined {
  const now = snapshotShirt(v, bahan)
  return !bahan && near(choices(now), choices(model.shirt!)) ? undefined : now
}

/** Saku (PDH: juga pilihan modelnya) yang sedang terpasang di penampil, siap digabung ke desain. */
export const snapshotModel = (v: Viewer3D, model: Model3DSpec, prev: Pick<Design, 'shirt'>): Partial<Pick<Design, 'shirt' | 'pockets'>> =>
  model.shirt ? { shirt: savedShirt(v, model, prev.shirt?.bahan), pockets: savedPockets(v, model) } : { pockets: snapshotPockets(v, model) }

/** Semua pilihan yang bukan pita sudah terpasang (pita & sakunya disamakan applyTapesAndPockets, tanpa memuat berkas). */
export function shirtApplied(v: Viewer3D, model: Model3DSpec, shirt?: DesignShirt) {
  const now = { ...choices(snapshotShirt(v, v.getKain!())), bis: null }
  return (!model.sleeve || v.getSleeve!() === model.sleeve) && near(now, { ...choices(shirt ?? model.shirt!), bis: null })
}

/** Pita reflektif & bis kain (melingkar + potongan). */
export function applyTapes(v: Viewer3D, model: Model3DSpec, { shirt, reflective, layers = [] }: ShirtDesign) {
  v.setReflective!({ ...reflectiveOf(reflective), pieces: tapePieces(model, layers) })
  v.setBis!({ ...(shirt ?? model.shirt!).bis, pieces: tapePieces(model, layers, true) })
}

/** Pita lebih dulu, lalu saku: celah ventilasi menghindari pita, dan saku menghindari celah. */
export function applyTapesAndPockets(v: Viewer3D, model: Model3DSpec, design: ShirtDesign) {
  // Susunan saku yang lama tidak boleh menahan celah yang digeser pita
  if (!near(v.getSaku!(), (design.pockets ?? model.pockets!).list)) v.setSaku!([])
  applyTapes(v, model, design)
  applyPockets(v, model, design.pockets)
}

/**
 * Lengan, pilihan & saku desain → penampil (kosong = susunan awal). Lengan dan kerah memuat berkas, jadi hasilnya ditunggu.
 * Saku dilepas dulu supaya celah & lidah punggung tidak terhalang susunan lama, lalu dipasang persis seperti tersimpan.
 */
export async function applyShirt(v: Viewer3D, model: Model3DSpec, design: ShirtDesign) {
  const s = design.shirt ?? model.shirt!
  if (model.sleeve && v.getSleeve!() !== model.sleeve) await v.setSleeve!(model.sleeve)
  if (v.getKerah!() !== s.kerah) await v.setKerah!(s.kerah)
  if (s.tinggiKerah !== null && v.getTinggiKerah!() !== s.tinggiKerah) await v.setTinggiKerah!(s.tinggiKerah)
  if (!shirtApplied(v, model, s)) {
    v.setSaku!([])
    v.setKain!(shirtLook(s.bahan))
    v.setLidahBahu!(s.lidahBahu)
    applyTapes(v, model, design)
    v.setVentilasi!(s.ventilasi)
    v.setLidahPunggung!(s.lidahPunggung)
  }
  applyTapesAndPockets(v, model, design)
}

/** Pilihan awal penampil, supaya lengan & kerah desain ini langsung termuat (tidak memuat yang bawaan dulu). */
export function shirtStart(model: Model3DSpec, design: ShirtDesign = {}) {
  const s = design.shirt ?? model.shirt!
  const layers = design.layers ?? []
  return {
    sleeve: model.sleeve ?? model.defaultSleeve ?? 'panjang',
    kerah: s.kerah,
    tinggiKerah: s.tinggiKerah,
    kain: shirtLook(s.bahan),
    lidahBahu: s.lidahBahu,
    saku: (design.pockets ?? model.pockets!).list,
    reflective: { ...reflectiveOf(design.reflective), pieces: tapePieces(model, layers) },
    bis: { ...s.bis, pieces: tapePieces(model, layers, true) },
    ventilasi: s.ventilasi,
    lidahPunggung: s.lidahPunggung,
  }
}
