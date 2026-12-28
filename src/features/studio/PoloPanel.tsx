// ==========================================================
// Menu Model kaos polo. Panjang lengannya dipilih di atas kanvas, seperti produk lain.
// ==========================================================
import type { PoloPrices } from '@/types'
import type { DesignPolo } from '@/lib/design'
import type { Model3DSpec } from '@/lib/model3d'
import { inkFor } from '@/lib/jersey'
import { poloFabrics, poloInfo } from '@/lib/polo'
import { plus, SwitchRow } from './modelFields'
import { Choice, ColorPick, PanelTitle } from './panels'

const STRIPES = [
  { key: 'kerah', title: 'Garis di kerah', slot: 'collar' },
  { key: 'manset', title: 'Garis di rib lengan', slot: 'cuffs' },
] as const

export function PoloPanel({
  model,
  polo: p,
  colors,
  prices,
  onChange,
  onCommit,
}: {
  model: Model3DSpec
  polo: DesignPolo
  /** Warna yang tampil di tiap bagian. */
  colors: Record<string, string>
  prices: PoloPrices
  onChange: (patch: Partial<DesignPolo>, live?: boolean) => void
  onCommit: () => void
}) {
  const info = poloInfo(model)
  const extra = (n?: number) => (n ? ` · ${plus(n)}` : '')
  return (
    <div className="space-y-5">
      <PanelTitle hint="Panjang lengannya dipilih di atas gambar, warnanya di menu Warna.">Model kaos polo</PanelTitle>
      <Choice label="Bagian depan" value={p.bukaan} options={info.bukaan.map((b) => [b.id, b.nama, plus(prices.openings?.[b.id])])} onPick={(bukaan) => onChange({ bukaan })} />
      <Choice label="Bahan kain" value={p.bahan} options={poloFabrics(model).map((k) => [k.id, k.nama, plus(prices.fabrics?.[k.id])])} onPick={(bahan) => onChange({ bahan })} />
      <Choice label="Ujung lengan" value={p.ujung} options={info.ujung_lengan.map((u) => [u.id, u.nama, u.id === 'rib' ? plus(prices.cuff) : ''])} onPick={(ujung) => onChange({ ujung })} />
      <div className="space-y-2">
        <SwitchRow title="Saku dada kiri" hint={`Saku tempel${extra(prices.pocket)}`} on={p.saku} disabled={false} onToggle={() => onChange({ saku: !p.saku })} />
        {STRIPES.filter((s) => s.key === 'kerah' || p.ujung === 'rib').map((s) => {
          const color = p.garis[s.key]
          const set = (hex: string | null, live?: boolean) => onChange({ garis: { ...p.garis, [s.key]: hex } }, live)
          return (
            <SwitchRow
              key={s.key}
              title={s.title}
              hint={`Dirajut dengan warna lain${extra(prices.stripe)}`}
              on={!!color}
              disabled={false}
              // Garis baru langsung terbaca di atas warna kerah / ribnya
              onToggle={() => set(color ? null : inkFor(colors[s.slot] ?? '#ffffff'))}
            >
              <ColorPick label="Warna garis" value={color ?? '#ffffff'} onPreview={(hex) => set(hex, true)} onCommit={onCommit} />
            </SwitchRow>
          )
        })}
      </div>
    </div>
  )
}
