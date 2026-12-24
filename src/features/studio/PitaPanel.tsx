// ==========================================================
// Menu Pita (PDH: pita reflektif & bis kain) dan Bis (kemeja: bis kain saja).
// ==========================================================
import { useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { SIDE_LABEL } from '@/lib/catalog'
import type { ClothBis, DesignReflective, ReflectiveLayer } from '@/lib/design'
import { cm, REFLECTIVE_OPTIONS } from '@/lib/model3d'
import { rupiah } from '@/lib/format'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { chipClass, ColorPick, IconBtn, Label, Note, PanelTitle, Slider, Toggle } from './panels'
import { ToneFields, type TonePatch } from './toneFields'

/** Potongan pita atau bis (layer 'pita'): tambah, pilih, hapus. */
interface PieceList {
  layers: ReflectiveLayer[]
  selectedId: string | null
  max: number
  onAdd: () => void
  onSelect: (l: ReflectiveLayer) => void
  onRemove: (id: string) => void
}
type Placements = DesignReflective['placements']

/** Pita / bis melingkar di letak tetap: sakelarnya, lalu letaknya (boleh lebih dari satu). */
function Rings({ name, price, on, placements, disabled, onChange }: { name: 'pita' | 'bis'; price: number; on: boolean; placements: Placements; disabled?: boolean; onChange: (p: { on?: boolean; placements?: Placements }) => void }) {
  return (
    <div className="mt-7">
      <Label>{name} melingkar</Label>
      <div className="rounded-2xl border border-border bg-card px-3 py-2.5">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm font-medium">Pakai {name} melingkar</p>
            <p className="text-xs text-muted-foreground">
              Melingkar di letak tetap
              {price > 0 && ` · +${rupiah(price)} per letak`}
            </p>
          </div>
          <Toggle on={on} label={`Pakai ${name} melingkar`} disabled={disabled} onClick={() => onChange({ on: !on })} />
        </div>
        {on && (
          <div className="mt-3">
            <p className="mb-1.5 text-xs text-muted-foreground">Letak (boleh lebih dari satu)</p>
            <div className="flex flex-wrap gap-1.5">
              {REFLECTIVE_OPTIONS.placements.map((l) => (
                <button key={l.id} role="checkbox" aria-checked={placements[l.id]} disabled={disabled} onClick={() => onChange({ placements: { ...placements, [l.id]: !placements[l.id] } })} className={chipClass(placements[l.id])}>
                  {l.name}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

/** Daftar potongan pita / bis yang ditempel di mana saja. */
function Pieces({ name, price, swatch, layers, selectedId, max, onAdd, onSelect, onRemove }: PieceList & { name: 'pita' | 'bis'; price: number; swatch: string }) {
  const full = layers.length >= max
  return (
    <div className="mt-7">
      <Label>Potongan {name}</Label>
      <p className="-mt-1 mb-3 text-xs leading-relaxed text-muted-foreground">
        {name === 'bis' ? 'Bis' : 'Pita'} mendatar atau tegak dengan panjang bebas, ditempel di mana saja lalu diseret seperti logo. Letaknya mengikuti sisi yang sedang tampil di kanvas.
        {price > 0 && ` +${rupiah(price)} per potongan.`}
      </p>
      <div className="space-y-1.5">
        {layers.map((l, i) => (
          <div
            key={l.id}
            onClick={() => onSelect(l)}
            className={cn(
              'flex cursor-pointer items-center gap-3 rounded-2xl border px-2.5 py-2 transition-colors',
              selectedId === l.id ? 'border-foreground' : 'border-border bg-card hover:border-foreground/35',
            )}
          >
            <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-foreground/[0.05]">
              <span className={cn('rounded-[2px]', l.orient === 'tegak' ? 'h-6 w-2' : 'h-2 w-6')} style={{ background: swatch }} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm">Potongan {i + 1}</span>
              <span className="block truncate text-[0.7rem] text-muted-foreground">
                {SIDE_LABEL[l.side]} · {cm(l.lengthCm)} {l.orient}
              </span>
            </span>
            <span onClick={(e) => e.stopPropagation()}>
              <IconBtn label="Hapus" onClick={() => onRemove(l.id)}>
                <Trash2 />
              </IconBtn>
            </span>
          </div>
        ))}
      </div>
      <Button variant="outline" size="sm" className="mt-2 w-full" disabled={full} onClick={onAdd}>
        <Plus /> {full ? `Sudah ${max} potongan (paling banyak)` : `Tambah potongan ${name}`}
      </Button>
    </div>
  )
}

interface ReflectiveProps {
  value: DesignReflective
  /** Harga admin: melingkar per letak, potongan per potongan. */
  price: { ring: number; piece: number }
  onChange: (patch: Partial<DesignReflective>, live?: boolean) => void
  onCommit: () => void
  pieces: PieceList
}
interface ClothBisProps {
  value: ClothBis
  price: { ring: number; piece: number }
  /** Penampil 3D sedang memuat pilihan lain. */
  disabled: boolean
  /** Kabar sesudah perubahan, mis. saku punggung yang ikut bergeser. */
  note: string
  onChange: (patch: Partial<Omit<ClothBis, 'sambungan'>> & { sambungan?: Partial<NonNullable<ClothBis['sambungan']>> }, live?: boolean) => void
  onCommit: () => void
  pieces: PieceList
}

/** Menu Pita (PDH): pita reflektif dan bis kain; letak & potongannya diatur dengan cara yang sama. Kemeja hanya punya bis kain. */
export function PitaPanel({ reflective, cloth }: { reflective?: ReflectiveProps; cloth?: ClothBisProps }) {
  const [tab, setTab] = useState<'reflektif' | 'kain'>(cloth?.pieces.layers.some((l) => l.id === cloth.pieces.selectedId) ? 'kain' : 'reflektif')
 if (!reflective) return cloth ? <ClothBisFields {...cloth} plain /> : null
  return (
    <div>
      {cloth && (
        <div role="tablist" aria-label="Jenis pita" className="mb-5 flex rounded-full border border-foreground/12 p-0.5">
          {(
            [
              ['reflektif', 'Pita reflektif'],
              ['kain', 'Bis kain'],
            ] as const
          ).map(([id, name]) => (
            <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)} className={cn('h-9 flex-1 cursor-pointer rounded-full text-sm transition-colors', tab === id ? 'bg-foreground text-background' : 'text-foreground/60 hover:text-foreground')}>
              {name}
            </button>
          ))}
        </div>
      )}
      {cloth && tab === 'kain' ? <ClothBisFields {...cloth} /> : <ReflectiveFields {...reflective} />}
    </div>
  )
}

/** `plain` = produk tanpa pita reflektif. */
function ClothBisFields({ value: b, price, disabled, note, onChange, onCommit, pieces, plain = false }: ClothBisProps & { plain?: boolean }) {
  const W = REFLECTIVE_OPTIONS.widthCm
  // Bis dua warna: hanya model yang penampilnya bisa menyambungnya
  const join = b.sambungan
  const setTones = ({ warna2, letak, miring }: TonePatch, live?: boolean) =>
    onChange({ ...(warna2 !== undefined ? { color2: warna2 } : {}), ...(letak !== undefined || miring !== undefined ? { sambungan: { ...(letak !== undefined ? { letak } : {}), ...(miring !== undefined ? { miring } : {}) } } : {}) }, live)
  return (
    <div>
      <PanelTitle hint={`Bis dari kain dengan warna bebas, dijahit timbul di luar baju.${plain ? '' : ' Bila letaknya sama dengan pita reflektif, keduanya ditumpuk di tengah.'}`}>Bis kain</PanelTitle>
      <Note>{note}</Note>
      <Label>Warna & lebar (semua bis)</Label>
      <div className="space-y-4 rounded-2xl border border-border bg-card px-3 py-3">
        <ColorPick label="Warna bis" value={b.color} onPreview={(color) => onChange({ color }, true)} onCommit={onCommit} />
        <Slider label="Lebar bis" value={b.widthCm} min={W.min} max={W.max} step={W.step} format={cm} onChange={(widthCm) => onChange({ widthCm }, true)} onCommit={onCommit} />
        {join && (
          <>
            <ToneFields value={{ ...join, warna: b.color, warna2: b.color2 ?? null }} disabled={disabled} onChange={setTones} onCommit={onCommit} />
            {b.color2 && b.on && b.placements.lengan && (
              <Slider label="Letak sambungan di lengan" value={join.letakLengan} min={0} max={100} step={1} format={(v) => `${Math.round(v)}%`} onChange={(letakLengan) => onChange({ sambungan: { letakLengan } }, true)} onCommit={onCommit} />
            )}
            {b.color2 && (
              <div className="flex items-center justify-between gap-3">
                <p className="min-w-0 text-xs text-muted-foreground">Kiri dan kanan bercermin</p>
                <Toggle on={join.cermin} label="Kiri dan kanan bercermin" disabled={disabled} onClick={() => onChange({ sambungan: { cermin: !join.cermin } })} />
              </div>
            )}
          </>
        )}
      </div>
      <Rings name="bis" price={price.ring} on={b.on} placements={b.placements} disabled={disabled} onChange={onChange} />
      <Pieces name="bis" price={price.piece} swatch={b.color2 ? `linear-gradient(115deg, ${b.color} 50%, ${b.color2} 50%)` : b.color} {...pieces} />
    </div>
  )
}

function ReflectiveFields({ value: r, price, onChange, onCommit, pieces }: ReflectiveProps) {
  const O = REFLECTIVE_OPTIONS
  const edgeOn = r.edge.position !== 'tanpa'
  return (
    <div>
      <PanelTitle hint="Pita perak yang memantulkan cahaya di malam hari. Untuk melihat pantulannya, tekan ikon matahari di atas kanvas, lalu nyalakan Cahaya malam.">Pita reflektif</PanelTitle>

      <Label>Lebar & tepi (semua pita)</Label>
      <div className="space-y-4 rounded-2xl border border-border bg-card px-3 py-3">
        <Slider label="Lebar pita" value={r.widthCm} min={O.widthCm.min} max={O.widthCm.max} step={O.widthCm.step} format={cm} onChange={(v) => onChange({ widthCm: v }, true)} onCommit={onCommit} />
        <div>
          <p className="mb-1.5 text-xs text-muted-foreground">Tepi stabilo</p>
          <div className="flex flex-wrap gap-1.5">
            {O.edgePositions.map((t) => (
              <button key={t.id} onClick={() => onChange({ edge: { ...r.edge, position: t.id } })} className={chipClass(r.edge.position === t.id)}>
                {t.name}
              </button>
            ))}
          </div>
        </div>
        {edgeOn && (
          <>
            <div className="flex flex-wrap gap-1.5">
              {O.edgeColors.map((c) => (
                <button key={c.id} onClick={() => onChange({ edge: { ...r.edge, color: c.id } })} className={cn(chipClass(r.edge.color === c.id), 'gap-2 pl-1.5')}>
                  <span className="size-5 rounded-full border border-foreground/15" style={{ background: c.hex }} />
                  {c.name}
                </button>
              ))}
            </div>
            <Slider
              label="Lebar tepi"
              value={r.edge.widthCm}
              min={O.edgeWidthCm.min}
              max={O.edgeWidthCm.max}
              step={O.edgeWidthCm.step}
              format={(v) => (v ? cm(v) : 'Tidak tampil')}
              onChange={(v) => onChange({ edge: { ...r.edge, widthCm: v } }, true)}
              onCommit={onCommit}
            />
          </>
        )}
      </div>
      <Rings name="pita" price={price.ring} on={r.on} placements={r.placements} onChange={onChange} />
      <Pieces name="pita" price={price.piece} swatch="linear-gradient(135deg,#d9dadc,#9ea1a6)" {...pieces} />
    </div>
  )
}
