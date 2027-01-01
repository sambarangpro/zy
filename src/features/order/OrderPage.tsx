import { useMemo, useState } from 'react'
import { ArrowLeft, ClipboardList, FileText, Minus, Plus, Send, Trash2, Users, Ruler } from 'lucide-react'
import { isOrdered, personName, useApp, type NameRow, type OrderDraft } from '@/app/store'
import { navigate } from '@/app/router'
import { waLink } from '@/app/Shell'
import { Button, Chip, Eyebrow } from '@/components/ui/button'
import { CATEGORY_LABEL, productFor, productLabel, sideName, type Product } from '@/lib/catalog'
import { finishNotes, techniqueLabel, type Design } from '@/lib/design'
import { fitRows } from '@/lib/fit'
import { shownLayers } from '@/lib/jersey'
import { designFiles } from '@/lib/lanyard'
import { jaketOf, withJaket } from '@/lib/jaket'
import { poloOf } from '@/lib/polo'
import { activeSeams, pitaText, reflectiveText } from '@/lib/model3d'
import { bisText, pocketTexts } from '@/lib/pockets'
import { modelTexts, shirtOf } from '@/lib/shirt'
import { vestOf } from '@/lib/vest'
import { colorGroups, colorName } from '@/lib/colorGroups'
import { designFabric, fabricsFor, layerPrice, quote, SIZES, SIZE_SURCHARGE, type Size, type Quote } from '@/lib/pricing'
import { rupiah, uid } from '@/lib/format'
import { cn } from '@/lib/utils'
import { SHOP } from '@/config/shop'
import { exportDesignSheet } from '@/features/studio/exportSheet'
import { useDesignPreviews, useFitPhotos } from './useDesignPreviews'
import { PrintSheet } from './PrintSheet'
import { QuoteTable } from './QuoteTable'

/** Jumlah per ukuran: dari daftar nama (bila dipakai) atau dari isian langsung. `single` = per buah tanpa ukuran (L tidak menambah harga). */
export function sizesOf(order: OrderDraft, single = false): Partial<Record<Size, number>> {
  if (single) return { L: order.pieces }
  if (!order.useNames) return order.sizes
  const out: Partial<Record<Size, number>> = {}
  for (const row of order.names) if (isOrdered(row)) out[row.size] = (out[row.size] ?? 0) + 1
  return out
}

export function OrderPage() {
  const { product: find, lastProductId, design: designOf, saveDesign, order, setOrder } = useApp()
  const base = find(lastProductId)
  const saved = base ? designOf(base) : undefined
  // Jersey: gambar di baju / celana yang tidak dipesan tidak ikut dihitung
  const design = saved && { ...saved, layers: shownLayers(base!.model3d, saved) }
  // Kaos & PDH: harga, titik cetak & pratinjau mengikuti lengan yang dipilih di Studio
  const product = base && design ? productFor(base, design) : undefined

  if (!product || !design) {
    return (
      <div className="mx-auto flex max-w-lg flex-1 flex-col items-center justify-center gap-4 px-6 py-24 text-center">
        <Eyebrow>Pesanan</Eyebrow>
        <h1 className="font-display text-5xl leading-none">Belum ada desain</h1>
        <p className="text-muted-foreground">Pilih model seragam di rak lalu desain di Studio. Setelah itu, pesanan bisa dilengkapi di sini.</p>
        <Button size="lg" onClick={() => navigate({ name: 'rack' })}>
          Ke rak seragam
        </Button>
      </div>
    )
  }
  // Lanyard tidak berukuran: daftar nama & ukuran dari pesanan baju tidak ikut
  const mine = product.model3d?.lanyard ? { ...order, useNames: false, names: [] } : order
  return <OrderForm product={product} design={design} onDesign={saveDesign} order={mine} setOrder={setOrder} />
}

function OrderForm({ product, design, onDesign, order, setOrder }: { product: Product; design: Design; onDesign: (d: Design) => void; order: OrderDraft; setOrder: (fn: (o: OrderDraft) => OrderDraft) => void }) {
  const fabrics = fabricsFor(product)
  // Rompi, PDH, kemeja, polo & jaket: kainnya bagian dari desain (terlihat di 3D), jadi pilihan di sini dan di Studio selalu sama
  const vest = vestOf(product.model3d, design.vest)
  const shirt = shirtOf(product.model3d, design.shirt)
  const polo = poloOf(product.model3d, design.polo)
  const jaket = jaketOf(product.model3d, design.jaket)
  const choices = modelTexts(product.model3d, design)
  const files = designFiles(product.model3d, design)
  const lanyard = !!product.model3d?.lanyard
  const seams = activeSeams(product.model3d, design).filter((g) => g.text)
  const wanted = designFabric(product, design) ?? order.fabricId
  const fabricId = fabrics.some((f) => f.id === wanted) ? wanted! : fabrics[0]!.id
  const fabric = fabrics.find((f) => f.id === fabricId)!
  const sizes = sizesOf(order, lanyard)
  const q = quote(product, design.layers, sizes, fabricId, design)
  const previews = useDesignPreviews(product, design)
  const [print, setPrint] = useState<'spk' | 'invoice' | null>(null)
  const [sending, setSending] = useState(false)
  // Pesanan penjahit: orang yang diukur, masing-masing dengan gambar bajunya
  const measured = order.useNames ? order.names.map((r, i) => ({ id: r.id, name: personName(r, i), note: r.note, rows: fitRows(product.model3d, r.fit, design.shirt) })).filter((r) => r.rows.length) : []
  const photos = useFitPhotos(product, design, order.useNames ? order.names : [])
  const cheapest = Math.min(...fabrics.map((f) => f.basePrice))
  const update = (p: Partial<OrderDraft>) => setOrder((o) => ({ ...o, ...p }))
  const pickFabric = (id: string) => {
    if (id === fabricId) return
    if (vest) onDesign({ ...design, vest: { ...vest, kain: id }, updatedAt: Date.now() })
    else if (shirt) onDesign({ ...design, shirt: { ...shirt, bahan: id }, updatedAt: Date.now() })
    else if (polo) onDesign({ ...design, polo: { ...polo, bahan: id }, updatedAt: Date.now() })
    else if (jaket) onDesign({ ...design, jaket: withJaket(product.model3d!, jaket, { kain: id }), updatedAt: Date.now() })
    else update({ fabricId: id })
  }
  const setCustomer = (p: Partial<OrderDraft['customer']>) => setOrder((o) => ({ ...o, customer: { ...o.customer, ...p } }))

  const number = useMemo(() => {
    const d = new Date()
    const ymd = `${String(d.getFullYear()).slice(2)}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`
    return `ZY-${ymd}-${(order.customer.name || 'X').slice(0, 3).toUpperCase().padEnd(3, 'X')}${String(q.qty).padStart(3, '0')}`
  }, [order.customer.name, q.qty])

  const message = buildMessage({ product, design, order, sizes, q, fabricName: fabric.name, number })
  const canSend = q.qty > 0 && order.customer.name.trim() && order.customer.phone.trim()

  const send = async () => {
    setSending(true)
    try {
      await exportDesignSheet(product, design)
    } catch {
      /* gambar gagal dibuat: tetap kirim teks */
    }
    window.open(waLink(message), '_blank', 'noopener')
    setSending(false)
  }

  return (
    <div className="mx-auto w-full max-w-7xl px-4 pt-6 pb-28 sm:px-6 lg:pb-16">
      <button onClick={() => navigate({ name: 'studio', productId: product.id })} className="inline-flex cursor-pointer items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> Kembali ke Studio
      </button>
      <div className="mt-4 mb-8">
        <Eyebrow>Pesanan · {CATEGORY_LABEL[product.category]}</Eyebrow>
        <h1 className="mt-2 font-display text-5xl leading-none sm:text-6xl">Lengkapi pesanan</h1>
      </div>

      <div className="grid items-start gap-8 lg:grid-cols-[1fr_380px]">
        <div className="min-w-0 space-y-6">
          {/* Desain */}
          <Section title="Desain Anda" action={<Button variant="outline" size="sm" onClick={() => navigate({ name: 'studio', productId: product.id })}>Ubah desain</Button>}>
            <div className="flex gap-3 overflow-x-auto pb-1">
              {previews.length === 0 && <div className="h-44 w-32 animate-pulse rounded-2xl bg-foreground/5" />}
              {previews.map((p) => (
                <figure key={p.side} className="shrink-0 text-center">
                  <img src={p.src} alt={`Tampak ${sideName(product, p.side)}`} className="h-44 w-auto rounded-2xl bg-[radial-gradient(circle,white,transparent_75%)] object-contain sm:h-52" />
                  <figcaption className="mt-1 text-xs text-muted-foreground">{sideName(product, p.side)}</figcaption>
                </figure>
              ))}
            </div>
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <p className="mb-2 text-xs text-muted-foreground">{productLabel(product)}</p>
                <div className="mb-2 space-y-1.5">
                  {colorGroups(product, design).map((g) => (
                    <div key={g.hex} className="flex items-start gap-2 rounded-2xl border border-border bg-card px-2.5 py-1.5 text-xs">
                      <span className="mt-0.5 size-4 shrink-0 rounded-full border border-foreground/15" style={{ background: g.hex }} />
                      <span className="min-w-0">
                        <span className="block font-medium">{colorName(g)}</span>
                        <span className="block text-muted-foreground">{g.parts.join(', ')}</span>
                      </span>
                    </div>
                  ))}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {seams.map((g) => (
                    <span key={g.side} className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-2.5 py-1 text-xs">
                      Garis {g.label.toLowerCase()} {g.text}
                    </span>
                  ))}
                  {reflectiveText(design.reflective, design.layers) && (
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card py-1 pr-2.5 pl-1 text-xs">
                      <span className="size-4 rounded-full border border-foreground/15 bg-[linear-gradient(135deg,#d9dadc,#9ea1a6)]" />
                      {reflectiveText(design.reflective, design.layers)}
                    </span>
                  )}
                  {bisText(product.model3d, design) && (
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card py-1 pr-2.5 pl-1 text-xs">
                      <span className="size-4 rounded-full border border-foreground/15" style={{ background: design.bis?.color }} />
                      {bisText(product.model3d, design)}
                    </span>
                  )}
                </div>
                {choices.length > 0 && (
                  <ul className="mt-1.5 list-disc space-y-0.5 rounded-2xl border border-border bg-card py-1.5 pr-3 pl-7 text-xs">
                    {choices.map((t) => (
                      <li key={t}>{t}</li>
                    ))}
                  </ul>
                )}
                {pocketTexts(product.model3d, design.pockets).map((p, i) => (
                  <p key={i} className="mt-1.5 rounded-2xl border border-border bg-card px-3 py-1.5 text-xs">
                    <span className="block font-medium">{p.title}</span>
                    {p.detail && <span className="block text-muted-foreground">{p.detail}</span>}
                  </p>
                ))}
              </div>
              <ul className="space-y-1 text-sm">
                {design.layers.filter((l) => !l.hidden).length === 0 && <li className="text-muted-foreground">{lanyard && files.length ? 'Memakai desain jadi.' : 'Polos, tanpa logo.'}</li>}
                {design.layers
                  .filter((l) => !l.hidden)
                  .map((l) => {
                    const p = layerPrice(l, product)
                    return (
                      <li key={l.id} className="flex justify-between gap-3">
                        <span className="min-w-0 truncate">
                          {techniqueLabel(l)} {l.type === 'text' ? `“${l.text.split('\n')[0]}”${l.box ? ' berkotak' : ''}` : l.type === 'pita' ? pitaText(l) : l.name}
                          <span className="text-muted-foreground"> · {p.label.replace(/\s*\(.*\)/, '')}</span>
                        </span>
                        {!lanyard && <span className="shrink-0 tabular-nums">{rupiah(p.price)}</span>}
                      </li>
                    )
                  })}
              </ul>
            </div>
          </Section>

          {/* Bahan */}
          {!lanyard && (
          <Section title="Bahan kain">
            <div className="grid gap-2 sm:grid-cols-2">
              {fabrics.map((f) => (
                <button
                  key={f.id}
                  onClick={() => pickFabric(f.id)}
                  className={cn('cursor-pointer rounded-2xl border p-4 text-left transition-colors', f.id === fabricId ? 'border-foreground bg-card' : 'border-border hover:border-foreground/35')}
                >
                  <span className="flex items-start justify-between gap-3">
                    <span className="text-sm font-medium">{f.name}</span>
                    <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{f.basePrice > cheapest ? `+${rupiah(f.basePrice - cheapest)}` : 'Termasuk'}</span>
                  </span>
                  <span className="mt-1 line-clamp-2 block text-xs leading-relaxed text-muted-foreground">{f.description}</span>
                </button>
              ))}
            </div>
          </Section>
          )}

          {/* Ukuran */}
          <Section
            title={lanyard ? 'Jumlah' : 'Jumlah & ukuran'}
            action={
              !lanyard && <div className="flex gap-1.5">
                <Chip active={!order.useNames} onClick={() => update({ useNames: false })}>
                  <Ruler /> Per ukuran
                </Chip>
                <Chip active={order.useNames} onClick={() => update({ useNames: true })}>
                  <Users /> Daftar nama
                </Chip>
              </div>
            }
          >
            {lanyard ? (
              <div className="max-w-52">
                <Stepper label="Lanyard" value={order.pieces} onChange={(pieces) => update({ pieces })} />
              </div>
            ) : order.useNames ? (
              <>
                <NamesTable jersey={product.category === 'jersey'} rows={order.names} onChange={(names) => update({ names })} />
                {measured.length > 0 && (
                  <div className="mt-5">
                    <p className="mb-3 text-sm font-medium">Ukuran per orang (baju jadi)</p>
                    <ul className="grid grid-cols-2 gap-3 md:grid-cols-3">
                      {measured.map((r) => (
                        <li key={r.id} className="flex flex-col rounded-2xl border border-border bg-card p-3">
                          <div className="grid aspect-[6/5] place-items-center">
                            {photos[r.id] ? (
                              <img src={photos[r.id]!} alt={`Baju ${r.name} dengan garis ukur`} className="max-h-full max-w-full object-contain" />
                            ) : photos[r.id] === undefined ? (
                              <div className="size-full animate-pulse rounded-xl bg-foreground/5" />
                            ) : (
                              <span className="text-xs text-muted-foreground">Gambar gagal dibuat</span>
                            )}
                          </div>
                          <p className="mt-2 truncate text-sm font-medium">{r.name}</p>
                          <p className="mt-0.5 mb-2 text-xs leading-relaxed text-muted-foreground">{fitText(r.rows)}</p>
                          <Button variant="outline" size="sm" className="mt-auto" onClick={() => navigate({ name: 'studio', productId: product.id, person: r.id })}>
                            Ubah ukuran
                          </Button>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </>
            ) : (
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {SIZES.map((s) => (
                  <Stepper
                    key={s}
                    label={s}
                    note={SIZE_SURCHARGE[s] ? `+${SIZE_SURCHARGE[s] / 1000}rb` : undefined}
                    value={order.sizes[s] ?? 0}
                    onChange={(v) => update({ sizes: { ...order.sizes, [s]: v } })}
                  />
                ))}
              </div>
            )}
            <p className="mt-3 text-xs text-muted-foreground">
              Total {q.qty} pcs{q.qty > 0 && q.qty < SHOP.minOrder && ` · minimal pemesanan ${SHOP.minOrder} pcs`}{Object.values(product.discounts).some(Boolean) && ' · Diskon mulai 12 pcs (lusinan), 50 pcs, dan 100 pcs.'}
            </p>
          </Section>

          {/* Pemesan */}
          <Section title="Data pemesan">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Nama pemesan *" value={order.customer.name} onChange={(v) => setCustomer({ name: v })} placeholder="Nama lengkap" />
              <Field label="Instansi / komunitas" value={order.customer.company} onChange={(v) => setCustomer({ company: v })} placeholder="Opsional" />
              <Field label="Nomor WhatsApp *" value={order.customer.phone} onChange={(v) => setCustomer({ phone: v })} placeholder="08…" inputMode="tel" />
              <Field label="Target selesai" type="date" value={order.targetDate} onChange={(v) => update({ targetDate: v })} />
              <Field className="sm:col-span-2" label="Alamat pengiriman" value={order.customer.address} onChange={(v) => setCustomer({ address: v })} placeholder="Jalan, kota, kode pos" />
              <label className="block sm:col-span-2">
                <span className="mb-1.5 block text-xs text-muted-foreground">Catatan</span>
                <textarea
                  value={order.notes}
                  onChange={(e) => update({ notes: e.target.value })}
                  rows={3}
                  placeholder={lanyard ? 'Mis. nama tiap kartu menyusul…' : 'Mis. kancing hitam, lengan pendek untuk 5 pcs…'}
                  className="w-full resize-none rounded-2xl border border-border bg-card px-4 py-3 text-sm outline-none focus:border-foreground/50"
                />
              </label>
            </div>
          </Section>
        </div>

        {/* Ringkasan */}
        <aside className="min-w-0 lg:sticky lg:top-20">
          <div className="paper p-6">
            <Eyebrow>Ringkasan biaya</Eyebrow>
            <QuoteTable q={q} fabricName={fabric.name} product={product} />
            <Button size="lg" className="mt-5 w-full" disabled={!canSend || sending} onClick={send}>
              <Send /> {sending ? 'Menyiapkan…' : 'Kirim pesanan via WhatsApp'}
            </Button>
            {!canSend && <p className="mt-2 text-center text-xs text-muted-foreground">Isi jumlah, nama, dan nomor WhatsApp dulu.</p>}
            {canSend && <p className="mt-2 text-center text-xs text-muted-foreground">Gambar desain ikut terunduh — lampirkan di chat{files.length > 0 && (lanyard ? ', bersama berkas desain aslinya' : ', bersama berkas motif aslinya')}.</p>}
            <div className="mt-4 grid grid-cols-2 gap-2 border-t border-border pt-4">
              <Button variant="outline" size="sm" disabled={q.qty === 0} onClick={() => setPrint('spk')}>
                <ClipboardList /> SPK produksi
              </Button>
              <Button variant="outline" size="sm" disabled={q.qty === 0} onClick={() => setPrint('invoice')}>
                <FileText /> Invoice
              </Button>
            </div>
          </div>
        </aside>
      </div>

      {/* Bilah bawah HP */}
      <div className="fixed inset-x-0 bottom-0 z-40 flex items-center gap-3 border-t border-border bg-background/95 px-4 py-3 backdrop-blur lg:hidden">
        <div className="min-w-0 flex-1">
          <p className="text-[0.65rem] tracking-[0.18em] text-muted-foreground uppercase">Total · {q.qty} pcs</p>
          <p className="font-display text-2xl leading-none tabular-nums">{rupiah(q.total)}</p>
        </div>
        <Button disabled={!canSend || sending} onClick={send}>
          <Send /> WhatsApp
        </Button>
      </div>

      {print && (
        <PrintSheet
          mode={print}
          onClose={() => setPrint(null)}
          onMode={setPrint}
          number={number}
          product={product}
          design={design}
          order={order}
          sizes={sizes}
          q={q}
          fabricName={fabric.name}
          previews={previews}
          measured={measured}
          photos={photos}
        />
      )}
    </div>
  )
}

function Section({ title, action, children }: { title: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="paper p-5 sm:p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-[1.75rem] leading-none">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  )
}

function Field({ label, className, onChange, ...props }: { label: string; className?: string; value: string; onChange: (v: string) => void } & Omit<React.InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'value'>) {
  return (
    <label className={cn('block', className)}>
      <span className="mb-1.5 block text-xs text-muted-foreground">{label}</span>
      <input {...props} onChange={(e) => onChange(e.target.value)} className="h-11 w-full rounded-2xl border border-border bg-card px-4 text-sm outline-none focus:border-foreground/50" />
    </label>
  )
}

function Stepper({ label, note, value, onChange }: { label: string; note?: string; value: number; onChange: (v: number) => void }) {
  return (
    <div className={cn('rounded-2xl border p-3 transition-colors', value > 0 ? 'border-foreground/40 bg-card' : 'border-border')}>
      <div className="flex items-baseline justify-between">
        <span className="text-sm font-semibold">{label}</span>
        {note && <span className="text-[0.65rem] text-muted-foreground">{note}</span>}
      </div>
      <div className="mt-2 flex items-center justify-between gap-1">
        <button aria-label={`Kurangi ${label}`} onClick={() => onChange(Math.max(0, value - 1))} className="grid size-8 cursor-pointer place-items-center rounded-full border border-border hover:border-foreground/40">
          <Minus className="size-3.5" />
        </button>
        <input
          aria-label={`Jumlah ${label}`}
          inputMode="numeric"
          value={value}
          onChange={(e) => onChange(Math.max(0, Number(e.target.value.replace(/\D/g, '')) || 0))}
          className="w-10 bg-transparent text-center text-lg tabular-nums outline-none"
        />
        <button aria-label={`Tambah ${label}`} onClick={() => onChange(value + 1)} className="grid size-8 cursor-pointer place-items-center rounded-full border border-border hover:border-foreground/40">
          <Plus className="size-3.5" />
        </button>
      </div>
    </div>
  )
}

/** Daftar nama. Jersey: kolom catatannya dipakai untuk nomor punggung, jadi selalu tampil. */
function NamesTable({ rows, onChange, jersey }: { rows: NameRow[]; onChange: (rows: NameRow[]) => void; jersey: boolean }) {
  const [paste, setPaste] = useState('')
  const add = () => onChange([...rows, { id: uid('nm'), name: '', size: 'L', note: '' }])
  const set = (id: string, p: Partial<NameRow>) => onChange(rows.map((r) => (r.id === id ? { ...r, ...p } : r)))
  const importPaste = () => {
    const parsed: NameRow[] = paste
      .split('\n')
      .map((line) => line.split(/\t|;|,/).map((c) => c.trim()))
      .filter((c) => c[0])
      .map((c) => {
        const size = (SIZES.find((s) => s.toLowerCase() === (c[1] ?? '').toLowerCase()) ?? 'L') as Size
        return { id: uid('nm'), name: c[0]!, size, note: c[2] ?? '' }
      })
    onChange([...rows.filter(isOrdered), ...parsed])
    setPaste('')
  }
  return (
    <div>
      <div className="overflow-hidden rounded-2xl border border-border">
        <table className={cn('w-full text-sm', jersey && 'table-fixed')}>
          <thead className="bg-foreground/[0.03] text-left text-xs text-muted-foreground">
            <tr>
              <th className="w-8 px-3 py-2.5 font-medium">#</th>
              <th className="px-3 py-2.5 font-medium">{jersey ? 'Nama pemain' : 'Nama (untuk bordir)'}</th>
              <th className={cn('px-3 py-2.5 font-medium', jersey ? 'w-20 sm:w-24' : 'w-24')}>Ukuran</th>
              <th className={cn('px-3 py-2.5 font-medium', jersey ? 'w-16 max-sm:px-1.5 sm:w-40' : 'hidden sm:table-cell')}>{jersey ? 'Nomor' : 'Catatan'}</th>
              <th className="w-10" />
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={r.id} className="border-t border-border">
                <td className="px-3 text-xs text-muted-foreground tabular-nums">{i + 1}</td>
                <td className="px-1.5">
                  <input value={r.name} onChange={(e) => set(r.id, { name: e.target.value })} placeholder={r.fit ? personName(r, i) : 'Nama'} className="h-10 w-full bg-transparent px-1.5 outline-none" />
                </td>
                <td className="px-1.5">
                  <select value={r.size} disabled={!!r.fit} title={r.fit ? 'Sudah diukur sendiri di menu Ukuran' : undefined} onChange={(e) => set(r.id, { size: e.target.value as Size })} className="h-10 w-full cursor-pointer bg-transparent px-1 outline-none">
                    {SIZES.map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                </td>
                <td className={cn('px-1.5', !jersey && 'hidden sm:table-cell')}>
                  <input value={r.note} onChange={(e) => set(r.id, { note: e.target.value })} placeholder="—" className="h-10 w-full bg-transparent px-1.5 outline-none" />
                </td>
                <td className="pr-2">
                  <button aria-label="Hapus baris" onClick={() => (!r.fit || confirm(`Hapus ${personName(r, i)} beserta ukurannya?`)) && onChange(rows.filter((x) => x.id !== r.id))} className="grid size-8 cursor-pointer place-items-center rounded-full text-foreground/40 hover:bg-foreground/5 hover:text-foreground">
                    <Trash2 className="size-3.5" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <button onClick={add} className="flex w-full cursor-pointer items-center justify-center gap-1.5 border-t border-border py-3 text-sm text-foreground/70 hover:bg-foreground/[0.03] hover:text-foreground">
          <Plus className="size-4" /> Tambah nama
        </button>
      </div>
      <details className="mt-3 rounded-2xl border border-dashed border-border px-4 py-3">
        <summary className="cursor-pointer text-sm text-muted-foreground">Tempel daftar dari Excel / WhatsApp</summary>
        <p className="mt-2 text-xs text-muted-foreground">Satu orang per baris: Nama, Ukuran, {jersey ? 'Nomor' : 'Catatan'} (dipisah koma atau tab).</p>
        <textarea value={paste} onChange={(e) => setPaste(e.target.value)} rows={4} placeholder={jersey ? 'Budi, L, 10\nAndi, M, 7' : 'Budi Santoso, L\nSiti Aminah, M, lengan pendek'} className="mt-2 w-full resize-none rounded-xl border border-border bg-card px-3 py-2 text-sm outline-none" />
        <Button size="sm" variant="outline" disabled={!paste.trim()} onClick={importPaste}>
          Masukkan ke daftar
        </Button>
      </details>
    </div>
  )
}

/** Ukuran satu orang dalam satu baris: Dada 95 · Perut 100 · … */
const fitText = (rows: ReturnType<typeof fitRows>) => rows.map((r) => `${r.short} ${r.value.toLocaleString('id-ID')}`).join(' · ')

function buildMessage({ product, design, order, sizes, q, fabricName, number }: { product: Product; design: Design; order: OrderDraft; sizes: Partial<Record<Size, number>>; q: Quote; fabricName: string; number: string }) {
  const lines: string[] = []
  const lanyard = !!product.model3d?.lanyard
  lines.push(`*PESANAN ${lanyard ? 'LANYARD' : 'SERAGAM'} — ${number}*`)
  lines.push('')
  lines.push(`Model: ${productLabel(product)}`)
  if (!lanyard) lines.push(`Bahan: ${fabricName}`)
  lines.push('Warna:')
  for (const g of colorGroups(product, design)) lines.push(`• ${colorName(g)}: ${g.parts.join(', ')}`)
  for (const e of q.extras) lines.push(`${e.label}: +${rupiah(e.price)}/pcs`)
  for (const g of activeSeams(product.model3d, design)) if (g.text) lines.push(`Garis ${g.label.toLowerCase()}: ${g.text}`)
  const pita = reflectiveText(design.reflective, design.layers)
  if (pita) lines.push(pita)
  const bis = bisText(product.model3d, design)
  if (bis) lines.push(bis)
  const choices = modelTexts(product.model3d, design)
  if (choices.length) lines.push('Pilihan model:')
  for (const t of choices) lines.push(`• ${t}`)
  const pockets = pocketTexts(product.model3d, design.pockets)
  if (pockets.length) lines.push('Saku:')
  for (const p of pockets) lines.push(`• ${p.title}${p.detail ? `: ${p.detail}` : ''}`)
  const layers = design.layers.filter((l) => !l.hidden)
  if (layers.length) {
    lines.push('')
    lines.push('*Desain:*')
    for (const l of layers) {
      const p = layerPrice(l, product)
      lines.push(`• ${techniqueLabel(l)} ${l.type === 'text' ? `"${l.text.replace(/\n/g, ' ')}"${l.box ? ' berkotak' : ''}` : l.type === 'pita' ? pitaText(l) : l.name} — ${lanyard ? p.label : `${sideName(product, l.side)}, ${p.label} (${rupiah(p.price)})`}`)
      for (const n of finishNotes(l)) lines.push(`   - ${n}`)
    }
  }
  if (!lanyard) {
    lines.push('')
    lines.push('*Ukuran:*')
    lines.push(SIZES.filter((s) => sizes[s]).map((s) => `${s}: ${sizes[s]}`).join(' · ') || '-')
  }
  if (order.useNames && order.names.some(isOrdered)) {
    lines.push('')
    const own = order.names.some((n) => fitRows(product.model3d, n.fit, design.shirt).length)
    lines.push(own ? '*Daftar nama & ukuran baju jadi (cm):*' : '*Daftar nama:*')
    order.names
      .map((n, i) => ({ ...n, name: personName(n, i), ordered: isOrdered(n) }))
      .filter((n) => n.ordered)
      .forEach((n, i) => {
        lines.push(`${i + 1}. ${n.name} (${n.size})${n.note ? ` — ${product.category === 'jersey' ? 'No. ' : ''}${n.note}` : ''}`)
        const rows = fitRows(product.model3d, n.fit, design.shirt)
        if (rows.length) lines.push(`   ${fitText(rows)}`)
      })
  }
  lines.push('')
  lines.push(`Jumlah: ${q.qty} pcs`)
  if (q.discount) lines.push(`Diskon: ${q.discountLabel} −${rupiah(q.discount)}`)
  lines.push(`*Total: ${rupiah(q.total)}* (rata-rata ${rupiah(q.average)}/pcs)`)
  lines.push('')
  lines.push(`Pemesan: ${order.customer.name}${order.customer.company ? ` (${order.customer.company})` : ''}`)
  lines.push(`WA: ${order.customer.phone}`)
  if (order.customer.address) lines.push(`Alamat: ${order.customer.address}`)
  if (order.targetDate) lines.push(`Target selesai: ${new Date(order.targetDate).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}`)
  if (order.notes) lines.push(`Catatan: ${order.notes}`)
  lines.push('')
  const files = designFiles(product.model3d, design)
  lines.push(files.length ? `(Gambar desain dan berkas aslinya saya lampirkan: ${files.join(', ')}.)` : '(Gambar desain saya lampirkan.)')
  return lines.join('\n')
}
