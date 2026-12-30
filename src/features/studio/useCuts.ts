// ==========================================================
// Menu Potong di Studio: garis potong yang digambar langsung di bajunya atau diambil dari bentuk siap pakai, lalu warna
// tiap potongan kainnya. Penampil 3D yang membagi kainnya; hasilnya dicatat ke desain lewat useViewerChange.
// Tidak terikat satu produk: dipakai model mana pun yang punya `cuts`.
// ==========================================================
import { useCallback, useEffect, useRef, useState } from 'react'
import type { ViewSide } from '@/types'
import type { CutLine, CutPiping, Design } from '@/lib/design'
import { cutGroups, cutInfo, cutSleeves, type CutGroup } from '@/lib/cuts'
import { POLA_SIDE, seamSideOf, type CutPiece, type CutTool, type CutToolOptions, type Model3DSpec, type SeamSide, type Viewer3D } from '@/lib/model3d'
import { cutNotes, cutPieces, cutsUnchanged, snapshotCuts } from './cutOps'
import type { useHistory } from './useHistory'
import { useViewerChange } from './useViewerChange'

export const TOOL_HINT: Record<CutTool, string> = {
  gambar: 'Tarik garis di bajunya dari tepi ke tepi. Untuk memutar bajunya, seret di luar bajunya atau pakai dua jari.',
  geser: 'Seret garis atau titiknya. Ketuk titik dua kali untuk menghapusnya.',
  warnai: 'Pilih warna, lalu ketuk potongan kain yang mau diwarnai.',
}
const FULL = (max: number) => `Sudah ${max} garis. Hapus salah satu dulu.`
const FAILED = {
  pendek: () => 'Garisnya terlalu pendek. Tarik lebih panjang, dari tepi ke tepi.',
  luar: (model: Model3DSpec) => (cutSleeves(model) ? 'Mulai di kain badan atau lengan. Kerah dan manset diwarnai di menu Warna.' : 'Mulai di kain badan. Kerah, lidah bahu, dan kupluk diwarnai di menu Warna.'),
}

const read = (v: Viewer3D, model: Model3DSpec) => ({ cuts: snapshotCuts(v, model) })
/** Garis buatan sendiri dihapus satu per satu, bentuk siap pakai sekaligus. */
const drop = (v: Viewer3D, g: CutGroup) => (g.shape ? v.hapusBentukPotong?.(g.shape) : v.hapusGarisPotong?.(g.lines[0]!.id)) ?? false

export function useCuts({
  viewer,
  model: spec,
  design,
  history,
  syncing,
  onFace,
  onNote,
  onStart,
}: {
  viewer: Viewer3D | null
  model: Model3DSpec | undefined
  design: Design
  history: ReturnType<typeof useHistory<Design>>
  /** Penampil sedang menyusul desain, atau memuat pilihan lain. */
  syncing: boolean
  onFace: (side: ViewSide) => void
  onNote: (text: string) => void
  /** Alat potong dinyalakan: pilihan logo & saku dilepas. */
  onStart: () => void
}) {
  const model = spec?.cuts ? spec : undefined
  const { ready, change, slide, commit } = useViewerChange({ viewer, model, design, history, syncing, read, unchanged: cutsUnchanged, onFace, onNote })
  const [tool, setTool] = useState<CutTool | null>(null)
  const [color, setColor] = useState('#162238')
  const [mirror, setMirror] = useState(true)
  const [through, setThrough] = useState(true)
  const [picked, setPicked] = useState<{ garis: number; titik: number | null } | null>(null)
  const [pieces, setPieces] = useState<CutPiece[]>([])
  const [waiting, setWaiting] = useState(false)

  const saved = design.cuts?.garis
  const groups = model && saved ? cutGroups(model, saved) : []
  const line = saved?.find((g) => g.id === picked?.garis) ?? null
  const group = groups.find((g) => g.lines.some((l) => l.id === line?.id)) ?? null
  /** Titik yang sedang dipegang; menghapusnya hanya bila garisnya masih punya cukup titik. */
  const point = (tool && tool !== 'warnai' && picked?.titik != null && line?.titik[picked.titik]) || null
  const spare = !!line && line.titik.length > (line.tertutup ? 3 : 2)

  // ---------- Daftar potongan kain ----------
  // Dibaca sesudah kanvas memasang desainnya (efek kanvas berjalan lebih dulu daripada yang ini)
  useEffect(() => {
    if (ready && viewer) setPieces(design.cuts ? cutPieces(viewer) : [])
  }, [viewer, ready, design.cuts])

  /** Warna potongan disiapkan kartu grafis di latar; pemakai yang lebih cepat dari itu diberi tahu supaya tidak mengira macet. */
  const prepared = useRef<Viewer3D | null>(null)
  const wait = useCallback(() => {
    if (!viewer?.siapkanPotong || prepared.current === viewer) return
    prepared.current = viewer
    const t = setTimeout(() => setWaiting(true), 300)
    viewer.siapkanPotong().finally(() => {
      clearTimeout(t)
      setWaiting(false)
    })
  }, [viewer])

  /** Catat yang sudah berubah di penampil (digambar atau diseret di bajunya). Catatan jahitnya langsung disebut. */
  const record = (kind: string) => {
    wait()
    change(() => true, { note: ({ v }) => (kind === 'warna' ? '' : (cutNotes(v, model!, v.getPotongan!().garis)[0] ?? '')) })
  }

  // ---------- Alat di kanvas ----------
  // Penampil menyimpan fungsinya sejak alatnya dinyalakan, jadi yang dipanggil selalu yang terbaru
  const on = useRef<Required<Pick<CutToolOptions, 'saatBerubah' | 'saatPilih' | 'saatGagal'>> | null>(null)
  useEffect(() => {
    on.current = {
      saatBerubah: (e) => {
        if (!e.selesai) return
        if (e.jenis !== 'warna') setPicked(viewer?.getPilihanPotong?.() ?? null)
        record(e.jenis)
      },
      saatPilih: (p) => setPicked(p),
      saatGagal: (why) => onNote(why === 'penuh' ? FULL(cutInfo(model!).maks_garis) : FAILED[why](model!)),
    }
  })
  const options = (o: { color?: string; mirror?: boolean; through?: boolean } = {}): CutToolOptions => ({
    warna: o.color ?? color,
    cermin: o.mirror ?? mirror,
    terus: (o.through ?? through) ? 'otomatis' : false,
  })
  const pickColor = (hex: string) => {
    setColor(hex)
    if (tool) viewer?.setModePotong?.(undefined, options({ color: hex }))
  }
  const setBothSides = (v: boolean) => {
    setMirror(v)
    if (tool) viewer?.setModePotong?.(undefined, options({ mirror: v }))
  }
  const setAround = (v: boolean) => {
    setThrough(v)
    if (tool) viewer?.setModePotong?.(undefined, options({ through: v }))
  }

  const stop = useCallback(() => {
    viewer?.setModePotong?.(null)
    setTool(null)
    setPicked((p) => p && { ...p, titik: null })
  }, [viewer])
  /** Menekan alat yang sama = selesai. */
  const start = (next: CutTool) => {
    if (!viewer || !model || !ready) return
    if (next === tool) return stop()
    onStart()
    onNote('')
    viewer.setModePotong?.(next, { ...options(), saatBerubah: (e) => on.current?.saatBerubah(e), saatPilih: (p) => on.current?.saatPilih(p), saatGagal: (e) => on.current?.saatGagal(e) })
    setTool(next)
    wait()
    if (next !== 'geser') return
    const first = line ?? saved?.[0]
    if (first) viewer.pilihGarisPotong?.(first.id)
    else onNote(`Belum ada garis. Gambar garis dulu${cutInfo(model).bentuk.length ? ', atau pilih bentuk siap pakai' : ''}.`)
  }
  // Penampilnya diganti (mis. gambar 3D dimuat ulang): alatnya ikut berhenti
  useEffect(() => () => setTool(null), [viewer])

  // ---------- Garis ----------
  const pickGroup = (g: CutGroup | null) => {
    const id = g?.lines[0]!.id ?? null
    setPicked(id === null ? null : { garis: id, titik: null })
    if (tool && tool !== 'warnai') viewer?.pilihGarisPotong?.(id)
  }
  const removeGroup = (g: CutGroup) => {
    if (g === group) pickGroup(null)
    change((v) => drop(v, g))
  }
  const toggleShape = (id: string) => {
    if (!model || !ready) return
    const has = groups.find((g) => g.shape === id)
    if (has) return removeGroup(has)
    let made: CutLine[] = []
    change(
      (v) => {
        const ids = v.tambahBentukPotong?.(id, { warna: color })
        made = v.getPotongan!().garis.filter((g) => ids?.includes(g.id))
        return !!ids
      },
      { note: ({ v, ok }) => (ok ? (cutNotes(v, model, made)[0] ?? '') : FULL(cutInfo(model).maks_garis)) },
    )
    if (!made.length) return
    wait()
    setPicked({ garis: made[0]!.id, titik: null })
    // Bentuk yang hanya ada di lengan atau punggung tidak terlihat dari depan
    const sides = new Set(made.map((g) => POLA_SIDE[g.pola]))
    if (!sides.has('front')) onFace(sides.has('back') ? 'back' : 'left')
  }
  /** Garis terpilih; pada bentuk siap pakai semua garisnya sekaligus. */
  const changeLines = (patch: { cermin?: boolean; terus?: CutLine['terus']; bis?: Partial<CutPiping> | null }, live = false) => {
    if (!group) return
    const run = (v: Viewer3D) => group.lines.map((l) => v.ubahGarisPotong?.(l.id, patch)).some(Boolean)
    if (live) slide(run)
    else change(run)
  }
  /** Tombol Hapus di bilah alat & tombol Delete: titik yang dipegang, atau garisnya. */
  const removePicked = () => {
    if (!group || !line) return
    if (point && spare) change((v) => v.hapusTitikPotong?.(line.id, picked!.titik!) ?? false)
    else removeGroup(group)
  }
  const sharpen = () => {
    if (point) change((v) => v.sudutTitikPotong?.(line!.id, picked!.titik!) ?? false)
  }
  const clear = () => {
    pickGroup(null)
    change((v) => (v.setPotongan?.(null), true), { note: () => 'Semua potongan dihapus. Tekan Urungkan kalau berubah pikiran.' })
  }

  // ---------- Warna satu potongan ----------
  const paint = (id: number, hex: string | null, live = false) => {
    wait()
    const run = (v: Viewer3D) => !!v.warnaiPotongan?.(id, hex, { cermin: mirror }).length
    if (live) slide(run)
    else change(run)
  }
  /**
   * Warna kain di atas garis jahitan diganti, padahal semua potongan di sana sudah berwarna sendiri: warnanya dilepas
   * dulu, supaya yang baru dipilih langsung terlihat. Hasilnya digabung ke langkah yang sama; kosong = tidak ada yang dilepas.
   */
  const uncover = (side: SeamSide): Partial<Design> => {
    const seam = model && ready && viewer?.getSeam?.(side)
    const top = seam && seam.on ? viewer!.getDaftarPotongan!().filter((r) => seamSideOf(r.pola) === side && (r.atas ?? r.y < seam.yCm)) : []
    if (!top.length || !top.every((r) => r.warna)) return {}
    for (const r of top) viewer!.warnaiPotongan?.(r.id, null)
    return read(viewer!, model!)
  }

  return {
    ready,
    tool,
    start,
    stop,
    color,
    pickColor,
    mirror,
    setMirror: setBothSides,
    through,
    setThrough: setAround,
    groups,
    group,
    line,
    pickGroup,
    removeGroup,
    toggleShape,
    changeLines,
    /** Titik terpilih: sudut tajam atau lengkung; null = tidak ada titik yang dipegang. */
    corner: point ? (point[2] ? 'tajam' : 'lengkung') : null,
    sharpen,
    removable: tool && tool !== 'warnai' && line ? (point && spare ? 'titik' : 'garis') : null,
    removePicked,
    clear,
    pieces,
    paint,
    uncover,
    commit,
    wait,
    waiting: waiting ? 'Menyiapkan warnanya, sebentar…' : '',
  }
}
export type CutActions = ReturnType<typeof useCuts>
