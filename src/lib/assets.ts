/**
 * Alamat "/showrooms/x.png" di database berarti "folder public/showrooms".
 * Di GitHub Pages situs ada di sub-folder (/zy/), jadi alamat yang diawali "/"
 * disesuaikan dengan BASE_URL agar tidak 404.
 */
export function assetUrl(src?: string) {
  if (!src || !src.startsWith('/') || src.startsWith('//')) return src
  const base = import.meta.env.BASE_URL.endsWith('/') ? import.meta.env.BASE_URL : `${import.meta.env.BASE_URL}/`
  return `${base}${src.slice(1)}`
}

const imageCache = new Map<string, Promise<HTMLImageElement>>()

/** Muat gambar sekali saja (di-cache), siap digambar ke canvas. */
export function loadImage(src: string) {
  const cached = imageCache.get(src)
  if (cached) return cached
  const job = new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image()
    if (!src.startsWith('data:') && !src.startsWith('blob:')) img.crossOrigin = 'anonymous'
    img.decoding = 'async'
    img.onload = () => resolve(img)
    img.onerror = () => {
      imageCache.delete(src)
      reject(new Error(`Gagal memuat gambar: ${src.slice(0, 80)}`))
    }
    img.src = src
  })
  imageCache.set(src, job)
  return job
}

/** Baca file unggahan → dataURL, diperkecil (maks. sisi terpanjang) agar ringan disimpan. */
export async function readImageFile(file: File, maxSide = 1400): Promise<{ src: string; width: number; height: number }> {
  const raw = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(file)
  })
  if (file.type === 'image/svg+xml') {
    const img = await loadImage(raw)
    return { src: raw, width: img.naturalWidth || 600, height: img.naturalHeight || 600 }
  }
  const img = await loadImage(raw)
  const k = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight))
  if (k === 1 && file.size < 900_000) return { src: raw, width: img.naturalWidth, height: img.naturalHeight }
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(img.naturalWidth * k)
  canvas.height = Math.round(img.naturalHeight * k)
  canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height)
  return { src: canvas.toDataURL('image/png'), width: canvas.width, height: canvas.height }
}

/** Hapus latar putih/terang dari logo (piksel > 230 jadi transparan, 212–230 dihaluskan). */
export async function removeWhiteBackground(src: string): Promise<string> {
  const img = await loadImage(src)
  const canvas = document.createElement('canvas')
  canvas.width = img.naturalWidth
  canvas.height = img.naturalHeight
  const ctx = canvas.getContext('2d')!
  ctx.drawImage(img, 0, 0)
  const data = ctx.getImageData(0, 0, canvas.width, canvas.height)
  const px = data.data
  for (let i = 0; i < px.length; i += 4) {
    const light = Math.min(px[i]!, px[i + 1]!, px[i + 2]!)
    if (light > 230) px[i + 3] = 0
    else if (light > 212) px[i + 3] = Math.round(px[i + 3]! * ((230 - light) / 18))
  }
  ctx.putImageData(data, 0, 0)
  return canvas.toDataURL('image/png')
}
