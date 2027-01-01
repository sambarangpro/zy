import { Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { ArrowLeft, ArrowRight, createLucideIcon, Download, IdCardLanyard, Palette, RectangleHorizontal, Redo2, Ruler, Scissors, Shapes, Shirt, Spline, Undo2, X, Grid2x2Check, Info, Image as ImageIcon } from 'lucide-react'
import type { PrintZone, ViewSide } from '@/types'
import { lazyPart } from '@/app/lazyPart'
import { useApp } from '@/app/store'
import { navigate } from '@/app/router'
import { Button } from '@/components/ui/button'
import { Glide } from '@/components/ui/glide'
import { CATEGORY_LABEL, productFor, sideName, type Product } from '@/lib/catalog'
import { finishFamily, isBrand, isEmbroidery, isPiece, isPita, layerAspect, teamWidthCm, techniqueLabel, type Design, type DesignBis, type DesignHoodie, type DesignJaket, type DesignLanyard, type DesignLayer, type DesignPolo, type DesignReflective, type DesignSeam, type DesignSweater, type ReflectiveLayer, type Finish, type ImageLayer, type LanyardArt, type ImageBlend, type TextLayer } from '@/lib/design'
import { designFabric, fabricColors, fabricsFor, garmentExtras, garmentPrice, layerPrice, pocketCostPerPcs, printCostPerPcs, trimCostPerPcs, zoneAt } from '@/lib/pricing'
import { fromCenter, isArm, mirrored, newPocketKind, pocketGroup, pocketKind, pocketName, pocketPlace, pocketSide, pocketsOf, recolorStrips, slitPocket, wideChoice } from '@/lib/pockets'
import { readImageFile } from '@/lib/assets'
import { luminance } from '@/features/garment-art/art-data'
import { activeSeams, bisOf, drawSideOf, jerseyNeck, modelVariant, POLA_SIDE, polaAspect, polaWidth, REFLECTIVE_OPTIONS, reflectiveOf, reflectiveStackCm, remapLayers, seamInfo, SEAM_LABEL, SEAM_SIDE_VIEW, SEAM_SIDES, seamPart, SLEEVE_INFO, SLEEVE_LABEL, SLEEVE_SHORT, sleevesOf, slotColors, YOKE_KEY, type ItemId, type PocketPatch, type SeamSide, type SleeveId, type View3D, type Viewer3D } from '@/lib/model3d'
import { fitFields, fitWarning } from '@/lib/fit'
import { brandLast, inkOn, jerseyOf, patchLayer, shownLayers, TEAM, teamY, type TeamSpot } from '@/lib/jersey'
import { besideZip, hoodieOf, zippedLayers } from '@/lib/hoodie'
import { sweaterOf } from '@/lib/sweater'
import { addToStrap, fullArt, lanyardDrop, lanyardOf, lanyardSpot } from '@/lib/lanyard'
import { jaketOf, withJaket } from '@/lib/jaket'
import { poloOf } from '@/lib/polo'
import { shirtInfo } from '@/lib/shirt'
import { tapeName } from '@/lib/vest'
import { rupiah, uid, clamp } from '@/lib/format'
import { cn, lowerFirst } from '@/lib/utils'
import { useHistory } from './useHistory'
import { Backdrop } from './Backdrop'
import { Stage } from './Stage'
import { AddPanel, BisPanel, ColorPanel, LayerProps, LayersPanel, SeamPanel, type SeamControl } from './panels'
import { CutBar, CutPanel } from './CutPanel'
import { FitPanel } from './FitPanel'
import { JerseyPanel, MotifPanel } from './JerseyPanel'
import { HoodiePanel } from './HoodiePanel'
import { SweaterPanel } from './SweaterPanel'
import { ArtPanel, LanyardPanel } from './LanyardPanel'
import { JaketPanel } from './JaketPanel'
import { PoloPanel } from './PoloPanel'
import { useJersey } from './useJersey'
import { useCuts } from './useCuts'
import { PitaPanel } from './PitaPanel'
import { PocketPanel, type PocketSideChoice } from './PocketPanel'
import { carryLogos, samePockets, startPocket, type PocketStart } from './pocketOps'
import { snapshotModel } from './shirtOps'
import { ShirtPanel } from './ShirtPanel'
import { useShirt } from './useShirt'
import { TapePanel, VestPanel } from './VestPanel'
import { useVest } from './useVest'
import { exportDesignSheet } from './exportSheet'
import { LightControl, useLight } from './LightControl'

// Kanvas 3D (three.js) hanya dimuat untuk produk yang punya model 3D.
const Stage3D = lazyPart(() => import('./Stage3D').then((m) => m.Stage3D), { what: 'Baju 3D ini' })

/** Menu per topik: Model pada produk yang bentuknya bisa dipilih, Motif pada jersey, Pita pada PDH dan rompi, Potong pada rompi, PDH & kemeja, Bis kain pada kemeja, Saku pada semuanya & jas, Bis pada jas. */
type Tool = 'model' | 'warna' | 'motif' | 'potong' | 'pita' | 'saku' | 'bis' | 'desain' | 'ukuran'

const PocketIcon = createLucideIcon('saku', [
  ['path', { d: 'M5 4h14v11l-7 5-7-5z', key: 'badan' }],
  ['path', { d: 'M5 9h14', key: 'mulut' }],
])

const ALL_TOOLS: { key: Tool; label: string; icon: typeof Palette }[] = [
  { key: 'model', label: 'Model', icon: Shirt },
  { key: 'warna', label: 'Warna', icon: Palette },
  { key: 'motif', label: 'Motif', icon: ImageIcon },
  { key: 'potong', label: 'Potong', icon: Scissors },
  { key: 'pita', label: 'Pita', icon: RectangleHorizontal },
  { key: 'saku', label: 'Saku', icon: PocketIcon },
  { key: 'bis', label: 'Bis', icon: Spline },
  { key: 'desain', label: 'Desain', icon: Shapes },
  { key: 'ukuran', label: 'Ukuran', icon: Ruler },
]

const FLAG_SVG = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 200" width="300" height="200"><rect width="300" height="100" fill="#d4111e"/><rect y="100" width="300" height="100" fill="#ffffff"/><rect x="2" y="2" width="296" height="196" fill="none" stroke="#bdbdbd" stroke-width="4"/></svg>',
)}`

const loadFont = (font: string, weight = 400) => document.fonts.load(`${weight} 100px "${font}"`).catch(() => null)

export function StudioPage({ productId, person }: { productId?: string; person?: string }) {
  const { product: find, catalog, design, ready, designsReady, setLastProductId } = useApp()
  // Produk etalase saja belum punya kanvas: buka produk pertama yang bisa didesain
  const found = find(productId)
  const product = found && !found.showcaseOnly ? found : ready ? catalog.find((p) => !p.showcaseOnly) : undefined

  useEffect(() => {
    if (product) setLastProductId(product.id)
  }, [product, setLastProductId])

  // Studio memegang salinan desainnya sendiri, jadi baru dibuka setelah desain tersimpan terbaca
  if (!product || !designsReady) return <div className="grid flex-1 place-items-center text-sm text-muted-foreground">Memuat Studio…</div>
  return <Studio key={product.id} product={product} initial={design(product)} startPerson={product.model3d && !product.model3d.jersey ? person : undefined} />
}

function Studio({ product: baseProduct, initial, startPerson }: { product: Product; initial: Design; startPerson?: string }) {
  const { saveDesign, order, setOrder } = useApp()
  const history = useHistory<Design>(initial)
  const d = history.present
  // Kaos & PDH: model, titik cetak & harga mengikuti lengan yang dipilih di kanvas; jas, rompi & PDH: titik cetak mengikuti sakunya
  const product = productFor(baseProduct, d)
  const sleeves = sleevesOf(baseProduct.model3d)
  const [view, setView] = useState<{ side: ViewSide; turn: number; closeUp?: View3D }>({ side: product.sides[0] ?? 'front', turn: 0 })
  const side = view.side
  /** Hadapkan bajunya ke satu sisi. `again` (tombol sisi): diputar lagi walau sisinya sama, sebab bajunya bisa sudah diputar tangan. */
  const setSide = useCallback((to: ViewSide, again = false) => setView((v) => (v.side === to && !v.closeUp && !again ? v : { side: to, turn: v.turn + 1 })), [])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [tool, setTool] = useState<Tool>(startPerson ? 'ukuran' : 'desain')
  // Menu Garis → Warna: bagian di atas garis langsung terpilih
  const [colorPick, setColorPick] = useState<string | undefined>()
  const [sheet, setSheet] = useState<Tool | 'ubah' | null>(startPerson ? 'ukuran' : null) // lembar bawah (HP)
  // Menu Ukuran: orang di daftar nama pesanan; bajunya dibentuk mengikuti orang ini hanya selama menunya terbuka
  const people = order.names
  const [personId, setPersonId] = useState(startPerson)
  const person = people.find((r) => r.id === personId) ?? people[0]
  const addPerson = () => {
    const id = uid('nm')
    setOrder((o) => ({ ...o, useNames: true, names: [...o.names, { id, name: '', size: 'Custom', note: '' }] }))
    setPersonId(id)
  }
  const [showZones, setShowZones] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)
  // PDH 3D (model dengan efek teknik): teknik gambar berikutnya = yang terakhir dipilih; letak gambar baru
  const effects = !!product.model3d?.effects
  const [lastFinish, setLastFinish] = useState<Finish | undefined>('bordir')
  const [placeAt, setPlaceAt] = useState('')

  // Simpan otomatis
  const first = useRef(true)
  useEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    saveDesign({ ...d, updatedAt: Date.now() })
  }, [d, saveDesign])

  /** Lapisan yang ikut dibuat; jersey: tanpa yang ada di baju / celana yang tidak dipesan. */
  const layers = useMemo(() => shownLayers(product.model3d, d), [product.model3d, d])
  /** Yang digambar di 3D: desain jadi lanyard (paling bawah), lalu lapisannya. */
  const drawn = useMemo(() => [...fullArt(product.model3d, { lanyard: d.lanyard }), ...layers], [product.model3d, d.lanyard, layers])
  const selected = layers.find((l) => l.id === selectedId) ?? null
  /** Sisi tempat gambar baru dipasang: rompi tidak punya kain samping, jadi dari tampak kiri/kanan masuk ke depan. */
  const drawSide = drawSideOf(product.model3d, side)
  const sideZones = product.printZones.filter((z) => z.side === drawSide)
  /** Rasio tinggi/lebar bidang gambar satu sisi (pola 3D, ilustrasi, atau foto). */
  const boxAspect = (at: PrintZone) => (product.model3d ? polaAspect(product.model3d, at) : product.source.type === 'art' ? 310 / 200 : 1.34)

  // ---------- Operasi lapisan ----------
  const setLayers = useCallback(
    (fn: (layers: DesignLayer[]) => DesignLayer[], live = false) => {
      const apply = (prev: Design) => ({ ...prev, layers: fn(prev.layers) })
      if (live) history.preview(apply)
      else history.update(apply)
    },
    [history],
  )
  const patch = useCallback(
    (id: string, p: Partial<DesignLayer>, live = false) => {
      const run = () => setLayers((ls) => patchLayer(baseProduct.model3d, ls, id, p), live)
      // Nama & nomor pemain diukur dengan hurufnya, jadi huruf barunya dimuat dulu
      const { font, weight } = p as Partial<TextLayer>
      if ((font || weight) && baseProduct.model3d?.jersey) void loadFont(font ?? (history.present.layers.find((l) => l.id === id) as TextLayer).font, weight).then(run)
      else run()
    },
    [setLayers, history, baseProduct.model3d],
  )

  const defaultTechnique = product.model3d?.jersey || product.model3d?.lanyard ? 'printing' : ['kaos', 'hoodie'].includes(product.category) ? 'sablon' : 'bordir'
  const bodyColor = d.colors.body ?? d.colors.base ?? '#ffffff'
  /** Warna bahan di sisi ini (kartu lanyard bukan kain talinya). */
  const ground = product.model3d?.lanyard && (drawSide === 'left' || drawSide === 'right') ? (d.colors.card ?? '#ffffff') : bodyColor
  const contrast = luminance(ground) > 0.45 ? '#0a0a0c' : '#ffffff'

  /** Lebar terbesar (0–1) agar logo muat di kotak titik cetak. */
  const fitInZone = (zone: PrintZone, aspect: number, maxW = 1) =>
    clamp(Math.min(maxW, (zone.width / 100) * 0.92, ((zone.height / 100) * boxAspect(zone) * 0.92) / aspect), 0.03, 1)
  /** Titik cetak yang dipilih di "Letak" (PDH), atau titik bawaan yang cocok di sisi ini. */
  const chosenZone = effects ? product.printZones.find((z) => z.id === placeAt) : undefined
  const findZone = (re: RegExp) => chosenZone ?? sideZones.find((z) => re.test(z.name))

  /** Warna bordir gambar (PDH): dipisah per warna, lebar dalam cm menentukan tusukan bawaannya. */
  const analyzeFor = async (l: ImageLayer) => {
    const model = product.model3d
    if (!model) return undefined
    const colors = await (await import('./render3d')).analyzeStitchColors(l.src, l.w * polaWidth(model, l.side), l.blend)
    return colors.length ? colors : undefined
  }

  const addLayer = async (raw: DesignLayer) => {
    let layer = raw
    if (effects) {
      // Teknik terakhir yang dipilih; gambar bordir langsung dipisah per warnanya
      layer = lastFinish ? { ...layer, finish: lastFinish, technique: finishFamily(lastFinish) } : { ...layer, finish: undefined }
      if (chosenZone && layer.side !== chosenZone.side) layer = { ...layer, side: chosenZone.side }
      if (layer.type === 'image' && isEmbroidery(layer.finish)) layer = { ...layer, stitchColors: await analyzeFor(layer) }
      if (layer.side !== side) setSide(layer.side)
    }
    setLayers((ls) => brandLast(product.model3d?.lanyard ? addToStrap(product.model3d, ls, layer) : [...ls, layer]))
    setSelectedId(layer.id)
    setSheet(null)
  }

  /** Ganti lengan: lapisan tetap di tempatnya dalam cm (jarak dari leher / bahu), lalu dijaga di dalam pola. PDH: sakunya ikut disesuaikan penampil. */
  const setSleeve = (s: SleeveId) => {
    const base = baseProduct.model3d
    if (!base || s === product.sleeve) return
    if (base.shirt) return shirt.setSleeve(s)
    history.update((prev) => ({ ...prev, sleeve: s, layers: remapLayers(modelVariant(base, prev.sleeve), modelVariant(base, s), prev.layers) }))
  }

  /** Ganti teknik lapisan (PDH); pilihan ini juga dipakai gambar berikutnya. */
  const setFinish = async (l: DesignLayer, f?: Finish) => {
    setLastFinish(f)
    if (!f) return patch(l.id, { finish: undefined })
    const colors = l.type === 'image' && isEmbroidery(f) && !l.stitchColors?.length ? await analyzeFor(l) : l.stitchColors
    patch(l.id, { finish: f, technique: finishFamily(f), stitchColors: colors })
  }

  /** Celana jersey saja: tiap kaki celana punya pola sendiri di sisi depan & belakang. */
  const shortsOnly = jerseyOf(product.model3d, d.jersey)?.tampil === 'celana'
  const baseLayer = (name: string): Omit<DesignLayer, 'type'> & { name: string } => ({
    id: uid('ly'),
    ...(shortsOnly ? { side: side === 'back' ? 'back' : 'front', pola: `celana_${side === 'back' ? 'belakang' : 'depan'}_${side === 'left' ? 'kiri' : 'kanan'}` } : { side: drawSide }),
    x: 0.5,
    y: shortsOnly ? 0.55 : 0.32,
    w: 0.22,
    rotation: 0,
    flipX: false,
    opacity: 1,
    technique: defaultTechnique,
    name,
  })

  const onUpload = async (files: File[]) => {
    setBusy('Memasang logo…')
    try {
      for (const [i, file] of files.entries()) {
        const img = await readImageFile(file)
        const aspect = img.height / img.width
        const zone = findZone(/dada kiri|dada|^saku kiri|depan|punggung|tengkuk/i)
        const layer: ImageLayer = {
          ...baseLayer(file.name.replace(/\.[^.]+$/, '')),
          type: 'image',
          src: img.src,
          aspect,
          ...(product.model3d?.lanyard ? lanyardSpot(product.model3d, drawSide, aspect) : zone && i === 0 ? { side: zone.side, pola: zone.pola, x: zone.x / 100, y: zone.y / 100, w: fitInZone(zone, aspect, 0.3), rotation: zone.rotationZ ?? 0 } : { y: (shortsOnly ? 0.55 : 0.32) + i * 0.04 }),
        }
        await addLayer(layer)
      }
    } finally {
      setBusy(null)
    }
  }

  const textLayer = (text: string, extra: Partial<TextLayer> = {}): TextLayer => ({
    ...baseLayer('Teks'),
    type: 'text',
    text,
    font: 'Montserrat',
    weight: 700,
    color: contrast,
    letterSpacing: 0.04,
    ...extra,
  })

  const onText = () => {
    // Baju berkancing / beritsleting di depan: bukan di tengah dada, tetapi di titik cetak pertama yang masih kosong
    const opening = side === 'front' && product.model3d?.slots.some((s) => s.key === 'buttons' || s.key === 'zipper')
    const zone = chosenZone ?? (opening ? sideZones.find((z) => !d.layers.some((l) => l.side === side && zoneAt(l, sideZones)?.id === z.id)) : undefined)
    const t = textLayer('TEKS ANDA', { w: 0.34, ...(!shortsOnly && { y: 0.3 }) })
    if (product.model3d?.lanyard) return void addLayer({ ...t, ...lanyardSpot(product.model3d, drawSide, layerAspect(t)) })
    addLayer(zone ? { ...t, x: zone.x / 100, y: zone.y / 100, w: fitInZone(zone, layerAspect(t), 0.34), rotation: zone.rotationZ ?? 0 } : t)
  }
  const onName = () => {
    const zone = findZone(/dada kanan/i) ?? findZone(/atas saku kanan/i) ?? findZone(/dada/i)
    addLayer(textLayer('NAMA LENGKAP', { technique: 'bordir', w: zone ? Math.min(0.2, (zone.width / 100) * 0.9) : 0.2, x: zone ? zone.x / 100 : 0.62, y: zone ? zone.y / 100 : 0.3, rotation: zone?.rotationZ ?? 0, letterSpacing: 0.06 }))
  }
  const onFlag = () => {
    // Lengan kanan di sisi ini; pada model 3D lengan punya sisi sendiri → pindah ke sana.
    const zone = findZone(/lengan kanan/i) ?? findZone(/lengan/i) ?? (product.model3d ? product.printZones.find((z) => /lengan kanan/i.test(z.name)) : undefined)
    const to = zone?.side ?? drawSide
    if (to !== side) setSide(to)
    addLayer({
      ...baseLayer('Bendera Merah Putih'),
      side: to,
      type: 'image',
      src: FLAG_SVG,
      aspect: 2 / 3,
      technique: 'bordir',
      w: zone && product.model3d ? fitInZone(zone, 2 / 3, 0.2) : 0.1,
      x: zone ? zone.x / 100 : 0.36,
      y: zone ? zone.y / 100 : 0.24,
      rotation: zone?.rotationZ ?? 0,
    })
  }

  /** Jersey: nama / nomor pemain di tempatnya; yang sudah terpasang langsung dipilih. */
  const onTeam = async (spot: TeamSpot) => {
    const base = product.model3d
    const j = jerseyOf(base, d.jersey)
    const { zone: id, name, team } = TEAM[spot]
    const zone = product.printZones.find((z) => z.id === id)
    const placed = layers.find((l) => l.type === 'text' && l.team && l.name === name)
    if (placed) {
      selectLayer(placed)
      return setSheet(null)
    }
    if (!base || !j || !zone) return
    // Pemain memakai satu huruf & nomor yang sama di seluruh jerseynya
    const twin = d.layers.find((l): l is TextLayer => l.type === 'text' && !!l.team)
    const number = d.layers.find((l): l is TextLayer => l.type === 'text' && l.team?.kind === 'nomor')
    const { font, weight } = twin ?? { font: 'Anton', weight: 400 }
    await loadFont(font, weight)
    const at = { side: zone.side, pola: zone.pola }
    const l = textLayer(team.kind === 'nomor' ? (number?.text ?? '10') : 'NAMA PEMAIN', { ...at, name, font, weight, team, letterSpacing: 0.02, color: inkOn(base, d, at), x: zone.x / 100, y: teamY(base, j, zone) })
    if (zone.side !== side) setSide(zone.side)
    void addLayer({ ...l, w: teamWidthCm(l) / polaWidth(base, l) })
  }

  /** PDH: potongan pita reflektif atau bis kain di sisi yang tampil (mendatar; 12 cm di lengan, 15 cm di badan). */
  const onPita = (cloth = false) => {
    const model = product.model3d
    if (!model || d.layers.filter((l) => isPiece(l, cloth)).length >= REFLECTIVE_OPTIONS.maxPieces) return
    // Sisi yang sedang tampil di kanvas, di titik cetak pertamanya
    const zone = sideZones[0]
    const to = side
    const lengthCm = to === 'left' || to === 'right' ? 12 : 15
    const layer: ReflectiveLayer = {
      ...baseLayer(cloth ? 'Bis kain' : 'Pita reflektif'),
      side: to,
      type: 'pita',
      ...(cloth ? { cloth } : {}),
      orient: 'mendatar',
      lengthCm,
      stackCm: cloth ? shirt.shirt!.bis.widthCm : reflectiveStackCm(d.reflective),
      w: lengthCm / polaWidth(model, to),
      x: zone ? zone.x / 100 : 0.5,
      y: zone ? zone.y / 100 : 0.5,
    }
    if (to !== side) setSide(to)
    setLayers((ls) => [...ls, layer])
    setSelectedId(layer.id)
    setSheet(null)
  }

  /** Lanyard: pindah ke tengah tali atau kartu lain. */
  const onSide = (to: ViewSide) => {
    const model = product.model3d
    if (!selected || !model || to === selected.side) return
    setSide(to)
    const moved = { ...selected, side: to, x: 0.5, y: 0.5, ...lanyardDrop(model, selected, to) }
    setLayers((ls) => addToStrap(model, ls.filter((l) => l.id !== selected.id), moved))
  }

  const onPlace = (zone: PrintZone) => {
    if (!selected) return
    if (zone.side !== side) setSide(zone.side)
    // Pita tetap sepanjang aslinya (cm)
    if (selected.type === 'pita' && product.model3d)
      return patch(selected.id, { side: zone.side, x: zone.x / 100, y: zone.y / 100, w: selected.lengthCm / polaWidth(product.model3d, zone.side) })
    // Titik di atas saku bisa sedikit miring: logo yang masih lurus terhadap titik lamanya ikut lurus di titik baru
    const tilt = zoneAt(selected, product.printZones)?.rotationZ ?? 0
    const rotation = Math.abs(selected.rotation - tilt) <= 1 ? (zone.rotationZ ?? 0) : selected.rotation
    // Lebar sekarang dalam satuan pola tujuan (pola celana & lengan lebih sempit dari badan)
    const width = product.model3d ? (selected.w * polaWidth(product.model3d, selected)) / polaWidth(product.model3d, zone) : selected.w
    patch(selected.id, { side: zone.side, pola: zone.pola, x: zone.x / 100, y: zone.y / 100, w: fitInZone(zone, layerAspect(selected), width), rotation })
  }

  const remove = useCallback((id: string) => {
    // Logo ZY di jersey tidak bisa dihapus
    if (history.present.layers.some((l) => l.id === id && isBrand(l))) return
    setLayers((ls) => ls.filter((l) => l.id !== id))
    setSelectedId((s) => (s === id ? null : s))
  }, [setLayers, history])

  const duplicate = useCallback(
    (id: string) => {
      const src = d.layers.find((l) => l.id === id)
      if (!src || isBrand(src)) return
      const on = baseProduct.model3d
      const copy = { ...src, id: uid('ly'), x: Math.min(1, src.x + 0.04), ...(!on?.lanyard && { y: Math.min(1, src.y + 0.04) }) }
      setLayers((ls) => brandLast(on?.lanyard ? addToStrap(on, ls, copy) : [...ls, copy]))
      setSelectedId(copy.id)
    },
    [d.layers, setLayers, baseProduct.model3d],
  )

  const move = (id: string, dir: 1 | -1) =>
    setLayers((ls) => {
      const i = ls.findIndex((l) => l.id === id)
      const j = i + dir
      if (i < 0 || j < 0 || j >= ls.length) return ls
      const next = [...ls]
      ;[next[i], next[j]] = [next[j]!, next[i]!]
      return brandLast(next)
    })

  /** Campuran latar gambar (multiply = putih hilang, screen = hitam hilang); gambar asli tetap utuh. */
  const setBlend = async (blend?: ImageBlend) => {
    if (!selected || selected.type !== 'image' || selected.blend === blend) return
    const next = { ...selected, blend }
    // Warna bordir dihitung ulang dari gambar yang sudah meresap
    const stitchColors = effects && selected.stitchColors?.length ? await analyzeFor(next) : selected.stitchColors
    patch(selected.id, { blend, stitchColors })
  }

  // ---------- Warna ----------
  /** Warna bagian diganti; strip di tengah saku yang sewarna dengan sakunya ikut. */
  const recolor = (prev: Design, colors: Design['colors']): Design => {
    const next = { ...prev, colors }
    const pocketOf = (x: Design) => (model ? (slotColors(model, x).pocket ?? '') : '')
    return { ...next, pockets: recolorStrips(prev.pockets, pocketOf(prev), pocketOf(next)) }
  }
  const setColor = (key: string, hex: string, live = false) => {
    const seam = seamsOn.find((g) => g.colorKey === key)
    const freed = seam ? cuts.uncover(seam.side) : {}
    const apply = (prev: Design) => recolor({ ...prev, ...freed }, { ...prev.colors, [key]: hex })
    if (live) history.preview(apply)
    else history.update(apply)
  }
  /** Hapus warna sendiri → bagian itu kembali mengikuti warna badan. */
  const followBody = (key: string) =>
    history.update((prev) => recolor(prev, Object.fromEntries(Object.entries(prev.colors).filter(([k]) => k !== key))))

  // ---------- Garis jahitan badan (PDH 3D) ----------
  const model = product.model3d
  const seams: SeamControl[] = model
    ? SEAM_SIDES.flatMap((s) => {
        const info = seamInfo(model, s)
        if (!info) return []
        const cur = d.seams?.[s]
        return [
          {
            side: s,
            label: SEAM_LABEL[s],
            part: seamPart(info, s),
            fixed: !!info.tetap,
            on: info.tetap || (cur?.on ?? info.aktif_bawaan),
            heightCm: cur?.heightCm ?? info.turun_cm.bawaan,
            min: info.turun_cm.min,
            max: info.turun_cm.maks,
            colorKey: YOKE_KEY[s],
          },
        ]
      })
    : []
  const setSeam = (s: SeamSide, p: Partial<DesignSeam>, live = false) => {
    const g = seams.find((x) => x.side === s)
    if (!g) return
    const apply = (prev: Design) => ({ ...prev, seams: { ...prev.seams, [s]: { on: g.on, heightCm: g.heightCm, ...prev.seams?.[s], ...p } } })
    if (live) history.preview(apply)
    else history.update(apply)
    if (p.on) setSide(SEAM_SIDE_VIEW[s]) // tampilkan sisi garisnya
  }
  const seamsOn = seams.filter((g) => g.on)
  /** Warna bagian di atas garis yang aktif (kosong = ikut badan). */
  const yokeColors = Object.fromEntries(seamsOn.map((g) => [g.colorKey, d.colors[g.colorKey] ?? bodyColor]))
  /** Warna yang tampil di tiap bagian (rompi: bagian tanpa warna sendiri mengikuti badan atau kain di atas garis). */
  const shownColors = { ...(model ? slotColors(model, d) : d.colors), ...yokeColors }
  const followers = product.colorSlots.filter((s) => s.follow)
  const topPart = model?.vest && activeSeams(model, d).find((g) => d.colors[YOKE_KEY[g.side]])
  const neckFrom = model?.jersey && jerseyNeck(model, d.jersey).kedua?.bawaan
  const followSource = {
    shorts: 'celana kanan',
    collar: 'kerah',
    pocket: 'saku',
    neck: neckFrom === 'Depan' ? 'badan' : neckFrom === 'Kerah' ? 'kerah' : 'bawaan kerahnya',
    body: 'badan', top: topPart ? `${topPart.label.toLowerCase()} atas` : 'badan', hood: 'kupluk', sleeves: 'lengan', epaulette: d.shirt?.lidahBahu === false ? 'badan' : 'lidah bahu' }

  // ---------- Pita reflektif (PDH) & pratinjau cahaya malam ----------
  const reflective = model?.reflective ? reflectiveOf(d.reflective) : undefined
  const setReflective = (p: Partial<DesignReflective>, live = false) => {
    const apply = (prev: Design) => {
      const reflective = { ...reflectiveOf(prev.reflective), ...p }
      // Kotak pilihan pita potongan mengikuti lebar tumpukan pita + tepi
      const stackCm = reflectiveStackCm(reflective)
      const layers = prev.layers.map((l) => (isPiece(l) && l.stackCm !== stackCm ? { ...l, stackCm } : l))
      return { ...prev, reflective, layers }
    }
    if (live) history.preview(apply)
    else history.update(apply)
  }
  // ---------- Bis (jas almamater) ----------
  const bis = model?.bis ? bisOf(d.bis) : undefined
  const setBis = (p: Partial<DesignBis>, live = false) => {
    const apply = (prev: Design) => ({ ...prev, bis: { ...bisOf(prev.bis), ...p } })
    if (live) history.preview(apply)
    else history.update(apply)
    // Bis lengan hanya terlihat dari samping
    if (p.sleeveRows) setSide('right')
    else if (p.on || p.pocketsTop || p.pocketsBottom) setSide('front')
  }

  // ---------- Pilihan kaos polo ----------
  const polo = poloOf(model, d.polo)
  const setPolo = (p: Partial<DesignPolo>, live = false) => {
    const apply = (prev: Design): Design => ({ ...prev, polo: { ...poloOf(model, prev.polo)!, ...p } })
    if (live) history.preview(apply)
    else history.update(apply)
    if (p.bukaan || p.saku) setSide('front')
  }

  // ---------- Pilihan jaket ----------
  const jaket = jaketOf(model, d.jaket)
  const setJaket = (p: Partial<DesignJaket>) => {
    if (!model || !jaket) return
    history.update((prev) => ({ ...prev, jaket: withJaket(model, jaketOf(model, prev.jaket)!, p) }))
    const hood = withJaket(model, jaket, p).keadaan
    // Kupluk yang tidak dipakai menggantung di punggung
    if (p.kerah || p.kupluk || p.keadaan) setSide((p.kupluk || p.keadaan) && hood && hood !== 'dipakai' ? 'back' : 'front')
  }

  // ---------- Pilihan hoodie ----------
  const hoodie = hoodieOf(model, d.hoodie)
  const setHoodie = (p: Partial<DesignHoodie>) => {
    history.update((prev) => ({ ...prev, hoodie: { ...hoodieOf(model, prev.hoodie)!, ...p } }))
    // Kupluk yang diturunkan menggantung di punggung
    setSide(p.kupluk === 'turun' ? 'back' : 'front')
  }
  /** Logo yang terpotong resleting pindah ke dada kiri. */
  const besideZipZone = product.printZones.find((z) => z.id === 'z3_dada_kiri')
  const moveOffZip = () => {
    if (!model || !hoodie || !besideZipZone) return
    setLayers((ls) => besideZip(model, hoodie, ls, besideZipZone))
    setSide('front')
  }

  // ---------- Pilihan sweater ----------
  const sweater = sweaterOf(model, d.sweater)
  const setSweater = (p: Partial<DesignSweater>) => {
    history.update((prev) => ({ ...prev, sweater: { ...sweaterOf(model, prev.sweater)!, ...p } }))
    setSide('front')
  }

  // ---------- Pilihan lanyard ----------
  const lanyard = lanyardOf(model, d.lanyard)
  const setLanyard = (p: Partial<DesignLanyard>) => {
    history.update((prev) => ({ ...prev, lanyard: { ...lanyardOf(model, prev.lanyard)!, ...p } }))
    // Kait & stopper kecil: dilihat dari dekat
    setView((v) => ({ side: 'front', turn: v.turn + 1, closeUp: 'kait' }))
  }
  /** Desain jadi satu bidang diganti atau ditambah berkas cetaknya; tanpa `p` = dihapus. */
  const setArt = (to: ViewSide, p?: LanyardArt) => {
    history.update((prev) => {
      const now = lanyardOf(model, prev.lanyard)!
      const { [to]: old, ...others } = now.desain ?? {}
      return { ...prev, lanyard: { ...now, desain: p ? { ...others, [to]: { ...old, ...p } } : others } }
    })
    setSide(to)
  }

  // ---------- Saku (jas almamater, rompi, PDH, jaket): diubah lewat penampil 3D, hasilnya disalin ke desain ----------
  const [viewer, setViewer] = useState<Viewer3D | null>(null)
  /** Saku yang dipilih; bisa juga pita rompi ("p_1"), celah ventilasi, atau lidah punggung PDH. */
  const [pocketId, setPocketId] = useState<ItemId | null>(null)
  const [pocketNote, setPocketNote] = useState('')
  /** Keadaan saat saku mulai diseret / penggeser mulai dipegang. */
  const pocketStart = useRef<PocketStart | null>(null)
  const pockets = pocketsOf(model, d.pockets)
  const pocket = pockets?.list.find((e) => e.id === pocketId) ?? null
  const bisPockets = (group: 'top' | 'bottom') => {
    const list = model && pockets ? pockets.list.filter((e) => pocketGroup(model, e) === group) : []
    return { count: list.length, shape: list.some((e) => !slitPocket(e)) }
  }

  const [syncing, setSyncing] = useState(false)
  const selectPocket = (id: ItemId | null) => {
    setPocketNote('')
    setPocketId(id)
    if (id === null) return
    setSelectedId(null)
    const menu: Tool = typeof id === 'number' ? 'saku' : id === 'ventilasi' || id === 'lidah_punggung' ? 'model' : 'pita'
    setTool(menu)
    setSheet((s) => (s ? menu : s))
  }
  const vest = useVest({ viewer, model, design: d, history, syncing, onFace: setSide, onNote: setPocketNote, onSelect: selectPocket })
  const shirt = useShirt({ viewer, model, base: baseProduct.model3d, design: d, history, syncing, onFace: setSide, onCloseUp: (to, closeUp) => setView((v) => ({ side: to, turn: v.turn + 1, closeUp })), onNote: setPocketNote, onSelect: selectPocket })
  const jersey = useJersey({ viewer, base: baseProduct.model3d, design: d, history, zones: baseProduct.printZones, onFace: setSide })
  /** Pilihan model produk ini: rompi atau PDH (produk lain: menganggur). */
  const options = model?.shirt ? shirt : vest
  // Informasi pilihan lengan: muncul saat tombolnya ditekan, hilang saat ditutup atau lengannya bukan itu lagi
  const [pressedSleeve, setPressedSleeve] = useState<SleeveId | null>(null)
  const sleeveInfo = pressedSleeve && (product.sleeve === pressedSleeve || options.loading) ? SLEEVE_INFO[pressedSleeve] : undefined
  const tape = vest.tape(pocketId)
  /** Potongan warna (rompi, PDH & kemeja). */
  const cuts = useCuts({
    viewer,
    model,
    design: d,
    history,
    syncing: syncing || !!options.loading,
    onFace: setSide,
    onNote: setPocketNote,
    onStart: () => {
      setSelectedId(null)
      setPocketId(null)
      setTool('potong')
      setSheet(null)
    },
  })
  /** Menu Ukuran terbuka: baju mengikuti ukuran orang yang dipilih, lengkap dengan garis ukurnya. */
  const measuring = !cuts.tool && (sheet === 'ukuran' || tool === 'ukuran')
  /** Baju 3D siap diubah (rompi & PDH: tidak sedang memuat kerah, kupluk, atau lengan). */
  const ready = model?.vest || model?.shirt ? options.ready : !!viewer && !(model?.jaket && syncing)
  // Jaket: pustaka sakunya (1,1 MB) baru diunduh saat menu Saku dibuka
  const [pocketKit, setPocketKit] = useState<{ viewer: Viewer3D; ok: boolean } | null>(null)
  const pocketMenu = tool === 'saku' || sheet === 'saku'
  const kit = viewer?.siapkanSaku ? (pocketKit?.viewer === viewer ? pocketKit.ok : null) : true
  useEffect(() => {
    if (!viewer?.siapkanSaku || !pocketMenu || kit !== null) return
    let alive = true
    viewer.siapkanSaku().then(
      () => alive && setPocketKit({ viewer, ok: true }),
      () => alive && setPocketKit({ viewer, ok: false }),
    )
    return () => {
      alive = false
    }
  }, [viewer, pocketMenu, kit])

  const commit = () => {
    pocketStart.current = null
    options.commit()
  }
  /** Salin susunan saku dari penampil ke desain; logo di atas saku `start` ikut pindah. PDH: lidah punggungnya bisa ikut bergeser. */
  const savePockets = (v: Viewer3D, start: PocketStart | null, live = false) => {
    if (!model) return
    const moved = start && carryLogos(v, model, start)
    const apply = (prev: Design): Design => ({
      ...prev,
      ...snapshotModel(v, model, prev),
      layers: moved?.size ? prev.layers.map((l) => (moved.has(l.id) ? ({ ...l, ...moved.get(l.id) } as DesignLayer) : l)) : prev.layers,
    })
    if (live) history.preview(apply)
    else history.update(apply)
  }
  /** Jalankan perubahan satu saku. Hasil: sejauh apa sakunya bergeser (cm), atau null bila tidak muat (tidak ada yang berubah). */
  const changePocket = (id: number, run: (v: Viewer3D, start: PocketStart) => boolean, live = false): number | null => {
    if (!viewer || !model) return null
    const start = live && pocketStart.current?.id === id ? pocketStart.current : startPocket(viewer, model, d.layers, id)
    if (!start) return null
    pocketStart.current = live ? start : null
    if (!run(viewer, start)) return null
    savePockets(viewer, start, live)
    const now = viewer.getSaku?.().find((e) => e.id === id)
    return now && now.pola === start.entry.pola ? Math.hypot(now.x - start.entry.x, now.y - start.entry.y) : 0
  }
  /** Tampilkan sisi baju tempat saku itu berada (saku di samping badan tidak terlihat dari depan). */
  const facePocket = (id: number) => {
    const e = viewer?.getSaku?.().find((p) => p.id === id)
    if (e && model) setSide(isArm(e.pola) ? POLA_SIDE[e.pola]! : e.pola === 'belakang' ? 'back' : fromCenter(model, e) < 18.5 ? 'front' : pocketSide(model, e) === 'kiri' ? 'left' : 'right')
  }
  const patchPocket = (p: PocketPatch, live = false) => {
    if (!pocket || !model) return
    // Ukuran & kemiringan dihitung dari letak saat penggeser mulai dipegang, jadi sakunya tidak merayap
    const still = p.warna || p.sambungan || p.ikutPotongan !== undefined // hanya warnanya: sakunya memang tidak bergeser
    if (still) cuts.wait()
    const shift = changePocket(pocket.id, (v, s) => !!v.ubahSaku?.(pocket.id, live && !still ? { ...p, x: s.entry.x, y: s.entry.y } : p), live)
    if (live) return
    if (shift === null) return setPocketNote(p.jenis ? `${pocketKind(model, { jenis: p.jenis }).nama} tidak muat di sini. Geser atau hapus saku di dekatnya dulu.` : 'Tidak muat di sini. Geser atau hapus saku di dekatnya dulu.')
    setPocketNote(shift > 4 ? 'Sakunya dipindah ke tempat kosong terdekat supaya muat.' : shift > 1 ? 'Sakunya digeser sedikit supaya muat.' : '')
    if (shift > 4) facePocket(pocket.id)
  }
  const placePocket = (to: { pola: string; x: number; y: number }) => {
    if (!pocket || !model) return
    // Tempat tunggal di tengah punggung: sepasang saku tidak muat di sana
    const single = pocket.pasangan && pocketSide(model, to) === 'tengah'
    const ok = changePocket(pocket.id, (v) => {
      if (single) v.ubahSaku?.(pocket.id, { pasangan: false })
      const done = !!v.geserSaku?.(pocket.id, to)
      if (!done && single && pockets) v.setSaku?.(pockets.list)
      return done
    }) !== null
    setPocketNote(ok ? '' : 'Tempat itu sudah terisi saku lain.')
    if (ok) facePocket(pocket.id)
  }
  const sidePocket = (to: PocketSideChoice) => {
    if (!pocket || !model || !pockets) return
    // Saku sejenis yang berdiri sendiri tepat di seberangnya (hasil "Pisahkan") dilebur lagi saat dipilih Keduanya
    const at = mirrored(model, pocket)
    const twin =
      to === 'keduanya' && !pocket.pasangan
        ? pockets.list.find((e) => e.id !== pocket.id && !e.pasangan && e.jenis === pocket.jenis && e.pola === at.pola && Math.hypot(e.x - at.x, e.y - pocket.y) < 2)
        : undefined
    const ok = changePocket(pocket.id, (v) => {
      if (twin) v.hapusSaku?.(twin.id)
      const done = !!v.ubahSaku?.(pocket.id, { sisi: to })
      if (!done && twin) v.setSaku?.(pockets.list)
      return done
    })
    setPocketNote(ok === null ? 'Sisi seberangnya sudah terisi saku lain.' : '')
  }
  const splitPocket = () => {
    if (!pocket || !pockets) return
    const ok = changePocket(pocket.id, (v) => {
      const other = v.letakSaku?.(pocket.id)[1]
      if (!other) return false
      const { id: _id, ...copy } = pocket
      v.ubahSaku?.(pocket.id, { pasangan: false })
      if (v.tambahSaku?.({ ...copy, pasangan: false, pola: other.pola, x: other.x, y: other.y }) != null) return true
      v.setSaku?.(pockets.list)
      return false
    })
    if (ok !== null) setPocketNote('Kanan dan kiri sekarang sendiri-sendiri. Pilih salah satunya, lalu atur warnanya.')
  }
  const addPocket = () => {
    // Mulai dari satu saku di tempat kosong pertama; jenisnya langsung bisa diganti
    const id = model && viewer?.tambahSaku?.({ jenis: newPocketKind(model), pasangan: false })
    if (!viewer || id == null) return setPocketNote('Tidak ada tempat kosong yang cukup. Hapus atau geser saku lain dulu.')
    savePockets(viewer, null)
    selectPocket(id)
    facePocket(id)
    setPocketNote('Saku baru sudah dipasang. Pilih jenis dan sisinya, lalu geser ke tempat yang diinginkan.')
  }
  const removePocket = useCallback(
    (id: number) => {
      if (!viewer?.hapusSaku?.(id) || !model) return
      history.update((prev) => ({ ...prev, ...snapshotModel(viewer, model, prev) }))
      setPocketId((p) => (p === id ? null : p))
      setPocketNote('')
    },
    [viewer, model, history],
  )
  /** Saku, pita, celah, atau lidah punggung yang sedang dipilih (bilah bawah HP & tombol Delete). */
  const removePicked = () => {
    if (pocketId === null || !ready) return
    if (typeof pocketId === 'number') removePocket(pocketId)
    else options.remove(pocketId)
  }
  const removePickedRef = useRef(removePicked)
  useEffect(() => {
    removePickedRef.current = removePicked
  })
  const picked =
    model && pocket
      ? { name: pocketName(model, pocket), place: pocketPlace(model, pocket), menu: 'saku' as const }
      : model && tape
        ? { name: tapeName(model, tape), place: `${tape.lebarCm.toLocaleString('id-ID')} cm`, menu: 'pita' as const }
        : pocketId === 'ventilasi'
          ? { name: 'Ventilasi punggung', place: '', menu: 'model' as const }
          : model && shirt.shirt?.lidahPunggung && pocketId === 'lidah_punggung'
            ? { name: 'Lidah punggung', place: shirtInfo(model).lidah_punggung?.sisi[shirt.shirt.lidahPunggung.sisi].toLowerCase() ?? '', menu: 'model' as const }
            : null

  // Hanya pratinjau: tidak disimpan di desain / pesanan
  const [night, setNight] = useState(false)
  const [light, setLight] = useLight()

  /** Kerah / kupluk / lengan sedang dimuat: Urungkan & Ulangi menunggu supaya hasilnya tidak bertabrakan. */
  const loading = !!options.loading || syncing
  const busyRef = useRef(loading)
  useEffect(() => {
    busyRef.current = loading
  }, [loading])
  const cutsRef = useRef(cuts)
  useEffect(() => {
    cutsRef.current = cuts
  })

  // ---------- Pintasan keyboard ----------
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      if (t.closest('input, textarea, select, [contenteditable]')) return
      const mod = e.ctrlKey || e.metaKey
      if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault()
        if (busyRef.current) return
        if (e.shiftKey) history.redo()
        else history.undo()
      } else if (mod && e.key.toLowerCase() === 'y') {
        e.preventDefault()
        if (!busyRef.current) history.redo()
      } else if (mod && e.key.toLowerCase() === 'd' && selectedId) {
        e.preventDefault()
        duplicate(selectedId)
      } else if (cutsRef.current.tool && (e.key === 'Delete' || e.key === 'Backspace' || e.key === 'Escape')) {
        // Selama alat potong dipakai: hapus titik / garis yang dipegang, Esc = selesai
        e.preventDefault()
        if (e.key === 'Escape') cutsRef.current.stop()
        else if (cutsRef.current.removable) cutsRef.current.removePicked()
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && selectedId) {
        e.preventDefault()
        remove(selectedId)
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && pocketId !== null) {
        e.preventDefault()
        removePickedRef.current()
      } else if (e.key === 'Escape') {
        setSelectedId(null)
        setPocketId(null)
        setSheet(null)
      } else if (e.key.startsWith('Arrow') && selected && !selected.locked) {
        e.preventDefault()
        if (product.model3d?.lanyard) {
          // Talinya 90 × 2 cm: langkahnya 1 mm ke segala arah (Shift: 5 mm)
          const cm = e.shiftKey ? 0.5 : 0.1
          const w = polaWidth(product.model3d, selected)
          const [mx, my] = { ArrowLeft: [-cm, 0], ArrowRight: [cm, 0], ArrowUp: [0, -cm], ArrowDown: [0, cm] }[e.key] ?? [0, 0]
          return patch(selected.id, { x: clamp(selected.x + mx! / w, 0, 1), y: clamp(selected.y + my! / (w * polaAspect(product.model3d, selected)), 0, 1) })
        }
        const step = e.shiftKey ? 0.02 : 0.004
        const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0
        const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0
        patch(selected.id, { x: selected.x + dx, y: selected.y + dy })
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [history, selectedId, selected, duplicate, remove, patch, pocketId, product.model3d])

  // Pilih lapisan di sisi lain → pindah sisi
  const selectLayer = (l: DesignLayer) => {
    setSide(l.side)
    setSelectedId(l.id)
    setPocketId(null)
  }

  // ---------- Harga ----------
  const garment = garmentPrice(product, designFabric(product, d)) + trimCostPerPcs(product, d)
  const fabric = fabricColors(product, d)
  const extras = garmentExtras(product, d)
  const print = printCostPerPcs(layers, product)
  const perPcs = garment + print

  const exportPng = async () => {
    setBusy('Menyiapkan gambar…')
    try {
      await exportDesignSheet(product, d)
    } finally {
      setBusy(null)
    }
  }

  const goOrder = () => {
    history.commit()
    navigate({ name: 'order' })
  }

  /** Daftar potongan pita reflektif atau (cloth) bis kain di menu Pita. */
  const tapeList = (cloth: boolean) => ({
    layers: d.layers.filter((l) => isPiece(l, cloth)) as ReflectiveLayer[],
    selectedId,
    max: REFLECTIVE_OPTIONS.maxPieces,
    onAdd: () => onPita(cloth),
    onSelect: (l: ReflectiveLayer) => {
      selectLayer(l)
      setSheet(null)
    },
    onRemove: remove,
  })

  // ---------- Isi panel ----------
  const panel = (t: Tool | 'ubah'): ReactNode => {
    switch (t) {
      case 'model':
        if (model && shirt.shirt)
          return <ShirtPanel model={model} shirt={shirt.shirt} actions={shirt} fabrics={fabricsFor(product)} fabricId={shirt.shirt.bahan} prices={product.shirtPrices ?? {}} note={pocketNote} />
        if (model && jersey.jersey) return <JerseyPanel model={model} jersey={jersey.jersey} actions={jersey} prices={product.jerseyPrices ?? {}} />
        if (model && polo) return <PoloPanel model={model} polo={polo} colors={shownColors} prices={product.poloPrices ?? {}} onChange={setPolo} onCommit={history.commit} />
        if (model && jaket) return <JaketPanel model={model} jaket={jaket} prices={product.jaketPrices ?? {}} onChange={setJaket} />
        if (model && hoodie)
          return <HoodiePanel model={model} hoodie={hoodie} prices={product.hoodiePrices ?? {}} zipped={!!besideZipZone && zippedLayers(model, hoodie, d.layers).length > 0} onMoveLogo={moveOffZip} onChange={setHoodie} />
        if (model && sweater) return <SweaterPanel model={model} sweater={sweater} prices={product.sweaterPrices ?? {}} onChange={setSweater} />
        if (model && lanyard) return <LanyardPanel model={model} lanyard={lanyard} prices={product.lanyardPrices ?? {}} onChange={setLanyard} />
        return model && vest.vest ? <VestPanel model={model} vest={vest.vest} actions={vest} prices={product.vestPrices ?? {}} note={pocketNote} /> : null
      case 'warna':
        return (
          <ColorPanel
            key={colorPick}
            initialSlot={colorPick}
            slots={product.colorSlots}
            surcharge={product.colorPrices && { ...product.colorPrices, now: fabric }}
            colors={shownColors}
            extraParts={seamsOn.map((g) => ({ key: g.colorKey, label: g.part }))}
            onPreview={(k, hex) => setColor(k, hex, true)}
            onCommit={history.commit}
            onSet={(k, hex) => setColor(k, hex)}
            follow={{
              set: Object.fromEntries([...seamsOn.map((g) => g.colorKey), ...followers.map((s) => s.key)].map((k) => [k, !!d.colors[k]])),
              source: Object.fromEntries(followers.map((s) => [s.key, followSource[s.follow!]])),
              onFollow: followBody,
            }}
          />
        )
      case 'motif':
        return model && jersey.jersey ? <MotifPanel jersey={jersey.jersey} actions={jersey} prices={product.jerseyPrices ?? {}} /> : null
      case 'potong':
        return model?.cuts ? (
          <CutPanel model={model} cuts={d.cuts} actions={cuts} colors={shownColors} bisColor={shirt.shirt?.bis.color ?? bodyColor} prices={product.cutPrices ?? {}} note={pocketNote} onFace={setSide}>
            {seams.length > 0 && (
              <SeamPanel
                seams={seams}
                colors={shownColors}
                onSeam={setSeam}
                onCommit={history.commit}
                onPickColor={(key) => {
                  cuts.stop()
                  setColorPick(key)
                  setTool('warna')
                  setSheet((s) => (s ? 'warna' : s))
                }}
              />
            )}
          </CutPanel>
        ) : null
      case 'pita':
        if (model && vest.vest)
          return (
            <TapePanel
              model={model}
              vest={vest.vest}
              actions={vest}
              prices={product.vestPrices ?? {}}
              note={pocketNote}
              selectedId={pocketId}
              onSelect={(id) => {
                selectPocket(id)
                const t = vest.tape(id)
                if (t) vest.faceTape(t)
              }}
            />
          )
        return reflective || shirt.shirt ? (
          <PitaPanel
            reflective={
              reflective && {
                value: reflective,
                price: { ring: product.reflectivePrice ?? 0, piece: product.reflectivePiecePrice ?? 0 },
                onChange: setReflective,
                onCommit: history.commit,
                pieces: tapeList(false),
              }
            }
            cloth={
              shirt.shirt
                ? {
                    value: shirt.shirt.bis,
                    price: { ring: product.shirtPrices?.clothBis ?? 0, piece: product.shirtPrices?.clothBisPiece ?? 0 },
                    disabled: !ready,
                    note: pocketNote,
                    onChange: shirt.setClothBis,
                    onCommit: commit,
                    pieces: tapeList(true),
                  }
                : undefined
            }
          />
        ) : null
      case 'saku':
        if (kit === false)
          return (
            <div className="space-y-3">
              <p className="text-sm">Pilihan saku belum bisa dimuat. Periksa internetnya, lalu coba lagi.</p>
              <Button variant="outline" size="sm" onClick={() => setPocketKit(null)}>
                Coba lagi
              </Button>
            </div>
          )
        return model && pockets ? (
          <PocketPanel
            model={model}
            pockets={pockets}
            selected={pocket}
            colors={shownColors}
            cutColors={!!d.cuts?.warna.length}
            ready={ready && !!kit}
            note={pocketNote || cuts.waiting || (kit === null && viewer ? 'Menyiapkan pilihan saku…' : '')}
            changed={wideChoice(model) ? !samePockets(pockets.list, model.pockets!.list) : !!d.pockets}
            cost={(list) => pocketCostPerPcs(product, { pockets: { ...pockets, list } })}
            onSelect={(id) => {
              selectPocket(id)
              if (id !== null) facePocket(id)
            }}
            onAdd={addPocket}
            onReset={() => {
              setPocketId(null)
              setPocketNote('')
              // Rompi & PDH: susunan awalnya ikut menghindari kerah, celah & belahan yang sedang dipakai
              if (wideChoice(model) && viewer) {
                viewer.setSaku?.(model.shirt || model.jaket ? model.pockets!.list : null)
                savePockets(viewer, null)
              } else history.update((prev) => ({ ...prev, pockets: undefined }))
            }}
            onRemove={removePocket}
            onChange={patchPocket}
            onSide={sidePocket}
            onSplit={splitPocket}
            onMove={placePocket}
            onCommit={commit}
          />
        ) : null
      case 'bis':
        return bis ? <BisPanel value={bis} pockets={{ top: bisPockets('top'), bottom: bisPockets('bottom') }} price={product.bisPrices ?? {}} onChange={setBis} onCommit={history.commit} /> : null
      case 'desain':
        return (
          <div className="space-y-8">
            {model && lanyard && <ArtPanel model={model} art={lanyard.desain ?? {}} onChange={setArt} />}
            <AddPanel
              onUpload={onUpload}
              onText={onText}
              onName={onName}
              onFlag={onFlag}
              place={effects ? { zones: product.printZones, value: chosenZone ? placeAt : '', onChange: setPlaceAt } : undefined}
              team={lanyard ? [] : jersey.jersey && (Object.keys(TEAM) as TeamSpot[]).filter((s) => product.printZones.some((z) => z.id === TEAM[s].zone)).map((s) => ({ label: TEAM[s].label, number: TEAM[s].team.kind === 'nomor', onClick: () => void onTeam(s) }))}
            />
            {layers.some((l) => !isPita(l)) && (
              <LayersPanel
                layers={layers.filter((l) => !isPita(l))}
                selectedId={selectedId}
                product={product}
                onSelect={(l) => {
                  selectLayer(l)
                  setSheet(null)
                }}
                onPatch={(id, p) => patch(id, p)}
                onMove={move}
                onRemove={remove}
                onDuplicate={duplicate}
              />
            )}
          </div>
        )
      case 'ukuran':
        return model ? (
          <FitPanel
            people={people}
            person={person}
            onSelect={setPersonId}
            onAdd={addPerson}
            onRemove={(id) => setOrder((o) => ({ ...o, names: o.names.filter((r) => r.id !== id) }))}
            onChange={(id, p) => setOrder((o) => ({ ...o, useNames: true, names: o.names.map((r) => (r.id === id ? { ...r, ...p } : r)) }))}
            fields={fitFields(model, d.shirt)}
            warning={fitWarning(model, person?.fit, d.shirt)}
          />
        ) : null
      case 'ubah':
        return selected ? (
          <LayerProps
            layer={selected}
            product={product}
            onPreview={(p) => patch(selected.id, p, true)}
            onCommit={history.commit}
            onPatch={(p) => patch(selected.id, p)}
            onRemove={() => remove(selected.id)}
            onDuplicate={() => duplicate(selected.id)}
            onBlend={setBlend}
            onFinish={effects ? (f) => setFinish(selected, f) : undefined}
            onPlace={onPlace}
            onSide={onSide}
          />
        ) : null
    }
  }

  const taped = !!reflective || !!vest.vest
  const has: Record<Tool, boolean> = {
    model: !!vest.vest || !!shirt.shirt || !!jersey.jersey || !!polo || !!jaket || !!hoodie || !!sweater || !!lanyard,
    warna: true,
    motif: !!jersey.jersey,
    potong: !!model?.cuts, // garis jahitan bawaannya juga di sini
    pita: taped || !!shirt.shirt,
    saku: !!pockets,
    bis: !!bis,
    desain: true,
    ukuran: !!model && !model.jersey && !model.lanyard, // jersey dipesan per ukuran, lanyard satu ukuran
  }
  const TOOLS = ALL_TOOLS.filter((t) => has[t.key]).map((t) => (t.key === 'pita' && !taped ? { ...t, label: 'Bis', icon: Spline } : t.key === 'model' && lanyard ? { ...t, icon: IdCardLanyard } : t))

  /** Menu lain dibuka: alat potong, pilihan bagian warna & kabar dari menu sebelumnya tidak ikut terbawa. */
  const leaveMenu = (to: Tool) => {
    if (to !== 'potong') cuts.stop()
    setColorPick(undefined)
    setPocketNote('')
  }
  const layerCount = (s: ViewSide) => drawn.filter((l) => l.side === s).length

  return (
    <div className="studio flex h-dvh min-h-[480px] flex-col overflow-hidden md:h-[calc(100dvh-4rem)] md:min-h-[520px] lg:flex-row">
      {/* ===== Kiri (laptop): rel alat + panel ===== */}
      <aside className="hidden shrink-0 border-r border-border lg:flex">
        <nav className="relative flex w-16 flex-col items-center gap-1 border-r border-border py-4 xl:w-[76px]" aria-label="Alat">
          <Glide on={tool} className="rounded-2xl" />
          {TOOLS.map((t) => (
            <button
              key={t.key}
              onClick={() => {
                leaveMenu(t.key)
                setTool(t.key)
              }}
              aria-pressed={tool === t.key}
              data-on={tool === t.key}
              className={cn(
                'relative flex w-14 cursor-pointer flex-col items-center gap-1 rounded-2xl py-2.5 text-[0.68rem] transition-colors xl:w-16',
                tool === t.key ? 'text-background' : 'text-foreground/55 hover:bg-foreground/[0.05] hover:text-foreground',
              )}
            >
              <t.icon className="size-[1.15rem]" strokeWidth={1.6} />
              {t.label}
            </button>
          ))}
        </nav>
        <div className="no-scrollbar w-64 overflow-y-auto p-4 xl:w-[300px] xl:p-5 2xl:w-[320px]">
          <div key={tool} className="animate-in fade-in slide-in-from-left-3 duration-300 ease-boutique">{panel(tool)}</div>
        </div>
      </aside>

      {/* ===== Tengah: panggung ===== */}
      <section className="relative isolate flex min-h-0 min-w-0 flex-1 flex-col bg-[radial-gradient(ellipse_60%_55%_at_50%_45%,oklch(1_0_0),transparent_75%)]">
        {product.model3d && <Backdrop viewer={viewer} color={shownColors.body ?? shownColors.base ?? bodyColor} hidden={night} />}
        <div className="flex items-center gap-1 px-2 pt-1.5 sm:gap-2 sm:px-5 sm:pt-3">
          <Button variant="ghost" size="sm" onClick={() => navigate({ name: 'rack', category: product.category })} className="-ml-1">
            <ArrowLeft /> <span className="hidden sm:inline lg:hidden xl:inline">Ganti model</span>
          </Button>
          <div className="min-w-0 flex-1 text-center">
            <p className="hidden truncate text-[0.65rem] tracking-[0.2em] text-muted-foreground uppercase sm:block">{CATEGORY_LABEL[product.category]}</p>
            <p className="truncate font-display text-base leading-tight sm:text-xl">{product.name}</p>
          </div>
          <div className="flex items-center">
            <Button variant="ghost" size="icon-sm" title="Urungkan (Ctrl+Z)" aria-label="Urungkan" disabled={!history.canUndo || loading} onClick={history.undo}>
              <Undo2 />
            </Button>
            <Button variant="ghost" size="icon-sm" title="Ulangi (Ctrl+Y)" aria-label="Ulangi" disabled={!history.canRedo || loading} onClick={history.redo}>
              <Redo2 />
            </Button>
            {product.printZones.length > 0 && (
              <Button
                variant={showZones ? 'primary' : 'ghost'}
                size="icon-sm"
                title="Tampilkan titik cetak"
                aria-label="Tampilkan titik cetak"
                aria-pressed={showZones}
                onClick={() => setShowZones((v) => !v)}
              >
                <Grid2x2Check />
              </Button>
            )}
            {product.model3d && (
              <LightControl light={light} onLight={setLight} night={night} onNight={model?.reflective || model?.vest ? setNight : undefined} />
            )}
            <Button variant="ghost" size="icon-sm" title="Unduh gambar desain" aria-label="Unduh gambar desain" onClick={exportPng} className="lg:hidden">
              <Download />
            </Button>
          </div>
        </div>

        {/* Panggung: di HP pilihan lengan & sisi menumpang di atas kanvas, jadi kanvas 3D memakai seluruh tinggi yang tersisa */}
        <div className="relative flex min-h-0 flex-1 flex-col">

        {/* Selama alat potong dipakai, bilahnya menempati tempat pilihan lengan */}
        {cuts.tool && (
          <div className="pointer-events-none absolute inset-x-0 top-1 z-10 flex justify-center px-2 lg:static lg:z-10 lg:pt-2">
            <CutBar actions={cuts} note={pocketNote} />
          </div>
        )}

        {/* Pilihan lengan (kaos, PDH, kemeja): satu-satunya pilihan model di kanvas */}
        {sleeves.length > 1 && !cuts.tool && product.sleeve && !jersey.jersey?.pola && (
          <div className={cn('pointer-events-none absolute inset-x-0 top-1 z-10 flex justify-center px-3 lg:relative lg:top-0 lg:pt-2', sheet && 'max-lg:hidden')}>
            <div role="radiogroup" aria-label="Lengan" className="pointer-events-auto relative flex rounded-full border border-foreground/10 bg-background/90 p-1">
              <Glide on={product.sleeve} />
              {sleeves.map((s) => {
                const extra = baseProduct.sleevePrices?.[s] ?? 0
                const on = product.sleeve === s
                return (
                  <button
                    key={s}
                    role="radio"
                    aria-checked={on}
                    aria-label={SLEEVE_LABEL[s]}
                    title={SLEEVE_LABEL[s]}
                    data-on={on}
                    disabled={!!model?.shirt && !ready}
                    onClick={() => {
                      setPressedSleeve(s)
                      setSleeve(s)
                    }}
                    className={cn(
                      'relative h-7 cursor-pointer rounded-full px-3 text-xs whitespace-nowrap transition-colors disabled:cursor-wait',
                      on ? 'text-background' : 'text-foreground/60 hover:text-foreground',
                    )}
                  >
                    {(sleeves.length > 3 ? SLEEVE_SHORT : SLEEVE_LABEL)[s]}
                    {extra > 0 && <span className={cn('ml-1 tabular-nums', on ? 'text-background/60' : 'text-foreground/40')}>+{rupiah(extra).replace('Rp ', '')}</span>}
                  </button>
                )
              })}
            </div>
            {sleeveInfo && (
              <div role="status" className="pointer-events-auto absolute top-full mt-1.5 flex w-max max-w-[calc(100%-1.5rem)] items-start gap-2 rounded-2xl bg-foreground py-2 pr-1.5 pl-3 text-xs leading-relaxed text-background shadow-lg animate-in fade-in slide-in-from-top-2">
                <Info className="mt-0.5 size-4 shrink-0" />
                <p>
                  <span className="font-medium">Informasi:</span> {sleeveInfo}
                </p>
                <button aria-label="Tutup informasi" onClick={() => setPressedSleeve(null)} className="-my-1 grid size-7 shrink-0 cursor-pointer place-items-center rounded-full text-background/70 hover:text-background">
                  <X className="size-3.5" />
                </button>
              </div>
            )}
          </div>
        )}

        {product.model3d ? (
          <Suspense fallback={<div className="grid flex-1 place-items-center text-sm text-muted-foreground">Menyiapkan {product.model3d.label} 3D…</div>}>
            <Stage3D
              product={product}
              model={product.model3d}
              side={side}
              turn={view.turn}
              closeUp={view.closeUp}
              colors={d.colors}
              seams={d.seams}
              reflective={d.reflective}
              bis={d.bis}
              pockets={
                pockets
                  ? {
                      value: d.pockets,
                      selectedId: pocketId,
                      onSelect: selectPocket,
                      onDrag: (id, to) => (typeof id === 'number' ? changePocket(id, (v) => !!v.geserSaku?.(id, to), true) : options.drag(id, to)),
                    }
                  : undefined
              }
              vest={d.vest}
              shirt={d.shirt}
              cuts={d.cuts}
              jersey={d.jersey}
              polo={d.polo}
              jaket={d.jaket}
              hoodie={d.hoodie}
              sweater={d.sweater}
              lanyard={d.lanyard}
              onOptionsFailed={(shown) => {
                const base = baseProduct.model3d!
                history.amend((prev) => ({
                  ...prev,
                  sleeve: shown.sleeve,
                  layers: remapLayers(modelVariant(base, prev.sleeve), modelVariant(base, shown.sleeve), prev.layers),
                  ...('jaket' in shown ? { jaket: shown.jaket } : 'hoodie' in shown ? { hoodie: shown.hoodie } : 'sweater' in shown ? { sweater: shown.sweater } : 'polo' in shown ? { polo: { ...poloOf(base, prev.polo)!, ...shown.polo } } : { jersey: { ...jerseyOf(base, prev.jersey)!, ...shown.jersey } }),
                }))
                setBusy('Pilihan itu belum bisa dimuat. Periksa internetnya, lalu coba lagi.')
                window.setTimeout(() => setBusy(null), 5000)
              }}
              fit={measuring ? person?.fit : undefined}
              fitLinesOn={measuring}
              onCuts={(from, now) => history.amend((prev) => (prev.cuts === from ? { ...prev, cuts: now } : prev))}
              loading={options.loading}
              onSyncing={setSyncing}
              onSettled={shirt.settle}
              onViewer={setViewer}
              night={night}
              light={light}
              layers={drawn}
              selectedId={selectedId}
              onSelect={(id) => {
                setSelectedId(id)
                if (!id && sheet === 'ubah') setSheet(null)
              }}
              onPreview={(id, p) => patch(id, p, true)}
              onCommit={commit}
              showZones={showZones}
              onDropFiles={onUpload}
              draft={history.previewing}
              className="flex-1"
              hintClassName={cuts.tool || sleeveInfo || measuring ? 'hidden' : sleeves.length > 1 && !sheet ? 'top-11 lg:top-2' : undefined}
            />
          </Suspense>
        ) : (
          <Stage
            product={product}
            side={side}
            colors={d.colors}
            layers={d.layers}
            selectedId={selectedId}
            onSelect={(id) => {
              setSelectedId(id)
              if (!id && sheet === 'ubah') setSheet(null)
            }}
            onPreview={(id, p) => patch(id, p, true)}
            onCommit={history.commit}
            showZones={showZones}
            onDropFiles={onUpload}
            className="flex-1"
          />
        )}

        {/* Pilihan sisi: di HP menumpang di atas kanvas, kecuali saat lembar menu terbuka (kanvasnya pendek, kelim bajunya jangan tertutup) */}
        {product.sides.length > 1 && (
          <div className={cn('pointer-events-none z-10 flex justify-center px-3 lg:static lg:pb-3', sheet ? 'pb-1.5' : 'absolute inset-x-0 bottom-1.5')}>
            <div className="pointer-events-auto relative flex rounded-full border border-foreground/10 bg-background/90 p-1">
              <Glide on={side} />
              {product.sides.map((s) => (
                <button
                  key={s}
                  data-on={side === s}
                  onClick={() => {
                    setSide(s, true)
                    if (selected?.side !== s) setSelectedId(null)
                  }}
                  className={cn(
                    'relative h-8 cursor-pointer rounded-full text-xs whitespace-nowrap transition-colors sm:px-4',
                    model?.sideNames ? 'px-2.5' : 'px-3.5',
                    side === s ? 'text-background' : 'text-foreground/60 hover:text-foreground',
                  )}
                >
                  {sideName(product, s)}
                  {layerCount(s) > 0 && <span className={cn('ml-1.5 tabular-nums', side === s ? 'text-background/60' : 'text-foreground/40')}>{layerCount(s)}</span>}
                </button>
              ))}
            </div>
          </div>
        )}

        </div>

        {busy && (
          <div className="absolute top-16 left-1/2 z-20 -translate-x-1/2 rounded-full bg-foreground px-4 py-2 text-xs text-background shadow-lg animate-in fade-in slide-in-from-top-2">{busy}</div>
        )}

        {/* Lembar bawah (HP & tablet): di bawah kanvas, kanvas mengecil tapi tetap terlihat */}
        {sheet && (
          <div className="relative z-30 mx-auto max-h-[45%] w-full max-w-2xl shrink-0 overflow-y-auto overscroll-contain rounded-t-[1.75rem] border-t border-border bg-background px-5 pb-5 shadow-[0_-20px_40px_-20px_rgb(0_0_0/0.25)] animate-in slide-in-from-bottom-6 fade-in duration-300 sm:border-x lg:hidden">
            {/* Pegangan + tombol tutup di barisnya sendiri, tidak menimpa tombol panel (mis. Gandakan / Hapus) */}
            <div className="sticky top-0 z-10 -mx-5 mb-1 flex h-10 items-center justify-center bg-background/95 px-5 backdrop-blur">
              <span className="h-1 w-10 rounded-full bg-foreground/15" />
              <button onClick={() => setSheet(null)} aria-label="Tutup" className="absolute top-1/2 right-3 grid size-8 -translate-y-1/2 cursor-pointer place-items-center rounded-full hover:bg-foreground/5">
                <X className="size-4" />
              </button>
            </div>
            <div key={sheet} className="animate-in fade-in slide-in-from-bottom-2 duration-300 ease-boutique">{panel(sheet)}</div>
          </div>
        )}
      </section>

      {/* ===== Kanan (laptop): lapisan terpilih + harga ===== */}
      <aside className="hidden w-64 shrink-0 flex-col border-l border-border lg:flex xl:w-[300px] 2xl:w-[320px]">
        <div className="no-scrollbar flex-1 overflow-y-auto p-4 xl:p-5">
          {selected ? (
            panel('ubah')
          ) : (
            <div className="rounded-3xl border border-dashed border-border px-5 py-8 text-center">
              <p className="font-display text-2xl leading-tight">Ketuk logo atau teks</p>
              <p className="mt-2 text-sm text-muted-foreground">
                {product.model3d
                  ? `untuk mengubah ukuran${product.model3d.jersey || product.model3d.lanyard ? '' : ', teknik (sablon/bordir),'} dan putarannya. Seret logo di ${product.model3d.label} untuk memindahkannya; seret ${lanyard ? 'bagian lain' : 'kain'} untuk memutar ${product.model3d.label}, gulir untuk memperbesar.`
                  : 'untuk mengubah ukuran, teknik (sablon/bordir), dan posisinya. Seret pojok untuk memperbesar, tombol bulat untuk memutar.'}
              </p>
            </div>
          )}
        </div>
        <PriceSummary product={product} layers={layers} garment={garment} extras={extras} perPcs={perPcs} onOrder={goOrder} onExport={exportPng} />
      </aside>

      {/* ===== Bawah (HP & tablet) ===== */}
      <div className="shrink-0 border-t border-border bg-background lg:hidden">
        {selected && (
          <div className="flex items-center gap-2 border-b border-border px-3 py-1.5">
            <span className="min-w-0 flex-1 truncate text-sm">
              {selected.type === 'text' ? selected.text.split('\n')[0] : selected.name}
              <span className="ml-2 text-xs text-muted-foreground">{isBrand(selected) ? 'Selalu ada' : lanyard ? sideName(product, selected.side) : rupiah(layerPrice(selected, product).price)}</span>
            </span>
            <Button variant={sheet === 'ubah' ? 'primary' : 'outline'} size="sm" onClick={() => setSheet(sheet === 'ubah' ? null : 'ubah')}>
              Ubah
            </Button>
            {!isBrand(selected) && (
              <Button variant="ghost" size="icon-sm" aria-label="Hapus" onClick={() => remove(selected.id)}>
                <X />
              </Button>
            )}
          </div>
        )}
        {picked && (
          <div className="flex items-center gap-2 border-b border-border px-3 py-1.5">
            <span className="min-w-0 flex-1 truncate text-sm">
              {picked.name}
              <span className="ml-2 text-xs text-muted-foreground">{picked.place}</span>
            </span>
            <Button variant={sheet === picked.menu ? 'primary' : 'outline'} size="sm" onClick={() => setSheet(sheet === picked.menu ? null : picked.menu)}>
              Ubah
            </Button>
            <Button variant="ghost" size="icon-sm" aria-label={`Hapus ${lowerFirst(picked.name)}`} disabled={!ready} onClick={removePicked}>
              <X />
            </Button>
          </div>
        )}
        <div className="flex items-stretch pb-[env(safe-area-inset-bottom)]">
        <nav className="grid min-w-0 flex-1" style={{ gridTemplateColumns: `repeat(${TOOLS.length}, minmax(0, 1fr))` }} aria-label="Alat">
          {TOOLS.map((t) => (
            <button
              key={t.key}
              onClick={() => {
                leaveMenu(t.key)
                setSheet(sheet === t.key ? null : t.key)
              }}
              aria-pressed={sheet === t.key}
              className={cn('flex min-w-0 cursor-pointer flex-col items-center gap-1 py-2.5 transition-colors', TOOLS.length > 6 ? 'text-[0.62rem] tracking-tight' : 'text-[0.7rem]', sheet === t.key ? 'text-foreground' : 'text-foreground/50')}
            >
              <t.icon className={cn('size-5 transition-transform duration-300 ease-boutique', sheet === t.key && '-translate-y-0.5 scale-110')} strokeWidth={sheet === t.key ? 2 : 1.5} />
              {t.label}
            </button>
          ))}
        </nav>
        <div className="flex shrink-0 items-center py-1.5 pr-2.5 pl-1">
          <Button size="md" onClick={goOrder} className="h-auto flex-col items-start gap-0 px-3.5 py-1.5 leading-tight">
            <span className="text-[0.68rem] font-normal tabular-nums opacity-85">{rupiah(perPcs)} / pcs</span>
            <span className="flex items-center gap-1">
              Pesan <ArrowRight className="size-4" />
            </span>
          </Button>
        </div>
        </div>
      </div>
    </div>
  )
}

function PriceSummary({ product, layers, garment, extras, perPcs, onOrder, onExport }: { product: Product; layers: DesignLayer[]; garment: number; extras: { label: string; price: number }[]; perPcs: number; onOrder: () => void; onExport: () => void }) {
  // Lanyard: cetaknya sudah termasuk, jadi logo & teksnya tidak dirinci
  const lanyard = !!product.model3d?.lanyard
  const visible = lanyard ? [] : layers.filter((l) => !l.hidden && !isBrand(l))
  return (
    <div className="border-t border-border bg-card/60 p-4 xl:p-5">
      <p className="text-[0.68rem] font-medium tracking-[0.18em] text-muted-foreground uppercase">Rincian per pcs</p>
      <div className="mt-3 space-y-1.5 text-sm">
        <div className="flex justify-between gap-3">
          <span className="text-muted-foreground">{lanyard ? 'Lanyard & cetak' : 'Kain & jahit'}</span>
          <span className="tabular-nums">{rupiah(garment - extras.reduce((n, e) => n + e.price, 0))}</span>
        </div>
        {extras.map((e) => (
          <div key={e.label} className="flex justify-between gap-3">
            <span className="text-muted-foreground">{e.label}</span>
            <span className="shrink-0 tabular-nums">+{rupiah(e.price)}</span>
          </div>
        ))}
        {visible.map((l) => {
          const p = layerPrice(l, product)
          return (
            <div key={l.id} className="flex justify-between gap-3">
              <span className="min-w-0 truncate text-muted-foreground">
                {techniqueLabel(l)} · {p.label.replace(/\s*\(.*\)/, '')}
              </span>
              <span className="shrink-0 tabular-nums">{rupiah(p.price)}</span>
            </div>
          )
        })}
      </div>
      <div className="mt-4 flex items-end justify-between border-t border-border pt-4">
        <span className="text-sm text-muted-foreground">Total / pcs</span>
        <span className="font-display text-3xl leading-none tabular-nums">{rupiah(perPcs)}</span>
      </div>
      {Object.values(product.discounts).some(Boolean) && <p className="mt-1.5 text-xs text-muted-foreground">Diskon lusinan & partai dihitung di halaman pesanan.</p>}
      <div className="mt-4 flex gap-2">
        <Button variant="outline" size="icon" aria-label="Unduh gambar desain" title="Unduh gambar desain" onClick={onExport}>
          <Download />
        </Button>
        <Button size="md" className="flex-1" onClick={onOrder}>
          Lanjut pesan <ArrowRight />
        </Button>
      </div>
    </div>
  )
}

