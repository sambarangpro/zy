// ==========================================================
// Editor produk (Dasbor Admin) → "Katalog model & varian": foto-foto yang dilihat pembeli
// lewat tombol "Lihat katalog" di rak & pop-upnya, sebelum foto pesanan berjenis sama dari Portofolio.
// Dipakai editor produk foto dan editor model 3D.
// ==========================================================
import { useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, ImagePlus, Trash2 } from 'lucide-react'
import type { CatalogPhoto } from '@/types'
import { assetUrl } from '@/lib/assets'
import { compressPhoto } from '@/lib/photo'

export const MAX_CATALOG_PHOTOS = 12

export function CatalogPhotosEditor({ value, onChange }: { value: CatalogPhoto[]; onChange: (next: CatalogPhoto[]) => void }) {
  const input = useRef<HTMLInputElement>(null)
  const [loading, setLoading] = useState(false)

  const add = async (files: FileList | null) => {
    if (!files?.length) return
    setLoading(true)
    try {
      const room = MAX_CATALOG_PHOTOS - value.length
      const srcs = await Promise.all([...files].slice(0, room).map((f) => compressPhoto(f, 1400)))
      onChange([...value, ...srcs.map((src) => ({ src }))].slice(0, MAX_CATALOG_PHOTOS))
    } catch (e) {
      alert((e as Error).message)
    } finally {
      setLoading(false)
    }
  }
  const move = (i: number, d: -1 | 1) => {
    const j = i + d
    if (j < 0 || j >= value.length) return
    const next = [...value]
    ;[next[i], next[j]] = [next[j]!, next[i]!]
    onChange(next)
  }
  const setCaption = (i: number, caption: string) => onChange(value.map((p, j) => (j === i ? { ...p, caption } : p)))

  return (
    <section className="space-y-2.5 border-b border-border p-4">
      <div>
        <p className="text-[12px] font-semibold">
          Katalog model & varian ({value.length}/{MAX_CATALOG_PHOTOS})
        </p>
        <p className="text-[10px] text-muted-foreground">
          Foto model lain, pilihan warna, atau detail jahitan. Pembeli melihatnya lewat tombol "Lihat katalog" di etalase. Beri keterangan singkat, misalnya "Biru dongker, lengan pendek". Foto pesanan berjenis sama di Portofolio ikut tampil otomatis, jadi tidak perlu diunggah lagi di sini.
        </p>
      </div>
      <input
        ref={input}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => {
          void add(e.target.files)
          e.target.value = ''
        }}
      />
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {value.map((p, i) => (
          <div key={i} className="rounded-xl border border-border bg-card p-1.5">
            <div className="relative aspect-square overflow-hidden rounded-lg bg-secondary">
              <img src={assetUrl(p.src)} alt={p.caption || `Katalog ${i + 1}`} className="size-full object-cover" />
              <div className="absolute inset-x-0 bottom-0 flex justify-between bg-gradient-to-t from-black/60 to-transparent p-1 text-white">
                <span className="flex">
                  <SmallBtn label="Geser ke kiri" onClick={() => move(i, -1)} disabled={i === 0}>
                    <ArrowLeft />
                  </SmallBtn>
                  <SmallBtn label="Geser ke kanan" onClick={() => move(i, 1)} disabled={i === value.length - 1}>
                    <ArrowRight />
                  </SmallBtn>
                </span>
                <SmallBtn label="Hapus foto" onClick={() => onChange(value.filter((_, j) => j !== i))}>
                  <Trash2 />
                </SmallBtn>
              </div>
            </div>
            <input
              value={p.caption ?? ''}
              onChange={(e) => setCaption(i, e.target.value)}
              placeholder="Keterangan"
              maxLength={60}
              className="mt-1.5 w-full rounded-md border border-border bg-background px-2 py-1 text-[11px] outline-none focus:border-foreground/40"
            />
          </div>
        ))}
        {value.length < MAX_CATALOG_PHOTOS && (
          <button
            type="button"
            onClick={() => input.current?.click()}
            disabled={loading}
            className="flex aspect-square cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-border bg-secondary/50 p-2 text-center transition-colors hover:border-foreground/30 hover:bg-foreground/5 disabled:cursor-wait"
          >
            <ImagePlus className="mb-1 size-5" />
            <span className="text-[11px] font-bold">{loading ? 'Mengolah…' : 'Tambah foto'}</span>
            <span className="mt-0.5 text-[9px] text-muted-foreground">Bisa pilih beberapa sekaligus</span>
          </button>
        )}
      </div>
    </section>
  )
}

function SmallBtn({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled?: boolean; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
      className="grid size-7 cursor-pointer place-items-center rounded-full hover:bg-white/20 disabled:opacity-30 [&_svg]:size-3.5"
    >
      {children}
    </button>
  )
}
