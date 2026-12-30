// ==========================================================
// Menu Model hoodie: jumper atau resleting. Warnanya di menu Warna.
// ==========================================================
import type { HoodiePrices } from '@/types'
import type { DesignHoodie } from '@/lib/design'
import type { Model3DSpec } from '@/lib/model3d'
import { hoodieInfo } from '@/lib/hoodie'
import { Button } from '@/components/ui/button'
import { plus } from './modelFields'
import { Choice, PanelTitle } from './panels'

interface HoodiePanelProps {
  model: Model3DSpec
  hoodie: DesignHoodie
  prices: HoodiePrices
  /** Ada logo di tengah dada yang terpotong resleting. */
  zipped: boolean
  onMoveLogo: () => void
  onChange: (patch: Partial<DesignHoodie>) => void
}

export function HoodiePanel({ model, hoodie: h, prices, zipped, onMoveLogo, onChange }: HoodiePanelProps) {
  const { pilihan } = hoodieInfo(model)
  return (
    <div className="space-y-5">
      <PanelTitle hint="Warnanya dipilih di menu Warna.">Model hoodie</PanelTitle>
      <div className="space-y-3">
        <Choice label="Model" value={h.model} options={pilihan.model.map((x) => [x.id, x.nama, plus(prices.models?.[x.id])])} onPick={(id) => onChange({ model: id })} />
        {zipped && (
          <div role="status" className="space-y-2 rounded-2xl border border-foreground/15 bg-background px-3 py-2.5 text-xs leading-relaxed">
            <p>Gambar di tengah dada terbelah resleting.</p>
            <Button variant="outline" size="sm" onClick={onMoveLogo}>
              Pindahkan ke dada kiri
            </Button>
          </div>
        )}
      </div>
      <Choice label="Lihat kupluknya" value={h.kupluk} options={pilihan.kupluk.map((x) => [x.id, x.nama])} onPick={(kupluk) => onChange({ kupluk })} />
    </div>
  )
}
