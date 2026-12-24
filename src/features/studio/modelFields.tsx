// ==========================================================
// Isian yang sama di menu Model rompi dan PDH: kartu bergambar, baris bersakelar, dan ventilasi punggung.
// ==========================================================
import type { ReactNode } from 'react'
import type { VestVent, DesignVest } from '@/lib/design'
import { cm, type Model3DSpec, type VentPatch } from '@/lib/model3d'
import type { VestInfo } from '@/lib/vest'
import { rupiah } from '@/lib/format'
import { cn } from '@/lib/utils'
import { Choice, ColorPick, Label, Slider, Toggle } from './panels'

/** "+Rp 5.000"; kosong bila tanpa tambahan harga. */
export const plus = (n?: number) => (n ? `+${rupiah(n)}` : '')

/** Kartu bergambar (kain, kerah). */
export function PictureChoice({ label, items, value, columns, picture = 'aspect-square', disabled, onPick }: { label: string; items: { id: string; name: string; hint: string; image: string; extra?: string }[]; value: string; columns: string; picture?: string; disabled: boolean; onPick: (id: string) => void }) {
  return (
    <div>
      <Label>{label}</Label>
      <div role="radiogroup" aria-label={label} className={cn('grid gap-2', columns)}>
        {items.map((k) => {
          const on = k.id === value
          return (
            <button
              key={k.id}
              role="radio"
              aria-checked={on}
              title={k.hint}
              disabled={disabled}
              onClick={() => !on && onPick(k.id)}
              className={cn('flex cursor-pointer flex-col rounded-2xl border p-1.5 text-center transition-colors disabled:cursor-wait', on ? 'border-foreground' : 'border-border bg-card hover:border-foreground/35')}
            >
              <img src={k.image} alt="" className={cn('w-full rounded-xl object-cover', picture)} />
              <span className="mt-1.5 w-full text-[0.72rem] leading-tight">{k.name}</span>
              {k.extra && <span className="mt-0.5 w-full text-[0.65rem] leading-tight tabular-nums text-muted-foreground">{k.extra}</span>}
            </button>
          )
        })}
      </div>
      <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{items.find((k) => k.id === value)?.hint}</p>
    </div>
  )
}

/** Baris dengan sakelar; isinya muncul saat dinyalakan. */
export function SwitchRow({ title, hint, on, disabled, onToggle, children }: { title: string; hint: string; on: boolean; disabled: boolean; onToggle: () => void; children?: ReactNode }) {
  return (
    <div className="rounded-2xl border border-border bg-card px-3 py-2.5">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-medium">{title}</p>
          <p className="text-xs text-muted-foreground">{hint}</p>
        </div>
        <Toggle on={on} label={title} disabled={disabled} onClick={onToggle} />
      </div>
      {on && children && <div className="mt-3 space-y-3">{children}</div>}
    </div>
  )
}

const VENT_HINT: Record<VestVent, string> = {
  tanpa: 'Celah jalan udara di punggung dengan puring jala di baliknya.',
  utuh: 'Satu bukaan dari ujung ke ujung punggung, tanpa jahitan di tengah.',
  lurus: 'Dua bukaan, kiri dan kanan, dikunci jahitan di tengah.',
  lancip: 'Tepi kain turun meruncing di tengah; bukaannya di kiri dan kanan ujungnya.',
  tegak: 'Dua celah tegak di dekat lubang lengan, kiri dan kanan.',
}

/** Ketinggian ditulis dari ujung bawah baju, seperti ukuran di lembar jahit; di data modelnya diukur dari atas atlas. */
export function hemOf(model: Model3DSpec) {
  const [, top, , height] = model.info.pola.belakang!.rect_cm
  const bottom = top + height
  return { bottom, heightOf: (y: number) => Math.round((bottom - y) * 2) / 2 }
}

export function VentFields({
  model,
  info,
  value: vent,
  upright,
  shift,
  price,
  disabled,
  onChange,
  onCommit,
}: {
  model: Model3DSpec
  /** Nama jenis & batas tinggi celah dari data model. */
  info: VestInfo['ventilasi']
  value: DesignVest['ventilasi']
  /** Celah tegak: batas jarak dari garis tengah dan tinggi tengahnya dari ujung bawah (cm). */
  upright: { x: [number, number]; y: [number, number] }
  /** Sekian cm digeser penampil supaya tidak tertutup pita: masuk (celah tegak) atau turun (celah mendatar). */
  shift: number
  price?: number
  disabled: boolean
  onChange: (patch: VentPatch, live?: boolean) => void
  onCommit: () => void
}) {
  const { bottom, heightOf } = hemOf(model)
  const half = (v: number, up: boolean) => (up ? Math.ceil(v * 2) : Math.floor(v * 2)) / 2
  const toward = vent.jenis === 'tegak' ? ['ke arah tengah', 'ke arah lengan'] : ['ke bawah', 'ke atas']
  return (
    <div className="space-y-3">
      <Choice label={`Ventilasi punggung${price ? ` · ${plus(price)}` : ''}`} value={vent.jenis} options={Object.entries(info.jenis) as [VestVent, string][]} disabled={disabled} onPick={(jenis) => onChange({ jenis })} />
      <p className="text-xs leading-relaxed text-muted-foreground">
        {VENT_HINT[vent.jenis]}
        {vent.jenis !== 'tanpa' && Math.abs(shift) > 0.05 && ` Sekarang digeser ${cm(Math.abs(shift))} ${toward[shift > 0 ? 0 : 1]} supaya tidak tertutup pita; kembali sendiri kalau pitanya dilepas.`}
      </p>
      {(vent.jenis === 'utuh' || vent.jenis === 'lurus' || vent.jenis === 'lancip') && (
        <Slider
          label="Tinggi celah dari ujung bawah"
          value={heightOf(vent[vent.jenis].y)}
          min={half(bottom - info.batas[vent.jenis][1], true)}
          max={half(bottom - info.batas[vent.jenis][0], false)}
          step={0.5}
          format={cm}
          onChange={(h) => onChange({ [vent.jenis]: { y: bottom - h } }, true)}
          onCommit={onCommit}
        />
      )}
      {vent.jenis === 'tegak' && (
        <>
          <Slider label="Panjang celah" value={vent.tegak.panjang} min={info.batas.panjang[0]} max={info.batas.panjang[1]} step={0.5} format={cm} onChange={(panjang) => onChange({ tegak: { panjang } }, true)} onCommit={onCommit} />
          <Slider label="Jarak dari tengah punggung" value={vent.tegak.x} min={upright.x[0]} max={upright.x[1]} step={0.5} format={cm} onChange={(x) => onChange({ tegak: { x } }, true)} onCommit={onCommit} />
          <Slider label="Tengah celah dari ujung bawah" value={heightOf(vent.tegak.y)} min={upright.y[0]} max={upright.y[1]} step={0.5} format={cm} onChange={(h) => onChange({ tegak: { y: bottom - h } }, true)} onCommit={onCommit} />
        </>
      )}
      {vent.jenis !== 'tanpa' && <ColorPick label="Warna puring jala" value={vent.warna} onPreview={(warna) => onChange({ warna }, true)} onCommit={onCommit} />}
    </div>
  )
}
