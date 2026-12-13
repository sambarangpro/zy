// Penyimpanan kunci–nilai di IndexedDB (muat besar, untuk desain berisi gambar logo).
// Bila IndexedDB tidak tersedia (mode privat), data tetap ada selama tab terbuka.
const DB = 'zy_store'
const STORE = 'kv'
const memory = new Map<string, unknown>()

let dbPromise: Promise<IDBDatabase | null> | null = null
function db() {
  if (!dbPromise) {
    dbPromise = new Promise((resolve) => {
      try {
        const req = indexedDB.open(DB, 1)
        req.onupgradeneeded = () => req.result.createObjectStore(STORE)
        req.onsuccess = () => resolve(req.result)
        req.onerror = () => resolve(null)
      } catch {
        resolve(null)
      }
    })
  }
  return dbPromise
}

export async function kvGet<T>(key: string): Promise<T | undefined> {
  if (memory.has(key)) return memory.get(key) as T
  const d = await db()
  if (!d) return undefined
  return new Promise((resolve) => {
    const req = d.transaction(STORE, 'readonly').objectStore(STORE).get(key)
    req.onsuccess = () => resolve(req.result as T | undefined)
    req.onerror = () => resolve(undefined)
  })
}

export async function kvSet<T>(key: string, value: T): Promise<void> {
  memory.set(key, value)
  const d = await db()
  if (!d) return
  await new Promise<void>((resolve) => {
    const tx = d.transaction(STORE, 'readwrite')
    tx.objectStore(STORE).put(value, key)
    tx.oncomplete = () => resolve()
    tx.onerror = () => resolve()
  })
}

/** localStorage aman (tidak melempar error bila penuh / diblokir). */
export const local = {
  get<T>(key: string, fallback: T): T {
    try {
      const raw = localStorage.getItem(key)
      return raw ? (JSON.parse(raw) as T) : fallback
    } catch {
      return fallback
    }
  },
  set(key: string, value: unknown) {
    try {
      localStorage.setItem(key, JSON.stringify(value))
    } catch {
      /* penuh — abaikan */
    }
  },
}
