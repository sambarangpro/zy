// ==========================================================
// Putaran 360° dari model 3D: 48 gambar (tiap 7,5°), 00 = depan, 12 = samping, 24 = belakang.
// Dipakai rak etalase & tampilan detail: sudut putar (derajat) → gambar terdekat yang sudah dimuat.
// Paket gambar dibuat sesi Blender (public/putar360/<produk>/00.webp … 47.webp).
// ==========================================================

export class SpinFrames {
  readonly frames: number
  private readonly urls: string[]
  private readonly ready: boolean[]
  private loading = false

  readonly src: string

  constructor(src: string, frames = 48, ext = 'webp') {
    this.src = src
    this.frames = frames
    this.urls = Array.from({ length: frames }, (_, i) => `${src}${String(i).padStart(2, '0')}.${ext}`)
    this.ready = new Array<boolean>(frames).fill(false)
  }

  url(i: number) {
    return this.urls[((i % this.frames) + this.frames) % this.frames]!
  }

  /** Nomor gambar untuk sudut putar: positif = bagian depan bergeser ke kanan. */
  frameAt(deg: number) {
    const n = this.frames
    return ((Math.round((-deg / 360) * n) % n) + n) % n
  }

  /** Unduh semua sudut (sekali); sudut utama (depan, samping, belakang) lebih dulu. */
  load() {
    if (this.loading) return
    this.loading = true
    const q = this.frames / 4
    const order = [0, q, 2 * q, 3 * q, ...Array.from({ length: this.frames }, (_, i) => i).filter((i) => i % q !== 0)]
    for (const i of order) {
      const img = new Image()
      img.decoding = 'async'
      img.src = this.urls[i]!
      ;(img.decode ? img.decode() : new Promise((r) => (img.onload = r))).then(
        () => (this.ready[i] = true),
        () => {},
      )
    }
  }

  /** Tampilkan sudut `deg` di <img>: gambar terdekat yang sudah siap (sebelum siap: gambar yang ada tetap tampil). */
  show(img: HTMLImageElement, deg: number) {
    const n = this.frames
    let i = this.frameAt(deg)
    if (!this.ready[i]) {
      let k = 1
      while (k < n / 2 && !this.ready[(i + k) % n] && !this.ready[(i - k + n) % n]) k++
      if (k >= n / 2) return
      i = this.ready[(i + k) % n] ? (i + k) % n : (i - k + n) % n
    }
    const url = this.urls[i]!
    if (img.dataset.frame !== String(i)) {
      img.src = url
      img.dataset.frame = String(i)
    }
  }
}

const cache = new Map<string, SpinFrames>()

/** Satu pemuat per folder (rak & detail berbagi gambar yang sudah diunduh). */
export function spinFrames(src: string) {
  let s = cache.get(src)
  if (!s) cache.set(src, (s = new SpinFrames(src)))
  return s
}
