// ==========================================================
// Desain sweater ↔ penampil 3D-nya.
// ==========================================================
import type { DesignSweater } from '@/lib/design'
import type { Model3DSpec, Viewer3D } from '@/lib/model3d'

/** Fungsi pilihannya bernama sama dengan milik jaket & hoodie, isinya berbeda. */
type SweaterViewer = { getPilihan(): DesignSweater; setPilihan(p: Partial<DesignSweater>): Promise<DesignSweater> }
const own = (v: Viewer3D) => v as unknown as SweaterViewer

/** Pilihan di penampil sudah sama dengan desainnya? (Selain itu perlu memuat berkas.) */
export const sweaterApplied = (v: Viewer3D, model: Model3DSpec, s: DesignSweater = model.sweater!) => own(v).getPilihan().saku === s.saku

/** Pilihan desain → penampil (kosong = bawaan). */
export async function applySweater(v: Viewer3D, model: Model3DSpec, s: DesignSweater = model.sweater!) {
  if (!sweaterApplied(v, model, s)) await own(v).setPilihan(s)
}

/** Pilihan yang sedang terpasang, untuk mengembalikan desain bila berkasnya gagal dimuat. */
export const sweaterShown = (v: Viewer3D) => ({ sleeve: undefined, sweater: own(v).getPilihan() })
