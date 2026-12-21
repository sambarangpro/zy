// ==========================================================
// Portofolio (dokumentasi pesanan asli) — diisi dari Dasbor Admin.
//
// Yang dilihat pengunjung: public/portfolio-db.json + foto di public/portfolio/ (ikut terbit
// setelah commit & push). Di pratinjau komputer pemilik, Simpan langsung menulis kedua tempat
// itu lewat /api/portfolio. Di situs live (tanpa server), Simpan hanya menyimpan "draf" di
// perangkat itu (IndexedDB, foto ikut di dalamnya); draf bisa diunduh sebagai satu file untuk
// diterbitkan, atau dibuang.
// ==========================================================
import type { PortfolioItem } from '@/types'

const DB = 'zy_portfolio'
const STORE = 'kv'
const DRAFT = 'draft'

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1)
    req.onupgradeneeded = () => req.result.createObjectStore(STORE)
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

async function idb<T>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest): Promise<T> {
  const db = await openDb()
  return new Promise<T>((resolve, reject) => {
    const req = run(db.transaction(STORE, mode).objectStore(STORE))
    req.onsuccess = () => resolve(req.result as T)
    req.onerror = () => reject(req.error)
  })
}

async function readDraft(): Promise<PortfolioItem[] | null> {
  try {
    const v = await idb<PortfolioItem[] | undefined>('readonly', (s) => s.get(DRAFT))
    return Array.isArray(v) ? v : null
  } catch {
    return null
  }
}

/** Portofolio yang sudah terbit (sama untuk semua pengunjung). */
export async function loadPublishedPortfolio(): Promise<PortfolioItem[]> {
  try {
    const res = await fetch('./portfolio-db.json', { cache: 'no-cache' })
    if (!res.ok) return []
    const data = (await res.json()) as unknown
    return Array.isArray(data) ? (data as PortfolioItem[]) : []
  } catch {
    return []
  }
}

/** Yang ditampilkan di perangkat ini: draf (bila ada) atau versi terbit. */
export async function loadPortfolio(): Promise<{ items: PortfolioItem[]; draft: boolean }> {
  const draft = await readDraft()
  if (draft) return { items: draft, draft: true }
  return { items: await loadPublishedPortfolio(), draft: false }
}

/**
 * Simpan. 'file' = tertulis ke file situs (pratinjau komputer pemilik; tinggal commit & push),
 * 'device' = hanya draf di perangkat ini.
 */
export async function savePortfolio(items: PortfolioItem[]): Promise<{ where: 'file' | 'device'; items: PortfolioItem[] }> {
  try {
    const res = await fetch('/api/portfolio', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(items),
    })
    if (res.ok) {
      const saved = (await res.json()) as { items?: PortfolioItem[] }
      await discardPortfolioDraft()
      return { where: 'file', items: saved.items ?? items }
    }
  } catch {
    // jatuh ke draf perangkat
  }
  await idb('readwrite', (s) => s.put(items, DRAFT))
  return { where: 'device', items }
}

export async function discardPortfolioDraft() {
  try {
    await idb('readwrite', (s) => s.delete(DRAFT))
  } catch {
    // abaikan
  }
}

/** Unduh draf (beserta fotonya) sebagai satu file untuk dikirim & diterbitkan. */
export function downloadPortfolio(items: PortfolioItem[]) {
  const blob = new Blob([JSON.stringify(items)], { type: 'application/json' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  const d = new Date()
  a.download = `portofolio-zy-${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}.json`
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}

/** Foto dari HP/kamera → WebP maks. 1600 px (ratusan KB, bukan MB), agar situs tetap ringan. */
export function compressPhoto(file: File, max = 1600): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('File bukan gambar'))
    }
    img.onload = () => {
      URL.revokeObjectURL(url)
      const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight))
      const c = document.createElement('canvas')
      c.width = Math.round(img.naturalWidth * k)
      c.height = Math.round(img.naturalHeight * k)
      const ctx = c.getContext('2d')
      if (!ctx) return reject(new Error('Browser tidak bisa mengolah foto'))
      ctx.drawImage(img, 0, 0, c.width, c.height)
      const webp = c.toDataURL('image/webp', 0.85)
      resolve(webp.startsWith('data:image/webp') ? webp : c.toDataURL('image/jpeg', 0.85))
    }
    img.src = url
  })
}
