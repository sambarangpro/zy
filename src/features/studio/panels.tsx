// ==========================================================
// Panel alat Studio: Warna · Tambah · Posisi · Lapisan · Ubah lapisan.
// Dipakai sama persis di laptop (panel samping) dan HP (lembar bawah).
// ==========================================================
import { Fragment, useRef, useState, type ReactNode } from 'react'
import {
  ArrowDown,
  ArrowUp,
  Copy,
  Eye,
  EyeOff,
  Flag,
  FlipHorizontal2,
  Lock,
  LockOpen,
  Trash2,
  Type,
  UserRound,
  ChevronDown,
  Plus,
  Upload,
} from 'lucide-react'
import type { BisPrices, ColorPrices, PrintZone, ViewSide } from '@/types'
import { SWATCHES, swatchOf } from '@/lib/colorGroups'
import { SIDE_LABEL, type ColorSlot, type Product } from '@/lib/catalog'
import {
  DEFAULT_PATCH,
  FINISHES,
  FINISH_LABEL,
  isEmbroidery,
  STITCH_LABEL,
  stitchColorsOf,
  techniqueLabel,
  TEXT_FONTS,
  THREAD_LABEL,
  type DesignBis,
  type DesignLayer,
  type DesignReflective,
  type DesignSeam,
  type ReflectiveLayer,
  type Finish,
  type ImageBlend,
  type ImageLayer,
  type Stitch,
  type StitchColor,
  type TextLayer,
  type Technique,
  type ThreadSize,
  textBoxMetrics,
  textBoxScale,
  type ClothBis,
} from '@/lib/design'
import { BIS_OPTIONS, bisSleeveMaxCm, DEFAULT_BIS, polaAspect, polaWidth, REFLECTIVE_OPTIONS, type SeamSide } from '@/lib/model3d'
import { layerPrice, zoneAt } from '@/lib/pricing'
import { rupiah } from '@/lib/format'
import { cn, isTouch } from '@/lib/utils'
import { Button } from '@/components/ui/button'

export function PanelTitle({ children, hint }: { children: ReactNode; hint?: ReactNode }) {
  return (
    <div className="mb-4">
      <h3 className="font-display text-[1.65rem] leading-none">{children}</h3>
      {hint && <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">{hint}</p>}
    </div>
  )
}

export function Label({ children }: { children: ReactNode }) {
  return <p className="mb-2 text-[0.68rem] font-medium tracking-[0.18em] text-muted-foreground uppercase">{children}</p>
}

// ---------------------------------------------------------------
// Warna kain
// ---------------------------------------------------------------

/** Satu garis jahitan badan (PDH 3D) di panel Warna. */
export interface SeamControl extends DesignSeam {
  side: SeamSide
  /** "Dada" / "Punggung". */
  label: string
  min: number
  max: number
  /** Slot warna bagian atas garis (mis. "yoke_depan"). */
  colorKey: string
}

const cmText = (v: number) => `${v.toLocaleString('id-ID', { maximumFractionDigits: 1 })} cm`

export function ColorPanel({
  slots,
  colors,
  onPreview,
  onCommit,
  onSet,
  follow,
  extraParts = [],
  initialSlot,
  surcharge,
}: {
  slots: ColorSlot[]
  /** Tambahan harga kain lebih dari satu warna (dari Dasbor Admin) dan yang berlaku untuk desain ini. */
  surcharge?: ColorPrices & { now: { label: string; price: number } }
  colors: Record<string, string>
  onPreview: (key: string, hex: string) => void
  onCommit: () => void
  onSet: (key: string, hex: string) => void
  /** Slot yang bisa ikut warna bagian lain: true bila sudah diberi warna sendiri; `source` = yang diikuti (kosong = badan). */
  follow?: { set: Record<string, boolean>; source?: Record<string, string>; onFollow: (key: string) => void }
  /** Bagian tambahan tepat setelah Badan, mis. bagian di atas garis jahitan yang aktif ("Dada atas"). */
  extraParts?: { key: string; label: string }[]
  /** Bagian yang langsung dipilih saat panel dibuka (mis. dari menu Garis). */
  initialSlot?: string
}) {
  const [picked, setPicked] = useState(initialSlot ?? slots[0]?.key ?? 'body')
  const parts = slots.flatMap((s, i) => (i === 0 ? [s, ...extraParts] : [s]))
  // Bagian yang hilang (mis. garis jahitan dimatikan) → kembali ke bagian pertama
  const slot = parts.some((s) => s.key === picked) ? picked : (slots[0]?.key ?? 'body')
  const setSlot = (key: string) => setPicked(key)
  const current = colors[slot] ?? '#ffffff'
  const named = swatchOf(current)
  // Warna yang sudah dipakai di bagian lain: satu ketuk untuk menyamakan
  const used = parts.reduce<{ hex: string; parts: string[] }[]>((acc, s) => {
    const hex = colors[s.key]?.toLowerCase()
    if (!hex) return acc
    const g = acc.find((x) => x.hex === hex)
    if (g) g.parts.push(s.label)
    else acc.push({ hex, parts: [s.label] })
    return acc
  }, [])
  return (
    <div>
      <PanelTitle hint="Warna diambil dari katalog kain pabrik, jadi hasil jahitan sesuai dengan yang Anda lihat.">Warna kain</PanelTitle>
      {!!surcharge && Math.max(surcharge.two ?? 0, surcharge.more ?? 0) > 0 && (
        <p className="-mt-2 mb-5 text-xs leading-relaxed text-muted-foreground">
          {surcharge.now.price > 0 ? (
            <>
              {surcharge.now.label}: <span className="font-medium text-foreground">+{rupiah(surcharge.now.price)} / pcs</span>
            </>
          ) : (
            <>
              Tambahan harga per pcs: {surcharge.two ? `2 warna +${rupiah(surcharge.two)}, ` : ''}3 warna atau lebih +{rupiah(Math.max(surcharge.two ?? 0, surcharge.more ?? 0))}.
            </>
          )}
        </p>
      )}
      {parts.length > 1 && (
        <>
          <Label>Bagian</Label>
          <div className="mb-5 flex flex-wrap gap-1.5">
            {parts.map((s) => (
              <button
                key={s.key}
                onClick={() => setSlot(s.key)}
                className={cn(
                  'inline-flex h-8 cursor-pointer items-center gap-2 rounded-full border pr-3 pl-1.5 text-xs transition-colors',
                  slot === s.key ? 'border-foreground bg-foreground text-background' : 'border-foreground/12 hover:border-foreground/35',
                )}
              >
                <span className="size-5 rounded-full border border-foreground/15" style={{ background: colors[s.key] }} />
                {s.label}
              </button>
            ))}
          </div>
        </>
      )}
      {parts.length > 1 && used.length > 0 && (
        <div className="mb-5">
          <Label>Warna yang sudah dipakai</Label>
          <div className="space-y-1.5">
            {used.map((g) => {
              const sw = swatchOf(g.hex)
              const active = g.hex === current.toLowerCase()
              return (
                <button
                  key={g.hex}
                  onClick={() => onSet(slot, g.hex)}
                  aria-pressed={active}
                  className={cn(
                    'flex w-full cursor-pointer items-center gap-3 rounded-2xl border px-2.5 py-2 text-left transition-colors',
                    active ? 'border-foreground' : 'border-border bg-card hover:border-foreground/35',
                  )}
                >
                  <span className="size-8 shrink-0 rounded-full border border-foreground/15" style={{ background: g.hex }} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm">{sw ? sw.name : 'Warna khusus'}</span>
                    <span className="block truncate text-[0.7rem] text-muted-foreground">{g.parts.join(', ')}</span>
                  </span>
                  <span className="shrink-0 text-[0.7rem] text-muted-foreground">{active ? 'Dipakai' : 'Pakai'}</span>
                </button>
              )
            })}
          </div>
        </div>
      )}
      <Label>Katalog warna</Label>
      <div className="grid grid-cols-7 gap-2">
        {SWATCHES.map((s) => {
          const active = s.hex.toLowerCase() === current.toLowerCase()
          return (
            <button
              key={s.hex}
              title={`${s.name} · ${s.code}`}
              aria-label={s.name}
              onClick={() => onSet(slot, s.hex)}
              className={cn(
                'aspect-square cursor-pointer rounded-full border border-foreground/15 transition-transform duration-200 hover:scale-110',
                active && 'ring-2 ring-foreground ring-offset-2 ring-offset-background',
              )}
              style={{ background: s.hex }}
            />
          )
        })}
      </div>
      <div className="mt-4 flex items-center justify-between gap-3 rounded-2xl border border-border bg-card px-3 py-2.5">
        <div className="min-w-0">
          <p className="truncate text-sm font-medium">{named?.name ?? 'Warna khusus'}</p>
          <p className="text-xs text-muted-foreground tabular-nums">{named ? `Kode ${named.code}` : current.toUpperCase()}</p>
        </div>
        <label className="relative inline-flex h-8 shrink-0 cursor-pointer items-center gap-2 rounded-full border border-foreground/15 px-3 text-xs hover:border-foreground/40">
          <span className="size-4 rounded-full border border-foreground/15" style={{ background: current }} />
          Pilih bebas
          <input
            type="color"
            value={current}
            onInput={(e) => onPreview(slot, (e.target as HTMLInputElement).value)}
            onChange={() => onCommit()}
            className="absolute inset-0 cursor-pointer opacity-0"
          />
        </label>
      </div>
      {follow && slot in follow.set && (
        <button
          onClick={() => follow.onFollow(slot)}
          disabled={!follow.set[slot]}
          className="mt-2 w-full cursor-pointer rounded-full border border-foreground/12 py-2 text-xs transition-colors hover:border-foreground/35 disabled:cursor-default disabled:opacity-45 disabled:hover:border-foreground/12"
        >
          {follow.set[slot] ? 'Samakan dengan warna' : 'Mengikuti warna'} {follow.source?.[slot] ?? 'badan'}
        </button>
      )}

    </div>
  )
}

// ---------------------------------------------------------------
// Garis jahitan badan (PDH): sakelar + tinggi; warna bagian atasnya dipilih di menu Warna
// ---------------------------------------------------------------
export function SeamPanel({
  seams,
  colors,
  onSeam,
  onCommit,
  onPickColor,
}: {
  seams: SeamControl[]
  colors: Record<string, string>
  onSeam: (side: SeamSide, patch: Partial<DesignSeam>, live?: boolean) => void
  onCommit: () => void
  /** Buka menu Warna dengan bagian di atas garis ini terpilih. */
  onPickColor: (colorKey: string) => void
}) {
  return (
    <div>
      <PanelTitle hint="Sambungan kain mendatar di dada atau punggung. Bagian di atas garis bisa diberi warna lain.">Garis jahitan</PanelTitle>
      <div className="space-y-2">
        {seams.map((g) => (
          <div key={g.side} className="rounded-2xl border border-border bg-card px-3 py-2.5">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-medium">Garis {g.label.toLowerCase()}</p>
                <p className="text-xs text-muted-foreground">{g.on ? `${cmText(g.heightCm)} dari bahu` : 'Tidak dipakai'}</p>
              </div>
              <button
                role="switch"
                aria-checked={g.on}
                aria-label={`Garis ${g.label.toLowerCase()}`}
                onClick={() => onSeam(g.side, { on: !g.on })}
                className={cn('relative h-6 w-11 shrink-0 cursor-pointer rounded-full transition-colors', g.on ? 'bg-foreground' : 'bg-foreground/15')}
              >
                <span className={cn('absolute top-0.5 left-0.5 size-5 rounded-full bg-background shadow transition-transform', g.on && 'translate-x-5')} />
              </button>
            </div>
            {g.on && (
              <div className="mt-3 space-y-3">
                <Slider
                  label="Turun dari bahu"
                  value={g.heightCm}
                  min={g.min}
                  max={g.max}
                  step={0.5}
                  format={cmText}
                  onChange={(v) => onSeam(g.side, { heightCm: v }, true)}
                  onCommit={onCommit}
                />
                <button
                  onClick={() => onPickColor(g.colorKey)}
                  className="flex w-full cursor-pointer items-center gap-2.5 rounded-full border border-foreground/12 py-1.5 pr-3 pl-1.5 text-left text-xs transition-colors hover:border-foreground/35"
                >
                  <span className="size-6 shrink-0 rounded-full border border-foreground/15" style={{ background: colors[g.colorKey] }} />
                  <span className="min-w-0 flex-1">Warna {g.label.toLowerCase()} atas</span>
                  <span className="text-muted-foreground">Ubah di menu Warna</span>
                </button>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}

const cmLabel = (v: number) => `${v.toLocaleString('id-ID', { maximumFractionDigits: 1 })} cm`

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
                {SIDE_LABEL[l.side]} · {cmLabel(l.lengthCm)} {l.orient}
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
  onChange: (patch: Partial<ClothBis>, live?: boolean) => void
  onCommit: () => void
  pieces: PieceList
}

/** Menu Pita (PDH): pita reflektif dan bis kain; letak & potongannya diatur dengan cara yang sama. */
export function PitaPanel({ reflective, cloth }: { reflective: ReflectiveProps; cloth?: ClothBisProps }) {
  const [tab, setTab] = useState<'reflektif' | 'kain'>(cloth?.pieces.layers.some((l) => l.id === cloth.pieces.selectedId) ? 'kain' : 'reflektif')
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

function ClothBisFields({ value: b, price, disabled, note, onChange, onCommit, pieces }: ClothBisProps) {
  const W = REFLECTIVE_OPTIONS.widthCm
  return (
    <div>
      <PanelTitle hint="Bis dari kain dengan warna bebas, dijahit timbul di luar baju. Bila letaknya sama dengan pita reflektif, keduanya ditumpuk di tengah.">Bis kain</PanelTitle>
      <Note>{note}</Note>
      <Label>Warna & lebar (semua bis)</Label>
      <div className="space-y-4 rounded-2xl border border-border bg-card px-3 py-3">
        <ColorPick label="Warna bis" value={b.color} onPreview={(color) => onChange({ color }, true)} onCommit={onCommit} />
        <Slider label="Lebar bis" value={b.widthCm} min={W.min} max={W.max} step={W.step} format={cmLabel} onChange={(widthCm) => onChange({ widthCm }, true)} onCommit={onCommit} />
      </div>
      <Rings name="bis" price={price.ring} on={b.on} placements={b.placements} disabled={disabled} onChange={onChange} />
      <Pieces name="bis" price={price.piece} swatch={b.color} {...pieces} />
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
        <Slider label="Lebar pita" value={r.widthCm} min={O.widthCm.min} max={O.widthCm.max} step={O.widthCm.step} format={cmLabel} onChange={(v) => onChange({ widthCm: v }, true)} onCommit={onCommit} />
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
              format={(v) => (v ? cmLabel(v) : 'Tidak tampil')}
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

/** Saklar bulat yang sama dengan Garis & Pita. */
export function Toggle({ on, label, disabled, onClick }: { on: boolean; label: string; disabled?: boolean; onClick: () => void }) {
  return (
    <button
      role="switch"
      aria-checked={on}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className={cn('relative h-6 w-11 shrink-0 cursor-pointer rounded-full transition-colors disabled:cursor-wait', on ? 'bg-foreground' : 'bg-foreground/15')}
    >
      <span className={cn('absolute top-0.5 left-0.5 size-5 rounded-full bg-background shadow transition-transform', on && 'translate-x-5')} />
    </button>
  )
}

export const chipClass = (on: boolean) =>
  cn(
    'inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border px-3 text-xs transition-colors disabled:cursor-wait',
    on ? 'border-foreground bg-foreground text-background' : 'border-foreground/12 hover:border-foreground/35',
  )

/** Pilihan satu dari beberapa (jas, rompi); `extra` = tambahan harganya. */
export function Choice<T extends string>({ label, options, value, disabled, onPick, icon }: { label: string; options: [id: T, name: string, extra?: string][]; value: string; disabled?: boolean; onPick: (v: T) => void; icon?: (v: T) => ReactNode }) {
  return (
    <div>
      <Label>{label}</Label>
      <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-1.5">
        {options.map(([id, name, extra]) => (
          <button key={id} role="radio" aria-checked={value === id} disabled={disabled} onClick={() => onPick(id)} className={chipClass(value === id)}>
            {icon?.(id)}
            {name}
            {extra && <span className="tabular-nums opacity-65">{extra}</span>}
          </button>
        ))}
      </div>
    </div>
  )
}

/** Kabar sesudah perubahan, tetap terlihat saat panel digulir (bisa datang dari tombol mana pun). */
export function Note({ children }: { children: string }) {
  if (!children) return null
  return (
    <p role="status" className="sticky top-0 z-10 mb-3 rounded-2xl border border-foreground/15 bg-background px-3 py-2 text-xs leading-relaxed shadow-sm">
      {children}
    </p>
  )
}

/** Menu Bis (jas almamater): letak tepi, saku atas, saku bawah, lengan; warna & lebar berlaku untuk semua bis. */
export function BisPanel({
  value: b,
  price,
  pockets,
  onChange,
  onCommit,
}: {
  value: DesignBis
  /** Saku atas (dada) & saku bawah yang terpasang; `shape` = ada saku yang bisnya bisa bentuk U. */
  pockets: Record<'top' | 'bottom', { count: number; shape: boolean }>
  /** Harga admin per letak per pcs. */
  price: BisPrices
  onChange: (patch: Partial<DesignBis>, live?: boolean) => void
  onCommit: () => void
}) {
  const plus = (n?: number, unit = '') => (n ? ` · +${rupiah(n)}${unit}` : '')
  const O = BIS_OPTIONS
  const chip = (on: boolean) =>
    cn(
      'inline-flex h-8 cursor-pointer items-center rounded-full border px-3 text-xs transition-colors',
      on ? 'border-foreground bg-foreground text-background' : 'border-foreground/12 hover:border-foreground/35',
    )
  const sleeveMax = bisSleeveMaxCm(b)
  const row = (title: string, hint: string, on: boolean, toggle: (() => void) | null, body?: ReactNode) => (
    <div className={cn('rounded-2xl border border-border bg-card px-3 py-2.5', !toggle && 'opacity-55')}>
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-medium">{title}</p>
          <p className="text-xs text-muted-foreground">{hint}</p>
        </div>
        {toggle && <Toggle on={on} label={title} onClick={toggle} />}
      </div>
      {on && body && <div className="mt-3">{body}</div>}
    </div>
  )
  return (
    <div>
      <PanelTitle hint="List kain berwarna yang dijahit timbul di tepi jas. Warna dan lebarnya sama untuk semua bis.">Bis</PanelTitle>

      <div className="space-y-2">
        {row('Tepi jas', `Kerah, lapel, tepi depan & kelim depan${plus(price.edge)}`, b.on, () => onChange({ on: !b.on }))}
        {(
          [
            ['top', 'Saku atas (dada)', 'pocketsTop', 'shapeTop'],
            ['bottom', 'Saku bawah', 'pocketsBottom', 'shapeBottom'],
          ] as const
        ).map(([group, title, sw, shape]) => {
          const { count, shape: hasShape } = pockets[group]
          return (
            <Fragment key={group}>
              {row(
                title,
                count ? `${hasShape ? 'Tepi tutup / tepi saku' : 'Garis di mulut saku'}${plus(price[sw])}` : 'Belum ada sakunya, tambahkan di menu Saku',
                b[sw] && count > 0,
                count ? () => onChange({ [sw]: !b[sw] }) : null,
                hasShape && (
                  <div className="flex flex-wrap gap-1.5">
                    {(
                      [
                        ['U', 'Bentuk U'],
                        ['atas', 'Atas saja'],
                      ] as const
                    ).map(([id, name]) => (
                      <button key={id} onClick={() => onChange({ [shape]: id })} className={chip(b[shape] === id)}>
                        {name}
                      </button>
                    ))}
                  </div>
                ),
              )}
            </Fragment>
          )
        })}
        {row(
          'Lengan',
          `${b.sleeveRows ? `${b.sleeveRows} baris melingkar` : 'Pita melingkar di kedua lengan'}${plus(price.sleeveRow, ' per baris')}`,
          b.sleeveRows > 0,
          () => onChange({ sleeveRows: b.sleeveRows ? 0 : 1 }),
          <div className="space-y-3">
            <div className="flex flex-wrap gap-1.5">
              {([1, 2] as const).map((n) => (
                <button key={n} onClick={() => onChange({ sleeveRows: n, sleeveFromCm: Math.min(b.sleeveFromCm, bisSleeveMaxCm({ ...b, sleeveRows: n })) })} className={chip(b.sleeveRows === n)}>
                  {n} baris
                </button>
              ))}
            </div>
            <Slider
              label="Dari ujung lengan"
              value={Math.min(b.sleeveFromCm, sleeveMax)}
              min={0}
              max={sleeveMax}
              step={0.5}
              format={(v) => (v ? cmLabel(v) : 'Tepat di bibir lengan')}
              onChange={(v) => onChange({ sleeveFromCm: v }, true)}
              onCommit={onCommit}
            />
            {b.sleeveRows === 2 && (
              <Slider
                label="Jarak antar-baris"
                value={b.sleeveGapCm}
                min={O.gapCm.min}
                max={O.gapCm.max}
                step={O.gapCm.step}
                format={cmLabel}
                onChange={(v) => onChange({ sleeveGapCm: v }, true)}
                onCommit={onCommit}
              />
            )}
          </div>,
        )}
      </div>

      <div className="mt-7">
        <Label>Warna & lebar (semua bis)</Label>
        <div className="space-y-4 rounded-2xl border border-border bg-card px-3 py-3">
          <div className="flex flex-wrap items-center gap-2">
            <ColorPick label="Warna bis" value={b.color} onPreview={(hex) => onChange({ color: hex }, true)} onCommit={onCommit} />
            {b.color.toLowerCase() !== DEFAULT_BIS.color && (
              <button onClick={() => onChange({ color: DEFAULT_BIS.color })} className={chip(false)}>
                Abu-abu muda (bawaan)
              </button>
            )}
          </div>
          <Slider
            label="Lebar bis"
            value={b.widthCm}
            min={O.widthCm.min}
            max={O.widthCm.max}
            step={O.widthCm.step}
            format={(v) => ((b.pocketsTop || b.pocketsBottom) && v > O.pocketMaxCm ? `${cmLabel(v)} (saku ${cmLabel(O.pocketMaxCm)})` : cmLabel(v))}
            onChange={(v) => onChange({ widthCm: v }, true)}
            onCommit={onCommit}
          />
        </div>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------
// Tambah logo / teks / preset
// ---------------------------------------------------------------
/** Judul langkah bernomor (urutan pilihan PDH 3D). */
function StepHead({ n, children }: { n: number; children: ReactNode }) {
  return (
    <div className="flex items-center gap-2.5">
      <span className="grid size-6 shrink-0 place-items-center rounded-full bg-foreground text-[0.7rem] font-semibold text-background tabular-nums">{n}</span>
      <h4 className="text-sm font-medium">{children}</h4>
    </div>
  )
}

export function AddPanel({
  onUpload,
  onText,
  onName,
  onFlag,
  place,
}: {
  onUpload: (files: File[]) => void
  onText: () => void
  onName: () => void
  onFlag: () => void
  /** PDH 3D: letak gambar baru (titik cetak); kosong = titik yang cocok otomatis. */
  place?: { zones: PrintZone[]; value: string; onChange: (id: string) => void }
}) {
  const input = useRef<HTMLInputElement>(null)
  return (
    <div>
      <PanelTitle hint="Logo PNG transparan paling rapi. Logo berlatar putih bisa dibersihkan otomatis.">Tambah desain</PanelTitle>
      {place && (
        <div className="mb-4 space-y-3">
          <StepHead n={1}>Jenis gambar & letaknya</StepHead>
          <label className="block">
            <span className="mb-1.5 block text-xs text-muted-foreground">Letak</span>
            <select
              value={place.value}
              onChange={(e) => place.onChange(e.target.value)}
              className="h-10 w-full cursor-pointer rounded-full border border-border bg-card px-3.5 text-sm outline-none focus:border-foreground/50"
            >
              <option value="">Otomatis (titik yang cocok)</option>
              {(['front', 'back', 'left', 'right'] as ViewSide[]).map((s) => {
                const zs = place.zones.filter((z) => z.side === s)
                return zs.length ? (
                  <optgroup key={s} label={SIDE_LABEL[s]}>
                    {zs.map((z) => (
                      <option key={z.id} value={z.id}>
                        {z.name}
                        {z.maxSizeCm ? ` · ${z.maxSizeCm}` : ''}
                      </option>
                    ))}
                  </optgroup>
                ) : null
              })}
            </select>
          </label>
        </div>
      )}
      <button
        onClick={() => input.current?.click()}
        className="group flex w-full cursor-pointer flex-col items-center gap-2 rounded-3xl border border-dashed border-foreground/25 bg-card px-4 py-7 text-center transition-colors hover:border-foreground/60"
      >
        <span className="grid size-11 place-items-center rounded-full bg-foreground text-background transition-transform duration-300 group-hover:-translate-y-0.5">
          <Upload className="size-5" />
        </span>
        <span className="text-sm font-medium">Unggah logo</span>
        <span className="text-xs text-muted-foreground">PNG, JPG, atau SVG · bisa seret ke kanvas</span>
      </button>
      <input
        ref={input}
        type="file"
        accept="image/*"
        multiple
        hidden
        onChange={(e) => {
          const files = [...(e.target.files ?? [])]
          if (files.length) onUpload(files)
          e.target.value = ''
        }}
      />
      <div className="mt-3 grid grid-cols-3 gap-2">
        <QuickTile icon={<Type />} label="Teks" onClick={onText} />
        <QuickTile icon={<UserRound />} label="Nama dada" onClick={onName} />
        <QuickTile icon={<Flag />} label="Bendera" onClick={onFlag} />
      </div>
      {place && (
        <p className="mt-4 text-xs leading-relaxed text-muted-foreground">
          Setelah gambar masuk, pilih tekniknya (sablon atau bordir), lalu ukuran dan posisinya di panel gambar.
        </p>
      )}
    </div>
  )
}

function QuickTile({ icon, label, onClick }: { icon: ReactNode; label: string; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="flex cursor-pointer flex-col items-center gap-1.5 rounded-2xl border border-border bg-card px-2 py-3.5 text-xs transition-colors hover:border-foreground/40 [&_svg]:size-[1.1rem] [&_svg]:text-foreground/70"
    >
      {icon}
      {label}
    </button>
  )
}

// ---------------------------------------------------------------
// Titik cetak
// ---------------------------------------------------------------

// ---------------------------------------------------------------
// Daftar lapisan
// ---------------------------------------------------------------
export function LayersPanel({
  layers,
  selectedId,
  product,
  onSelect,
  onPatch,
  onMove,
  onDuplicate,
  onRemove,
}: {
  layers: DesignLayer[]
  selectedId: string | null
  product: Product
  onSelect: (l: DesignLayer) => void
  onPatch: (id: string, patch: Partial<DesignLayer>) => void
  onMove: (id: string, dir: 1 | -1) => void
  onRemove: (id: string) => void
  onDuplicate: (id: string) => void
}) {
  return (
    <div>
      <PanelTitle hint="Urutan paling atas tampil paling depan. Ketuk untuk mengubah.">Desain terpasang</PanelTitle>
      {layers.length === 0 && <p className="rounded-2xl border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">Belum ada logo atau teks.</p>}
      <div className="space-y-1.5">
        {[...layers].reverse().map((l) => {
          const price = layerPrice(l, product)
          return (
            <div
              key={l.id}
              onClick={() => onSelect(l)}
              className={cn(
                'flex cursor-pointer items-center gap-3 rounded-2xl border px-2.5 py-2 transition-colors',
                selectedId === l.id ? 'border-foreground' : 'border-border bg-card hover:border-foreground/35',
                l.hidden && 'opacity-55',
              )}
            >
              <span className="grid size-10 shrink-0 place-items-center overflow-hidden rounded-xl bg-foreground/[0.05]">
                {l.type === 'image' ? (
                  <img src={l.src} alt="" className="max-h-8 max-w-8 object-contain" />
                ) : l.type === 'pita' ? (
                  <span className={cn('rounded-[2px] bg-[linear-gradient(135deg,#d9dadc,#9ea1a6)]', l.orient === 'tegak' ? 'h-7 w-2' : 'h-2 w-7')} />
                ) : (
                  <span className="text-sm font-semibold" style={{ fontFamily: l.font, color: l.color === '#ffffff' ? '#999' : l.color }}>
                    Aa
                  </span>
                )}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm">{l.type === 'text' ? l.text.split('\n')[0] : l.name}</span>
                <span className="block truncate text-[0.7rem] text-muted-foreground">
                  {SIDE_LABEL[l.side]} · {l.type === 'pita' ? `${cmLabel(l.lengthCm)} ${l.orient}` : techniqueLabel(l)} · {rupiah(price.price)}
                </span>
              </span>
              <span className="flex shrink-0 items-center" onClick={(e) => e.stopPropagation()}>
                <IconBtn label={l.hidden ? 'Tampilkan' : 'Sembunyikan'} onClick={() => onPatch(l.id, { hidden: !l.hidden })}>
                  {l.hidden ? <EyeOff /> : <Eye />}
                </IconBtn>
                <IconBtn label="Gandakan (ukuran sama)" onClick={() => onDuplicate(l.id)}>
                  <Copy />
                </IconBtn>
                <IconBtn label="Naikkan" onClick={() => onMove(l.id, 1)}>
                  <ArrowUp />
                </IconBtn>
                <IconBtn label="Turunkan" onClick={() => onMove(l.id, -1)}>
                  <ArrowDown />
                </IconBtn>
                <IconBtn label="Hapus" onClick={() => onRemove(l.id)}>
                  <Trash2 />
                </IconBtn>
              </span>
            </div>
          )
        })}
      </div>
    </div>
  )
}

/** Pindah ke titik cetak (pengganti menu Posisi): pilihan dikelompokkan per sisi, harga titik ikut tampil. */
function ZoneSelect({ zones, layer, onPlace }: { zones: PrintZone[]; layer: DesignLayer; onPlace: (zone: PrintZone) => void }) {
  if (!zones.length) return null
  const current = zoneAt(layer, zones)
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs text-muted-foreground">Pindah ke titik cetak</span>
      <select
        value={current?.id ?? ''}
        onChange={(e) => {
          const z = zones.find((x) => x.id === e.target.value)
          if (z) onPlace(z)
        }}
        className="h-10 w-full cursor-pointer rounded-full border border-border bg-card px-3.5 text-sm outline-none focus:border-foreground/50"
      >
        <option value="" disabled>
          Di luar titik cetak
        </option>
        {(['front', 'back', 'left', 'right'] as ViewSide[]).map((s) => {
          const zs = zones.filter((z) => z.side === s)
          return zs.length ? (
            <optgroup key={s} label={SIDE_LABEL[s]}>
              {zs.map((z) => (
                <option key={z.id} value={z.id}>
                  {z.name}
                  {z.maxSizeCm ? ` · maks. ${z.maxSizeCm}` : ''} · {rupiah(z.price)}
                </option>
              ))}
            </optgroup>
          ) : null
        })}
      </select>
    </label>
  )
}

function IconBtn({ label, onClick, children, active }: { label: string; onClick: () => void; children: ReactNode; active?: boolean }) {
  return (
    <button
      title={label}
      aria-label={label}
      onClick={onClick}
      className={cn(
        'grid size-8 cursor-pointer place-items-center rounded-full text-foreground/55 transition-colors hover:bg-foreground/[0.06] hover:text-foreground [&_svg]:size-3.5',
        active && 'bg-foreground text-background hover:bg-foreground/85 hover:text-background',
      )}
    >
      {children}
    </button>
  )
}

// ---------------------------------------------------------------
// Ubah lapisan terpilih
// ---------------------------------------------------------------
const TEXT_COLORS = ['#ffffff', '#0a0a0c', '#c9a227', '#b91c1c', '#1e293b', '#9ca3af']

const BLENDS: { key?: ImageBlend; label: string; hint: string }[] = [
  { label: 'Biasa', hint: 'Asli' },
  { key: 'multiply', label: 'Hapus putih', hint: 'Multiply' },
  { key: 'screen', label: 'Hapus hitam', hint: 'Screen' },
]

/** Latar gambar: putih/hitam bawaan gambar meresap ke kain (seperti mode campuran layer). */
function BlendPicker({ layer, onBlend }: { layer: ImageLayer; onBlend: (blend?: ImageBlend) => void }) {
  return (
    <div className="space-y-2">
      <p className="text-xs text-muted-foreground">Latar gambar</p>
      <div className="grid grid-cols-3 gap-1.5">
        {BLENDS.map((b) => (
          <button
            key={b.key ?? 'normal'}
            onClick={() => onBlend(b.key)}
            aria-pressed={layer.blend === b.key}
            className={cn(
              'min-h-9 cursor-pointer rounded-2xl border px-2 py-1.5 text-xs leading-tight transition-colors',
              layer.blend === b.key ? 'border-foreground bg-foreground text-background' : 'border-foreground/12 hover:border-foreground/35',
            )}
          >
            {b.label}
            <span className="block pt-0.5 text-[0.65rem] opacity-60">{b.hint}</span>
          </button>
        ))}
      </div>
    </div>
  )
}

export function LayerProps({
  layer,
  product,
  onPreview,
  onCommit,
  onPatch,
  onRemove,
  onDuplicate,
  onBlend,
  onFinish,
  onPlace,
}: {
  layer: DesignLayer
  product: Product
  onPreview: (patch: Partial<DesignLayer>) => void
  onCommit: () => void
  onPatch: (patch: Partial<DesignLayer>) => void
  onRemove: () => void
  onDuplicate: () => void
  /** Campuran latar gambar (kosong = biasa). */
  onBlend: (blend?: ImageBlend) => void
  /** PDH 3D: ganti teknik rinci (kosong = tanpa efek). Ada = panel memakai urutan langkah 1–4. */
  onFinish?: (finish?: Finish) => void
  /** Pindahkan desain ke titik cetak. */
  onPlace: (zone: PrintZone) => void
}) {
  const [advanced, setAdvanced] = useState(false)
  const steps = !!onFinish
  const price = layerPrice(layer, product)
  const cmPerUnit = product.model3d ? polaWidth(product.model3d, layer.side) : 0
  if (layer.type === 'pita' && product.model3d)
    return (
      <PitaProps
        layer={layer}
        polaCm={{ w: cmPerUnit, h: cmPerUnit * polaAspect(product.model3d, layer.side) }}
        price={price}
        onPreview={onPreview}
        onCommit={onCommit}
        onPatch={onPatch}
        onRemove={onRemove}
        onDuplicate={onDuplicate}
      />
    )
  const tech = (t: Technique) => (
    <button
      onClick={() => onPatch({ technique: t })}
      className={cn(
        'h-9 flex-1 cursor-pointer rounded-full text-sm transition-colors',
        layer.technique === t ? 'bg-foreground text-background' : 'text-foreground/60 hover:text-foreground',
      )}
    >
      {t === 'bordir' ? 'Bordir' : 'Sablon'}
    </button>
  )
  return (
    <div className="space-y-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[0.68rem] font-medium tracking-[0.18em] text-muted-foreground uppercase">{layer.type === 'image' ? 'Logo' : 'Teks'} terpilih</p>
          <p className="mt-1 truncate font-display text-2xl leading-none">{layer.type === 'text' ? layer.text.split('\n')[0] || 'Teks' : layer.name}</p>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <button
            onClick={onDuplicate}
            title="Gandakan (Ctrl+D): salinan dengan ukuran, teknik dan warna yang sama"
            aria-label="Gandakan"
            className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border border-border px-3 text-xs font-medium transition-colors hover:border-foreground/40 lg:max-xl:px-2.5 [&_svg]:size-3.5"
          >
            {/* Panel kanan tablet mendatar sempit: ikon saja, nama lapisan tetap terbaca */}
            <Copy /> <span className="lg:max-xl:hidden">Gandakan</span>
          </button>
          <IconBtn label="Hapus (Delete)" onClick={onRemove}>
            <Trash2 />
          </IconBtn>
        </div>
      </div>

      {steps && onFinish ? (
        <FinishSteps
          layer={layer}
          cmPerUnit={cmPerUnit}
          extras={product.finishPrices}
          onPreview={onPreview}
          onCommit={onCommit}
          onPatch={onPatch}
          onFinish={onFinish}
          onBlend={onBlend}
        />
      ) : (
        <>
          <div className="flex rounded-full border border-foreground/12 p-0.5">
            {tech('sablon')}
            {tech('bordir')}
          </div>

          {layer.type === 'text' && <TextFields layer={layer} cmPerUnit={cmPerUnit} onPreview={onPreview} onCommit={onCommit} onPatch={onPatch} />}

          {cmPerUnit ? (
            // Model 3D: ukuran dalam cm sesungguhnya (1,0 = selebar pola sisi itu)
            <Slider label="Lebar" value={Math.round(layer.w * cmPerUnit)} min={2} max={Math.round(cmPerUnit)} suffix=" cm" onChange={(v) => onPreview({ w: v / cmPerUnit })} onCommit={onCommit} />
          ) : (
            <Slider label="Ukuran" value={Math.round(layer.w * 100)} min={3} max={100} suffix="%" onChange={(v) => onPreview({ w: v / 100 })} onCommit={onCommit} />
          )}

          {layer.type === 'image' && <BlendPicker layer={layer} onBlend={onBlend} />}
        </>
      )}

      <ZoneSelect zones={product.printZones} layer={layer} onPlace={onPlace} />

      <div className="flex items-center justify-between rounded-2xl bg-foreground/[0.04] px-3.5 py-3 text-sm">
        <span className="min-w-0 truncate text-muted-foreground">{price.label}</span>
        <span className="shrink-0 font-medium tabular-nums">{rupiah(price.price)}/pcs</span>
      </div>

      <div>
        <button onClick={() => setAdvanced((a) => !a)} className="flex w-full cursor-pointer items-center justify-between py-1 text-xs font-medium tracking-[0.18em] text-muted-foreground uppercase hover:text-foreground">
          Alat lanjutan
          <ChevronDown className={cn('size-4 transition-transform', advanced && 'rotate-180')} />
        </button>
        {advanced && (
          <div className="mt-3 space-y-4 animate-in fade-in slide-in-from-top-1 duration-200">
            {!steps && <Slider label="Putar" value={Math.round(layer.rotation)} min={-180} max={180} suffix="°" onChange={(v) => onPreview({ rotation: v })} onCommit={onCommit} />}
            <Slider label="Transparansi" value={Math.round(layer.opacity * 100)} min={10} max={100} suffix="%" onChange={(v) => onPreview({ opacity: v / 100 })} onCommit={onCommit} />
            <div className="flex gap-2">
              <Button variant="outline" size="sm" className="flex-1" onClick={() => onPatch({ flipX: !layer.flipX })}>
                <FlipHorizontal2 /> Cermin
              </Button>
              <Button variant="outline" size="sm" className="flex-1" onClick={() => onPatch({ locked: !layer.locked })}>
                {layer.locked ? <LockOpen /> : <Lock />} {layer.locked ? 'Buka kunci' : 'Kunci'}
              </Button>
            </div>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" className="flex-1" onClick={() => onPatch({ x: 0.5 })}>
                Tengahkan
              </Button>
              <Button variant="outline" size="sm" className="flex-1" onClick={() => onPatch({ rotation: 0 })}>
                Luruskan
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------
// Potongan pita reflektif / bis kain (PDH): 1 arah · 2 panjang & posisi. Lebar, tepi & warnanya di menu Pita.
// ---------------------------------------------------------------
function PitaProps({
  layer,
  polaCm,
  price,
  onPreview,
  onCommit,
  onPatch,
  onRemove,
  onDuplicate,
}: {
  layer: ReflectiveLayer
  /** Ukuran kotak pola tempat pita (cm). */
  polaCm: { w: number; h: number }
  price: { label: string; price: number }
  onPreview: (patch: Partial<DesignLayer>) => void
  onCommit: () => void
  onPatch: (patch: Partial<DesignLayer>) => void
  onRemove: () => void
  onDuplicate: () => void
}) {
  const L = REFLECTIVE_OPTIONS.lengthCm
  const tegak = layer.orient === 'tegak'
  const name = layer.cloth ? 'bis' : 'pita'
  // Penggeser sampai ukuran pola tempatnya (lebih panjang pun boleh: terpotong di jahitan); kotak angka tanpa batas atas
  const sliderMax = Math.ceil(Math.max(tegak ? polaCm.h : polaCm.w, layer.lengthCm))
  const length = (v: number) => ({ lengthCm: v, w: v / polaCm.w })
  const [typed, setTyped] = useState<string | null>(null)
  return (
    <div className="space-y-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[0.68rem] font-medium tracking-[0.18em] text-muted-foreground uppercase">{layer.cloth ? 'Bis kain' : 'Pita reflektif'} terpilih</p>
          <p className="mt-1 font-display text-2xl leading-tight">
            {tegak ? 'Tegak' : 'Mendatar'} <span className="whitespace-nowrap">{cmLabel(layer.lengthCm)}</span>
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <button
            onClick={onDuplicate}
            title="Gandakan (Ctrl+D): salinan dengan ukuran, teknik dan warna yang sama"
            aria-label="Gandakan"
            className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border border-border px-3 text-xs font-medium transition-colors hover:border-foreground/40 lg:max-xl:px-2.5 [&_svg]:size-3.5"
          >
            {/* Panel kanan tablet mendatar sempit: ikon saja, nama lapisan tetap terbaca */}
            <Copy /> <span className="lg:max-xl:hidden">Gandakan</span>
          </button>
          <IconBtn label="Hapus (Delete)" onClick={onRemove}>
            <Trash2 />
          </IconBtn>
        </div>
      </div>

      <section className="space-y-3">
        <StepHead n={1}>Arah</StepHead>
        <div className="flex rounded-full border border-foreground/12 p-0.5">
          {REFLECTIVE_OPTIONS.orientations.map((o) => (
            <button
              key={o.id}
              onClick={() => onPatch({ orient: o.id, rotation: o.id === 'tegak' ? 90 : 0 })}
              className={cn(
                'h-9 flex-1 cursor-pointer rounded-full text-sm transition-colors',
                layer.orient === o.id ? 'bg-foreground text-background' : 'text-foreground/60 hover:text-foreground',
              )}
            >
              {o.name}
            </button>
          ))}
        </div>
        <p className="text-xs leading-relaxed text-muted-foreground">
          {layer.side === 'left' || layer.side === 'right'
            ? 'Di lengan: mendatar melingkari sebagian lengan, tegak memanjang sepanjang lengan.'
            : `Mendatar atau tegak pada pola. ${layer.cloth ? 'Bis' : 'Pita'} lewat di bawah saku dan tutup saku.`}
        </p>
      </section>

      <section className="space-y-3">
        <StepHead n={2}>Panjang dan posisi</StepHead>
        <div className="flex items-end gap-2">
          <div className="min-w-0 flex-1">
            <Slider
              label="Panjang"
              value={Math.min(layer.lengthCm, sliderMax)}
              min={L.min}
              max={sliderMax}
              step={L.step}
              format={cmLabel}
              onChange={(v) => onPreview(length(v))}
              onCommit={onCommit}
            />
          </div>
          <label className="flex h-9 shrink-0 items-center gap-1 rounded-full border border-foreground/12 bg-card px-3 text-sm">
            <input
              type="text"
              inputMode="decimal"
              aria-label={`Panjang ${name} (cm)`}
              value={typed ?? String(layer.lengthCm).replace('.', ',')}
              onChange={(e) => {
                setTyped(e.target.value)
                const v = parseFloat(e.target.value.replace(',', '.'))
                if (v >= L.min) onPreview(length(Math.round(v * 10) / 10))
              }}
              onBlur={() => {
                setTyped(null)
                onCommit()
              }}
              onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
              className="w-12 bg-transparent text-right tabular-nums outline-none"
            />
            <span className="text-muted-foreground">cm</span>
          </label>
        </div>
        <p className="text-xs leading-relaxed text-muted-foreground">
          Panjang bebas (paling kecil {L.min} cm). {layer.cloth ? 'Bis' : 'Pita'} yang lebih panjang dari polanya terpotong di jahitan. {layer.cloth ? 'Lebar dan warnanya diatur di menu Pita, berlaku untuk semua bis kain.' : 'Lebar pita dan tepi stabilo diatur di menu Pita, berlaku untuk semua pita.'}
        </p>
        <p className="text-xs leading-relaxed text-muted-foreground">
          {isTouch
            ? `Untuk memindahkan: ketuk ${name}nya dulu, lalu geser ${name} itu.`
            : `Untuk memindahkan: pilih ${name}nya dulu, lalu seret ${name} itu.`}
        </p>
      </section>

      <div className="flex items-center justify-between rounded-2xl bg-foreground/[0.04] px-3.5 py-3 text-sm">
        <span className="min-w-0 truncate text-muted-foreground">{price.label}</span>
        <span className="shrink-0 font-medium tabular-nums">{rupiah(price.price)}/pcs</span>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------
// Urutan pilihan PDH 3D: 1 gambar/teks · 2 teknik (+ latar emblem) · 3 bordir tiap warna · 4 ukuran & posisi
// ---------------------------------------------------------------
function FinishSteps({
  layer,
  cmPerUnit,
  extras,
  onPreview,
  onCommit,
  onPatch,
  onFinish,
  onBlend,
}: {
  layer: DesignLayer
  cmPerUnit: number
  /** Tambahan harga per teknik (Dasbor Admin). */
  extras?: Partial<Record<Finish, number>>
  onPreview: (patch: Partial<DesignLayer>) => void
  onCommit: () => void
  onPatch: (patch: Partial<DesignLayer>) => void
  onFinish: (finish?: Finish) => void
  /** Campuran latar gambar (kosong = biasa). */
  onBlend: (blend?: ImageBlend) => void
}) {
  const embroidery = isEmbroidery(layer.finish)
  const colors = stitchColorsOf(layer) ?? []
  const patchStyle = layer.patch ?? DEFAULT_PATCH
  const thread = layer.threadSize ?? 'sedang'
  const setColorAt = (i: number, p: Partial<StitchColor>, live = false) => {
    const next = colors.map((c, j) => (j === i ? { ...c, ...p } : c))
    if (live) onPreview({ stitchColors: next })
    else onPatch({ stitchColors: next })
  }
  const option = (key: Finish | undefined, label: string) => {
    const extra = key ? (extras?.[key] ?? 0) : 0
    return (
      <button
        key={key ?? 'none'}
        onClick={() => onFinish(key)}
        className={cn(
          'min-h-9 cursor-pointer rounded-2xl border px-3 py-2 text-left text-xs leading-tight transition-colors',
          layer.finish === key ? 'border-foreground bg-foreground text-background' : 'border-foreground/12 hover:border-foreground/35',
        )}
      >
        {label}
        {extra > 0 && <span className="block pt-0.5 text-[0.68rem] tabular-nums opacity-60">+{rupiah(extra)}</span>}
      </button>
    )
  }
  return (
    <div className="space-y-6">
      <section className="space-y-3">
        <StepHead n={1}>{layer.type === 'image' ? 'Gambar' : 'Teks'}</StepHead>
        {layer.type === 'text' ? (
          <TextFields layer={layer} cmPerUnit={cmPerUnit} onPreview={onPreview} onCommit={onCommit} onPatch={onPatch} />
        ) : layer.type === 'image' ? (
          <BlendPicker layer={layer} onBlend={onBlend} />
        ) : null}
      </section>

      <section className="space-y-3">
        <StepHead n={2}>Teknik</StepHead>
        <div className="grid grid-cols-2 gap-1.5">
          {FINISHES.map((f) => option(f, FINISH_LABEL[f]))}
          {option(undefined, 'Tanpa efek')}
        </div>
        {layer.finish === 'bordir_tempel' && (
          <div className="space-y-2 rounded-2xl bg-foreground/[0.04] p-3">
            <p className="text-xs font-medium">Latar emblem</p>
            <div className="flex flex-wrap gap-2">
              <ColorPick label="Kain dasar" value={patchStyle.cloth} onPreview={(v) => onPreview({ patch: { ...patchStyle, cloth: v } })} onCommit={onCommit} />
              <ColorPick label="Benang tepi" value={patchStyle.border} onPreview={(v) => onPreview({ patch: { ...patchStyle, border: v } })} onCommit={onCommit} />
            </div>
          </div>
        )}
      </section>

      {embroidery && (
        <section className="space-y-3">
          <StepHead n={3}>{colors.length > 1 ? 'Jenis bordir tiap warna' : 'Jenis bordir'}</StepHead>
          <div>
            <p className="mb-1.5 text-xs text-muted-foreground">Tebal benang (seluruh gambar)</p>
            <div className="flex rounded-full border border-foreground/12 p-0.5">
              {(Object.keys(THREAD_LABEL) as ThreadSize[]).map((t) => (
                <button
                  key={t}
                  onClick={() => onPatch({ threadSize: t })}
                  className={cn('h-8 flex-1 cursor-pointer rounded-full text-xs transition-colors', thread === t ? 'bg-foreground text-background' : 'text-foreground/60 hover:text-foreground')}
                >
                  {THREAD_LABEL[t]}
                </button>
              ))}
            </div>
          </div>
          {colors.map((c, i) => {
            const raised = c.raised ?? layer.finish === 'bordir_3d'
            return (
              <div key={`${c.hex}-${i}`} className="space-y-2.5 rounded-2xl border border-border bg-card p-3">
                <div className="flex items-center gap-2">
                  <span className="size-5 shrink-0 rounded-full border border-foreground/15" style={{ background: c.hex }} />
                  <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">{colors.length > 1 ? `Warna ${i + 1}` : 'Seluruh gambar'}</span>
                  {layer.type === 'image' && (
                    <ColorPick label="Benang" value={c.thread ?? c.hex} onPreview={(v) => setColorAt(i, { thread: v }, true)} onCommit={onCommit} />
                  )}
                </div>
                {/* Bordir 3D: tusukan satin melintang garis, otomatis — jenis & arah benang tidak bisa dipilih */}
                <div className={cn('flex rounded-full border border-foreground/12 p-0.5', raised && 'opacity-40')} title={raised ? 'Bordir 3D: tusukan satin melintang garis, otomatis' : undefined}>
                  {(Object.keys(STITCH_LABEL) as Stitch[]).map((st) => (
                    <button
                      key={st}
                      disabled={raised}
                      onClick={() => setColorAt(i, { stitch: st })}
                      className={cn(
                        'h-8 flex-1 rounded-full text-xs transition-colors disabled:cursor-default',
                        !raised && 'cursor-pointer',
                        c.stitch === st && !raised ? 'bg-foreground text-background' : 'text-foreground/60 enabled:hover:text-foreground',
                      )}
                    >
                      {STITCH_LABEL[st]}
                    </button>
                  ))}
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs">Timbul (3D)</span>
                  <button
                    role="switch"
                    aria-checked={raised}
                    aria-label={`Bordir 3D ${colors.length > 1 ? `warna ${i + 1}` : ''}`.trim()}
                    onClick={() => setColorAt(i, { raised: !raised })}
                    className={cn('relative h-6 w-11 shrink-0 cursor-pointer rounded-full transition-colors', raised ? 'bg-foreground' : 'bg-foreground/15')}
                  >
                    <span className={cn('absolute top-0.5 left-0.5 size-5 rounded-full bg-background shadow transition-transform', raised && 'translate-x-5')} />
                  </button>
                </div>
                {raised ? (
                  <p className="text-xs text-muted-foreground">Bordir 3D memakai tusukan satin melintang garis, mengikuti tikungan huruf secara otomatis.</p>
                ) : (
                  c.stitch !== 'kontur' && (
                    <Slider label="Arah benang" value={Math.round(c.angle)} min={0} max={180} step={5} suffix="°" onChange={(v) => setColorAt(i, { angle: v }, true)} onCommit={onCommit} />
                  )
                )}
              </div>
            )
          })}
          <p className="text-xs leading-relaxed text-muted-foreground">
            Arsiran untuk bidang lebar, tarikan untuk huruf & garis, kontur mengikuti bentuk tepi. Garis yang lebih tipis dari ±1 mm ditebalkan seperti bordir sungguhan; perbesar PDH untuk melihat helai benangnya.
          </p>
        </section>
      )}

      <section className="space-y-3">
        <StepHead n={embroidery ? 4 : 3}>Ukuran dan posisi</StepHead>
        <Slider label="Lebar" value={Math.round(layer.w * cmPerUnit)} min={2} max={Math.round(cmPerUnit)} suffix=" cm" onChange={(v) => onPreview({ w: v / cmPerUnit })} onCommit={onCommit} />
        <Slider label="Putar" value={Math.round(layer.rotation)} min={-180} max={180} suffix="°" onChange={(v) => onPreview({ rotation: v })} onCommit={onCommit} />
        <p className="text-xs leading-relaxed text-muted-foreground">{isTouch
            ? 'Untuk memindahkan: ketuk gambarnya dulu, lalu geser gambar itu. Geser di tempat lain hanya memutar PDH; dua jari untuk menggeser kanvas.'
            : 'Untuk memindahkan: pilih gambarnya dulu, lalu seret gambar itu. Seret di tempat lain hanya memutar PDH; klik kanan untuk menggeser kanvas.'}</p>
      </section>
    </div>
  )
}

export function ColorPick({ label, value, onPreview, onCommit }: { label: string; value: string; onPreview: (hex: string) => void; onCommit: () => void }) {
  return (
    <label className="relative inline-flex h-8 shrink-0 cursor-pointer items-center gap-2 rounded-full border border-foreground/15 pr-3 pl-1.5 text-xs hover:border-foreground/40">
      <span className="size-5 rounded-full border border-foreground/15" style={{ background: value }} />
      {label}
      <input type="color" value={value} onInput={(e) => onPreview((e.target as HTMLInputElement).value)} onChange={onCommit} className="absolute inset-0 cursor-pointer opacity-0" />
    </label>
  )
}

function TextFields({
  layer,
  cmPerUnit,
  onPreview,
  onCommit,
  onPatch,
}: {
  layer: TextLayer
  cmPerUnit: number
  onPreview: (patch: Partial<TextLayer>) => void
  onCommit: () => void
  onPatch: (patch: Partial<TextLayer>) => void
}) {
  return (
    <div className="space-y-4">
      <textarea
        value={layer.text}
        rows={Math.min(4, layer.text.split('\n').length + 1)}
        onChange={(e) => onPreview({ text: e.target.value })}
        onBlur={onCommit}
        placeholder="Tulis teks…"
        className="w-full resize-none rounded-2xl border border-border bg-card px-3.5 py-3 text-[0.95rem] outline-none focus:border-foreground/50"
      />
      <div className="flex gap-2">
        <select
          value={layer.font}
          onChange={(e) => onPatch({ font: e.target.value })}
          className="h-9 min-w-0 flex-1 cursor-pointer rounded-full border border-border bg-card px-3 text-sm outline-none"
          style={{ fontFamily: layer.font }}
        >
          {TEXT_FONTS.map((f) => (
            <option key={f.family} value={f.family} style={{ fontFamily: f.family }}>
              {f.label}
            </option>
          ))}
        </select>
        <button
          onClick={() => onPatch({ weight: layer.weight === 700 ? 400 : 700 })}
          className={cn('h-9 w-11 cursor-pointer rounded-full border text-sm font-bold', layer.weight === 700 ? 'border-foreground bg-foreground text-background' : 'border-border')}
          aria-pressed={layer.weight === 700}
        >
          B
        </button>
      </div>
      <div className="flex items-center gap-2">
        {TEXT_COLORS.map((c) => (
          <button
            key={c}
            aria-label={`Warna ${c}`}
            onClick={() => onPatch({ color: c })}
            className={cn('size-7 cursor-pointer rounded-full border border-foreground/15', layer.color === c && 'ring-2 ring-foreground ring-offset-2 ring-offset-background')}
            style={{ background: c }}
          />
        ))}
        <label className="relative size-7 cursor-pointer overflow-hidden rounded-full border border-foreground/15 bg-[conic-gradient(red,yellow,lime,cyan,blue,magenta,red)]">
          <input type="color" value={layer.color} onInput={(e) => onPreview({ color: (e.target as HTMLInputElement).value })} onChange={onCommit} className="absolute inset-0 opacity-0" />
        </label>
      </div>
      <Slider label="Jarak huruf" value={Math.round(layer.letterSpacing * 100)} min={-5} max={40} onChange={(v) => onPreview({ letterSpacing: v / 100 })} onCommit={onCommit} />
      <div className="flex items-center justify-between gap-3 rounded-2xl border border-border bg-card px-3 py-2.5">
        <span className="flex min-w-0 items-center gap-3">
          <span className="grid h-6 w-10 shrink-0 place-items-center rounded-[5px] border-2 border-current text-[0.5rem] font-bold" style={{ color: layer.color === '#ffffff' ? undefined : layer.color }}>
            ABC
          </span>
          <span className="min-w-0">
            <span className="block text-sm font-medium">Kotak papan nama</span>
            <span className="block text-xs text-muted-foreground">Garis persegi panjang di sekeliling teks, warnanya ikut teks</span>
          </span>
        </span>
        <button
          role="switch"
          aria-checked={!!layer.box}
          aria-label="Kotak papan nama"
          // Ukuran huruf tetap: lebar layer ikut melebar/menyempit sebesar kotaknya
          onClick={() => {
            const k = textBoxScale(layer)
            onPatch({ box: !layer.box, w: layer.box ? layer.w / k : layer.w * k })
          }}
          className={cn('relative h-6 w-11 shrink-0 cursor-pointer rounded-full transition-colors', layer.box ? 'bg-foreground' : 'bg-foreground/15')}
        >
          <span className={cn('absolute top-0.5 left-0.5 size-5 rounded-full bg-background shadow transition-transform', layer.box && 'translate-x-5')} />
        </button>
      </div>
      {layer.box && <TextBoxSliders layer={layer} cmPerUnit={cmPerUnit} onPreview={onPreview} onCommit={onCommit} />}
    </div>
  )
}

/** Lebar, tinggi, & lengkung sudut kotak papan nama. Ukuran huruf tetap: lebar lapisan ikut kotaknya. */
function TextBoxSliders({
  layer,
  cmPerUnit,
  onPreview,
  onCommit,
}: {
  layer: TextLayer
  cmPerUnit: number
  onPreview: (patch: Partial<TextLayer>) => void
  onCommit: () => void
}) {
  const m = textBoxMetrics(layer)
  // Tinggi huruf dalam satuan lapisan (pecahan lebar pola/foto)
  const letter = layer.w / (m.tw + 2 * m.padX)
  const cm = (units: number) => `${(units * letter * cmPerUnit).toFixed(1).replace('.', ',')} cm`
  const widthOf = (padX: number) => m.tw + 2 * padX
  const heightOf = (padY: number) => m.lines * 1.18 + 2 * padY
  return (
    <div className="space-y-3 rounded-2xl border border-border bg-card px-3 py-3">
      <Slider
        label="Lebar kotak"
        value={Math.round(m.padX * 100)}
        min={10}
        max={300}
        format={(v) => (cmPerUnit ? cm(widthOf(v / 100)) : `${Math.round((widthOf(v / 100) / m.tw) * 100)}%`)}
        onChange={(v) => onPreview({ boxPadX: v / 100, w: letter * widthOf(v / 100) })}
        onCommit={onCommit}
      />
      <Slider
        label="Tinggi kotak"
        value={Math.round(m.padY * 100)}
        min={5}
        max={200}
        format={(v) => (cmPerUnit ? cm(heightOf(v / 100)) : `${Math.round((heightOf(v / 100) / (m.lines * 1.18)) * 100)}%`)}
        onChange={(v) => onPreview({ boxPadY: v / 100 })}
        onCommit={onCommit}
      />
      <Slider
        label="Sudut (lengkung)"
        value={Math.round(m.round * 100)}
        min={0}
        max={100}
        format={(v) => (v === 0 ? 'Siku' : v === 100 ? 'Bulat penuh' : `${v}%`)}
        onChange={(v) => onPreview({ boxRound: v / 100 })}
        onCommit={onCommit}
      />
    </div>
  )
}

export function Slider({
  label,
  value,
  min,
  max,
  step,
  suffix = '',
  format,
  onChange,
  onCommit,
}: {
  label: string
  value: number
  min: number
  max: number
  step?: number
  suffix?: string
  format?: (v: number) => string
  onChange: (v: number) => void
  onCommit: () => void
}) {
  return (
    <label className="block">
      <span className="mb-1.5 flex justify-between text-xs text-muted-foreground">
        {label}
        <span className="text-foreground tabular-nums">
          {format ? format(value) : value}
          {suffix}
        </span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        onPointerUp={onCommit}
        onKeyUp={onCommit}
        className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-foreground/10 accent-foreground"
      />
    </label>
  )
}

export function isImage(l: DesignLayer): l is ImageLayer {
  return l.type === 'image'
}

