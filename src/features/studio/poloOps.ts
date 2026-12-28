// ==========================================================
// Desain kaos polo ↔ penampil 3D-nya.
// ==========================================================
import type { DesignPolo } from '@/lib/design'
import type { Model3DSpec, Viewer3D } from '@/lib/model3d'

/** Pilihan awal untuk createPolo3D(). */
export const poloStart = (model: Model3DSpec, p: DesignPolo = model.polo!) => ({
  opening: p.bukaan,
  fabric: p.bahan,
  sleeve: model.sleeve ?? 'pendek',
  cuff: p.ujung,
  pocket: p.saku,
  stripes: { Kerah: p.garis.kerah, Manset: p.garis.manset },
})

interface Lamp {
  isDirectionalLight?: boolean
  castShadow: boolean
  shadow: { bias: number; normalBias: number; camera: { near: number; far: number; updateProjectionMatrix(): void } }
}
/**
 * Bayangan lampu menempel ke bendanya. Bawaan penampil menjauhkannya 1 cm dari kain, jadi bayangan kerah terlepas:
 * tinggal bercak di ujungnya, dan sepanjang tepi kerah terang. Tidak ada bayangan yang ditambahkan ke modelnya.
 */
export function fullShadow(v: Viewer3D) {
  const { scene } = v as unknown as { scene: { traverse(fn: (o: Lamp) => void): void } }
  scene.traverse((o) => {
    if (!o.isDirectionalLight || !o.castShadow) return
    o.shadow.bias = -0.0004
    o.shadow.normalBias = 0.002
    Object.assign(o.shadow.camera, { near: 3, far: 5 })
    o.shadow.camera.updateProjectionMatrix()
  })
  v.requestRender()
}

/** Pilihan di penampil sudah sama dengan desainnya? (Selain itu perlu memuat berkas.) */
export const poloApplied = (v: Viewer3D, model: Model3DSpec, p: DesignPolo = model.polo!) =>
  v.getOpening?.() === p.bukaan && v.getFabric?.() === p.bahan && v.getCuff?.() === p.ujung && v.getPocket?.() === p.saku && v.getSleeve?.() === (model.sleeve ?? 'pendek')

/** Garis rajutan langsung berganti, tanpa memuat apa pun. */
export function applyPoloLook(v: Viewer3D, model: Model3DSpec, p: DesignPolo = model.polo!) {
  v.setStripe?.('Kerah', p.garis.kerah)
  v.setStripe?.('Manset', p.garis.manset)
}

export async function applyPolo(v: Viewer3D, model: Model3DSpec, p: DesignPolo = model.polo!) {
  applyPoloLook(v, model, p)
  // Hanya yang berbeda, diminta sekaligus: penampilnya memasang gabungan yang terakhir
  const sleeve = model.sleeve ?? 'pendek'
  await Promise.all([
    v.getOpening?.() !== p.bukaan && v.setOpening?.(p.bukaan),
    v.getFabric?.() !== p.bahan && v.setFabric?.(p.bahan),
    v.getSleeve?.() !== sleeve && v.setSleeve?.(sleeve),
    v.getCuff?.() !== p.ujung && v.setCuff?.(p.ujung),
    v.getPocket?.() !== p.saku && v.setPocket?.(p.saku),
  ])
}

/** Pilihan yang sedang terpasang, untuk mengembalikan desain bila berkasnya gagal dimuat. */
export const poloShown = (v: Viewer3D) => ({
  sleeve: v.getSleeve!(),
  polo: { bukaan: v.getOpening!(), bahan: v.getFabric!(), ujung: v.getCuff!() as DesignPolo['ujung'], saku: v.getPocket!() },
})
