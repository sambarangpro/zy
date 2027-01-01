// Lembar cetak: SPK (untuk produksi) atau Invoice (untuk pelanggan).
import { useCutMap, type DesignPreview } from './useDesignPreviews'
import { createPortal } from 'react-dom'
import { useEffect } from 'react'
import { Printer, X } from 'lucide-react'
import { isOrdered, personName, type OrderDraft } from '@/app/store'
import { ZyLogo } from '@/components/brand/ZyLogo'
import { Button, Chip } from '@/components/ui/button'
import { productLabel, sideName, type Product } from '@/lib/catalog'
import { finishNotes, techniqueLabel, type Design } from '@/lib/design'
import { cutTexts } from '@/lib/cuts'
import type { fitRows } from '@/lib/fit'
import { designFiles } from '@/lib/lanyard'
import { activeSeams, cm, pitaText, reflectiveText } from '@/lib/model3d'
import { bisText, pocketTexts } from '@/lib/pockets'
import { modelTexts } from '@/lib/shirt'
import { colorGroups, colorName } from '@/lib/colorGroups'
import { layerPrice, SIZES, type Quote, type Size } from '@/lib/pricing'
import { rupiah } from '@/lib/format'
import { SHOP } from '@/config/shop'
import { QuoteTable } from './QuoteTable'

interface Props {
  mode: 'spk' | 'invoice'
  onMode: (m: 'spk' | 'invoice') => void
  onClose: () => void
  number: string
  product: Product
  design: Design
  order: OrderDraft
  sizes: Partial<Record<Size, number>>
  q: Quote
  fabricName: string
  previews: DesignPreview[]
  /** Orang yang diukur untuk penjahit, dan gambar bajunya (undefined = masih disiapkan). */
  measured: { id: string; name: string; note: string; rows: ReturnType<typeof fitRows> }[]
  photos: Record<string, string | null | undefined>
}

const fmtDate = (d?: string | Date) =>
  d ? new Date(d).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' }) : '—'

export function PrintSheet({ mode, onMode, onClose, number, product, design, order, sizes, q, fabricName, previews, measured, photos }: Props) {
  useEffect(() => {
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = prev
      window.removeEventListener('keydown', onKey)
    }
  }, [onClose])

  const layers = design.layers.filter((l) => !l.hidden)
  const jersey = product.category === 'jersey'
  const lanyard = product.category === 'lanyard'
  const files = designFiles(product.model3d, design)
  const spk = mode === 'spk'
  const map = useCutMap(product, design, spk)
  const cuts = cutTexts(product.model3d, design.cuts)
  const ready = measured.filter((r) => photos[r.id] !== undefined).length
  const waiting = map === undefined || (spk && ready < measured.length)
  // Di SPK orang yang diukur sudah ada di tabelnya sendiri
  const names = order.names.map((n, i) => ({ ...n, name: personName(n, i), ordered: isOrdered(n) })).filter((n) => n.ordered && !(spk && measured.some((r) => r.id === n.id)))
  // Lembar produksi: potongan warnanya diuraikan di petanya sendiri
  const choices = modelTexts(product.model3d, design).filter((t) => !map || !cuts.includes(t))

  return createPortal(
    <div className="fixed inset-0 z-[120] flex flex-col bg-foreground/40 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="flex items-center gap-2 border-b border-border bg-background px-4 py-3">
        <Chip active={spk} onClick={() => onMode('spk')}>
          SPK produksi
        </Chip>
        <Chip active={!spk} onClick={() => onMode('invoice')}>
          Invoice
        </Chip>
        <div className="ml-auto flex gap-2">
          <Button size="sm" disabled={waiting} onClick={() => window.print()}>
            <Printer />
            {waiting ? (
              measured.length > 1 ? `Menyiapkan ${ready}/${measured.length}…` : 'Menyiapkan…'
            ) : (
              <span>
                Cetak<span className="max-sm:hidden"> / simpan PDF</span>
              </span>
            )}
          </Button>
          <Button variant="ghost" size="icon-sm" aria-label="Tutup" onClick={onClose}>
            <X />
          </Button>
        </div>
      </div>
      <div className="flex-1 overflow-auto p-3 sm:p-8">
        <div id="print-sheet" className="mx-auto w-full max-w-[210mm] bg-white p-[12mm] text-[11px] leading-relaxed text-neutral-900 shadow-2xl">
          {/* Kop */}
          <div className="flex items-start justify-between gap-6 border-b border-neutral-900 pb-4">
            <div>
              <ZyLogo className="text-neutral-900" />
              <p className="mt-2 text-[10px] text-neutral-500">
                {SHOP.address} · WA {SHOP.whatsappDisplay}
              </p>
            </div>
            <div className="text-right">
              <p className="font-display text-3xl leading-none">{spk ? 'Surat Perintah Kerja' : 'Invoice'}</p>
              <p className="mt-1.5 tabular-nums text-[10px]">No. {number}</p>
              <p className="text-[10px] text-neutral-500">Tanggal {fmtDate(new Date())}</p>
            </div>
          </div>

          {/* Pemesan & target */}
          <div className="mt-4 grid grid-cols-2 gap-6">
            <Info title="Pemesan">
              <p className="font-medium">{order.customer.name || '—'}</p>
              {order.customer.company && <p>{order.customer.company}</p>}
              <p>WA {order.customer.phone || '—'}</p>
              {order.customer.address && <p className="text-neutral-600">{order.customer.address}</p>}
            </Info>
            <Info title={spk ? 'Produksi' : 'Rincian'}>
              <p>
                Model: <b>{productLabel(product)}</b>
              </p>
              {!lanyard && <p>Bahan: {fabricName}</p>}
              <p>Jumlah: {q.qty} pcs</p>
              <p>
                Target selesai: <b>{fmtDate(order.targetDate)}</b>
              </p>
            </Info>
          </div>

          {/* Gambar desain */}
          {/* Semua sisi dalam satu baris selebar kertas: lebar tiap gambar sebanding bentuknya, jadi tingginya sama */}
          <div className="mt-5 flex items-end justify-center gap-3 rounded-lg border border-neutral-200 bg-neutral-50 px-3 pt-3 pb-2 break-inside-avoid">
            {previews.map((p) => (
              <figure key={p.side} className="min-w-0 text-center" style={{ flex: `${p.aspect} 1 0`, maxWidth: `${p.aspect * 115}mm` }}>
                <img src={p.src} alt="" className="block h-auto w-full" />
                <figcaption className="mt-1 text-[9px] tracking-widest text-neutral-500 uppercase">{sideName(product, p.side)}</figcaption>
              </figure>
            ))}
          </div>

          <div className="mt-5 grid grid-cols-[1fr_1.3fr] gap-6">
            <Info title={lanyard ? 'Warna & pilihan' : 'Warna kain'}>
              {colorGroups(product, design).map((g) => (
                <div key={g.hex} className="mb-1.5 flex items-start gap-2">
                  <span className="mt-[3px] inline-block size-3 shrink-0 rounded-full border border-neutral-300" style={{ background: g.hex }} />
                  <div>
                    <p className="font-medium tabular-nums">{colorName(g)}</p>
                    <p className="text-neutral-600">{g.parts.join(', ')}</p>
                  </div>
                </div>
              ))}
              {activeSeams(product.model3d, design).map(
                (g) =>
                  g.text && (
                    <p key={g.side} className="flex items-center gap-2">
                      <span className="inline-block h-px w-3 bg-neutral-500" />
                      Garis {g.label.toLowerCase()} {g.text}
                    </p>
                  ),
              )}
              {reflectiveText(design.reflective, design.layers) && (
                <p className="flex items-center gap-2">
                  <span className="inline-block size-3 rounded-full border border-neutral-300 bg-[linear-gradient(135deg,#d9dadc,#9ea1a6)]" />
                  {reflectiveText(design.reflective, design.layers)}
                </p>
              )}
              {bisText(product.model3d, design) && (
                <p className="flex items-center gap-2">
                  <span className="inline-block size-3 rounded-full border border-neutral-300" style={{ background: design.bis?.color }} />
                  {bisText(product.model3d, design)}
                </p>
              )}
              {choices.map((t) => (
                <p key={t} className="mt-0.5 break-inside-avoid">
                  – {t}
                </p>
              ))}
              {spk && files.length > 0 && <p className="mt-0.5 break-inside-avoid">– Cetak dari berkas asli kiriman pelanggan: {files.join(', ')}</p>}
              {pocketTexts(product.model3d, design.pockets).map((p, i) => (
                <div key={i} className="mt-1.5 break-inside-avoid">
                  <p className="font-medium">{p.title}</p>
                  {p.detail && <p className="text-neutral-600">{p.detail}</p>}
                </div>
              ))}
            </Info>
            <Info title={jersey ? 'Nama, nomor & logo' : lanyard ? 'Logo & teks' : 'Detail sablon / bordir'}>
              {layers.length === 0 && <p>{lanyard && files.length ? 'Memakai desain jadi.' : 'Polos.'}</p>}
              <table className="w-full">
                <tbody>
                  {layers.map((l, i) => {
                    const p = layerPrice(l, product)
                    return (
                      <tr key={l.id} className="border-b border-neutral-100 align-top">
                        <td className="py-0.5 pr-2 text-neutral-400">{i + 1}</td>
                        <td className="py-0.5 pr-2">
                          <b>{techniqueLabel(l)}</b> {l.type === 'text' ? `“${l.text.replace(/\n/g, ' ')}” (${l.font}${l.box ? ', berkotak' : ''})` : l.type === 'pita' ? pitaText(l) : l.name}
                          <span className="block text-neutral-500">
                            {lanyard ? p.label : `${sideName(product, l.side)} · ${p.label}`}
                          </span>
                          {finishNotes(l).map((n) => (
                            <span key={n} className="block text-neutral-500">
                              – {n}
                            </span>
                          ))}
                        </td>
                        {!spk && !lanyard && <td className="py-0.5 text-right tabular-nums">{rupiah(p.price)}</td>}
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </Info>
          </div>

          {/* Ukuran */}
          {!lanyard && <Info title="Rincian ukuran" className="mt-5">
            <table className="w-full border-collapse text-center">
              <thead>
                <tr>
                  {SIZES.map((s) => (
                    <th key={s} className="border border-neutral-300 bg-neutral-100 py-1 font-medium">
                      {s}
                    </th>
                  ))}
                  <th className="border border-neutral-300 bg-neutral-900 py-1 font-medium text-white">Total</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  {SIZES.map((s) => (
                    <td key={s} className="border border-neutral-300 py-1.5 text-sm tabular-nums">
                      {sizes[s] || '–'}
                    </td>
                  ))}
                  <td className="border border-neutral-300 py-1.5 text-sm font-semibold tabular-nums">{q.qty}</td>
                </tr>
              </tbody>
            </table>
          </Info>}

          {names.length > 0 && (
            <Info title={`Daftar nama (${names.length})`} className="mt-5">
              <div className="columns-2 gap-6">
                {names.map((n, i) => (
                  <p key={n.id} className="flex break-inside-avoid items-center gap-2 border-b border-neutral-100 py-0.5">
                    {spk && <span className="inline-block size-2.5 shrink-0 border border-neutral-400" />}
                    <span className="w-5 text-neutral-400 tabular-nums">{i + 1}.</span>
                    <span className="flex-1">{n.name}</span>
                    <b>{n.size}</b>
                    {n.note && <span className={jersey ? undefined : 'text-neutral-500'}>· {jersey ? `No. ${n.note}` : n.note}</span>}
                  </p>
                ))}
              </div>
            </Info>
          )}

          {/* Pesanan penjahit: ukuran baju jadi tiap orang, lalu gambarnya */}
          {spk && measured.length > 0 && (
            <Info title={`Ukuran per orang, baju jadi dalam cm (${measured.length})`} className="mt-5">
              <table className="w-full border-collapse text-center">
                <thead>
                  <tr>
                    {['No.', 'Nama', ...measured[0]!.rows.map((r) => r.short)].map((h) => (
                      <th key={h} className={`border border-neutral-300 bg-neutral-100 px-1.5 py-1 font-medium ${h === 'Nama' ? 'text-left' : ''}`}>
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {measured.map((p, i) => (
                    <tr key={p.id} className="break-inside-avoid">
                      <td className="border border-neutral-300 py-1 tabular-nums">{i + 1}</td>
                      <td className="border border-neutral-300 px-1.5 py-1 text-left">
                        <b>{p.name}</b>
                        {p.note && <span className="text-neutral-500"> · {p.note}</span>}
                      </td>
                      {p.rows.map((r) => (
                        <td key={r.id} className="border border-neutral-300 py-1 text-sm tabular-nums">
                          {r.value.toLocaleString('id-ID')}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="mt-2 text-neutral-600">Jahit mengikuti ukuran ini. Ukuran badan dan lengan lain di lembar ini masih ukuran L.</p>
              <div className="mt-3 grid grid-cols-3 gap-[4mm]">
                {measured.map((p, i) => (
                  <figure key={p.id} className="flex break-inside-avoid flex-col border border-neutral-200 p-[2mm] text-center">
                    {photos[p.id] && <img src={photos[p.id]!} alt="" className="m-auto block h-auto max-h-[62mm] max-w-full" />}
                    <figcaption className="mt-1.5 font-medium">
                      {i + 1}. {p.name}
                    </figcaption>
                  </figure>
                ))}
              </div>
            </Info>
          )}

          {order.notes && (
            <Info title="Catatan" className="mt-5">
              <p className="whitespace-pre-wrap">{order.notes}</p>
            </Info>
          )}

          {spk ? (
            <Info title="Alur produksi" className="mt-5">
              <table className="w-full border-collapse">
                <thead>
                  <tr className="text-left">
                    {['Tahap', 'Penanggung jawab', 'Mulai', 'Selesai', 'Paraf'].map((h) => (
                      <th key={h} className="border border-neutral-300 bg-neutral-100 px-2 py-1 font-medium">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {(lanyard ? ['Cetak tali & kartu', 'Potong & jahit tali', 'Pasang kait & stopper', 'QC', 'Packing & kirim'] : ['Potong kain', 'Sablon / bordir', 'Jahit', 'Pasang kancing & finishing', 'QC & lipat', 'Packing & kirim']).map((t) => (
                    <tr key={t}>
                      <td className="border border-neutral-300 px-2 py-2.5">{t}</td>
                      {[0, 1, 2, 3].map((i) => (
                        <td key={i} className="border border-neutral-300" />
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </Info>
          ) : (
            <div className="mt-5 ml-auto max-w-[90mm]">
              <QuoteTable q={q} fabricName={fabricName} product={product} />
              <p className="mt-4 text-[10px] text-neutral-500">DP 50% untuk mulai produksi. Pelunasan sebelum barang dikirim.</p>
            </div>
          )}

          <div className="mt-8 grid grid-cols-3 gap-6 text-center text-[10px] text-neutral-500">
            {(spk ? ['Admin', 'Kepala produksi', 'QC'] : ['Pemesan', '', 'ZY Clothes']).map((r, i) => (
              <div key={i}>{r && <p className="border-t border-neutral-300 pt-10">{r}</p>}</div>
            ))}
          </div>

          {/* Lampiran untuk bagian potong, di halaman sendiri */}
          {map && (
            <Info title={`Peta potongan warna · No. ${number}`} className="mt-8 break-before-page print:mt-0">
              {measured.length > 0 && <p className="font-medium">Pola di bawah ini ukuran L; sesuaikan dengan ukuran tiap orang.</p>}
              <p className="text-neutral-600">
                Pola dilihat dari luar. Garis biru = garis potong. Kotak bantu 5 cm, dihitung dari garis tengah{map.rows[0]?.some((p) => p.pola === 'depan' || p.pola === 'belakang') && ' dan titik leher'}. Ukuran potongan = lebar × tinggi terluar, tanpa kampuh.
              </p>
              {map.rows.map((row, i) => (
                <div key={i} className={`flex flex-wrap items-end justify-center gap-x-[5mm] gap-y-4 ${i ? 'mt-4' : 'mt-3'}`}>
                  {row.map((p) => (
                    <figure key={p.pola} className="max-w-full break-inside-avoid text-center" style={{ width: `${p.widthMm}mm` }}>
                      <img src={p.src} alt="" className="block h-auto w-full" />
                      <figcaption className="mt-1 text-[9px] tracking-widest text-neutral-500 uppercase">{p.label}</figcaption>
                    </figure>
                  ))}
                </div>
              ))}
              <div className="mt-4 columns-2 gap-6 sm:columns-3">
                {map.pieces.map((r) => (
                  <p key={r.nomor} className="flex break-inside-avoid items-start gap-2 border-b border-neutral-100 py-1">
                    <span className="mt-[3px] inline-block size-3 shrink-0 rounded-full border border-neutral-300" style={{ background: r.warna }} />
                    <b className="tabular-nums">{r.nomor}.</b>
                    <span className="min-w-0">
                      {r.nama}
                      <span className="block text-neutral-600 tabular-nums">
                        {cm(r.w).replace(' cm', '')} × {cm(r.h)} · {r.warna.toUpperCase()}
                      </span>
                    </span>
                  </p>
                ))}
              </div>
              {map.notes.map((t) => (
                <p key={t} className="mt-1 break-inside-avoid">
                  – {t}
                </p>
              ))}
            </Info>
          )}
        </div>
      </div>
    </div>,
    document.body,
  )
}

function Info({ title, children, className }: { title: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={className}>
      <p className="mb-1.5 text-[9px] font-semibold tracking-[0.2em] text-neutral-500 uppercase">{title}</p>
      {children}
    </div>
  )
}
