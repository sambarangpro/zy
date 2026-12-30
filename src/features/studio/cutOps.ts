// ==========================================================
// Potongan warna di penampil 3D ↔ desain. Penampil yang membagi kainnya & menghitung ukurannya;
// hasilnya disalin ke desain (lihat lib/cuts.ts). Dipakai model mana pun yang punya `cuts`.
// ==========================================================
import type { CutLine, Design, DesignCuts } from '@/lib/design'
import { cutGroups } from '@/lib/cuts'
import { cm, seamInfo, SEAM_SIDES, type CutPiece, type Model3DSpec, type Viewer3D } from '@/lib/model3d'
import { isArm } from '@/lib/pockets'
import { near } from './pocketOps'

type Plan = Pick<DesignCuts, 'garis' | 'warna'>
const round1 = (v: number) => Math.round(v * 10) / 10

/** Rencana yang sama. Titik warna = tempat terlebar tiap potongan (dihitung penampil), jadi boleh bergeser sedikit dan urutannya bebas. */
export function sameCuts(a?: Plan, b?: Plan) {
  const colors = b?.warna ?? []
  return (
    near(a?.garis ?? [], b?.garis ?? []) &&
    (a?.warna ?? []).length === colors.length &&
    (a?.warna ?? []).every((p) => colors.some((q) => q.pola === p.pola && q.warna.toLowerCase() === p.warna.toLowerCase() && Math.hypot(q.x - p.x, q.y - p.y) < 0.5))
  )
}

/** Potongan warna dan hitungannya sama dengan yang tersimpan. */
export const cutsUnchanged = (now: Partial<Pick<Design, 'cuts'>>, d: Pick<Design, 'cuts'>) => sameCuts(now.cuts, d.cuts) && near(now.cuts?.hasil, d.cuts?.hasil)

/** Potongan kain yang perlu didaftar: semua bidang di pola yang bergaris potong, dan yang diberi warna sendiri. */
export function cutPieces(v: Viewer3D): CutPiece[] {
  const cut = new Set(v.getGarisPotong?.().map((g) => g.pola))
  return cut.size || v.getPotongan?.().warna.length ? v.getDaftarPotongan!().filter((r) => cut.has(r.pola) || r.warna) : []
}

/** Catatan penjahitan dari penampil, dengan nama garis yang sama dengan di menu. */
export function cutNotes(v: Viewer3D, model: Model3DSpec, garis: CutLine[]) {
  const groups = cutGroups(model, garis)
  return (v.getPeringatanPotong?.() ?? []).map((w) => {
    const g = w.jenis === 'tajam' && groups.find((r) => r.lines.some((l) => l.id === w.garis))
    return g ? `Lekukan ${g.shape ? `garis "${g.name}"` : g.name.toLowerCase()} terlalu tajam untuk dijahit rapi. Longgarkan sedikit.` : w.pesan
  })
}

/** Potongan warna yang sedang terpasang di penampil, beserta ukurannya, untuk disimpan di desain (kosong = tanpa potongan). */
export function snapshotCuts(v: Viewer3D, model: Model3DSpec): DesignCuts | undefined {
  const plan = model.cuts ? v.getPotongan?.() : undefined
  if (!plan || (!plan.garis.length && !plan.warna.length)) return undefined
  const paths = v.getGarisPotong!()
  return {
    garis: plan.garis,
    warna: plan.warna,
    hasil: {
      kain: cutPieces(v).flatMap((r) => (r.warna ? [{ nomor: r.nomor, nama: r.nama, warna: r.warna, w: round1(r.kotak.w), h: round1(r.kotak.h) }] : [])),
      garis: cutGroups(model, plan.garis).map((g) => ({
        nama: g.name,
        panjangCm: round1(paths.filter((p) => g.lines.some((l) => l.id === p.id)).reduce((n, p) => n + p.panjangCm, 0)),
        bis: g.lines.find((l) => l.bis)?.bis ?? null,
      })),
      catatan: [...new Set(cutNotes(v, model, plan.garis))],
    },
  }
}

/** Desain → penampil. Garis jahitan lebih dulu: ia ikut membagi kain, jadi menentukan potongan mana yang berwarna. */
export function applyCuts(v: Viewer3D, model: Model3DSpec, { cuts, seams }: Partial<Pick<Design, 'cuts' | 'seams'>>) {
  if (!model.cuts || !v.setPotongan || sameCuts(v.getPotongan!(), cuts)) return
  for (const side of SEAM_SIDES) {
    const info = seamInfo(model, side)
    if (info && !info.tetap) v.setSeam?.(side, { on: seams?.[side]?.on ?? info.aktif_bawaan, heightCm: seams?.[side]?.heightCm ?? info.turun_cm.bawaan })
  }
  v.setPotongan(cuts ? { garis: cuts.garis, warna: cuts.warna } : null)
}

/**
 * Garis jahitan & ujung bawah diganti lewat menu lain, padahal ikut membagi dan mengukur potongannya: hasil barunya untuk
 * disalin ke desain. Kosong = tidak ada yang berubah, atau penampilnya masih memasang rencana yang lain.
 */
export function refreshedCuts(v: Viewer3D, model: Model3DSpec, cuts: DesignCuts): DesignCuts | undefined {
  const now = snapshotCuts(v, model)
  return now && near(now.garis, cuts.garis) && !(sameCuts(now, cuts) && near(now.hasil, cuts.hasil)) ? now : undefined
}

/** Kalimat pendek satu baris garis: "3 garis, berbis, 120 cm". */
export const cutGroupHint = (lines: CutLine[], lengthCm: number) =>
  lengthCm > 0
    ? [lines.length > 1 ? `${lines.length} garis` : lines[0]?.tertutup && 'bentuk tertutup', !lines[0]?.bentuk && lines[0]?.cermin && 'kiri & kanan', lines.some((l) => l.bis) && 'berbis', cm(lengthCm)].filter(Boolean).join(', ')
    : `Di luar kainnya${lines.every((l) => isArm(l.pola)) ? ' untuk lengan ini' : ''}`
