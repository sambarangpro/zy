// ==========================================================
// Menu Model (PDH & kemeja): bahan, kerah, lalu pilihan khususnya: lidah bahu, ventilasi & lidah punggung (PDH),
// ujung bawah (kemeja). Daftar pilihan & batas ukurannya dibaca dari data model. Lengannya dipilih di atas kanvas,
// bis kainnya di menu Pita / Bis.
// ==========================================================
import type { FabricOption, ShirtPrices } from '@/types'
import type { BackFlap, DesignShirt } from '@/lib/design'
import { cm, type Model3DSpec } from '@/lib/model3d'
import { shirtCollarOf, shirtInfo, shirtLookOf } from '@/lib/shirt'
import { assetUrl } from '@/lib/assets'
import { cn, isTouch } from '@/lib/utils'
import { Choice, Label, Note, PanelTitle, Slider } from './panels'
import { HemFields, hemOf, PictureChoice, plus, SwitchRow, VentFields } from './modelFields'
import type { ShirtActions } from './useShirt'

const SIDE_ICON: Record<BackFlap['sisi'], string> = {
  tanpa: 'M5 8H17',
  kiri: 'M1 5H7L10 8L7 11H1Z',
  kanan: 'M21 5H15L12 8L15 11H21Z',
  keduanya: 'M1 5H6L9 8L6 11H1ZM21 5H16L13 8L16 11H21Z',
}
const TURN_ICON: Record<BackFlap['arah'], string> = {
  mendatar: 'M12 3.5H4L1 6.5L4 9.5H12Z',
  miring: 'M9.5 1L12 3.5L5.5 10H2.5V7Z',
  tegak: 'M3.5 1V9L6.5 12L9.5 9V1Z',
}
const TURN_HINT: Record<BackFlap['arah'], string> = {
  mendatar: 'Pangkalnya dijahit di dekat lengan, ujung lancipnya ke arah tengah punggung.',
  miring: 'Pangkalnya di dekat bahu, ujung lancipnya turun ke arah tengah punggung.',
  tegak: 'Pangkalnya di atas, ujung lancipnya ke bawah.',
}
const Icon = ({ d, box }: { d: string; box: string }) => (
  <svg viewBox={box} className="h-3.5" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d={d} />
  </svg>
)

export function ShirtPanel({
  model,
  shirt: s,
  actions: a,
  fabrics,
  fabricId,
  prices,
  note,
}: {
  model: Model3DSpec
  shirt: DesignShirt
  actions: ShirtActions
  fabrics: FabricOption[]
  /** Bahan yang dipilih; belum memilih = yang pertama. */
  fabricId?: string
  prices: ShirtPrices
  note: string
}) {
  const info = shirtInfo(model)
  const collar = shirtCollarOf(model, s)
  const busy = !a.ready
  const fabric = fabrics.find((f) => f.id === fabricId) ?? fabrics[0]!
  const cheapest = Math.min(...fabrics.map((f) => f.basePrice))
  return (
    <div>
      <PanelTitle hint="Bentuk dan bahannya. Lengannya dipilih di atas gambar, warnanya di menu Warna.">Model {model.label}</PanelTitle>
      <Note>{note}</Note>
      <div className="space-y-7">
        <div>
          <Label>Bahan kain</Label>
          <div role="radiogroup" aria-label="Bahan kain" className="space-y-1.5">
            {fabrics.map((f) => {
              const on = f.id === fabric.id
              return (
                <button
                  key={f.id}
                  role="radio"
                  aria-checked={on}
                  disabled={busy}
                  onClick={() => !on && a.setFabric(f.id)}
                  className={cn('flex w-full cursor-pointer items-center gap-3 rounded-2xl border px-2 py-2 text-left transition-colors disabled:cursor-wait', on ? 'border-foreground' : 'border-border bg-card hover:border-foreground/35')}
                >
                  <img src={assetUrl(model.baseUrl + shirtLookOf(model, f.id).gambar)} alt="" className="size-10 shrink-0 rounded-xl border border-border object-cover" />
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm leading-tight">{f.name}</span>
                    <span className="mt-0.5 block text-[0.7rem] text-muted-foreground tabular-nums">{plus(f.basePrice - cheapest) || 'Termasuk'}</span>
                  </span>
                </button>
              )
            })}
          </div>
          <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{fabric.description}</p>
        </div>

        <div className="space-y-3">
          <PictureChoice
            label="Kerah"
            columns="grid-cols-2"
            picture="aspect-[3/2] lg:aspect-square"
            disabled={busy}
            value={s.kerah}
            items={info.kerah.pilihan.map((k) => ({ id: k.id, name: k.nama, hint: k.keterangan, image: assetUrl(model.baseUrl + k.gambar)!, extra: plus(prices.collars?.[k.id]) }))}
            onPick={a.setCollar}
          />
          {collar.tinggi && (
            <Slider
              label="Tinggi kerah"
              value={s.tinggiKerah ?? collar.tinggi.bawaan_cm}
              min={collar.tinggi.min_cm}
              max={collar.tinggi.maks_cm}
              step={collar.tinggi.langkah_cm}
              format={cm}
              onChange={a.setCollarHeight}
              onCommit={a.commit}
            />
          )}
        </div>

        {info.ujung_bawah && s.ujung && <HemFields info={info.ujung_bawah} value={s.ujung} prices={prices} disabled={busy} onChange={a.setHem} onCommit={a.commit} />}

        {info.lidah_bahu && <SwitchRow title={info.lidah_bahu.nama} hint="Lidah kain berkancing di kedua bahu" on={!!s.lidahBahu} disabled={busy} onToggle={() => a.setEpaulettes(!s.lidahBahu)} />}

        {info.ventilasi && s.ventilasi && (
          <VentFields
            model={model}
            info={info.ventilasi}
            value={s.ventilasi}
            upright={{ x: [7, 22], y: [12, 64] }}
            shift={(s.ventilasi.jenis === 'tegak' ? s.hitung?.celahMasuk : s.hitung?.celahTurun) ?? 0}
            price={prices.vent}
            disabled={busy}
            onChange={a.setVent}
            onCommit={a.commit}
          />
        )}

        {s.lidahPunggung && <BackFlapFields model={model} value={s.lidahPunggung} epaulettes={!!s.lidahBahu} price={prices.backFlap} actions={a} />}
      </div>
    </div>
  )
}

/** Lidah punggung (PDH). */
function BackFlapFields({ model, value: flap, epaulettes, price, actions: a }: { model: Model3DSpec; value: BackFlap; epaulettes: boolean; price?: number; actions: ShirtActions }) {
  const F = shirtInfo(model).lidah_punggung!
  const { bottom, heightOf } = hemOf(model)
  const busy = !a.ready
  return (
    <div className="space-y-4">
      <div>
        <Choice
          label={`${F.nama}${price ? ` · ${plus(price)} per buah` : ''}`}
          value={flap.sisi}
          options={Object.entries(F.sisi) as [BackFlap['sisi'], string][]}
          disabled={busy}
          onPick={(sisi) => a.setBackFlap({ sisi })}
          icon={(v) => <Icon d={SIDE_ICON[v]} box="0 0 22 16" />}
        />
        <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
          {flap.sisi === 'tanpa'
            ? 'Lidah kain kecil di punggung, seperti pada seragam petugas keamanan.'
            : `Kiri dan kanan dilihat dari pemakainya. ${isTouch ? 'Ketuk lalu geser' : 'Klik lalu seret'} lidahnya di PDH untuk memindahkannya. Warnanya mengikuti ${epaulettes ? 'lidah bahu' : 'badan'} sampai diubah di menu Warna.`}
        </p>
      </div>
      {flap.sisi !== 'tanpa' && (
        <>
          <div>
            <Choice
              label="Arah lidah"
              value={flap.arah}
              options={Object.entries(F.arah) as [BackFlap['arah'], string][]}
              disabled={busy}
              onPick={(arah) => a.setBackFlap({ arah })}
              icon={(v) => <Icon d={TURN_ICON[v]} box="0 0 13 13" />}
            />
            <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{TURN_HINT[flap.arah]}</p>
          </div>
          <Choice label="Pengunci lidah" value={flap.kunci} options={Object.entries(F.kunci) as [BackFlap['kunci'], string][]} disabled={busy} onPick={(kunci) => a.setBackFlap({ kunci })} />
          <div className="space-y-3">
            <Slider label="Panjang" value={flap.panjang} min={F.batas.panjang[0]} max={F.batas.panjang[1]} step={0.5} format={cm} onChange={(panjang) => a.setBackFlap({ panjang }, true)} onCommit={a.commit} />
            <Slider label="Lebar" value={flap.lebar} min={F.batas.lebar[0]} max={F.batas.lebar[1]} step={0.1} format={cm} onChange={(lebar) => a.setBackFlap({ lebar }, true)} onCommit={a.commit} />
            <Slider label="Jarak dari tengah punggung" value={flap.x} min={2} max={21} step={0.5} format={cm} onChange={(x) => a.setBackFlap({ x }, true)} onCommit={a.commit} />
            <Slider label="Tengah lidah dari ujung bawah" value={heightOf(flap.y)} min={3} max={70} step={0.5} format={cm} onChange={(h) => a.setBackFlap({ y: bottom - h }, true)} onCommit={a.commit} />
          </div>
        </>
      )}
    </div>
  )
}
