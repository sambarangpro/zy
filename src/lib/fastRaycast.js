// ==========================================================
// Mempercepat pencarian titik kain di bawah jari / kursor pada model 3D besar (rompi ±400 ribu segitiga).
// Segitiga dibagi per kelompok dengan kotak pembatas; hanya kelompok yang dilewati sinar yang diperiksa,
// memakai pemeriksaan three.js yang sama, jadi hasilnya tidak berubah. Cukup diimpor sekali.
// ==========================================================
import { Box3, Matrix4, Mesh, Ray, Vector3 } from 'three'

/** Kelipatan 3 titik (satu segitiga). */
const CHUNK = 256 * 3
const MIN_COUNT = 20000 * 3

/** geometri -> { position, version, index, boxes }; dihitung ulang bila bentuknya berubah */
const cache = new WeakMap()
const point = new Vector3()
const inverse = new Matrix4()
const local = new Ray()
const versionOf = (a) => ('data' in a ? a.data.version : a.version)

function chunksOf(g) {
  const position = g.attributes.position
  const index = g.index
  const old = cache.get(g)
  if (old && old.position === position && old.index === index && old.version === versionOf(position)) return old.boxes
  const total = index?.count ?? position.count
  const boxes = []
  for (let start = 0; start < total; start += CHUNK) {
    const box = new Box3()
    for (let i = start, end = Math.min(total, start + CHUNK); i < end; i++) box.expandByPoint(point.fromBufferAttribute(position, index ? index.getX(i) : i))
    boxes.push(box)
  }
  cache.set(g, { position, version: versionOf(position), index, boxes })
  return boxes
}

const original = Mesh.prototype.raycast
Mesh.prototype.raycast = function (raycaster, hits) {
  const g = this.geometry
  const count = g.index?.count ?? g.attributes.position?.count ?? 0
  if (count < MIN_COUNT || 'isSkinnedMesh' in this || this.morphTargetInfluences?.length) return original.call(this, raycaster, hits)
  const { start, count: length } = g.drawRange
  const end = Math.min(count, start + length)
  local.copy(raycaster.ray).applyMatrix4(inverse.copy(this.matrixWorld).invert())
  chunksOf(g).forEach((box, i) => {
    const from = Math.max(start, i * CHUNK)
    const to = Math.min(end, (i + 1) * CHUNK)
    if (from >= to || !local.intersectsBox(box)) return
    g.setDrawRange(from, to - from)
    original.call(this, raycaster, hits)
  })
  g.setDrawRange(start, length)
}
