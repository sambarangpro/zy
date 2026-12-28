import { Suspense, useEffect, useState } from 'react'
import { lazyPart } from '@/app/lazyPart'
import { AppProvider, useApp } from '@/app/store'
import { useRoute } from '@/app/router'
import { useSelfUpdate } from '@/app/selfUpdate'
import { Shell } from '@/app/Shell'
import { RackPage } from '@/features/rack/RackPage'
import { SizeGuide } from '@/features/size-guide/SizeGuide'

const PAGE = { what: 'Halaman ini', page: true }
const StudioPage = lazyPart(() => import('@/features/studio/StudioPage').then((m) => m.StudioPage), PAGE)
const OrderPage = lazyPart(() => import('@/features/order/OrderPage').then((m) => m.OrderPage), PAGE)
const PortfolioPage = lazyPart(() => import('@/features/portfolio/PortfolioPage').then((m) => m.PortfolioPage), PAGE)
const AdminPage = lazyPart(() => import('@/features/admin/AdminPage').then((m) => m.AdminPage), PAGE)

function Pages() {
  const route = useRoute()
  const { product, lastProductId } = useApp()
  const [sizeGuide, setSizeGuide] = useState(false)
  useSelfUpdate(route.name)

  // Halaman mana pun bisa membuka panduan ukuran lewat event ini
  useEffect(() => {
    const open = () => setSizeGuide(true)
    window.addEventListener('zy:size-guide', open)
    return () => window.removeEventListener('zy:size-guide', open)
  }, [])

  const category = route.name === 'studio' ? product(route.productId)?.category : product(lastProductId)?.category

  return (
    <Shell route={route} onOpenSizeGuide={() => setSizeGuide(true)} bare={route.name === 'studio'} home={route.name === 'rack'}>
      <Suspense fallback={<div className="grid flex-1 place-items-center py-32 text-sm text-muted-foreground">Memuat…</div>}>
        {route.name === 'rack' && <RackPage />}
        {route.name === 'portfolio' && <PortfolioPage />}
        {route.name === 'studio' && <StudioPage productId={route.productId} person={route.person} />}
        {route.name === 'order' && <OrderPage />}
        {route.name === 'admin' && <AdminPage />}
      </Suspense>
      <SizeGuide key={category} open={sizeGuide} onClose={() => setSizeGuide(false)} category={category} />
    </Shell>
  )
}

export default function App() {
  return (
    <AppProvider>
      <Pages />
    </AppProvider>
  )
}

export { App }
