// ==========================================================
// Latar studio foto di belakang baju 3D: dinding dengan cahaya lembut dan lantai yang mengikuti arah pandang.
// Hanya hiasan di layar: bajunya tidak tersentuh, dan unduhan gambar / pesanan tetap berlatar polos.
// ==========================================================
import { useEffect, useRef, type CSSProperties } from 'react'
import type { Viewer3D } from '@/lib/model3d'
import { stageTone } from '@/lib/motion'
import { cn } from '@/lib/utils'

type Matrix = { elements: number[] }
/** Bagian three.js di dalam penampil yang dibaca di sini. */
type Inner = Viewer3D & {
  scene: { onAfterRender: (renderer: unknown, scene: unknown, camera: unknown) => void }
  camera: { matrixWorldInverse: Matrix; projectionMatrix: Matrix }
  model: { traverseVisible(fn: (o: { matrixWorld: Matrix; geometry?: { boundingBox: { min: { y: number } } | null; computeBoundingBox(): void } }) => void): void }
}

/** Letak lantai di layar: titik di bawah baju, tepi belakangnya (pecahan kanvas), panjang 1 meter (piksel) & kemiringan pandang. */
function floorOf(v: Inner) {
  const { position: c, matrixWorldInverse, projectionMatrix } = v.camera
  const t = v.controls.target
  let y = 0
  v.model.traverseVisible((o) => {
    const g = o.geometry
    if (!g) return
    if (!g.boundingBox) g.computeBoundingBox()
    y = Math.min(y, g.boundingBox!.min.y * o.matrixWorld.elements[5]! + o.matrixWorld.elements[13]!)
  })
  y -= 0.1
  const V = matrixWorldInverse.elements
  const P = projectionMatrix.elements
  const at = (x: number, z: number) => {
    const e = [0, 1, 2].map((i) => V[i]! * x + V[i + 4]! * y + V[i + 8]! * z + V[i + 12]!)
    const q = [0, 1, 3].map((i) => P[i]! * e[0]! + P[i + 4]! * e[1]! + P[i + 8]! * e[2]! + P[i + 12]!)
    return { x: (q[0]! / q[2]! + 1) / 2, y: (1 - q[1]! / q[2]!) / 2 }
  }
  const a = Math.atan2(c.x - t.x, c.z - t.z)
  const [s, k] = [Math.sin(a), Math.cos(a)]
  const mid = at(0, 0)
  return { ...mid, back: at(-s * 1.1, -k * 1.1).y, meter: Math.abs(at(k / 2, -s / 2).x - at(-k / 2, s / 2).x), above: (c.y - y) / (Math.hypot(c.x, c.y - y, c.z) || 1) }
}

/** Letak lantai sesudah tiap gambar; mengembalikan fungsi untuk berhenti. */
function watchFloor(viewer: Viewer3D, fn: (s: ReturnType<typeof floorOf>) => void) {
  const v = viewer as Inner
  const before = v.scene.onAfterRender
  v.scene.onAfterRender = (_renderer, _scene, camera) => {
    if (camera === v.camera) fn(floorOf(v))
  }
  v.requestRender()
  return () => {
    v.scene.onAfterRender = before
  }
}

export function Backdrop({ viewer, color, hidden }: { viewer: Viewer3D | null; color: string; hidden: boolean }) {
  const root = useRef<HTMLDivElement>(null)
  const floor = useRef<HTMLDivElement>(null)
  const pool = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!viewer || hidden) return
    return watchFloor(viewer, (s) => {
      if (!root.current || !floor.current || !pool.current) return
      const a = root.current.getBoundingClientRect()
      const b = viewer.renderer.domElement.getBoundingClientRect()
      const y = (n: number) => b.top - a.top + n * b.height
      const wide = (s.meter * b.width) / 100
      // Dilihat dari bawah lantai: lantainya menghilang
      const seen = Math.max(0, Math.min(1, (s.above - 0.02) / 0.1))
      floor.current.style.transform = `translateY(${y(s.back).toFixed(1)}px)`
      floor.current.style.opacity = pool.current.style.opacity = String(seen)
      pool.current.style.transform = `translate(${(b.left - a.left + s.x * b.width).toFixed(1)}px, ${y(s.y).toFixed(1)}px) scale(${wide.toFixed(3)}, ${(wide * Math.max(0.06, s.above)).toFixed(3)})`
    })
  }, [viewer, hidden])
  const tone = stageTone(color)
  return (
    <div
      ref={root}
      aria-hidden
      className={cn('stage-room pointer-events-none absolute inset-0 -z-10 overflow-hidden', hidden && 'opacity-0')}
      style={{ '--stage-glow': tone.glow, '--stage-wall': tone.wall, '--stage-floor': tone.floor } as CSSProperties}
    >
      <div className="stage-wall absolute inset-0" />
      <div ref={floor} className="stage-floor absolute inset-0 opacity-0" />
      <div ref={pool} className="stage-pool absolute top-0 left-0 opacity-0" />
    </div>
  )
}
