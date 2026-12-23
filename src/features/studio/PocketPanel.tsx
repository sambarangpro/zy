// ==========================================================
// Menu Saku (jas almamater): daftar saku terpasang, lalu pengaturan saku yang dipilih.
// Semua pilihan (jenis, sudut, pengunci, batas ukuran) dibaca dari data model, tidak ditulis tetap.
// ==========================================================
import { Plus, RotateCcw, Trash2 } from 'lucide-react'
import type { ReactNode } from 'react'
import type { DesignPockets, PocketColorKey, PocketEntry } from '@/lib/design'
import type { Model3DSpec, PocketPatch } from '@/lib/model3d'
import { fromCenter, hasFlap, mirrored, pocketColorKeys, pocketInfo, pocketKind, pocketName, pocketPlace, pocketSide, pocketSize, POCKET_SLOT, pocketText } from '@/lib/pockets'
import { assetUrl } from '@/lib/assets'
import { rupiah } from '@/lib/format'
import { cn, isTouch } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { ColorPick, Label, PanelTitle, Slider } from './panels'

const cm = (v: number) => `${v.toLocaleString('id-ID', { maximumFractionDigits: 1 })} cm`
const CORNER_PATH: Record<string, string> = { bulat: 'M2 1V7Q2 12 7 12H12', miring: 'M2 1V7L7 12H12', siku: 'M2 1V12H12' }

/** Selisih harga per pcs untuk ditulis di samping pilihan; kosong bila harganya tetap. */
const diff = (n: number) => (n ? `${n > 0 ? '+' : '−'}${rupiah(Math.abs(n))}` : '')

export type PocketSideChoice = 'kiri' | 'kanan' | 'keduanya'

export function PocketPanel({
  model,
  pockets,
  selected: e,
  colors,
  ready,
  note,
  changed,
  cost,
  onSelect,
  onAdd,
  onReset,
  onRemove,
  onChange,
  onSide,
  onSplit,
  onMove,
  onCommit,
}: {
  model: Model3DSpec
  pockets: DesignPockets
  selected: PocketEntry | null
  /** Warna umum (menu Warna), dipakai saku yang tidak diberi warna sendiri. */
  colors: Record<string, string>
  /** Jas 3D sudah tampil; sebelum itu saku belum bisa diubah. */
  ready: boolean
  /** Kabar setelah perubahan, mis. sakunya digeser supaya muat. */
  note: string
  /** Susunannya sudah berbeda dari susunan awal. */
  changed: boolean
  /** Tambahan harga per pcs bila daftar sakunya seperti ini. */
  cost: (list: PocketEntry[]) => number
  onSelect: (id: number | null) => void
  onAdd: () => void
  onReset: () => void
  onRemove: (id: number) => void
  onChange: (patch: PocketPatch, live?: boolean) => void
  onSide: (side: PocketSideChoice) => void
  /** Pasangan kanan & kiri menjadi dua saku yang berdiri sendiri. */
  onSplit: () => void
  onMove: (to: { pola: string; x: number; y: number }) => void
  onCommit: () => void
}) {
  const info = pocketInfo(model)
  const now = cost(pockets.list)
  const addCost = diff(cost([...pockets.list, { jenis: 'bibir', pasangan: false } as PocketEntry]) - now)
  return (
    <div>
      <PanelTitle hint={`Pilih saku di daftar atau ketuk di jas, lalu ${isTouch ? 'geser' : 'seret'} sakunya langsung di jas. Kanan dan kiri dilihat dari pemakainya.`}>Saku</PanelTitle>

      {/* Tetap terlihat saat panel digulir: kabarnya bisa datang dari tombol mana pun */}
      {note && (
        <p role="status" className="sticky top-0 z-10 mb-3 rounded-2xl border border-foreground/15 bg-background px-3 py-2 text-xs leading-relaxed shadow-sm">
          {note}
        </p>
      )}

      <ul className="space-y-1.5">
        {pockets.list.map((p) => {
          const on = p.id === e?.id
          const own = pocketColorKeys(model, p).filter((k) => p.warna?.[k])
          return (
            <li key={p.id} className={cn('flex items-center gap-1 rounded-2xl border transition-colors', on ? 'border-foreground' : 'border-border bg-card hover:border-foreground/35')}>
              <button onClick={() => onSelect(on ? null : p.id)} aria-pressed={on} className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 px-2 py-2 text-left">
                <img src={assetUrl(model.baseUrl + pocketKind(model, p).gambar)} alt="" className="size-10 shrink-0 rounded-xl border border-border object-cover" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm">{pocketName(model, p)}</span>
                  <span className="flex items-center gap-1.5 text-[0.7rem] text-muted-foreground">
                    {pocketPlace(p)}
                    {own.map((k) => (
                      <span key={k} title={info.warna[k]} className="size-3 rounded-full border border-foreground/15" style={{ background: p.warna![k] }} />
                    ))}
                  </span>
                </span>
              </button>
              <button onClick={() => onRemove(p.id)} disabled={!ready} aria-label={`Hapus ${pocketName(model, p)} ${pocketPlace(p)}`} className="mr-1.5 grid size-9 shrink-0 cursor-pointer place-items-center rounded-full text-foreground/50 hover:bg-foreground/5 hover:text-foreground disabled:opacity-40">
                <Trash2 className="size-4" />
              </button>
            </li>
          )
        })}
        {!pockets.list.length && <li className="rounded-2xl border border-dashed border-border px-3 py-4 text-center text-xs text-muted-foreground">Jas ini tanpa saku.</li>}
      </ul>

      <div className="mt-3 flex flex-wrap gap-2">
        <Button variant="outline" size="sm" disabled={!ready} onClick={onAdd}>
          <Plus /> Tambah saku{addCost && ` · ${addCost}`}
        </Button>
        {changed && (
          <Button variant="ghost" size="sm" disabled={!ready} onClick={onReset}>
            <RotateCcw /> Susunan awal
          </Button>
        )}
      </div>

      {e && (
        <PocketFields
          key={e.id}
          model={model}
          pockets={pockets}
          e={e}
          colors={colors}
          price={(patch) => diff(cost(pockets.list.map((p) => (p.id === e.id ? { ...p, ...patch } : p))) - now)}
          onChange={onChange} onSide={onSide} onSplit={onSplit} onMove={onMove} onCommit={onCommit} />
      )}
    </div>
  )
}

const chipClass = (on: boolean) =>
  cn(
    'inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border px-3 text-xs transition-colors',
    on ? 'border-foreground bg-foreground text-background' : 'border-foreground/12 hover:border-foreground/35',
  )

function Choice<T extends string>({ label, options, value, onPick, icon }: { label: string; options: [id: T, name: string, extra?: string][]; value: string; onPick: (v: T) => void; icon?: (v: T) => ReactNode }) {
  return (
    <div>
      <Label>{label}</Label>
      <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-1.5">
        {options.map(([id, name, extra]) => (
          <button key={id} role="radio" aria-checked={value === id} onClick={() => onPick(id)} className={chipClass(value === id)}>
            {icon?.(id)}
            {name}
            {extra && <span className="tabular-nums opacity-65">{extra}</span>}
          </button>
        ))}
      </div>
    </div>
  )
}

function PocketFields({
  model,
  pockets,
  e,
  colors,
  price,
  onChange,
  onSide,
  onSplit,
  onMove,
  onCommit,
}: {
  model: Model3DSpec
  pockets: DesignPockets
  e: PocketEntry
  colors: Record<string, string>
  /** Selisih harga bila saku ini diubah begini (kosong = tetap). */
  price: (patch: Partial<PocketEntry>) => string
  onChange: (patch: PocketPatch, live?: boolean) => void
  onSide: (side: PocketSideChoice) => void
  onSplit: () => void
  onMove: (to: { pola: string; x: number; y: number }) => void
  onCommit: () => void
}) {
  const info = pocketInfo(model)
  const kind = pocketKind(model, e)
  const size = pocketSize(model, e)
  const side: PocketSideChoice = e.pasangan ? 'keduanya' : pocketSide(e.pola)
  /** Tempat siap pakai (untuk sisi kiri); saku kanan memakai cerminnya. */
  const spots = info.tempat.map((t) => ({ ...t, ...(side === 'kanan' ? mirrored(model, t) : {}) }))
  const spot = spots.find((t) => Math.hypot(fromCenter(model, t) - fromCenter(model, e), t.y - e.y) < 2)
  const half = (v: number, up: boolean) => (up ? Math.ceil(v * 2) : Math.floor(v * 2)) / 2
  const { lebar, tinggi } = size.limits
  return (
    <div className="mt-7 space-y-6">
      <div>
        <Label>Jenis saku</Label>
        <div role="radiogroup" aria-label="Jenis saku" className="grid grid-cols-3 gap-2">
          {info.jenis.map((k) => {
            const on = k.id === e.jenis
            const extra = price({ jenis: k.id })
            return (
              <button
                key={k.id}
                role="radio"
                aria-checked={on}
                title={k.keterangan}
                onClick={() => !on && onChange({ jenis: k.id })}
                className={cn('flex cursor-pointer flex-col rounded-2xl border p-1.5 text-center transition-colors', on ? 'border-foreground' : 'border-border bg-card hover:border-foreground/35')}
              >
                <img src={assetUrl(model.baseUrl + k.gambar)} alt="" className="aspect-square w-full rounded-xl object-cover" />
                <span className="mt-1.5 w-full text-[0.68rem] leading-tight">{k.nama}</span>
                {extra && <span className="mt-0.5 w-full text-[0.65rem] leading-tight tabular-nums text-muted-foreground">{extra}</span>}
              </button>
            )
          })}
        </div>
      </div>

      <div className="space-y-2">
        <Choice<PocketSideChoice>
          label="Sisi"
          value={side}
          options={[
            ['kanan', 'Kanan', price({ pasangan: false })],
            ['keduanya', 'Keduanya', price({ pasangan: true })],
            ['kiri', 'Kiri', price({ pasangan: false })],
          ]}
          onPick={onSide}
        />
        {e.pasangan && (
          <button onClick={onSplit} className="cursor-pointer text-xs text-muted-foreground underline underline-offset-4 hover:text-foreground">
            Pisahkan kanan & kiri, supaya bisa berbeda
          </button>
        )}
      </div>

      <div>
        <Label>Letak</Label>
        <div className="flex flex-wrap gap-1.5">
          {spots.map((t) => (
            <button key={t.nama} onClick={() => onMove(t)} aria-pressed={spot === t} className={chipClass(spot === t)}>
              {t.nama}
            </button>
          ))}
        </div>
        <p className="mt-2 text-xs leading-relaxed text-muted-foreground">Atau {isTouch ? 'geser' : 'seret'} sakunya langsung di jas.</p>
      </div>

      {kind.sudut.length > 0 && (
        <Choice
          label="Sudut"
          value={e.sudut}
          options={kind.sudut.map((s) => [s, (info.sudut[s] ?? s).replace(/^Sudut\s+/i, '').replace(/^./, (c) => c.toUpperCase())])}
          onPick={(sudut) => onChange({ sudut })}
          icon={(s) =>
            CORNER_PATH[s] && (
              <svg viewBox="0 0 13 13" className="size-3.5" fill="none" stroke="currentColor" strokeWidth={1.6} aria-hidden>
                <path d={CORNER_PATH[s]} />
              </svg>
            )
          }
        />
      )}
      {kind.tutup.length > 0 && (
        <Choice
          label="Tutup saku"
          value={e.tutup}
          options={[
            ['ada', 'Pakai tutup'],
            ['tanpa', 'Tanpa tutup'],
          ]}
          onPick={(tutup) => onChange({ tutup })}
        />
      )}
      {hasFlap(model, e) && <Choice label="Pengunci tutup" value={e.kunci} options={kind.kunci.map((k) => [k, info.kunci[k] ?? k, price({ kunci: k })])} onPick={(kunci) => onChange({ kunci })} />}

      <div className="space-y-3">
        <Choice label="Ukuran" value={size.custom ? '' : e.ukuran} options={Object.entries(kind.ukuran).map(([id, u]) => [id, u.nama])} onPick={(ukuran) => onChange({ ukuran })} />
        {lebar && <Slider label="Lebar" value={size.width} min={half(lebar[0], true)} max={half(lebar[1], false)} step={0.5} format={cm} onChange={(v) => onChange({ lebar: v }, true)} onCommit={onCommit} />}
        {tinggi && (
          <Slider
            label={kind.area_di === 'tutup' ? 'Panjang tutup' : 'Panjang'}
            value={size.height}
            min={half(tinggi[0] - size.less, true)}
            max={half(tinggi[1] - size.less, false)}
            step={0.5}
            format={cm}
            onChange={(v) => onChange({ tinggi: v + size.less }, true)}
            onCommit={onCommit}
          />
        )}
        <Slider
          label="Kemiringan"
          value={e.putar}
          min={-info.putar_maks}
          max={info.putar_maks}
          step={0.5}
          format={(v) => (v ? `${Math.abs(v).toLocaleString('id-ID')}°, ujung samping ${v > 0 ? 'naik' : 'turun'}` : 'Lurus')}
          onChange={(v) => onChange({ putar: v }, true)}
          onCommit={onCommit}
        />
      </div>

      <div>
        <Label>Warna saku ini saja</Label>
        <div className="space-y-2">
          {pocketColorKeys(model, e).map((k: PocketColorKey) => {
            const own = e.warna?.[k]
            return (
              <div key={k} className="flex flex-wrap items-center gap-2">
                <ColorPick label={info.warna[k]} value={own ?? colors[POCKET_SLOT[k]] ?? '#ffffff'} onPreview={(hex) => onChange({ warna: { [k]: hex } }, true)} onCommit={onCommit} />
                {own ? (
                  <button onClick={() => onChange({ warna: { [k]: null } })} className="cursor-pointer text-xs text-muted-foreground underline underline-offset-4 hover:text-foreground">
                    Ikuti menu Warna
                  </button>
                ) : (
                  <span className="text-xs text-muted-foreground">Mengikuti menu Warna</span>
                )}
              </div>
            )
          })}
        </div>
      </div>

      <p className="rounded-2xl bg-foreground/[0.04] px-3 py-2.5 text-xs leading-relaxed text-muted-foreground">{pocketText(model, pockets, e).detail}</p>
    </div>
  )
}
