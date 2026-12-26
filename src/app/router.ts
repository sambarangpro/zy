// ==========================================================
// Navigasi berbasis "#/..." — aman untuk GitHub Pages (tanpa server),
// tombol Kembali di browser/HP berfungsi, dan alamat bisa dibagikan.
// ==========================================================
import { useSyncExternalStore } from 'react'
import { flushSync } from 'react-dom'

export type Route =
  | { name: 'rack'; category?: string }
  /** `person`: langsung ke menu Ukuran untuk orang ini (id di daftar nama pesanan). */
  | { name: 'studio'; productId?: string; person?: string }
  | { name: 'order' }
  | { name: 'portfolio'; category?: string }
  | { name: 'admin' }

export function parseHash(hash: string): Route {
  const [path = '', query = ''] = hash.replace(/^#\/?/, '').split('?')
  const [head, arg] = path.split('/')
  const params = new URLSearchParams(query)
  switch (head) {
    case 'studio':
      return { name: 'studio', productId: arg ? decodeURIComponent(arg) : undefined, person: params.get('ukur') ?? undefined }
    case 'pesan':
      return { name: 'order' }
    case 'portofolio':
      return { name: 'portfolio', category: arg ? decodeURIComponent(arg) : undefined }
    case 'admin':
      return { name: 'admin' }
    default:
      return { name: 'rack', category: params.get('kategori') ?? undefined }
  }
}

export function hrefOf(route: Route): string {
  switch (route.name) {
    case 'studio':
      return route.productId ? `#/studio/${encodeURIComponent(route.productId)}${route.person ? `?ukur=${encodeURIComponent(route.person)}` : ''}` : '#/studio'
    case 'order':
      return '#/pesan'
    case 'portfolio':
      return route.category ? `#/portofolio/${encodeURIComponent(route.category)}` : '#/portofolio'
    case 'admin':
      return '#/admin'
    default:
      return route.category ? `#/?kategori=${encodeURIComponent(route.category)}` : '#/'
  }
}

let current: Route = typeof window === 'undefined' ? { name: 'rack' } : parseHash(window.location.hash)
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())

if (typeof window !== 'undefined') {
  window.addEventListener('hashchange', () => {
    const next = parseHash(window.location.hash)
    withTransition(() => {
      current = next
      emit()
    })
  })
}

type ViewTransitionLike = { ready: Promise<void>; finished: Promise<void>; updateCallbackDone: Promise<void> }
type DocWithVT = Document & { startViewTransition?: (cb: () => void) => ViewTransitionLike }
const ignore = () => {}

/** Jalankan perubahan tampilan dengan animasi transisi bila browser mendukung. */
export function withTransition(update: () => void) {
  const doc = document as DocWithVT
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  if (!doc.startViewTransition || reduce) {
    update()
    return
  }
  // Transisi yang dilewati (pindah halaman cepat) bukan error — abaikan saja.
  const t = doc.startViewTransition(() => flushSync(update))
  t.ready.catch(ignore)
  t.finished.catch(ignore)
  t.updateCallbackDone.catch(ignore)
}

export function navigate(route: Route, opts: { replace?: boolean } = {}) {
  const href = hrefOf(route)
  withTransition(() => {
    current = route
    if (opts.replace) window.history.replaceState(null, '', href)
    else window.history.pushState(null, '', href)
    emit()
  })
  if (route.name !== 'rack') window.scrollTo({ top: 0 })
}

export function useRoute(): Route {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    () => current,
  )
}
