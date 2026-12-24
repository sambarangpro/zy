import { useEffect, useState } from 'react'
import type { PortfolioItem } from '@/types'
import { CLOUD_LATE_EVENT } from '@/lib/cloud'
import { loadPortfolio } from '@/services/portfolioStorage'

/** Pesanan asli dari Dasbor Admin → Portofolio (di perangkat pemilik: drafnya bila ada). null = masih dimuat. */
export function usePortfolio(): PortfolioItem[] | null {
  const [items, setItems] = useState<PortfolioItem[] | null>(null)
  useEffect(() => {
    let alive = true
    const load = () => void loadPortfolio().then((r) => alive && setItems(r.items))
    load()
    window.addEventListener(CLOUD_LATE_EVENT, load)
    return () => {
      alive = false
      window.removeEventListener(CLOUD_LATE_EVENT, load)
    }
  }, [])
  return items
}
