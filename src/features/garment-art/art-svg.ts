// ==========================================================
// Penggambar ilustrasi seragam → teks SVG.
// Satu sumber gambar untuk rak (via <img>) dan Studio (via canvas),
// jadi tampilan di layar sama persis dengan gambar unduhan.
// ==========================================================
import {
  type ArtView,
  type GarmentKind,
  SIDE,
  VB_H,
  VB_W,
  artFor,
  mix,
  sideShapes,
  silhouettePaths,
} from './art-data'

export type GarmentColors = {
  /** Badan utama */
  body: string
  /** Lengan (default = badan) */
  sleeves?: string
  /** Kerah, rib, kancing, tali, scotlite */
  trim?: string
}

export type ArtFace = ArtView | 'side'

export interface GarmentSvgOptions {
  kind: GarmentKind
  face: ArtFace
  colors: GarmentColors
  /** Gantungan kayu (rak) atau tanpa gantungan (studio). */
  hanger?: 'wood' | 'none'
  /** Ukuran piksel hasil (untuk canvas). Default mengikuti viewBox. */
  width?: number
  height?: number
}

let seq = 0

function defs(id: string) {
  return `<defs>
<linearGradient id="${id}v" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stop-color="black" stop-opacity="0.34"/><stop offset="0.16" stop-color="black" stop-opacity="0.1"/><stop offset="0.42" stop-color="white" stop-opacity="0.07"/><stop offset="0.58" stop-color="white" stop-opacity="0.04"/><stop offset="0.84" stop-color="black" stop-opacity="0.12"/><stop offset="1" stop-color="black" stop-opacity="0.38"/></linearGradient>
<linearGradient id="${id}d" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="white" stop-opacity="0.16"/><stop offset="0.22" stop-color="white" stop-opacity="0"/><stop offset="0.75" stop-color="black" stop-opacity="0.04"/><stop offset="1" stop-color="black" stop-opacity="0.2"/></linearGradient>
<linearGradient id="${id}s" gradientUnits="userSpaceOnUse" x1="80" x2="120" y1="0" y2="0"><stop offset="0" stop-color="white" stop-opacity="0.14"/><stop offset="0.28" stop-color="white" stop-opacity="0.04"/><stop offset="0.7" stop-color="black" stop-opacity="0.08"/><stop offset="0.95" stop-color="black" stop-opacity="0.3"/><stop offset="1" stop-color="black" stop-opacity="0.18"/></linearGradient>
<linearGradient id="${id}w" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#d9b48c"/><stop offset="0.45" stop-color="#8a4a22"/><stop offset="1" stop-color="#4e2a12"/></linearGradient>
<linearGradient id="${id}c" gradientUnits="userSpaceOnUse" x1="98.5" x2="101.7" y1="0" y2="0"><stop offset="0" stop-color="#c8c8c8"/><stop offset="0.35" stop-color="#ffffff"/><stop offset="0.78" stop-color="#5a5a5a"/><stop offset="1" stop-color="#bdbdbd"/></linearGradient>
<pattern id="${id}r" width="2.6" height="8" patternUnits="userSpaceOnUse"><rect width="1.1" height="8" fill="black" fill-opacity="0.2"/><rect x="1.3" width="0.7" height="8" fill="white" fill-opacity="0.08"/></pattern>
<pattern id="${id}k" width="5" height="4" patternUnits="userSpaceOnUse"><path d="M0,0 L2.5,4 L5,0" fill="none" stroke="black" stroke-opacity="0.09" stroke-width="0.7"/></pattern>
<filter id="${id}g" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="7"/><feColorMatrix type="saturate" values="0"/><feComponentTransfer><feFuncA type="table" tableValues="0 0.55"/></feComponentTransfer></filter>
<filter id="${id}f" x="-20%" y="-5%" width="140%" height="110%"><feGaussianBlur stdDeviation="2.4"/></filter>
<filter id="${id}t" x="-12%" y="-4%" width="124%" height="108%"><feTurbulence type="fractalNoise" baseFrequency="0.016 0.028" numOctaves="2" seed="3" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="2.6" xChannelSelector="R" yChannelSelector="G"/></filter>
</defs>`
}

const HOOK = 'M100,36 L100,-0.4 C100,-3.4 102.2,-4.2 103.9,-2.8 C104.9,-2 105.4,-1.2 105.6,-0.2'
const BAR = 'M38,57 Q70,38 100,36 Q130,38 162,57'
const BAR_HI = 'M40,54.5 Q71,35.5 100,33.5 Q129,35.5 160,54.5'

function hook(id: string) {
  return `<path d="${HOOK}" fill="none" stroke="black" stroke-opacity="0.28" stroke-width="3.4" stroke-linecap="round" transform="translate(0.9 1.1)"/>
<path d="${HOOK}" fill="none" stroke="url(#${id}c)" stroke-width="2.6" stroke-linecap="round"/>
<rect x="96" y="27" width="8" height="9" rx="2" fill="url(#${id}c)"/>`
}

function frontHanger(id: string) {
  return `<path d="${BAR}" fill="none" stroke="black" stroke-opacity="0.25" stroke-width="9.5" stroke-linecap="round" transform="translate(0.6 1.6)"/>
<path d="${BAR}" fill="none" stroke="url(#${id}w)" stroke-width="8.5" stroke-linecap="round"/>
<path d="${BAR_HI}" fill="none" stroke="white" stroke-opacity="0.3" stroke-width="1.1" stroke-linecap="round"/>${hook(id)}`
}

function sideHanger(id: string) {
  return `<path d="M97.8,35 L102.2,35 L104.5,50 L95.5,50 Z" fill="url(#${id}w)"/>${hook(id)}`
}

function flatFace(id: string, kind: GarmentKind, view: ArtView, c: Required<GarmentColors>) {
  const art = artFor(kind, view)
  const clip = `${id}cl`
  const knitted = kind === 'knit'
  const parts: string[] = []
  parts.push(`<clipPath id="${clip}">${silhouettePaths(art).map((d) => `<path d="${d}"/>`).join('')}</clipPath>`)
  if (art.hood) parts.push(`<path d="${art.hood}" fill="${c.body}"/><path d="${art.hood}" fill="black" fill-opacity="0.22"/>`)
  if (art.under) parts.push(`<path d="${art.under}" fill="${mix(c.body, -0.42)}"/>`)
  parts.push(`<path d="${art.body}" fill="${c.body}"/>`)
  for (const d of art.sleeves) parts.push(`<path d="${d}" fill="${c.sleeves}"/>`)
  parts.push(`<g clip-path="url(#${clip})">`)
  if (knitted) parts.push(`<rect width="${VB_W}" height="${VB_H}" fill="url(#${id}k)"/>`)
  for (const p of art.panels) parts.push(`<path d="${p.d}" fill="${mix(c.body, p.t)}"/>`)
  for (const d of art.ribs) parts.push(`<path d="${d}" fill="${c.trim}"/><path d="${d}" fill="url(#${id}r)"/>`)
  parts.push(`<g filter="url(#${id}f)" fill="none" stroke-linecap="round">`)
  for (const d of art.folds) parts.push(`<path d="${d}" stroke="black" stroke-opacity="0.22" stroke-width="4"/><path d="${d}" stroke="white" stroke-opacity="0.1" stroke-width="2" transform="translate(2.2 0)"/>`)
  for (const d of art.sleeves) parts.push(`<path d="${d}" stroke="black" stroke-opacity="0.2" stroke-width="3"/>`)
  parts.push(`</g>`)
  parts.push(`<rect width="${VB_W}" height="${VB_H}" fill="url(#${id}v)"/><rect width="${VB_W}" height="${VB_H}" fill="url(#${id}d)"/>`)
  parts.push(`<rect width="${VB_W}" height="${VB_H}" filter="url(#${id}g)" opacity="0.16" style="mix-blend-mode:multiply"/>`)
  parts.push(`</g><g fill="none" stroke-linecap="round" stroke-linejoin="round">`)
  for (const d of art.seams) parts.push(`<path d="${d}" stroke="black" stroke-opacity="0.22" stroke-width="0.8"/>`)
  for (const d of art.stitches) parts.push(`<path d="${d}" stroke="${mix(c.body, 0.35)}" stroke-opacity="0.5" stroke-width="0.6" stroke-dasharray="1.6 1.4"/>`)
  for (const d of art.cords ?? []) parts.push(`<path d="${d}" stroke="${c.trim}" stroke-width="1.8"/>`)
  parts.push(`</g>`)
  for (const d of art.cords ?? []) {
    const end = d.trim().split(' ').at(-1)?.split(',').map(Number) ?? [0, 0]
    parts.push(`<rect x="${(end[0] ?? 0) - 1.4}" y="${(end[1] ?? 0) - 1}" width="2.8" height="6" rx="1" fill="${mix(c.trim, -0.3)}"/>`)
  }
  for (const [x = 0, y = 0] of art.buttons ?? []) {
    parts.push(`<circle cx="${x}" cy="${y}" r="2.6" fill="${mix(c.trim, -0.15)}"/><circle cx="${x - 0.6}" cy="${y - 0.7}" r="0.9" fill="white" fill-opacity="0.45"/>`)
  }
  return parts.join('')
}

function sideFace(id: string, kind: GarmentKind, c: Required<GarmentColors>) {
  const { body, sleeve, hood, cuff, hem } = sideShapes(kind)
  const knitted = kind === 'knit'
  const soft = `url(#${id}f)`
  const p: string[] = []
  p.push(`<clipPath id="${id}sb"><path d="${body}"/></clipPath>`)
  if (sleeve) p.push(`<clipPath id="${id}ss"><path d="${sleeve}"/></clipPath>`)
  p.push(`<g filter="url(#${id}t)">`)
  if (hood) p.push(`<path d="${hood}" fill="${mix(c.body, -0.14)}"/><path d="${hood}" fill="none" stroke="black" stroke-opacity="0.2" stroke-width="1.2"/>`)
  p.push(`<path d="${body}" fill="${c.body}"/><g clip-path="url(#${id}sb)">`)
  if (knitted) p.push(`<rect width="${VB_W}" height="${VB_H}" fill="url(#${id}k)"/>`)
  p.push(`<g filter="${soft}" fill="none" stroke-linecap="round">
<path d="M90,${cuff + 10} C87,150 92,190 88,${hem - 4}" stroke="black" stroke-opacity="0.24" stroke-width="2.6"/>
<path d="M106,${cuff + 6} C109,140 104,186 108,${hem - 2}" stroke="black" stroke-opacity="0.17" stroke-width="2.2"/>
<path d="M99,${cuff + 30} C97,170 101,205 98,${hem - 2}" stroke="black" stroke-opacity="0.1" stroke-width="2"/>
<path d="M84,${cuff + 50} C86,160 85,200 86,${hem - 6}" stroke="white" stroke-opacity="0.2" stroke-width="1.4"/>
<path d="M84,${hem + 1} C92,${hem + 6} 108,${hem + 6} 116,${hem + 1}" stroke="black" stroke-opacity="0.32" stroke-width="6"/>
</g><rect width="${VB_W}" height="${VB_H}" fill="url(#${id}s)"/><rect width="${VB_W}" height="${VB_H}" fill="url(#${id}d)"/></g>`)
  if (SIDE[kind].sleeveless) {
    p.push(`<path d="M86,60 C92,66 108,66 114,60" fill="none" stroke="${c.trim}" stroke-width="2.2"/>`)
  }
  if (sleeve) {
    p.push(`<path d="${sleeve}" fill="${c.sleeves}"/><g clip-path="url(#${id}ss)">`)
    if (knitted) p.push(`<rect width="${VB_W}" height="${VB_H}" fill="url(#${id}k)"/>`)
    p.push(`<g filter="${soft}" fill="none" stroke-linecap="round">
<path d="M91,62 C88,78 90,${cuff - 14} 91,${cuff}" stroke="black" stroke-opacity="0.16" stroke-width="2.6"/>
<path d="M109,58 C112,76 110,${cuff - 14} 109,${cuff}" stroke="black" stroke-opacity="0.2" stroke-width="2.6"/>
<path d="M84,53 C92,49 108,49 116,53" stroke="black" stroke-opacity="0.24" stroke-width="3.6"/>
<path d="M81,${cuff - 2} C92,${cuff + 4} 108,${cuff + 5} 119,${cuff + 2}" stroke="black" stroke-opacity="0.34" stroke-width="3.2"/>
<path d="M85,60 C84,80 85,${cuff - 20} 85,${cuff - 4}" stroke="white" stroke-opacity="0.22" stroke-width="1.4"/>
</g><rect width="${VB_W}" height="${VB_H}" fill="url(#${id}s)"/><rect width="${VB_W}" height="${VB_H}" fill="url(#${id}d)"/></g>`)
  }
  p.push(`</g>`)
  p.push(`<ellipse cx="100" cy="46" rx="10" ry="3.2" fill="${c.trim}"/><ellipse cx="100" cy="46" rx="10" ry="3.2" fill="url(#${id}r)"/>`)
  return p.join('')
}

/** Teks SVG lengkap untuk satu tampak seragam. */
export function garmentSvg({ kind, face, colors, hanger = 'none', width, height }: GarmentSvgOptions) {
  const id = `ga${++seq}`
  const c: Required<GarmentColors> = {
    body: colors.body,
    sleeves: colors.sleeves ?? colors.body,
    trim: colors.trim ?? mix(colors.body, -0.12),
  }
  const size = width && height ? ` width="${width}" height="${height}"` : ''
  const hangerMarkup = hanger === 'wood' ? (face === 'side' ? sideHanger(id) : frontHanger(id)) : ''
  const body = face === 'side' ? sideFace(id, kind, c) : flatFace(id, kind, face, c)
  // Dengan gantungan, bidang gambar diperluas 8 unit ke atas agar kait tidak terpotong.
  const viewBox = hanger === 'wood' ? `0 -8 ${VB_W} ${VB_H + 8}` : `0 0 ${VB_W} ${VB_H}`
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}"${size} preserveAspectRatio="xMidYMin meet">${defs(id)}${hangerMarkup}${body}</svg>`
}

/** Siluet hitam pekat (untuk memotong logo agar tidak keluar dari kain). */
export function silhouetteSvg(kind: GarmentKind, view: ArtView, width?: number, height?: number) {
  const size = width && height ? ` width="${width}" height="${height}"` : ''
  const paths = silhouettePaths(artFor(kind, view)).map((d) => `<path d="${d}"/>`).join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${VB_W} ${VB_H}"${size} preserveAspectRatio="xMidYMin meet">${paths}</svg>`
}

export function svgDataUrl(svg: string) {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}
