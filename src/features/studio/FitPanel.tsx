// Menu Ukuran: daftar orang yang diukur (sama dengan daftar nama di pesanan), masing-masing dengan ukuran baju jadinya.
// Baju di kanvas mengikuti orang yang dipilih.
import { useEffect, useRef, useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { personName, type NameRow } from '@/app/store'
import { Button, Chip } from '@/components/ui/button'
import type { DesignFit, FitId } from '@/lib/fit'
import { PanelTitle } from './panels'

export interface FitField {
  id: FitId
  name: string
  base: number
  min: number
  max: number
}

const show = (n: number) => String(n).replace('.', ',')

interface Props {
  people: NameRow[]
  person: NameRow | undefined
  onSelect: (id: string) => void
  onAdd: () => void
  onRemove: (id: string) => void
  onChange: (id: string, p: Partial<NameRow>) => void
  fields: FitField[]
  /** Ukuran yang janggal, mis. bahu lebih lebar dari dadanya. */
  warning: string | null
}

export function FitPanel({ people, person, onSelect, onAdd, onRemove, onChange, fields, warning }: Props) {
  const index = person ? people.indexOf(person) : -1
  // Daftar panjang: orang yang dipilih atau baru ditambah selalu terlihat
  const list = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const box = list.current
    const chip = box?.querySelector<HTMLElement>('[aria-pressed=true]')
    if (box && chip) box.scrollTo({ left: chip.offsetLeft - box.offsetLeft - box.clientWidth / 2 + chip.clientWidth / 2, top: chip.offsetTop - box.offsetTop - box.clientHeight / 2 + chip.clientHeight / 2 })
  }, [person?.id])
  const set = (id: FitId, cm: number | undefined) => {
    if (!person) return
    const { [id]: _old, ...rest } = person.fit ?? {}
    const fit: DesignFit = cm === undefined ? rest : { ...rest, [id]: cm }
    onChange(person.id, Object.keys(fit).length ? { fit, size: 'Custom' } : { fit: undefined })
  }
  return (
    <div>
      <PanelTitle hint="Untuk pesanan lewat penjahit. Tiap orang punya ukuran dan gambarnya sendiri; desainnya sama untuk semua.">Ukuran per orang</PanelTitle>
      {people.length > 0 && (
        <div ref={list} className="mb-3 flex gap-1.5 max-lg:-mx-1 max-lg:overflow-x-auto max-lg:px-1 max-lg:pb-1 lg:max-h-48 lg:flex-wrap lg:overflow-y-auto">
          {people.map((r, i) => (
            <Chip key={r.id} active={r === person} onClick={() => onSelect(r.id)} className="max-w-44">
              <span className="truncate">{personName(r, i)}</span>
            </Chip>
          ))}
        </div>
      )}
      <Button variant="outline" size="sm" className="w-full" onClick={onAdd}>
        <Plus /> Tambah orang
      </Button>

      {person && (
        <div className="mt-5" key={person.id}>
          <div className="flex items-end gap-2">
            <label className="block min-w-0 flex-1">
              <span className="mb-1.5 block text-xs text-muted-foreground">Nama</span>
              <input
                value={person.name}
                placeholder={personName({ ...person, name: '' }, index)}
                onChange={(e) => onChange(person.id, { name: e.target.value })}
                className="h-10 w-full rounded-2xl border border-border bg-card px-3 text-sm outline-none focus:border-foreground/50"
              />
            </label>
            <Button variant="ghost" size="icon-sm" className="mb-0.5" aria-label={`Hapus ${personName(person, index)}`} onClick={() => (!person.fit || confirm(`Hapus ${personName(person, index)} beserta ukurannya?`)) && onRemove(person.id)}>
              <Trash2 />
            </Button>
          </div>
          <p className="mt-3 mb-3 text-xs leading-relaxed text-muted-foreground">
            Isi ukuran baju jadi dalam cm, bukan ukuran badan. Yang kosong memakai ukuran L.
            {!person.fit && person.size !== 'Custom' && ` Sekarang ${personName(person, index)} memakai ukuran ${person.size}.`}
          </p>
          <div className="grid grid-cols-2 gap-x-3 gap-y-3 lg:grid-cols-1">
            {fields.map((f) => (
              <FitInput key={f.id} field={f} value={person.fit?.[f.id]} onChange={(cm) => set(f.id, cm)} />
            ))}
          </div>
          {warning && (
            <p role="alert" className="mt-3 rounded-2xl border border-destructive/40 px-3 py-2 text-xs leading-relaxed text-destructive">
              {warning}
            </p>
          )}
          <Button variant="outline" size="sm" className="mt-4 w-full" disabled={!person.fit} onClick={() => onChange(person.id, { fit: undefined })}>
            Kosongkan ukurannya
          </Button>
        </div>
      )}
    </div>
  )
}

function FitInput({ field: f, value: saved, onChange }: { field: FitField; value: number | undefined; onChange: (cm: number | undefined) => void }) {
  // Ukuran dari model lain yang di luar batas model ini (mis. lengan panjang di kemeja pendek) tidak dipakai
  const value = saved !== undefined && saved >= f.min && saved <= f.max ? saved : undefined
  // Selama diketik tulisannya disimpan apa adanya; sesudah selesai mengikuti yang tersimpan
  const [draft, setDraft] = useState<string | null>(null)
  const parse = (t: string) => Math.round(Number(t.replace(',', '.')) * 10) / 10
  const n = draft ? parse(draft) : undefined
  const wrong = !!draft && !(n! >= f.min && n! <= f.max)
  const type = (t: string) => {
    const text = t.replace(/[^\d.,]/g, '')
    setDraft(text)
    const v = parse(text)
    if (!text) onChange(undefined)
    else if (v >= f.min && v <= f.max) onChange(v)
  }
  return (
    <label className="block lg:grid lg:grid-cols-[1fr_7rem] lg:items-center lg:gap-x-3">
      <span className="mb-1.5 block text-xs text-muted-foreground lg:mb-0 lg:text-sm lg:text-foreground">{f.name}</span>
      <span className={`flex h-10 items-center rounded-2xl border bg-card px-3 text-sm focus-within:border-foreground/50 ${wrong ? 'border-destructive' : 'border-border'}`}>
        <input
          inputMode="decimal"
          aria-label={`${f.name} (cm)`}
          aria-invalid={wrong}
          placeholder={show(f.base)}
          value={draft ?? (value === undefined ? '' : show(value))}
          onChange={(e) => type(e.target.value)}
          onFocus={(e) => e.target.select()}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
          onBlur={() => setDraft(null)}
          className="w-full min-w-0 bg-transparent tabular-nums outline-none placeholder:text-foreground/35"
        />
        <span className="text-xs text-muted-foreground">cm</span>
      </span>
      {wrong && (
        <span role="alert" className="mt-1 block text-xs text-destructive lg:col-span-2 lg:text-right">
          Isi antara {f.min} dan {f.max} cm.
        </span>
      )}
    </label>
  )
}
