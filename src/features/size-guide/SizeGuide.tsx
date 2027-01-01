import { useState } from 'react'
import { SIZE_CHART } from '@/data/garments'
import { Dialog } from '@/components/ui/dialog'
import { Chip } from '@/components/ui/button'
import { LANYARD_SIZE } from '@/lib/lanyard'
import type { GarmentType } from '@/types'

type ChartKey = keyof typeof SIZE_CHART

const TABS: { key: ChartKey; label: string }[] = [
  { key: 'kaos', label: 'Kaos · Polo · Hoodie' },
  { key: 'pdh', label: 'Kemeja · PDH · Jaket' },
  { key: 'rompi', label: 'Rompi' },
]

export function chartFor(category?: GarmentType): ChartKey {
  if (category === 'rompi') return 'rompi'
  if (category === 'pdh' || category === 'kemeja' || category === 'jaket' || category === 'jas') return 'pdh'
  return 'kaos'
}

export function SizeGuide({ open, onClose, category }: { open: boolean; onClose: () => void; category?: GarmentType }) {
  // Jersey belum punya tabel ukuran sendiri & lanyard tidak berukuran: tabel produk lain hanya tampil bila dipilih
  const [tab, setTab] = useState<ChartKey | null>(() => (category === 'jersey' || category === 'lanyard' ? null : chartFor(category)))
  const rows = (tab ? SIZE_CHART[tab] : []) as { size: string; chest: number; length: number; sleeve?: number; shoulder?: number }[]
  const hasSleeve = rows.some((r) => r.sleeve)
  const hasShoulder = rows.some((r) => r.shoulder)
  return (
    <Dialog open={open} onClose={onClose} title="Panduan ukuran" description="Ukuran badan jadi dalam sentimeter. Toleransi jahit ±1–2 cm.">
      <div className="space-y-5 px-6 py-5">
        <div className="no-scrollbar -mx-6 flex gap-2 overflow-x-auto px-6">
          {TABS.map((t) => (
            <Chip key={t.key} active={tab === t.key} onClick={() => setTab(t.key)}>
              {t.label}
            </Chip>
          ))}
        </div>
        {!tab && (
          <p className="rounded-2xl border border-border bg-card px-4 py-3 text-sm">
            {category === 'lanyard' ? `Lanyard satu ukuran. ${LANYARD_SIZE}.` : 'Tabel ukuran jersey belum tersedia di sini. Tanyakan ukurannya lewat WhatsApp sebelum memesan.'}
          </p>
        )}
        <div className={tab ? 'overflow-hidden rounded-2xl border border-border bg-card' : 'hidden'}>
          <table className="w-full text-sm tabular-nums">
            <thead className="bg-foreground/[0.03] text-left text-xs text-muted-foreground">
              <tr>
                <th className="px-4 py-3 font-medium">Ukuran</th>
                <th className="px-4 py-3 font-medium">Lebar dada</th>
                <th className="px-4 py-3 font-medium">Panjang</th>
                {hasSleeve && <th className="px-4 py-3 font-medium">Lengan</th>}
                {hasShoulder && <th className="px-4 py-3 font-medium">Bahu</th>}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.size} className="border-t border-border">
                  <td className="px-4 py-3 font-semibold">{r.size}</td>
                  <td className="px-4 py-3">{r.chest}</td>
                  <td className="px-4 py-3">{r.length}</td>
                  {hasSleeve && <td className="px-4 py-3">{r.sleeve ?? '—'}</td>}
                  {hasShoulder && <td className="px-4 py-3">{r.shoulder ?? '—'}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <ul className="grid gap-2 text-sm text-muted-foreground sm:grid-cols-2">
          <li>• Lebar dada diukur ketiak ke ketiak (satu sisi).</li>
          <li>• Panjang diukur dari bahu tertinggi ke ujung bawah.</li>
          <li>• XXL +Rp5.000 · 3XL +Rp10.000 · ukuran khusus +Rp15.000.</li>
          <li>• Ragu? Kirim tinggi & berat badan lewat WhatsApp.</li>
        </ul>
      </div>
    </Dialog>
  )
}
