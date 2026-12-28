// ==========================================================
// Bagian situs yang berkasnya baru diambil saat dibuka (halaman, kanvas 3D).
//
// Bila sinyal putus saat berkas itu diambil, yang tampil pesan dengan tombol "Coba lagi", bukan layar kosong,
// dan bagiannya terbuka sendiri begitu internetnya tersambung lagi.
// ==========================================================
import { Component, lazy, useCallback, useEffect, useRef, useState, type ComponentType, type ReactNode } from 'react'
import { CircleAlert, WifiOff } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { hrefOf } from './router'
import { useApp } from './store'

const RECHECK = 4_000

/** Situsnya sungguh bisa dihubungi? navigator.onLine tetap "ya" pada wifi tanpa internet. 'no-store' melewati salinan offline. */
async function reachable(): Promise<boolean> {
  try {
    return (await fetch(window.location.href.split('#')[0]!, { method: 'HEAD', cache: 'no-store', signal: AbortSignal.timeout?.(8_000) })).ok
  } catch {
    return false
  }
}

interface LoadFailedProps {
  /** Yang gagal dimuat, mis. "Halaman ini". */
  what: string
  /** Kalimat saat internetnya tersambung (bawaan: sambungannya sempat terputus). */
  children?: ReactNode
  /** Seluruh halaman yang gagal: ada jalan kembali ke Koleksi. */
  page?: boolean
  onRetry: () => unknown
}

/** Pesan gagal memuat. Mencoba lagi sendiri hanya setelah internetnya terbukti putus lalu tersambung, jadi tidak berulang tanpa henti. */
export function LoadFailed({ what, children, page, onRetry }: LoadFailedProps) {
  const [offline, setOffline] = useState(false)
  const [busy, setBusy] = useState(false)
  const retry = useRef(onRetry)
  useEffect(() => {
    retry.current = onRetry
  })

  useEffect(() => {
    let alive = true
    let checking = false
    let wasOffline = false
    const check = async () => {
      if (checking || document.hidden) return
      checking = true
      const ok = await reachable()
      checking = false
      if (!alive) return
      setOffline(!ok)
      if (ok && wasOffline) void retry.current()
      wasOffline = !ok
    }
    void check()
    const timer = window.setInterval(check, RECHECK)
    window.addEventListener('online', check)
    document.addEventListener('visibilitychange', check)
    return () => {
      alive = false
      window.clearInterval(timer)
      window.removeEventListener('online', check)
      document.removeEventListener('visibilitychange', check)
    }
  }, [])

  const press = async () => {
    setBusy(true)
    const ok = await reachable()
    setOffline(!ok)
    if (ok) await retry.current()
    setBusy(false)
  }

  const Icon = offline ? WifiOff : CircleAlert
  return (
    <div role="alert" data-page-failed={page || undefined} className="grid flex-1 place-items-center px-6 py-24 text-center">
      <div className="flex max-w-xs flex-col items-center gap-3">
        {offline && (
          // Huruf Arab bawaan perangkat: huruf dari internet tidak bisa diambil saat sinyal putus
          <figure className="mb-5 flex flex-col items-center gap-1.5">
            <blockquote lang="ar" dir="rtl" className="font-[Noto_Naskh_Arabic,Geeza_Pro,Traditional_Arabic,serif] text-[2.1rem] leading-[1.8]">
              إِنَّ اللَّهَ مَعَ الصَّابِرِينَ
            </blockquote>
            <figcaption className="text-sm text-balance">
              “Sungguh, Allah beserta orang-orang yang sabar.”
              <span className="mt-1 block text-xs text-muted-foreground">QS. Al-Baqarah: 153</span>
            </figcaption>
          </figure>
        )}
        <Icon className="size-6 text-muted-foreground" />
        <p className="font-medium">{offline ? 'Afwan, internet terputus' : `${what} belum bisa dibuka`}</p>
        <div className="text-sm text-muted-foreground">
          {offline ? `${what} akan terbuka sendiri begitu internetnya tersambung lagi.` : (children ?? 'Sambungan internetnya sempat terputus.')}
        </div>
        <Button className="mt-2" onClick={press} disabled={busy}>
          {busy ? 'Mencoba…' : 'Coba lagi'}
        </Button>
        {page && (
          <a href={hrefOf({ name: 'rack' })} className="text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground">
            Kembali ke Koleksi
          </a>
        )}
      </div>
    </div>
  )
}

/** Berkasnya yang gagal diambil, bukan kesalahan di dalam bagiannya. */
class LoadError extends Error {}

class LoadBoundary extends Component<{ failed: ReactNode; children: ReactNode }, { error: unknown }> {
  state = { error: null as unknown }
  static getDerivedStateFromError(error: unknown) {
    return { error }
  }
  render() {
    if (!this.state.error) return this.props.children
    if (this.state.error instanceof LoadError) return this.props.failed
    throw this.state.error
  }
}

/** Seperti lazy(), tetapi pengambilan yang gagal bisa dicoba lagi. Pesan "Memuat…" tetap dari <Suspense> di luarnya. */
export function lazyPart<P extends object>(load: () => Promise<ComponentType<P>>, { what, page }: Pick<LoadFailedProps, 'what' | 'page'>) {
  let failed = false
  const fresh = (): ComponentType<P> =>
    lazy(() =>
      load().then(
        (part) => ({ default: part }),
        (err: unknown) => {
          failed = true
          throw new LoadError(String(err))
        },
      ),
    )
  let Part = fresh()
  return function LazyPart(props: P) {
    const { settle } = useApp()
    const [round, setRound] = useState(0)
    // lazy() mengingat kegagalannya: yang ditinggalkan dalam keadaan gagal diambil lagi saat dibuka berikutnya
    useEffect(
      () => () => {
        if (failed) Part = fresh()
        failed = false
      },
      [],
    )
    const retry = useCallback(async () => {
      try {
        Part = await load()
        failed = false
        setRound((n) => n + 1)
      } catch {
        // Sebagian peramban mengingat kegagalannya sampai halaman dimuat ulang; desain & pesanan disimpan dulu
        if ((await reachable()) && (await settle())) window.location.reload()
      }
    }, [settle])
    return (
      <LoadBoundary key={round} failed={<LoadFailed what={what} page={page} onRetry={retry} />}>
        <Part {...props} />
      </LoadBoundary>
    )
  }
}
