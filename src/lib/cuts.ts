// ==========================================================
// Potongan warna: badan (& lengan) dibagi garis potong, tiap bidang di antaranya satu potongan kain dengan
// warna sendiri. Bentuk siap pakainya dibaca dari data model, ukurannya dari desain (Design.cuts.hasil),
// jadi halaman pesanan & harga tidak perlu memuat modul 3D.
// Tidak terikat satu produk: model lain cukup diberi `cuts: true` bila penampil & datanya mendukung.
// Memotong & mewarnainya di penampil ada di features/studio/cutOps.ts.
// ==========================================================
import type { CutLine, CutPiping, DesignCuts } from '@/lib/design'
import { cm, type Model3DSpec, type Pola } from '@/lib/model3d'
import { isArm } from '@/lib/pockets'

/** Bagian data model yang dipakai menu Potong (info.potongan). */
export interface CutInfo {
  maks_garis: number
  /** Pola yang bisa dipotong. */
  pola: Pola[]
  bentuk: { id: string; nama: string; gambar: string }[]
}
export const cutInfo = (model: Model3DSpec) => model.info.potongan as CutInfo
/** Ada lengan yang ikut dipotong (rompi tidak). */
export const cutSleeves = (model: Model3DSpec) => cutInfo(model).pola.some(isArm)
/** Garisnya bisa diberi bis. Bis rompi dipasang sendiri lewat menu Pita. */
export const cutPiping = (model: Model3DSpec) => !model.vest

/** Satu baris di daftar garis: satu bentuk siap pakai (bisa beberapa garis), atau satu garis yang digambar sendiri. */
export interface CutGroup {
  /** Bentuk siap pakainya; null = digambar sendiri. */
  shape: string | null
  name: string
  lines: CutLine[]
}
export function cutGroups(model: Model3DSpec, lines: CutLine[]): CutGroup[] {
  const out: CutGroup[] = []
  let own = 0
  for (const l of lines) {
    const hit = l.bentuk && out.find((g) => g.shape === l.bentuk)
    if (hit) hit.lines.push(l)
    else if (l.bentuk) out.push({ shape: l.bentuk, name: cutInfo(model).bentuk.find((b) => b.id === l.bentuk)?.nama ?? 'Bentuk', lines: [l] })
    else out.push({ shape: null, name: `Garis ${++own}`, lines: [l] })
  }
  return out
}

/** Potongan warna desain ini; null = tanpa. */
export const cutsOf = (model: Model3DSpec | undefined, saved?: DesignCuts): DesignCuts | null => (model?.cuts && saved && (saved.garis.length || saved.warna.length) ? saved : null)

/** Garis yang benar-benar memotong kainnya; garis di ujung lengan panjang, misalnya, tidak ada lagi di lengan pendek. */
export const visibleCuts = (c: DesignCuts) => c.hasil.garis.filter((g) => g.panjangCm > 0)

/** Kain potongan yang berwarna sendiri, untuk daftar warna & hitungan warna kain. */
export const cutFabricColors = (model: Model3DSpec | undefined, saved?: DesignCuts) =>
  (cutsOf(model, saved)?.hasil.kain ?? []).map((k) => ({ label: `Potongan ${k.nomor} (${k.nama.toLowerCase()})`, hex: k.warna }))

// ---------- Kalimat untuk pesanan ----------
/** Dua warna yang disambung miring: "#A dan #B, sambungan …, miring 45° seperti "/"". */
export const twoColors = (a: string, b: string, at: string, tilt: number) =>
  `${a.toUpperCase()} dan ${b.toUpperCase()}, ${at}, ${tilt ? `miring ${Math.abs(tilt)}° seperti "${tilt > 0 ? '/' : '\\'}"` : 'tegak'}`

/** Bis kain di sepanjang garis potong. */
export const pipingText = (b: CutPiping) => `bis ${cm(b.lebarCm)} ${b.warna2 ? twoColors(b.warna, b.warna2, `sambungan di ${Math.round(b.letak)}% panjang garisnya`, b.miring) : b.warna.toUpperCase()}`

/** Potongan warna untuk ringkasan, WhatsApp & lembar produksi. Isinya sama dengan teksPotongWarna() di demo paket. */
export function cutTexts(model: Model3DSpec | undefined, saved?: DesignCuts): string[] {
  const c = cutsOf(model, saved)
  if (!c) return []
  const { kain } = c.hasil
  const garis = visibleCuts(c)
  return [
    garis.length > 0 && `Garis potong: ${garis.map((g) => `${g.nama} (${cm(g.panjangCm)}${g.bis ? `, ${pipingText(g.bis)}` : ''})`).join('; ')}`,
    kain.length
      ? `Potongan berwarna sendiri (${kain.length}): ${kain.map((k) => `no. ${k.nomor} ${k.nama.toLowerCase()} ${k.warna.toUpperCase()}, ${cm(k.w).replace(' cm', '')} × ${cm(k.h)}`).join('; ')}`
      : 'Potongannya belum diberi warna',
  ].filter((t): t is string => !!t)
}
