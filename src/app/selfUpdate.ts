// ==========================================================
// Situs yang dibiarkan terbuka berganti sendiri ke versi baru setelah terbit.
//
// Halaman yang sudah terbuka tetap memakai berkas lama, padahal di server berkas itu sudah diganti. Karena itu
// halaman depan diperiksa berkala: bila nama berkas utamanya berbeda, situs dimuat ulang, tetapi hanya saat aman:
// - di etalase, Portofolio, dan Admin tanpa jendela yang terbuka: setelah didiamkan sebentar, atau saat orangnya
//   baru kembali ke situs;
// - saat pindah dari ketiga halaman itu, jadi halaman tujuannya langsung versi baru.
// Di Studio dan Pesanan halaman tidak pernah dimuat ulang sendiri, kecuali berkas yang dibutuhkan sudah hilang.
// ==========================================================
import { useCallback, useEffect, useRef } from 'react'
import type { Route } from './router'
import { useApp } from './store'

const TICK = 10_000
const CHECK_EVERY = 60_000
/** Selama ini tanpa sentuhan, gerakan, atau ketikan = sedang didiamkan. */
const IDLE = 30_000
/** Pergantian saat pindah halaman hanya di awal, sebelum halaman tujuannya mulai dipakai. */
const LEAVING = 2_000
/** Halaman yang boleh dimuat ulang; di Studio dan Pesanan orangnya sedang mengerjakan sesuatu. */
const RESTING = new Set<Route['name']>(['rack', 'portfolio', 'admin'])
/** Semua jendela dan editor di situs ini lapisan sepenuh layar. */
const WINDOW = '.fixed.inset-0'
/** Sedang ada yang dibaca atau diisi (kolom sandi = formulir masuk admin). */
const IN_USE = `${WINDOW}, input[type="password"]`
/** Jeda sebelum sebuah versi dituju lagi di tab ini, supaya tidak memuat ulang terus selama server belum merata. */
const RETRY = 600_000
const RETRY_MISSING = 15_000
const TRIED_KEY = 'zy_update_tried'

/** Nama berkas utama (JS & CSS) sebuah halaman, berubah setiap kali isi situs berubah. Kosong = bukan hasil build. */
const versionOf = (doc: Document) =>
  [...doc.querySelectorAll('script[type="module"][src], link[rel="stylesheet"][href]')]
    .map((e) => (e.getAttribute('src') ?? e.getAttribute('href')!).split('/').pop()!)
    .filter((name) => name.startsWith('index-'))
    .join(' ')

const running = versionOf(document)

/** Versi di server bila berbeda dari yang sedang dipakai; null = sama, atau tidak bisa diperiksa (mis. offline). */
async function newerVersion(cache: RequestCache): Promise<string | null> {
  try {
    // Alamat yang sama persis dengan yang nanti dimuat ulang, supaya jawaban servernya juga sama
    const res = await fetch(window.location.href.split('#')[0]!, { cache })
    const version = res.ok ? versionOf(new DOMParser().parseFromString(await res.text(), 'text/html')) : ''
    return version && version !== running ? version : null
  } catch {
    return null
  }
}

function reloadTo(version: string, retry: number) {
  try {
    const tried = JSON.parse(sessionStorage.getItem(TRIED_KEY) ?? '{}') as Record<string, number>
    const now = Date.now()
    if (now - (tried[version] ?? 0) < retry) return
    // Versi yang ditinggalkan ikut dicatat: jawaban server yang berganti-ganti tidak membuat halaman bolak-balik
    sessionStorage.setItem(TRIED_KEY, JSON.stringify({ ...tried, [version]: now, [running]: now }))
  } catch {
    return
  }
  window.location.reload()
}

export function useSelfUpdate(page: Route['name']) {
  const { settle } = useApp()
  const found = useRef<string | null>(null)
  const current = useRef(page)

  /** Semua yang diubah harus sudah tersimpan sebelum halaman dimuat ulang. */
  const update = useCallback(
    async (allowed: () => boolean) => {
      const version = found.current
      if (version && (await settle()) && allowed()) reloadTo(version, RETRY)
    },
    [settle],
  )

  useEffect(() => {
    const from = current.current
    current.current = page
    if (from === page || !RESTING.has(from)) return
    const left = Date.now()
    void update(() => Date.now() - left < LEAVING)
  }, [page, update])

  useEffect(() => {
    if (!running) return
    let checkedAt = 0
    let activeAt = Date.now()
    /** Sudah ada yang disentuh atau diketik di dalam jendela yang terbuka. */
    let touched = false
    const inUse = () => !!document.querySelector(IN_USE)
    const watching = () => !document.hidden && RESTING.has(current.current)
    const check = async (cache: RequestCache = 'no-store') => {
      checkedAt = Date.now()
      found.current = await newerVersion(cache)
    }
    const active = (e?: Event) => {
      activeAt = Date.now()
      if (e?.type === 'pointerdown' || e?.type === 'keydown') touched = !!document.querySelector(WINDOW)
    }
    const tick = async () => {
      if (!watching()) return
      // Jendela yang terbuka berarti masih dipakai: hitungan diam baru mulai setelah ditutup
      if (inUse()) active()
      if (Date.now() - checkedAt >= CHECK_EVERY) await check()
      void update(() => watching() && Date.now() - activeAt >= IDLE)
    }
    /** Baru kembali ke situs: langsung berganti, asalkan belum mulai menyentuh apa pun. */
    const back = async () => {
      if (!watching()) return
      const since = Date.now()
      await check()
      void update(() => watching() && !inUse() && activeAt < since)
    }
    /** Sebuah berkas gagal diambil karena sudah diganti di server. */
    const missing = async () => {
      // 'reload' = salinan di tembolok peramban ikut diganti, jadi muat ulangnya pasti memberi halaman yang baru
      await check('reload')
      const filling = current.current === 'admin' && touched && !!document.querySelector(WINDOW)
      if (!(await settle()) || filling) {
        // Masih ada yang bisa hilang, kecuali layarnya memang kosong karena halaman tujuannya yang gagal dibuka
        await new Promise((resolve) => setTimeout(resolve, 1000))
        if (document.getElementById('root')?.childElementCount) return
      }
      if (found.current) reloadTo(found.current, RETRY_MISSING)
    }
    const events = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchmove', 'scroll']
    for (const e of events) window.addEventListener(e, active, { passive: true, capture: true })
    document.addEventListener('visibilitychange', back)
    window.addEventListener('vite:preloadError', missing)
    const timer = window.setInterval(tick, TICK)
    return () => {
      for (const e of events) window.removeEventListener(e, active, { capture: true })
      document.removeEventListener('visibilitychange', back)
      window.removeEventListener('vite:preloadError', missing)
      window.clearInterval(timer)
    }
  }, [settle, update])
}
