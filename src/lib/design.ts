// ==========================================================
// Model desain pelanggan (warna kain + logo/teks) — disimpan otomatis.
// ==========================================================
import type { ViewSide } from '@/types'

export type Technique = 'sablon' | 'bordir'

interface LayerBase {
  id: string
  side: ViewSide
  /** Titik tengah, 0–1 relatif terhadap bidang gambar. */
  x: number
  y: number
  /** Lebar, 0–1 relatif terhadap lebar bidang gambar. */
  w: number
  rotation: number
  flipX: boolean
  opacity: number
  technique: Technique
  name: string
  hidden?: boolean
  locked?: boolean
}

export interface ImageLayer extends LayerBase {
  type: 'image'
  src: string
  /** Rasio tinggi/lebar gambar asli. */
  aspect: number
}

export interface TextLayer extends LayerBase {
  type: 'text'
  text: string
  font: string
  weight: 400 | 700
  color: string
  letterSpacing: number
}

export type DesignLayer = ImageLayer | TextLayer

/** Garis jahitan mendatar di badan (PDH 3D): sakelar + tinggi (cm turun dari bahu). */
export interface DesignSeam {
  on: boolean
  heightCm: number
}

export interface Design {
  productId: string
  colors: Record<string, string>
  layers: DesignLayer[]
  /** Hanya model 3D yang punya garis jahitan badan; warna bagian atas ada di colors.yoke_depan / yoke_belakang. */
  seams?: Partial<Record<'depan' | 'belakang', DesignSeam>>
  updatedAt: number
}

/** Pilihan font untuk tulisan di baju — semuanya sans-serif. */
export const TEXT_FONTS: { family: string; label: string }[] = [
  { family: 'Montserrat', label: 'Montserrat' },
  { family: 'Outfit', label: 'Outfit' },
  { family: 'Inter', label: 'Inter' },
  { family: 'Plus Jakarta Sans', label: 'Plus Jakarta' },
  { family: 'Oswald', label: 'Oswald' },
  { family: 'Bebas Neue', label: 'Bebas Neue' },
  { family: 'Anton', label: 'Anton' },
]

/** Desain lama yang memakai font yang sudah tidak tersedia → Montserrat. */
export function withKnownFonts(design: Design): Design {
  if (!design.layers.some((l) => l.type === 'text' && !TEXT_FONTS.some((f) => f.family === l.font))) return design
  return {
    ...design,
    layers: design.layers.map((l) => (l.type === 'text' && !TEXT_FONTS.some((f) => f.family === l.font) ? { ...l, font: 'Montserrat' } : l)),
  }
}

/** Rasio tinggi/lebar teks, diukur dengan canvas (dipakai untuk kotak seleksi). */
const measureCanvas = typeof document !== 'undefined' ? document.createElement('canvas').getContext('2d') : null
export function textAspect(layer: Pick<TextLayer, 'text' | 'font' | 'weight' | 'letterSpacing'>) {
  if (!measureCanvas) return 0.3
  measureCanvas.font = `${layer.weight} 100px "${layer.font}"`
  const lines = layer.text.split('\n')
  const width = Math.max(
    ...lines.map((l) => measureCanvas.measureText(l).width + Math.max(0, l.length - 1) * layer.letterSpacing * 100),
    1,
  )
  return (lines.length * 118) / width
}

export function layerAspect(layer: DesignLayer) {
  return layer.type === 'image' ? layer.aspect : textAspect(layer)
}
