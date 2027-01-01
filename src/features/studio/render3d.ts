// ==========================================================
// Mesin gambar 3D: lapisan desain → kanvas atlas model (kaos / PDH / kemeja / jas / rompi / jersey / polo / jaket / hoodie / sweater / lanyard), dan tangkapan
// layar tiap sisi (unduhan & pratinjau pesanan) lewat penampil tersembunyi.
// Dipakai Stage3D (layar), exportSheet, dan Dasbor Admin, jadi hasilnya sama.
// ==========================================================
import type { PrintZone, ViewSide } from '@/types'
import type { Product } from '@/lib/catalog'
import { layerAspect, stitchColorsOf, type Design, type DesignLayer, type DesignVest, type ImageBlend, type StitchColor, type TextLayer } from '@/lib/design'
import { assetUrl } from '@/lib/assets'
import { calm, easeOut, mixHex, tween } from '@/lib/motion'
import { fitOf } from '@/lib/fit'
import { notePrint, type Mark } from '@/lib/lightPrint'
import { shownLayers } from '@/lib/jersey'
import { fullArt } from '@/lib/lanyard'
import { bisOf, clipPola, layerCm, polaFor, polaTurn, seamInfo, SEAM_SIDES, SIDE_VIEW, slotColors, YOKE_KEY, type Model3DSpec, type SleeveId, type View3D, type Viewer3D } from '@/lib/model3d'
import type { DesignFit } from '@/lib/fit'
import { drawCutMap } from './cutMap'
import { applyCuts } from './cutOps'
import { applyFit, fitLines, paintFitLines, shapeOf } from './fit3d'
import { applyHoodie } from './hoodieOps'
import { applyJaket, jaketStart } from './jaketOps'
import { applyJersey, drawJersey, jerseyStart, loadJerseyAssets, type JerseyAssets } from './jerseyOps'
import { applyLanyard, createLanyard, drawLanyard } from './lanyardOps'
import { applyPolo, fullShadow, poloStart } from './poloOps'
import { applyPockets } from './pocketOps'
import { applyShirt, shirtStart, type ShirtDesign } from './shirtOps'
import { applySweater } from './sweaterOps'
import { applyVest, vestStart } from './vestOps'
import { imageKey, loadLayerAssets, paintLayer, type LayerAssets, type LayerImage } from './render'

export interface ViewerOptions {
  quality?: 'auto' | '2k' | '4k'
  shadows?: 'auto' | boolean
  /** Tampilan gantung (kaos 9.0 / PDH 5.4): hanya pop-up Koleksi; Studio & tangkapan layar tanpa gantungan. */
  hanger?: 'auto' | false
  /** Pop-up Koleksi: baju 3D seukuran frame 360 (lihat RackPage). */
  hangerFit?: { garmentHeight: number; garmentTop?: number; top?: number }
  /** Rompi, PDH, kemeja, jersey, polo, jaket, hoodie & sweater: kerah, kupluk, saku, potongan warna, … desain ini langsung dimuat (kosong = susunan awal). */
  start?: Pick<Design, 'vest' | 'jersey' | 'polo' | 'jaket' | 'hoodie' | 'sweater' | 'lanyard'> & ShirtDesign
}

/** Buat penampil 3D di dalam `container` (three.js & modul model dimuat saat pertama kali dibutuhkan). */
export async function createViewer(container: HTMLElement, model: Model3DSpec, { start, ...options }: ViewerOptions = {}): Promise<Viewer3D> {
  // Menyeret logo / saku di model besar tetap lancar; tanpa ini pun penampilnya jalan
  import('@/lib/fastRaycast').catch(() => {})
  const common = { baseUrl: assetUrl(model.baseUrl)!, dracoDecoderPath: assetUrl('/draco/')!, hanger: false as const, ...options }
  if (model.viewer === 'alma') {
    const { createAlma3D } = await import('@/lib/alma3d')
    return createAlma3D(container, common) as unknown as Promise<Viewer3D>
  }
  if (model.viewer === 'rompi') {
    const { createRompi3D } = await import('@/lib/rompi3d')
    const { hanger: _h, hangerFit: _f, ...rest } = common
    // Kanvas HP: beri ruang untuk tombol sisi yang menumpang di bawah kanvas
    const v = await createRompi3D(container, { ...rest, bingkai: container.clientWidth < container.clientHeight * 0.75 ? 0.72 : 0.64, ...vestStart(model, start) })
    applyCuts(v, model, start ?? {})
    return v
  }
  if (model.viewer === 'pdh') {
    const { createPDH3D } = await import('@/lib/pdh3d')
    // Kanvas yang berubah ukuran diurus keepFraming(), sama dengan produk lain
    const v = await createPDH3D(container, { ...common, bingkaiOtomatis: false, ...shirtStart(model, start) })
    applyCuts(v, model, start ?? {})
    return v
  }
  if (model.viewer === 'kemeja') {
    const { createKemeja3D } = await import('@/lib/kemeja3d')
    const { hanger: _h, hangerFit: _f, ...rest } = common
    const v = await createKemeja3D(container, { ...rest, bingkaiOtomatis: false, bingkai: container.clientWidth < container.clientHeight * 0.75 ? 0.72 : 0.64, ...shirtStart(model, start) })
    applyCuts(v, model, start ?? {})
    return v
  }
  if (model.viewer === 'jersey') {
    const { createJersey3D } = await import('@/lib/jersey3d')
    const { hanger: _h, hangerFit: _f, ...rest } = common
    return createJersey3D(container, { ...rest, ...jerseyStart(model, start?.jersey) })
  }
  if (model.viewer === 'polo') {
    const { createPolo3D } = await import('@/lib/polo3d')
    const { hanger: _h, hangerFit: _f, ...rest } = common
    const polo = await createPolo3D(container, { ...rest, ...poloStart(model, start?.polo) })
    fullShadow(polo)
    return polo
  }
  if (model.viewer === 'jaket') {
    const { createJaket3D } = await import('@/lib/jaket3d')
    const { hanger: _h, hangerFit: _f, ...rest } = common
    return createJaket3D(container, { ...rest, ...jaketStart(model, start) })
  }
  if (model.viewer === 'hoodie') {
    const { createHoodie3D } = await import('@/lib/hoodie3d')
    const { hanger: _h, hangerFit: _f, ...rest } = common
    return createHoodie3D(container, { ...rest, pilihan: start?.hoodie ?? model.hoodie })
  }
  if (model.viewer === 'sweater') {
    const { createSweater3D } = await import('@/lib/sweater3d')
    const { hanger: _h, hangerFit: _f, ...rest } = common
    return createSweater3D(container, { ...rest, pilihan: start?.sweater ?? model.sweater })
  }
  if (model.viewer === 'lanyard') return createLanyard(container, model, start?.lanyard, options.shadows)
  const { createKaos3D } = await import('@/lib/kaos3d')
  // Model (O-neck / raglan) dari produknya, lengan dari desain; JSON tiap pilihan dimuat modul dari baseUrl
  const v: Viewer3D = await createKaos3D(container, { ...common, model: model.kaosModel ?? 'kaos', sleeve: (model.sleeve ?? 'pendek') as Exclude<SleeveId, 'gulung' | 'tanpa_manset'> })
  // Samakan dengan PDH: klik kanan / Shift + seret / dua jari = geser kanvas (titik pusat tetap di sekitar kaos)
  const c = v.controls
  c.enablePan = true
  c.screenSpacePanning = true
  c.addEventListener('change', () => {
    const t = c.target
    const lim = (n: number, m: number) => Math.max(-m, Math.min(m, n))
    if (Math.abs(t.x) > 0.3 || Math.abs(t.y) > 0.4 || Math.abs(t.z) > 0.15) t.set(lim(t.x, 0.3), lim(t.y, 0.4), lim(t.z, 0.15))
  })
  return v
}

/**
 * Warna slot produk → bagian model, bis jas, lalu garis jahitan badan (PDH, rompi, kemeja):
 * sakelar & tinggi dari `seams`, warna bagian atas dari colors.yoke_* (kosong = ikut badan).
 */
export function applyColors(v: Viewer3D, model: Model3DSpec, { colors, seams, bis, shirt, jersey }: Pick<Design, 'colors' | 'seams' | 'bis' | 'shirt' | 'jersey'>) {
  // Bis jas: tanpa pengaturan = bawaan (mati)
  if (model.bis) {
    const b = bisOf(bis)
    v.setBis?.({ aktif: b.on, warna: b.color, lebarCm: b.widthCm, sakuAtas: b.pocketsTop, sakuBawah: b.pocketsBottom, bentukAtas: b.shapeTop, bentukBawah: b.shapeBottom, lengan: b.sleeveRows, lenganLetakCm: b.sleeveFromCm, lenganJarakCm: b.sleeveGapCm })
  }
  const resolved = slotColors(model, { colors, seams, shirt, jersey })
  const fallback = colors.body ?? colors.base ?? '#ffffff'
  for (const [slot, parts] of Object.entries(model.parts)) for (const p of parts) v.setPartColor(p, resolved[slot] ?? fallback)
  if (!v.setSeam) return
  for (const side of SEAM_SIDES) {
    const info = seamInfo(model, side)
    if (!info) continue
    const s = seams?.[side]
    if (info.tetap) {
      v.setSeam(side, { color: colors[YOKE_KEY[side]] ?? null })
      continue
    }
    v.setSeam(side, { on: s?.on ?? info.aktif_bawaan, heightCm: s?.heightCm ?? info.turun_cm.bawaan, color: colors[YOKE_KEY[side]] ?? null })
  }
}

/**
 * Warna kain berganti perlahan dari `from` (warna yang sedang tampil). Garis jahitan & bis langsung mengikuti desain, warnanya menyusul.
 * `onShown` = warna yang tampil di tiap bingkai; mengembalikan fungsi untuk berhenti.
 */
export function fadeColors(v: Viewer3D, model: Model3DSpec, from: Record<string, string>, next: Parameters<typeof applyColors>[2], onShown: (colors: Record<string, string>) => void, ms = 380) {
  const to = slotColors(model, next)
  const moved = Object.keys(to).filter((key) => from[key] && from[key] !== to[key])
  const mixed = (k: number) => Object.fromEntries(moved.map((key) => [key, mixHex(from[key]!, to[key]!, k)]))
  applyColors(v, model, { ...next, colors: { ...to, ...mixed(0) } })
  return tween(ms, (k) => {
    const now = mixed(easeOut(k))
    onShown({ ...to, ...now })
    if (k >= 1) return applyColors(v, model, next)
    for (const [key, hex] of Object.entries(now)) for (const p of model.parts[key] ?? []) v.setPartColor(p, hex)
    for (const side of SEAM_SIDES) if (now[YOKE_KEY[side]]) v.setSeam?.(side, { color: now[YOKE_KEY[side]] })
  })
}

const nextFrame = () => new Promise<void>((r) => requestAnimationFrame(() => r()))

// ---------------------------------------------------------------
// Pindah tampak dengan berputar di sumbu Y
// ---------------------------------------------------------------
type Spot = { x: number; y: number; z: number }
const turning = new WeakMap<Viewer3D, { stop: () => void; name: View3D }>()

/**
 * Arah pandang bawaan pustaka, tetapi semua sisi setinggi tampak depan (sejajar), jadi berpindah
 * sisi hanya berputar di sumbu Y. (kaos3d.js memotret samping agak dari atas; di situs disejajarkan.)
 */
function setLevelView(v: Viewer3D & { setViewNow: (name: View3D) => void }, name: View3D) {
  const { camera, controls } = v
  // Geseran kanvas ikut kembali ke tengah (kaos3d.js tidak mengembalikannya sendiri)
  controls.target.set(0, 0, 0)
  v.setViewNow('depan')
  const front = { x: camera.position.x - controls.target.x, y: camera.position.y - controls.target.y, z: camera.position.z - controls.target.z }
  const el = Math.asin(Math.max(-1, Math.min(1, front.y / (Math.hypot(front.x, front.y, front.z) || 1))))
  if (name === 'depan') return
  v.setViewNow(name)
  if (name === 'belahan' || name === 'kait') return // tampak dekat: arah pustaka apa adanya
  const t = controls.target
  const x = camera.position.x - t.x
  const y = camera.position.y - t.y
  const z = camera.position.z - t.z
  const r = Math.hypot(x, y, z) || 1
  const az = Math.atan2(x, z)
  camera.position.set(t.x + r * Math.cos(el) * Math.sin(az), t.y + r * Math.sin(el), t.z + r * Math.cos(el) * Math.cos(az))
  controls.update()
  v.requestRender()
}

/**
 * Pindah ke tampak depan/belakang/kiri/kanan dengan memutar baju di sumbu Y (seperti meja putar).
 * setView bawaan pustaka menarik garis lurus antar-arah kamera, jadi depan ↔ belakang dan kiri ↔ kanan
 * melintas lewat atas kepala baju. Di sini sudut kelilingnya diputar lewat jalur terpendek, sedangkan
 * tinggi pandang dan jarak berubah halus ke arah bawaan pustaka (diambil dari setViewNow).
 */
export function turnTo(v: Viewer3D, name: View3D, ms = 650, ease = (k: number) => (k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2)) {
  turning.get(v)?.stop()
  const { camera, controls } = v
  // Tergantung: pustaka memutar gantungannya (baju ikut berayun), kamera tetap di depan
  if (v.isHanging?.() || !v.setViewNow || !camera?.position || !controls?.target) {
    v.setView(name, ms)
    return
  }
  const t0: Spot = { x: controls.target.x, y: controls.target.y, z: controls.target.z }
  const p0: Spot = { x: camera.position.x, y: camera.position.y, z: camera.position.z }
  // Posisi akhir (arah pustaka, setinggi tampak depan), lalu kamera dikembalikan sebelum frame berikutnya digambar
  setLevelView(v as Viewer3D & { setViewNow: (name: View3D) => void }, name)
  const t1: Spot = { x: controls.target.x, y: controls.target.y, z: controls.target.z }
  const p1: Spot = { x: camera.position.x, y: camera.position.y, z: camera.position.z }
  if (ms <= 1 || calm()) return

  const polar = (p: Spot, t: Spot) => {
    const x = p.x - t.x
    const y = p.y - t.y
    const z = p.z - t.z
    const r = Math.hypot(x, y, z) || 1
    return { r, az: Math.atan2(x, z), el: Math.asin(Math.max(-1, Math.min(1, y / r))) }
  }
  const a = polar(p0, t0)
  const b = polar(p1, t1)
  let turn = b.az - a.az
  while (turn > Math.PI) turn -= 2 * Math.PI
  while (turn < -Math.PI) turn += 2 * Math.PI
  if (Math.abs(turn) < 1e-4 && Math.abs(b.el - a.el) < 1e-4 && Math.abs(b.r - a.r) < 1e-4) return

  const place = (e: number) => {
    const tx = t0.x + (t1.x - t0.x) * e
    const ty = t0.y + (t1.y - t0.y) * e
    const tz = t0.z + (t1.z - t0.z) * e
    const az = a.az + turn * e
    const el = a.el + (b.el - a.el) * e
    const r = a.r + (b.r - a.r) * e
    controls.target.set(tx, ty, tz)
    camera.position.set(tx + r * Math.cos(el) * Math.sin(az), ty + r * Math.sin(el), tz + r * Math.cos(el) * Math.cos(az))
    v.requestRender()
  }
  place(0)

  let raf = 0
  let start: number | null = null
  const stop = () => {
    cancelAnimationFrame(raf)
    controls.removeEventListener('start', stop)
    turning.delete(v)
  }
  const step = (now: number) => {
    start ??= now
    const k = Math.min(1, (now - start) / ms)
    place(ease(k))
    if (k < 1) raf = requestAnimationFrame(step)
    else stop()
  }
  // Pengguna menyeret di tengah putaran: putaran berhenti, seretannya yang menang
  controls.addEventListener('start', stop)
  turning.set(v, { stop, name })
  raf = requestAnimationFrame(step)
}

export const isTurning = (v: Viewer3D) => turning.has(v)

/** Studio baru dibuka: bajunya muncul menyerong & sedikit jauh, lalu berputar pelan ke `name`. */
export function turnIn(v: Viewer3D, name: View3D) {
  if (v.isHanging?.() || calm()) return turnTo(v, name)
  if (v.setViewNow) setLevelView(v as Viewer3D & { setViewNow: (name: View3D) => void }, name)
  const t = v.controls.target
  const p = v.camera.position
  const a = Math.atan2(p.x - t.x, p.z - t.z) - 0.95
  const r = Math.hypot(p.x - t.x, p.z - t.z) * 1.12
  p.set(t.x + r * Math.sin(a), p.y, t.z + r * Math.cos(a))
  turnTo(v, name, 1300, easeOut)
}

/** Bingkai bajunya baru saja berubah (kupluk dipakai) di tengah putaran: putarannya diteruskan ke bingkai yang baru. */
export function resumeTurn(v: Viewer3D) {
  const turn = turning.get(v)
  if (turn) turnTo(v, turn.name, 400)
}

/** Jarak kamera bawaan pustaka untuk kanvas dengan perbandingan lebar : tinggi ini; kameranya tidak berpindah. */
function fitDistance(v: Viewer3D & { setViewNow: (name: View3D) => void }, aspect: number) {
  const { camera, controls } = v
  const { x, y, z } = camera.position
  const t: Spot = { x: controls.target.x, y: controls.target.y, z: controls.target.z }
  const now = camera.aspect
  camera.aspect = aspect
  v.setViewNow('depan')
  const d = Math.hypot(camera.position.x - controls.target.x, camera.position.y - controls.target.y, camera.position.z - controls.target.z)
  camera.aspect = now
  controls.target.set(t.x, t.y, t.z)
  camera.position.set(x, y, z)
  controls.update()
  return d
}

/**
 * Kanvas berubah ukuran (lembar menu HP dibuka / ditutup, layar diputar): jarak kamera ikut disesuaikan, jadi baju
 * yang tadinya utuh tetap utuh dan yang sedang diperbesar tetap diperbesar sebanding. Mengembalikan fungsi untuk berhenti.
 */
export function keepFraming(viewer: Viewer3D) {
  if (!viewer.setViewNow) return () => {}
  const v = viewer as Viewer3D & { setViewNow: (name: View3D) => void }
  const { camera, controls, renderer } = v
  const measure = () => renderer.domElement.clientWidth / (renderer.domElement.clientHeight || 1)
  let aspect = measure()
  const watch = new ResizeObserver(() => {
    const next = measure()
    if (!next || v.isHanging?.() || Math.abs(next - aspect) < 0.01) return
    const k = fitDistance(v, next) / (fitDistance(v, aspect) || 1)
    aspect = next
    // Sedang berputar ke satu sisi: tujuannya dihitung ulang untuk kanvas yang baru
    const turn = turning.get(v)
    if (turn) return turnTo(v, turn.name, 300)
    const t = controls.target
    camera.position.set(t.x + (camera.position.x - t.x) * k, t.y + (camera.position.y - t.y) * k, t.z + (camera.position.z - t.z) * k)
    controls.update()
    v.requestRender()
  })
  watch.observe(renderer.domElement)
  return () => watch.disconnect()
}

/** Batas ketajaman kanvas selagi bajunya bergerak (piksel gambar per piksel layar): turun setingkat bila perangkatnya tidak sanggup. */
const SHARPNESS = [Infinity, 1, 0.75]
/** Tingkat yang cocok untuk perangkat ini, diingat selama situsnya terbuka. `fixed`: sudah dicoba dan tidak menolong. `good` / `bad`: berapa kali lancar / tetap berat di tingkat itu. */
const pace = { level: 0, before: 0, fixed: false, good: 0, bad: 0 }

/**
 * Gerakan tetap lancar di HP: bila gambarnya tersendat, kanvas digambar lebih ringan selama bergerak,
 * lalu sekali lagi dengan ketajaman penuh begitu berhenti. Perangkat yang sudah lancar tidak berubah. Mengembalikan fungsi untuk berhenti.
 */
export function keepSmooth(viewer: Viewer3D) {
  const r = viewer.renderer as Viewer3D['renderer'] & { setPixelRatio(n: number): void; render(scene: unknown, camera: unknown): void }
  const { camera } = viewer
  const full = r.getPixelRatio()
  const draw = r.render
  let ratio = full
  // Jarak antar gambar layar selagi kameranya bergerak
  let gaps: number[] = []
  let at = { x: 0, y: 0, z: 0 }
  let last = -Infinity
  let slow = 0
  let still = false
  let timer = 0
  const eased = () => Math.min(full, SHARPNESS[pace.level]!)
  const sharpen = (to: number) => {
    if (ratio === to) return
    ratio = to
    gaps = []
    r.setPixelRatio(ratio)
  }
  let before = 0
  let turned = 0
  let beat = 0
  const judge = (gap: number) => {
    gaps.push(gap)
    if (gaps.length < 12) return
    const mean = gaps.sort((a, b) => a - b).slice(0, 10).reduce((a, b) => a + b) / 10
    gaps = []
    if (mean < 21) {
      pace.bad = 0
      // Sempat berat hanya karena sedang memuat: sesudah lama lancar, dicoba naik lagi (satu kali saja)
      if (pace.level && ++pace.good === 8) pace.level--
      return
    }
    if (!pace.level) pace.before = mean
    if (pace.level < SHARPNESS.length - 1) pace.level++
    else if (mean > pace.before * 0.85 && ++pace.bad > 2) Object.assign(pace, { level: 0, fixed: true })
  }
  const tick = (t: number) => {
    // Gambar yang sengaja tajam (putaran hampir berhenti) tidak ikut dinilai
    if (before && turned > 0 && !pace.fixed && ratio === eased()) judge(t - before)
    before = t
    beat = --turned > -10 ? requestAnimationFrame(tick) : 0
  }
  r.render = (scene, cam) => {
    // Tangkapan layar memakai ketajamannya sendiri
    if (cam !== camera || r.getPixelRatio() !== ratio) return draw.call(r, scene, cam)
    const now = performance.now()
    const { x, y, z } = camera.position
    const moved = Math.hypot(x - at.x, y - at.y, z - at.z) / (Math.hypot(x, y, z) || 1)
    const next = now - last < 150
    at = { x, y, z }
    last = now
    if (moved && next) {
      turned = 2
      if (!beat) {
        before = 0
        beat = requestAnimationFrame(tick)
      }
    }
    // Putaran yang hampir berhenti sudah digambar tajam: gerakannya tidak terlihat lagi
    slow = moved && moved < 0.001 ? slow + 1 : 0
    if (still || slow > 3) sharpen(full)
    else if (next && !slow) sharpen(eased())
    if (still) last = -Infinity
    still = false
    draw.call(r, scene, cam)
    clearTimeout(timer)
    if (ratio !== full)
      timer = window.setTimeout(() => {
        still = true
        viewer.requestRender()
      }, 180)
  }
  return () => {
    clearTimeout(timer)
    cancelAnimationFrame(beat)
    r.render = draw
  }
}

/** Putar kamera langsung ke satu arah (untuk tangkapan layar). */
async function viewNow(v: Viewer3D, view: View3D) {
  if (v.setViewNow) {
    setLevelView(v as Viewer3D & { setViewNow: (name: View3D) => void }, view)
    return
  }
  // pdh3d.js belum punya setViewNow: animasi 1 ms selesai dalam dua frame
  v.setView(view, 1)
  for (let i = 0; i < 3; i++) await nextFrame()
}

export interface DrawDesignOptions {
  /** Masker potongan pola (kaos.maskImage): desain hanya di atas kain. Jersey tidak memakainya: motifnya sengaja lebih sedikit di jahitan. */
  mask: CanvasImageSource | null
  /** Jersey: motif & berkas pola di bawah logonya. */
  jersey?: { value: Design['jersey']; assets: JerseyAssets }
  /** Titik cetak yang digambar sebagai garis bantu (kosong = tidak ada). */
  zones?: PrintZone[]
  /** Lapisan terpilih diberi kotak putus-putus. */
  selectedId?: string | null
  /** Garis putus-putus di sekeliling saku terpilih (segi banyak, cm di atlas). */
  outlines?: [number, number][][]
  /** Penampil pemilik kanvas: bila model punya efek teknik (PDH), lapisan digambar lewat drawLayer(). */
  viewer?: Viewer3D
  /** Ukuran penjahit: logo digambar sebaliknya dari perubahan kainnya, jadi ukuran cm-nya di baju tetap. */
  fit?: DesignFit
  shirt?: Design['shirt']
  /** Selama ukuran/posisi digeser: efek bordir lama direntang (cepat), dihitung ulang saat dilepas. */
  draft?: boolean
}

// ---------------------------------------------------------------
// Sumber gambar untuk drawLayer(): harus objek yang sama selama isinya sama, karena
// penampil menyimpan hasil hitungan efek (relief bordir) per objek sumber.
// ---------------------------------------------------------------
const flipped = new WeakMap<LayerImage, HTMLCanvasElement>()
const textSources = new Map<string, HTMLCanvasElement>()

function textSource(l: TextLayer) {
  const key = JSON.stringify([l.text, l.font, l.weight, l.color, l.letterSpacing, l.flipX, !!l.box, l.boxPadX, l.boxPadY, l.boxRound])
  let c = textSources.get(key)
  if (!c) {
    const W = 1600
    c = document.createElement('canvas')
    c.width = W
    c.height = Math.max(8, Math.round(W * layerAspect(l)))
    const g = c.getContext('2d')!
    g.translate(W / 2, c.height / 2)
    paintLayer(g, { ...l, rotation: 0 }, W, { images: new Map() })
    if (textSources.size > 40) textSources.delete(textSources.keys().next().value!)
    textSources.set(key, c)
  }
  return c
}

function layerSource(l: DesignLayer, assets: LayerAssets): CanvasImageSource | null {
  if (l.type === 'pita') return null
  if (l.type === 'text') return textSource(l)
  const img = assets.images.get(imageKey(l))
  if (!img || !l.flipX) return img ?? null
  let c = flipped.get(img)
  if (!c) {
    c = document.createElement('canvas')
    c.width = img instanceof HTMLImageElement ? img.naturalWidth : img.width
    c.height = img instanceof HTMLImageElement ? img.naturalHeight : img.height
    const g = c.getContext('2d')!
    g.scale(-1, 1)
    g.drawImage(img, -c.width, 0)
    flipped.set(img, c)
  }
  return c
}

/** Gambar semua lapisan ke kanvas atlas (size × size piksel = sisi_cm × sisi_cm). */
export function drawDesign3D(
  ctx: CanvasRenderingContext2D,
  size: number,
  model: Model3DSpec,
  layers: DesignLayer[],
  assets: LayerAssets,
  { mask, zones = [], selectedId = null, outlines = [], viewer, draft = false, fit, shirt, jersey }: DrawDesignOptions,
) {
  if (model.lanyard) {
    if (viewer) drawLanyard(viewer, model, layers, (l) => layerSource(l, assets), selectedId)
    return
  }
  const used = fitOf(model, fit, shirt)
  const shape = used && shapeOf(model, used, shirt)
  /** Skala kain mendatar & tegak di tempat lapisan ini. */
  const stretchAt = (l: DesignLayer): [number, number] => shape?.scaleAt(model, l.side, layerCm(model, l).cy) ?? [1, 1]
  const k = size / (model.info.kanvas?.w_cm ?? model.info.atlas.sisi_cm)
  // Catatan untuk lightPrint(): kotak longgar di sekeliling tiap gambar (bingkai emblem & garis bantu ikut di dalamnya)
  const marks: Mark[] = []
  const mark = (cx: number, cy: number, w: number, h: number, ...of: unknown[]) => {
    const r = (Math.hypot(w, h) * 0.6 + 2.5) * k
    marks.push({ box: [cx * k - r, cy * k - r, cx * k + r, cy * k + r], of: [marks.length, ...of] })
  }
  const markLayer = (l: DesignLayer, ...of: unknown[]) => {
    const b = layerCm(model, l)
    const grow = 1 / Math.min(1, ...stretchAt(l))
    mark(b.cx, b.cy, b.w * grow, b.h * grow, l, ...of)
  }
  for (const l of layers) if (!l.hidden && l.type !== 'pita') markLayer(l, draft)
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = 1
  ctx.globalCompositeOperation = 'source-over'

  if (model.effects && viewer?.drawLayer && viewer.clearDesign) {
    // PDH: penampil menggambar tiap lapisan beserta efek sablon/bordirnya
    viewer.clearDesign()
    for (const l of layers) {
      if (l.hidden || l.type === 'pita') continue
      const src = layerSource(l, assets)
      if (!src) continue
      const b = layerCm(model, l)
      const [kx, ky] = stretchAt(l)
      const turn = (l.rotation * Math.PI) / 180
      ctx.globalAlpha = l.opacity
      viewer.drawLayer(src, {
        x: b.cx,
        y: b.cy,
        w: b.w / Math.hypot(kx * Math.cos(turn), ky * Math.sin(turn)),
        h: b.h / Math.hypot(kx * Math.sin(turn), ky * Math.cos(turn)),
        rot: l.rotation,
        pola: clipPola(model, l, b.cx),
        technique: l.finish,
        colors: stitchColorsOf(l),
        threadSize: l.threadSize,
        patch: l.patch,
        draft,
      })
      ctx.globalAlpha = 1
    }
    // Pita reflektif & bis kain potongan dirender penampilnya sendiri (applyTapes di shirtOps.ts)
  } else {
    ctx.clearRect(0, 0, size, size)
    if (model.jersey && viewer?.clearDesign) {
      // Gambar di kerah ada di kanvas penampil sendiri, jadi dikosongkan lewat penampilnya
      viewer.clearDesign()
      if (jersey) drawJersey(viewer, jersey.value ?? model.jersey, jersey.assets)
    }
    for (const l of layers) {
      if (l.hidden || l.type === 'pita') continue
      const [rx, ry, rw, rh] = model.info.pola[polaFor(model, l)].rect_cm
      const b = layerCm(model, l)
      ctx.save()
      ctx.beginPath()
      ctx.rect(rx * k, ry * k, rw * k, rh * k)
      ctx.clip()
      ctx.translate(b.cx * k, b.cy * k)
      const [kx, ky] = stretchAt(l)
      ctx.scale(1 / kx, 1 / ky)
      ctx.rotate((polaTurn(model, l) * Math.PI) / 180)
      ctx.globalAlpha = l.opacity
      paintLayer(ctx, l, b.w * k, assets)
      ctx.restore()
    }
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = 1
  // Potong mengikuti potongan pola
  if (mask && !model.jersey) {
    ctx.globalCompositeOperation = 'destination-in'
    ctx.drawImage(mask, 0, 0, size, size)
    ctx.globalCompositeOperation = 'source-over'
  }

  // Garis bantu (hanya di layar): garis gelap tipis dengan tepi terang agar terbaca di kain apa pun
  const guide = (draw: () => void) => {
    ctx.setLineDash([0.5 * k, 0.35 * k])
    ctx.lineWidth = Math.max(2, 0.16 * k)
    ctx.strokeStyle = 'rgba(255,255,255,0.85)'
    draw()
    ctx.lineWidth = Math.max(1, 0.07 * k)
    ctx.strokeStyle = 'rgba(0,0,0,0.8)'
    draw()
    ctx.setLineDash([])
  }
  for (const z of zones) {
    const [rx, ry, rw, rh] = model.info.pola[polaFor(model, z)].rect_cm
    const w = (z.width / 100) * rw * k
    const h = (z.height / 100) * rh * k
    ctx.save()
    ctx.translate((rx + (z.x / 100) * rw) * k, (ry + (z.y / 100) * rh) * k)
    mark(rx + (z.x / 100) * rw, ry + (z.y / 100) * rh, w / k, h / k, z)
    ctx.rotate((((z.rotationZ ?? 0) + polaTurn(model, z)) * Math.PI) / 180)
    guide(() => ctx.strokeRect(-w / 2, -h / 2, w, h))
    ctx.restore()
  }
  for (const poly of outlines) {
    // Sedikit di luar tepi saku, jadi garisnya jatuh di kain badan
    const cx = poly.reduce((n, p) => n + p[0], 0) / poly.length
    const cy = poly.reduce((n, p) => n + p[1], 0) / poly.length
    const far = Math.max(...poly.map(([x, y]) => Math.hypot(x - cx, y - cy)))
    mark(cx, cy, far * 2, far * 2, poly.join())
    guide(() => {
      ctx.beginPath()
      for (const [x, y] of poly) ctx.lineTo((x + Math.sign(x - cx) * 0.45) * k, (y + Math.sign(y - cy) * 0.45) * k)
      ctx.closePath()
      ctx.stroke()
    })
  }
  const sel = selectedId ? layers.find((l) => l.id === selectedId && !l.hidden) : null
  if (sel) {
    const b = layerCm(model, sel)
    markLayer(sel, 'dipilih')
    ctx.save()
    ctx.translate(b.cx * k, b.cy * k)
    const [kx, ky] = stretchAt(sel)
    ctx.scale(1 / kx, 1 / ky)
    ctx.rotate(((sel.rotation + polaTurn(model, sel)) * Math.PI) / 180)
    const pad = 0.4 * k
    guide(() => ctx.strokeRect(-b.w / 2 * k - pad, -b.h / 2 * k - pad, b.w * k + pad * 2, b.h * k + pad * 2))
    ctx.restore()
  }
  // Jersey: motif & kerahnya di kanvas lain, selalu dikirim utuh
  // (kemeja memakai ulang kanvas maskernya saat ujung bawahnya diganti, jadi ujungnya ikut dicatat)
  const hem = (viewer as { getUjungBawah?: () => { bentuk: string; tambahCm: number } } | undefined)?.getUjungBawah?.()
  if (!model.jersey) notePrint(ctx.canvas, [model, mask, assets, fit, shirt, size, hem?.bentuk, hem?.tambahCm], marks)
}

// ---------------------------------------------------------------
// Penampil tersembunyi untuk tangkapan layar (unduhan & pratinjau pesanan)
// ---------------------------------------------------------------
interface Hidden {
  box: HTMLDivElement
  kaos: Viewer3D
  model: Model3DSpec
}
let hidden: Hidden | null = null
let queue: Promise<unknown> = Promise.resolve()

/** Model yang sama dengan lengan lain cukup ganti lengan, tidak membuat penampil baru. */
const sameBase = (a: Model3DSpec, b: Model3DSpec) => a.viewer === b.viewer && a.kaosModel === b.kaosModel && a.baseUrl === b.baseUrl

/** Rompi: kupluk selalu dipotret terpasang di punggung, walau di Studio sedang dilepas. */
const photoVest = (vest?: DesignVest) => (vest?.kupluk === 'lepas' ? { ...vest, kupluk: 'punggung' as const } : vest)

async function hiddenViewer(model: Model3DSpec, start?: ViewerOptions['start']): Promise<Hidden> {
  if (hidden?.model === model) return hidden
  if (hidden && sameBase(hidden.model, model) && model.sleeve && hidden.kaos.setSleeve) {
    // PDH, kemeja, jersey & polo: lengannya diganti bersama pilihan lain (applyShirt / applyJersey / applyPolo)
    if (!model.shirt && !model.jersey && !model.polo) await hidden.kaos.setSleeve(model.sleeve)
    hidden.model = model
    return hidden
  }
  if (hidden) {
    hidden.kaos.dispose()
    hidden.box.remove()
    hidden = null
  }
  const box = document.createElement('div')
  box.style.cssText = 'position:fixed;left:-10000px;top:0;width:600px;height:760px;pointer-events:none;visibility:hidden'
  document.body.appendChild(box)
  try {
    const kaos = await createViewer(box, model, { quality: '2k', shadows: true, start })
    hidden = { box, kaos, model }
    return hidden
  } catch (err) {
    box.remove()
    throw err
  }
}

function decode(dataUrl: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('Tangkapan layar 3D gagal dibaca'))
    img.src = dataUrl
  })
}

/** Pilihan & saku desain → penampil tersembunyi (kosong = susunan awal). */
async function dress(v: Viewer3D, model: Model3DSpec, design: ViewerOptions['start'] = {}, person?: { fit: DesignFit; lines: boolean }) {
  if (model.vest) await applyVest(v, model, design)
  else if (model.shirt) await applyShirt(v, model, design)
  else if (model.jersey) await applyJersey(v, model, design.jersey)
  else if (model.polo) await applyPolo(v, model, design.polo)
  else if (model.jaket) await applyJaket(v, model, design)
  else if (model.hoodie) await applyHoodie(v, model, design.hoodie)
  else if (model.sweater) await applySweater(v, model, design.sweater)
  else if (model.lanyard) applyLanyard(v, model, design.lanyard)
  else applyPockets(v, model, design.pockets)
  applyFit(v, model, person?.fit, design.shirt, person?.lines)
  // Warna potongannya disiapkan di latar; tanpa menunggu, bajunya terpotret masih polos
  if (design.cuts) await v.siapkanPotong?.()
}

/** Tangkapan tampak depan tanpa desain (sampul kartu di Dasbor Admin). Hasil: data URL PNG. */
export function render3DFront(model: Model3DSpec, colors: Record<string, string>, height: number) {
  const job = queue.then(async () => {
    const { kaos, box } = await hiddenViewer(model)
    await dress(kaos, model)
    applyColors(kaos, model, { colors })
    drawDesign3D(kaos.designCtx, kaos.designCanvas.width, model, [], { images: new Map() }, { mask: kaos.maskImage, viewer: kaos })
    kaos.updateDesign()
    await viewNow(kaos, 'depan')
    const scale = height / (Math.max(1, box.clientHeight) * kaos.renderer.getPixelRatio())
    return kaos.screenshot({ scale })
  })
  queue = job.catch(() => null)
  return job
}

/** Peta potongan warna desain ini untuk lembar produksi. */
export function render3DCutMap(model: Model3DSpec, design: Design) {
  const job = queue.then(async () => {
    const { kaos } = await hiddenViewer(model, design)
    await dress(kaos, model, design)
    // Warna kain di atas garis jahitan ikut dilukis penampilnya
    applyColors(kaos, model, design)
    return drawCutMap(kaos, model, design)
  })
  queue = job.catch(() => null)
  return job
}

/** Gambar sisi-sisi produk 3D (depan & belakang selalu; lengan bila ada desainnya). */
export function render3DSides(product: Product, design: Design, height: number, allSides = false) {
  const job = queue.then(async () => {
    const model = product.model3d
    if (!model) throw new Error('bukan produk 3D')
    const shown = { ...design, vest: photoVest(design.vest) }
    const { kaos, box } = await hiddenViewer(model, shown)
    await dress(kaos, model, shown)
    applyColors(kaos, model, design)
    const layers = [...fullArt(model, design), ...shownLayers(model, design).filter((l) => !l.hidden)]
    const assets = await loadLayerAssets(layers)
    const jersey = model.jersey && { value: design.jersey, assets: await loadJerseyAssets(kaos, design.jersey ?? model.jersey) }
    drawDesign3D(kaos.designCtx, kaos.designCanvas.width, model, layers, assets, { mask: kaos.maskImage, viewer: kaos, jersey })
    kaos.updateDesign()

    const used = new Set(layers.map((l) => l.side))
    const sides = product.sides.filter((s) => allSides || s === 'front' || s === 'back' || used.has(s))
    const scale = height / (Math.max(1, box.clientHeight) * kaos.renderer.getPixelRatio())
    const out: { side: ViewSide; canvas: HTMLCanvasElement }[] = []
    for (const side of sides) {
      await viewNow(kaos, SIDE_VIEW[side])
      const img = await decode(kaos.screenshot({ scale }))
      const c = document.createElement('canvas')
      c.width = img.naturalWidth
      c.height = img.naturalHeight
      c.getContext('2d')!.drawImage(img, 0, 0)
      out.push({ side, canvas: c })
    }
    return out
  })
  queue = job.catch(() => null)
  return job
}

/** Tampak depan baju satu orang dengan garis ukurnya, untuk halaman pesanan & SPK. */
export function render3DFit(model: Model3DSpec, design: Design, fit: DesignFit, height = 760) {
  const job = queue.then(async () => {
    const shown = { ...design, vest: photoVest(design.vest) }
    const { kaos, box } = await hiddenViewer(model, shown)
    await dress(kaos, model, shown, { fit, lines: true })
    applyColors(kaos, model, design)
    const layers = design.layers.filter((l) => !l.hidden)
    const assets = await loadLayerAssets(layers)
    drawDesign3D(kaos.designCtx, kaos.designCanvas.width, model, layers, assets, { mask: kaos.maskImage, viewer: kaos, fit, shirt: design.shirt })
    kaos.updateDesign()
    await viewNow(kaos, 'depan')
    const img = await decode(kaos.screenshot({ scale: height / (Math.max(1, box.clientHeight) * kaos.renderer.getPixelRatio()) }))
    const c = document.createElement('canvas')
    c.width = img.naturalWidth
    c.height = img.naturalHeight
    const ctx = c.getContext('2d')!
    ctx.drawImage(img, 0, 0)
    // Dicetak kecil (tiga per baris), jadi tulisannya dibuat besar terhadap bajunya
    const w = 330
    paintFitLines(ctx, fitLines(kaos, model, fit, design.shirt, w, (w * c.height) / c.width), c.width / w)
    return c
  })
  queue = job.catch(() => null)
  return job
}

/**
 * Warna-warna gambar untuk bordir (PDH): dipisah per warna, tiap warna diberi tusukan bawaan
 * (garis & huruf yang lebih sempit dari ±7 mm ditarik, bidang lebar diarsir, arah 45°).
 */
export async function analyzeStitchColors(src: string, widthCm: number, blend?: ImageBlend): Promise<StitchColor[]> {
  const [{ analyzeColors }, img] = await Promise.all([import('@/lib/pdh3d'), loadLayerAssets([{ type: 'image', src, blend } as DesignLayer])])
  const el = img.images.get(imageKey({ src, blend }))
  if (!el) return []
  try {
    return analyzeColors(el).map((c) => ({ hex: c.hex, angle: 45, stitch: c.stroke * widthCm * 10 < 7 ? 'tarik' : 'arsir' }))
  } catch {
    return [] // gambar tanpa izin baca piksel (CORS): bordir tanpa pemisahan warna
  }
}
