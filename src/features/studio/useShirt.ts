// ==========================================================
// Pilihan PDH di menu Studio (lengan, bahan, kerah, lidah bahu, ventilasi, lidah punggung, bis kain):
// apa yang dijalankan di penampil 3D, dan kabar sesudahnya. Cara mencatatnya ke desain ada di useViewerChange.
// ==========================================================
import type { ViewSide } from '@/types'
import { isPiece, type BackFlap, type ClothBis, type Design, type DesignLayer } from '@/lib/design'
import { cm, modelVariant, type ItemId, type Model3DSpec, type SleeveId, type Viewer3D } from '@/lib/model3d'
import { shirtLook, shirtOf } from '@/lib/shirt'
import { near } from './pocketOps'
import { snapshotModel } from './shirtOps'
import type { finishVest } from './vestOps'
import type { useHistory } from './useHistory'
import { useViewerChange, type Outcome } from './useViewerChange'

const unchanged = (now: Partial<Design>, d: Design) => near(now, { shirt: d.shirt, pockets: d.pockets })

export function useShirt({
  viewer,
  model,
  base,
  design,
  history,
  syncing,
  onFace,
  onNote,
  onSelect,
}: {
  viewer: Viewer3D | null
  model: Model3DSpec | undefined
  /** Model sebelum lengannya dipilih (berisi semua lengan). */
  base: Model3DSpec | undefined
  design: Design
  history: ReturnType<typeof useHistory<Design>>
  /** Penampil sedang menyusul desain (Urungkan / Ulangi). */
  syncing: boolean
  onFace: (side: ViewSide) => void
  onNote: (text: string) => void
  onSelect: (id: ItemId | null) => void
}) {
  const shirt = shirtOf(model, design.shirt)
  const { ready, loading, change, slide, commit, setVent, drag } = useViewerChange({ viewer, model: model?.shirt && model, design, history, syncing, read: snapshotModel, unchanged, onFace, onNote })

  // ---------- Lengan, bahan, kerah, lidah bahu ----------
  const setSleeve = (id: SleeveId) => {
    if (!base || id === model?.sleeve) return
    change((v) => v.setSleeve?.(id), {
      loading: 'lengan',
      to: modelVariant(base, id),
      also: () => ({ sleeve: id }),
      note: ({ pocketsMoved }) => (pocketsMoved && design.pockets ? 'Letak saku disesuaikan dengan lengan ini.' : ''),
    })
  }
  /** Bahan dari daftar harga; tampilan kainnya di 3D mengikuti (ripstop berkotak kecil). */
  const setFabric = (id: string) => change((v) => (v.setKain?.(shirtLook(id)), true), { also: (prev) => ({ shirt: { ...(prev.shirt ?? model!.shirt!), bahan: id } }) })
  const setCollar = (id: string) => {
    if (shirt?.kerah === id) return
    onFace('front')
    change((v) => v.setKerah?.(id), { loading: 'kerah', note: ({ pocketsMoved }) => (pocketsMoved ? 'Letak saku disesuaikan dengan kerah ini.' : '') })
  }
  const setCollarHeight = (cm: number) => slide((v) => v.setTinggiKerah?.(cm).then(() => true))
  const setEpaulettes = (on: boolean) => {
    onFace('front')
    change((v) => (v.setLidahBahu?.(on), true))
  }

  // ---------- Lidah punggung ----------
  const setBackFlap = (p: Partial<BackFlap>, live = false) => {
    if (!live) onFace('back')
    const run = (v: Viewer3D) => v.setLidahPunggung?.(p)
    const note = ({ v, ok }: Outcome) => {
      if (!ok) return 'Tidak muat di punggung ini. Geser atau hapus saku punggungnya dulu.'
      const at = v.getLidahPunggung!()
      return at.sisi !== 'tanpa' && at.geser > 0.3 ? `Digeser ${cm(at.geser)} supaya muat di antara tepi kain, ventilasi, dan saku.` : ''
    }
    if (live) slide(run, { note })
    else change(run, { note })
  }

  // ---------- Bis kain ----------
  const setClothBis = (p: Partial<ClothBis>, live = false) => {
    const run = (v: Viewer3D) => (v.setBis?.(p), true)
    const also = (prev: Design) => ({ layers: p.widthCm ? prev.layers.map((l) => (isPiece(l, true) ? { ...l, stackCm: p.widthCm! } : l)) : prev.layers })
    const note = ({ pocketsMoved }: Outcome) => (pocketsMoved ? 'Saku punggung digeser karena celah ventilasinya memberi tempat bis.' : '')
    if (live) slide(run, { also, note })
    else change(run, { also, note })
  }

  /**
   * Dipanggil kanvas sesudah pita & potongannya dipasang: pita bisa menggeser celah ventilasi, dan celah menggeser
   * saku punggung. Hasilnya melengkapi langkah yang sama, jadi sekali Urungkan mengembalikan semuanya.
   */
  const settle = (v: Viewer3D, { moved, pocketsMoved }: ReturnType<typeof finishVest>) => {
    if (!model?.shirt) return
    history.amend((prev) => {
      const now = snapshotModel(v, model, prev)
      if (unchanged(now, prev)) return prev
      return { ...prev, ...now, layers: pocketsMoved ? prev.layers.map((l) => (moved.has(l.id) ? ({ ...l, ...moved.get(l.id) } as DesignLayer) : l)) : prev.layers }
    })
  }

  const remove = (id: string) => {
    change((v) => v.hapusSaku?.(id))
    onSelect(null)
  }

  return { shirt, ready, loading, commit, setSleeve, setFabric, setCollar, setCollarHeight, setEpaulettes, setVent, setBackFlap, setClothBis, settle, drag, remove }
}
export type ShirtActions = ReturnType<typeof useShirt>
