// ==========================================================
// Desain hoodie ↔ penampil 3D-nya.
// ==========================================================
import type { DesignHoodie } from '@/lib/design'
import type { Model3DSpec, Viewer3D } from '@/lib/model3d'

/** Fungsi pilihannya bernama sama dengan milik jaket, isinya berbeda. */
type HoodieViewer = { getPilihan(): DesignHoodie; setPilihan(p: Partial<DesignHoodie>): Promise<DesignHoodie> }
const own = (v: Viewer3D) => v as unknown as HoodieViewer

/** Pilihan di penampil sudah sama dengan desainnya? (Selain itu perlu memuat berkas.) */
export const hoodieApplied = (v: Viewer3D, model: Model3DSpec, h: DesignHoodie = model.hoodie!) => {
  const now = own(v).getPilihan()
  return now.model === h.model && now.kupluk === h.kupluk
}

/** Pilihan desain → penampil (kosong = bawaan). */
export async function applyHoodie(v: Viewer3D, model: Model3DSpec, h: DesignHoodie = model.hoodie!) {
  if (!hoodieApplied(v, model, h)) await own(v).setPilihan(h)
}

/** Pilihan yang sedang terpasang, untuk mengembalikan desain bila berkasnya gagal dimuat. */
export const hoodieShown = (v: Viewer3D) => ({ sleeve: undefined, hoodie: own(v).getPilihan() })
