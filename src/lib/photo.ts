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

/** Bingkai standar foto gantungan di rak: semua baju tampil sama besar & gantungannya sejajar. */
export const HANGER_FRAME = { width: 800, height: 1240, fill: 0.85 }

/**
 * Rapikan foto baju bergantungan sebelum disimpan (sama dengan foto rak lainnya):
 * ruang kosong di sekeliling dibuang, baju (termasuk gantungan) dibuat setinggi 85% bingkai
 * 800×1240, ujung gantungan menempel di tepi atas dan berada di tengah. Foto berlatar polos
 * (tidak transparan) juga bisa: latarnya dikenali dari warna sudut foto.
 */
export function normalizeHangerPhoto(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('File bukan gambar'))
    }
    img.onload = () => {
      URL.revokeObjectURL(url)
      const { width: W, height: H, fill } = HANGER_FRAME
      // 1. Salin ke kanvas kerja (maks. 1600 px supaya cepat di HP)
      const s = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight))
      const src = document.createElement('canvas')
      src.width = Math.max(1, Math.round(img.naturalWidth * s))
      src.height = Math.max(1, Math.round(img.naturalHeight * s))
      const sc = src.getContext('2d', { willReadFrequently: true })
      if (!sc) return reject(new Error('Browser tidak bisa mengolah foto'))
      sc.drawImage(img, 0, 0, src.width, src.height)
      const { data } = sc.getImageData(0, 0, src.width, src.height)
      const w = src.width
      const h = src.height

      // 2. Latar: transparan, atau warna polos yang dibaca dari keempat sudut
      let see = 0
      let clear = 0
      const edge = (x: number, y: number) => {
        see++
        if (data[(y * w + x) * 4 + 3] < 250) clear++
      }
      for (let x = 0; x < w; x += 4) {
        edge(x, 0)
        edge(x, h - 1)
      }
      for (let y = 0; y < h; y += 4) {
        edge(0, y)
        edge(w - 1, y)
      }
      const opaque = clear < see * 0.2
      const bg = [0, 0, 0]
      if (opaque) {
        let n = 0
        const box = Math.max(2, Math.round(Math.min(w, h) * 0.02))
        for (const [cx, cy] of [[0, 0], [w - box, 0], [0, h - box], [w - box, h - box]])
          for (let y = cy; y < cy + box; y++)
            for (let x = cx; x < cx + box; x++) {
              const i = (y * w + x) * 4
              bg[0] += data[i]
              bg[1] += data[i + 1]
              bg[2] += data[i + 2]
              n++
            }
        for (let c = 0; c < 3; c++) bg[c] /= n
      }
      const isGarment = (i: number) =>
        data[i + 3] > 20 && (!opaque || Math.abs(data[i] - bg[0]) + Math.abs(data[i + 1] - bg[1]) + Math.abs(data[i + 2] - bg[2]) > 45)

      // 3. Kotak pembatas baju
      let x0 = w
      let y0 = h
      let x1 = -1
      let y1 = -1
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++)
          if (isGarment((y * w + x) * 4)) {
            if (x < x0) x0 = x
            if (x > x1) x1 = x
            if (y < y0) y0 = y
            if (y > y1) y1 = y
          }
      if (x1 < 0) return reject(new Error('Baju tidak terlihat di foto ini'))
      const cw = x1 - x0 + 1
      const ch = y1 - y0 + 1

      // 4. Ujung gantungan: rata-rata posisi piksel baju di beberapa baris teratas
      const rows = Math.max(3, Math.round(ch * 0.012))
      let sx = 0
      let sn = 0
      for (let y = y0; y < Math.min(y1 + 1, y0 + rows); y++)
        for (let x = x0; x <= x1; x++)
          if (isGarment((y * w + x) * 4)) {
            sx += x
            sn++
          }
      const hook = sn ? sx / sn : x0 + cw / 2

      // 5. Tempel ke bingkai standar
      const k = Math.min((H * fill) / ch, W / cw)
      const dw = cw * k
      // gantungan di tengah, tapi baju tidak boleh terpotong di tepi bingkai
      const px = Math.min(Math.max(W / 2 - (hook - x0) * k, 0), W - dw)
      const out = document.createElement('canvas')
      out.width = W
      out.height = H
      const oc = out.getContext('2d')
      if (!oc) return reject(new Error('Browser tidak bisa mengolah foto'))
      if (opaque) {
        oc.fillStyle = `rgb(${bg.map(Math.round).join(',')})`
        oc.fillRect(0, 0, W, H)
      }
      oc.imageSmoothingEnabled = true
      oc.imageSmoothingQuality = 'high'
      oc.drawImage(src, x0, y0, cw, ch, px, 0, dw, ch * k)
      const webp = out.toDataURL('image/webp', 0.88)
      resolve(webp.startsWith('data:image/webp') ? webp : out.toDataURL('image/png'))
    }
    img.src = url
  })
}
