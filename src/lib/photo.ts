// Olah foto unggahan (HP/kamera) sebelum disimpan: dipakai Portofolio dan Katalog produk.

/** Foto dari HP/kamera → WebP maks. 1600 px (ratusan KB, bukan MB), agar situs tetap ringan. */
export function compressPhoto(file: File, max = 1600): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('File bukan gambar'))
    }
    img.onload = () => {
      URL.revokeObjectURL(url)
      const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight))
      const c = document.createElement('canvas')
      c.width = Math.round(img.naturalWidth * k)
      c.height = Math.round(img.naturalHeight * k)
      const ctx = c.getContext('2d')
      if (!ctx) return reject(new Error('Browser tidak bisa mengolah foto'))
      ctx.drawImage(img, 0, 0, c.width, c.height)
      const webp = c.toDataURL('image/webp', 0.85)
      resolve(webp.startsWith('data:image/webp') ? webp : c.toDataURL('image/jpeg', 0.85))
    }
    img.src = url
  })
}
