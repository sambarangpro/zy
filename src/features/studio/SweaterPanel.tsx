// ==========================================================
// Menu Model sweater: tanpa saku atau saku kanguru. Warnanya di menu Warna.
// ==========================================================
import type { SweaterPrices } from '@/types'
import type { DesignSweater } from '@/lib/design'
import type { Model3DSpec } from '@/lib/model3d'
import { sweaterInfo } from '@/lib/sweater'
import { plus } from './modelFields'
import { Choice, PanelTitle } from './panels'

interface SweaterPanelProps {
  model: Model3DSpec
  sweater: DesignSweater
  prices: SweaterPrices
  onChange: (patch: Partial<DesignSweater>) => void
}

export function SweaterPanel({ model, sweater: s, prices, onChange }: SweaterPanelProps) {
  return (
    <div className="space-y-5">
      <PanelTitle hint="Warnanya dipilih di menu Warna.">Model sweater</PanelTitle>
      <Choice label="Saku depan" value={s.saku} options={sweaterInfo(model).pilihan.saku.map((x) => [x.id, x.nama, x.id === 'tanpa' ? '' : plus(prices.pocket)])} onPick={(saku) => onChange({ saku })} />
    </div>
  )
}
