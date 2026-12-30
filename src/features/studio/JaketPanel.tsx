// ==========================================================
// Menu Model jaket. Warnanya di menu Warna, sakunya di menu Saku.
// ==========================================================
import type { JaketPrices } from '@/types'
import type { DesignJaket } from '@/lib/design'
import type { Model3DSpec } from '@/lib/model3d'
import { hoodsFor, jaketInfo } from '@/lib/jaket'
import { plus } from './modelFields'
import { Choice, PanelTitle } from './panels'

export function JaketPanel({ model, jaket: j, prices, onChange }: { model: Model3DSpec; jaket: DesignJaket; prices: JaketPrices; onChange: (patch: Partial<DesignJaket>) => void }) {
  const { kain, pilihan } = jaketInfo(model)
  const options = (list: { id: string; nama: string }[], extra?: Partial<Record<string, number>>) => list.map((x) => [x.id, x.nama, plus(extra?.[x.id])] as [string, string, string])
  const hoods = hoodsFor(model, j.kerah)
  const states = hoods.find((k) => k.id === j.kupluk)?.keadaan ?? []
  return (
    <div className="space-y-5">
      <PanelTitle hint="Warnanya dipilih di menu Warna, sakunya di menu Saku.">Model jaket</PanelTitle>
      <Choice label="Bahan kain" value={j.kain} options={options(kain, prices.fabrics)} onPick={(id) => onChange({ kain: id })} />
      <Choice label="Ketebalan" value={j.ketebalan} options={options(pilihan.ketebalan, prices.thickness)} onPick={(ketebalan) => onChange({ ketebalan })} />
      <Choice label="Kerah" value={j.kerah} options={options(pilihan.kerah, prices.collars)} onPick={(kerah) => onChange({ kerah })} />
      <div className="space-y-3">
        <Choice label="Kupluk" value={j.kupluk} options={options(hoods, prices.hoods)} onPick={(id) => onChange({ kupluk: id as DesignJaket['kupluk'] })} />
        {hoods.length < pilihan.kupluk.length && <p className="text-xs leading-relaxed text-muted-foreground">Kupluk permanen ada di kerah tinggi dan O, kupluk gulung hanya di kerah tinggi.</p>}
        {states.length > 1 && <Choice label="Lihat kupluknya" value={j.keadaan ?? ''} options={states.map((id) => [id, pilihan.keadaan[id] ?? id])} onPick={(keadaan) => onChange({ keadaan })} />}
      </div>
      <Choice label="Ujung lengan" value={j.lengan} options={options(pilihan.lengan, prices.cuffs)} onPick={(lengan) => onChange({ lengan })} />
      <Choice label="Bagian bawah" value={j.bawah} options={options(pilihan.bawah, prices.hems)} onPick={(bawah) => onChange({ bawah })} />
    </div>
  )
}
