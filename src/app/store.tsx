// ==========================================================
// Data bersama aplikasi: katalog, desain pelanggan (autosave), draf pesanan, mode admin.
// ==========================================================
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { MockupTemplate } from '@/types'
import { getMockupList, syncMockupsWithDisk } from '@/services/mockupStorage'
import { allFinished, CLOUD_LATE_EVENT, loadCloud } from '@/lib/cloud'
import { syncThemeFromCloud } from '@/lib/theme'
import { buildCatalog, defaultColors, forBuyers, withBuiltinMockups, type Product } from '@/lib/catalog'
import { upgradeDesign, type Design } from '@/lib/design'
import type { DesignFit } from '@/lib/fit'
import type { Size } from '@/lib/pricing'
import { withBrand } from '@/lib/jersey'
import { kvGet, kvSet, local } from '@/lib/kv'

export interface NameRow {
  id: string
  name: string
  size: Size
  note: string
  /** Pesanan penjahit: ukuran baju jadi orang ini (cm), diisi di menu Ukuran Studio; ukurannya lalu Custom. */
  fit?: DesignFit
}

/** Baris yang ikut dipesan: sudah bernama atau sudah diukur. */
export const isOrdered = (r: NameRow) => !!r.name.trim() || !!r.fit
/** Nama untuk ditampilkan; yang belum diberi nama memakai nomor urutnya. */
export const personName = (r: NameRow, i: number) => r.name.trim() || `Orang ${i + 1}`

export interface OrderDraft {
  fabricId?: string
  sizes: Partial<Record<Size, number>>
  /** Jumlah untuk produk yang dipesan per buah tanpa ukuran (lanyard). */
  pieces: number
  useNames: boolean
  names: NameRow[]
  customer: { name: string; company: string; phone: string; address: string }
  targetDate: string
  notes: string
}

export const EMPTY_ORDER: OrderDraft = {
  sizes: { S: 2, M: 4, L: 4, XL: 2 },
  pieces: 12,
  useNames: false,
  names: [],
  customer: { name: '', company: '', phone: '', address: '' },
  targetDate: '',
  notes: '',
}

interface AppState {
  /** Katalog (database) dan desain di perangkat sudah terbaca. */
  ready: boolean
  /** Desain di perangkat sudah terbaca; tidak menunggu database. */
  designsReady: boolean
  mockups: MockupTemplate[]
  setMockups: (list: MockupTemplate[]) => void
  catalog: Product[]
  product: (id?: string) => Product | undefined
  design: (product: Product) => Design
  saveDesign: (design: Design) => void
  /** Tuntaskan semua penyimpanan yang tertunda (perangkat & database). true = desain & isian pesanan aman bila halaman dimuat ulang. */
  settle: () => Promise<boolean>
  lastProductId?: string
  setLastProductId: (id: string) => void
  order: OrderDraft
  setOrder: (update: (prev: OrderDraft) => OrderDraft) => void
  admin: boolean
  setAdmin: (on: boolean) => void
}

const Ctx = createContext<AppState | null>(null)

const DESIGNS_KEY = 'designs_v2'

export function AppProvider({ children }: { children: ReactNode }) {
  const [stored, setMockups] = useState<MockupTemplate[]>(() => getMockupList())
  // Mockup 3D bawaan selalu ikut (agar kaos 3D bisa diatur dari Dasbor Admin)
  const mockups = useMemo(() => withBuiltinMockups(stored), [stored])
  const [designs, setDesigns] = useState<Record<string, Design>>({})
  const [synced, setSynced] = useState(false)
  const [designsReady, setDesignsReady] = useState(false)
  const ready = synced && designsReady
  const [lastProductId, setLastProductIdState] = useState<string | undefined>(() => local.get('zy_last_product', undefined))
  const [order, setOrderState] = useState<OrderDraft>(() => ({ ...EMPTY_ORDER, ...local.get<Partial<OrderDraft>>('zy_order_draft', {}) }))
  const [admin, setAdminState] = useState(() => local.get('zy_admin_mode', false))

  useEffect(() => {
    let alive = true
    // Dibaca terpisah: Studio harus dibuka dengan desain tersimpan walau database lambat menjawab
    void kvGet<Record<string, Design>>(DESIGNS_KEY)
      .then((saved) => {
        if (!alive || !saved) return
        const mine = Object.fromEntries(Object.entries(saved).map(([id, d]) => [id, upgradeDesign(d)]))
        setDesigns((now) => ({ ...mine, ...now }))
      })
      .catch(() => {})
      .then(() => alive && setDesignsReady(true))
    // Penyimpanan perangkat yang macet tidak boleh menahan Studio
    const giveUp = window.setTimeout(() => setDesignsReady(true), 5000)
    void syncMockupsWithDisk()
      .catch(() => [])
      .then((list) => {
        if (!alive) return
        if (list.length) setMockups(list)
        setSynced(true)
      })
    return () => {
      alive = false
      window.clearTimeout(giveUp)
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
  const written = useRef<Promise<boolean>>(Promise.resolve(true))
  const writeDesigns = useCallback(() => {
    window.clearTimeout(saveTimer.current)
    saveTimer.current = undefined
    written.current = kvSet(DESIGNS_KEY, designsRef.current)
  }, [])
  const saveDesign = useCallback(
    (design: Design) => {
      setDesigns((prev) => ({ ...prev, [design.productId]: design }))
      window.clearTimeout(saveTimer.current)
      saveTimer.current = window.setTimeout(writeDesigns, 500)
    },
    [writeDesigns],
  )

  // Produk yang harganya belum diisi hanya bisa dibuka Admin
  const catalog = useMemo(() => (admin ? buildCatalog(mockups) : forBuyers(buildCatalog(mockups))), [mockups, admin])
  const product = useCallback((id?: string) => catalog.find((p) => p.id === id), [catalog])

  const design = useCallback(
    (p: Product): Design => {
      const saved = designs[p.id]
      const colors = { ...defaultColors(p), ...(saved?.colors ?? {}) }
      const out: Design = saved ? { ...saved, colors } : { productId: p.id, colors, layers: [], updatedAt: 0 }
      return p.model3d?.jersey ? withBrand(p.model3d, out) : out
    },
    [designs],
  )

  const setLastProductId = useCallback((id: string) => {
    setLastProductIdState(id)
    local.set('zy_last_product', id)
  }, [])

  const orderWritten = useRef(true)
  const setOrder = useCallback((update: (prev: OrderDraft) => OrderDraft) => {
    setOrderState((prev) => {
      const next = update(prev)
      orderWritten.current = local.set('zy_order_draft', next)
      return next
    })
  }, [])

  const settle = useCallback(async () => {
    if (saveTimer.current !== undefined) writeDesigns()
    await allFinished()
    return (await written.current) && orderWritten.current
  }, [writeDesigns])

  const setAdmin = useCallback((on: boolean) => {
    setAdminState(on)
    local.set('zy_admin_mode', on)
  }, [])

  const value: AppState = {
    ready,
    designsReady,
    mockups,
    setMockups,
    catalog,
    product,
    design,
    saveDesign,
    settle,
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
