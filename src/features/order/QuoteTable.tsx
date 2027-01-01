import type { Product } from '@/lib/catalog'
import type { Quote } from '@/lib/pricing'
import { rupiah } from '@/lib/format'

export function QuoteTable({ q, fabricName, product }: { q: Quote; fabricName: string; product: Product }) {
  // Lanyard: satu bahan, dan cetaknya sudah termasuk
  const lanyard = product.category === 'lanyard'
  return (
    <div className="mt-4 space-y-2 text-sm">
      <Row label={lanyard ? 'Lanyard & cetak' : `Kain · ${fabricName}`} value={rupiah(q.garment - q.extras.reduce((n, e) => n + e.price, 0))} hint="/pcs" />
      {q.extras.map((e) => (
        <Row key={e.label} label={e.label} value={`+${rupiah(e.price)}`} hint="/pcs" />
      ))}
      {!lanyard && <Row label={product.category === 'jersey' ? 'Nama, nomor & logo' : 'Sablon / bordir'} value={rupiah(q.print)} hint="/pcs" />}
      <Row label={`${q.qty} pcs × ${rupiah(q.unit)}`} value={rupiah(q.qty * q.unit)} />
      {q.surcharge > 0 && <Row label="Ukuran besar (XXL ke atas)" value={`+${rupiah(q.surcharge)}`} />}
      {q.discount > 0 && <Row label={`Diskon ${q.discountLabel}`} value={`−${rupiah(q.discount)}`} />}
      <div className="flex items-end justify-between border-t border-border pt-3">
        <span className="text-muted-foreground">Total</span>
        <span className="font-display text-4xl leading-none tabular-nums">{rupiah(q.total)}</span>
      </div>
      {q.qty > 0 && <p className="text-right text-xs text-muted-foreground">rata-rata {rupiah(q.average)} / pcs</p>}
    </div>
  )
}

function Row({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="flex justify-between gap-3">
      <span className="min-w-0 truncate text-muted-foreground">{label}</span>
      <span className="shrink-0 tabular-nums">
        {value}
        {hint && <span className="text-xs text-muted-foreground">{hint}</span>}
      </span>
    </div>
  )
}

