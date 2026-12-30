// ==========================================================
// Peta potongan warna untuk lembar produksi: tiap pola yang dipotong dilihat dari luar, dengan garis potong (biru),
// garis jahitan (putus-putus), nomor potongan, dan kotak bantu 5 cm dari garis tengah & titik leher.
// Skalanya sama untuk semua pola, dan ukuran tulisannya dihitung dalam mm di kertas supaya terbaca saat dicetak.
// ==========================================================
import { cutInfo, cutTexts } from '@/lib/cuts'
import type { Design } from '@/lib/design'
import { polaName, seamSideOf, sidePolaOf, slotColors, YOKE_KEY, type CutPiece, type Model3DSpec, type Pola, type Viewer3D } from '@/lib/model3d'
import { isArm } from '@/lib/pockets'
import { cutPieces } from './cutOps'

/** mm di kertas untuk 1 cm kain. Di bawah yang terkecil angkanya sulit dibaca, jadi daftarnya yang pindah ke lembar berikutnya. */
const SCALE = { min: 0.9, max: 1.25 }
/** Selembar A4 di dalam tepinya (mm) sesudah judul & keterangannya, dan jarak antarpola. */
const PAGE = { w: 188, h: 256, gap: 5 }
/** Piksel per mm di kertas (±300 dpi). */
const DENSITY = 11
const INK = '#1d3fae'

export interface CutMap {
  /** Barisan pola di kertas: badan lalu lengan, atau semuanya sebaris kalau daftar potongannya panjang. */
  rows: { pola: Pola; label: string; src: string; widthMm: number }[][]
  /** Semua potongan di pola itu, termasuk yang memakai warna dasar. Ukuran terluar (cm) tanpa kampuh. */
  pieces: { nomor: number; nama: string; warna: string; w: number; h: number }[]
  /** Panjang tiap garis & catatan penjahit, di bawah daftarnya. */
  notes: string[]
}

type Point = [number, number]

/** Susunan baris & skala terbesar yang membuat pola, daftar, dan catatannya muat selembar. `below` = tinggi daftar & catatan (mm). */
function fitPage<T extends { pola: Pola; w: number; h: number }>(sheets: T[], below: number) {
  const plan = (rows: T[][]) => ({
    rows,
    tall: (PAGE.h - below - rows.length * 11) / rows.reduce((n, r) => n + Math.max(...r.map((s) => s.h)), 0),
    wide: Math.min(...rows.map((r) => (PAGE.w - (r.length - 1) * PAGE.gap) / r.reduce((n, s) => n + s.w, 0))),
  })
  const stacked = plan([sheets.filter((s) => !isArm(s.pola)), sheets.filter((s) => isArm(s.pola))].filter((r) => r.length))
  const single = plan([sheets])
  const best = Math.min(SCALE.max, stacked.tall, stacked.wide) >= Math.min(SCALE.max, single.tall, single.wide) ? stacked : single
  return { rows: best.rows, scale: Math.min(SCALE.max, best.wide, Math.max(SCALE.min, best.tall)) }
}

export function drawCutMap(v: Viewer3D, model: Model3DSpec, design: Design): CutMap {
  const size = model.info.atlas.sisi_cm
  const colors = slotColors(model, design)
  const body = colors.body ?? '#ffffff'
  const base = (pola: Pola) => (isArm(pola) ? (colors.sleeves ?? body) : body)
  /** Kain di atas garis jahitan badan: batas bawahnya & warnanya. */
  const yoke = (pola: Pola) => {
    const side = seamSideOf(pola)
    const seam = side && v.getSeam?.(side)
    return seam?.on ? { y: seam.yCm, onVent: !!seam.menyatu, color: design.colors[YOKE_KEY[side!]] ?? body } : null
  }
  const colorOf = (r: CutPiece) => {
    const top = yoke(r.pola)
    return r.warna ?? (top && (r.atas ?? r.y < top.y) ? top.color : base(r.pola))
  }
  const pieces = cutPieces(v)
  const cuts = v.getGarisPotong!()
  const outlines = v.getGarisPola?.() ?? v.info.garis_pola!
  // Rompi & PDH melukis kain di atas garis jahitannya sendiri, karena batasnya bisa mengikuti tepi celah ventilasi
  const paintsYoke = pieces.some((r) => r.atas !== undefined)

  const used = new Set([...cuts, ...pieces].map((q) => q.pola))
  // Depan yang terbelah dua pola (rompi) berurutan seperti dilihat dari luar: kanan pemakai lebih dulu
  const left = (p: Pola) => model.info.pola[p]!.rect_cm[0]
  const order = cutInfo(model).pola.filter((p) => used.has(p)).sort((a, b) => (sidePolaOf(a) === sidePolaOf(b) ? left(a) - left(b) : 0))
  const sheets = order.map((pola) => {
    const edge = outlines[pola]!
    const xs = edge.map((p) => p[0])
    const ys = edge.map((p) => p[1])
    const [x0, x1, y0, y1] = [Math.min(...xs) - 0.4, Math.max(...xs) + 0.4, Math.min(...ys) - 0.4, Math.max(...ys) + 0.4]
    return { pola, edge, x0, x1, y0, y1, w: x1 - x0, h: y1 - y0 }
  })
  const notes = [...cutTexts(model, design.cuts).filter((t) => t.startsWith('Garis potong')), ...(design.cuts?.hasil.catatan ?? [])]
  // Tiga potongan sebaris (12 mm); catatannya ±120 huruf sebaris (5 mm)
  const { rows, scale } = fitPage(sheets, Math.ceil(pieces.length / 3) * 12 + notes.reduce((n, t) => n + Math.ceil(t.length / 120) * 5, 0))
  const k = scale * DENSITY
  const mm = (n: number) => n / scale

  const drawPattern = ({ pola, edge, x0, x1, y0, y1 }: (typeof sheets)[number]) => {
    const spec = model.info.pola[pola]!
    /** Kanvas pola ini, digambar dalam cm. */
    const sheet = () => {
      const c = document.createElement('canvas')
      c.width = Math.round((x1 - x0) * k)
      c.height = Math.round((y1 - y0) * k)
      const g = c.getContext('2d')!
      g.scale(k, k)
      g.translate(-x0, -y0)
      return g
    }
    const trace = (g: CanvasRenderingContext2D, line: Point[], closed = false) => {
      g.beginPath()
      line.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)))
      if (closed) g.closePath()
    }
    const g = sheet()
    g.save()
    trace(g, edge, true)
    g.clip()

    // Warna tiap potongan, ditipiskan supaya garis dan angkanya tetap terlihat di atas warna gelap
    const tint = sheet()
    tint.fillStyle = base(pola)
    tint.fillRect(x0, y0, x1 - x0, y1 - y0)
    const top = yoke(pola)
    if (top && !paintsYoke) {
      tint.fillStyle = top.color
      tint.fillRect(x0, y0, x1 - x0, top.y - y0)
    }
    v.lukisPotongan!(tint, { sisi: size })
    g.globalAlpha = 0.42
    g.drawImage(tint.canvas, x0, y0, x1 - x0, y1 - y0)
    g.globalAlpha = 1

    // Kotak bantu 5 cm; angkanya tiap 10 cm
    const cx = spec.garis_tengah_x_cm ?? (x0 + x1) / 2
    const cy = spec.titik_leher_cm?.[1] ?? spec.rect_cm[1]
    g.strokeStyle = 'rgba(30,50,90,.32)'
    g.fillStyle = 'rgba(30,50,90,.85)'
    g.font = `${mm(1.9)}px Inter, system-ui, Arial, sans-serif`
    g.textBaseline = 'bottom'
    const grid = (from: number, to: number, origin: number, draw: (at: number, i: number) => void) => {
      for (let i = Math.ceil((from - origin) / 5); origin + 5 * i <= to; i++) {
        g.lineWidth = mm(i % 2 ? 0.08 : 0.14)
        draw(origin + 5 * i, i)
      }
    }
    const row = cy + (isArm(pola) ? 30 : 45) - mm(0.2)
    grid(x0, x1, cx, (x, i) => {
      trace(g, [[x, y0], [x, y1]])
      g.stroke()
      if (i && !(i % 2)) g.fillText(String(Math.abs(5 * i)), x + mm(0.3), row)
    })
    // Angka ke bawah di garis tengah; rompi: garis tengahnya di luar kainnya, jadi di tepi depannya
    const right = cx > x1 - 0.4
    const column = right ? x1 - 0.4 - mm(0.5) : Math.max(cx, x0 + 0.4) + mm(0.3)
    g.textAlign = right ? 'right' : 'left'
    grid(y0, y1, cy, (y, i) => {
      trace(g, [[x0, y], [x1, y]])
      g.stroke()
      if (i > 0 && !(i % 2)) g.fillText(String(5 * i), column, y - mm(0.2))
    })
    g.textAlign = 'left'

    g.strokeStyle = INK
    g.lineJoin = 'round'
    g.lineWidth = mm(0.4)
    for (const c of cuts) {
      if (c.pola !== pola) continue
      trace(g, c.titik, c.tertutup)
      g.stroke()
    }
    if (top && !top.onVent) {
      g.setLineDash([mm(1.3), mm(0.8)])
      trace(g, [[x0, top.y], [x1, top.y]])
      g.stroke()
      g.setLineDash([])
    }
    g.restore()
    g.strokeStyle = '#5b6575'
    g.lineWidth = mm(0.2)
    trace(g, edge, true)
    g.stroke()

    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.font = `700 ${mm(2.4)}px Inter, system-ui, Arial, sans-serif`
    for (const r of pieces) {
      if (r.pola !== pola) continue
      g.beginPath()
      g.arc(r.x, r.y, mm(1.9), 0, Math.PI * 2)
      g.fillStyle = '#ffffff'
      g.fill()
      g.lineWidth = mm(0.25)
      g.strokeStyle = INK
      g.stroke()
      g.fillStyle = INK
      g.fillText(String(r.nomor), r.x, r.y + mm(0.1))
    }
    return { pola, label: polaName(pola), src: g.canvas.toDataURL('image/png'), widthMm: (x1 - x0) * scale }
  }
  return {
    rows: rows.map((r) => r.map(drawPattern)),
    pieces: pieces.map((r) => ({ nomor: r.nomor, nama: r.nama, warna: colorOf(r), w: r.kotak.w, h: r.kotak.h })),
    notes,
  }
}
