import { useState } from 'react'
import type { PrintZone, ViewSide } from '@/types'
import type { Design, DesignJersey, JerseyMotif, JerseyPart } from '@/lib/design'
import { loadImage, readImageFile } from '@/lib/assets'
import { followHood, jerseyOf, withBrand } from '@/lib/jersey'
import { modelVariant, remapLayers, type Model3DSpec, type Viewer3D } from '@/lib/model3d'
import { averageColor, patternTones, readPattern } from './jerseyOps'
import type { useHistory } from './useHistory'

/** Berkas pola cutting terbesar yang diterima (disimpan utuh bersama desainnya). */
const MAX_MB = 25
const PART_SIDE: Record<JerseyPart, ViewSide> = { depan: 'front', belakang: 'back', lengan: 'left', celana_kanan: 'front', celana_kiri: 'front', kerah: 'front' }

const dataUrl = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(file)
  })

export type JerseyActions = ReturnType<typeof useJersey>

/** Menu Model & Motif jersey. Penampilnya tidak menghitung apa pun kembali: desain diubah di sini, Stage3D menyamakan penampilnya. */
export function useJersey({ viewer, base, design, history, zones, onFace }: { viewer: Viewer3D | null; base?: Model3DSpec; design: Design; history: ReturnType<typeof useHistory<Design>>; zones: PrintZone[]; onFace: (side: ViewSide) => void }) {
  const jersey = jerseyOf(base, design.jersey)
  const [note, setNote] = useState('')
  const [reading, setReading] = useState(false)

  const apply = (change: (j: DesignJersey, prev: Design) => Partial<Design> & { jersey: DesignJersey }, live = false) => {
    if (!base) return
    setNote('')
    const run = (prev: Design): Design => {
      const from = jerseyOf(base, prev.jersey)!
      const next = { ...prev, ...change(from, prev) }
      if (next.jersey.kerah !== from.kerah) next.layers = followHood(base, from, next.jersey, zones, next.layers)
      return withBrand(base, next)
    }
    if (live) history.preview(run)
    else history.update(run)
  }

  const change = (patch: Partial<DesignJersey>) => {
    apply((j) => ({ jersey: { ...j, ...patch } }))
    if (patch.kerah || patch.tudung || patch.tali !== undefined) onFace('front')
  }

  /** Ukuran & letak motif satu bagian (live = penggesernya masih dipegang). */
  const adjustMotif = (part: JerseyPart, patch: Partial<Pick<JerseyMotif, 'scale' | 'x' | 'y'>>) => apply((j) => ({ jersey: { ...j, motif: { ...j.motif, [part]: { ...j.motif![part]!, ...patch } } } }), true)
  const setMotif = (parts: JerseyPart[], motif?: JerseyMotif) =>
    apply((j) => {
      const next = { ...j.motif }
      for (const p of parts) {
        if (motif) next[p] = motif
        else delete next[p]
      }
      return { jersey: { ...j, motif: next } }
    })
  const uploadMotif = async (part: JerseyPart, file: File) => {
    setReading(true)
    try {
      const { src } = await readImageFile(file)
      const tone = averageColor(await loadImage(src))
      const old = jersey?.motif?.[part]
      setMotif([part], { src, tone, name: file.name, scale: old?.scale ?? 1, x: old?.x ?? 0, y: old?.y ?? 0 })
      onFace(PART_SIDE[part])
    } catch {
      setNote('Gambar ini tidak bisa dibuka. Coba simpan sebagai PNG atau JPG.')
    } finally {
      setReading(false)
    }
  }

  /** Satu berkas menurut pola cutting toko: potongan & warna kerahnya mengikuti berkas itu, motif & warna baju sebelumnya diganti. */
  const attachPattern = async (file: File) => {
    if (!viewer || !base) return
    if (file.size > MAX_MB * 1024 * 1024) return setNote(`Berkasnya terlalu besar, paling besar ${MAX_MB} MB.`)
    setReading(true)
    setNote('')
    try {
      const src = await dataUrl(file)
      const read = await readPattern(viewer, src, file.name)
      apply((j, prev) => {
        const { back: _b, sleeves: _s, sleeveLeft: _l, collar: _c, collar2: _d, ...rest } = prev.colors
        const { celana_kanan, celana_kiri } = j.motif ?? {}
        return {
          sleeve: 'pendek',
          layers: remapLayers(modelVariant(base, prev.sleeve), modelVariant(base, 'pendek'), prev.layers),
          colors: { ...rest, body: '#ffffff', ...(read.kerah && { collar: read.kerah }) },
          jersey: {
            ...j,
            tampil: j.tampil === 'celana' ? 'setelan' : j.tampil,
            kerah: read.jenisKerah,
            potongan: read.potongan,
            motif: { ...(celana_kanan && { celana_kanan }), ...(celana_kiri && { celana_kiri }) },
            pola: { name: file.name, src, cut: read.potongan, collar: read.kerah, collar2: read.kerah2, tones: patternTones(base, read), colors: j.pola?.colors ?? prev.colors },
          },
        }
      })
      onFace('front')
    } catch (err) {
      // Pesan pembaca pola memang untuk pembeli; selain itu penampilnya gagal mengunduh data polanya
      const broken = !(err instanceof Error) || err instanceof TypeError || err.message.startsWith('jersey3d')
      setNote(broken ? 'Berkas ini belum bisa dibaca. Periksa internetnya, lalu coba lagi.' : err.message)
    } finally {
      setReading(false)
    }
  }
  const detachPattern = () => apply((j) => ({ colors: j.pola?.colors, jersey: { ...j, pola: undefined } }))

  return { jersey, note, reading, commit: history.commit, change, setMotif, adjustMotif, uploadMotif, attachPattern, detachPattern, facePart: (p: JerseyPart) => onFace(PART_SIDE[p]) }
}
