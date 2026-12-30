// ==========================================================
// Menu Potong (rompi, PDH & kemeja): bentuk siap pakai (hanya kemeja), garis yang digambar sendiri (alatnya juga tampil sebagai bilah di atas kanvas),
// bis di sepanjang garisnya (PDH & kemeja), dan warna tiap potongan kain. Yang dijalankan ada di useCuts.
// ==========================================================
import type { ReactNode } from 'react'
import { Hand, PaintBucket, PencilLine, Trash2, X } from 'lucide-react'
import type { CutPrices, ViewSide } from '@/types'
import { assetUrl } from '@/lib/assets'
import { SWATCHES, swatchOf } from '@/lib/colorGroups'
import type { Design } from '@/lib/design'
import { cutInfo, cutPiping, cutSleeves } from '@/lib/cuts'
import { cm, POLA_SIDE, type CutTool, type Model3DSpec } from '@/lib/model3d'
import { isArm } from '@/lib/pockets'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { cutGroupHint } from './cutOps'
import { plus, SwitchRow } from './modelFields'
import { chipClass, ColorPick, Label, Note, PanelTitle, Slider } from './panels'
import { ToneFields } from './toneFields'
import { TOOL_HINT, type CutActions } from './useCuts'

const TOOLS: { id: CutTool; name: string; short: string; icon: typeof Hand }[] = [
  { id: 'gambar', name: 'Gambar garis', short: 'Gambar', icon: PencilLine },
  { id: 'geser', name: 'Geser garis', short: 'Geser', icon: Hand },
  { id: 'warnai', name: 'Warnai', short: 'Warnai', icon: PaintBucket },
]
const MOST_NOTES = 4

export function CutPanel({
  model,
  cuts,
  actions: a,
  colors,
  bisColor,
  prices,
  note,
  onFace,
  children,
}: {
  model: Model3DSpec
  cuts: Design['cuts']
  actions: CutActions
  /** Warna yang sedang tampil per bagian: potongan tanpa warna sendiri memakainya. */
  colors: Record<string, string>
  /** Warna awal bis di garis potong. */
  bisColor: string
  prices: CutPrices
  note: string
  onFace: (side: ViewSide) => void
  /** Garis jahitan bawaan modelnya, yang juga membagi kainnya. */
  children?: ReactNode
}) {
  const info = cutInfo(model)
  const piping = cutPiping(model)
  const busy = !a.ready
  const notes = cuts?.hasil.catatan ?? []
  const lengthOf = (i: number) => cuts?.hasil.garis[i]?.panjangCm ?? 0
  return (
    <div>
      <PanelTitle hint={`Badan${cutSleeves(model) ? ' dan lengan' : ''} dibagi garis potong, lalu tiap potongan kainnya bisa diberi warna sendiri.`}>Potongan warna</PanelTitle>
      <Note>{note || a.waiting}</Note>
      {!!(prices.piece || prices.piping) && (
        <p className="-mt-2 mb-5 text-xs leading-relaxed text-muted-foreground">
          Tambahan harga per pcs: {[prices.piece && `${plus(prices.piece)} tiap potongan berwarna`, prices.piping && `${plus(prices.piping)} tiap garis berbis`].filter(Boolean).join(', ')}.
        </p>
      )}
      <div className="space-y-7">
        <div>
          <Label>Warna potongan</Label>
          <div className="grid grid-cols-10 gap-1.5">
            {SWATCHES.map((s) => {
              const on = s.hex.toLowerCase() === a.color.toLowerCase()
              return <button key={s.hex} title={`${s.name} · ${s.code}`} aria-label={`Warna potongan ${s.name}`} aria-pressed={on} onClick={() => a.pickColor(s.hex)} className={cn('aspect-square cursor-pointer rounded-full border border-foreground/15 transition-transform hover:scale-110', on && 'ring-2 ring-foreground ring-offset-2 ring-offset-background')} style={{ background: s.hex }} />
            })}
          </div>
          <div className="mt-3 flex items-center gap-3">
            <ColorPick label="Pilih bebas" value={a.color} onPreview={a.pickColor} onCommit={() => {}} />
            <span className="min-w-0 truncate text-xs text-muted-foreground">{swatchOf(a.color)?.name ?? a.color.toUpperCase()}</span>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-muted-foreground">Dipakai {info.bentuk.length > 0 ? 'bentuk siap pakai' : 'garis yang baru digambar'} dan alat Warnai di bawah ini.</p>
        </div>

        {info.bentuk.length > 0 && (
          <div>
            <Label>Bentuk siap pakai</Label>
            <div className="grid grid-cols-4 gap-2 lg:grid-cols-3">
              {info.bentuk.map((b) => {
                const on = a.groups.some((g) => g.shape === b.id)
                return (
                  <button
                    key={b.id}
                    aria-pressed={on}
                    disabled={busy}
                    onClick={() => a.toggleShape(b.id)}
                    className={cn('flex cursor-pointer flex-col rounded-2xl border p-1 text-center transition-colors disabled:cursor-wait', on ? 'border-foreground' : 'border-border bg-card hover:border-foreground/35')}
                  >
                    <img src={assetUrl(model.baseUrl + b.gambar)} alt="" loading="lazy" className="aspect-square w-full rounded-xl object-cover" />
                    <span className="mt-1 w-full pb-0.5 text-[0.68rem] leading-tight">{b.nama}</span>
                  </button>
                )
              })}
            </div>
            <p className="mt-2 text-xs leading-relaxed text-muted-foreground">Boleh lebih dari satu. Tekan sekali lagi untuk melepasnya.</p>
          </div>
        )}

        <div>
          <Label>{info.bentuk.length > 0 ? 'Gambar sendiri di bajunya' : 'Gambar di bajunya'}</Label>
          <div className="flex flex-wrap gap-1.5">
            {TOOLS.map((t) => (
              <button key={t.id} aria-pressed={a.tool === t.id} disabled={busy} onClick={() => a.start(t.id)} className={chipClass(a.tool === t.id)}>
                <t.icon className="size-3.5" />
                {t.name}
              </button>
            ))}
          </div>
          <p className="mt-2 mb-3 text-xs leading-relaxed text-muted-foreground">{a.tool ? TOOL_HINT[a.tool] : 'Garisnya ditarik langsung di gambar 3D dengan jari atau tetikus.'}</p>
          <div className="space-y-2">
            <SwitchRow title="Kiri dan kanan sekaligus" hint="Garis dan warnanya dicerminkan" on={a.mirror} disabled={false} onToggle={() => a.setMirror(!a.mirror)} />
            <SwitchRow title="Teruskan ke belakang" hint="Garis yang sampai di jahitan samping disambung di baliknya" on={a.through} disabled={false} onToggle={() => a.setThrough(!a.through)} />
          </div>
        </div>

        {a.groups.length > 0 && (
          <div>
            <Label>Garis terpasang ({a.groups.length})</Label>
            <div className="space-y-1.5">
              {a.groups.map((g, i) => (
                <div
                  key={g.shape ?? g.lines[0]!.id}
                  onClick={() => a.pickGroup(g.lines[0]!.id === a.group?.lines[0]!.id ? null : g)}
                  className={cn('flex cursor-pointer items-center gap-3 rounded-2xl border px-3 py-2 transition-colors', g.lines[0]!.id === a.group?.lines[0]!.id ? 'border-foreground' : 'border-border bg-card hover:border-foreground/35')}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm">{g.name}</span>
                    <span className="block truncate text-[0.7rem] text-muted-foreground">{cutGroupHint(g.lines, lengthOf(i))}</span>
                  </span>
                  <button
                    aria-label={`Hapus ${g.name}`}
                    title="Hapus"
                    disabled={busy}
                    onClick={(e) => {
                      e.stopPropagation()
                      a.removeGroup(g)
                    }}
                    className="grid size-8 shrink-0 cursor-pointer place-items-center rounded-full text-foreground/55 hover:bg-foreground/5 hover:text-foreground disabled:cursor-wait"
                  >
                    <Trash2 className="size-4" />
                  </button>
                </div>
              ))}
            </div>
            {a.line && a.group ? <LineFields actions={a} bis={piping ? { color: bisColor, price: prices.piping } : undefined} /> : <p className="mt-2 text-xs leading-relaxed text-muted-foreground">Ketuk satu garis untuk {piping && 'memberinya bis atau '}mengaturnya.</p>}
          </div>
        )}

        {a.pieces.length > 0 && (
          <div>
            <Label>Warna tiap potongan kain ({a.pieces.length})</Label>
            <div className="space-y-1.5">
              {a.pieces.map((p) => {
                const base = isArm(p.pola) ? (colors.sleeves ?? colors.body) : colors.body
                return (
                  <div key={p.id} className="flex items-center gap-2.5 rounded-2xl border border-border bg-card py-1.5 pr-2 pl-2.5">
                    <button onClick={() => onFace(POLA_SIDE[p.pola] ?? 'front')} title="Tampilkan sisinya" className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 text-left">
                      <span className="grid size-6 shrink-0 place-items-center rounded-full bg-foreground/[0.07] text-[0.7rem] font-medium tabular-nums">{p.nomor}</span>
                      <span className="min-w-0">
                        <span className="block text-xs leading-tight">{p.nama}</span>
                        <span className="block text-[0.68rem] text-muted-foreground tabular-nums">
                          {cm(p.kotak.w).replace(' cm', '')} × {cm(p.kotak.h)}
                        </span>
                      </span>
                    </button>
                    {p.warna && (
                      <button disabled={busy} onClick={() => a.paint(p.id, null)} title="Samakan lagi dengan warna dasarnya" className="shrink-0 cursor-pointer text-[0.68rem] text-muted-foreground underline underline-offset-4 hover:text-foreground disabled:cursor-wait">
                        Ikut dasar
                      </button>
                    )}
                    <label className={cn('relative size-7 shrink-0 cursor-pointer rounded-full border border-foreground/20', !p.warna && 'opacity-60')} style={{ background: p.warna ?? base ?? '#ffffff' }}>
                      <input type="color" aria-label={`Warna potongan ${p.nomor}, ${p.nama}`} value={p.warna ?? base ?? '#ffffff'} onInput={(e) => a.paint(p.id, (e.target as HTMLInputElement).value, true)} onChange={a.commit} className="absolute inset-0 size-full cursor-pointer opacity-0" />
                    </label>
                  </div>
                )
              })}
            </div>
            {notes.length > 0 && (
              <div className="mt-3 rounded-2xl border border-foreground/15 px-3 py-2.5 text-xs leading-relaxed">
                <p className="font-medium">Catatan untuk penjahit</p>
                {notes.slice(0, MOST_NOTES).map((t) => (
                  <p key={t} className="mt-1 text-muted-foreground">
                    {t}
                  </p>
                ))}
                {notes.length > MOST_NOTES && <p className="mt-1 text-muted-foreground">dan {notes.length - MOST_NOTES} catatan lain.</p>}
              </div>
            )}
            <Button variant="outline" size="sm" className="mt-3 w-full" disabled={busy} onClick={a.clear}>
              <Trash2 /> Hapus semua potongan
            </Button>
          </div>
        )}

        {children}
      </div>
    </div>
  )
}

/** Garis terpilih: bercermin, diteruskan ke belakang (garis buatan sendiri), dan bis di sepanjangnya. `bis` kosong = garisnya tidak bisa diberi bis. */
function LineFields({ actions: a, bis }: { actions: CutActions; bis?: { color: string; price?: number } }) {
  const g = a.line!
  const b = g.bis
  const busy = !a.ready
  return (
    <div className="mt-3 space-y-2">
      {!g.bentuk && <SwitchRow title="Kiri dan kanan" hint={`${a.group!.name} dicerminkan ke sisi seberang`} on={g.cermin} disabled={busy} onToggle={() => a.changeLines({ cermin: !g.cermin })} />}
      {!g.bentuk && !isArm(g.pola) && <SwitchRow title="Sampai ke belakang" hint="Disambung melewati jahitan samping" on={g.terus !== false} disabled={busy} onToggle={() => a.changeLines({ terus: g.terus === false ? 'otomatis' : false })} />}
      {bis && (
        <SwitchRow
          title="Bis di sepanjang garis"
          hint={bis.price ? `${plus(bis.price)} per garis` : g.bentuk ? `Semua garis "${a.group!.name}"` : 'Pita kain yang menutup sambungannya'}
          on={!!b}
          disabled={busy}
          onToggle={() => a.changeLines({ bis: b ? null : { lebarCm: 1.5, warna: bis.color, warna2: null } })}
        >
          {b && (
            <>
              <ColorPick label="Warna bis" value={b.warna} onPreview={(warna) => a.changeLines({ bis: { warna } }, true)} onCommit={a.commit} />
              <Slider label="Lebar bis" value={b.lebarCm} min={0.6} max={5} step={0.1} format={cm} onChange={(lebarCm) => a.changeLines({ bis: { lebarCm } }, true)} onCommit={a.commit} />
              <ToneFields value={b} disabled={busy} onChange={(p, live) => a.changeLines({ bis: p }, live)} onCommit={a.commit} />
            </>
          )}
        </SwitchRow>
      )}
    </div>
  )
}

/** Bilah alat di atas kanvas selama garisnya digambar, digeser, atau potongannya diwarnai. */
export function CutBar({ actions: a, note }: { actions: CutActions; note: string }) {
  if (!a.tool) return null
  const text = note || a.waiting
  return (
    <div className="pointer-events-none relative flex w-full flex-col items-center">
      <div role="toolbar" aria-label="Alat potong" className="pointer-events-auto flex max-w-full flex-wrap items-center justify-center gap-1 rounded-3xl border border-foreground/10 bg-background/90 p-1 shadow-sm backdrop-blur">
        {TOOLS.map((t) => (
          <button key={t.id} aria-pressed={a.tool === t.id} onClick={() => a.tool !== t.id && a.start(t.id)} className={cn('inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full px-2.5 text-xs transition-colors lg:h-7', a.tool === t.id ? 'bg-foreground text-background' : 'text-foreground/60 hover:text-foreground')}>
            <t.icon className="size-3.5" />
            {t.short}
          </button>
        ))}
        <label title="Warna potongan" className="relative size-7 shrink-0 cursor-pointer rounded-full border border-foreground/20" style={{ background: a.color }}>
          <input type="color" aria-label="Warna potongan" value={a.color} onInput={(e) => a.pickColor((e.target as HTMLInputElement).value)} onChange={() => {}} className="absolute inset-0 size-full cursor-pointer opacity-0" />
        </label>
        {a.corner && (
          <button onClick={a.sharpen} disabled={!a.ready} className="h-8 cursor-pointer rounded-full border border-foreground/15 px-2.5 text-xs hover:border-foreground/40 lg:h-7">
            {a.corner === 'tajam' ? 'Lengkungkan' : 'Sudut tajam'}
          </button>
        )}
        {a.removable && (
          <button onClick={a.removePicked} disabled={!a.ready} className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-full border border-foreground/15 px-2.5 text-xs hover:border-foreground/40 lg:h-7">
            <X className="size-3.5" />
            Hapus {a.removable}
          </button>
        )}
        <button onClick={a.stop} className="h-8 cursor-pointer rounded-full bg-primary px-3 text-xs font-medium text-primary-foreground lg:h-7">
          Selesai
        </button>
      </div>
      {/* Petunjuknya memudar sendiri supaya kerahnya tidak tertutup terus; kabar yang baru muncul lagi */}
      <p key={text || a.tool} role="status" className={cn('absolute top-full mt-1.5 max-w-[min(26rem,92%)] rounded-2xl px-3 py-1.5 text-center text-xs leading-relaxed shadow-sm', text ? 'bg-foreground text-background' : 'bg-background/90 text-foreground/75', !a.waiting && 'animate-[cut-hint_9s_forwards]')}>
        {text || TOOL_HINT[a.tool]}
      </p>
    </div>
  )
}
