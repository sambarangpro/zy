// ==========================================================
// BERANDA — logo, rak gantungan baju, lalu tombol Konsultasi. Tanpa header.
// ==========================================================
import { useEffect, useMemo, useState } from 'react'
import { ArrowRight, MessageCircle } from 'lucide-react'
import ClothingRailHero, { type GarmentKind as RailKind, type RailGarment } from '@/components/ui/product-rail-gallery'
import { hangingSleeve, modelVariant, type Model3DSpec, type Viewer3D } from '@/lib/model3d'
import { useApp } from '@/app/store'
import { navigate } from '@/app/router'
import { Button } from '@/components/ui/button'
import { ZyLogo } from '@/components/brand/ZyLogo'
import { waLink } from '@/app/Shell'
import { defaultColors, type Product } from '@/lib/catalog'
import { rupiah, rupiahShort } from '@/lib/format'
import { assetUrl, loadImage } from '@/lib/assets'
import { fitPhotoSet } from './fitPhotos'
import { garmentSvg, svgDataUrl } from '@/features/garment-art/art-svg'

const LABELS = { front: 'Depan', back: 'Belakang', close: 'Tutup', show: 'Tampilkan' }

/** Model yang sudah punya gambar bawaan di komponen rak. */
const BUILT_IN: RailKind[] = ['tee', 'knit', 'hoodie', 'shirt', 'jacket', 'coat']

/** Tinggi pandangan kotak baju 200:310 (m): satu skala untuk semua model, jadi gantungan & baju sama ukurannya di rak. */
const VIEW_M = 1.12
/** Tinggi kain kerah–kelim tiap model gantung (m, dari GLB-nya). */
const KAIN_M = { kaos: 0.766, raglan: 0.738, pdh: 0.78 }

/** Bingkai gantung: ujung kait di rel (4/310 dari atas), kain dengan skala bersama. Frame /putar360/ dirender dengan bingkai yang sama. */
export function railHangerFit(model: Model3DSpec) {
  const kain = model.viewer === 'pdh' ? KAIN_M.pdh : model.kaosModel === 'raglan' ? KAIN_M.raglan : KAIN_M.kaos
  return { top: 4 / 310, garmentHeight: kain / VIEW_M }
}

/**
 * Pegas ayunan baju di rak: rak memberi sudut putar & letak di rel, goyang.js menghitung kain yang tertinggal,
 * memuntir dan berayun (bahu ditahan gantungan). Ayunan seluruh gantungan di kait tetap dari rak (CSS), jadi di sini dikunci.
 */
function railSwing(v: Viewer3D) {
  const sw = v.swing
  const M = v.model
  if (!sw || !M) return undefined
  sw.manual = true
  sw.bolehSeret = false
  sw.K.gt = [80, 1]
  // Rak memutar & menggeser baju lebih cepat dari jari: pegas kain sedikit lebih kaku supaya puntiran & ayunan tetap wajar
  const K = sw.K as unknown as Record<string, [number, number]>
  for (const k of ['tau', 'sw', 'lag', 'fl'] as const) if (K[k]) K[k] = [K[k][0] * 1.35, Math.max(K[k][1], 0.16)]
  let th = 0, x = 0, raf = 0, last = 0, first = true
  const loop = (t: number) => {
    const dt = Math.min(0.05, Math.max(0.001, (t - last) / 1000))
    last = t
    sw.S.thT = th
    sw.S.XT = x
    const busy = sw.langkah(dt)
    M.position.x -= sw.S.X                 // rak sudah memindahkan kotaknya: baju tetap di tengah kotak
    raf = busy ? requestAnimationFrame(loop) : 0
  }
  return {
    pose(turnDeg: number, railX: number) {
      th = (-turnDeg * Math.PI) / 180
      x = railX * VIEW_M * 0.3
      if (first) { first = false; sw.putarLangsung(th); sw.S.X = sw.S.XT = x; sw.langkah(0.001); M.position.x -= sw.S.X; return }
      if (!raf) { last = performance.now(); raf = requestAnimationFrame(loop) }
    },
    stop() { cancelAnimationFrame(raf); raf = 0 },
  }
}

/**
 * 3D di rak hanya untuk komputer yang cukup kuat. HP, tablet & perangkat lemah memakai gambar putar 360 saja
 * (model 3D tetap ada di pop-up), supaya beranda ringan.
 */
function canRail3D() {
  const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } }
  if (matchMedia('(pointer: coarse)').matches || matchMedia('(hover: none)').matches) return false
  if ((nav.hardwareConcurrency ?? 8) < 6 || (nav.deviceMemory ?? 8) < 8 || nav.connection?.saveData) return false
  return true
}

/**
 * Model 3D yang tergantung di gantungan kayu ZY CLOTHES, selalu warna bawaan produk (putih polos).
 * Di rak: berputar & kainnya berayun mengikuti rak. Di pop-up: seret = gantungan berputar & kain berayun.
 * Studio tetap memakai mockup 3D biasa tanpa gantungan.
 */
function hanging3D(p: Product): RailGarment['viewer3d'] {
  const sleeve = hangingSleeve(p.model3d)
  if (!p.model3d || !sleeve) return undefined
  const model = modelVariant(p.model3d, sleeve)
  const hangerFit = railHangerFit(model)
  return async (el, place) => {
    const { applyColors, createViewer, turnTo } = await import('@/features/studio/render3d')
    // Di rak (hanya komputer): tanpa bayangan bayang-bayang 3D (bayangan dari CSS) & resolusi sedang, supaya tiga penampil tetap ringan
    const v = await createViewer(el, model, place === 'rail' ? { hanger: 'auto', hangerFit, quality: '2k', shadows: false } : { hanger: 'auto', hangerFit })
    applyColors(v, model, defaultColors(p))
    const rail = place === 'rail' ? railSwing(v) : undefined
    return {
      turn: (side) => turnTo(v, side === 'back' ? 'belakang' : 'depan'),
      pose: rail?.pose,
      dispose: () => { rail?.stop(); v.dispose() },
    }
  }
}

/** Ubah satu produk katalog menjadi baju di rak. */
async function toRailItem(p: Product, colors: Record<string, string>): Promise<RailGarment | null> {
  const base = { id: p.id, name: p.name, description: p.description, details: p.details, tag: rupiahShort(p.basePrice), viewer3d: hanging3D(p) }
  // Putaran 360° dari model 3D yang tergantung (gantungan ZY CLOTHES ikut terekam), putih polos bawaan produk
  if (p.model3d?.spin360) return { ...base, spin: assetUrl(p.model3d.spin360) }
  if (p.source.type === 'art' && !p.rackFront) {
    const kind = p.source.kind
    // Lengan beda warna (mis. raglan) tidak bisa digambar ilustrasi rak bawaan: pakai mesin ilustrasi
    const twoTone = !!colors.sleeves && colors.sleeves.toLowerCase() !== (colors.body ?? '').toLowerCase()
    if ((BUILT_IN as string[]).includes(kind) && !twoTone) {
      return { ...base, kind: kind as RailKind, color: colors.body, trim: colors.trim }
    }
    // Polo, rompi & kaos dua warna: digambar dengan mesin ilustrasi yang sama, lalu dipasang sebagai gambar.
    const c = { body: colors.body ?? '#222222', sleeves: colors.sleeves, trim: colors.trim }
    return {
      ...base,
      image: svgDataUrl(garmentSvg({ kind, face: 'front', colors: c })),
      backImage: svgDataUrl(garmentSvg({ kind, face: 'back', colors: c })),
      sideImage: svgDataUrl(garmentSvg({ kind, face: 'side', colors: c })),
      color: colors.body,
    }
  }
  // Foto asli dari Dasbor Admin (sudah termasuk gantungannya)
  const front = p.rackFront ?? (p.source.type === 'photo' ? p.source.mockup.frontImg : undefined)
  if (!front || !(await loadImage(front).then(() => true, () => false))) return null
  const [image, sideImage, backImage] = await fitPhotoSet([front, p.rackSide, p.rackBack])
  return { ...base, image, sideImage, backImage, hanger: p.rackFront ? 'none' : undefined }
}

export function RackPage() {
  const { catalog, design, ready, setLastProductId } = useApp()
  const [items, setItems] = useState<RailGarment[] | null>(null)
  const [rail3d] = useState(canRail3D)

  const colorKey = catalog.map((p) => JSON.stringify(design(p).colors)).join('|')
  useEffect(() => {
    if (!ready) return
    let alive = true
    Promise.all(catalog.map((p) => toRailItem(p, design(p).colors))).then((list) => {
      if (alive) setItems(list.filter((i): i is RailGarment => i !== null))
    })
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [catalog, ready, colorKey])

  const byId = useMemo(() => new Map(catalog.map((p) => [p.id, p])), [catalog])

  const open = (item: RailGarment) => {
    setLastProductId(item.id)
    navigate({ name: 'studio', productId: item.id })
  }

  const logo = (
    <h1>
      <ZyLogo className="flex-col gap-3" markClassName="size-10 sm:size-11" wordClassName="text-sm sm:text-base tracking-[0.42em] pl-[0.42em]" />
    </h1>
  )

  return (
    <div className="flex flex-1 flex-col">
      {items ? (
        <ClothingRailHero
          items={items}
          hanger="wood"
          live3d={rail3d}
          autoplay
          interval={2800}
          labels={LABELS}
          brand={logo}
          caption="Geser rak, sentuh baju untuk melihatnya."
          action={
            <a href={waLink()} target="_blank" rel="noreferrer">
              <Button size="lg">
                <MessageCircle /> Konsultasi
              </Button>
            </a>
          }
          detailAction={(item) => {
            const p = byId.get(item.id)
            return (
              <>
                <Button size="lg" onClick={() => open(item)} className="group">
                  {p && design(p).updatedAt > 0 ? 'Lanjutkan desain' : 'Desain seragam ini'}
                  <ArrowRight className="transition-transform duration-300 group-hover:translate-x-1" />
                </Button>
                {p && <span className="self-center text-xs text-muted-foreground">mulai {rupiah(p.basePrice)} / pcs</span>}
              </>
            )
          }}
        />
      ) : (
        <div className="flex h-[560px] justify-center pt-12" aria-hidden="true">
          {logo}
        </div>
      )}
    </div>
  )
}
