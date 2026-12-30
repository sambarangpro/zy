// ==========================================================
// Pilihan rompi di menu Studio: apa yang dijalankan di penampil 3D, dan kabar sesudahnya.
// Cara mencatatnya ke desain (Urungkan, logo yang ikut saku, …) ada di useViewerChange.
// ==========================================================
import type { ViewSide } from '@/types'
import type { Design, DesignVest, HoodState, TapeCloth, VestTape } from '@/lib/design'
import type { ItemId, Model3DSpec, TapePatch, Viewer3D } from '@/lib/model3d'
import { fabricOf, vestInfo, vestOf } from '@/lib/vest'
import { cutsUnchanged } from './cutOps'
import { coveredBy, isTapeId, snapshotVestDesign } from './vestOps'
import type { useHistory } from './useHistory'
import { FITTED, lines, same, useViewerChange, type Outcome } from './useViewerChange'

export function useVest({
  viewer,
  model,
  design,
  history,
  syncing,
  onFace,
  onNote,
  onSelect,
}: {
  viewer: Viewer3D | null
  model: Model3DSpec | undefined
  design: Design
  history: ReturnType<typeof useHistory<Design>>
  /** Penampil sedang menyusul desain (Urungkan / Ulangi). */
  syncing: boolean
  onFace: (side: ViewSide) => void
  onNote: (text: string) => void
  onSelect: (id: ItemId | null) => void
}) {
  const vest = vestOf(model, design.vest)
  const { ready, loading, change, slide, commit, setVent, drag } = useViewerChange({
    viewer,
    model: model?.vest && model,
    design,
    history,
    syncing,
    read: snapshotVestDesign,
    unchanged: (now, d) => same(now.vest, vest) && cutsUnchanged(now, d),
    onFace,
    onNote,
  })

  // ---------- Kain, kerah, tengah depan ----------
  const setFabric = (id: string) => change((v) => v.setKain?.(id))
  const setCollar = (id: string) => {
    if (vest?.kerah === id) return
    onFace('front')
    change((v) => v.setKerah?.(id), {
      loading: 'kerah',
      note: ({ pocketsMoved, fitted }) => lines(pocketsMoved && 'Letak saku disesuaikan dengan bentuk leher ini.', fitted && FITTED),
    })
  }
  const setCollarHeight = (cm: number) => slide((v) => v.setTinggiKerah?.(cm).then(() => true))
  const setFront = (p: Partial<DesignVest['depan']>) => {
    onFace('front')
    change((v) => v.setDepan?.(p), {
      note: ({ pocketsMoved, fitted }) => lines(pocketsMoved && 'Saku di dekat garis tengah digeser sedikit supaya tidak tertutup kainnya.', fitted && FITTED),
    })
  }

  // ---------- Kupluk, lidah bahu, belahan, ventilasi ----------
  const setHood = (state: HoodState | null) => {
    onFace(state === 'dipakai' ? 'front' : 'back')
    change((v) => v.setKupluk?.(state && { keadaan: state }).then(() => true), {
      loading: 'kupluk',
      note: ({ v, pocketsMoved, layers }) =>
        lines(
          pocketsMoved && (state ? 'Saku di punggung digeser sedikit supaya tidak menimpa ritsleting kupluk.' : 'Saku punggung kembali ke tempatnya semula.'),
          state === 'punggung' && coveredBy(v, model!, layers, 'kupluk') && 'Logo di punggung atas tertutup kupluk. Geser ke bawah supaya terlihat.',
        ),
    })
  }
  const setEpaulettes = (on: boolean) => change((v) => (v.setLidahBahu?.(on), true))
  const setSlit = (on: boolean) => {
    onFace('back')
    change((v) => v.setBelahan?.(on) === on, {
      note: ({ v, ok, pocketsMoved, layers }) =>
        !ok
          ? 'Tidak muat: tempatnya terisi saku punggung. Geser atau hapus sakunya dulu.'
          : lines(
              pocketsMoved && (on ? 'Saku punggung digeser supaya tidak menutup belahan.' : 'Saku punggung kembali ke tempatnya semula.'),
              on && coveredBy(v, model!, layers, 'belahan') && 'Logo di bawah punggung terpotong belahan. Geser ke atas supaya utuh.',
            ),
    })
  }

  // ---------- Reflektif di tepi, bis & pita ----------
  const setEdges = (p: { jenis?: 'tanpa' | 'reflektif'; letak?: Partial<DesignVest['bis']['letak']>; lebarCm?: number }, live = false) => {
    const run = (v: Viewer3D) => v.setBis?.({ ...p, ...(live ? { tunda: true } : {}) })
    const note = ({ v, pocketsMoved }: Outcome) =>
      lines(
        pocketsMoved && 'Saku digeser atau dipersempit sedikit supaya tidak menimpa reflektif di tepi.',
        v.getPita!().some((t) => (v.ukuranPita!(t.id)?.naik ?? 0) > 0.05) && 'Pita di dekat ujung bawah dinaikkan sedikit supaya tidak menimpa reflektif.',
      )
    if (live) slide(run, { note })
    else change(run, { note })
  }
  const faceTape = (t: Pick<VestTape, 'sisi'>) => t.sisi !== 'keduanya' && onFace(t.sisi === 'depan' ? 'front' : 'back')
  const addTape = (bahan: TapeCloth) => {
    let id: string | null = null
    // Warna pita sejenis yang terakhir dipakai diteruskan
    const last = vest?.pita.findLast((t) => (t.bahan === 'kain') === (bahan === 'kain'))
    change((v) => (id = v.tambahPita?.({ bahan, ...(last && bahan !== 'reflektif' ? { warna: last.warna } : {}) }) ?? null), {
      note: ({ ok }) => (ok ? '' : `Paling banyak ${model ? vestInfo(model).pita.maks : 8} bis & pita. Hapus salah satu dulu.`),
    })
    if (id) onSelect(id)
  }
  const patchTape = (id: string, p: TapePatch, live = false) => {
    if (p.sisi) faceTape({ sisi: p.sisi })
    const run = (v: Viewer3D) => v.ubahPita?.(id, p)
    if (live) slide(run)
    else change(run)
  }
  /** Mendatar ↔ tegak: pitanya dipasang ulang di tempat bawaan arah itu. */
  const turnTape = (t: VestTape, arah: VestTape['arah']) => {
    let id: string | null = null
    change((v) => {
      v.hapusPita?.(t.id)
      return (id = v.tambahPita?.({ bahan: t.bahan, arah, lebarCm: t.lebarCm, sisi: t.sisi, warna: t.warna, warna2: t.warna2, sambungan: t.sambungan, tepi: t.tepi }) ?? null)
    })
    if (id) onSelect(id)
  }

  const remove = (id: string) => {
    change((v) => v.hapusSaku?.(id))
    onSelect(null)
  }

  return {
    vest,
    tape: (id: ItemId | null) => (isTapeId(id) ? (vest?.pita.find((t) => t.id === id) ?? null) : null),
    fabric: model && vest ? fabricOf(model, vest) : null,
    ready,
    loading,
    commit,
    setFabric,
    setCollar,
    setCollarHeight,
    setFront,
    setHood,
    setEpaulettes,
    setSlit,
    setVent,
    setEdges,
    faceTape,
    addTape,
    patchTape,
    turnTape,
    drag,
    remove,
    sizeOf: (id: string) => viewer?.ukuranPita?.(id) ?? null,
  }
}
export type VestActions = ReturnType<typeof useVest>
