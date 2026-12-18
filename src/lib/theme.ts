// ==========================================================
// Tema situs — dipilih di Dasbor Admin, disimpan di src/config/site.json
// (ikut terbit), jadi semua pengunjung melihat tema yang sama.
// ==========================================================
import site from '@/config/site.json'

export type SiteTheme = 'monokrom' | 'oranye'

export const THEMES: { id: SiteTheme; label: string; hint: string; swatches: string[] }[] = [
  { id: 'monokrom', label: 'Hitam putih', hint: 'Logo, tombol utama, dan aksen hitam.', swatches: ['#2a2724', '#f7f5f0', '#ffffff'] },
  { id: 'oranye', label: 'Oranye, putih, hitam', hint: 'Logo, nama brand, tombol utama, dan aksen oranye. Teks tetap hitam.', swatches: ['#f26522', '#2a2724', '#ffffff'] },
]

/** Oranye brand ZY. */
export const BRAND_ORANGE = '#f26522'

/** Cadangan di browser ini saja, dipakai bila file tak bisa ditulis (mis. di situs online). */
const LOCAL_KEY = 'zy_theme_local'

const isTheme = (v: unknown): v is SiteTheme => THEMES.some((t) => t.id === v)

export function publishedTheme(): SiteTheme {
  return isTheme(site.theme) ? site.theme : 'monokrom'
}

export function currentTheme(): SiteTheme {
  try {
    const local = localStorage.getItem(LOCAL_KEY)
    if (isTheme(local)) return local
  } catch {
    // localStorage tidak tersedia
  }
  return publishedTheme()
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
 * Simpan pilihan tema. Di pratinjau komputer pemilik, file site.json ditulis langsung
 * ('file': ikut terbit setelah commit & push). Di situs online file tak bisa ditulis,
 * jadi tema hanya berlaku di browser ini ('browser').
 */
export async function saveTheme(theme: SiteTheme): Promise<'file' | 'browser'> {
  applyTheme(theme)
  try {
    const res = await fetch('/api/site', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...site, theme }),
    })
    if (res.ok) {
      try {
        localStorage.removeItem(LOCAL_KEY)
      } catch {
        // abaikan
      }
      return 'file'
    }
  } catch {
    // jatuh ke penyimpanan browser
  }
  try {
    localStorage.setItem(LOCAL_KEY, theme)
  } catch {
    // abaikan
  }
  return 'browser'
}
