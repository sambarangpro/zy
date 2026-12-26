// ==========================================================
// Desain jersey ↔ penampil 3D-nya: pilihan modelnya, lalu motif & berkas pola cutting yang dilukis di bawah logo.
// ==========================================================
import type { DesignJersey, JerseyPattern } from '@/lib/design'
import { assetUrl, loadImage } from '@/lib/assets'
import { usedMotifs } from '@/lib/jersey'
import type { Model3DSpec, PatternRead, Viewer3D } from '@/lib/model3d'

const neckId = (j: DesignJersey) => (j.kerah === 'hoodie' && j.tudung === 'pundak' ? 'hoodie_pundak' : j.kerah)

/** Pilihan awal untuk createJersey3D(). */
export const jerseyStart = (model: Model3DSpec, j: DesignJersey = model.jersey!) => ({ neck: neckId(j), sleeve: model.sleeve ?? 'pendek', show: j.tampil, cut: j.potongan, cuff: j.ujung, tuck: j.masuk, drawstring: j.tali })

/** Kerah, potongan, lengan & ujungnya di penampil sudah sama dengan desainnya? (Selain itu perlu memuat berkas.) */
export const jerseyApplied = (v: Viewer3D, model: Model3DSpec, j: DesignJersey = model.jersey!) =>
  v.getNeck?.() === neckId(j) && v.getCut?.() === j.potongan && v.getCuff?.() === j.ujung && v.getSleeve?.() === (model.sleeve ?? 'pendek')

/** Pilihan yang langsung berganti: setelan / baju / celana, dimasukkan, dan tali tudung. */
export function applyJerseyLook(v: Viewer3D, model: Model3DSpec, j: DesignJersey = model.jersey!) {
  v.setShow?.(j.tampil)
  v.setTuck?.(j.masuk)
  v.setDrawstring?.(j.tali)
}
/** Penampil yang permintaan terakhirnya gagal: ia masih mengingat pilihan itu, jadi semuanya diminta ulang. */
const stuck = new WeakSet<Viewer3D>()
export async function applyJersey(v: Viewer3D, model: Model3DSpec, j: DesignJersey = model.jersey!) {
  applyJerseyLook(v, model, j)
  // Hanya yang berbeda (tiap permintaan memuat kain jahitannya lagi), diminta sekaligus: penampilnya memasang gabungan yang terakhir
  const all = stuck.has(v)
  const sleeve = model.sleeve ?? 'pendek'
  const jobs: (Promise<unknown> | undefined)[] = []
  if (all || v.getCut?.() !== j.potongan) jobs.push(v.setCut?.(j.potongan))
  if (all || v.getNeck?.() !== neckId(j)) jobs.push(v.setNeck?.(neckId(j)))
  if (all || v.getSleeve?.() !== sleeve) jobs.push(v.setSleeve?.(sleeve))
  if (all || v.getCuff?.() !== j.ujung) jobs.push(v.setCuff?.(j.ujung))
  try {
    await Promise.all(jobs)
    stuck.delete(v)
  } catch (err) {
    stuck.add(v)
    throw err
  }
}
/** Pilihan yang sedang terpasang, untuk mengembalikan desain bila berkas kerah / lengannya gagal dimuat. */
export const jerseyShown = (v: Viewer3D) => {
  const neck = v.getNeck!()
  return { sleeve: v.getSleeve!(), jersey: { kerah: neck === 'hoodie_pundak' ? 'hoodie' : neck, ...(neck.startsWith('hoodie') && { tudung: neck === 'hoodie' ? ('dipakai' as const) : ('pundak' as const) }), potongan: v.getCut!(), ujung: v.getCuff!() } }
}

// ---------- Motif & berkas pola ----------
export interface JerseyAssets {
  pattern: PatternRead | null
  images: Map<string, HTMLImageElement>
}
export const NO_JERSEY_ASSETS: JerseyAssets = { pattern: null, images: new Map() }

// Membaca berkas pola perlu beberapa detik: dua yang terakhir diingat, dipakai bersama penampil tersembunyi
const patterns = new Map<string, Promise<PatternRead>>()
export function readPattern(v: Viewer3D, src: string, name: string) {
  const hit = patterns.get(src)
  if (hit) return hit
  const job = fetch(src)
    .then((r) => r.blob())
    .then((b) => v.readPattern!(new File([b], name, { type: b.type })))
  if (patterns.size > 1) patterns.delete(patterns.keys().next().value!)
  patterns.set(src, job)
  job.catch(() => patterns.delete(src))
  return job
}

/** Warna rata-rata gambar (atau sebagian darinya: x, y, lebar, tinggi dalam piksel); bagian yang tembus pandang dihitung putih. */
export function averageColor(img: HTMLImageElement | HTMLCanvasElement, box?: [number, number, number, number]) {
  const n = 12
  const ctx = Object.assign(document.createElement('canvas'), { width: n, height: n }).getContext('2d', { willReadFrequently: true })!
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, n, n)
  if (box) ctx.drawImage(img, ...box, 0, 0, n, n)
  else ctx.drawImage(img, 0, 0, n, n)
  const { data } = ctx.getImageData(0, 0, n, n)
  const mean = (c: number) => Math.round(data.reduce((sum, v, i) => (i % 4 === c ? sum + v : sum), 0) / (n * n))
  return `#${[0, 1, 2].map((c) => mean(c).toString(16).padStart(2, '0')).join('')}`
}
const TONE_AREAS = { body: 'depan', back: 'belakang', sleeves: 'lengan_kanan', sleeveLeft: 'lengan_kiri' }
/** Warna rata-rata tiap bagian baju di berkas pola, diambil di tengah atasnya (tempat logo, nama & nomor). */
export function patternTones(model: Model3DSpec, read: PatternRead): Record<string, string> {
  const k = read.canvas.width / read.w
  return Object.fromEntries(
    Object.entries(TONE_AREAS).map(([slot, pola]) => {
      const [x, y, w, h] = model.info.pola[pola]!.rect_cm
      return [slot, averageColor(read.canvas, [(x + w * 0.3) * k, (y + h * 0.25) * k, w * 0.4 * k, h * 0.3 * k])]
    }),
  )
}

/** Yang perlu dimuat berubah hanya bila kunci ini berubah. */
export const jerseyAssetKey = (j?: DesignJersey) => (j ? JSON.stringify([j.pola?.src.length, j.pola?.src.slice(-60), usedMotifs(j).map((m) => [m.motif.src.length, m.motif.src.slice(-60)])]) : '')

export async function loadJerseyAssets(v: Viewer3D, j: DesignJersey, prev = NO_JERSEY_ASSETS): Promise<JerseyAssets> {
  const images = new Map<string, HTMLImageElement>()
  const load = async (src: string) => {
    const img = prev.images.get(src) ?? (await loadImage(assetUrl(src)!).catch(() => null))
    if (img) images.set(src, img)
  }
  const pattern = (p: JerseyPattern) => readPattern(v, p.src, p.name).catch(() => null)
  const [read] = await Promise.all([j.pola ? pattern(j.pola) : null, ...[...new Set(usedMotifs(j).map((m) => m.motif.src))].map(load)])
  return { pattern: read ?? null, images }
}

/** Berkas pola lalu motif tiap bagian ke kanvas desain yang sudah kosong; nama, nomor & logo digambar sesudahnya. */
export function drawJersey(v: Viewer3D, j: DesignJersey, { pattern, images }: JerseyAssets) {
  if (j.pola && pattern) v.drawPattern?.(pattern)
  for (const { id, motif } of usedMotifs(j)) {
    const img = images.get(motif.src)
    if (img) v.drawMotif?.(id, img, { skala: motif.scale, x: motif.x, y: motif.y })
  }
}
