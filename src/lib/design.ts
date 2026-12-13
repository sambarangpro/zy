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

export interface Design {
  productId: string
  colors: Record<string, string>
  layers: DesignLayer[]
  updatedAt: number
}

export const TEXT_FONTS: { family: string; label: string }[] = [
  { family: 'Montserrat', label: 'Montserrat' },
  { family: 'Inter', label: 'Inter' },
  { family: 'Oswald', label: 'Oswald' },
  { family: 'Bebas Neue', label: 'Bebas Neue' },
  { family: 'Anton', label: 'Anton' },
  { family: 'Playfair Display', label: 'Playfair' },
  { family: 'Great Vibes', label: 'Tulisan tangan' },
]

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
