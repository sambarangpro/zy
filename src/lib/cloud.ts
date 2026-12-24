// ==========================================================
// Database online (Supabase) — isian Dasbor Admin yang sama di semua perangkat.
//
// Baca  : semua pengunjung (kunci publik, tanpa login) lewat REST biasa, tanpa pustaka.
// Tulis : hanya admin yang sudah masuk (email + kata sandi). Foto di dalam isian (data URL)
//         diunggah dulu ke Storage "media", lalu isiannya menyimpan alamat fotonya saja.
// Bila database lambat, permintaan diulang; bila tetap tak terjangkau dipakai salinan terakhir di perangkat
// ini, atau (kunjungan pertama) file cadangan yang disamakan dengan database tiap kali situs diterbitkan.
// Skema & aturan keamanan: supabase/schema.sql.
// ==========================================================
import type { SupabaseClient } from '@supabase/supabase-js'
import { CLOUD_KEY, CLOUD_URL } from '@/config/cloud'

/** Pratinjau di komputer memakai baris & folder foto sendiri, jadi uji coba tidak mengubah situs live. */
const NS = import.meta.env.DEV ? 'dev:' : ''
const MEDIA_DIR = import.meta.env.DEV ? 'dev/' : ''

export type CloudKey = 'mockups' | 'portfolio' | 'site'
const KEYS: CloudKey[] = ['mockups', 'portfolio', 'site']

// ---------- Baca ----------

type CloudValues = Partial<Record<CloudKey, unknown>>

/** Kapan (ms) permintaan ke-1, 2, 3, 4 dikirim bila yang sebelumnya belum dijawab. Jawaban pertama dipakai. */
const ASK_AT = [0, 2500, 6000, 10_000]
const GIVE_UP_MS = 15_000
/** Lama pengunjung menunggu sebelum data cadangan ditampilkan dulu; data database menyusul begitu tiba. */
const PATIENCE_MS = { withCopy: 3000, firstVisit: 5000 }

/** Database akhirnya menjawab setelah data cadangan telanjur tampil → aplikasi memuat ulang isian. */
export const CLOUD_LATE_EVENT = 'zy-cloud-late'

let snapshot: Promise<CloudValues | null> | null = null
let askedAt = 0

async function askOnce(signal: AbortSignal): Promise<CloudValues> {
  const keys = KEYS.map((k) => `"${NS}${k}"`).join(',')
  const r = await fetch(`${CLOUD_URL}/rest/v1/site_data?select=key,value&key=in.(${encodeURIComponent(keys)})`, {
    headers: { apikey: CLOUD_KEY },
    cache: 'no-store',
    signal,
  })
  if (!r.ok) throw new Error(`Database menjawab ${r.status}`)
  const rows = (await r.json()) as { key: string; value: unknown }[]
  return Object.fromEntries(rows.map((row) => [row.key.slice(NS.length), row.value]))
}

/** Minta isian; bila lambat atau gagal, minta lagi tanpa menunggu yang pertama. null = tak terhubung. */
function askWithRetry(): Promise<CloudValues | null> {
  return new Promise((resolve) => {
    const stop = new AbortController()
    let sent = 0
    let running = 0
    let done = false
    let timer = 0
    const finish = (v: CloudValues | null) => {
      if (done) return
      done = true
      window.clearTimeout(timer)
      window.clearTimeout(limit)
      resolve(v)
      stop.abort()
    }
    const limit = window.setTimeout(() => finish(null), GIVE_UP_MS)
    const send = () => {
      if (done || sent >= ASK_AT.length) return
      sent++
      running++
      askOnce(stop.signal).then(finish, () => {
        running--
        if (done || running) return
        window.clearTimeout(timer)
        if (sent >= ASK_AT.length) finish(null)
        else timer = window.setTimeout(send, 500)
      })
      if (sent < ASK_AT.length) timer = window.setTimeout(send, ASK_AT[sent] - ASK_AT[sent - 1])
    }
    send()
  })
}

/** Semua isian dari database (sekali per muat halaman; force = ambil ulang). null = tak terhubung. */
export function loadCloud(force = false) {
  if (snapshot && !force) return snapshot
  askedAt = Date.now()
  snapshot = askWithRetry().then((all) => {
    if (all) saveCopy(all)
    return all
  })
  return snapshot
}

// Salinan jawaban database terakhir di perangkat ini, untuk saat database lambat / tak terjangkau.
const COPY_KEY = `${NS}zy_cloud_copy`

function saveCopy(all: CloudValues) {
  try {
    localStorage.setItem(COPY_KEY, JSON.stringify(all))
  } catch {
    // penuh / diblokir: cadangannya file terbit
  }
}

function readCopy(): CloudValues | null {
  try {
    const v = JSON.parse(localStorage.getItem(COPY_KEY) ?? 'null') as unknown
    return v && typeof v === 'object' ? (v as CloudValues) : null
  } catch {
    return null
  }
}

/** Teks pembanding isi: database mengurutkan ulang nama kolom, jadi urutannya diabaikan. */
export const fingerprint = (v: unknown) =>
  JSON.stringify(v, (_, x: unknown) =>
    x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))) : x,
  )

/** Isian yang sedang dipakai bukan dari database: sidik salinannya (null = dari file terbit). */
const servedStale = new Map<CloudKey, string | null>()
let toldLate: Promise<CloudValues | null> | null = null

function tellWhenLate(job: Promise<CloudValues | null>) {
  if (toldLate === job) return
  toldLate = job
  void job.then((all) => all && window.dispatchEvent(new Event(CLOUD_LATE_EVENT)))
}

/** Satu isian. live = benar dari database; bila tidak, value = salinan di perangkat (undefined = belum ada). */
export async function readCloud<T>(key: CloudKey): Promise<{ value: T | undefined; live: boolean }> {
  const job = loadCloud()
  const copy = readCopy()
  const patience = copy ? PATIENCE_MS.withCopy : PATIENCE_MS.firstVisit
  const wait = new Promise<'late'>((r) => window.setTimeout(() => r('late'), Math.max(0, askedAt + patience - Date.now())))
  const all = await Promise.race([job, wait])
  if (all && all !== 'late') {
    servedStale.delete(key)
    return { value: (all[key] as T | undefined) ?? undefined, live: true }
  }
  if (all === 'late') tellWhenLate(job)
  const value = copy?.[key]
  servedStale.set(key, value === undefined ? null : fingerprint(value))
  return { value: (value as T | undefined) ?? undefined, live: false }
}

/** Satu isian dari database (atau salinan terakhirnya); undefined = belum pernah disimpan / tak ada salinan. */
export async function cloudValue<T>(key: CloudKey): Promise<T | undefined> {
  return (await readCloud<T>(key)).value
}

/** Coba hubungi database lagi. true = terhubung (aplikasi memuat ulang isiannya). */
export async function retryCloud(): Promise<boolean> {
  const all = await loadCloud(true)
  if (all) window.dispatchEvent(new Event(CLOUD_LATE_EVENT))
  return !!all
}

/**
 * Sebelum menyimpan: bila yang tampil di sini bukan dari database, pastikan isian di database memang masih
 * sama. Tanpa ini, data lama bisa menimpa data yang lebih baru.
 */
async function ensureNotStale(key: CloudKey) {
  if (!servedStale.has(key)) return
  const all = await loadCloud(true)
  if (!all) throw new Error('Database belum bisa dihubungi, jadi perubahan belum terkirim. Coba simpan lagi sebentar lagi.')
  if (all[key] !== undefined && fingerprint(all[key]) !== servedStale.get(key)) {
    window.dispatchEvent(new Event(CLOUD_LATE_EVENT))
    throw new Error('Isi database lebih baru dari yang tampil di sini, jadi perubahan belum terkirim. Data terbaru sudah dimuat; periksa lalu simpan lagi.')
  }
  servedStale.delete(key)
}

// ---------- Login admin ----------

let working: Promise<void> = Promise.resolve()
/** Pekerjaan yang tidak boleh terputus karena halaman dimuat ulang (selfUpdate.ts), dari saat ditekan sampai selesai. */
export function mustFinish<T>(job: Promise<T>): Promise<T> {
  working = Promise.allSettled([working, job]).then(() => {})
  return job
}
/** Selesai setelah semua pekerjaan itu selesai, berhasil atau gagal. */
export const allFinished = () => working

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

export function adminSignOut() {
  return mustFinish(cloudClient().then((sb) => sb.auth.signOut()))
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
  await ensureNotStale(key)
  const stored = await withUploadedPhotos(sb, value)
  const { error } = await sb.from('site_data').upsert({ key: `${NS}${key}`, value: stored, updated_at: new Date().toISOString() })
  if (error) throw new Error(`Gagal menyimpan ke database: ${error.message}`)
  // Pembacaan berikutnya di perangkat ini langsung memakai isian baru
  const all = await loadCloud()
  if (all) {
    const next = { ...all, [key]: stored }
    snapshot = Promise.resolve(next)
    saveCopy(next)
  }
  return stored
}

// ---------- Kabar simpan untuk Dasbor Admin ----------

export type CloudSaveEvent = { key: CloudKey; ok: boolean; message?: string }
export const CLOUD_SAVE_EVENT = 'zy-cloud-save'

export function announceCloudSave(detail: CloudSaveEvent) {
  window.dispatchEvent(new CustomEvent<CloudSaveEvent>(CLOUD_SAVE_EVENT, { detail }))
}
