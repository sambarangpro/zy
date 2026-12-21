// ==========================================================
// Tema situs — dipilih di Dasbor Admin, disimpan di database online (lib/cloud.ts), jadi semua
// perangkat & pengunjung melihat tema yang sama. Cadangannya src/config/site.json (ikut terbit).
// ==========================================================
import site from '@/config/site.json'
import { cloudValue, isCloudAdmin, saveCloud } from '@/lib/cloud'

export type SiteTheme = 'monokrom' | 'oranye'

export const THEMES: { id: SiteTheme; label: string; hint: string; swatches: string[] }[] = [
  { id: 'monokrom', label: 'Hitam putih', hint: 'Logo, tombol utama, dan aksen hitam.', swatches: ['#2a2724', '#f7f5f0', '#ffffff'] },
  { id: 'oranye', label: 'Oranye, putih, hitam', hint: 'Logo, nama brand, tombol utama, dan aksen oranye. Teks tetap hitam.', swatches: ['#f26522', '#2a2724', '#ffffff'] },
]

/** Oranye brand ZY. */
export const BRAND_ORANGE = '#f26522'

/** Tema terakhir dari database, disimpan di perangkat agar langsung benar saat halaman dibuka. */
const CLOUD_CACHE_KEY = 'zy_theme_cloud'
/** Dulu: tema pilihan per browser. Inilah yang membuat iPad & desktop berbeda; kini dibuang. */
const OLD_LOCAL_KEY = 'zy_theme_local'

const isTheme = (v: unknown): v is SiteTheme => THEMES.some((t) => t.id === v)

export function publishedTheme(): SiteTheme {
  return isTheme(site.theme) ? site.theme : 'monokrom'
}

const store = {
  get(key: string) {
    try {
      return localStorage.getItem(key)
    } catch {
      return null
    }
  },
  set(key: string, value: string | null) {
    try {
      if (value === null) localStorage.removeItem(key)
      else localStorage.setItem(key, value)
    } catch {
      // localStorage tidak tersedia
    }
  },
}

export function currentTheme(): SiteTheme {
  store.set(OLD_LOCAL_KEY, null)
  const cached = store.get(CLOUD_CACHE_KEY)
  return isTheme(cached) ? cached : publishedTheme()
}

/** Ambil tema dari database lalu pasang (dipanggil sekali saat situs dibuka). */
export async function syncThemeFromCloud(): Promise<SiteTheme | undefined> {
  const site = await cloudValue<{ theme?: unknown }>('site')
  if (!isTheme(site?.theme)) return undefined
  store.set(CLOUD_CACHE_KEY, site.theme)
  if (document.documentElement.dataset.theme !== site.theme) applyTheme(site.theme)
  return site.theme
}

let plainIcon: string | null = null

/** Pasang tema ke halaman: warna (lewat CSS data-theme) dan ikon tab browser. */
export function applyTheme(theme: SiteTheme) {
  if (typeof document === 'undefined') return
  document.documentElement.dataset.theme = theme
  const icon = document.querySelector<HTMLLinkElement>('link[rel="icon"]')
  if (!icon) return
  plainIcon ??= icon.href
  if (theme === 'monokrom') {
    icon.href = plainIcon
    return
  }
  fetch(plainIcon)
    .then((r) => (r.ok ? r.text() : Promise.reject(new Error('ikon'))))
    .then((svg) => {
      if (document.documentElement.dataset.theme !== theme) return
      icon.href = `data:image/svg+xml,${encodeURIComponent(svg.replace(/#0a0a0c/gi, BRAND_ORANGE))}`
    })
    .catch(() => {})
}

/**
 * Simpan pilihan tema untuk semua pengunjung.
 * 'cloud' = tersimpan di database (admin yang sudah masuk): semua perangkat langsung ikut.
 * 'file'  = pratinjau komputer pemilik: src/config/site.json ditulis (ikut terbit setelah commit).
 * 'failed' = tidak tersimpan di mana pun.
 */
export async function saveTheme(theme: SiteTheme): Promise<'cloud' | 'file' | 'failed'> {
  applyTheme(theme)
  if (await isCloudAdmin()) {
    try {
      await saveCloud('site', { theme })
      store.set(CLOUD_CACHE_KEY, theme)
      return 'cloud'
    } catch {
      // coba file pratinjau di bawah
    }
  }
  try {
    const res = await fetch('/api/site', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...site, theme }),
    })
    if (res.ok) return 'file'
  } catch {
    // tidak ada server pratinjau
  }
  return 'failed'
}
