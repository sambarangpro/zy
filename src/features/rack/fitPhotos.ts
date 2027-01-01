// ==========================================================
// Foto gantung dari admin diseragamkan ke kanvas 200 × 310 yang sama,
// supaya baju tidak berubah ukuran saat berputar dari samping ke depan,
// dan kawat pengait di foto tepat di bawah tali / rel rak (tengah atas kanvas).
// ==========================================================
import { loadImage } from '@/lib/assets'

const RAIL_RATIO = 200 / 310
const MAX_FIT_H = 960
const GARMENT_FILL = 0.85
const fittedCache = new Map<string, Promise<(string | undefined)[]>>()

/**
 * Foto bawaan (public/showrooms/*_hanger.webp) sudah disimpan dalam ukuran standar 800×1240: pengait di
 * tengah atas, tinggi baju 85%. Tidak perlu diolah lagi, jadi rak langsung tampil begitu fotonya terunduh.
 * Foto baru di folder itu harus dirapikan ke ukuran ini dulu; unggahan Admin tetap dirapikan di bawah.
 */
const isStandard = (src: string) => /^\.?\/(?!\/)(?:.*\/)?showrooms\/[\w-]+_hanger\.webp$/.test(src)

/** Tunggu foto depan & samping saja (yang terlihat di rak); foto belakang menyusul. */
async function preloadStandard(srcs: (string | undefined)[]) {
  const [front, side, ...rest] = srcs
  await Promise.allSettled([front, side].map((s) => (s ? loadImage(s) : null)))
  for (const s of rest) if (s) void loadImage(s).catch(() => {})
  return srcs
}

export interface HookSpot {
  /** Tengah kawat pengait (px asli foto). */
  x: number
  /** Baris teratas pengait (px asli); bagian kosong di atasnya dipotong. */
  top: number
  /** Batas baju (px asli): baris terbawah dan kolom terkiri/terkanan yang berisi. Ruang kosong
   *  di luar batas ini tidak ikut dihitung, jadi foto bermargin lebar tidak tampil lebih kecil. */
  bottom: number
  left: number
  right: number
}

/**
 * Cari kawat pengait: baris berisi paling atas pada foto berlatar transparan, lalu kolom
 * terpadat di pita tipis di bawahnya. Foto berlatar pekat (tanpa transparansi) → tengah atas.
 */
export function findHook(img: HTMLImageElement): HookSpot {
  const w = img.naturalWidth
  const h = img.naturalHeight
  const fallback = { x: w / 2, top: 0, bottom: h, left: 0, right: w }
  try {
    const band = Math.max(8, Math.round(h * 0.25))
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    if (!ctx) return fallback
    ctx.drawImage(img, 0, 0)
    const data = ctx.getImageData(0, 0, w, h).data
    const solid = (x: number, y: number) => data[(y * w + x) * 4 + 3] > 160
    if (solid(0, 0) && solid(w - 1, 0)) return fallback

    let first = -1
    for (let y = 0; y < band && first < 0; y++) {
      for (let x = 0; x < w; x++) {
        if (solid(x, y)) {
          first = y
          break
        }
      }
    }
    if (first < 0) return fallback

    // Kolom terpadat di pita setinggi ±3% foto = batang kawat pengait
    const end = Math.min(band, first + Math.max(6, Math.round(h * 0.03)))
    const counts = new Array<number>(w).fill(0)
    for (let y = first; y < end; y++) for (let x = 0; x < w; x++) if (solid(x, y)) counts[x]++
    const max = Math.max(...counts)
    let sum = 0
    let n = 0
    counts.forEach((c, x) => {
      if (c >= max * 0.5) {
        sum += (x + 0.5) * c
        n += c
      }
    })
    if (!n) return fallback
    const x = sum / n

    // Puncak kawat itu sendiri (abaikan bintik lepas di tempat lain)
    const x0 = Math.max(0, Math.floor(x) - 3)
    const x1 = Math.min(w - 1, Math.ceil(x) + 3)
    let top = first
    search: for (let y = first; y < band; y++) {
      for (let xx = x0; xx <= x1; xx++) {
        if (solid(xx, y)) {
          top = y
          break search
        }
      }
    }

    // Batas baju di seluruh foto
    // (tiap 2 piksel: cukup teliti, dan tetap ringan untuk banyak foto di HP)
    let bottom = top
    let left = w
    let right = 0
    for (let y = top; y < h; y += 2)
      for (let xx = 0; xx < w; xx += 2)
        if (solid(xx, y)) {
          bottom = Math.min(h, y + 2)
          if (xx < left) left = xx
          if (xx + 2 > right) right = Math.min(w, xx + 2)
        }
    if (right <= left) return { ...fallback, x, top }
    return { x, top, bottom, left: Math.min(left, x), right: Math.max(right, x) }
  } catch {
    // Foto lintas domain tidak bisa dibaca pikselnya
    return fallback
  }
}

const keyOf = (srcs: (string | undefined)[]) => srcs.map((s) => (s ? `${s.length}:${s.slice(0, 64)}:${s.slice(-64)}` : '')).join('|')

/** Batas barang di foto (px asli) dan tengah bagian teratasnya, yaitu tempat pasaknya. Dibaca dari salinan kecil supaya ringan di HP. */
function boundsOf(img: HTMLImageElement, standing: boolean) {
  const k = Math.min(1, 400 / Math.max(img.naturalWidth, img.naturalHeight))
  const w = Math.max(1, Math.round(img.naturalWidth * k))
  const h = Math.max(1, Math.round(img.naturalHeight * k))
  const all = { x: img.naturalWidth / 2, top: 0, bottom: img.naturalHeight, left: 0, right: img.naturalWidth }
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return all
  ctx.drawImage(img, 0, 0, w, h)
  const { data } = ctx.getImageData(0, 0, w, h)
  let [left, right, top, bottom] = [w, 0, h, 0]
  let [sum, n] = [0, 0]
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (data[(y * w + x) * 4 + 3] < 24) continue
      if (top === h) top = y
      left = Math.min(left, x)
      right = Math.max(right, x + 1)
      bottom = y + 1
      if (y < top + h * 0.03) {
        sum += x + 0.5
        n++
      }
    }
  if (!n) return all
  return { x: (standing ? (left + right) / 2 : sum / n) / k, top: top / k, bottom: bottom / k, left: left / k, right: right / k }
}

/**
 * Etalase aksesori: buang bagian kosong di sekeliling barangnya, supaya jaraknya di rak rapi dan topi benar-benar duduk
 * di papan. Depan & belakang dipotong sama besar dengan pengait di tengah, jadi tidak berubah ukuran saat dibalik.
 * Foto bawaan di public/showrooms sudah dipotong.
 */
export function trimPhotoSet(front: string, back: string | undefined, standing: boolean) {
  const srcs = [front, back]
  if (srcs.every((s) => !s || isStandard(s))) return preloadStandard(srcs)
  const key = `pas${standing ? '-berdiri' : ''}|${keyOf(srcs)}`
  const cached = fittedCache.get(key)
  if (cached) return cached
  const job = (async () => {
    try {
      const real = await Promise.all(srcs.map(async (s) => (s ? loadImage(s).then((img) => ({ img, spot: boundsOf(img, standing) })) : null)))
      const found = real.filter((r) => r !== null)
      const half = Math.max(...found.map(({ spot }) => Math.max(spot.x - spot.left, spot.right - spot.x)))
      const h = Math.max(...found.map(({ spot }) => spot.bottom - spot.top))
      const k = Math.min(1, MAX_FIT_H / h)
      return await Promise.all(
        real.map(async (r, i) => {
          if (!r) return undefined
          const canvas = document.createElement('canvas')
          canvas.width = Math.max(1, Math.round(half * 2 * k))
          canvas.height = Math.max(1, Math.round(h * k))
          const ctx = canvas.getContext('2d')
          if (!ctx) return srcs[i]
          ctx.imageSmoothingQuality = 'high'
          const y = standing ? h - r.spot.bottom : -r.spot.top
          ctx.drawImage(r.img, (half - r.spot.x) * k, y * k, r.img.naturalWidth * k, r.img.naturalHeight * k)
          const blob = await (await fetch(canvas.toDataURL('image/png'))).blob()
          return URL.createObjectURL(blob)
        }),
      )
    } catch {
      fittedCache.delete(key)
      return srcs
    }
  })()
  fittedCache.set(key, job)
  return job
}

/** Seragamkan foto satu baju; urutannya depan, samping, belakang. */
export function fitPhotoSet(srcs: (string | undefined)[]) {
  if (srcs.every((s) => !s || isStandard(s))) return preloadStandard(srcs)
  const key = keyOf(srcs)
  const cached = fittedCache.get(key)
  if (cached) return cached
  const job = (async () => {
    try {
      const imgs = await Promise.all(srcs.map((s) => (s ? loadImage(s) : Promise.resolve(null))))
      const spots = imgs.map((img) => (img ? findHook(img) : null))
      const real = imgs.flatMap((img, i) => (img && spots[i] ? [{ img, spot: spots[i] }] : []))
      if (!real.length) return srcs
      // Lebar cukup untuk tiap foto setelah pengaitnya ditaruh di tengah
      const needW = Math.max(...real.map(({ spot }) => 2 * Math.max(spot.x - spot.left, spot.right - spot.x)))
      // Tinggi baju (gantungan s.d. ujung bawah) = 85% kanvas untuk semua baju, sama seperti foto rak
      // standar 800×1240. Baju ramping (rompi) tidak ikut diperbesar; kanvas hanya dilebarkan bila
      // baju terlalu lebar untuk muat.
      const h = Math.max(...real.map(({ spot }) => (spot.bottom - spot.top) / GARMENT_FILL), needW / RAIL_RATIO)
      const canvasW = h * RAIL_RATIO
      const k = Math.min(1, MAX_FIT_H / h)
      return await Promise.all(
        imgs.map(async (img, idx) => {
          const spot = spots[idx]
          if (!img || !spot) return srcs[idx]
          const canvas = document.createElement('canvas')
          canvas.width = Math.round(canvasW * k)
          canvas.height = Math.round(h * k)
          const ctx = canvas.getContext('2d')
          if (!ctx) return srcs[idx]
          ctx.imageSmoothingQuality = 'high'
          ctx.drawImage(img, canvas.width / 2 - spot.x * k, -spot.top * k, img.naturalWidth * k, img.naturalHeight * k)
          // Bukan canvas.toBlob(): browser menundanya sampai "senggang", kadang hampir 7 detik, dan rak ikut
          // menunggu. toDataURL() langsung selesai (±40 ms per foto).
          const blob = await (await fetch(canvas.toDataURL('image/png'))).blob()
          return URL.createObjectURL(blob)
        }),
      )
    } catch {
      fittedCache.delete(key) // gagal unduh: coba rapikan lagi lain kali
      return srcs
    }
  })()
  fittedCache.set(key, job)
  return job
}
