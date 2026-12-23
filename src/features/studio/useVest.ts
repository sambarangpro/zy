// ==========================================================
// Mengubah pilihan rompi dari menu Studio. Tiap perubahan dijalankan di penampil 3D dulu (dialah yang
// menggeser saku & pita supaya tidak bertabrakan), lalu hasilnya disalin ke desain sebagai satu langkah Urungkan.
// ==========================================================
import { useEffect, useRef, useState } from 'react'
import type { ViewSide } from '@/types'
import type { Design, DesignLayer, DesignVest, HoodState, TapeCloth, VestTape } from '@/lib/design'
import type { ItemId, Model3DSpec, TapePatch, VentPatch, Viewer3D } from '@/lib/model3d'
import { fabricOf, vestInfo, vestOf } from '@/lib/vest'
import { snapshotPockets } from './pocketOps'
import { coveredBy, finishVest, isTapeId, snapshotVest, startVest, type VestStart } from './vestOps'
import type { useHistory } from './useHistory'

/** Yang terjadi pada bagian lain sesudah satu perubahan. */
interface Outcome {
  v: Viewer3D
  /** false = penampil menolak (tidak muat). */
  ok: boolean
  pocketsMoved: boolean
  fitted: boolean
  layers: DesignLayer[]
}
interface ChangeOptions {
  /** Penggeser / seretan yang belum dilepas: belum dicatat di Urungkan. */
  live?: boolean
  /** Berkas model perlu dimuat, mis. "kerah": menu dikunci dan kanvas memberi kabar. */
  loading?: string
  /** Kabar untuk pengguna; kosong = tidak ada. */
  note?: (o: Outcome) => string
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
const lines = (...t: (string | false)[]) => t.filter(Boolean).join(' ')
const FITTED = 'Logo digeser atau dikecilkan supaya tetap terlihat utuh.'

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
  const [loading, setLoading] = useState<string | null>(null)
  const start = useRef<VestStart | null>(null)
  const turn = useRef(0)
  /** Perubahan penggeser terakhir yang masih ditunggu (tinggi kerah memuat berkas). */
  const pending = useRef<Promise<void> | null>(null)
  const current = useRef(viewer)
  useEffect(() => {
    current.current = viewer
  }, [viewer])
  const ready = !!viewer && !loading && !syncing

  const change = async (run: (v: Viewer3D) => unknown, { live = false, loading: label, note }: ChangeOptions = {}) => {
    if (!viewer || !model?.vest || !ready) return
    const v = viewer
    const from = (live && start.current) || startVest(v, model, design.layers)
    start.current = live ? from : null
    const mine = ++turn.current
    if (label) setLoading(label)
    let result: unknown
    let failed = false
    try {
      result = run(v)
      if (result instanceof Promise) result = await result
    } catch {
      failed = true
    }
    if (label) setLoading(null)
    // Penampilnya sudah diganti, atau pilihan yang lebih baru sedang dikerjakan
    if (current.current !== v || mine !== turn.current) return
    const { moved, fitted, pocketsMoved } = finishVest(v, model, from, design.layers)
    const next = snapshotVest(v)
    const pockets = snapshotPockets(v, model)
    const apply = (prev: Design): Design => ({
      ...prev,
      vest: next,
      pockets,
      layers: moved.size ? prev.layers.map((l) => (moved.has(l.id) ? ({ ...l, ...moved.get(l.id) } as DesignLayer) : l)) : prev.layers,
    })
    if (live) history.preview(apply)
    else if (!same(next, vestOf(model, design.vest)) || moved.size) history.update(apply)
    if (failed) onNote('Model pilihan itu gagal dimuat. Periksa sambungan internet, lalu coba lagi.')
    else onNote(note?.({ v, ok: result !== false && result !== null, pocketsMoved, fitted, layers: apply(design).layers }) ?? '')
  }
  const slide = (run: (v: Viewer3D) => unknown, note?: ChangeOptions['note']) => {
    const job = change(run, { live: true, note }).finally(() => {
      if (pending.current === job) pending.current = null
    })
    pending.current = job
  }
  /** Penggeser dilepas: dicatat sebagai satu langkah, sesudah perubahan terakhirnya selesai dimuat. */
  const commit = () => {
    const done = () => {
      start.current = null
      history.commit()
    }
    if (pending.current) pending.current.then(done)
    else done()
  }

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
  const setVent = (p: VentPatch, live = false) => {
    if (!live) onFace('back')
    const run = (v: Viewer3D) => v.setVentilasi?.(p)
    const note = ({ v, ok, pocketsMoved }: Outcome) => {
      if (!ok) return 'Tidak muat: tempatnya terisi saku punggung. Geser atau hapus sakunya dulu.'
      const pushed = v.getVentilasi!()
      return lines(
        pocketsMoved && 'Saku punggung digeser supaya tidak menutup celah.',
        v.getPita!().some((t) => Math.abs(v.ukuranPita!(t.id)?.geser ?? 0) > 0.3) && 'Pita yang kena celah digeser sedikit supaya bukaannya tidak tertutup.',
        pushed.jenis === 'tegak' && pushed.masuk > 0.05 && `Celah tegak di punggung digeser ${pushed.masuk.toLocaleString('id-ID')} cm ke dalam, memberi tempat pita di tepi.`,
      )
    }
    if (live) slide(run, note)
    else change(run, { note })
  }

  // ---------- Reflektif di tepi, bis & pita ----------
  const setEdges = (p: { jenis?: 'tanpa' | 'reflektif'; letak?: Partial<DesignVest['bis']['letak']>; lebarCm?: number }, live = false) => {
    const run = (v: Viewer3D) => v.setBis?.({ ...p, ...(live ? { tunda: true } : {}) })
    const note = ({ v, pocketsMoved }: Outcome) =>
      lines(
        pocketsMoved && 'Saku digeser atau dipersempit sedikit supaya tidak menimpa reflektif di tepi.',
        v.getPita!().some((t) => (v.ukuranPita!(t.id)?.naik ?? 0) > 0.05) && 'Pita di dekat ujung bawah dinaikkan sedikit supaya tidak menimpa reflektif.',
      )
    if (live) slide(run, note)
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
      return (id = v.tambahPita?.({ bahan: t.bahan, arah, lebarCm: t.lebarCm, sisi: t.sisi, warna: t.warna, tepi: t.tepi }) ?? null)
    })
    if (id) onSelect(id)
  }

  /** Geser pita atau celah ventilasi langsung di rompi. */
  const drag = (id: string, to: { pola: string; x: number; y: number }) => slide((v) => v.geserSaku?.(id, to) ?? true)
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
