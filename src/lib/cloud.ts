// ==========================================================
// Database online (Supabase) — isian Dasbor Admin yang sama di semua perangkat.
//
// Baca  : semua pengunjung (kunci publik, tanpa login) lewat REST biasa, tanpa pustaka.
// Tulis : hanya admin yang sudah masuk (email + kata sandi). Foto di dalam isian (data URL)
//         diunggah dulu ke Storage "media", lalu isiannya menyimpan alamat fotonya saja.
// Bila database tidak bisa dihubungi, situs memakai file terbit (mockups-db.json dsb.).
// Skema & aturan keamanan: supabase/schema.sql.
// ==========================================================
import type { SupabaseClient } from '@supabase/supabase-js'

export const CLOUD_URL = 'https://jakbvazmcmdvugtbpekp.supabase.co'
/** Kunci publik (publishable): aman di browser; yang membatasi tulis adalah aturan RLS. */
export const CLOUD_KEY = 'sb_publishable_jK15Z2yqKSNp1BMxowsgdA_fwgi2FIV'

/** Pratinjau di komputer memakai baris & folder foto sendiri, jadi uji coba tidak mengubah situs live. */
const NS = import.meta.env.DEV ? 'dev:' : ''
const MEDIA_DIR = import.meta.env.DEV ? 'dev/' : ''

export type CloudKey = 'mockups' | 'portfolio' | 'site'
const KEYS: CloudKey[] = ['mockups', 'portfolio', 'site']

// ---------- Baca ----------

let snapshot: Promise<Partial<Record<CloudKey, unknown>> | null> | null = null

/** Semua isian dari database (sekali per muat halaman; force = ambil ulang). null = tak terhubung. */
export function loadCloud(force = false) {
  if (snapshot && !force) return snapshot
  const keys = KEYS.map((k) => `"${NS}${k}"`).join(',')
  snapshot = fetch(`${CLOUD_URL}/rest/v1/site_data?select=key,value&key=in.(${encodeURIComponent(keys)})`, {
    headers: { apikey: CLOUD_KEY },
    cache: 'no-store',
    signal: AbortSignal.timeout(8000),
  })
    .then((r) => (r.ok ? (r.json() as Promise<{ key: string; value: unknown }[]>) : null))
    .then((rows) => (rows ? Object.fromEntries(rows.map((r) => [r.key.slice(NS.length), r.value])) : null))
    .catch(() => null)
  return snapshot
}

/** Satu isian dari database; undefined = belum pernah disimpan ke database atau tak terhubung. */
export async function cloudValue<T>(key: CloudKey): Promise<T | undefined> {
  const all = await loadCloud()
  return (all?.[key] as T | undefined) ?? undefined
}

// ---------- Login admin ----------

let client: Promise<SupabaseClient> | null = null

/** Pustaka Supabase hanya dimuat saat dibutuhkan (Admin), pengunjung biasa tidak mengunduhnya. */
export function cloudClient() {
  client ??= import('@supabase/supabase-js').then(({ createClient }) =>
    createClient(CLOUD_URL, CLOUD_KEY, { auth: { persistSession: true, autoRefreshToken: true, storageKey: 'zy_admin_auth' } }),
  )
  return client
}

/** Masuk admin. Mengembalikan pesan galat (Bahasa Indonesia), atau null bila berhasil. */
export async function adminSignIn(email: string, password: string): Promise<string | null> {
  const sb = await cloudClient()
  const { error } = await sb.auth.signInWithPassword({ email: email.trim(), password })
  if (error) return /invalid/i.test(error.message) ? 'Email atau kata sandi salah.' : `Gagal masuk: ${error.message}`
  if (!(await isCloudAdmin())) {
    await sb.auth.signOut()
    return 'Akun ini belum terdaftar sebagai admin ZY.'
  }
  return null
}

export async function adminSignOut() {
  const sb = await cloudClient()
  await sb.auth.signOut()
}

/** Sedang masuk sebagai admin ZY? (sesi tersimpan di perangkat ini + terdaftar di tabel admins) */
export async function isCloudAdmin(): Promise<boolean> {
  try {
    const sb = await cloudClient()
    const { data } = await sb.auth.getSession()
    if (!data.session) return false
    const { data: ok, error } = await sb.rpc('is_admin')
    return !error && ok === true
  } catch {
    return false
  }
}

// ---------- Tulis ----------

const uploaded = new Map<string, string>()
const DATA_URL = /^data:image\/(png|jpeg|webp|gif);base64,/

async function sha256(text: string) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

/** Unggah satu foto data URL ke Storage → alamat publiknya. Nama dari isi foto: foto sama = file sama. */
async function uploadDataUrl(sb: SupabaseClient, dataUrl: string): Promise<string> {
  const hit = uploaded.get(dataUrl)
  if (hit) return hit
  const type = dataUrl.slice(5, dataUrl.indexOf(';'))
  const ext = type.split('/')[1] === 'jpeg' ? 'jpg' : type.split('/')[1]
  const path = `${MEDIA_DIR}${(await sha256(dataUrl)).slice(0, 32)}.${ext}`
  const blob = await (await fetch(dataUrl)).blob()
  const { error } = await sb.storage.from('media').upload(path, blob, { upsert: true, contentType: type, cacheControl: '31536000' })
  if (error) throw new Error(`Gagal mengunggah foto: ${error.message}`)
  const url = `${CLOUD_URL}/storage/v1/object/public/media/${path}`
  uploaded.set(dataUrl, url)
  return url
}

/** Ganti semua foto data URL di dalam isian dengan alamat Storage (bertahap, 4 sekaligus). */
async function withUploadedPhotos<T>(sb: SupabaseClient, value: T): Promise<T> {
  const found = new Set<string>()
  const scan = (v: unknown) => {
    if (typeof v === 'string') {
      if (DATA_URL.test(v)) found.add(v)
    } else if (Array.isArray(v)) v.forEach(scan)
    else if (v && typeof v === 'object') Object.values(v).forEach(scan)
  }
  scan(value)
  const list = [...found]
  for (let i = 0; i < list.length; i += 4) await Promise.all(list.slice(i, i + 4).map((d) => uploadDataUrl(sb, d)))
  const swap = (v: unknown): unknown => {
    if (typeof v === 'string') return uploaded.get(v) ?? v
    if (Array.isArray(v)) return v.map(swap)
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, swap(x)]))
    return v
  }
  return swap(value) as T
}

/**
 * Simpan satu isian ke database (hanya admin). Mengembalikan isian yang tersimpan
 * (foto sudah berupa alamat Storage). Melempar galat bila gagal.
 */
export async function saveCloud<T>(key: CloudKey, value: T): Promise<T> {
  const sb = await cloudClient()
  if (!(await isCloudAdmin())) throw new Error('Sesi admin habis. Silakan masuk lagi di halaman Admin.')
  const stored = await withUploadedPhotos(sb, value)
  const { error } = await sb.from('site_data').upsert({ key: `${NS}${key}`, value: stored, updated_at: new Date().toISOString() })
  if (error) throw new Error(`Gagal menyimpan ke database: ${error.message}`)
  // Pembacaan berikutnya di perangkat ini langsung memakai isian baru
  const all = (await loadCloud()) ?? {}
  snapshot = Promise.resolve({ ...all, [key]: stored })
  return stored
}

// ---------- Kabar simpan untuk Dasbor Admin ----------

export type CloudSaveEvent = { key: CloudKey; ok: boolean; message?: string }
export const CLOUD_SAVE_EVENT = 'zy-cloud-save'

export function announceCloudSave(detail: CloudSaveEvent) {
  window.dispatchEvent(new CustomEvent<CloudSaveEvent>(CLOUD_SAVE_EVENT, { detail }))
}
