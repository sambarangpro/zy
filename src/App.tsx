import { lazy, Suspense, useEffect, useState } from 'react'
import { AppProvider, useApp } from '@/app/store'
import { useRoute } from '@/app/router'
import { useSelfUpdate } from '@/app/selfUpdate'
import { Shell } from '@/app/Shell'
import { RackPage } from '@/features/rack/RackPage'
import { SizeGuide } from '@/features/size-guide/SizeGuide'

const StudioPage = lazy(() => import('@/features/studio/StudioPage').then((m) => ({ default: m.StudioPage })))
const OrderPage = lazy(() => import('@/features/order/OrderPage').then((m) => ({ default: m.OrderPage })))
const PortfolioPage = lazy(() => import('@/features/portfolio/PortfolioPage').then((m) => ({ default: m.PortfolioPage })))
const AdminPage = lazy(() => import('@/features/admin/AdminPage').then((m) => ({ default: m.AdminPage })))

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
