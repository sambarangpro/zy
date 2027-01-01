// ==========================================================
// Menghemat cetak ulang desain ke kain 3D: lembar desainnya besar (2048 piksel) dan mengirimnya utuh ke kartu grafis
// membuat HP tersendat di setiap langkah menggeser logo. Di sini hanya bagian yang berubah yang dikirim; hasil gambarnya sama.
// drawDesign3D() mencatat apa saja yang digambarnya lewat notePrint(); tanpa catatan, lembarnya dikirim utuh.
// ==========================================================

/** Satu hal yang tergambar di lembar desain: kotaknya (piksel: kiri, atas, kanan, bawah) dan semua yang menentukan rupanya. */
export interface Mark {
  box: [number, number, number, number]
  of: unknown[]
}
/** `base`: yang mempengaruhi seluruh lembar. Berubah satu saja = kirim utuh. */
interface Print {
  base: unknown[]
  marks: Mark[]
}

const prints = new WeakMap<object, Print>()
export const notePrint = (sheet: HTMLCanvasElement, base: unknown[], marks: Mark[]) => void prints.set(sheet, { base, marks })

const same = (a: unknown[], b: unknown[]) => a.length === b.length && a.every((v, i) => Object.is(v, b[i]))
const alike = (a: Mark, b: Mark) => same(a.of, b.of) && same(a.box, b.box)

/** Kotak yang berbeda di antara dua cetakan (null = tidak bisa dipastikan atau terlalu luas: kirim utuh). */
function changed(a: Print, b: Print, size: number) {
  if (a === b || !same(a.base, b.base)) return null
  const marks = [...a.marks.filter((m) => !b.marks.some((n) => alike(m, n))), ...b.marks.filter((m) => !a.marks.some((n) => alike(m, n)))]
  if (!marks.length) return null
  const edge = (n: number) => Math.max(0, Math.min(size, n))
  const x = edge(Math.floor(Math.min(...marks.map((m) => m.box[0]))))
  const y = edge(Math.floor(Math.min(...marks.map((m) => m.box[1]))))
  const w = edge(Math.ceil(Math.max(...marks.map((m) => m.box[2])))) - x
  const h = edge(Math.ceil(Math.max(...marks.map((m) => m.box[3])))) - y
  return w > 0 && h > 0 && w * h < size * size * 0.4 ? { x, y, w, h } : null
}

/** Pasang di satu penampil; mengembalikan fungsi untuk melepasnya. */
export function lightPrint({ renderer }: { renderer: object }) {
  const gl = (renderer as { getContext(): WebGL2RenderingContext }).getContext()
  const send = gl.texSubImage2D
  const piece = document.createElement('canvas')
  const ctx = piece.getContext('2d')!
  let last: { sheet: HTMLCanvasElement; texture: unknown; print: Print } | null = null
  const light = (...a: unknown[]) => {
    const sheet = a[6]
    const print = a.length === 7 && sheet instanceof HTMLCanvasElement ? prints.get(sheet) : undefined
    if (!print) return Reflect.apply(send, gl, a) as void
    const source = sheet as HTMLCanvasElement
    const texture = gl.getParameter(gl.TEXTURE_BINDING_2D) as unknown
    const known = last && last.sheet === source && last.texture === texture && !gl.getParameter(gl.UNPACK_FLIP_Y_WEBGL)
    const part = known ? changed(last!.print, print, source.width) : null
    // Cetakan yang sama dikirim lagi: ada yang menggambar tanpa catatan, jadi kiriman berikutnya juga utuh
    last = last?.print === print ? null : { sheet: source, texture, print }
    if (!part) return Reflect.apply(send, gl, a) as void
    if (piece.width !== part.w || piece.height !== part.h) {
      piece.width = part.w
      piece.height = part.h
    }
    ctx.globalCompositeOperation = 'copy'
    ctx.drawImage(source, -part.x, -part.y)
    Reflect.apply(send, gl, [a[0], a[1], part.x, part.y, a[4], a[5], piece])
  }
  gl.texSubImage2D = light as typeof gl.texSubImage2D
  return () => {
    gl.texSubImage2D = send
  }
}
