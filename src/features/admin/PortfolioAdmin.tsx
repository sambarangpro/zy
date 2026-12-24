// ==========================================================
// Dasbor Admin → Portofolio: susun dokumentasi pesanan asli (foto + catatan singkat).
// Lihat services/portfolioStorage.ts untuk tempat simpannya (file situs atau draf perangkat).
// ==========================================================
import { useEffect, useRef, useState } from 'react'
import { ArrowDown, ArrowUp, ImagePlus, Pencil, Plus, Trash2, Undo2, UploadCloud, X } from 'lucide-react'
import type { GarmentType, PortfolioItem } from '@/types'
import { Button } from '@/components/ui/button'
import { CATEGORY_LABEL } from '@/lib/catalog'
import { assetUrl } from '@/lib/assets'
import { cn } from '@/lib/utils'
import { compressPhoto } from '@/lib/photo'
import { discardPortfolioDraft, loadPortfolio, savePortfolio } from '@/services/portfolioStorage'
import { CLOUD_LATE_EVENT } from '@/lib/cloud'
import { PortfolioDesign } from './PortfolioDesign'

const MAX_PHOTOS = 6
const field = 'w-full rounded-xl border border-border bg-card px-3 py-2 text-sm outline-none transition-colors focus:border-foreground/40'

const blank = (): PortfolioItem => ({
  id: `p-${Date.now().toString(36)}`,
  title: '',
  client: '',
  category: 'kaos',
  fabric: '',
  technique: '',
  quantity: 0,
  description: '',
  photos: [],
  colors: { body: '#ffffff', collar: '#ffffff', sleeves: '#ffffff', pocket: '#ffffff', accent: '#ffffff' },
})

export function PortfolioAdmin() {
  const [items, setItems] = useState<PortfolioItem[] | null>(null)
  const [draft, setDraft] = useState(false)
  const [editing, setEditing] = useState<PortfolioItem | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [note, setNote] = useState<string | null>(null)

  useEffect(() => {
    let alive = true
    const load = () =>
      void loadPortfolio().then((r) => {
        if (!alive) return
        setItems(r.items)
        setDraft(r.draft)
      })
    load()
    window.addEventListener(CLOUD_LATE_EVENT, load)
    return () => {
      alive = false
      window.removeEventListener(CLOUD_LATE_EVENT, load)
    }
  }, [])

  const persist = async (next: PortfolioItem[]) => {
    setBusy('Menyimpan…')
    try {
      const r = await savePortfolio(next)
      setItems(r.items)
      setDraft(r.where === 'device')
      setNote(
        r.where === 'cloud'
          ? 'Tersimpan ke database. Semua perangkat dan pengunjung langsung melihatnya.'
          : r.where === 'file'
            ? 'Tersimpan ke file situs. Commit & push supaya semua pengunjung melihatnya.'
            : 'Tersimpan di perangkat ini saja (belum masuk sebagai admin database). Masuk lagi di Admin, lalu tekan "Kirim ke database".',
      )
      return true
    } catch (e) {
      setNote(`Gagal menyimpan: ${(e as Error).message}`)
      return false
    } finally {
      setBusy(null)
    }
  }

  const saveItem = async (item: PortfolioItem) => {
    if (!items) return
    const exists = items.some((x) => x.id === item.id)
    const next = exists ? items.map((x) => (x.id === item.id ? item : x)) : [item, ...items]
    if (await persist(next)) setEditing(null)
  }
  const remove = (item: PortfolioItem) => {
    if (!items || !confirm(`Hapus "${item.title || 'pesanan ini'}" dari portofolio?`)) return
    void persist(items.filter((x) => x.id !== item.id))
  }
  const move = (i: number, d: -1 | 1) => {
    if (!items) return
    const j = i + d
    if (j < 0 || j >= items.length) return
    const next = [...items]
    ;[next[i], next[j]] = [next[j]!, next[i]!]
    void persist(next)
  }
  const discard = async () => {
    if (!confirm('Buang perubahan portofolio yang hanya tersimpan di perangkat ini? Foto yang belum dikirim ikut terbuang.')) return
    await discardPortfolioDraft()
    const r = await loadPortfolio()
    setItems(r.items)
    setDraft(r.draft)
    setNote('Perubahan di perangkat ini dibuang. Yang tampil sekarang versi yang sudah terbit.')
  }

  return (
    <section className="paper mt-3 p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <ImagePlus className="size-4 text-muted-foreground" />
            <h2 className="text-sm font-semibold">Portofolio</h2>
          </div>
          <p className="mt-1 max-w-xl text-xs text-muted-foreground">
            Dokumentasi pesanan yang sudah jadi. Tiap pesanan: 1–{MAX_PHOTOS} foto (foto pertama jadi sampul), catatan singkat, dan desain 3D-nya bila ada. Tampil di halaman Portofolio dengan urutan seperti di sini. Di etalase, baju yang jenisnya sama mendapat tombol "Lihat portofolio" yang membuka halaman itu.
          </p>
        </div>
        <Button size="sm" onClick={() => setEditing(blank())} disabled={!items || !!busy}>
          <Plus /> Tambah pesanan
        </Button>
      </div>

      {draft && (
        <div className="mt-4 flex flex-wrap items-center gap-2 rounded-2xl border border-dashed border-foreground/25 bg-card px-3 py-2.5 text-xs">
          <span className="min-w-0 flex-1">Ada portofolio yang baru tersimpan di perangkat ini dan belum masuk database, jadi belum terlihat di perangkat lain.</span>
          <Button size="sm" variant="outline" disabled={!!busy} onClick={() => items && void persist(items)}>
            <UploadCloud /> Kirim ke database
          </Button>
          <Button size="sm" variant="ghost" onClick={discard}>
            <Undo2 /> Buang
          </Button>
        </div>
      )}
      {note && <p className="mt-3 text-xs text-muted-foreground">{note}</p>}

      <div className="mt-4 space-y-2">
        {items === null && <p className="text-xs text-muted-foreground">Memuat…</p>}
        {items?.length === 0 && (
          <p className="rounded-2xl border border-dashed border-border px-4 py-6 text-center text-xs text-muted-foreground">
            Belum ada pesanan. Halaman Portofolio menampilkan "segera hadir" sampai pesanan pertama ditambahkan.
          </p>
        )}
        {items?.map((p, i) => {
          const cover = p.photos?.[0] ?? p.imageUrl
          return (
            <div key={p.id} className="flex items-center gap-3 rounded-2xl border border-border bg-card p-2.5">
              <span className="grid size-14 shrink-0 place-items-center overflow-hidden rounded-xl bg-foreground/5">
                {cover ? <img src={assetUrl(cover)} alt="" className="size-full object-cover" /> : <ImagePlus className="size-4 text-muted-foreground" />}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">{p.title || 'Tanpa judul'}</span>
                <span className="block truncate text-xs text-muted-foreground">
                  {[p.client || 'Klien tidak disebut', CATEGORY_LABEL[p.category as GarmentType] ?? p.category, p.quantity ? `${p.quantity} pcs` : '', `${p.photos?.length ?? 0} foto`, p.design ? 'desain 3D' : '']
                    .filter(Boolean)
                    .join(' · ')}
                </span>
              </span>
              <span className="flex shrink-0 items-center">
                <IconBtn label="Naikkan" onClick={() => move(i, -1)} disabled={i === 0 || !!busy}>
                  <ArrowUp />
                </IconBtn>
                <IconBtn label="Turunkan" onClick={() => move(i, 1)} disabled={i === items.length - 1 || !!busy}>
                  <ArrowDown />
                </IconBtn>
                <IconBtn label="Ubah" onClick={() => setEditing(p)} disabled={!!busy}>
                  <Pencil />
                </IconBtn>
                <IconBtn label="Hapus" onClick={() => remove(p)} disabled={!!busy}>
                  <Trash2 />
                </IconBtn>
              </span>
            </div>
          )
        })}
      </div>

      {editing && <ItemForm item={editing} busy={busy} onCancel={() => setEditing(null)} onSave={saveItem} />}
    </section>
  )
}

function IconBtn({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled?: boolean; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
      className="grid size-8 cursor-pointer place-items-center rounded-full text-muted-foreground transition-colors hover:bg-foreground/5 hover:text-foreground disabled:cursor-default disabled:opacity-30 [&_svg]:size-4"
    >
      {children}
    </button>
  )
}

function ItemForm({ item, busy, onCancel, onSave }: { item: PortfolioItem; busy: string | null; onCancel: () => void; onSave: (item: PortfolioItem) => void }) {
  const [v, setV] = useState<PortfolioItem>(item)
  const [loading, setLoading] = useState(false)
  /** Gambar desain 3D sedang dibuat. */
  const [drawing, setDrawing] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const photos = v.photos ?? []
  const set = (p: Partial<PortfolioItem>) => setV((x) => ({ ...x, ...p }))

  const addPhotos = async (files: FileList | null) => {
    if (!files?.length) return
    setLoading(true)
    try {
      const room = MAX_PHOTOS - photos.length
      const urls = await Promise.all([...files].slice(0, room).map((f) => compressPhoto(f)))
      setV((x) => ({ ...x, photos: [...(x.photos ?? []), ...urls].slice(0, MAX_PHOTOS) }))
    } catch (e) {
      alert((e as Error).message)
    } finally {
      setLoading(false)
    }
  }
  const movePhoto = (i: number, d: -1 | 1) => {
    const next = [...photos]
    const j = i + d
    if (j < 0 || j >= next.length) return
    ;[next[i], next[j]] = [next[j]!, next[i]!]
    set({ photos: next })
  }

  const submit = () => {
    if (!v.title.trim()) return alert('Isi judul pesanan dulu, misalnya "PDH Dinas Kesehatan Maros".')
    if (!photos.length) return alert('Tambahkan minimal satu foto.')
    const body = v.colors.body
    onSave({
      ...v,
      title: v.title.trim(),
      client: v.client.trim(),
      fabric: v.fabric.trim(),
      technique: v.technique.trim(),
      description: v.description.trim(),
      quantity: Math.max(0, Math.round(Number(v.quantity) || 0)),
      colors: { ...v.colors, sleeves: body, pocket: body },
    })
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-foreground/30 backdrop-blur-sm sm:items-center sm:p-6" onClick={onCancel}>
      <div
        role="dialog"
        aria-label="Pesanan portofolio"
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-[1.75rem] border border-border bg-background shadow-2xl sm:rounded-[1.75rem]"
      >
        <div className="flex items-center justify-between border-b border-border px-5 py-3.5">
          <h3 className="text-sm font-semibold">{item.title ? 'Ubah pesanan' : 'Tambah pesanan'}</h3>
          <button type="button" onClick={onCancel} aria-label="Tutup" className="grid size-8 cursor-pointer place-items-center rounded-full hover:bg-foreground/5">
            <X className="size-4" />
          </button>
        </div>

        <div className="space-y-4 overflow-y-auto px-5 py-4">
          <div>
            <span className="mb-1.5 block text-xs font-semibold">
              Foto ({photos.length}/{MAX_PHOTOS}) · foto pertama jadi sampul
            </span>
            <input ref={input} type="file" accept="image/*" multiple className="hidden" onChange={(e) => {
              void addPhotos(e.target.files)
              e.target.value = ''
            }} />
            <div className="grid grid-cols-3 gap-2">
              {photos.map((src, i) => (
                <div key={i} className="group relative aspect-square overflow-hidden rounded-xl border border-border bg-foreground/5">
                  <img src={assetUrl(src)} alt={`Foto ${i + 1}`} className="size-full object-cover" />
                  {i === 0 && <span className="absolute top-1.5 left-1.5 rounded-full bg-background/90 px-2 py-0.5 text-[0.62rem] font-medium">Sampul</span>}
                  <div className="absolute inset-x-0 bottom-0 flex justify-between bg-gradient-to-t from-black/55 to-transparent p-1 text-white">
                    <span className="flex">
                      <PhotoBtn label="Geser ke kiri" onClick={() => movePhoto(i, -1)} disabled={i === 0}>
                        <ArrowUp className="-rotate-90" />
                      </PhotoBtn>
                      <PhotoBtn label="Geser ke kanan" onClick={() => movePhoto(i, 1)} disabled={i === photos.length - 1}>
                        <ArrowDown className="-rotate-90" />
                      </PhotoBtn>
                    </span>
                    <PhotoBtn label="Hapus foto" onClick={() => set({ photos: photos.filter((_, j) => j !== i) })}>
                      <Trash2 />
                    </PhotoBtn>
                  </div>
                </div>
              ))}
              {photos.length < MAX_PHOTOS && (
                <button
                  type="button"
                  onClick={() => input.current?.click()}
                  disabled={loading}
                  className="flex aspect-square cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-border text-xs text-muted-foreground transition-colors hover:border-foreground/30 disabled:cursor-wait"
                >
                  <ImagePlus className="size-5" />
                  {loading ? 'Mengolah…' : 'Tambah foto'}
                </button>
              )}
            </div>
          </div>

          <PortfolioDesign item={v} busy={drawing} onBusy={setDrawing} onChange={set} />

          <label className="block">
            <span className="mb-1 block text-xs font-semibold">Judul pesanan *</span>
            <input value={v.title} onChange={(e) => set({ title: e.target.value })} placeholder="Contoh: PDH Dinas Kesehatan Maros" className={field} />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-semibold">Nama klien</span>
            <input value={v.client} onChange={(e) => set({ client: e.target.value })} placeholder="Kosongkan bila klien tidak mau disebut" className={field} />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="mb-1 block text-xs font-semibold">Jenis produk</span>
              <select value={v.category} onChange={(e) => set({ category: e.target.value })} className={field}>
                {Object.entries(CATEGORY_LABEL).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-semibold">Jumlah (pcs)</span>
              <input type="number" min={0} value={v.quantity || ''} onChange={(e) => set({ quantity: Number(e.target.value) })} placeholder="Contoh: 120" className={cn(field, 'tabular-nums')} />
            </label>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="mb-1 block text-xs font-semibold">Bahan</span>
              <input value={v.fabric} onChange={(e) => set({ fabric: e.target.value })} placeholder="Contoh: American Drill" className={field} />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-semibold">Teknik</span>
              <input value={v.technique} onChange={(e) => set({ technique: e.target.value })} placeholder="Contoh: Bordir dada & lengan" className={field} />
            </label>
          </div>
          <label className="block">
            <span className="mb-1 block text-xs font-semibold">Cerita singkat</span>
            <textarea value={v.description} onChange={(e) => set({ description: e.target.value })} rows={3} placeholder="Satu atau dua kalimat tentang pesanan ini" className={cn(field, 'resize-none leading-relaxed')} />
          </label>
          {/* Dengan desain 3D, warnanya diambil dari desain itu */}
          {!v.design && (
            <>
              <div className="flex flex-wrap items-center gap-3">
                <span className="text-xs font-semibold">Warna utama</span>
                {(
                  [
                    ['body', 'Badan'],
                    ['collar', 'Kerah'],
                    ['accent', 'Aksen'],
                  ] as const
                ).map(([k, label]) => (
                  <label key={k} className="relative inline-flex h-8 cursor-pointer items-center gap-2 rounded-full border border-foreground/15 pr-3 pl-1.5 text-xs">
                    <span className="size-5 rounded-full border border-foreground/15" style={{ background: v.colors[k] }} />
                    {label}
                    <input type="color" value={v.colors[k] ?? '#ffffff'} onChange={(e) => set({ colors: { ...v.colors, [k]: e.target.value } })} className="absolute inset-0 cursor-pointer opacity-0" />
                  </label>
                ))}
              </div>
              <p className="text-[0.7rem] leading-relaxed text-muted-foreground">Warna dipakai tombol "Buat yang mirip": Studio dibuka dengan warna pesanan ini.</p>
            </>
          )}
        </div>

        <div className="flex justify-end gap-2 border-t border-border px-5 py-3">
          <Button variant="ghost" onClick={onCancel}>
            Batal
          </Button>
          <Button onClick={submit} disabled={!!busy || loading || drawing}>
            {busy ?? 'Simpan'}
          </Button>
        </div>
      </div>
    </div>
  )
}

function PhotoBtn({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled?: boolean; children: React.ReactNode }) {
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
