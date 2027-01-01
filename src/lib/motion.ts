// ==========================================================
// Gerakan kecil di Studio: alat bantu bersama.
// ==========================================================
/** Pengunjung meminta gerakan dikurangi (setelan di HP / komputernya). */
export const calm = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

/** Cepat di awal, pelan di akhir. */
export const easeOut = (k: number) => 1 - (1 - k) ** 3

/** Jalankan `draw` tiap bingkai dari 0 sampai 1; mengembalikan fungsi untuk berhenti. Bingkai pertama & terakhir selalu digambar. */
export function tween(ms: number, draw: (k: number) => void) {
  let raf = 0
  let start: number | null = null
  const step = (now: number) => {
    start ??= now
    const k = Math.min(1, (now - start) / ms)
    draw(k)
    if (k < 1) raf = requestAnimationFrame(step)
  }
  raf = requestAnimationFrame(step)
  return () => cancelAnimationFrame(raf)
}

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
const HEX = /^#[0-9a-f]{6}$/i
/** Warna di antara `a` dan `b`. */
export function mixHex(a: string, b: string, k: number) {
  if (!HEX.test(a) || !HEX.test(b)) return b
  const [x, y] = [rgb(a), rgb(b)]
  return `#${x.map((n, i) => Math.round(n + (y[i]! - n) * k).toString(16).padStart(2, '0')).join('')}`
}

/** Warna latar studio foto yang senada dengan kainnya: baju terang mendapat latar sedikit lebih teduh supaya tepinya tetap terbaca. */
export function stageTone(hex: string) {
  const [r, g, b] = (HEX.test(hex) ? rgb(hex) : [255, 255, 255]).map((n) => {
    const c = n / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }) as [number, number, number]
  // sRGB linear → OKLab
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s
  const chroma = Math.hypot(A, B)
  const plain = chroma < 0.02
  const pale = Math.max(0, Math.min(1, (L - 0.7) / 0.28))
  const hue = plain ? 80 : ((Math.atan2(B, A) * 180) / Math.PI + 360) % 360
  const c = plain ? 0.006 : Math.min(0.019, chroma * 0.14)
  const tone = (light: number, drop: number, tint: number) => `oklch(${(light - drop * pale).toFixed(3)} ${(c * tint).toFixed(4)} ${hue.toFixed(1)})`
  return { glow: tone(0.985, 0.055, 0.45), wall: tone(0.888, 0.07, 1), floor: tone(0.945, 0.07, 0.8) }
}
