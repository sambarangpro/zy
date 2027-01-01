// ==========================================================
// Logo / teks yang baru dipasang mendarat di baju: gambarnya melayang di atas kanvas lalu turun ke tempatnya,
// baru sesudah itu dicetak ke kain. Menggambar ulang kain tiap bingkai terlalu berat untuk HP & laptop lama.
// ==========================================================
import type { DesignLayer } from '@/lib/design'
import { layerCm, placeOf, polaTurn, type Model3DSpec, type Viewer3D } from '@/lib/model3d'
import { paintLayer, type LayerAssets } from './render'

/** Titik lapisan di layar (piksel kanvas) & arah sumbu kainnya di sana (piksel per cm). null = tidak menghadap layar. */
function spotOf(v: Viewer3D, model: Model3DSpec, layer: DesignLayer) {
  const box = v.renderer.domElement.getBoundingClientRect()
  const b = layerCm(model, layer)
  const at = (x: number, y: number) => {
    const hit = v.pick(box.left + x, box.top + y)
    return hit?.pola && placeOf(hit.pola)?.side === layer.side ? hit : null
  }
  const { width: W, height: H } = box
  for (const [sx, sy] of [[0.5, 0.45], [0.42, 0.45], [0.58, 0.45], [0.25, 0.45], [0.75, 0.45]] as const) {
    let x = W * sx
    let y = H * sy
    let hit = at(x, y)
    const d = W * 0.03
    const right = hit && at(x + d, y)
    const down = hit && at(x, y + d)
    if (!hit || !right || !down) continue
    // cm per piksel, lalu dibalik menjadi piksel per cm
    const [a, c, e, f] = [(right.xCm - hit.xCm) / d, (down.xCm - hit.xCm) / d, (right.yCm - hit.yCm) / d, (down.yCm - hit.yCm) / d]
    const det = a * f - c * e
    if (Math.abs(det) < 1e-6) continue
    const m = [f / det, -e / det, -c / det, a / det] as const
    for (let i = 0; i < 4 && hit; i++) {
      const [dx, dy] = [b.cx - hit.xCm, b.cy - hit.yCm]
      if (Math.hypot(dx, dy) < 0.6) return { x, y, m, width: b.w }
      x += m[0] * dx + m[2] * dy
      y += m[1] * dx + m[3] * dy
      hit = at(x, y)
    }
  }
  return null
}

/** Mulai mendarat di dalam `host` (kotak yang sama dengan kanvasnya). null = tempatnya tidak terlihat, langsung dicetak saja. */
export function land(host: HTMLElement, v: Viewer3D, model: Model3DSpec, layer: DesignLayer, assets: LayerAssets) {
  const spot = spotOf(v, model, layer)
  if (!spot) return null
  const k = Math.min(2, window.devicePixelRatio || 1) * Math.hypot(spot.m[0], spot.m[1])
  const { h } = layerCm(model, layer)
  const size = Math.ceil(Math.hypot(spot.width, h) * k) + 4
  const c = document.createElement('canvas')
  c.width = c.height = Math.min(1600, size)
  const g = c.getContext('2d')
  if (!g) return null
  const r = (k * c.width) / size
  g.translate(c.width / 2, c.height / 2)
  g.rotate((polaTurn(model, layer) * Math.PI) / 180)
  paintLayer(g, layer, spot.width * r, assets)
  const [a, b, d, e] = spot.m.map((n) => n / r)
  c.style.cssText = `position:absolute;left:${-c.width / 2}px;top:${-c.height / 2}px;max-width:none;transform:matrix(${a},${b},${d},${e},0,0)`
  const el = document.createElement('div')
  el.setAttribute('aria-hidden', 'true')
  el.style.cssText = `position:absolute;left:${spot.x}px;top:${spot.y}px;width:0;height:0;pointer-events:none;will-change:transform,opacity`
  el.append(c)
  host.append(el)
  const fall = el.animate(
    [
      { opacity: 0, transform: 'translateY(-26px) scale(1.5)' },
      { opacity: layer.opacity, offset: 0.45 },
      { opacity: layer.opacity, transform: 'none' },
    ],
    { duration: 460, easing: 'cubic-bezier(0.3, 0.7, 0.2, 1)', fill: 'forwards' },
  )
  return {
    /** Selesai turun (atau dipercepat lewat skip). */
    done: fall.finished.then(
      () => {},
      () => {},
    ),
    skip: () => fall.finish(),
    /** Sudah tercetak di kain: gambar melayangnya memudar. */
    leave: () => {
      el.animate([{ opacity: layer.opacity }, { opacity: 0 }], { duration: 140, fill: 'forwards' }).finished.then(
        () => el.remove(),
        () => el.remove(),
      )
    },
  }
}
