// ==========================================================
// Desain jaket ↔ penampil 3D-nya.
// ==========================================================
import type { Design, DesignJaket } from '@/lib/design'
import type { Model3DSpec, Viewer3D } from '@/lib/model3d'
import { applyPockets } from './pocketOps'

type JaketDesign = Partial<Pick<Design, 'jaket' | 'pockets'>>

/** Pilihan awal untuk createJaket3D(): kerah, kupluk & saku desain ini langsung termuat. */
export const jaketStart = (model: Model3DSpec, { jaket, pockets }: JaketDesign = {}) => ({ pilihan: jaket ?? model.jaket!, saku: (pockets ?? model.pockets!).list })

/** Pilihan di penampil sudah sama dengan desainnya? (Selain itu perlu memuat berkas.) */
export const jaketApplied = (v: Viewer3D, model: Model3DSpec, j: DesignJaket = model.jaket!) => {
  const now = v.getPilihan!()
  return (Object.keys(j) as (keyof DesignJaket)[]).every((k) => now[k] === j[k])
}

/** Pilihan & saku desain → penampil (kosong = susunan awal). */
export async function applyJaket(v: Viewer3D, model: Model3DSpec, { jaket = model.jaket!, pockets }: JaketDesign) {
  if (!jaketApplied(v, model, jaket)) await v.setPilihan!(jaket)
  await applyPockets(v, model, pockets)
}

/** Pilihan yang sedang terpasang, untuk mengembalikan desain bila berkasnya gagal dimuat. */
export const jaketShown = (v: Viewer3D) => ({ sleeve: undefined, jaket: v.getPilihan!() })
