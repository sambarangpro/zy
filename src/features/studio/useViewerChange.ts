// ==========================================================
// Mengubah pilihan model (rompi, PDH, kemeja) dari menu Studio. Tiap perubahan dijalankan di penampil 3D dulu
// (dialah yang menggeser saku, celah & pita supaya tidak bertabrakan), lalu hasilnya disalin ke desain
// sebagai satu langkah Urungkan. Dipakai useVest dan useShirt.
// ==========================================================
import { useEffect, useRef, useState } from 'react'
import type { ViewSide } from '@/types'
import type { Design, DesignLayer } from '@/lib/design'
import { remapLayers, type Model3DSpec, type VentPatch, type Viewer3D } from '@/lib/model3d'
import { finishVest, startVest, type VestStart } from './vestOps'
import type { useHistory } from './useHistory'

/** Yang terjadi pada bagian lain sesudah satu perubahan. */
export interface Outcome {
  v: Viewer3D
  /** false = penampil menolak (tidak muat). */
  ok: boolean
  pocketsMoved: boolean
  fitted: boolean
  layers: DesignLayer[]
}
export interface ChangeOptions {
  /** Penggeser / seretan yang belum dilepas: belum dicatat di Urungkan. */
  live?: boolean
  /** Berkas model perlu dimuat, mis. "kerah": menu dikunci dan kanvas memberi kabar. */
  loading?: string
  /** Kabar untuk pengguna; kosong = tidak ada. */
  note?: (o: Outcome) => string
  /** Lengan diganti: model lengan yang baru; gambar di luar saku dipindah dengan aturan ganti lengan. */
  to?: Model3DSpec
  /** Perubahan desain lain yang masuk langkah yang sama (mis. bahan yang dipilih). */
  also?: (prev: Design) => Partial<Design>
}

/** Beberapa kalimat jadi satu kabar. */
export const lines = (...t: (string | false)[]) => t.filter(Boolean).join(' ')
export const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
export const FITTED = 'Logo digeser atau dikecilkan supaya tetap terlihat utuh.'

/** Kabar sesudah ventilasi punggung diubah. */
function ventNote({ v, ok, pocketsMoved }: Outcome) {
  if (!ok) return 'Tidak muat: tempatnya terisi saku punggung. Geser atau hapus sakunya dulu.'
  return lines(
    pocketsMoved && 'Saku punggung digeser supaya tidak menutup celah.',
    !!v.getPita?.().some((t) => Math.abs(v.ukuranPita!(t.id)?.geser ?? 0) > 0.3) && 'Pita yang kena celah digeser sedikit supaya bukaannya tidak tertutup.',
  )
}

export function useViewerChange({
  viewer,
  model,
  design,
  history,
  syncing,
  read,
  unchanged,
  onFace,
  onNote,
}: {
  viewer: Viewer3D | null
  /** Kosong = produk ini tidak punya pilihan itu (hook menganggur). */
  model: Model3DSpec | undefined
  design: Design
  history: ReturnType<typeof useHistory<Design>>
  /** Penampil sedang menyusul desain (Urungkan / Ulangi). */
  syncing: boolean
  /** Pilihan yang sedang terpasang di penampil, siap digabung ke desain. */
  read: (v: Viewer3D, model: Model3DSpec, prev: Design) => Partial<Design>
  /** Hasil `read` sama dengan yang sudah tersimpan: tidak dicatat sebagai langkah baru. */
  unchanged: (now: Partial<Design>, design: Design) => boolean
  onFace: (side: ViewSide) => void
  onNote: (text: string) => void
}) {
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

  const change = async (run: (v: Viewer3D) => unknown, { live = false, loading: label, note, to, also }: ChangeOptions = {}) => {
    if (!viewer || !model || !ready) return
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
    // Penampilnya sudah diganti, pilihan yang lebih baru sedang dikerjakan, atau lengannya batal diganti
    if (current.current !== v || mine !== turn.current || (to && result === false)) return
    const next = failed ? undefined : to
    const layersOf = (d: Design) => (next ? remapLayers(model, next, d.layers) : d.layers)
    const { moved, fitted, pocketsMoved } = finishVest(v, next ?? model, from, layersOf(design))
    const extra = (prev: Design) => ({ ...prev, ...(failed ? {} : also?.(prev)) })
    const now = read(v, next ?? model, extra(design))
    const apply = (prev: Design): Design => {
      const base = extra(prev)
      const layers = layersOf(base)
      return { ...base, ...now, layers: moved.size ? layers.map((l) => (moved.has(l.id) ? ({ ...l, ...moved.get(l.id) } as DesignLayer) : l)) : layers }
    }
    if (live) history.preview(apply)
    else if (next || pocketsMoved || fitted || !unchanged(now, design)) history.update(apply)
    if (failed) onNote('Model pilihan itu gagal dimuat. Periksa sambungan internet, lalu coba lagi.')
    else onNote(note?.({ v, ok: result !== false && result !== null, pocketsMoved, fitted, layers: apply(design).layers }) ?? '')
  }
  const slide = (run: (v: Viewer3D) => unknown, options: Omit<ChangeOptions, 'live'> = {}) => {
    const job = change(run, { ...options, live: true }).finally(() => {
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

  // ---------- Sama untuk rompi, PDH & kemeja ----------
  const setVent = (p: VentPatch, live = false) => {
    if (!live) onFace('back')
    const run = (v: Viewer3D) => v.setVentilasi?.(p)
    if (live) slide(run, { note: ventNote })
    else change(run, { note: ventNote })
  }
  /** Geser pita, celah ventilasi, atau lidah punggung langsung di bajunya. */
  const drag = (id: string, to: { pola: string; x: number; y: number; cermin?: boolean }) => slide((v) => v.geserSaku?.(id, to) ?? true)

  return { ready, loading, change, slide, commit, setVent, drag }
}
