// ==========================================================
// Dasbor Admin → Portofolio → satu pesanan: desain 3D yang boleh dipakai lagi oleh pengunjung.
// Disalin dari Studio di perangkat ini; mengubah desain di Studio sesudahnya tidak mengubah portofolio.
// ==========================================================
import { useState } from 'react'
import { LoaderCircle } from 'lucide-react'
import type { PortfolioItem } from '@/types'
import { useApp } from '@/app/store'
import { Button, Chip } from '@/components/ui/button'
import { SwitchRow } from '@/features/studio/modelFields'
import { assetUrl } from '@/lib/assets'
import { productFor, productLabel, type Product } from '@/lib/catalog'
import type { Design } from '@/lib/design'
import { designColors, designProduct, designShots, hasMarks, withoutMarks } from '@/lib/portfolioDesign'

const edited = (at: number) => new Date(at).toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

export function PortfolioDesign({ item, busy, onBusy, onChange }: { item: PortfolioItem; busy: boolean; onBusy: (busy: boolean) => void; onChange: (p: Partial<PortfolioItem>) => void }) {
  const { catalog, design: designOf } = useApp()
  /** Desain lengkap dengan logo & tulisannya; yang masuk portofolio bisa tanpa keduanya. */
  const [full, setFull] = useState(item.design)
  const [picking, setPicking] = useState(false)
  const [failed, setFailed] = useState(false)
  const product = designProduct(catalog, item)
  const mine = catalog
    .filter((p) => !p.showcaseOnly)
    .map((p) => ({ product: p, design: designOf(p) }))
    .filter((x) => x.design.updatedAt > 0)

  const attach = async (p: Product, design: Design, marks: boolean) => {
    onBusy(true)
    setFailed(false)
    try {
      const kept = marks ? design : withoutMarks(design)
      const shots = await designShots(p, kept)
      setFull(design)
      setPicking(false)
      onChange({ design: kept, designShots: shots, category: p.category, colors: designColors(p, kept) })
    } catch {
      setFailed(true)
    } finally {
      onBusy(false)
    }
  }

  return (
    <div>
      <span className="mb-1.5 block text-xs font-semibold">Desain 3D · boleh dikosongkan</span>
      {item.design && product && (
        <div className="space-y-3 rounded-2xl border border-border p-3">
          <div className="flex items-center gap-4">
            <div className="flex h-28 shrink-0 items-center gap-2">
              {item.designShots?.map((src, i) => (
                <img key={i} src={assetUrl(src)} alt={i ? 'Tampak belakang' : 'Tampak depan'} className="h-full w-auto object-contain" />
              ))}
            </div>
            <div className="min-w-0">
              <p className="text-sm font-medium">{productLabel(productFor(product, item.design))}</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                <Button size="sm" variant="outline" disabled={busy} onClick={() => setPicking((v) => !v)}>
                  Ganti
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={busy}
                  onClick={() => {
                    setFull(undefined)
                    onChange({ design: undefined, designShots: undefined })
                  }}
                >
                  Lepas
                </Button>
              </div>
            </div>
          </div>
          {full && hasMarks(full) && (
            <SwitchRow
              title="Sertakan logo & tulisan"
              hint={hasMarks(item.design) ? 'Pemakai desain ini ikut mendapat logo dan tulisan klien.' : 'Logo dan tulisan klien tidak ikut ke pemakai desain ini.'}
              on={hasMarks(item.design)}
              disabled={busy}
              onToggle={() => void attach(product, full, !hasMarks(item.design!))}
            />
          )}
        </div>
      )}
      {(!product || picking) && (
        <div className={product ? 'mt-2' : 'rounded-2xl border border-dashed border-border p-3'}>
          <p className="text-xs leading-relaxed text-muted-foreground">
            {mine.length
              ? 'Pilih desain dari Studio di perangkat ini. Pengunjung bisa memakainya lagi lewat tombol "Gunakan desain ini".'
              : 'Belum ada desain di perangkat ini. Buat dulu di Studio, lalu kembali ke sini. Pengunjung bisa memakainya lagi lewat tombol "Gunakan desain ini".'}
          </p>
          {mine.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {mine.map((x) => (
                <Chip key={x.product.id} disabled={busy} className="disabled:cursor-wait disabled:opacity-50" onClick={() => void attach(x.product, x.design, false)}>
                  {x.product.name}
                  <span className="text-muted-foreground">{edited(x.design.updatedAt)}</span>
                </Chip>
              ))}
            </div>
          )}
        </div>
      )}
      <p role="status" className="mt-2 flex items-center gap-1.5 text-xs text-muted-foreground empty:hidden">
        {busy ? (
          <>
            <LoaderCircle className="size-3.5 animate-spin" /> Menyiapkan gambar 3D…
          </>
        ) : failed ? (
          'Gambar 3D gagal dibuat. Pilih desainnya sekali lagi. Bila tetap gagal, simpan dulu pesanan ini, lalu muat ulang halaman.'
        ) : null}
      </p>
    </div>
  )
}
