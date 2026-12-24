// ==========================================================
// Portofolio (dokumentasi pesanan asli) — diisi dari Dasbor Admin.
//
// Yang dilihat pengunjung: database online (lib/cloud.ts); cadangannya public/portfolio-db.json
// + foto di public/portfolio/ (ikut terbit setelah commit & push). Di pratinjau komputer pemilik, Simpan langsung menulis kedua tempat
// itu lewat /api/portfolio. Admin yang sudah masuk menyimpan ke database. Bila tidak keduanya,
// Simpan hanya menyimpan "draf" di perangkat itu (IndexedDB, foto ikut di dalamnya); draf bisa
// dikirim ke database setelah masuk admin, atau dibuang.
// ==========================================================
import type { PortfolioItem } from '@/types'
import { cloudValue, isCloudAdmin, mustFinish, saveCloud } from '@/lib/cloud'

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

/** Portofolio yang sudah terbit (sama untuk semua pengunjung): database online, cadangannya file. */
export async function loadPublishedPortfolio(): Promise<PortfolioItem[]> {
  const cloud = await cloudValue<PortfolioItem[]>('portfolio')
  if (Array.isArray(cloud)) return cloud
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
export const savePortfolio = (items: PortfolioItem[]) => mustFinish(writePortfolio(items))

async function writePortfolio(items: PortfolioItem[]): Promise<{ where: 'cloud' | 'file' | 'device'; items: PortfolioItem[] }> {
  // Admin yang sudah masuk: langsung ke database, semua perangkat ikut berubah
  if (await isCloudAdmin()) {
    const stored = await saveCloud('portfolio', items)
    await discardPortfolioDraft()
    return { where: 'cloud', items: stored }
  }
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

