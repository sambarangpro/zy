// ==========================================================
// Data bersama aplikasi: katalog, desain pelanggan (autosave), draf pesanan, mode admin.
// ==========================================================
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { MockupTemplate } from '@/types'
import { getMockupList, syncMockupsWithDisk } from '@/services/mockupStorage'
import { CLOUD_LATE_EVENT, loadCloud } from '@/lib/cloud'
import { syncThemeFromCloud } from '@/lib/theme'
import { buildCatalog, defaultColors, withBuiltinMockups, type Product } from '@/lib/catalog'
import type { Design } from '@/lib/design'
import type { Size } from '@/lib/pricing'
import { kvGet, kvSet, local } from '@/lib/kv'
import { withKnownFonts } from '@/lib/design'

export interface NameRow {
  id: string
  name: string
  size: Size
  note: string
}

export interface OrderDraft {
  fabricId?: string
  sizes: Partial<Record<Size, number>>
  useNames: boolean
  names: NameRow[]
  customer: { name: string; company: string; phone: string; address: string }
  targetDate: string
  notes: string
}

export const EMPTY_ORDER: OrderDraft = {
  sizes: { S: 2, M: 4, L: 4, XL: 2 },
  useNames: false,
  names: [],
  customer: { name: '', company: '', phone: '', address: '' },
  targetDate: '',
  notes: '',
}

interface AppState {
  ready: boolean
  mockups: MockupTemplate[]
  setMockups: (list: MockupTemplate[]) => void
  catalog: Product[]
  product: (id?: string) => Product | undefined
  design: (product: Product) => Design
  saveDesign: (design: Design) => void
  lastProductId?: string
  setLastProductId: (id: string) => void
  order: OrderDraft
  setOrder: (update: (prev: OrderDraft) => OrderDraft) => void
  admin: boolean
  setAdmin: (on: boolean) => void
}

const Ctx = createContext<AppState | null>(null)

const DESIGNS_KEY = 'designs_v2'

/** Raglan sempat tayang dengan lengan navy bawaan; desain yang masih memakai warna bawaan lama itu ikut warna bawaan baru. */
function oldRaglanDefaults(d: Design): Design {
  const c = d.colors
  if (d.productId !== 'kaos-raglan' || c.sleeves !== '#1f2a44' || (c.trim && c.trim !== '#ffffff')) return d
  const { sleeves: _s, trim: _t, ...rest } = c
  return { ...d, colors: rest }
}

/** Jas sebelum saku bisa dipilih: satu warna "tutup kantong" untuk semua kain saku → warna Saku ikut warna itu. */
function oldPocketColor(d: Design): Design {
  const c = d.colors
  return d.productId === 'almamater' && c.flap && !c.pocket ? { ...d, colors: { ...c, pocket: c.flap } } : d
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [stored, setMockups] = useState<MockupTemplate[]>(() => getMockupList())
  // Mockup 3D bawaan selalu ikut (agar kaos 3D bisa diatur dari Dasbor Admin)
  const mockups = useMemo(() => withBuiltinMockups(stored), [stored])
  const [designs, setDesigns] = useState<Record<string, Design>>({})
  const [ready, setReady] = useState(false)
  const [lastProductId, setLastProductIdState] = useState<string | undefined>(() => local.get('zy_last_product', undefined))
  const [order, setOrderState] = useState<OrderDraft>(() => ({ ...EMPTY_ORDER, ...local.get<Partial<OrderDraft>>('zy_order_draft', {}) }))
  const [admin, setAdminState] = useState(() => local.get('zy_admin_mode', false))

  useEffect(() => {
    let alive = true
    Promise.all([syncMockupsWithDisk().catch(() => []), kvGet<Record<string, Design>>(DESIGNS_KEY)]).then(([synced, saved]) => {
      if (!alive) return
      if (synced.length) setMockups(synced)
      if (saved) setDesigns(Object.fromEntries(Object.entries(saved).map(([id, d]) => [id, withKnownFonts(oldPocketColor(oldRaglanDefaults(d)))])))
      setReady(true)
    })
    return () => {
      alive = false
    }
  }, [])

  // Kembali ke situs (pindah tab/aplikasi): ambil ulang isian database, jadi perubahan dari
  // perangkat lain ikut tampil tanpa memuat ulang halaman.
  useEffect(() => {
    let last = Date.now()
    const apply = () => {
      void syncThemeFromCloud()
      syncMockupsWithDisk()
        .then((list) => list.length && setMockups(list))
        .catch(() => {})
    }
    const refresh = () => {
      if (document.visibilityState !== 'visible' || Date.now() - last < 30_000) return
      last = Date.now()
      loadCloud(true).then((data) => data && apply())
    }
    document.addEventListener('visibilitychange', refresh)
    // Database terlambat menjawab: data cadangan yang telanjur tampil diganti data database
    window.addEventListener(CLOUD_LATE_EVENT, apply)
    return () => {
      document.removeEventListener('visibilitychange', refresh)
      window.removeEventListener(CLOUD_LATE_EVENT, apply)
    }
  }, [])

  // Simpan desain (ditunda sedikit agar tidak menulis di setiap gerakan)
  const saveTimer = useRef<number | undefined>(undefined)
  const designsRef = useRef(designs)
  designsRef.current = designs
  const saveDesign = useCallback((design: Design) => {
    setDesigns((prev) => ({ ...prev, [design.productId]: design }))
    window.clearTimeout(saveTimer.current)
    saveTimer.current = window.setTimeout(() => kvSet(DESIGNS_KEY, designsRef.current), 500)
  }, [])

  const catalog = useMemo(() => buildCatalog(mockups), [mockups])
  const product = useCallback((id?: string) => catalog.find((p) => p.id === id), [catalog])

  const design = useCallback(
    (p: Product): Design => {
      const saved = designs[p.id]
      const colors = { ...defaultColors(p), ...(saved?.colors ?? {}) }
      return saved ? { ...saved, colors } : { productId: p.id, colors, layers: [], updatedAt: 0 }
    },
    [designs],
  )

  const setLastProductId = useCallback((id: string) => {
    setLastProductIdState(id)
    local.set('zy_last_product', id)
  }, [])

  const setOrder = useCallback((update: (prev: OrderDraft) => OrderDraft) => {
    setOrderState((prev) => {
      const next = update(prev)
      local.set('zy_order_draft', next)
      return next
    })
  }, [])

  const setAdmin = useCallback((on: boolean) => {
    setAdminState(on)
    local.set('zy_admin_mode', on)
  }, [])

  const value: AppState = {
    ready,
    mockups,
    setMockups,
    catalog,
    product,
    design,
    saveDesign,
    lastProductId,
    setLastProductId,
    order,
    setOrder,
    admin,
    setAdmin,
  }
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useApp() {
  const ctx = useContext(Ctx)
  if (!ctx) throw new Error('useApp harus di dalam <AppProvider>')
  return ctx
}
