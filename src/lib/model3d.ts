// ==========================================================
// Mockup 3D (kaos O-neck, kaos raglan, PDH, kemeja, jas almamater, rompi, jersey, kaos polo, jaket): peta sisi Studio → pola di
// atlas desain, titik cetak, garis jahitan badan, pilihan lengan, dan ukuran lapisan dalam cm.
// Penggambarannya ada di features/studio/render3d.ts.
//
// Atlas desain = satu kanvas persegi (sisi = info.atlas.sisi_cm: kaos 128/160/176 cm menurut
// lengan, PDH & kemeja 150 cm; x ke kanan, y ke bawah) berisi pola depan, belakang, lengan, dan potongan kecil.
// Lapisan Studio tetap memakai koordinat 0–1, relatif terhadap kotak pola sisinya.
//
// Kaos punya pilihan lengan (pendek, 3/4, panjang): tiap lengan = info (JSON) sendiri.
// modelVariant(model, lengan) memberi spesifikasi dengan info lengan itu.
// ==========================================================
import type { PrintZone, ViewSide } from '@/types'
import { isPiece, layerAspect, type BackFlap, type ClothBis, type CutLine, type Design, type DesignBis, type DesignCuts, type DesignLayer, type DesignJersey, type DesignPockets, type DesignPolo, type DesignJaket, type DesignHoodie, type DesignSweater, type DesignLanyard, type DesignReflective, type DesignShirt, type DesignVest, type HoodState, type JerseyCuff, type JerseyCut, type JerseyPart, type JerseyShow, type Join, type JoinEnd, type VestTape, type PocketArea, type PocketJoin, type PocketColorKey, type PocketEntry, type SavedBis, type ReflectiveLayer, type ReflectiveOrient, type Finish, type PatchStyle, type ReflectiveEdgePosition, type ReflectivePlacement, type ShirtHem, type StitchColor, type ThreadSize } from '@/lib/design'
import kaosPendek from '@/data/kaos/kaos_oneck.json'
import kaos34 from '@/data/kaos/kaos_oneck_34.json'
import kaosPanjang from '@/data/kaos/kaos_oneck_lp.json'
import raglanPendek from '@/data/kaos/kaos_oneck_rg.json'
import raglan34 from '@/data/kaos/kaos_oneck_rg34.json'
import raglanPanjang from '@/data/kaos/kaos_oneck_rglp.json'
import pdhRaw from '@/data/pdh.json'
import pdhGulung from '@/data/pdh_gl.json'
import pdhPendek from '@/data/pdh_pd.json'
import pdhAwal from '@/data/pdh_awal.json'
import kemejaRaw from '@/data/kemeja.json'
import kemejaTanpaManset from '@/data/kemeja_tm.json'
import kemejaPendek from '@/data/kemeja_pd.json'
import kemejaGulung from '@/data/kemeja_gl.json'
import kemejaAwal from '@/data/kemeja_awal.json'
import almaRaw from '@/data/alma.json'
import almaPockets from '@/data/alma_saku_awal.json'
import rompiRaw from '@/data/rompi.json'
import rompiAwal from '@/data/rompi_awal.json'
import jerseyRaw from '@/data/jersey.json'
import poloRaw from '@/data/polo.json'
import jaketRaw from '@/data/jaket.json'
import hoodieRaw from '@/data/hoodie.json'
import sweaterRaw from '@/data/sweater.json'
import lanyardRaw from '@/data/lanyard.json'

/** Nama pola di atlas (depan, belakang, lengan_kiri, lengan_kanan, kerah, manset_kiri, …). */
export type Pola = string
/** Bagian model kaos (PDH punya lebih banyak; lihat pdh3d.d.ts). */
export type Part = 'Badan' | 'LenganKanan' | 'LenganKiri' | 'Kerah'
export type View3D = 'depan' | 'belakang' | 'kiri' | 'kanan' | 'belahan' | 'kait'
/** Pilihan lengan (kaos3d.js 8+, pdh3d.js 5.1+, kemeja3d.js); 'gulung' = lengan panjang digulung (PDH & kemeja), 'tanpa_manset' = lengan panjang berkelim lurus (kemeja). */
export type SleeveId = 'tanpa_manset' | 'gulung' | 'pendek' | '34' | 'panjang'
export const SLEEVE_IDS: SleeveId[] = ['tanpa_manset', 'gulung', 'pendek', '34', 'panjang']
export const SLEEVE_LABEL: Record<SleeveId, string> = { tanpa_manset: 'Lengan panjang tanpa manset', gulung: 'Lengan digulung', pendek: 'Lengan pendek', '34': 'Lengan 3/4', panjang: 'Lengan panjang' }
/** Nama pendek untuk tombol di atas kanvas bila pilihannya lebih dari tiga (kanvas HP sempit). */
export const SLEEVE_SHORT: Record<SleeveId, string> = { tanpa_manset: 'Tanpa manset', gulung: 'Digulung', pendek: 'Pendek', '34': '3/4', panjang: 'Panjang' }
/** Informasi yang muncul di kanvas saat pilihan lengannya ditekan. */
export const SLEEVE_INFO: Partial<Record<SleeveId, string>> = { gulung: 'Mohon agar tidak menggulung lengan baju saat melaksanakan Shalat.' }
export const isSleeve = (v: unknown): v is SleeveId => SLEEVE_IDS.includes(v as SleeveId)
/** Sisi garis jahitan mendatar di badan: dada atau punggung. */
export type SeamSide = 'depan' | 'belakang'

/** Garis jahitan mendatar yang bisa diatur (pdh.json → pilihan.garis_jahitan). */
export interface SeamInfo {
  nama: string
  pola: Pola
  aktif_bawaan: boolean
  y_atas_pola_cm: number
  x_cm: [number, number]
  turun_cm: { bawaan: number; min: number; maks: number }
  bagian_warna: string
  /** Sambungan yang memang selalu ada (bahu belakang kemeja): tingginya tetap, hanya warna bagian atasnya yang bisa dipilih. */
  tetap?: boolean
}

export interface SeamState {
  on: boolean
  heightCm: number
  color: string | null
  yCm: number
  minCm: number
  maxCm: number
  pola: Pola
  part: string
  /** PDH: garis punggung yang mengikuti tepi celah ventilasi (tidak lurus di yCm). */
  menyatu?: boolean
}

export interface Model3DInfo {
  nama: string
  atlas: { sisi_cm: number }
  /** Kaos polo & jaket: kanvas desainnya hanya sebagian atlas ini, mulai dari pojok kiri atas. */
  kanvas?: { w_cm: number; h_cm: number }
  /** Kotak tiap pola di atlas: [x, y, lebar, tinggi] cm. */
  pola: Record<
    Pola,
    {
      rect_cm: [number, number, number, number]
      garis_tengah_x_cm?: number
      titik_leher_cm?: [number, number]
      titik_bahu_cm?: [number, number]
      /** Jersey: pola kaki celana letaknya miring; gambar di atasnya diputar sekian derajat supaya tegak saat dipakai. */
      putar_deg?: number
      /** Pola gabungan (depan jas = depan kanan + depan kiri): pola asli di dalamnya, untuk batas potong. */
      bagian?: Pola[]
    }
  >
  area_cetak: { id: string; nama: string; pola: Pola; x_cm: number; y_cm: number; w_cm: number; h_cm: number }[]
  model: { glb: string; glb_draco: string }
  /** Bagian warna model ini (mis. PDH lengan pendek tanpa Manset). */
  bagian?: { id: string }[]
  tekstur: Record<string, unknown>
  pilihan?: { garis_jahitan?: Partial<Record<SeamSide, SeamInfo>> }
  /** Garis tepi tiap pola (cm di atlas); hanya di data lengkap yang dimuat penampil. */
  garis_pola?: Record<Pola, [number, number][]>
  [key: string]: unknown
}
/** Nama lama (kaos3d.d.ts). */
export type KaosInfo = Model3DInfo

export interface PickHit3D {
  u: number
  v: number
  xCm: number
  yCm: number
  part: string
  pola: Pola | null
  point: { x: number; y: number; z: number }
  /** Hanya model dengan pilihan saku: id saku yang kena (rompi: juga id pita / 'ventilasi'), dan apakah itu sisi cerminnya. */
  saku?: ItemId | null
  cermin?: boolean
  /** Hanya model dengan potongan warna: nomor potongan kain yang kena (untuk warnaiPotongan). */
  potongan?: number | null
}

/** Yang bisa dipilih & diseret di baju: nomor saku, (rompi) id pita "p_1", 'ventilasi', atau (PDH) 'lidah_punggung'. */
export type ItemId = number | string

/** Letak satu sisi saku di atlas (cm): pusat, sudut (derajat), dan garis tepinya. */
export interface PocketSpot {
  pola: Pola
  x: number
  y: number
  sudut: number
  cermin: boolean
  tapak: [number, number][]
  /** Tempat yang dipakai beserta kampuhnya; jaket hanya menyebut `tapak`. */
  ruang?: [number, number][]
  /** PDH & kemeja, saku berwarna lebih dari satu: letak ujung tiap sambungan & ukuran tiap potongan kainnya (cm). */
  ukur?: Partial<Record<PocketJoin, JoinEnd[]>>
  potongan?: { kunci: PocketColorKey; warna: string; lebarCm: number; tinggiCm: number }[]
}
/** Potongan kain yang sedang tampil (getDaftarPotongan); `kotak` = ukuran terluar tanpa kampuh, `utuh` = seluruh polanya tidak terpotong. */
export interface CutPiece {
  id: number
  nomor: number
  nama: string
  pola: Pola
  warna: string | null
  x: number
  y: number
  kotak: { x: number; y: number; w: number; h: number }
  luasCm2: number
  tebalCm: number
  utuh: boolean
  /** PDH: kain di atas garis jahitan badan. Kosong = penampilnya tidak menyebutkan (kemeja). */
  atas?: boolean
}
/** Garis yang benar-benar dipotong, sudah dihaluskan & disambung sampai tepi kain (getGarisPotong). */
export interface CutPath {
  id: number
  pola: Pola
  titik: [number, number][]
  tertutup: boolean
  turunan: string | null
  jahit: CutLine['jahit']
  panjangCm: number
}
/** Alat potong yang sedang dipakai langsung di kanvas. */
export type CutTool = 'gambar' | 'geser' | 'warnai'
export interface CutToolOptions {
  warna?: string
  cermin?: boolean
  terus?: 'otomatis' | false
  saatBerubah?: (e: { jenis: string; garis?: number; selesai: boolean }) => void
  saatPilih?: (e: { garis: number; titik: number | null } | null) => void
  saatGagal?: (sebab: 'pendek' | 'luar' | 'penuh') => void
}
/** Perubahan satu saku untuk ubahSaku() / tambahSaku(). */
export type PocketPatch = Partial<Omit<PocketEntry, 'id' | 'warna' | 'sambungan'>> & { warna?: Record<string, string | null> | null; sambungan?: Partial<Record<PocketJoin, Partial<Join>>> | null; sisi?: 'kiri' | 'kanan' | 'keduanya' }

/** Titik 3D three.js (cukup yang dipakai situs). */
export interface Vec3Like {
  x: number
  y: number
  z: number
  set(x: number, y: number, z: number): unknown
}

/** Anggota penampil yang dipakai situs; kaos3d.js, pdh3d.js, kemeja3d.js, … sama-sama memenuhinya. */
export interface Viewer3D {
  info: Model3DInfo
  renderer: { domElement: HTMLCanvasElement; getPixelRatio(): number; toneMappingExposure: number }
  camera: { position: Vec3Like; aspect: number }
  /** OrbitControls: "start" = pengguna mulai menyeret. */
  controls: {
    enabled: boolean
    target: Vec3Like
    enablePan: boolean
    screenSpacePanning: boolean
    update(): boolean
    addEventListener(type: 'start' | 'change', fn: () => void): void
    removeEventListener(type: 'start' | 'change', fn: () => void): void
  }
  designCanvas: HTMLCanvasElement
  designCtx: CanvasRenderingContext2D
  /** Kemeja: ikut berubah saat lengan atau ujung bawahnya diganti. */
  /** Jersey: null sampai gambarnya selesai dimuat (tidak dipakai di sana). */
  maskImage: HTMLImageElement | HTMLCanvasElement | null
  setPartColor(part: string, hex: string | null): void
  updateDesign(): void
  /** `badan`: menembus saku ke kain badan di bawahnya (model dengan pilihan saku). */
  pick(clientX: number, clientY: number, opt?: { badan?: boolean }): PickHit3D | null
  /** Tampak dekat: 'belahan' = belahan samping kemeja, 'kait' = kait & stopper lanyard. */
  setView(name: View3D, ms?: number): void
  /** Pindah sudut pandang seketika (kaos3d.js, pdh3d.js 4.8+). */
  setViewNow?(name: View3D): void
  screenshot(opts?: { scale?: number; type?: string }): string
  requestRender(): void
  dispose(): void
  /** Hanya model yang punya garis jahitan badan (PDH). */
  setSeam?(side: SeamSide, opt: { on?: boolean; heightCm?: number; color?: string | null }): SeamState | null
  /** Rompi, PDH & kemeja: `yCm` = tinggi garisnya di atlas. */
  getSeam?(side: SeamSide): Pick<SeamState, 'on' | 'color' | 'yCm' | 'menyatu'> | null
  /** Jas almamater: bis (list tepi) timbul. Rompi: reflektif di tepi kain (jenis, letak, lebarCm). PDH: bis kain (ClothBis + potongannya). */
  setBis?(opt: Partial<Omit<ClothBis, 'sambungan'>> & { sambungan?: Partial<NonNullable<ClothBis['sambungan']>> } & { pieces?: ReflectivePiece[]; jenis?: 'tanpa' | 'reflektif'; letak?: Partial<DesignVest['bis']['letak']>; tunda?: boolean; aktif?: boolean; warna?: string; lebarCm?: number; sakuAtas?: boolean; sakuBawah?: boolean; bentukAtas?: 'U' | 'atas'; bentukBawah?: 'U' | 'atas'; lengan?: number; lenganLetakCm?: number; lenganJarakCm?: number }): unknown
  /** Hanya model dengan pilihan saku (jas almamater, rompi, PDH). null / false = tidak ada tempat, tidak ada yang berubah. */
  getSaku?(): PocketEntry[]
  /** Jaket: hasilnya ditunggu bila pustaka sakunya belum diunduh. */
  setSaku?(list: PocketEntry[] | null): unknown
  tambahSaku?(opt?: PocketPatch): number | null
  ubahSaku?(id: number, opt: PocketPatch): boolean
  geserSaku?(id: ItemId, to: { pola: Pola; x: number; y: number; cermin?: boolean }): unknown
  hapusSaku?(id: ItemId): boolean
  letakSaku?(id: ItemId): PocketSpot[]
  getAreaCetak?(): PocketArea[]
  /** Hanya rompi (rompi3d.js 1.6); kain, kerah, lidah bahu & ventilasi juga PDH (pdh3d.js 6.5). false = tidak muat / dibatalkan pilihan yang lebih baru. */
  getKain?(): string
  setKain?(id: string): unknown
  getKerah?(): string
  setKerah?(id: string): Promise<boolean>
  getTinggiKerah?(): number | null
  setTinggiKerah?(cm: number | null): Promise<number | null>
  getDepan?(): DesignVest['depan'] & { jumlahKancing: number }
  setDepan?(opt: Partial<DesignVest['depan']>): unknown
  getKupluk?(): { keadaan: HoodState } | null
  setKupluk?(opt: { keadaan: HoodState } | null): Promise<unknown>
  getLidahBahu?(): boolean
  setLidahBahu?(on: boolean): boolean
  getBelahan?(): boolean
  setBelahan?(on: boolean): boolean
  getVentilasi?(): DesignVest['ventilasi'] & { masuk: number; turun?: number }
  setVentilasi?(opt: VentPatch): boolean
  /** Hanya PDH: lidah punggung. false = tidak muat. `geser` = bergeser sekian cm dari letak pilihannya karena tempat itu terpakai. */
  getLidahPunggung?(): BackFlap & { geser: number }
  setLidahPunggung?(opt: Partial<BackFlap>): boolean
  getBis?(): DesignVest['bis'] & { lebarKerahCm: number }
  getPita?(): VestTape[]
  setPita?(list: VestTape[] | null): VestTape[]
  tambahPita?(opt: TapePatch): string | null
  ubahPita?(id: string, opt: TapePatch): boolean
  hapusPita?(id: string): boolean
  ukuranPita?(id: string): TapeSize | null
  /** Hanya PDH 5.2+: pita reflektif. Pratinjau cahaya malam: PDH & rompi. */
  setReflective?(opt: Partial<DesignReflective> & { pieces?: ReflectivePiece[] }): void
  setNightView?(on: boolean): void
  /** Hanya model yang kanvasnya bisa digeser (PDH). */
  setDragMode?(mode: 'putar' | 'geser'): void
  /** Hanya model dengan efek teknik (PDH 4.8+): kosongkan kanvas desain + efeknya. */
  clearDesign?(): void
  /** Hanya model dengan efek teknik: gambar satu lapisan beserta efek sablon/bordirnya. */
  drawLayer?(src: CanvasImageSource, opt: DrawLayerOptions): boolean
  /** Hanya kemeja (kemeja3d.js 1.3.1): ujung bawah. */
  setUjungBawah?(opt: Partial<Pick<ShirtHem, 'bentuk' | 'tambahCm' | 'belahanCm'>> | null): unknown
  getUjungBawah?(): ShirtHem
  /** Garis tepi tiap pola (cm di atlas) yang sedang dipakai: kemeja menurut lengan & ujung bawahnya, rompi menurut kerahnya. Model lain: info.garis_pola. */
  getGarisPola?(): Record<Pola, [number, number][]>
  /** Potongan warna (rompi, PDH & kemeja). Nomor garis tetap sama setelah setPotongan(); tambahBentukPotong() = null bila garisnya sudah penuh. */
  setPotongan?(opt: Pick<DesignCuts, 'garis' | 'warna'> | null): unknown
  getPotongan?(): Pick<DesignCuts, 'garis' | 'warna'>
  ubahGarisPotong?(id: number, opt: Partial<Omit<CutLine, 'id' | 'bis'>> & { bis?: Partial<NonNullable<CutLine['bis']>> | null }): boolean
  hapusGarisPotong?(id: number): boolean
  warnaiPotongan?(id: number, hex: string | null, opt?: { cermin?: boolean; terus?: boolean }): number[]
  tambahBentukPotong?(id: string, opt?: { warna?: string }): number[] | null
  hapusBentukPotong?(id: string): boolean
  getGarisPotong?(): CutPath[]
  getDaftarPotongan?(): CutPiece[]
  getPeringatanPotong?(): { jenis: 'tajam' | 'sempit'; garis?: number; potongan?: number; pesan: string }[]
  lukisPotongan?(ctx: CanvasRenderingContext2D, opt?: { sisi?: number; alfa?: number }): void
  /** `mode` kosong (undefined) = alatnya tetap, hanya pilihannya yang berubah. */
  setModePotong?(mode: CutTool | null | undefined, opt?: CutToolOptions): CutTool | null
  getModePotong?(): CutTool | null
  /** Garis & titik yang sedang dipegang. Titik yang baru lahir saat garisnya diseret tidak dikabarkan lewat saatPilih. */
  getPilihanPotong?(): { garis: number; titik: number | null } | null
  pilihGarisPotong?(id: number | null, titik?: number | null): void
  hapusTitikPotong?(id: number, titik: number): boolean
  sudutTitikPotong?(id: number, titik: number): boolean
  /** Selesai saat kartu grafisnya siap menampilkan potongan warna & saku berwarna lebih dari satu. */
  siapkanPotong?(): Promise<unknown>
  /** Kaos (7+), PDH & kemeja: lengan aktif & penggantinya (info, masker, ukuran kanvas ikut berganti). */
  getSleeve?(): SleeveId
  setSleeve?(id: SleeveId): Promise<unknown>
  /** Hanya jersey (jersey3d.js 1.2). Kerah, potongan & ujung lengan memuat berkas; permintaan yang lebih baru membatalkan yang lama. */
  getNeck?(): string
  setNeck?(id: string): Promise<unknown>
  getCut?(): JerseyCut
  setCut?(id: JerseyCut): Promise<unknown>
  getCuff?(): JerseyCuff
  setCuff?(id: JerseyCuff): Promise<unknown>
  getShow?(): JerseyShow
  setShow?(id: JerseyShow, ms?: number): void
  setTuck?(on: boolean): void
  setDrawstring?(on: boolean): void
  /** Hanya kaos polo (polo3d.js 1.1), ujung lengannya lewat getCuff / setCuff. Permintaan yang lebih baru membatalkan yang lama. */
  getOpening?(): string
  setOpening?(id: string): Promise<unknown>
  getFabric?(): string
  setFabric?(id: string): Promise<unknown>
  getPocket?(): boolean
  setPocket?(on: boolean): Promise<unknown>
  setStripe?(part: 'Kerah' | 'Manset', hex: string | null): void
  /** Hanya jaket (jaket3d.js 1.1). Pilihannya memuat berkas; permintaan yang lebih baru menang. */
  getPilihan?(): DesignJaket
  setPilihan?(opt: Partial<DesignJaket>): Promise<DesignJaket>
  /** Hanya jaket: unduh pustaka saku; perlu sebelum memasang jenis selain saku bawaannya. */
  siapkanSaku?(): Promise<unknown>
  /** Motif penuh satu bagian; `skala` 1 = pas menutup, x & y = geseran (cm). */
  drawMotif?(bagian: JerseyPart, gambar: CanvasImageSource, opt?: { skala?: number; x?: number; y?: number }): boolean
  /** Baca satu berkas yang disusun menurut pola cutting toko; melempar pesan yang bisa ditampilkan ke pembeli. */
  readPattern?(file: File): Promise<PatternRead>
  drawPattern?(p: PatternRead): boolean
  /** Kaos 9.0 / PDH 5.4: pilihan yang punya model gantung tampil di gantungan kayu ZY CLOTHES. */
  isHanging?(): boolean
  /** Seret di kanvas saat tergantung: 'putar' di kait atau 'geser' di rel. */
  setSwingMode?(mode: SwingMode): void
  getSwingMode?(): SwingMode
}

export type SwingMode = 'putar' | 'geser'

/** Hasil readPattern() jersey, langsung dipakai drawPattern(). */
export interface PatternRead {
  potongan: JerseyCut
  jenisKerah: string
  kerah: string | null
  kerah2: string | null
  /** Seluruh bagian baju di letak bidang desainnya, selebar `w` cm. */
  canvas: HTMLCanvasElement
  w: number
}

/** Perubahan ventilasi punggung rompi & PDH (setVentilasi). */
export type VentPatch = { jenis?: DesignVest['ventilasi']['jenis']; warna?: string; utuh?: { y: number }; lurus?: { y: number }; lancip?: { y: number }; tegak?: Partial<DesignVest['ventilasi']['tegak']> }
/** Perubahan satu pita rompi (tambahPita, ubahPita). */
export type TapePatch = Partial<Omit<VestTape, 'id' | 'tepi' | 'sambungan'>> & { tepi?: Partial<VestTape['tepi']>; sambungan?: Partial<NonNullable<VestTape['sambungan']>> }
/** Hasil ukuranPita(): batas penggeser, dan sekian cm pitanya digeser penampil supaya tidak menimpa bagian lain. */
export interface TapeSize {
  batas: { letak: [number, number]; panjang?: [number, number] }
  lebarTotal: number
  geser: number
  naik: number
  masuk?: number
  bawah?: number
  tepiBahu?: boolean
}

export interface DrawLayerOptions {
  /** Titik tengah & ukuran (cm di atlas), putaran (derajat), pola = batas potong. */
  x: number
  y: number
  w: number
  h?: number
  rot?: number
  pola?: Pola
  technique?: Finish
  colors?: StitchColor[]
  threadSize?: ThreadSize
  patch?: Partial<PatchStyle> & { marginMm?: number; borderMm?: number }
  /** Selama ukuran digeser: efek lama direntang (cepat). */
  draft?: boolean
}

/** Slot warna produk 3D. `fabric` = ikut "warna dasar kain" dari Dasbor Admin. */
export interface Model3DSlot {
  key: string
  label: string
  default: string
  fabric: boolean
  /**
   * Selama belum diberi warna sendiri, bagian ini mengikuti warna badan ('body'), kain badan paling atas
   * ('top' = di atas garis jahitan bila ada, selain itu badan), kupluk ('hood'), lengan ('sleeves'),
   * lidah bahu ('epaulette'; tanpa lidah bahu = badan), (jersey) celana ('shorts') & bawaan kerahnya ('neck'), atau
   * (kaos polo) kerah ('collar') & (jaket) saku ('pocket').
   */
  follow?: 'body' | 'top' | 'hood' | 'sleeves' | 'epaulette' | 'shorts' | 'neck' | 'collar' | 'pocket'
}

export interface Model3DSpec {
  /** Kata untuk pesan di layar ("Menyiapkan kaos 3D…"). */
  label: string
  /** Judul pendek ("Kaos 3D"). */
  title: string
  /** Modul penampil yang dipakai. */
  viewer: 'kaos' | 'pdh' | 'kemeja' | 'alma' | 'rompi' | 'jersey' | 'polo' | 'jaket' | 'hoodie' | 'sweater' | 'lanyard'
  /** Folder aset model di public/ (diawali "/", disesuaikan dengan BASE_URL saat dimuat). */
  baseUrl: string
  info: Model3DInfo
  /** Slot warna produk (urutan tampil di panel Warna). */
  slots: Model3DSlot[]
  /** Bagian model yang diwarnai oleh tiap slot warna. */
  parts: Record<string, string[]>
  /** Titik cetak yang dipakai: nama & harga bawaan per id area_cetak (yang tidak ada di sini tidak ditampilkan). */
  zoneMeta: Record<string, { name: string; price: number }>
  /** Penampilnya bisa menampilkan efek teknik (sablon DTF/plastisol, bordir, bordir 3D, emblem). */
  effects: boolean
  /** Bisa diberi pita reflektif (PDH 5.2). */
  reflective?: boolean
  /** Bisa diberi bis (list tepi) timbul (jas almamater). */
  bis?: boolean
  /** Badan & lengannya bisa dibagi garis potong, tiap potongan dengan warna sendiri (PDH & kemeja; penampilnya punya setPotongan). */
  cuts?: boolean
  /** Sakunya bisa dipilih & digeser: susunan awalnya (jas almamater, rompi, PDH, kemeja, jaket). */
  pockets?: DesignPockets
  /** PDH & kemeja: susunan saku awal tiap lengan (letaknya di atlas sedikit berbeda); `pockets` = milik lengan yang dipakai. */
  sleevePockets?: Partial<Record<SleeveId, DesignPockets>>
  /** Jenis saku saat "Tambah saku" ditekan (kosong = lihat newPocketKind). */
  newPocket?: string
  /** Bahannya pilihan kain modelnya sendiri (info.kain), bukan daftar bahan toko; tambahan harganya dari Dasbor Admin. */
  ownFabrics?: boolean
  /** Rompi: kain, kerah, tengah depan, kupluk, ventilasi, pita, … yang bisa dipilih; ini susunan awalnya. */
  vest?: DesignVest
  /** PDH & kemeja: kerah, bis kain, dan pilihan khususnya masing-masing (yang tidak ada di sini tidak ditampilkan); ini susunan awalnya. */
  shirt?: DesignShirt
  /** Jersey: satu setel / baju / celana, kerah, potongan, motif, …; ini susunan awalnya. Semua gambarnya ikut tercetak (printing). */
  jersey?: DesignJersey
  /** Kaos polo: bagian depan, bahan, ujung lengan, saku & garis rajutan; ini susunan awalnya. */
  polo?: DesignPolo
  /** Jaket: kain, ketebalan, kerah, kupluk, ujung lengan & bagian bawah; ini susunan awalnya. */
  jaket?: DesignJaket
  /** Hoodie: jumper / resleting & cara kupluknya diperlihatkan; ini susunan awalnya. */
  hoodie?: DesignHoodie
  /** Sweater: tanpa saku / saku kanguru; ini susunan awalnya. */
  sweater?: DesignSweater
  /** Lanyard: kait & stopper; ini susunan awalnya. Semua gambarnya ikut tercetak (printing), dan dipesan per buah tanpa ukuran. */
  lanyard?: DesignLanyard
  /** Nama keempat sisinya bila bukan Depan, Belakang, Kiri, Kanan (lihat sideName di catalog.ts). */
  sideNames?: Record<ViewSide, string>
  /** Kaos: model yang dibuka penampil ('kaos' = O-neck, 'raglan'). */
  kaosModel?: 'kaos' | 'raglan'
  /** Info tiap pilihan lengan (`info` = lengan bawaan). Kosong = tanpa pilihan lengan. */
  variants?: Partial<Record<SleeveId, Model3DInfo>>
  /** Lengan bawaan bila desain belum memilih (tanpa ini: lengan pertama). */
  defaultSleeve?: SleeveId
  /** Lengan yang dipakai `info` (diisi modelVariant). */
  sleeve?: SleeveId
}

export const SIDE_POLA: Record<ViewSide, Pola> = { front: 'depan', back: 'belakang', left: 'lengan_kiri', right: 'lengan_kanan' }
export const POLA_SIDE: Partial<Record<Pola, ViewSide>> = {
  depan: 'front',
  belakang: 'back',
  lengan_kiri: 'left',
  lengan_kanan: 'right',
  // Jas: depan terbelah dua pola, keduanya tampil sebagai satu sisi depan
  depan_kanan: 'front',
  depan_kiri: 'front',
  // Jersey: tiap kaki celana satu pola depan & satu pola belakang
  celana_depan_kanan: 'front',
  celana_depan_kiri: 'front',
  celana_belakang_kanan: 'back',
  celana_belakang_kiri: 'back',
}

/** Tempat sebuah lapisan / titik cetak: sisinya, dan (jersey) pola kaki celananya. */
export interface Place {
  side: ViewSide
  pola?: Pola
}
/** Pola kaki celana jersey: pola sendiri di sisi yang sama dengan badannya. */
export const isShorts = (pola?: Pola) => !!pola?.startsWith('celana_')
/** Tempat di pola hasil sentuh; undefined = pola yang tidak bisa diberi gambar (kerah, karet, …). */
export const placeOf = (pola: Pola): Place | undefined => {
  const side = POLA_SIDE[pola]
  return side && { side, pola: isShorts(pola) ? pola : undefined }
}

/** Pola sisi Studio untuk pola hasil sentuh (depan_kiri jas → depan). */
export const sidePolaOf = (pola: Pola): Pola | undefined => {
  const side = POLA_SIDE[pola]
  return isShorts(pola) ? pola : side && SIDE_POLA[side]
}

/** Pola sisi atau tempat ini; rompi tidak punya pola samping, jadi tampak kiri & kanan memakai pola depan. */
export const polaFor = (model: Model3DSpec, at: ViewSide | Place): Pola => {
  const { side, pola }: Place = typeof at === 'string' ? { side: at } : at
  return pola && model.info.pola[pola] ? pola : model.info.pola[SIDE_POLA[side]] ? SIDE_POLA[side] : 'depan'
}
/** Putaran polanya di atlas (derajat): ditambahkan ke putaran gambar di atasnya. */
export const polaTurn = (model: Model3DSpec, at: Place) => model.info.pola[polaFor(model, at)]?.putar_deg ?? 0
/** Sisi tempat gambar dipasang saat `side` sedang tampil (sisi tanpa pola → depan). */
export const drawSideOf = (model: Model3DSpec | undefined, side: ViewSide): ViewSide => (!model || model.info.pola[SIDE_POLA[side]] ? side : 'front')

/** Pola asli untuk batas potong satu lapisan: pola gabungan → bagian yang memuat titik tengahnya. */
export function clipPola(model: Model3DSpec, at: Place, xCm: number): Pola {
  const pola = polaFor(model, at)
  const parts = model.info.pola[pola]?.bagian
  if (!parts?.length) return pola
  let best = parts[0]!
  let bestD = Infinity
  for (const id of parts) {
    const [x, , w] = model.info.pola[id]!.rect_cm
    const d = xCm < x ? x - xCm : xCm > x + w ? xCm - x - w : 0
    if (d < bestD) [best, bestD] = [id, d]
  }
  return best
}
export const SIDE_VIEW: Record<ViewSide, View3D> = { front: 'depan', back: 'belakang', left: 'kiri', right: 'kanan' }

/** area_cetak (cm di atlas) → titik cetak persen terhadap kotak pola sisinya. */
export function zones3d(model: Model3DSpec): PrintZone[] {
  const { info } = model
  const zones: PrintZone[] = []
  for (const a of info.area_cetak) {
    const meta = model.zoneMeta[a.id]
    const side = POLA_SIDE[a.pola]
    if (!meta || !side) continue
    const pola = isShorts(a.pola) ? a.pola : undefined
    const [rx, ry, rw, rh] = info.pola[pola ?? SIDE_POLA[side]].rect_cm
    zones.push({
      id: `z3_${a.id}`,
      name: meta.name,
      side,
      ...(pola && { pola }),
      price: meta.price,
      x: ((a.x_cm + a.w_cm / 2 - rx) / rw) * 100,
      y: ((a.y_cm + a.h_cm / 2 - ry) / rh) * 100,
      width: (a.w_cm / rw) * 100,
      height: (a.h_cm / rh) * 100,
      maxSizeCm: /\(([^)]+)\)/.exec(a.nama)?.[1] ?? ((model.jersey || model.polo || model.jaket || model.hoodie || model.sweater) && `${a.w_cm}×${a.h_cm} cm`),
      enableAutoClipping: true,
    })
  }
  return zones
}

const asInfo = (raw: unknown) => raw as Model3DInfo

/** Titik cetak kaos (O-neck & raglan). Area A4 di JSON tidak ditampilkan; lengan bawah hanya ada di lengan 3/4 & panjang. */
const KAOS_ZONES: Model3DSpec['zoneMeta'] = {
  dada_kiri: { name: 'Dada Kiri', price: 15000 },
  dada_kanan: { name: 'Dada Kanan', price: 15000 },
  depan_a3: { name: 'Depan penuh', price: 35000 },
  tengkuk: { name: 'Tengkuk', price: 10000 },
  punggung_a3: { name: 'Punggung penuh', price: 45000 },
  lengan_kiri: { name: 'Lengan Kiri', price: 15000 },
  lengan_kanan: { name: 'Lengan Kanan', price: 15000 },
  lengan_kiri_bawah: { name: 'Lengan Kiri Bawah', price: 20000 },
  lengan_kanan_bawah: { name: 'Lengan Kanan Bawah', price: 20000 },
}

export const KAOS_ONECK: Model3DSpec = {
  label: 'kaos',
  title: 'Kaos O-neck 3D',
  viewer: 'kaos',
  kaosModel: 'kaos',
  baseUrl: '/models/kaos-oneck/',
  info: asInfo(kaosPendek),
  variants: { pendek: asInfo(kaosPendek), '34': asInfo(kaos34), panjang: asInfo(kaosPanjang) },
  slots: [
    { key: 'body', label: 'Badan', default: '#ffffff', fabric: true },
    { key: 'sleeves', label: 'Lengan', default: '#ffffff', fabric: true },
    { key: 'trim', label: 'Kerah rib', default: '#ffffff', fabric: true },
  ],
  parts: { body: ['Badan'], sleeves: ['LenganKanan', 'LenganKiri'], trim: ['Kerah'] },
  effects: false,
  zoneMeta: KAOS_ZONES,
}

/** Raglan mulai dari badan putih dengan lengan & kerah abu-abu muda, agar potongannya langsung terlihat. */
export const RAGLAN_GREY = '#cfd1d4'

/** Kaos raglan: produk sendiri (lengan menyambung sampai kerah; pelanggan bebas mengganti warnanya). */
export const KAOS_RAGLAN: Model3DSpec = {
  label: 'kaos raglan',
  title: 'Kaos Raglan 3D',
  viewer: 'kaos',
  kaosModel: 'raglan',
  baseUrl: '/models/kaos-oneck/',
  info: asInfo(raglanPendek),
  variants: { pendek: asInfo(raglanPendek), '34': asInfo(raglan34), panjang: asInfo(raglanPanjang) },
  slots: [
    { key: 'body', label: 'Badan', default: '#ffffff', fabric: true },
    { key: 'sleeves', label: 'Lengan & bahu', default: RAGLAN_GREY, fabric: false },
    { key: 'trim', label: 'Kerah rib', default: RAGLAN_GREY, fabric: false },
  ],
  parts: { body: ['Badan'], sleeves: ['LenganKanan', 'LenganKiri'], trim: ['Kerah'] },
  effects: false,
  zoneMeta: KAOS_ZONES,
}

/** Semua bagian PDH (termasuk kancing) mulai putih polos; warnanya dipilih pelanggan sendiri. */
const PDH_FABRIC = '#ffffff'

/**
 * Susunan awal PDH (kerah kemeja, lidah bahu terpasang, dua saku dada), hasil snapshotShirt() + snapshotPockets()
 * dari penampil untuk tiap lengan. Buat ulang bila paket PDH-nya diperbarui.
 */
const PDH_AWAL = pdhAwal as unknown as { shirt: DesignShirt; pockets: Partial<Record<SleeveId, DesignPockets>> }

/** Data lengan lain: yang sama untuk semua lengan (kerah, jenis saku, kain, …) diambil dari pdh.json. */
const pdhSleeve = (raw: { saku: object }) => asInfo({ ...pdhRaw, ...raw, saku: { ...pdhRaw.saku, ...raw.saku } })

/** PDH (penampil 6.5). Susunan awalnya sama dengan PDH sebelumnya, jadi desain lama tampil seperti biasa. */
export const PDH_LENGAN_PANJANG: Model3DSpec = {
  label: 'PDH',
  title: 'PDH 3D',
  viewer: 'pdh',
  // Folder memakai nomor versi: berkas lama yang tersimpan di browser pengunjung tidak tercampur
  baseUrl: '/models/pdh-6.5/',
  info: asInfo(pdhRaw),
  variants: { panjang: asInfo(pdhRaw), gulung: pdhSleeve(pdhGulung), pendek: pdhSleeve(pdhPendek) },
  defaultSleeve: 'panjang',
  slots: [
    { key: 'body', label: 'Badan', default: PDH_FABRIC, fabric: true },
    { key: 'sleeves', label: 'Lengan', default: PDH_FABRIC, fabric: true },
    { key: 'strap', label: 'Tali pengait lengan', default: PDH_FABRIC, fabric: true, follow: 'sleeves' },
    { key: 'collar', label: 'Kerah', default: PDH_FABRIC, fabric: true },
    { key: 'cuffs', label: 'Manset', default: PDH_FABRIC, fabric: true },
    { key: 'pocket', label: 'Saku', default: PDH_FABRIC, fabric: true },
    { key: 'flap', label: 'Tutup saku', default: PDH_FABRIC, fabric: true },
    { key: 'epaulette', label: 'Lidah bahu', default: PDH_FABRIC, fabric: true },
    { key: 'backFlap', label: 'Lidah punggung', default: PDH_FABRIC, fabric: true, follow: 'epaulette' },
    { key: 'zipper', label: 'Ritsleting', default: '#ffffff', fabric: false, follow: 'body' },
    { key: 'buttons', label: 'Kancing', default: '#ffffff', fabric: false },
    { key: 'snaps', label: 'Kepala ritsleting & kancing besi', default: '#b4b5b8', fabric: false },
  ],
  parts: {
    body: ['Badan'],
    sleeves: ['LenganKanan', 'LenganKiri'],
    strap: ['TaliLengan'],
    collar: ['Kerah'],
    cuffs: ['Manset'],
    pocket: ['Saku'],
    flap: ['TutupSaku'],
    epaulette: ['LidahBahu'],
    backFlap: ['LidahPunggung'],
    zipper: ['Ritsleting'],
    buttons: ['Kancing'],
    snaps: ['Kepala'],
  },
  effects: true,
  reflective: true,
  cuts: true,
  pockets: PDH_AWAL.pockets.panjang,
  sleevePockets: PDH_AWAL.pockets,
  shirt: PDH_AWAL.shirt,
  zoneMeta: {
    atas_saku_kiri: { name: 'Atas Saku Kiri', price: 10000 },
    atas_saku_kanan: { name: 'Atas Saku Kanan', price: 10000 },
    saku_kiri: { name: 'Saku Kiri', price: 15000 },
    saku_kanan: { name: 'Saku Kanan', price: 15000 },
    lengan_kiri: { name: 'Lengan Kiri', price: 15000 },
    lengan_kanan: { name: 'Lengan Kanan', price: 15000 },
    punggung_atas: { name: 'Punggung Atas', price: 25000 },
    punggung: { name: 'Punggung', price: 45000 },
  },
}

/** Susunan awal kemeja (kerah kemeja, satu saku dada kiri) untuk tiap lengan, dibuat dengan cara yang sama dengan PDH_AWAL. */
const KEMEJA_AWAL = kemejaAwal as unknown as { shirt: DesignShirt; pockets: Partial<Record<SleeveId, DesignPockets>> }
const kemejaSleeve = (raw: { saku: object }) => asInfo({ ...kemejaRaw, ...raw, saku: { ...kemejaRaw.saku, ...raw.saku } })

/** Kemeja kantor (kemeja3d.js 1.3.1): semua bagian kain mengikuti warna badan sampai diberi warna sendiri. Tanpa gantungan & frame 360. */
export const KEMEJA_KANTOR: Model3DSpec = {
  label: 'kemeja',
  title: 'Kemeja 3D',
  viewer: 'kemeja',
  // Folder memakai nomor versi: berkas lama yang tersimpan di browser pengunjung tidak tercampur
  baseUrl: '/models/kemeja-1.3.1/',
  info: asInfo(kemejaRaw),
  variants: { panjang: asInfo(kemejaRaw), tanpa_manset: kemejaSleeve(kemejaTanpaManset), gulung: kemejaSleeve(kemejaGulung), pendek: kemejaSleeve(kemejaPendek) },
  defaultSleeve: 'panjang',
  slots: [
    { key: 'body', label: 'Badan', default: '#ffffff', fabric: true },
    { key: 'sleeves', label: 'Lengan', default: '#ffffff', fabric: true, follow: 'body' },
    { key: 'strap', label: 'Tali pengait lengan', default: '#ffffff', fabric: true, follow: 'sleeves' },
    { key: 'collar', label: 'Kerah', default: '#ffffff', fabric: true, follow: 'body' },
    { key: 'cuffs', label: 'Manset', default: '#ffffff', fabric: true, follow: 'sleeves' },
    { key: 'pocket', label: 'Saku', default: '#ffffff', fabric: true, follow: 'body' },
    { key: 'flap', label: 'Tutup saku', default: '#ffffff', fabric: true, follow: 'body' },
    { key: 'buttons', label: 'Kancing', default: '#ffffff', fabric: false },
    { key: 'snaps', label: 'Kancing besi saku', default: '#b4b5b8', fabric: false },
  ],
  parts: {
    body: ['Badan'],
    sleeves: ['LenganKanan', 'LenganKiri'],
    strap: ['TaliLengan'],
    collar: ['Kerah'],
    cuffs: ['Manset'],
    pocket: ['Saku'],
    flap: ['TutupSaku'],
    buttons: ['Kancing'],
    snaps: ['Kepala'],
  },
  effects: true,
  cuts: true,
  pockets: KEMEJA_AWAL.pockets.panjang,
  sleevePockets: KEMEJA_AWAL.pockets,
  newPocket: 'kemeja',
  ownFabrics: true,
  shirt: KEMEJA_AWAL.shirt,
  zoneMeta: {
    atas_saku_kiri: { name: 'Atas Saku Kiri', price: 10000 },
    dada_kanan: { name: 'Dada Kanan', price: 10000 },
    saku_kiri: { name: 'Saku Kiri', price: 15000 },
    lengan_kiri: { name: 'Lengan Kiri', price: 15000 },
    lengan_kanan: { name: 'Lengan Kanan', price: 15000 },
    punggung_atas: { name: 'Punggung Atas', price: 25000 },
    punggung: { name: 'Punggung', price: 45000 },
  },
}

const firstOnSide = (a: PocketArea, _i: number, all: PocketArea[]) => a.saku != null && a.pola !== 'belakang' && all.find((b) => b.saku != null && b.pola === a.pola) === a
/** Titik saku yang diwakili titik Admin "kantong kiri/kanan" (saku pertama tiap sisi depan). */
export const adminPocketAreas = (pockets: DesignPockets) => pockets.areas.filter(firstOnSide)

/** Jas & rompi: depan kanan + depan kiri digabung jadi satu pola "depan" (sisi depan Studio). */
function withFront(raw: unknown, pockets: DesignPockets): Model3DInfo {
  const info = asInfo(raw)
  // Titik di atas saku (pertama) kiri & kanan mengikuti susunan saku awal; harganya di Dasbor Admin berlaku untuk cetak di atas saku mana pun
  const onPockets = pockets.areas.filter(firstOnSide).map((a) => ({ ...a, id: a.pola === 'depan_kiri' ? 'kantong_kiri' : 'kantong_kanan' }))
  const r = info.pola.depan_kanan!.rect_cm
  const l = info.pola.depan_kiri!.rect_cm
  const top = Math.min(r[1], l[1])
  const depan = { rect_cm: [r[0], top, l[0] + l[2] - r[0], Math.max(r[1] + r[3], l[1] + l[3]) - top] as [number, number, number, number], bagian: ['depan_kanan', 'depan_kiri'] }
  return { ...info, pola: { ...info.pola, depan }, area_cetak: [...info.area_cetak, ...onPockets] }
}

/**
 * Susunan saku awal jas (saku bibir dada kiri + dua saku bobok bertutup di bawah), hasil snapshotPockets()
 * dari penampil. Buat ulang bila paket jasnya diperbarui.
 */
const ALMA_POCKETS = almaPockets as unknown as DesignPockets

/** Jas almamater (penampil 1.3.3, model 1.3.2): putih polos, bis abu-abu muda bawaan mati, saku bisa dipilih. Tanpa gantungan & frame 360. */
export const JAS_ALMAMATER: Model3DSpec = {
  label: 'jas',
  title: 'Jas Almamater 3D',
  viewer: 'alma',
  // Folder memakai nomor versi: berkas lama yang tersimpan di browser pengunjung tidak tercampur
  baseUrl: '/models/alma-1.3.2/',
  info: withFront(almaRaw, ALMA_POCKETS),
  slots: [
    { key: 'body', label: 'Badan', default: '#ffffff', fabric: true },
    { key: 'sleeves', label: 'Lengan', default: '#ffffff', fabric: true },
    { key: 'collar', label: 'Kerah & lapel', default: '#ffffff', fabric: true },
    { key: 'pocket', label: 'Saku', default: '#ffffff', fabric: true },
    { key: 'flap', label: 'Tutup saku', default: '#ffffff', fabric: true },
    { key: 'buttons', label: 'Kancing', default: '#ffffff', fabric: false },
    { key: 'snaps', label: 'Kancing besi', default: '#b4b5b8', fabric: false },
    { key: 'lining', label: 'Furing', default: '#ffffff', fabric: false },
  ],
  parts: { body: ['Badan'], sleeves: ['Lengan'], collar: ['Kerah'], pocket: ['Saku'], flap: ['TutupSaku'], buttons: ['Kancing'], snaps: ['KancingBesi'], lining: ['Furing'] },
  effects: true,
  bis: true,
  pockets: ALMA_POCKETS,
  zoneMeta: {
    dada_kiri: { name: 'Dada Kiri', price: 10000 },
    dada_kanan: { name: 'Dada Kanan', price: 10000 },
    kantong_kiri: { name: 'Tutup Saku Kiri', price: 15000 },
    kantong_kanan: { name: 'Tutup Saku Kanan', price: 15000 },
    lengan_kiri: { name: 'Lengan Kiri', price: 15000 },
    lengan_kanan: { name: 'Lengan Kanan', price: 15000 },
    punggung_atas: { name: 'Punggung Atas', price: 25000 },
    punggung: { name: 'Punggung', price: 45000 },
  },
}

/**
 * Susunan awal rompi (kerah V, ritsleting, lidah bahu, enam saku), hasil snapshotVest() + snapshotPockets()
 * dari penampil. Buat ulang bila paket rompinya diperbarui.
 */
const ROMPI_AWAL = rompiAwal as unknown as { vest: DesignVest; pockets: DesignPockets }

/** Rompi lapangan (rompi3d.js 1.6): semua bagian mengikuti warna badan sampai diberi warna sendiri. Tanpa gantungan & frame 360. */
export const ROMPI: Model3DSpec = {
  label: 'rompi',
  title: 'Rompi 3D',
  viewer: 'rompi',
  baseUrl: '/models/rompi-1.6/',
  info: withFront(rompiRaw, ROMPI_AWAL.pockets),
  slots: [
    { key: 'body', label: 'Badan', default: '#ffffff', fabric: true },
    { key: 'collar', label: 'Kerah', default: '#ffffff', fabric: true, follow: 'top' },
    { key: 'epaulette', label: 'Lidah bahu', default: '#ffffff', fabric: true, follow: 'top' },
    { key: 'pocket', label: 'Saku', default: '#ffffff', fabric: true, follow: 'body' },
    { key: 'flap', label: 'Tutup saku', default: '#ffffff', fabric: true, follow: 'body' },
    { key: 'hood', label: 'Kupluk', default: '#ffffff', fabric: true, follow: 'top' },
    { key: 'hoodInner', label: 'Kupluk bagian dalam', default: '#ffffff', fabric: true, follow: 'hood' },
    { key: 'zipper', label: 'Ritsleting', default: '#ffffff', fabric: false, follow: 'body' },
    { key: 'buttons', label: 'Kancing', default: '#ffffff', fabric: false, follow: 'body' },
    { key: 'snaps', label: 'Kepala ritsleting & kancing besi', default: '#b4b5b8', fabric: false },
    { key: 'lining', label: 'Furing jala', default: '#ffffff', fabric: false, follow: 'body' },
  ],
  parts: {
    body: ['Badan'],
    collar: ['Kerah'],
    epaulette: ['LidahBahu'],
    pocket: ['Saku'],
    flap: ['TutupSaku'],
    hood: ['Kupluk'],
    hoodInner: ['KuplukDalam'],
    zipper: ['Ritsleting'],
    buttons: ['Kancing'],
    snaps: ['Kepala'],
    lining: ['Furing'],
  },
  effects: true,
  cuts: true,
  pockets: ROMPI_AWAL.pockets,
  vest: ROMPI_AWAL.vest,
  zoneMeta: {
    dada_atas_kiri: { name: 'Dada Atas Kiri', price: 10000 },
    dada_atas_kanan: { name: 'Dada Atas Kanan', price: 10000 },
    dada_kiri: { name: 'Dada Kiri', price: 10000 },
    dada_kanan: { name: 'Dada Kanan', price: 10000 },
    bawah_kiri: { name: 'Bawah Kiri', price: 15000 },
    bawah_kanan: { name: 'Bawah Kanan', price: 15000 },
    kantong_kiri: { name: 'Saku Dada Kiri', price: 15000 },
    kantong_kanan: { name: 'Saku Dada Kanan', price: 15000 },
    punggung_atas: { name: 'Punggung Atas', price: 25000 },
    punggung: { name: 'Punggung', price: 45000 },
    punggung_bawah: { name: 'Punggung Bawah', price: 25000 },
  },
}

/** Lengan pendek hanya memakai bagian atas pola lengannya. */
const JERSEY_INFO = asInfo(jerseyRaw)
const JERSEY_PENDEK = asInfo({ ...jerseyRaw, pola: { ...jerseyRaw.pola, ...jerseyRaw.pola_lengan_pendek } })

/** Jersey bola / futsal (jersey3d.js 1.2): baju & celana pendek. Harga, kain & tabel ukurannya belum ditentukan toko. */
export const JERSEY: Model3DSpec = {
  label: 'jersey',
  title: 'Jersey 3D',
  viewer: 'jersey',
  // Folder memakai nomor versi: berkas lama yang tersimpan di browser pengunjung tidak tercampur
  baseUrl: '/models/jersey-1.2/',
  info: JERSEY_PENDEK,
  variants: { pendek: JERSEY_PENDEK, panjang: JERSEY_INFO },
  defaultSleeve: 'pendek',
  slots: [
    { key: 'body', label: 'Badan depan', default: '#ffffff', fabric: true },
    { key: 'back', label: 'Badan belakang', default: '#ffffff', fabric: true, follow: 'body' },
    { key: 'sleeves', label: 'Lengan kanan', default: '#ffffff', fabric: true, follow: 'body' },
    { key: 'sleeveLeft', label: 'Lengan kiri', default: '#ffffff', fabric: true, follow: 'sleeves' },
    { key: 'cuffs', label: 'Rib lengan', default: '#ffffff', fabric: true, follow: 'sleeves' },
    { key: 'collar', label: 'Kerah', default: '#ffffff', fabric: true, follow: 'body' },
    { key: 'collar2', label: 'Bagian kedua kerah', default: '#ffffff', fabric: true, follow: 'neck' },
    { key: 'hoodCord', label: 'Tali tudung', default: '#ffffff', fabric: false },
    { key: 'shorts', label: 'Celana kanan', default: '#ffffff', fabric: true },
    { key: 'shortsLeft', label: 'Celana kiri', default: '#ffffff', fabric: true, follow: 'shorts' },
    { key: 'waist', label: 'Karet pinggang', default: '#ffffff', fabric: true, follow: 'shorts' },
    { key: 'shortsCord', label: 'Tali celana', default: '#ffffff', fabric: false },
  ],
  parts: {
    body: ['Depan'],
    back: ['Belakang'],
    sleeves: ['LenganKanan'],
    sleeveLeft: ['LenganKiri'],
    cuffs: ['Manset'],
    collar: ['Kerah'],
    collar2: ['Kerah2'],
    hoodCord: ['TaliTudung'],
    shorts: ['CelanaKanan'],
    shortsLeft: ['CelanaKiri'],
    waist: ['Karet'],
    shortsCord: ['Tali'],
  },
  effects: false,
  jersey: { tampil: 'setelan', masuk: false, kerah: 'o', tudung: 'dipakai', tali: true, potongan: 'biasa', ujung: 'biasa' },
  zoneMeta: {
    dada_kiri: { name: 'Dada Kiri', price: 0 },
    dada_kanan: { name: 'Dada Kanan', price: 0 },
    nomor_dada: { name: 'Nomor Dada', price: 0 },
    sponsor_dada: { name: 'Sponsor Dada', price: 0 },
    nama_punggung: { name: 'Nama Punggung', price: 0 },
    nomor_punggung: { name: 'Nomor Punggung', price: 0 },
    nomor_celana_kanan: { name: 'Nomor Celana Kanan', price: 0 },
    nomor_celana_kiri: { name: 'Nomor Celana Kiri', price: 0 },
  },
}

// ---------------------------------------------------------------
// Kaos polo (polo3d.js 1.1)
// ---------------------------------------------------------------
// Daftar bagiannya berupa nama saja (produk lain: { id }) dan sama untuk semua lengan, jadi tidak dipakai
const POLO_INFO = asInfo({ ...poloRaw, bagian: undefined })
/** Kaos polo: putih polos, dua kancing. Lengan pendek & panjang memakai bidang pola yang sama. Tanpa gantungan. */
export const POLO: Model3DSpec = {
  label: 'kaos polo',
  title: 'Kaos Polo 3D',
  viewer: 'polo',
  // Folder memakai nomor versi: berkas lama yang tersimpan di browser pengunjung tidak tercampur
  baseUrl: '/models/polo-1.1/',
  info: POLO_INFO,
  variants: { pendek: POLO_INFO, panjang: POLO_INFO },
  slots: [
    { key: 'body', label: 'Badan depan', default: '#ffffff', fabric: true },
    { key: 'back', label: 'Badan belakang', default: '#ffffff', fabric: true, follow: 'body' },
    { key: 'sleeves', label: 'Kedua lengan', default: '#ffffff', fabric: true, follow: 'body' },
    { key: 'collar', label: 'Kerah', default: '#ffffff', fabric: true, follow: 'body' },
    { key: 'cuffs', label: 'Rib lengan', default: '#ffffff', fabric: true, follow: 'collar' },
    { key: 'pocket', label: 'Saku', default: '#ffffff', fabric: true, follow: 'body' },
    { key: 'buttons', label: 'Kancing', default: '#ffffff', fabric: false },
  ],
  parts: {
    body: ['Depan'],
    back: ['Belakang'],
    sleeves: ['LenganKanan', 'LenganKiri'],
    collar: ['Kerah'],
    cuffs: ['Manset'],
    pocket: ['Saku'],
    buttons: ['Kancing'],
  },
  effects: true,
  ownFabrics: true,
  polo: { bahan: 'polo', bukaan: 'kancing2', ujung: 'biasa', saku: false, garis: { kerah: null, manset: null } },
  // Harga titiknya sama dengan produk lain yang dibordir (kemeja); depan besar sama dengan kaos
  zoneMeta: {
    dada_kiri: { name: 'Dada Kiri', price: 10000 },
    dada_kanan: { name: 'Dada Kanan', price: 10000 },
    depan_besar: { name: 'Depan Besar', price: 35000 },
    belakang: { name: 'Punggung', price: 45000 },
    lengan_kiri: { name: 'Lengan Kiri', price: 15000 },
    lengan_kanan: { name: 'Lengan Kanan', price: 15000 },
  },
}

// ---------------------------------------------------------------
// Jaket (jaket3d.js 1.1)
// ---------------------------------------------------------------
/** Saku bawaannya (dua saku miring berlis), hasil snapshotPockets() dari penampil. Buat ulang bila paket jaketnya diperbarui. */
const JAKET_POCKETS: DesignPockets = {
  list: [{ id: 1, jenis: 'lis', ukuran: 'pas', lebar: null, tinggi: null, sudut: 'tetap', tutup: 'tetap', kunci: 'tetap', arah: 'tetap', lipit: false, warna: null, pola: 'depan', x: 50.2, y: 61.24, pasangan: true }],
  areas: [],
  place: { 1: { inner: 15.1, bottom: 5.7 } },
}
/** Jaket: putih polos, kerah kemeja, manset & ban kain. Tanpa gantungan; panjang lengannya satu. */
export const JAKET: Model3DSpec = {
  label: 'jaket',
  title: 'Jaket 3D',
  viewer: 'jaket',
  // Folder memakai nomor versi: berkas lama yang tersimpan di browser pengunjung tidak tercampur
  baseUrl: '/models/jaket-1.1/',
  info: asInfo(jaketRaw),
  slots: [
    { key: 'body', label: 'Badan depan', default: '#ffffff', fabric: true },
    { key: 'back', label: 'Badan belakang', default: '#ffffff', fabric: true, follow: 'body' },
    { key: 'sleeves', label: 'Kedua lengan', default: '#ffffff', fabric: true, follow: 'body' },
    { key: 'collar', label: 'Kerah', default: '#ffffff', fabric: true, follow: 'body' },
    { key: 'rib', label: 'Rib', default: '#ffffff', fabric: true, follow: 'body' },
    { key: 'cuffs', label: 'Manset', default: '#ffffff', fabric: true, follow: 'sleeves' },
    { key: 'band', label: 'Ban bawah', default: '#ffffff', fabric: true, follow: 'body' },
    { key: 'hood', label: 'Kupluk', default: '#ffffff', fabric: true, follow: 'body' },
    { key: 'hoodCord', label: 'Tali kupluk', default: '#ffffff', fabric: false, follow: 'hood' },
    { key: 'pocket', label: 'Saku', default: '#ffffff', fabric: true, follow: 'body' },
    { key: 'flap', label: 'Tutup saku', default: '#ffffff', fabric: true, follow: 'pocket' },
    { key: 'buttons', label: 'Kancing saku', default: '#ffffff', fabric: false, follow: 'body' },
    { key: 'zipper', label: 'Resleting', default: '#c4c6c9', fabric: false },
  ],
  parts: {
    body: ['Depan'],
    back: ['Belakang'],
    sleeves: ['LenganKanan', 'LenganKiri'],
    collar: ['Kerah'],
    rib: ['Rib'],
    cuffs: ['Manset'],
    band: ['Ban'],
    hood: ['Kupluk'],
    hoodCord: ['TaliKupluk'],
    pocket: ['Saku'],
    flap: ['TutupSaku'],
    buttons: ['Kancing'],
    zipper: ['Resleting'],
  },
  effects: true,
  ownFabrics: true,
  pockets: JAKET_POCKETS,
  jaket: { kain: 'drill', ketebalan: 'tipis', kerah: 'kemeja', kupluk: 'tanpa', keadaan: null, lengan: 'manset', bawah: 'ban' },
  // Harga titiknya sama dengan produk lain yang dibordir (kemeja, polo)
  zoneMeta: {
    dada_kiri: { name: 'Dada Kiri', price: 10000 },
    dada_kanan: { name: 'Dada Kanan', price: 10000 },
    punggung: { name: 'Punggung', price: 45000 },
    lengan_kiri: { name: 'Lengan Kiri', price: 15000 },
    lengan_kanan: { name: 'Lengan Kanan', price: 15000 },
  },
}

// ---------------------------------------------------------------
// Hoodie (hoodie3d.js 1.0)
// ---------------------------------------------------------------
/** Hoodie: putih polos, jumper, kupluknya turun. Saku kangurunya tetap. Tanpa gantungan; panjang lengannya satu. */
export const HOODIE: Model3DSpec = {
  label: 'hoodie',
  title: 'Hoodie 3D',
  viewer: 'hoodie',
  // Folder memakai nomor versi: berkas lama yang tersimpan di browser pengunjung tidak tercampur
  baseUrl: '/models/hoodie-1.0/',
  // Daftar bagiannya berupa nama saja, sama dengan polo
  info: asInfo({ ...hoodieRaw, bagian: undefined }),
  slots: [
    { key: 'body', label: 'Badan depan', default: '#ffffff', fabric: true },
    { key: 'back', label: 'Badan belakang', default: '#ffffff', fabric: true, follow: 'body' },
    { key: 'sleeves', label: 'Kedua lengan', default: '#ffffff', fabric: true, follow: 'body' },
    { key: 'hood', label: 'Kupluk', default: '#ffffff', fabric: true, follow: 'body' },
    { key: 'hoodLining', label: 'Bagian dalam kupluk', default: '#ffffff', fabric: true, follow: 'hood' },
    { key: 'hoodCord', label: 'Tali kupluk', default: '#ffffff', fabric: false, follow: 'hood' },
    { key: 'pocket', label: 'Saku', default: '#ffffff', fabric: true, follow: 'body' },
    { key: 'rib', label: 'Rib', default: '#ffffff', fabric: true, follow: 'body' },
    { key: 'zipper', label: 'Resleting', default: '#c4c6c9', fabric: false },
  ],
  parts: {
    body: ['Depan'],
    back: ['Belakang'],
    sleeves: ['LenganKanan', 'LenganKiri'],
    hood: ['Kupluk'],
    hoodLining: ['KuplukDalam'],
    hoodCord: ['TaliKupluk'],
    pocket: ['Saku'],
    rib: ['Rib'],
    zipper: ['Resleting'],
  },
  effects: true,
  ownFabrics: true,
  hoodie: { model: 'jumper', kupluk: 'turun' },
  // Harga titiknya sama dengan jaket & polo; dada tengah = depan besar polo. Titik itu hanya ada di jumper
  zoneMeta: {
    dada: { name: 'Dada Tengah', price: 35000 },
    dada_kiri: { name: 'Dada Kiri', price: 10000 },
    dada_kanan: { name: 'Dada Kanan', price: 10000 },
    punggung: { name: 'Punggung', price: 45000 },
    lengan_kiri: { name: 'Lengan Kiri', price: 15000 },
    lengan_kanan: { name: 'Lengan Kanan', price: 15000 },
  },
}

// ---------------------------------------------------------------
// Sweater (sweater3d.js 1.0)
// ---------------------------------------------------------------
/** Sweater crewneck: putih polos, tanpa saku. Tanpa gantungan; panjang lengannya satu. */
export const SWEATER: Model3DSpec = {
  label: 'sweater',
  title: 'Sweater 3D',
  viewer: 'sweater',
  // Folder memakai nomor versi: berkas lama yang tersimpan di browser pengunjung tidak tercampur
  baseUrl: '/models/sweater-1.0/',
  // Daftar bagiannya berupa nama saja, sama dengan hoodie
  info: asInfo({ ...sweaterRaw, bagian: undefined }),
  slots: [
    { key: 'body', label: 'Badan depan', default: '#ffffff', fabric: true },
    { key: 'back', label: 'Badan belakang', default: '#ffffff', fabric: true, follow: 'body' },
    { key: 'sleeves', label: 'Kedua lengan', default: '#ffffff', fabric: true, follow: 'body' },
    { key: 'pocket', label: 'Saku', default: '#ffffff', fabric: true, follow: 'body' },
    { key: 'rib', label: 'Rib', default: '#ffffff', fabric: true, follow: 'body' },
  ],
  parts: {
    body: ['Depan'],
    back: ['Belakang'],
    sleeves: ['LenganKanan', 'LenganKiri'],
    pocket: ['Saku'],
    rib: ['Rib'],
  },
  effects: true,
  ownFabrics: true,
  sweater: { saku: 'tanpa' },
  // Titik & harganya sama dengan hoodie
  zoneMeta: HOODIE.zoneMeta,
}

// ---------------------------------------------------------------
// Lanyard (lanyard3d.js 1.1)
// ---------------------------------------------------------------
/** Lanyard tali 2 × 90 cm dengan kartu: putih polos, kait standar, tanpa stopper. Bentuknya dibuat langsung oleh penampilnya, tanpa berkas model. */
export const LANYARD: Model3DSpec = {
  label: 'lanyard',
  title: 'Lanyard 3D',
  viewer: 'lanyard',
  baseUrl: '',
  info: asInfo(lanyardRaw),
  slots: [
    { key: 'body', label: 'Tali', default: '#ffffff', fabric: true },
    { key: 'card', label: 'Kartu', default: '#ffffff', fabric: false },
  ],
  parts: { body: ['Tali'], card: ['Kartu'] },
  effects: false,
  lanyard: { kait: 'standar', stopper: '' },
  sideNames: { front: 'Tali luar', back: 'Tali dalam', left: 'Kartu depan', right: 'Kartu belakang' },
  // Seluruh tali & kartunya bidang cetak, sudah termasuk harga lanyardnya: tanpa titik cetak
  zoneMeta: {},
}

/** Semua model 3D yang tersedia; kuncinya disimpan di MockupTemplate.model3d. */
export const MODELS_3D = {
  'kaos-oneck': KAOS_ONECK,
  'kaos-raglan': KAOS_RAGLAN,
  'pdh-lengan-panjang': PDH_LENGAN_PANJANG,
  'kemeja-kantor': KEMEJA_KANTOR,
  'jas-almamater': JAS_ALMAMATER,
  rompi: ROMPI,
  jersey: JERSEY,
  polo: POLO,
  jaket: JAKET,
  hoodie: HOODIE,
  sweater: SWEATER,
  lanyard: LANYARD,
} as const
export type Model3DKey = keyof typeof MODELS_3D

// ---------------------------------------------------------------
// Pilihan lengan (kaos, PDH, kemeja): satu spesifikasi per lengan, info-nya dari JSON lengan itu.
// Objeknya disimpan, jadi spesifikasi lengan yang sama selalu objek yang sama (aman untuk React).
// ---------------------------------------------------------------
const variantCache = new WeakMap<Model3DSpec, Map<SleeveId, Model3DSpec>>()

/** Lengan yang tersedia untuk model ini, lengan bawaan lebih dulu (kosong bila tanpa pilihan lengan). */
export function sleevesOf(model: Model3DSpec | undefined): SleeveId[] {
  if (!model?.variants) return []
  const list = SLEEVE_IDS.filter((s) => model.variants?.[s])
  const first = model.defaultSleeve
  return first && list.includes(first) ? [first, ...list.filter((s) => s !== first)] : list
}

/** Spesifikasi model untuk lengan tertentu (lengan tak dikenal = lengan bawaan). */
export function modelVariant(model: Model3DSpec, sleeve?: string): Model3DSpec {
  const list = sleevesOf(model)
  if (!list.length) return model
  const id = isSleeve(sleeve) && list.includes(sleeve) ? sleeve : list[0]!
  let byModel = variantCache.get(model)
  if (!byModel) variantCache.set(model, (byModel = new Map()))
  let v = byModel.get(id)
  if (!v) byModel.set(id, (v = { ...model, info: model.variants![id]!, sleeve: id, pockets: model.sleevePockets?.[id] ?? model.pockets }))
  return v
}

/** Titik acuan pola: garis tengah + titik bahu (lengan raglan) / titik leher (badan) / tepi atas. */
function anchor(p: Model3DInfo['pola'][string]): [number, number] {
  return [p.garis_tengah_x_cm ?? p.rect_cm[0], p.titik_bahu_cm?.[1] ?? p.titik_leher_cm?.[1] ?? p.rect_cm[1]]
}

/**
 * Lapisan ikut berpindah saat lengan diganti: jaraknya dari titik leher (badan) / titik bahu (lengan)
 * tetap dalam cm, ukurannya tetap dalam cm, lalu dijaga tetap di dalam pola (lengan yang lebih pendek).
 */
export function remapLayers<T extends DesignLayer>(from: Model3DSpec, to: Model3DSpec, layers: T[]): T[] {
  if (from.info === to.info) return layers
  return layers.map((l) => {
    const pola = l.pola ?? SIDE_POLA[l.side]
    const a = from.info.pola[pola]
    const b = to.info.pola[pola]
    // Pola yang tidak berubah (badan jersey): letaknya persis sama
    if (!a || !b || a === b) return l
    const [ax, ay, aw, ah] = a.rect_cm
    const [bx, by, bw, bh] = b.rect_cm
    const [a0, a1] = anchor(a)
    const [b0, b1] = anchor(b)
    if (l.type === 'pita') return remapPita(l, ax + l.x * aw + (b0 - a0), ay + l.y * ah + (b1 - a1), b.rect_cm) as T
    const wCm = l.w * aw
    const hCm = wCm * layerAspect(l)
    const cx = ax + l.x * aw + (b0 - a0)
    const cy = ay + l.y * ah + (b1 - a1)
    const w = Math.min(wCm / bw, 1)
    const halfH = Math.min((hCm / bh) / 2, 0.5)
    const x = Math.min(Math.max((cx - bx) / bw, w / 2), 1 - w / 2)
    const y = Math.min(Math.max((cy - by) / bh, halfH), 1 - halfH)
    return { ...l, x, y, w }
  })
}

/** Bagian berwarna yang bukan kain baju (tidak dihitung sebagai warna kain tambahan). */
export const NON_FABRIC_SLOTS = ['buttons', 'snaps', 'zipper', 'lining', 'hoodCord', 'shortsCord', 'card']

/**
 * Titik yang letaknya diatur di satu lengan (z.sleeve), dipakai di lengan `to`: jarak dari titik leher / bahu
 * dan ukurannya tetap dalam cm. null = tidak ada tempatnya di lengan itu (mis. lengan bawah di lengan pendek).
 */
export function zoneOnSleeve(z: PrintZone, to: Model3DSpec): PrintZone | null {
  const from = modelVariant(to, z.sleeve)
  const a = from.info.pola[z.pola ?? SIDE_POLA[z.side]]
  const b = to.info.pola[z.pola ?? SIDE_POLA[z.side]]
  if (!z.sleeve || from.info === to.info || !a || !b) return z
  const [ax, ay, aw, ah] = a.rect_cm
  const [bx, by, bw, bh] = b.rect_cm
  const [a0, a1] = anchor(a)
  const [b0, b1] = anchor(b)
  const x = ((ax + (z.x / 100) * aw + (b0 - a0) - bx) / bw) * 100
  const y = ((ay + (z.y / 100) * ah + (b1 - a1) - by) / bh) * 100
  if (x < 0 || x > 100 || y < 0 || y > 100) return null
  const width = Math.min((z.width * aw) / bw, 100)
  const height = Math.min((z.height * ah) / bh, 100)
  return {
    ...z,
    x: Math.min(Math.max(x, width / 2), 100 - width / 2),
    y: Math.min(Math.max(y, height / 2), 100 - height / 2),
    width,
    height,
    sleeve: to.sleeve,
  }
}

/** Titik cetak semua lengan (harga di Dasbor Admin): lengan pertama + titik yang hanya ada di lengan lain. */
export function allZones3d(model: Model3DSpec): PrintZone[] {
  const zones = zones3d(modelVariant(model))
  for (const s of sleevesOf(model)) for (const z of zones3d(modelVariant(model, s))) if (!zones.some((x) => x.id === z.id)) zones.push(z)
  return zones
}

// ---------------------------------------------------------------
// Garis jahitan badan (PDH, rompi, kemeja): sakelar + tinggi per sisi disimpan di Design.seams,
// warna badan di atas garis di Design.colors[YOKE_KEY[sisi]] (kosong = ikut badan).
// ---------------------------------------------------------------
export const SEAM_SIDES: SeamSide[] = ['depan', 'belakang']
export const YOKE_KEY: Record<SeamSide, string> = { depan: 'yoke_depan', belakang: 'yoke_belakang' }
export const SEAM_LABEL: Record<SeamSide, string> = { depan: 'Dada', belakang: 'Punggung' }
export const SEAM_SIDE_VIEW: Record<SeamSide, ViewSide> = { depan: 'front', belakang: 'back' }

/** Garis jahitan yang melintasi pola ini (rompi: depannya terbelah dua pola); lengan tidak punya. */
export const seamSideOf = (pola: Pola): SeamSide | undefined => (pola === 'belakang' ? 'belakang' : pola.startsWith('depan') ? 'depan' : undefined)

export function seamInfo(model: Model3DSpec, side: SeamSide): SeamInfo | undefined {
  return model.info.pilihan?.garis_jahitan?.[side]
}

/** Rompi & PDH: garis punggung menyatu dengan tepi celah ventilasi mendatar bila jaraknya dekat (aturan yang sama dengan penampilnya). */
function seamOnVent(info: SeamInfo, side: SeamSide, heightCm: number, { vest, shirt }: Pick<Design, 'vest' | 'shirt'>) {
  const v = vest?.ventilasi ?? shirt?.ventilasi
  if (side !== 'belakang' || !v || v.jenis === 'tanpa' || v.jenis === 'tegak') return false
  const y = info.y_atas_pola_cm + heightCm
  const edge = v[v.jenis].y + (shirt?.hitung?.celahTurun ?? 0)
  return y > edge - 3 && y < edge + (v.jenis === 'lancip' ? 7 : 0) + 3
}

/** Nama kain di atas garis, untuk daftar warna: "Dada atas", "Bahu belakang". */
export const seamPart = (info: SeamInfo, side: SeamSide) => (info.tetap ? 'Bahu belakang' : `${SEAM_LABEL[side]} atas`)

/**
 * Garis jahitan yang dipakai satu desain (ringkasan pesanan & lembar produksi); `part` = nama kain di atasnya.
 * Sambungan bahu kemeja selalu ada, jadi baru disebut bila bahunya berwarna sendiri, dan tanpa ukuran (`text` kosong).
 */
export function activeSeams(model: Model3DSpec | undefined, design: Pick<Design, 'seams' | 'colors' | 'vest' | 'shirt'>) {
  if (!model) return []
  const body = design.colors.body ?? model.slots[0]?.default ?? '#ffffff'
  return SEAM_SIDES.flatMap((side) => {
    const info = seamInfo(model, side)
    const s = design.seams?.[side]
    if (!info || !(info.tetap ? design.colors[YOKE_KEY[side]] : (s?.on ?? info.aktif_bawaan))) return []
    const heightCm = info.tetap ? info.turun_cm.bawaan : (s?.heightCm ?? info.turun_cm.bawaan)
    const color = design.colors[YOKE_KEY[side]] ?? body
    const part = seamPart(info, side)
    if (info.tetap) return [{ side, label: SEAM_LABEL[side], part, heightCm, color, text: '' }]
    return [{ side, label: SEAM_LABEL[side], part, heightCm, color, text: seamOnVent(info, side, heightCm, design) ? 'menyatu dengan tepi celah ventilasi' : `${heightCm.toLocaleString('id-ID', { maximumFractionDigits: 1 })} cm dari bahu` }]
  })
}

/** Warna awal model dengan warna dasar dari Dasbor Admin: semua kainnya berwarna itu (sama dengan yang dilihat pelanggan). */
export const baseColors = (model: Model3DSpec, base: string): Record<string, string> => Object.fromEntries(model.slots.filter((s) => !s.follow).map((s) => [s.key, s.fabric ? base : s.default]))

/** Kerah jersey yang dipakai; `kedua` = nama & warna bawaan bagian keduanya ('Kerah' / 'Depan' = ikut warna bagian itu). */
export interface JerseyNeck {
  id: string
  nama: string
  utama?: string
  kedua?: { nama: string; bawaan: string }
  /** Hoodie: bertali. */
  tali?: boolean
  /** Hanya posisi lain dari kerah ini (tudung di pundak), bukan kerah tersendiri. */
  posisi_dari?: string
  /** Bidang cetaknya bila dibentangkan (cm). */
  cetak_cm: [number, number]
}
export const jerseyNeck = (model: Model3DSpec, j: DesignJersey = model.jersey!) => {
  const list = model.info.kerah as JerseyNeck[]
  return list.find((k) => k.id === j.kerah) ?? list[0]!
}

/** Warna tiap bagian desain ini: warna sendiri, selain itu bawaannya atau warna bagian yang diikutinya (yang diikuti selalu lebih dulu di `slots`). */
export function slotColors(model: Model3DSpec, design: Pick<Design, 'seams' | 'colors' | 'shirt' | 'jersey'>): Record<string, string> {
  const out = { ...design.colors }
  const body = out.body ?? out.base ?? '#ffffff'
  const top = activeSeams(model, design).map((g) => design.colors[YOKE_KEY[g.side]]).find(Boolean) ?? body
  const source = {
    body: () => body,
    top: () => top,
    hood: () => out.hood ?? top,
    sleeves: () => out.sleeves ?? body,
    epaulette: () => (design.shirt?.lidahBahu === false ? body : (out.epaulette ?? body)),
    shorts: () => out.shorts ?? '#ffffff',
    collar: () => out.collar ?? body,
    pocket: () => out.pocket ?? body,
    // Bagian kedua kerah jersey: bawaan kerahnya; pada berkas pola, warna yang terbaca di berkasnya
    neck: () => {
      const from = jerseyNeck(model, design.jersey).kedua?.bawaan
      const p = design.jersey?.pola
      if (from === 'Depan') return p?.collar ?? body
      return from === 'Kerah' ? (out.collar ?? body) : (p?.collar2 ?? from ?? '#ffffff')
    },
  }
  for (const s of model.slots) out[s.key] ||= s.follow ? source[s.follow]() : s.default
  return out
}

/** Rasio tinggi/lebar kotak pola satu sisi (pengganti rasio foto). */
export function polaAspect(model: Model3DSpec, at: ViewSide | Place) {
  const [, , w, h] = model.info.pola[polaFor(model, at)].rect_cm
  return h / w
}

/** Titik tengah & ukuran lapisan dalam cm di atlas. */
export function layerCm(model: Model3DSpec, layer: DesignLayer) {
  const [rx, ry, rw, rh] = model.info.pola[polaFor(model, layer)].rect_cm
  // Pita: panjang asli dalam cm (boleh lebih panjang dari polanya), tinggi = lebar tumpukan pita
  if (layer.type === 'pita') return { cx: rx + layer.x * rw, cy: ry + layer.y * rh, w: layer.lengthCm, h: layer.stackCm }
  const w = layer.w * rw
  return { cx: rx + layer.x * rw, cy: ry + layer.y * rh, w, h: w * layerAspect(layer) }
}

/** Titik cm di atlas → x, y (0–1) pada kotak pola sisi tersebut. */
export function cmToLayer(model: Model3DSpec, at: ViewSide | Place, xCm: number, yCm: number) {
  const [rx, ry, rw, rh] = model.info.pola[polaFor(model, at)].rect_cm
  return { x: (xCm - rx) / rw, y: (yCm - ry) / rh }
}

/** Lapisan teratas (yang tampak) di bawah titik cm pada pola tertentu. */
export function layerAtCm(model: Model3DSpec, layers: DesignLayer[], pola: Pola, xCm: number, yCm: number, padCm = 0.6) {
  for (let i = layers.length - 1; i >= 0; i--) {
    const l = layers[i]!
    if (l.hidden || (l.type === 'image' && l.full) || polaFor(model, l) !== pola) continue
    const b = layerCm(model, l)
    const a = (-(l.rotation + polaTurn(model, l)) * Math.PI) / 180
    // Gambar yang berulang di tali lanyard: salinan terdekat
    const dx = l.repeatCm ? xCm - b.cx - Math.round((xCm - b.cx) / l.repeatCm) * l.repeatCm : xCm - b.cx
    const dy = yCm - b.cy
    const lx = dx * Math.cos(a) - dy * Math.sin(a)
    const ly = dx * Math.sin(a) + dy * Math.cos(a)
    // Minimal 1 cm ke tiap arah, agar teks tipis & logo kecil mudah ditekan
    if (Math.abs(lx) <= Math.max(b.w / 2 + padCm, 1) && Math.abs(ly) <= Math.max(b.h / 2 + padCm, 1)) return l
  }
  return null
}

/** Lebar kotak pola satu sisi (cm) — 1,0 pada lapisan = selebar ini. */
export function polaWidth(model: Model3DSpec, at: ViewSide | Place) {
  return model.info.pola[polaFor(model, at)].rect_cm[2]
}

/** Skala lebar tiap sisi terhadap depan, agar tarif ukuran logo dihitung dari ukuran fisiknya. */
export function sideScale3d(model: Model3DSpec): Record<ViewSide, number> {
  const front = polaWidth(model, 'front')
  return { front: 1, back: polaWidth(model, 'back') / front, left: polaWidth(model, 'left') / front, right: polaWidth(model, 'right') / front }
}

// ---------------------------------------------------------------
// Pita reflektif (PDH 5.2). Pilihannya sama dengan REFLECTIVE di pdh3d.js; disalin ke sini agar
// panel, ringkasan pesanan & lembar produksi tidak perlu memuat modul 3D (three.js).
// ---------------------------------------------------------------
export const REFLECTIVE_OPTIONS = {
  placements: [
    { id: 'dada', name: 'Melingkar dada', hint: 'di bawah saku' },
    { id: 'pinggang', name: 'Melingkar pinggang', hint: '' },
    { id: 'lengan', name: 'Melingkar lengan', hint: '' },
    { id: 'bahu', name: 'Melintang bahu', hint: '' },
  ] as { id: ReflectivePlacement; name: string; hint: string }[],
  widthCm: { min: 1, max: 5, step: 0.5 },
  edgePositions: [
    { id: 'tanpa', name: 'Tanpa' },
    { id: 'atas', name: 'Atas saja' },
    { id: 'bawah', name: 'Bawah saja' },
    { id: 'keduanya', name: 'Atas & bawah' },
  ] as { id: ReflectiveEdgePosition; name: string }[],
  edgeColors: [
    { id: 'oranye', name: 'Oranye stabilo', hex: '#ff5a14' },
    { id: 'hijau', name: 'Hijau stabilo', hex: '#a6ff1c' },
  ] as { id: DesignReflective['edge']['color']; name: string; hex: string }[],
  edgeWidthCm: { min: 0, max: 3, step: 0.5 },
  /** Pita potongan (5.3): arah, panjang (tanpa batas atas), paling banyak 16. */
  orientations: [
    { id: 'mendatar', name: 'Mendatar' },
    { id: 'tegak', name: 'Tegak' },
  ] as { id: ReflectiveOrient; name: string }[],
  lengthCm: { min: 1, step: 0.5 },
  maxPieces: 16,
}

/** Bawaan pdh3d.js: mati, dada + lengan, 2 cm, tanpa tepi (oranye, 1 cm). */
export const DEFAULT_REFLECTIVE: DesignReflective = {
  on: false,
  placements: { dada: true, pinggang: false, lengan: true, bahu: false },
  widthCm: 2,
  edge: { position: 'tanpa', color: 'oranye', widthCm: 1 },
}

/** Pengaturan pita lengkap (yang tersimpan bisa sebagian / kosong). */
export function reflectiveOf(r?: Partial<DesignReflective>): DesignReflective {
  return {
    on: r?.on ?? DEFAULT_REFLECTIVE.on,
    placements: { ...DEFAULT_REFLECTIVE.placements, ...r?.placements },
    widthCm: r?.widthCm ?? DEFAULT_REFLECTIVE.widthCm,
    edge: { ...DEFAULT_REFLECTIVE.edge, ...r?.edge },
  }
}

/** Letak pita yang dipilih (hanya bila pita dipakai). */
export function reflectivePlacements(r?: Partial<DesignReflective>) {
  const p = reflectiveOf(r)
  return p.on ? REFLECTIVE_OPTIONS.placements.filter((l) => p.placements[l.id]) : []
}

export const cm = (v: number) => `${v.toLocaleString('id-ID', { maximumFractionDigits: 1 })} cm`

/** Catatan pita untuk ringkasan, WhatsApp & lembar produksi (kosong bila tanpa pita). Sama dengan teksPita() di demo 5.3. */
export function reflectiveText(r?: Partial<DesignReflective>, layers: DesignLayer[] = []): string {
  const p = reflectiveOf(r)
  const pieces = layers.filter((l) => isPiece(l) && !l.hidden) as ReflectiveLayer[]
  if (!p.on && !pieces.length) return ''
  const color = REFLECTIVE_OPTIONS.edgeColors.find((c) => c.id === p.edge.color)
  const pos = REFLECTIVE_OPTIONS.edgePositions.find((t) => t.id === p.edge.position)
  const tepi = p.edge.position === 'tanpa' || !p.edge.widthCm ? 'tanpa tepi' : `tepi ${color?.name.toLowerCase()} ${cm(p.edge.widthCm)} di ${pos?.name.toLowerCase()}`
  const parts: string[] = []
  if (p.on) parts.push(reflectivePlacements(p).map((l) => l.name.toLowerCase()).join(', ') || 'letak tetap belum dipilih')
  if (pieces.length) parts.push(piecesText(pieces))
  return `Pita reflektif ${cm(p.widthCm)}, ${tepi}; ${parts.join('; ')}`
}

/** Lebar tumpukan pita + tepi stabilo (cm), untuk kotak pilihan pita potongan. */
export function reflectiveStackCm(r?: Partial<DesignReflective>) {
  const p = reflectiveOf(r)
  const n = p.edge.position === 'tanpa' ? 0 : p.edge.position === 'keduanya' ? 2 : 1
  return p.widthCm + n * p.edge.widthCm
}

/** Potongan pita untuk pdh.setReflective({ pieces }) / setBis({ pieces }): titik tengah dalam cm atlas. */
export interface ReflectivePiece {
  x: number
  y: number
  lengthCm: number
  orient: ReflectiveOrient
  pola: Pola
}
/** Potongan pita reflektif desain ini, atau (cloth) potongan bis kainnya. */
export function tapePieces(model: Model3DSpec, layers: DesignLayer[], cloth = false): ReflectivePiece[] {
  return (layers.filter((l) => isPiece(l, cloth) && !l.hidden) as ReflectiveLayer[])
    .slice(0, REFLECTIVE_OPTIONS.maxPieces)
    .map((l) => {
      const b = layerCm(model, l)
      return { x: b.cx, y: b.cy, lengthCm: l.lengthCm, orient: l.orient, pola: SIDE_POLA[l.side] }
    })
}

/** Ganti lengan: pita tetap sepanjang aslinya; hanya digeser ke dalam pola bila memang muat (seperti gantiLengan di demo). */
function remapPita(l: ReflectiveLayer, cx: number, cy: number, [bx, by, bw, bh]: number[]): ReflectiveLayer {
  const tegak = l.orient === 'tegak'
  const hw = (tegak ? l.stackCm : l.lengthCm) / 2
  const hh = (tegak ? l.lengthCm : l.stackCm) / 2
  if (2 * hh + 0.5 <= bh) cy = Math.min(cy, by! + bh! - hh - 0.5)
  if (2 * hw <= bw!) cx = Math.max(bx! + hw, Math.min(bx! + bw! - hw, cx))
  return { ...l, x: (cx - bx!) / bw!, y: (cy - by!) / bh!, w: l.lengthCm / bw! }
}

const POLA_NAME: Record<string, string> = { depan: 'badan depan', depan_kiri: 'badan depan kiri', depan_kanan: 'badan depan kanan', belakang: 'punggung', lengan_kiri: 'lengan kiri', lengan_kanan: 'lengan kanan' }
export const polaName = (pola: Pola) => POLA_NAME[pola] ?? pola
/** Satu potongan untuk catatan pesanan, mis. "36 cm tegak di badan depan". */
export const pitaText = (l: ReflectiveLayer) => `${cm(l.lengthCm)} ${l.orient} di ${polaName(SIDE_POLA[l.side])}`
/** "2 potongan (36 cm tegak di badan depan; …)". */
export const piecesText = (pieces: ReflectiveLayer[]) => `${pieces.length} potongan (${pieces.map(pitaText).join('; ')})`

// ---------------------------------------------------------------
// Bis (list tepi) jas almamater. Batasnya sama dengan alma.json → bis dan setBis() di alma3d.js;
// disalin ke sini agar panel, ringkasan pesanan & lembar produksi tidak perlu memuat modul 3D.
// ---------------------------------------------------------------
export const BIS_OPTIONS = {
  widthCm: { min: 0.5, max: 2, step: 0.1 },
  /** Bis saku paling lebar 1 cm. */
  pocketMaxCm: 1,
  gapCm: { min: 0.5, max: 3, step: 0.1 },
  /** Ketiak: baris teratas bis lengan paling tinggi di sini (cm dari ujung lengan). */
  armpitCm: 39,
}

/** Bawaan alma3d.js: mati, abu-abu muda #c9c7c2, 1 cm, saku bentuk U, lengan 10 cm / jarak 1 cm. */
export const DEFAULT_BIS: DesignBis = {
  on: false,
  color: '#c9c7c2',
  widthCm: 1,
  pocketsTop: false,
  pocketsBottom: false,
  shapeTop: 'U',
  shapeBottom: 'U',
  sleeveRows: 0,
  sleeveFromCm: 10,
  sleeveGapCm: 1,
}

/** Pengaturan bis lengkap. Desain lama (pockets / pocketShape) = kedua kelompok saku sekaligus. */
export function bisOf(b: SavedBis = {}): DesignBis {
  const { pockets = false, pocketShape = 'U', ...rest } = b
  return { ...DEFAULT_BIS, pocketsTop: pockets, pocketsBottom: pockets, shapeTop: pocketShape, shapeBottom: pocketShape, ...rest }
}

/** Letak tertinggi bis lengan (cm dari ujung lengan), sama dengan getBis().lenganLetakMaksCm. */
export function bisSleeveMaxCm(b: DesignBis) {
  const n = Math.max(1, b.sleeveRows)
  return Math.max(0, Math.round((BIS_OPTIONS.armpitCm - n * b.widthCm - (n - 1) * b.sleeveGapCm) * 10) / 10)
}

