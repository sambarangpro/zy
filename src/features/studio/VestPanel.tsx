// ==========================================================
// Menu Model & Pita (rompi): kain, kerah, tengah depan, kupluk, lidah bahu, belahan, ventilasi,
// reflektif di tepi, bis & pita. Daftar pilihan & batas ukurannya dibaca dari data model.
// ==========================================================
import { Plus, Trash2 } from 'lucide-react'
import type { ReactNode } from 'react'
import type { VestPrices } from '@/types'
import type { DesignVest, HoodState, TapeCloth, VestEdge, VestTape, VestVent } from '@/lib/design'
import { REFLECTIVE_OPTIONS, type ItemId, type Model3DSpec } from '@/lib/model3d'
import { collarOf, TAPE_SIDE, tapeName, vestInfo } from '@/lib/vest'
import { assetUrl } from '@/lib/assets'
import { rupiah } from '@/lib/format'
import { cn, isTouch } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Choice, chipClass, ColorPick, Label, Note, PanelTitle, Slider, Toggle } from './panels'
import type { VestActions } from './useVest'

const cm = (v: number) => `${v.toLocaleString('id-ID', { maximumFractionDigits: 1 })} cm`
const plus = (n?: number) => (n ? `+${rupiah(n)}` : '')

interface PanelProps {
  model: Model3DSpec
  vest: DesignVest
  actions: VestActions
  prices: VestPrices
  note: string
}

/** Kartu bergambar (kain, kerah). */
function PictureChoice({ label, items, value, columns, picture = 'aspect-square', disabled, onPick }: { label: string; items: { id: string; name: string; hint: string; image: string; extra?: string }[]; value: string; columns: string; picture?: string; disabled: boolean; onPick: (id: string) => void }) {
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
function SwitchRow({ title, hint, on, disabled, onToggle, children }: { title: string; hint: string; on: boolean; disabled: boolean; onToggle: () => void; children?: ReactNode }) {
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

export function VestPanel({ model, vest, actions: a, prices, note }: PanelProps) {
  const info = vestInfo(model)
  const collar = collarOf(model, vest)
  const busy = !a.ready
  const vent = vest.ventilasi
  // Ketinggian ditulis dari ujung bawah rompi, seperti ukuran di lembar jahit
  const [, top, , height] = model.info.pola.belakang!.rect_cm
  const bottom = top + height
  const half = (v: number, up: boolean) => (up ? Math.ceil(v * 2) : Math.floor(v * 2)) / 2
  const heightOf = (y: number) => Math.round((bottom - y) * 2) / 2
  return (
    <div>
      <PanelTitle hint="Bentuk dan bahan rompinya. Warnanya dipilih di menu Warna.">Model rompi</PanelTitle>
      <Note>{note}</Note>
      <div className="space-y-7">
        <PictureChoice
          label="Bahan kain"
          columns="grid-cols-2"
          picture="aspect-[2/1] lg:aspect-[3/2]"
          disabled={busy}
          value={vest.kain}
          items={info.kain.pilihan.map((k) => ({ id: k.id, name: k.nama, hint: k.keterangan, image: assetUrl(model.baseUrl + k.gambar)!, extra: plus(prices.fabrics?.[k.id]) }))}
          onPick={a.setFabric}
        />
        <div className="space-y-3">
          <PictureChoice
            label="Kerah"
            columns="grid-cols-4 lg:grid-cols-2"
            disabled={busy}
            value={vest.kerah}
            items={info.kerah.pilihan.map((k) => ({ id: k.id, name: k.nama, hint: k.keterangan, image: assetUrl(model.baseUrl + k.gambar)! }))}
            onPick={a.setCollar}
          />
          {collar.tinggi && (
            <Slider
              label="Tinggi kerah"
              value={vest.tinggiKerah ?? collar.tinggi.bawaan_cm}
              min={collar.tinggi.min_cm}
              max={collar.tinggi.maks_cm}
              step={collar.tinggi.langkah_cm}
              format={(v) => `${cm(v)}${v <= collar.tinggi!.ritsleting_di_atas_cm ? ', gaya Shanghai' : ''}`}
              onChange={a.setCollarHeight}
              onCommit={a.commit}
            />
          )}
        </div>

        <div className="space-y-4">
          <Choice label="Tengah depan" value={vest.depan.tutup} options={Object.entries(info.depan.tutup) as [DesignVest['depan']['tutup'], string][]} disabled={busy} onPick={(tutup) => a.setFront({ tutup })} />
          {vest.depan.tutup === 'kancing' && !vest.depan.penutup && (
            <Choice label="Jenis kancing" value={vest.depan.kancing} options={Object.entries(info.depan.kancing) as [DesignVest['depan']['kancing'], string][]} disabled={busy} onPick={(kancing) => a.setFront({ kancing })} />
          )}
          <SwitchRow
            title={info.depan.penutup.nama}
            hint={`Kain dari sisi kiri pemakai menutupi ${vest.depan.tutup === 'kancing' ? 'kancingnya' : 'ritsletingnya'}`}
            on={vest.depan.penutup}
            disabled={busy}
            onToggle={() => a.setFront({ penutup: !vest.depan.penutup })}
          />
        </div>

        <div>
          <Label>Tambahan</Label>
          <div className="space-y-2">
            <SwitchRow title="Lidah bahu" hint="Lidah kain berkancing di kedua bahu" on={vest.lidahBahu} disabled={busy} onToggle={() => a.setEpaulettes(!vest.lidahBahu)} />
            <SwitchRow
              title={info.kupluk.nama}
              hint={['Bisa dilepas dengan ritsleting', plus(prices.hood)].filter(Boolean).join(' · ')}
              on={!!vest.kupluk}
              disabled={busy}
              onToggle={() => a.setHood(vest.kupluk ? null : info.kupluk.keadaan_bawaan)}
            >
              <div role="radiogroup" aria-label="Tampilan kupluk" className="flex flex-wrap gap-1.5">
                {(Object.entries(info.kupluk.keadaan) as [HoodState, string][]).map(([id, name]) => (
                  <button key={id} role="radio" aria-checked={vest.kupluk === id} disabled={busy} onClick={() => vest.kupluk !== id && a.setHood(id)} className={chipClass(vest.kupluk === id)}>
                    {name}
                  </button>
                ))}
              </div>
              <p className="text-xs text-muted-foreground">Hanya cara melihatnya di layar, pesanannya sama.</p>
            </SwitchRow>
            <SwitchRow
              title={info.belahan.nama}
              hint={[`${cm(info.belahan.panjang_cm)} di tengah bawah punggung`, plus(prices.slit)].filter(Boolean).join(' · ')}
              on={vest.belahan}
              disabled={busy}
              onToggle={() => a.setSlit(!vest.belahan)}
            />
          </div>
        </div>

        <div className="space-y-3">
          <Choice
            label={`Ventilasi punggung${prices.vent ? ` · ${plus(prices.vent)}` : ''}`}
            value={vent.jenis}
            options={Object.entries(info.ventilasi.jenis) as [VestVent, string][]}
            disabled={busy}
            onPick={(jenis) => a.setVent({ jenis })}
          />
          <p className="text-xs leading-relaxed text-muted-foreground">{VENT_HINT[vent.jenis]}</p>
          {(vent.jenis === 'utuh' || vent.jenis === 'lurus' || vent.jenis === 'lancip') && (
            <Slider
              label="Tinggi celah dari ujung bawah"
              value={heightOf(vent[vent.jenis].y)}
              min={half(bottom - info.ventilasi.batas[vent.jenis][1], true)}
              max={half(bottom - info.ventilasi.batas[vent.jenis][0], false)}
              step={0.5}
              format={cm}
              onChange={(h) => a.setVent({ [vent.jenis]: { y: bottom - h } }, true)}
              onCommit={a.commit}
            />
          )}
          {vent.jenis === 'tegak' && (
            <>
              <Slider label="Panjang celah" value={vent.tegak.panjang} min={info.ventilasi.batas.panjang[0]} max={info.ventilasi.batas.panjang[1]} step={0.5} format={cm} onChange={(panjang) => a.setVent({ tegak: { panjang } }, true)} onCommit={a.commit} />
              <Slider label="Jarak dari tengah punggung" value={vent.tegak.x} min={7} max={24} step={0.5} format={cm} onChange={(x) => a.setVent({ tegak: { x } }, true)} onCommit={a.commit} />
              <Slider label="Tengah celah dari ujung bawah" value={heightOf(vent.tegak.y)} min={12} max={56} step={0.5} format={cm} onChange={(h) => a.setVent({ tegak: { y: bottom - h } }, true)} onCommit={a.commit} />
            </>
          )}
          {vent.jenis !== 'tanpa' && <ColorPick label="Warna puring jala" value={vent.warna} onPreview={(warna) => a.setVent({ warna }, true)} onCommit={a.commit} />}
        </div>
      </div>
    </div>
  )
}

/** Contoh warna pita untuk daftar. */
function TapeChip({ tape: t, cloth }: { tape: VestTape; cloth: TapeCloth }) {
  const silver = 'linear-gradient(135deg,#d9dadc,#9ea1a6)'
  const edge = t.tepi.posisi !== 'tanpa' && cloth === 'reflektif' ? REFLECTIVE_OPTIONS.edgeColors.find((c) => c.id === t.tepi.warna)?.hex : undefined
  return (
    <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-foreground/[0.05]">
      <span
        className={cn('rounded-[2px]', t.arah === 'tegak' ? 'h-6 w-2.5' : 'h-2.5 w-6')}
        style={{ background: cloth === 'reflektif' ? silver : t.warna, boxShadow: edge ? `0 0 0 1.5px ${edge}` : cloth === 'garis' ? 'inset 0 0 0 1px #c9ccd0' : undefined }}
      />
    </span>
  )
}

/** Menu Pita (rompi): reflektif di tepi kain, lalu bis & pita yang dijahit di badan. */
export function TapePanel({ model, vest, actions: a, prices, note, selectedId, onSelect }: PanelProps & { selectedId: ItemId | null; onSelect: (id: ItemId | null) => void }) {
  const info = vestInfo(model)
  const busy = !a.ready
  const b = vest.bis
  const edgesOn = b.jenis !== 'tanpa'
  const tape = a.tape(selectedId)
  const full = vest.pita.length >= info.pita.maks
  return (
    <div>
      <PanelTitle hint="Reflektif memantulkan cahaya di malam hari. Untuk melihat pantulannya, tekan ikon matahari di atas kanvas, lalu nyalakan Cahaya malam.">Bis & pita</PanelTitle>
      <Note>{note}</Note>

      <SwitchRow title="Reflektif di tepi" hint="Pita perak yang membungkus tepi kain" on={edgesOn} disabled={busy} onToggle={() => a.setEdges({ jenis: edgesOn ? 'tanpa' : 'reflektif' })}>
        <div>
          <p className="mb-1.5 text-xs text-muted-foreground">Letak (boleh lebih dari satu)</p>
          <div className="flex flex-wrap gap-1.5">
            {(Object.entries(info.bis.letak) as [VestEdge, string][]).map(([k, name]) => (
              <button key={k} role="checkbox" aria-checked={b.letak[k]} disabled={busy} onClick={() => a.setEdges({ letak: { [k]: !b.letak[k] } })} className={chipClass(b.letak[k])}>
                {name}
                {!!prices.edges?.[k] && <span className="tabular-nums opacity-65">{plus(prices.edges[k])}</span>}
              </button>
            ))}
          </div>
        </div>
        <Slider label="Lebar" value={b.lebarCm} min={info.bis.lebar_cm[0]} max={info.bis.lebar_cm[1]} step={0.25} format={(v) => `${v.toLocaleString('id-ID')} cm`} onChange={(lebarCm) => a.setEdges({ lebarCm }, true)} onCommit={a.commit} />
      </SwitchRow>

      <div className="mt-7">
        <Label>Bis & pita di badan</Label>
        <ul className="space-y-1.5">
          {vest.pita.map((t) => {
            const on = t.id === tape?.id
            return (
              <li key={t.id} className={cn('flex items-center gap-1 rounded-2xl border transition-colors', on ? 'border-foreground' : 'border-border bg-card hover:border-foreground/35')}>
                <button onClick={() => onSelect(on ? null : t.id)} aria-pressed={on} className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 px-2 py-2 text-left">
                  <TapeChip tape={t} cloth={t.bahan} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm">{tapeName(model, t)}</span>
                    <span className="block truncate text-[0.7rem] text-muted-foreground">
                      {t.lebarCm.toLocaleString('id-ID')} cm, {t.arah === 'tegak' && 'kiri & kanan, '}
                      {TAPE_SIDE[t.arah][t.sisi].toLowerCase()}
                    </span>
                  </span>
                </button>
                <button onClick={() => a.remove(t.id)} disabled={busy} aria-label={`Hapus ${tapeName(model, t)}`} className="mr-1.5 grid size-9 shrink-0 cursor-pointer place-items-center rounded-full text-foreground/50 hover:bg-foreground/5 hover:text-foreground disabled:opacity-40">
                  <Trash2 className="size-4" />
                </button>
              </li>
            )
          })}
          {!vest.pita.length && <li className="rounded-2xl border border-dashed border-border px-3 py-4 text-center text-xs text-muted-foreground">Belum ada bis atau pita.</li>}
        </ul>
        <div className="mt-3 flex flex-wrap gap-2">
          {(['kain', 'nilon', 'reflektif'] as const).map((k) => (
            <Button key={k} variant="outline" size="sm" disabled={busy || full} onClick={() => a.addTape(k)}>
              <Plus /> {info.pita.bahan[k].nama}
              {!!prices.tapes?.[k] && ` · ${plus(prices.tapes[k])}`}
            </Button>
          ))}
        </div>
        {full && <p className="mt-2 text-xs text-muted-foreground">Sudah {info.pita.maks} bis & pita (paling banyak).</p>}
      </div>

      {tape && <TapeFields key={tape.id} model={model} tape={tape} actions={a} prices={prices} />}
    </div>
  )
}

function TapeFields({ model, tape: t, actions: a, prices }: { model: Model3DSpec; tape: VestTape; actions: VestActions; prices: VestPrices }) {
  const info = vestInfo(model)
  const cloth = info.pita.bahan[t.bahan]
  const size = a.sizeOf(t.id)
  const busy = !a.ready
  const upright = t.arah === 'tegak'
  const O = REFLECTIVE_OPTIONS
  const patch = (p: Parameters<VestActions['patchTape']>[1], live = false) => a.patchTape(t.id, p, live)
  const nylonExtra = (k: TapeCloth) => plus(prices.tapes?.[k])
  const near = !size
    ? ''
    : Math.abs(size.geser) > 0.3
      ? `Digeser ${cm(Math.abs(size.geser))} supaya tidak menutup celah ventilasi di punggung.`
      : (size.masuk ?? 0) > 0.05
        ? `Digeser masuk ${cm(size.masuk!)} supaya tidak menimpa reflektif di lubang lengan.`
        : size.naik > 0.05
          ? `Dinaikkan ${cm(size.naik)} supaya tidak menimpa reflektif di ujung bawah.`
          : ''
  return (
    <div className="mt-7 space-y-5">
      {(t.bahan === 'nilon' || t.bahan === 'garis') && (
        <Choice<TapeCloth>
          label="Jenis nilon"
          value={t.bahan}
          disabled={busy}
          options={[
            ['nilon', 'Polos', nylonExtra('nilon')],
            ['garis', 'Bergaris reflektif', nylonExtra('garis')],
          ]}
          onPick={(bahan) => patch({ bahan })}
        />
      )}
      {cloth.arah.length > 1 && (
        <Choice<VestTape['arah']>
          label="Arah"
          value={t.arah}
          disabled={busy}
          options={[
            ['mendatar', 'Mendatar'],
            ['tegak', 'Tegak'],
          ]}
          onPick={(arah) => arah !== t.arah && a.turnTape(t, arah)}
        />
      )}
      <Choice<VestTape['sisi']> label="Sisi" value={t.sisi} disabled={busy} options={Object.entries(TAPE_SIDE[t.arah]) as [VestTape['sisi'], string][]} onPick={(sisi) => patch({ sisi })} />

      <div className="space-y-3">
        <Slider label="Lebar" value={t.lebarCm} min={cloth.lebar_cm[0]} max={cloth.lebar_cm[1]} step={0.25} format={(v) => `${v.toLocaleString('id-ID')} cm`} onChange={(lebarCm) => patch({ lebarCm }, true)} onCommit={a.commit} />
        {!upright && size && <Slider label="Tinggi dari ujung bawah" value={t.tinggi ?? size.batas.letak[0]} min={size.batas.letak[0]} max={size.batas.letak[1]} step={0.5} format={cm} onChange={(tinggi) => patch({ tinggi }, true)} onCommit={a.commit} />}
        {upright && size && (
          <>
            <Slider label="Jarak dari garis tengah" value={t.x ?? size.batas.letak[0]} min={size.batas.letak[0]} max={size.batas.letak[1]} step={0.1} format={(v) => (size.tepiBahu ? 'Di tepi bahu' : cm(v))} onChange={(x) => patch({ x }, true)} onCommit={a.commit} />
            {size.batas.panjang && (
              <Slider
                label="Panjang"
                value={t.panjangCm ?? size.batas.panjang[1]}
                min={size.batas.panjang[0]}
                max={size.batas.panjang[1]}
                step={1}
                format={(v) => (t.panjangCm == null ? 'Sampai ujung bawah' : cm(v))}
                onChange={(v) => patch({ panjangCm: v >= size.batas.panjang![1] ? null : v }, true)}
                onCommit={a.commit}
              />
            )}
          </>
        )}
        <p className="text-xs leading-relaxed text-muted-foreground">{near || `Atau ${isTouch ? 'geser' : 'seret'} pitanya langsung di rompi.`}</p>
      </div>

      {t.bahan !== 'reflektif' ? (
        <ColorPick label={t.bahan === 'kain' ? 'Warna bis' : 'Warna nilon'} value={t.warna} onPreview={(warna) => patch({ warna }, true)} onCommit={a.commit} />
      ) : (
        <div className="space-y-3">
          <Choice<VestTape['tepi']['posisi']>
            label="Tepi stabilo"
            value={t.tepi.posisi}
            disabled={busy}
            options={
              upright
                ? [
                    ['tanpa', 'Tanpa'],
                    ['atas', 'Sisi luar'],
                    ['bawah', 'Sisi dalam'],
                    ['keduanya', 'Dua sisi'],
                  ]
                : O.edgePositions.map((e) => [e.id, e.name])
            }
            onPick={(posisi) => patch({ tepi: { posisi } })}
          />
          {t.tepi.posisi !== 'tanpa' && (
            <>
              <div className="flex flex-wrap gap-1.5">
                {O.edgeColors.map((c) => (
                  <button key={c.id} disabled={busy} onClick={() => patch({ tepi: { warna: c.id } })} aria-pressed={t.tepi.warna === c.id} className={cn(chipClass(t.tepi.warna === c.id), 'pl-1.5')}>
                    <span className="size-5 rounded-full border border-foreground/15" style={{ background: c.hex }} />
                    {c.name}
                  </button>
                ))}
              </div>
              <Slider label="Lebar tepi" value={t.tepi.lebarCm} min={0.5} max={O.edgeWidthCm.max} step={O.edgeWidthCm.step} format={cm} onChange={(lebarCm) => patch({ tepi: { lebarCm } }, true)} onCommit={a.commit} />
            </>
          )}
        </div>
      )}
    </div>
  )
}
