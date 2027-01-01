// ==========================================================
// Menu lanyard: Model (kait & stopper), dan bagian "Desain jadi" di menu Desain (satu berkas pelanggan untuk tiap bidang).
// ==========================================================
import { useRef, useState } from 'react'
import { Trash2, Upload } from 'lucide-react'
import type { LanyardPrices, ViewSide } from '@/types'
import { Button } from '@/components/ui/button'
import type { DesignLanyard, LanyardArt } from '@/lib/design'
import { artNames, LANYARD_SIZE, lanyardInfo, onStrap } from '@/lib/lanyard'
import { polaAspect, polaWidth, type Model3DSpec } from '@/lib/model3d'
import { bacaDesain, TERIMA } from '@/lib/unggah'
import { plus } from './modelFields'
import { Choice, IconBtn, PanelTitle } from './panels'

interface LanyardPanelProps {
  model: Model3DSpec
  lanyard: DesignLanyard
  prices: LanyardPrices
  onChange: (patch: Partial<Pick<DesignLanyard, 'kait' | 'stopper'>>) => void
}

export function LanyardPanel({ model, lanyard: l, prices, onChange }: LanyardPanelProps) {
  const { kait, stopper } = lanyardInfo(model)
  return (
    <div className="space-y-5">
      <PanelTitle hint={`${LANYARD_SIZE}. Warnanya dipilih di menu Warna.`}>Model lanyard</PanelTitle>
      <Choice label="Kait" value={l.kait} options={kait.map((k) => [k.id, k.nama, plus(prices.hooks?.[k.id])])} onPick={(id) => onChange({ kait: id })} />
      <Choice label="Stopper" value={l.stopper} options={[['', 'Tanpa'], ...stopper.map((s): [string, string, string] => [s.id, s.nama, plus(prices.stoppers?.[s.id])])]} onPick={(id) => onChange({ stopper: id })} />
    </div>
  )
}

const cm = (n: number) => n.toLocaleString('id-ID', { maximumFractionDigits: 1 })

interface ArtPanelProps {
  model: Model3DSpec
  art: NonNullable<DesignLanyard['desain']>
  /** Kosong = desain jadi bidang itu dihapus. */
  onChange: (side: ViewSide, patch?: LanyardArt) => void
}

/** Desain yang sudah jadi: satu berkas memenuhi satu bidang. Berkas yang tidak bisa ditampilkan (CDR, EPS, …) tetap dicatat untuk dicetak. */
export function ArtPanel({ model, art, onChange }: ArtPanelProps) {
  const input = useRef<HTMLInputElement>(null)
  const [target, setTarget] = useState<ViewSide>('front')
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState<{ side: ViewSide; text: string } | null>(null)
  const sizeOf = (side: ViewSide) => {
    const w = polaWidth(model, side)
    return { w, h: w * polaAspect(model, side) }
  }

  const read = async (file: File) => {
    const side = target
    const { w, h } = sizeOf(side)
    setBusy(true)
    setNote(null)
    try {
      const { gambar, catatan } = await bacaDesain(file, { w_cm: w, h_cm: h, px: onStrap(side) ? 80 : 150 })
      if (gambar) {
        const webp = gambar.toDataURL('image/webp', 0.92)
        // Safari belum bisa menulis WebP: hasilnya PNG
        onChange(side, { name: file.name, src: webp })
      } else onChange(side, { print: file.name })
      if (catatan) setNote({ side, text: catatan })
    } catch (err) {
      setNote({ side, text: err instanceof Error ? err.message : 'Berkas ini tidak terbaca.' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
      <PanelTitle hint="Sudah punya desainnya? Unggah satu berkas untuk tiap bidang: PDF, AI, SVG, PNG, atau JPG. Berkas CDR dan EPS ikut dicatat untuk dicetak.">Desain jadi</PanelTitle>
      <ul className="space-y-2">
        {(['front', 'back', 'left', 'right'] as ViewSide[]).map((side) => {
          const { w, h } = sizeOf(side)
          const names = artNames(art[side])
          const label = model.sideNames![side]
          const reading = busy && target === side
          return (
            <li key={side} className="rounded-2xl border border-border bg-card px-3.5 py-2.5">
              <div className="flex items-center gap-2">
                <span className="min-w-0 flex-1 text-sm">
                  {label}
                  <span className="block truncate text-xs text-muted-foreground">{names.length ? names.join(', ') : `${cm(w)} × ${cm(h)} cm`}</span>
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={busy}
                  aria-label={`${names.length ? 'Ganti' : 'Unggah'} desain ${label.toLowerCase()}`}
                  onClick={() => {
                    setTarget(side)
                    input.current?.click()
                  }}
                >
                  <Upload /> {reading ? 'Membaca…' : names.length ? 'Ganti' : 'Unggah'}
                </Button>
                {names.length > 0 && (
                  <IconBtn
                    label={`Hapus desain ${label.toLowerCase()}`}
                    onClick={() => {
                      setNote(null)
                      onChange(side)
                    }}
                  >
                    <Trash2 />
                  </IconBtn>
                )}
              </div>
              {note?.side === side && (
                <p role="status" className="mt-2 border-t border-border pt-2 text-xs leading-relaxed">
                  {note.text}
                </p>
              )}
            </li>
          )
        })}
      </ul>
      <input
        ref={input}
        type="file"
        accept={TERIMA}
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0]
          e.target.value = ''
          if (file) void read(file)
        }}
      />
    </div>
  )
}
