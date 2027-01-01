// ==========================================================
// Panggung Studio 3D: kaos / PDH / kemeja / jas / rompi / jersey / polo / jaket / lanyard yang bisa diputar; logo/teks diseret langsung di kain.
// Dipakai untuk produk yang punya model 3D (product.model3d); produk foto & ilustrasi
// tetap memakai Stage (2D). Ukuran & putaran lapisan diatur lewat panel "Ubah".
// ==========================================================
import { useEffect, useRef, useState } from 'react'
import { LoadFailed } from '@/app/lazyPart'
import type { ViewSide } from '@/types'
import type { Product } from '@/lib/catalog'
import type { Design, DesignCuts, DesignLayer } from '@/lib/design'
import { cmToLayer, layerAtCm, layerCm, placeOf, polaWidth, type Pola, SIDE_VIEW, sidePolaOf, slotColors, type ItemId, type Model3DSpec, type View3D, type Viewer3D } from '@/lib/model3d'
import type { DesignFit } from '@/lib/fit'
import { clamp } from '@/lib/format'
import { lightPrint } from '@/lib/lightPrint'
import { calm } from '@/lib/motion'
import { cn, isTouch } from '@/lib/utils'
import { land } from './landing'
import { loadLayerAssets, type LayerAssets } from './render'
import { refreshedCuts } from './cutOps'
import { applyFit, fitLines, onFitFrame, paintFitLines } from './fit3d'
import { applyJersey, applyJerseyLook, jerseyApplied, jerseyAssetKey, jerseyShown, loadJerseyAssets, NO_JERSEY_ASSETS } from './jerseyOps'
import { applyLanyard } from './lanyardOps'
import { lanyardDrop, nearestCopy } from '@/lib/lanyard'
import { applyPolo, applyPoloLook, poloApplied, poloShown } from './poloOps'
import { applyShirt, applyTapes, applyTapesAndPockets, shirtApplied } from './shirtOps'
import { applyJaket, jaketApplied, jaketShown } from './jaketOps'
import { applyHoodie, hoodieApplied, hoodieShown } from './hoodieOps'
import { applySweater, sweaterApplied, sweaterShown } from './sweaterOps'
import { applyPocketsAndCuts, applyVest, finishVest, startVest, vestApplied } from './vestOps'
import { applyColors, createViewer, drawDesign3D, fadeColors, isTurning, keepFraming, keepSmooth, resumeTurn, turnIn, turnTo } from './render3d'

interface Stage3DProps {
  product: Product
  model: Model3DSpec
  side: ViewSide
  /** Berubah = hadapkan lagi ke `side` walau sisinya sama (bajunya bisa sudah diputar tangan). */
  turn?: number
  /** Tampak dekat menggantikan tampak sisi, mis. belahan samping kemeja. */
  closeUp?: View3D
  colors: Record<string, string>
  /** Garis jahitan badan (PDH, rompi, kemeja). */
  seams?: Design['seams']
  /** Pita reflektif (PDH). */
  reflective?: Design['reflective']
  bis?: Design['bis']
  /** Saku yang bisa dipilih & diseret di baju (jas almamater, rompi, PDH, kemeja); juga pita rompi, celah ventilasi & lidah punggungnya. */
  pockets?: {
    value: Design['pockets']
    selectedId: ItemId | null
    onSelect: (id: ItemId | null) => void
    /** Saku terpilih diseret ke titik ini (cm di atlas); `cermin` = yang dipegang sisi pasangannya. */
    onDrag: (id: ItemId, to: { pola: Pola; x: number; y: number; cermin: boolean }) => void
  }
  /** Rompi: kain, kerah, kupluk, ventilasi, pita, … desain ini. */
  vest?: Design['vest']
  /** PDH & kemeja: kerah, bis kain, dan pilihan khususnya masing-masing. */
  shirt?: Design['shirt']
  /** Potongan warna desain ini (rompi, PDH & kemeja). */
  cuts?: Design['cuts']
  /** Jersey: satu setel / baju / celana, kerah, potongan, motif, … desain ini. */
  jersey?: Design['jersey']
  /** Kaos polo: bagian depan, bahan, ujung lengan, saku & garis rajutan desain ini. */
  polo?: Design['polo']
  /** Jaket: kain, ketebalan, kerah, kupluk, ujung lengan & bagian bawah desain ini. */
  jaket?: Design['jaket']
  /** Hoodie: jumper / resleting & cara kupluknya diperlihatkan desain ini. */
  hoodie?: Design['hoodie']
  /** Sweater: tanpa saku / saku kanguru desain ini. */
  sweater?: Design['sweater']
  /** Lanyard: kait & stopper desain ini. */
  lanyard?: Design['lanyard']
  /** Berkas pilihan jersey / polo / jaket / hoodie / sweater gagal dimuat (mis. sinyal putus): pilihan yang masih terpasang di penampil. */
  onOptionsFailed?: (shown: ReturnType<typeof jerseyShown> | ReturnType<typeof poloShown> | ReturnType<typeof jaketShown> | ReturnType<typeof hoodieShown> | ReturnType<typeof sweaterShown>) => void
  /** Ukuran penjahit: baju dibentuk mengikuti angkanya; `fitLinesOn` = garis ukurnya ditampilkan (menu Ukuran terbuka). */
  fit?: DesignFit
  fitLinesOn?: boolean
  /** Garis jahitan atau ujung bawah ikut membagi potongannya: hitungan baru untuk rencana `from`. */
  onCuts?: (from: DesignCuts, now: DesignCuts) => void
  /** Rompi & PDH: pilihan yang sedang dimuat dari menu (mis. "kerah"); selama itu kanvas tidak digambar ulang. */
  loading?: string | null
  /** Rompi & PDH: penampil sedang disamakan dengan desain (Urungkan / Ulangi). */
  onSyncing?: (on: boolean) => void
  /** PDH berventilasi: pita baru saja dipasang; celah & saku punggungnya mungkin ikut bergeser. */
  onSettled?: (v: Viewer3D, result: ReturnType<typeof finishVest>) => void
  /** Penampil siap dipakai / dilepas: panel Saku mengubah saku lewat penampil ini. */
  onViewer?: (v: Viewer3D | null) => void
  /** Pratinjau cahaya malam (PDH, tidak disimpan). */
  night?: boolean
  /** Pengali terang panggung (1 = bawaan model). */
  light?: number
  layers: DesignLayer[]
  selectedId: string | null
  onSelect: (id: string | null) => void
  onPreview: (id: string, patch: Partial<DesignLayer>) => void
  onCommit: () => void
  showZones: boolean
  onDropFiles: (files: File[]) => void
  /** Ukuran/posisi sedang digeser (belum dilepas): efek bordir digambar cepat. */
  draft?: boolean
  className?: string
  /** Letak petunjuk di atas kanvas (mis. di bawah pilihan lengan yang menumpang di kanvas HP). */
  hintClassName?: string
}

/** Seretan lapisan: jarak titik sentuh ke pusat logo (cm) agar logo tidak melompat. */
interface Drag {
  id: string
  pointerId: number
  ox: number
  oy: number
}

export function Stage3D({ product, model, side, turn = 0, closeUp, colors, seams, reflective, bis, pockets, vest, shirt, cuts, jersey, polo, jaket, hoodie, sweater, lanyard, onOptionsFailed, fit, fitLinesOn = false, onCuts, loading, onSyncing, onSettled, onViewer, night = false, light = 1, layers, selectedId, onSelect, onPreview, onCommit, showZones, onDropFiles, draft = false, className, hintClassName }: Stage3DProps) {
  const wrap = useRef<HTMLDivElement>(null)
  const box = useRef<HTMLDivElement>(null)
  const kaosRef = useRef<Viewer3D | null>(null)
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [error, setError] = useState('')
  /** Naik setiap kali model yang gagal dimuat dicoba lagi. */
  const [attempt, setAttempt] = useState(0)
  const [assets, setAssets] = useState<LayerAssets>({ images: new Map() })
  const [jerseyArt, setJerseyArt] = useState(NO_JERSEY_ASSETS)
  const [readingArt, setReadingArt] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [dragOver, setDragOver] = useState(false)
  // Petunjuk cara memutar: hilang setelah kanvas pertama kali disentuh, atau setelah 6 detik (kanvas HP sempit)
  const [hintSeen, setHintSeen] = useState(false)
  useEffect(() => {
    if (status !== 'ready') return
    const t = setTimeout(() => setHintSeen(true), 6000)
    return () => clearTimeout(t)
  }, [status])
  const drag = useRef<Drag | null>(null)
  const press = useRef<{ pointerId: number; x: number; y: number; target: string | null; pocket: ItemId | null } | null>(null)
  /** Saku yang sedang diseret: jarak titik sentuh ke pusatnya (cm), dan titik sentuh terakhir (dihitung sekali per bingkai). */
  const pocketDrag = useRef<{ id: ItemId; pointerId: number; cermin: boolean; ox: number; oy: number; to: [number, number] | null; raf: number } | null>(null)
  /** Lengan yang sedang tampil di penampil (kaos, PDH); beda dengan model.sleeve = sedang diganti. */
  const [shownSleeve, setShownSleeve] = useState<string | undefined>(model.sleeve)
  const [syncing, setSyncing] = useState(false)
  const switching = (!!model.sleeve && shownSleeve !== model.sleeve) || syncing || !!loading

  /** Bajunya sudah muncul (putaran pembuka hanya sekali per penampil). */
  const entered = useRef(false)
  /** Warna yang sedang tampil di kain; kosong = belum pernah dipasang. */
  const shown = useRef<Record<string, string> | null>(null)
  /** Logo yang sudah pernah dipasang, dan yang sedang mendarat. */
  const seen = useRef<Set<string> | null>(null)
  const landing = useRef<ReturnType<typeof land>>(null)
  /** Kunci gambar & huruf (assetKey) yang sudah selesai dimuat. */
  const readyFor = useRef('')

  // Penampil 3D (three.js dimuat saat pertama kali). Ganti lengan tidak membuat penampil baru.
  const baseKey = `${model.viewer}|${model.kaosModel ?? ''}|${model.baseUrl}`
  useEffect(() => {
    const el = box.current
    if (!el) return
    let alive = true
    let kaos: Viewer3D | null = null
    let stopFraming = () => {}
    let stopSmooth = () => {}
    setStatus('loading')
    createViewer(el, model, { start: { vest, shirt, jersey, polo, jaket, hoodie, sweater, lanyard, pockets: pockets?.value, reflective, layers, cuts, seams } })
      .then((k) => {
        if (!alive) {
          k.dispose()
          return
        }
        kaos = k
        kaosRef.current = k
        entered.current = false
        stopFraming = keepFraming(k)
        const lighter = lightPrint(k)
        const smoother = keepSmooth(k)
        stopSmooth = () => {
          smoother()
          lighter()
        }
        setShownSleeve(k.getSleeve?.() ?? model.sleeve)
        setStatus('ready')
        onViewer?.(k)
      })
      .catch((err: unknown) => {
        if (!alive) return
        setError(err instanceof Error ? err.message : String(err))
        setStatus('error')
      })
    return () => {
      alive = false
      kaosRef.current = null
      shown.current = null
      seen.current = null
      landing.current?.leave()
      landing.current = null
      stopFraming()
      stopSmooth()
      if (kaos) onViewer?.(null)
      kaos?.dispose()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [baseKey, attempt])

  // Ganti lengan (kaos): muat model lengan itu, lalu desain digambar ulang di atlas barunya. PDH, kemeja, jersey & polo: bersama pilihan lainnya, di bawah
  const together = !!(model.shirt || model.jersey || model.polo || model.jaket || model.hoodie || model.sweater)
  useEffect(() => {
    const k = kaosRef.current
    const want = model.sleeve
    if (together) return
    if (status !== 'ready' || !k?.setSleeve || !want || k.getSleeve?.() === want) {
      if (status === 'ready' && want && k?.getSleeve?.() === want) setShownSleeve(want)
      return
    }
    let alive = true
    k.setSleeve(want)
      .then(() => alive && kaosRef.current === k && setShownSleeve(k.getSleeve?.() ?? want))
      .catch((err: unknown) => {
        if (!alive) return
        setError(err instanceof Error ? err.message : String(err))
        setStatus('error')
      })
    return () => {
      alive = false
    }
  }, [status, model.sleeve, together])

  // Saku (jas, rompi, PDH, kemeja, jaket): terpisah dari warna, jadi menyeret saku tidak menyusun ulang warna & bis.
  // Rompi, PDH, kemeja, jersey, polo, jaket, hoodie & sweater: pilihan lain ikut disamakan bila berbeda (Urungkan / Ulangi); memuat kerah & lengan perlu waktu, jadi dikerjakan berurutan.
  const placed = pockets?.value
  const want = useRef({ model, vest, shirt, jersey, polo, jaket, hoodie, sweater, pockets: placed, reflective, layers, cuts, seams })
  const chain = useRef<Promise<void>>(Promise.resolve())
  useEffect(() => {
    want.current = { model, vest, shirt, jersey, polo, jaket, hoodie, sweater, pockets: placed, reflective, layers, cuts, seams }
    const k = kaosRef.current
    if (!k || status !== 'ready') return
    if (model.vest ? vestApplied(k, model, vest) : model.jersey ? jerseyApplied(k, model, jersey) : model.polo ? poloApplied(k, model, polo) : model.jaket ? !syncing && jaketApplied(k, model, jaket) : model.hoodie ? !syncing && hoodieApplied(k, model, hoodie) : model.sweater ? !syncing && sweaterApplied(k, model, sweater) : !model.shirt || shirtApplied(k, model, shirt)) {
      if (model.shirt) {
        applyTapesAndPockets(k, model, want.current)
        setShownSleeve(k.getSleeve?.())
      } else if (model.jersey) {
        applyJerseyLook(k, model, jersey)
        setShownSleeve(k.getSleeve?.())
      } else if (model.polo) {
        applyPoloLook(k, model, polo)
        setShownSleeve(k.getSleeve?.())
      } else applyPocketsAndCuts(k, model, want.current)
      return
    }
    setSyncing(true)
    const job = chain.current
      .then(async () => {
        if (kaosRef.current !== k) return
        const w = want.current
        if (w.model.vest) await applyVest(k, w.model, w)
        else if (w.model.jersey) await applyJersey(k, w.model, w.jersey)
        else if (w.model.polo) await applyPolo(k, w.model, w.polo)
        else if (w.model.jaket) {
          await applyJaket(k, w.model, w)
          resumeTurn(k)
        } else if (w.model.hoodie) {
          await applyHoodie(k, w.model, w.hoodie)
          resumeTurn(k)
        } else if (w.model.sweater) {
          await applySweater(k, w.model, w.sweater)
          resumeTurn(k)
        }
        else await applyShirt(k, w.model, w)
      })
      .catch((err: unknown) => {
        console.warn(`Pilihan ${model.label} tidak termuat`, err)
        if (kaosRef.current !== k) return
        if (model.jersey) onOptionsFailed?.(jerseyShown(k))
        else if (model.polo) onOptionsFailed?.(poloShown(k))
        else if (model.jaket) onOptionsFailed?.(jaketShown(k))
        else if (model.hoodie) onOptionsFailed?.(hoodieShown(k))
        else if (model.sweater) onOptionsFailed?.(sweaterShown(k))
      })
      .then(() => {
        if (chain.current !== job) return
        if (together) setShownSleeve(k.getSleeve?.())
        setSyncing(false)
      })
    chain.current = job
    // Pita & lapisan dibaca saat dijalankan; perubahannya sendiri dipasang bersama gambarnya di bawah
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, model, vest, shirt, jersey, polo, jaket, hoodie, sweater, placed, cuts])
  useEffect(() => onSyncing?.(syncing), [syncing, onSyncing])

  // Kait & stopper lanyard: bentuknya dibuat langsung oleh penampilnya, tanpa memuat berkas
  useEffect(() => {
    const k = kaosRef.current
    if (k && status === 'ready' && model.lanyard) applyLanyard(k, model, lanyard)
  }, [status, model, lanyard])

  // Warna kain & garis jahitan (PDH: warna lidah punggung bergantung pada ada tidaknya lidah bahu; jersey: bagian kedua kerah pada kerah & berkas polanya)
  const colorKey = JSON.stringify([colors, seams, bis, shirt?.lidahBahu, jersey?.kerah, jersey?.pola?.collar, jersey?.pola?.collar2])
  useEffect(() => {
    const k = kaosRef.current
    if (!k || status !== 'ready') return
    const next = { colors, seams, bis, shirt, jersey }
    // Selama warnanya dipilih dengan menyeret (draft), kainnya langsung mengikuti
    if (shown.current && !draft && !calm()) return fadeColors(k, model, shown.current, next, (now) => (shown.current = now))
    applyColors(k, model, next)
    shown.current = slotColors(model, next)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, model, colorKey])

  // Garis jahitan & ujung bawah ikut membagi potongan warna: ukurannya di desain disamakan lagi dengan yang terpasang
  const seamKey = JSON.stringify(seams)
  useEffect(() => {
    const k = kaosRef.current
    if (!k || status !== 'ready' || switching || !cuts) return
    const id = requestAnimationFrame(() => {
      const now = refreshedCuts(k, model, cuts)
      if (now) onCuts?.(cuts, now)
    })
    return () => cancelAnimationFrame(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, switching, model, cuts, seamKey, shirt])

  // Cahaya malam (pratinjau pantulan pita reflektif)
  useEffect(() => {
    const k = kaosRef.current
    if (k && status === 'ready') k.setNightView?.(night)
  }, [status, night])

  // Ukuran penjahit: bentuk bajunya mengikuti angka. Alat potong menghitung titiknya di baju ukuran bawaan, jadi selama dipakai bentuknya kembali dulu.
  useEffect(() => {
    const k = kaosRef.current
    if (k && status === 'ready' && !switching) applyFit(k, model, fit, shirt, fitLinesOn)
  }, [status, switching, model, fit, shirt, fitLinesOn])

  // Garis ukur di atas kanvas, digambar ulang setiap kali bajunya berputar atau berubah
  const ruler = useRef<HTMLCanvasElement>(null)
  const view = useRef<View3D>('depan')
  useEffect(() => {
    view.current = closeUp ?? SIDE_VIEW[side]
  }, [closeUp, side])
  useEffect(() => {
    const k = kaosRef.current
    const c = ruler.current
    if (!k || !c || !fitLinesOn || status !== 'ready' || switching) return
    const ctx = c.getContext('2d')!
    const stop = onFitFrame(k, () => {
      const { clientWidth: w, clientHeight: h } = k.renderer.domElement
      const dpr = Math.min(2, window.devicePixelRatio || 1)
      if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) {
        c.width = Math.round(w * dpr)
        c.height = Math.round(h * dpr)
      } else ctx.clearRect(0, 0, c.width, c.height)
      paintFitLines(ctx, fitLines(k, model, fit, shirt, w, h), dpr)
    })
    k.requestRender()
    // Kaos tidak membingkai ulang sendiri saat kanvasnya mengecil (lembar menu di HP)
    const fitAgain = k.setViewNow ? null : new ResizeObserver(() => turnTo(k, view.current, 250))
    fitAgain?.observe(c)
    return () => {
      stop()
      fitAgain?.disconnect()
      ctx.clearRect(0, 0, c.width, c.height)
    }
  }, [status, switching, model, fit, shirt, fitLinesOn])

  // Terang panggung: pengali eksposur bawaan model (dibaca sekali saat siap)
  const baseExposure = useRef<number | null>(null)
  useEffect(() => {
    const k = kaosRef.current
    if (!k || status !== 'ready') return
    baseExposure.current ??= k.renderer.toneMappingExposure
    k.renderer.toneMappingExposure = baseExposure.current * light
    k.requestRender()
  }, [status, light])

  // Arah pandang mengikuti tombol sisi; jersey: kameranya juga dibingkai ulang saat ganti setelan / baju / celana
  const show = jersey?.tampil
  useEffect(() => {
    if (status !== 'ready' || !kaosRef.current) return
    const go = entered.current ? turnTo : turnIn
    entered.current = true
    go(kaosRef.current, closeUp ?? SIDE_VIEW[side])
  }, [status, side, turn, closeUp, show])

  // Gambar logo & font
  const assetKey = layers.map((l) => (l.type === 'image' ? `${l.blend ?? ''}${l.src.slice(-40)}` : l.type === 'text' ? `${l.font}${l.weight}` : '')).join('|')
  useEffect(() => {
    let alive = true
    const show = (a?: LayerAssets) => {
      if (!alive) return
      readyFor.current = assetKey
      setAssets((now) => a ?? { ...now })
    }
    // Sinyal lambat: tulisannya tetap tampil dulu dengan huruf bawaan
    const late = setTimeout(show, 1500)
    loadLayerAssets(layers, assets)
      .then(show)
      .finally(() => clearTimeout(late))
    return () => {
      alive = false
      clearTimeout(late)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [assetKey])

  // Jersey: gambar motif & berkas pola cutting (membaca berkasnya perlu beberapa detik)
  const artKey = jerseyAssetKey(jersey)
  useEffect(() => {
    const k = kaosRef.current
    if (!k || !jersey || status !== 'ready') return
    let alive = true
    setReadingArt(true)
    loadJerseyAssets(k, jersey, jerseyArt).then((a) => {
      if (!alive) return
      setJerseyArt(a)
      setReadingArt(false)
    })
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, artKey])

  // Gambar ulang atlas desain
  const zonesVisible = showZones || dragging
  const pocketId = pockets?.selectedId ?? null
  useEffect(() => {
    const k = kaosRef.current
    if (!k || status !== 'ready' || switching) return
    // Logo / teks yang baru dipasang: tunggu gambar & hurufnya siap, mendarat dulu, baru dicetak ke kain
    const fresh = seen.current ? layers.filter((l) => l.type !== 'pita' && !seen.current!.has(l.id)) : []
    if (fresh.length && readyFor.current !== assetKey) return
    seen.current = new Set([...(seen.current ?? []), ...layers.map((l) => l.id)])
    if (fresh.length === 1 && box.current && !calm() && !isTurning(k)) {
      landing.current?.leave()
      const fall = land(box.current, k, model, fresh[0]!, assets)
      landing.current = fall
      if (fall) k.controls.addEventListener('start', fall.skip)
    }
    let id = 0
    let alive = true
    const draw = () => {
      if (model.shirt) {
        // PDH & kemeja: pita reflektif & bis kain, termasuk potongan yang sedang diseret
        const vent = k.getVentilasi?.()
        const from = vent && vent.jenis !== 'tanpa' ? startVest(k, model, layers) : null
        applyTapes(k, model, { shirt, reflective, layers })
        if (from) onSettled?.(k, finishVest(k, model, from, layers))
      }
      drawDesign3D(k.designCtx, k.designCanvas.width, model, layers, assets, {
        fit,
        shirt,
        mask: k.maskImage,
        zones: zonesVisible ? product.printZones : [],
        selectedId,
        outlines: pocketId === null ? [] : k.letakSaku?.(pocketId).map((s) => s.tapak),
        viewer: k,
        jersey: model.jersey && { value: jersey, assets: jerseyArt },
        draft: draft || dragging,
      })
      k.updateDesign()
    }
    const fall = landing.current
    if (!fall) id = requestAnimationFrame(draw)
    else
      void fall.done.then(() => {
        k.controls.removeEventListener('start', fall.skip)
        if (!alive) return
        draw()
        landing.current = null
        // Bingkai berikutnya kainnya sudah bergambar
        requestAnimationFrame(() => requestAnimationFrame(fall.leave))
      })
    return () => {
      alive = false
      cancelAnimationFrame(id)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, switching, model, layers, assets, jersey, jerseyArt, selectedId, pocketId, placed, vest, shirt, reflective, zonesVisible, product.printZones, draft, dragging, fit])

  // ---- Sentuhan: ketuk logo / saku = pilih; seret logo / saku yang SUDAH dipilih = pindah; seret di tempat lain = putar;
  //      klik kanan / Shift + seret / dua jari = geser kanvas ----
  const onPointerDownCapture = (e: React.PointerEvent) => {
    setHintSeen(true)
    const k = kaosRef.current
    // Alat potong sedang dipakai: sentuhannya urusan penampil (menarik garis, menggeser titik, mewarnai)
    if (!k || e.button > 0 || drag.current || pocketDrag.current || switching || k.getModePotong?.()) return
    const hit = k.pick(e.clientX, e.clientY)
    const pola = hit?.pola ? sidePolaOf(hit.pola) : undefined
    const target = hit && pola ? layerAtCm(model, layers, pola, hit.xCm, hit.yCm) : null
    press.current = { pointerId: e.pointerId, x: e.clientX, y: e.clientY, target: target?.id ?? null, pocket: pockets && !target ? (hit?.saku ?? null) : null }
    // Saku (atau pita, celah, lidah punggung) yang sudah dipilih: seret langsung di baju
    if (hit && !target && pockets && hit.saku != null && hit.saku === pockets.selectedId && !e.shiftKey) {
      const body = k.pick(e.clientX, e.clientY, { badan: true })
      const spots = k.letakSaku?.(hit.saku) ?? []
      // Pita & celah punya beberapa bagian di tiap pola: pegang yang terdekat dari jari
      const spot =
        typeof hit.saku === 'number'
          ? spots[hit.cermin ? 1 : 0]
          : spots.filter((s) => s.pola === body?.pola).sort((a, b) => Math.hypot(a.x - body!.xCm, a.y - body!.yCm) - Math.hypot(b.x - body!.xCm, b.y - body!.yCm))[0]
      if (!body || !spot) return
      const same = body.pola === spot.pola
      pocketDrag.current = { id: hit.saku, pointerId: e.pointerId, cermin: !!hit.cermin, ox: same ? spot.x - body.xCm : 0, oy: same ? spot.y - body.yCm : 0, to: null, raf: 0 }
      k.controls.enabled = false
      wrap.current?.setPointerCapture(e.pointerId)
      return
    }
    // Logo belum dipilih: tekanan ini hanya memilih (saat dilepas) atau memutar baju (bila diseret)
    if (!hit || !target || target.id !== selectedId || target.locked || e.shiftKey) return
    const b = layerCm(model, target)
    drag.current = { id: target.id, pointerId: e.pointerId, ox: nearestCopy(target, hit.xCm - b.cx), oy: hit.yCm - b.cy }
    k.controls.enabled = false
    wrap.current?.setPointerCapture(e.pointerId)
    setDragging(true)
  }

  /** Satu langkah geser saku per bingkai gambar. */
  const stepPocket = () => {
    const d = pocketDrag.current
    if (!d?.to) return
    d.raf = 0
    const hit = kaosRef.current?.pick(...d.to, { badan: true })
    // Jas: hanya di kedua sisi depan (rompi & jaket juga di punggung, PDH juga di lengan); di atas pola lain sakunya diam di tempat terakhir
    const pola = hit?.pola && sidePolaOf(hit.pola)
    const allowed = model.shirt ? !!pola && (typeof d.id === 'number' || pola === 'belakang') : pola === 'depan' || (pola === 'belakang' && !!(model.vest || model.jaket))
    if (hit?.pola && allowed) pockets?.onDrag(d.id, { pola: hit.pola, x: hit.xCm + d.ox, y: hit.yCm + d.oy, cermin: d.cermin })
  }
  const endPocket = () => {
    const d = pocketDrag.current
    if (!d) return
    if (d.raf) {
      cancelAnimationFrame(d.raf)
      stepPocket()
    }
    pocketDrag.current = null
    if (kaosRef.current) kaosRef.current.controls.enabled = true
    if (d.to) onCommit()
  }

  const onPointerMove = (e: React.PointerEvent) => {
    const p = pocketDrag.current
    if (p && e.pointerId === p.pointerId) {
      // Ketukan biasa sering bergeser 1–2 piksel: baru dianggap menyeret setelah 4 piksel
      if (!p.to && press.current && Math.hypot(e.clientX - press.current.x, e.clientY - press.current.y) < 4) return
      p.to = [e.clientX, e.clientY]
      if (!p.raf) p.raf = requestAnimationFrame(stepPocket)
      return
    }
    const d = drag.current
    const k = kaosRef.current
    if (!d || !k || e.pointerId !== d.pointerId) return
    const hit = k.pick(e.clientX, e.clientY)
    const to = hit?.pola ? placeOf(hit.pola) : undefined
    const layer = layers.find((l) => l.id === d.id)
    if (!hit || !to || !layer) return
    if (to.side === layer.side && to.pola === layer.pola) {
      const p = cmToLayer(model, to, hit.xCm - d.ox, hit.yCm - d.oy)
      onPreview(d.id, { x: clamp(p.x, 0, 1), y: clamp(p.y, 0, 1) })
    } else {
      // Pindah ke pola lain (mis. dari dada ke lengan): ukuran cm dipertahankan, logo dipegang di tengah.
      const wFrom = polaWidth(model, layer)
      const wTo = polaWidth(model, to)
      d.ox = 0
      d.oy = 0
      const p = cmToLayer(model, to, hit.xCm, hit.yCm)
      onPreview(d.id, { ...to, x: clamp(p.x, 0, 1), y: clamp(p.y, 0, 1), w: (layer.w * wFrom) / wTo, ...(model.lanyard && lanyardDrop(model, layer, to.side)) })
    }
  }

  const onPointerUp = (e: React.PointerEvent) => {
    const wasPocket = pocketDrag.current?.pointerId === e.pointerId
    if (wasPocket) endPocket()
    const d = drag.current
    if (d && e.pointerId === d.pointerId) {
      drag.current = null
      if (kaosRef.current) kaosRef.current.controls.enabled = true
      setDragging(false)
      onCommit()
    } else if (!wasPocket && press.current && e.pointerId === press.current.pointerId && Math.hypot(e.clientX - press.current.x, e.clientY - press.current.y) < 6) {
      // Ketuk logo / saku = pilih; ketuk kain kosong = batal pilih
      onSelect(press.current.target)
      pockets?.onSelect(press.current.pocket)
    }
    if (press.current?.pointerId === e.pointerId) press.current = null
  }

  return (
    <div
      ref={wrap}
      className={cn(
        'relative min-h-0 touch-none overflow-hidden transition-colors duration-500 select-none',
        night && 'bg-[#0b0d12]',
        dragging ? 'cursor-grabbing' : 'cursor-grab',
        className,
      )}
      onPointerDownCapture={onPointerDownCapture}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) {
          e.preventDefault()
          setDragOver(true)
        }
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => {
        e.preventDefault()
        setDragOver(false)
        const files = [...e.dataTransfer.files].filter((f) => f.type.startsWith('image/'))
        if (files.length) onDropFiles(files)
      }}
    >
      <div ref={box} className={cn('absolute inset-0 transition-opacity duration-500', status === 'ready' ? 'opacity-100' : 'opacity-0')} />

      {fitLinesOn && <canvas ref={ruler} aria-hidden className="pointer-events-none absolute inset-0 size-full" />}

      {status === 'loading' && (
        <div className="absolute inset-0 grid place-items-center">
          <div className="flex flex-col items-center gap-3 text-sm text-muted-foreground">
            <span className="size-6 animate-spin rounded-full border-2 border-foreground/15 border-t-foreground" />
            Menyiapkan {model.label} 3D…
          </div>
        </div>
      )}
      {status === 'ready' && (switching || readingArt) && (
        <div className="pointer-events-none absolute inset-x-0 top-1/2 grid place-items-center">
          <span className="flex items-center gap-2 rounded-full border border-border bg-background/90 px-3.5 py-1.5 text-xs text-muted-foreground shadow-sm backdrop-blur">
            <span className="size-3.5 animate-spin rounded-full border-2 border-foreground/15 border-t-foreground" />
            Memuat {loading || (model.jersey ? (switching ? 'pilihan' : 'gambar') : model.vest || together ? 'pilihan' : 'lengan')}…
          </span>
        </div>
      )}
      {status === 'error' && (
        <div className="absolute inset-0 flex">
          <LoadFailed what={model.title} onRetry={() => setAttempt((n) => n + 1)}>
            Tekan Coba lagi. Kalau tetap tidak muncul, buka di HP atau komputer lain.
            <span className="mt-2 block text-[0.65rem] opacity-70">{error}</span>
          </LoadFailed>
        </div>
      )}
      {status === 'ready' && (
        <p
          className={cn(
            'pointer-events-none absolute top-2 left-1/2 w-max max-w-[calc(100%-1.5rem)] -translate-x-1/2 rounded-2xl bg-background/90 px-3 py-1 text-center text-[0.68rem] leading-snug text-balance text-muted-foreground transition-opacity duration-700',
            hintClassName,
            hintSeen && 'opacity-0',
          )}
        >
          {isTouch
            ? `Geser untuk memutar · dua jari untuk menggeser · ketuk ${model.vest ? 'logo, saku, atau pita' : pockets ? 'logo atau saku' : 'logo'} dulu untuk memindahkannya`
            : `Seret untuk memutar · klik kanan untuk menggeser · pilih ${model.vest ? 'logo, saku, atau pita' : pockets ? 'logo atau saku' : 'logo'} dulu untuk memindahkannya`}
        </p>
      )}

      {dragOver && (
        <div className="pointer-events-none absolute inset-3 grid place-items-center rounded-3xl border-2 border-dashed border-foreground/40 bg-background/70 text-sm font-medium backdrop-blur-sm">
          Lepaskan untuk memasang logo
        </div>
      )}
    </div>
  )
}
