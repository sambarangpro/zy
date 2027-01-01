// ==========================================================
// Model desain pelanggan (warna kain + logo/teks) — disimpan otomatis.
// ==========================================================
import type { ViewSide } from '@/types'

/** 'printing' = ikut tercetak bersama kainnya (jersey). */
export type Technique = 'sablon' | 'bordir' | 'printing'
export const TECHNIQUE_LABEL: Record<Technique, string> = { sablon: 'Sablon', bordir: 'Bordir', printing: 'Printing' }

// ---------------------------------------------------------------
// Teknik rinci (model 3D yang mendukung efek, yaitu PDH 3D). Kuncinya sama dengan
// TECHNIQUES / STITCHES / THREAD_SIZES di pdh3d.js, jadi langsung dipakai drawLayer().
// ---------------------------------------------------------------
export type Finish = 'sablon_dtf' | 'sablon_plastisol' | 'bordir' | 'bordir_3d' | 'bordir_tempel'
export type Stitch = 'arsir' | 'tarik' | 'kontur'
export type ThreadSize = 'halus' | 'sedang' | 'tebal'

/** Satu warna gambar yang dibordir. */
export interface StitchColor {
  /** Warna di gambar (dari analyzeColors) — untuk mengenali bidangnya. */
  hex: string
  stitch: Stitch
  /** Arah benang (derajat): 0 mendatar, 90 tegak. Tidak dipakai untuk kontur. */
  angle: number
  /** Bordir 3D untuk warna ini; kosong = ikut teknik (3D hanya pada bordir_3d). */
  raised?: boolean
  /** Warna benang bila beda dari warna gambar. */
  thread?: string
}

/** Latar bordir tempel (emblem). */
export interface PatchStyle {
  cloth: string
  border: string
}

export const FINISHES: Finish[] = ['sablon_dtf', 'sablon_plastisol', 'bordir', 'bordir_3d', 'bordir_tempel']
export const FINISH_LABEL: Record<Finish, string> = {
  sablon_dtf: 'Sablon DTF',
  sablon_plastisol: 'Sablon plastisol',
  bordir: 'Bordir langsung',
  bordir_3d: 'Bordir 3D (timbul)',
  bordir_tempel: 'Bordir tempel (emblem)',
}
export const STITCH_LABEL: Record<Stitch, string> = { arsir: 'Arsiran', tarik: 'Tarikan', kontur: 'Kontur' }
export const THREAD_LABEL: Record<ThreadSize, string> = { halus: 'Halus', sedang: 'Sedang', tebal: 'Tebal' }
export const DEFAULT_PATCH: PatchStyle = { cloth: '#17181a', border: '#c9a227' }

export const isEmbroidery = (f?: Finish) => f === 'bordir' || f === 'bordir_3d' || f === 'bordir_tempel'
/** Teknik rinci → keluarga teknik (dipakai harga & label lama). */
export const finishFamily = (f: Finish): Technique => (isEmbroidery(f) ? 'bordir' : 'sablon')

interface LayerBase {
  id: string
  side: ViewSide
  /** Jersey: pola kaki celana tempat lapisan ini (sisi depan & belakang punya lebih dari satu pola); kosong = pola sisinya. */
  pola?: string
  /** Titik tengah, 0–1 relatif terhadap bidang gambar. */
  x: number
  y: number
  /** Lebar, 0–1 relatif terhadap lebar bidang gambar. */
  w: number
  rotation: number
  flipX: boolean
  opacity: number
  technique: Technique
  /** Teknik rinci + efeknya di kain (hanya model 3D yang mendukung efek). Kosong = tanpa efek. */
  finish?: Finish
  /** Bordir: tebal helai benang untuk seluruh gambar (bawaan sedang). */
  threadSize?: ThreadSize
  /** Bordir: jenis tusukan tiap warna gambar (teks: satu warna, mengikuti warna teks). */
  stitchColors?: StitchColor[]
  /** Bordir tempel: kain dasar & benang tepi emblem. */
  patch?: PatchStyle
  name: string
  hidden?: boolean
  locked?: boolean
  /** Lanyard: gambar di tali diulang tiap sekian cm (titik tengah ke titik tengah); kosong = sekali saja. */
  repeatCm?: number
}

/**
 * Campuran gambar dengan kain (tanpa mengubah gambar asli):
 * multiply = latar putih hilang, screen = latar hitam hilang.
 */
export type ImageBlend = 'multiply' | 'screen'

export interface ImageLayer extends LayerBase {
  type: 'image'
  src: string
  blend?: ImageBlend
  /** Rasio tinggi/lebar gambar asli. */
  aspect: number
  /** Logo ZY di jersey: bebas dipindah, diperbesar & diwarnai, tetapi selalu ada. */
  brand?: boolean
  /** Logo ZY: tempat pilihannya, selama bagian itu (baju / celana) tidak dibuat; dikembalikan begitu bagiannya dibuat lagi. */
  home?: Pick<LayerBase, 'side' | 'pola' | 'x' | 'y' | 'w'>
  /** Seluruh gambarnya diberi warna ini (logo satu warna). */
  tint?: string
  /** Lanyard: desain jadi pelanggan yang memenuhi bidangnya (dibuat fullArt(), tidak disimpan di `layers`). */
  full?: boolean
}

export interface TextLayer extends LayerBase {
  type: 'text'
  text: string
  font: string
  weight: 400 | 700
  color: string
  letterSpacing: number
  /** Kotak luar persegi panjang (papan nama), warnanya sama dengan teks. */
  box?: boolean
  /** Ruang kiri-kanan & atas-bawah kotak (satuan tinggi huruf); kosong = TEXT_BOX. */
  boxPadX?: number
  boxPadY?: number
  /** Kelengkungan sudut kotak: 0 = siku, 1 = ujung bulat penuh; kosong = TEXT_BOX.radius. */
  boxRound?: number
  /** Jersey: nama / nomor pemain. Tinggi huruf besarnya tetap (cm) selama lebarnya tidak melebihi `maxCm`; semua nomor di satu jersey selalu sama. */
  team?: { kind: 'nama' | 'nomor'; capCm: number; maxCm: number }
}

/** Kotak luar teks, dalam satuan ukuran huruf (1 = tinggi huruf 100 px → 100). */
export const TEXT_BOX = { padX: 0.6, padY: 0.38, stroke: 0.11, radius: 0.18 }

/** Potongan pita reflektif (PDH 5.3): lapisan yang dipilih, diseret & dihapus seperti gambar, tetapi dirender
 *  penampil lewat setReflective({ pieces }). Lebar & tepinya ikut pengaturan pita (Design.reflective).
 *  w = panjang / lebar pola (boleh > 1: pita terpotong di jahitan); rotation 90 bila tegak. */
export type ReflectiveOrient = 'mendatar' | 'tegak'
export interface ReflectiveLayer extends LayerBase {
  type: 'pita'
  /** Potongan bis kain (PDH & kemeja), bukan pita reflektif: lebar & warnanya ikut pengaturan bis kain (Design.shirt.bis). */
  cloth?: boolean
  orient: ReflectiveOrient
  /** Panjang pita (cm), paling kecil 1 cm, tanpa batas atas. */
  lengthCm: number
  /** Lebar tumpukan pita + tepi stabilo (cm), untuk kotak pilihan; diperbarui saat pengaturan pita berubah. */
  stackCm: number
}

export type DesignLayer = ImageLayer | TextLayer | ReflectiveLayer
/** Potongan pita reflektif atau bis kain (bukan logo / teks). */
export const isPita = (l: DesignLayer): l is ReflectiveLayer => l.type === 'pita'
/** Logo ZY yang selalu ada di jersey. */
export const isBrand = (l: DesignLayer): l is ImageLayer & { brand: true } => l.type === 'image' && !!l.brand
/** Hanya potongan pita reflektif, atau (cloth) hanya potongan bis kain. */
export const isPiece = (l: DesignLayer, cloth = false): l is ReflectiveLayer => l.type === 'pita' && !!l.cloth === cloth

/** Garis jahitan mendatar di badan (PDH 3D): sakelar + tinggi (cm turun dari bahu). */
export interface DesignSeam {
  on: boolean
  heightCm: number
}

/** Pita reflektif (PDH 5.2): bentuknya sama dengan pdh.getReflective(); satu pengaturan untuk semua letak. */
export type ReflectivePlacement = 'dada' | 'pinggang' | 'lengan' | 'bahu'
export type ReflectiveEdgePosition = 'tanpa' | 'atas' | 'bawah' | 'keduanya'
export interface DesignReflective {
  on: boolean
  placements: Record<ReflectivePlacement, boolean>
  widthCm: number
  edge: { position: ReflectiveEdgePosition; color: 'oranye' | 'hijau'; widthCm: number }
}

export type BisShape = 'U' | 'atas'
/** Bis (list tepi) timbul pada jas almamater: satu warna & lebar untuk semua letak. Kosong = tanpa bis. */
export interface DesignBis {
  /** Tepi kerah, lapel, tepi depan & kelim depan. */
  on: boolean
  color: string
  widthCm: number
  /** Bis saku atas (dada) & saku bawah: sakelar dan bentuk sendiri-sendiri. */
  pocketsTop: boolean
  pocketsBottom: boolean
  shapeTop: BisShape
  shapeBottom: BisShape
  /** Baris pita melingkar di kedua lengan (0 = tanpa). */
  sleeveRows: 0 | 1 | 2
  /** Tepi bawah baris bawah, diukur dari ujung lengan (0 = tepat di bibir lengan). */
  sleeveFromCm: number
  /** Jarak antar-baris (2 baris). */
  sleeveGapCm: number
}

/** Bis yang tersimpan: boleh sebagian, atau dengan nama lama (satu pengaturan untuk semua saku). Baca lewat bisOf(). */
export type SavedBis = Partial<DesignBis> & { pockets?: boolean; pocketShape?: BisShape }

// ---------------------------------------------------------------
// Saku yang bisa dipilih & digeser (jas almamater, rompi, PDH). Isi `list` sama dengan getSaku() di penampilnya.
// ---------------------------------------------------------------
/** `saku2`, `saku3`, `tutup2` = warna kedua & ketiga kain saku / tutupnya (PDH & kemeja). */
export type PocketColorKey = 'saku' | 'saku2' | 'saku3' | 'tutup' | 'tutup2' | 'kancing' | 'besi' | 'ritsleting'
/** Sambungan dua warna kain: letaknya (0–100% dari bagiannya) & kemiringannya (derajat: 0 tegak, ±90 mendatar). */
export interface Join {
  letak: number
  miring: number
}
/** Sambungan warna kedua & ketiga kain saku, dan warna kedua tutupnya. */
export type PocketJoin = 'saku' | 'saku3' | 'tutup'
export interface PocketEntry {
  id: number
  jenis: string
  ukuran: string
  sudut: string
  tutup: string
  kunci: string
  /** Jas: kemiringan (derajat, positif = ujung ke arah samping badan naik). Rompi & PDH tidak punya. */
  putar?: number
  /** Rompi & PDH: arah saku ritsleting ('mendatar' | 'tegak' | 'tetap') & lipit di tengah saku. */
  arah?: string
  lipit?: boolean
  /** Ukuran sendiri (cm); null = ukuran normal. */
  lebar: number | null
  tinggi: number | null
  /** Rompi, PDH & kemeja, saku bibir: tinggi sisi luarnya bila beda dari sisi dalam (cm). */
  tinggiLuar?: number | null
  /** Warna khusus saku ini; null = ikut warna umum. */
  warna: Partial<Record<PocketColorKey, string>> | null
  /** Rompi, PDH & kemeja: letak sambungan pada saku yang berwarna lebih dari satu. */
  sambungan?: Partial<Record<PocketJoin, Join>> | null
  /** Rompi, PDH & kemeja: potongan warna badan menerus di saku ini, selama sakunya sewarna badan. */
  ikutPotongan?: boolean
  /** Juga dipasang di sisi seberang, dicerminkan. */
  pasangan: boolean
  pola: string
  /** Pusat saku di atlas (cm). */
  x: number
  y: number
}
/** Area cetak yang tersedia pada susunan saku ini (getAreaCetak); `saku` = id saku di bawahnya. */
export interface PocketArea {
  id: string
  nama: string
  pola: string
  saku?: number
  x_cm: number
  y_cm: number
  w_cm: number
  h_cm: number
  rot?: number
}
/** Susunan saku satu desain beserta hasil hitungan penampil 3D-nya, agar harga & pesanan tidak perlu memuat 3D. */
export interface DesignPockets {
  list: PocketEntry[]
  areas: PocketArea[]
  /** Per id saku: jarak tepi dalam ke garis tengah & tepi bawah ke ujung bawah bajunya (cm). Saku di lengan: `top` = tepi atas dari puncak lengan. */
  place: Record<string, { inner: number; bottom: number; top?: number; cloth?: PocketCloth }>
}
/** Ujung satu sambungan, diukur seperti memakai penggaris: di tepi atas / bawah = cm dari sisi dalam, di sisi dalam / luar = cm dari tepi bawah. */
export interface JoinEnd {
  tepi: 'atas' | 'bawah' | 'dalam' | 'luar'
  cm: number
}
/** Saku yang kainnya lebih dari satu warna: ukuran jadi tiap potongannya (tanpa kampuh) dan letak kedua ujung tiap sambungannya. */
export interface PocketCloth {
  pieces: { key: PocketColorKey; hex: string | null; w: number; h: number }[]
  joins: Partial<Record<PocketJoin, JoinEnd[]>>
}

// ---------------------------------------------------------------
// Pilihan rompi (penampil rompi3d.js 1.6). Bentuk isinya sama dengan getter di penampilnya.
// ---------------------------------------------------------------
export type TapeCloth = 'kain' | 'nilon' | 'garis' | 'reflektif'
/** Satu pita / bis yang dijahit di badan (getPita). */
export interface VestTape {
  id: string
  bahan: TapeCloth
  arah: 'mendatar' | 'tegak'
  sisi: 'keduanya' | 'depan' | 'belakang'
  lebarCm: number
  warna: string
  /** Hanya bis kain dua warna; satu warna = keduanya tidak ada. Mendatar: letak dari kiri ke kanan badan depan; tegak: dari bawah ke atas. */
  warna2?: string | null
  sambungan?: Join & { cermin: boolean }
  /** Kain stabilo di tepi pita reflektif ('atas' pada pita tegak = sisi luar). */
  tepi: { posisi: ReflectiveEdgePosition; warna: 'oranye' | 'hijau'; lebarCm: number }
  /** Pita tegak: null = sampai ujung bawah. */
  panjangCm: number | null
  /** Pita mendatar: cm dari ujung bawah ke tengah pita. */
  tinggi: number | null
  /** Pita tegak: cm dari garis tengah di bahu. */
  x: number | null
}
export type VestVent = 'tanpa' | 'utuh' | 'lurus' | 'lancip' | 'tegak'
export type VestEdge = 'leher' | 'lengan' | 'bawah' | 'saku'
export type HoodState = 'punggung' | 'dipakai' | 'lepas'
export interface DesignVest {
  kain: string
  kerah: string
  /** Hanya kerah tinggi (cm). */
  tinggiKerah: number | null
  depan: { tutup: 'ritsleting' | 'kancing'; kancing: 'kancing' | 'besi'; penutup: boolean }
  /** null = tanpa kupluk; selain itu cara menampilkannya (pesanannya sama). */
  kupluk: HoodState | null
  lidahBahu: boolean
  belahan: boolean
  ventilasi: {
    jenis: VestVent
    utuh: { y: number }
    lurus: { y: number }
    lancip: { y: number }
    tegak: { x: number; y: number; panjang: number }
    /** Warna puring jala di balik celahnya. */
    warna: string
  }
  /** Reflektif di tepi kain. */
  bis: { jenis: 'tanpa' | 'reflektif'; letak: Record<VestEdge, boolean>; lebarCm: number }
  pita: VestTape[]
  /** Hitungan penampil untuk pesanan, agar halaman pesanan tidak perlu memuat 3D. */
  hitung: {
    /** Banyaknya kancing depan yang tampak. */
    kancing: number
    /** Lebar reflektif di kerah bila lebih sempit dari yang dipilih. */
    lebarKerahCm: number
    /** Celah tegak digeser masuk sekian cm karena pita di tepi. */
    celahMasuk: number
    pita: Record<string, { geser: number; bawah?: number; tepiBahu?: boolean }>
  }
}

// ---------------------------------------------------------------
// Pilihan PDH (penampil pdh3d.js 6.5) & kemeja (kemeja3d.js 1.3.1). Bentuk isinya sama dengan getter di penampilnya.
// ---------------------------------------------------------------
/** Lidah kain kecil berkancing di punggung (seragam petugas keamanan). */
export interface BackFlap {
  /** Dilihat dari pemakainya. */
  sisi: 'tanpa' | 'kiri' | 'kanan' | 'keduanya'
  arah: 'mendatar' | 'miring' | 'tegak'
  kunci: 'kancing' | 'besi' | 'perekat'
  panjang: number
  lebar: number
  /** Tengah lidah: cm dari garis tengah punggung, dan tingginya di atlas. */
  x: number
  y: number
}
/** Bis dari kain dengan warna bebas; letaknya sama dengan pita reflektif. Potongannya = lapisan 'pita' ber-`cloth`. */
export interface ClothBis {
  on: boolean
  placements: Record<ReflectivePlacement, boolean>
  widthCm: number
  color: string
  /** Warna kedua (null = satu warna) dan sambungannya. `cermin` = kiri & kanan dada bercermin, `letakLengan` = letak sambungan di bis lengan (%). */
  color2?: string | null
  sambungan?: Join & { cermin: boolean; letakLengan: number }
}
/** Kemeja: ujung bawah melengkung / lurus, dipanjangkan sekian cm, dan belahan di kedua samping (0 = tanpa). */
export interface ShirtHem {
  bentuk: 'lengkung' | 'lurus'
  tambahCm: number
  belahanCm: number
  /** Hitungan penampil untuk pesanan: panjang jadi dari bahu, dan kancing ketujuh bila dipanjangkan cukup jauh. */
  panjangCm: { depan: number; belakang: number; sisi: number }
  kancingTambahan: boolean
}
/** Pilihan kemeja & PDH. Yang bertanda tanya hanya ada di salah satunya (PDH: lidah & ventilasi; kemeja: ujung bawah). */
export interface DesignShirt {
  /** Bahan yang dipilih (id di FABRICS); kosong = belum dipilih di Studio, ikut halaman pesanan. */
  bahan?: string
  kerah: string
  /** Hanya kerah yang tingginya bisa diatur (cm). */
  tinggiKerah: number | null
  lidahBahu?: boolean
  ventilasi?: DesignVest['ventilasi']
  lidahPunggung?: BackFlap
  bis: ClothBis
  ujung?: ShirtHem
  /** Hitungan penampil untuk pesanan: celah ventilasi digeser masuk / turun sekian cm supaya tidak tertutup pita. */
  hitung?: { celahMasuk: number; celahTurun: number }
}

// ---------------------------------------------------------------
// Potongan warna: badan & lengan dibagi garis potong, tiap bidang di antaranya satu potongan kain dengan warna sendiri.
// `garis` & `warna` sama dengan getPotongan() di penampil; dipakai model mana pun yang penampilnya mendukung (Model3DSpec.cuts).
// ---------------------------------------------------------------
/** Titik garis potong di atlas (cm); angka ketiga 1 = sudut tajam. */
export type CutPoint = [number, number] | [number, number, 1]
/** Bis kain di sepanjang satu garis potong. */
export interface CutPiping extends Join {
  lebarCm: number
  warna: string
  warna2: string | null
}
export interface CutLine {
  id: number
  pola: string
  titik: CutPoint[]
  tertutup: boolean
  /** Juga di sisi seberang (kiri & kanan). */
  cermin: boolean
  /** Garis yang sampai di jahitan samping diteruskan ke sisi badan di baliknya. */
  terus: boolean | 'otomatis'
  jahit: 'tindas' | 'tanpa'
  bis: CutPiping | null
  /** Bagian dari bentuk siap pakai ini. */
  bentuk?: string
}
/** Warna satu potongan, dikenali dari satu titik di dalamnya. */
export interface CutColor {
  pola: string
  x: number
  y: number
  warna: string
  bentuk?: string
}
export interface DesignCuts {
  garis: CutLine[]
  warna: CutColor[]
  /** Hitungan penampil untuk harga, pesanan & lembar produksi, agar halamannya tidak perlu memuat 3D. */
  hasil: {
    /** Potongan yang berwarna sendiri: ukuran terluar tanpa kampuh (cm). */
    kain: { nomor: number; nama: string; warna: string; w: number; h: number }[]
    /** Garis buatan sendiri satu per satu; garis dari satu bentuk siap pakai digabung. */
    garis: { nama: string; panjangCm: number; bis: CutPiping | null }[]
    /** Catatan untuk penjahit (potongan terlalu sempit, lekukan terlalu tajam). */
    catatan: string[]
  }
}

// ---------------------------------------------------------------
// Pilihan jersey bola / futsal (penampil jersey3d.js 1.2). Panjang lengannya di Design.sleeve.
// ---------------------------------------------------------------
export type JerseyShow = 'setelan' | 'baju' | 'celana'
export type JerseyCut = 'biasa' | 'raglan'
export type JerseyCuff = 'biasa' | 'rib' | 'karet'
/** Bagian yang bisa diberi motif sendiri. */
export type JerseyPart = 'depan' | 'belakang' | 'lengan' | 'celana_kanan' | 'celana_kiri' | 'kerah'
/** Gambar motif satu bagian. `scale` 1 = pas menutup bagiannya, di bawah 1 = diulang; geserannya dalam cm. */
export interface JerseyMotif {
  src: string
  name: string
  /** Warna rata-ratanya: menentukan logo ZY, nama & nomor baru di atasnya hitam atau putih. */
  tone?: string
  scale: number
  x: number
  y: number
}
/** Satu berkas desain yang disusun menurut pola cutting toko; `src` = berkas aslinya (data URL) untuk produksi. */
export interface JerseyPattern {
  name: string
  src: string
  /** Yang terbaca dari berkasnya: potongan baju, warna kerah & bagian keduanya. */
  cut: JerseyCut
  collar: string | null
  collar2: string | null
  /** Warna rata-rata tiap bagian baju di berkas itu (kunci = slot warna). */
  tones?: Record<string, string>
  /** Warna sebelum berkasnya dipasang, dikembalikan saat dilepas. */
  colors: Record<string, string>
}
export interface DesignJersey {
  tampil: JerseyShow
  /** Baju dimasukkan ke celana (hanya satu setel). */
  masuk: boolean
  kerah: string
  /** Hoodie: tudungnya dipakai atau di pundak (produknya sama), dan talinya. */
  tudung: 'dipakai' | 'pundak'
  tali: boolean
  potongan: JerseyCut
  ujung: JerseyCuff
  motif?: Partial<Record<JerseyPart, JerseyMotif>>
  pola?: JerseyPattern
}

// ---------------------------------------------------------------
// Pilihan kaos polo (penampil polo3d.js 1.1). Panjang lengannya di Design.sleeve.
// ---------------------------------------------------------------
export interface DesignPolo {
  bahan: string
  /** Bagian depan: 2 kancing, 3 kancing, atau resleting. */
  bukaan: string
  ujung: 'biasa' | 'rib'
  /** Saku tempel di dada kiri. */
  saku: boolean
  /** Garis warna yang dirajut di kerah & rib lengan; null = tanpa garis. */
  garis: { kerah: string | null; manset: string | null }
}

// ---------------------------------------------------------------
// Pilihan jaket (penampil jaket3d.js 1.1). Isinya sama dengan getPilihan() di penampilnya; daftarnya di info.pilihan.
// ---------------------------------------------------------------
export interface DesignJaket {
  kain: string
  /** Isi jaketnya: tipis, sedang, atau tebal. */
  ketebalan: string
  kerah: string
  kupluk: 'tanpa' | 'lepas' | 'permanen' | 'gulung'
  /** Cara kupluknya diperlihatkan (produknya sama); null = tanpa kupluk. */
  keadaan: string | null
  /** Ujung lengan. */
  lengan: string
  /** Bagian bawah badan: ban kain, karet, atau rib. */
  bawah: string
}

// ---------------------------------------------------------------
// Pilihan hoodie (penampil hoodie3d.js 1.0). Isinya sama dengan getPilihan() di penampilnya; daftarnya di info.pilihan.
// ---------------------------------------------------------------
export interface DesignHoodie {
  /** 'jumper' (tanpa bukaan) atau 'resleting'. */
  model: string
  /** Cara kupluknya diperlihatkan (produknya sama): 'turun' atau 'dipakai'. */
  kupluk: string
}

// ---------------------------------------------------------------
// Pilihan sweater (penampil sweater3d.js 1.0). Isinya sama dengan getPilihan() di penampilnya; daftarnya di info.pilihan.
// ---------------------------------------------------------------
export interface DesignSweater {
  /** Saku depan: 'tanpa' atau 'kanguru'. */
  saku: string
}

// ---------------------------------------------------------------
// Pilihan lanyard (penampil lanyard3d.js 1.1); daftarnya di info.pilihan.
// ---------------------------------------------------------------
/** Desain jadi untuk satu bidang: gambar yang tampil (`name` = nama berkasnya), dan berkas cetak yang tidak bisa ditampilkan (CDR, EPS, PSD, TIFF). */
export interface LanyardArt {
  name?: string
  src?: string
  print?: string
}
export interface DesignLanyard {
  kait: string
  /** '' = tanpa stopper. */
  stopper: string
  /** Desain jadi kiriman pelanggan per bidang; kosong = memakai logo & teks dari Studio saja. */
  desain?: Partial<Record<ViewSide, LanyardArt>>
}

export interface Design {
  productId: string
  colors: Record<string, string>
  layers: DesignLayer[]
  /** Hanya model 3D yang punya garis jahitan badan; warna bagian atas ada di colors.yoke_depan / yoke_belakang. */
  seams?: Partial<Record<'depan' | 'belakang', DesignSeam>>
  /** Pilihan lengan ('tanpa_manset' | 'gulung' | 'pendek' | '34' | 'panjang'); kosong = lengan bawaan produk. */
  sleeve?: string
  /** Hanya PDH: pita reflektif; kosong = tanpa pita. */
  reflective?: DesignReflective
  /** Hanya jas almamater: bis tepi; kosong = tanpa bis. */
  bis?: SavedBis
  /** Jas, rompi, PDH, kemeja & jaket: saku yang sudah diubah pelanggan; kosong = susunan awal modelnya. */
  pockets?: DesignPockets
  /** Hanya rompi: kain, kerah, ritsleting/kancing, kupluk, ventilasi, pita, …; kosong = bawaan. */
  vest?: DesignVest
  /** PDH & kemeja: bahan, kerah, bis kain, dan pilihan khususnya masing-masing; kosong = bawaan. */
  shirt?: DesignShirt
  /** Potongan warna badan & lengan; kosong = tanpa. */
  cuts?: DesignCuts
  /** Hanya jersey: satu setel / baju / celana, kerah, potongan, motif, …; kosong = bawaan. */
  jersey?: DesignJersey
  /** Hanya kaos polo: bagian depan, bahan, ujung lengan, saku & garis rajutan; kosong = bawaan. */
  polo?: DesignPolo
  /** Hanya jaket: kain, ketebalan, kerah, kupluk, ujung lengan & bagian bawah; kosong = bawaan. */
  jaket?: DesignJaket
  /** Hanya hoodie: jumper / resleting & cara kupluknya diperlihatkan; kosong = bawaan. */
  hoodie?: DesignHoodie
  /** Hanya sweater: tanpa saku / saku kanguru; kosong = bawaan. */
  sweater?: DesignSweater
  /** Hanya lanyard: kait, stopper & desain jadi tiap bidang; kosong = bawaan. */
  lanyard?: DesignLanyard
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
function withKnownFonts(design: Design): Design {
  if (!design.layers.some((l) => l.type === 'text' && !TEXT_FONTS.some((f) => f.family === l.font))) return design
  return {
    ...design,
    layers: design.layers.map((l) => (l.type === 'text' && !TEXT_FONTS.some((f) => f.family === l.font) ? { ...l, font: 'Montserrat' } : l)),
  }
}

/** Raglan sempat tayang dengan lengan navy bawaan; desain yang masih memakai warna bawaan lama itu ikut warna bawaan baru. */
function oldRaglanDefaults(d: Design): Design {
  const c = d.colors
  if (d.productId !== 'kaos-raglan' || c.sleeves !== '#1f2a44' || (c.trim && c.trim !== '#ffffff')) return d
  const { sleeves: _s, trim: _t, ...rest } = c
  return { ...d, colors: rest }
}

/** Jas sebelum saku bisa dipilih: satu warna "tutup kantong" untuk semua kain saku → warna Saku ikut warna itu. */
function oldPocketColor(d: Design): Design {
  const c = d.colors
  return d.productId === 'almamater' && c.flap && !c.pocket ? { ...d, colors: { ...c, pocket: c.flap } } : d
}

/** Desain yang disimpan versi situs sebelumnya → bentuk sekarang. */
export const upgradeDesign = (d: Design): Design => withKnownFonts(oldPocketColor(oldRaglanDefaults(d)))

/** Rasio tinggi/lebar teks, diukur dengan canvas (dipakai untuk kotak seleksi). */
const measureCanvas = typeof document !== 'undefined' ? document.createElement('canvas').getContext('2d') : null
function textWidth100(layer: Pick<TextLayer, 'text' | 'font' | 'weight' | 'letterSpacing'>) {
  if (!measureCanvas) return 300
  measureCanvas.font = `${layer.weight} 100px "${layer.font}"`
  return Math.max(...layer.text.split('\n').map((l) => measureCanvas.measureText(l).width + Math.max(0, l.length - 1) * layer.letterSpacing * 100), 1)
}
type TextMeasure = Pick<TextLayer, 'text' | 'font' | 'weight' | 'letterSpacing' | 'box' | 'boxPadX' | 'boxPadY' | 'boxRound'>

/** Ukuran kotak papan nama dalam satuan tinggi huruf: lebar teks, jumlah baris, ruang, & jari-jari sudut. */
export function textBoxMetrics(layer: TextMeasure) {
  const tw = textWidth100(layer) / 100
  const lines = layer.text.split('\n').length
  const padX = layer.boxPadX ?? TEXT_BOX.padX
  const padY = layer.boxPadY ?? TEXT_BOX.padY
  const half = Math.max(0.01, Math.min(tw + 2 * padX, lines * 1.18 + 2 * padY) - TEXT_BOX.stroke) / 2
  const round = layer.boxRound ?? Math.min(1, TEXT_BOX.radius / half)
  return { tw, lines, padX, padY, round, radius: round * half }
}
export function textAspect(layer: TextMeasure) {
  if (!measureCanvas) return 0.3
  if (!layer.box) return (layer.text.split('\n').length * 118) / textWidth100(layer)
  const m = textBoxMetrics(layer)
  return (m.lines * 1.18 + 2 * m.padY) / (m.tw + 2 * m.padX)
}
/** Lebar teks berkotak ÷ lebar teks tanpa kotak (ukuran huruf tetap saat kotak dinyalakan). */
export function textBoxScale(layer: TextMeasure) {
  const m = textBoxMetrics(layer)
  return (m.tw + 2 * m.padX) / m.tw
}

/** Lebar nama / nomor pemain (cm) supaya huruf besarnya setinggi `capCm`; yang terlalu panjang mengecil sampai muat di `maxCm`. */
export function teamWidthCm(layer: TextLayer, team = layer.team!) {
  const width = textWidth100(layer) // lebih dulu: font penggarisnya ikut dipasang di sini
  const cap = measureCanvas?.measureText('H0').actualBoundingBoxAscent || 78
  return Math.min(team.maxCm, (width / cap) * team.capCm)
}

export function layerAspect(layer: DesignLayer) {
  if (layer.type === 'pita') return layer.stackCm / Math.max(layer.lengthCm, 0.1)
  return layer.type === 'image' ? layer.aspect : textAspect(layer)
}

/** Nama teknik satu lapisan (rinci bila ada). */
export function techniqueLabel(layer: DesignLayer) {
  if (layer.type === 'pita') return layer.cloth ? 'Bis kain' : 'Pita reflektif'
  return layer.finish ? FINISH_LABEL[layer.finish] : TECHNIQUE_LABEL[layer.technique]
}

/** Warna bordir yang dipakai: teks selalu satu warna = warna teksnya. */
export function stitchColorsOf(layer: DesignLayer): StitchColor[] | undefined {
  if (layer.type === 'pita' || !isEmbroidery(layer.finish)) return undefined
  if (layer.type === 'text') return [{ stitch: 'tarik', angle: 0, ...layer.stitchColors?.[0], hex: layer.color }]
  return layer.stitchColors
}

/** Catatan untuk operator produksi: tebal benang, tusukan tiap warna, latar emblem. */
export function finishNotes(layer: DesignLayer): string[] {
  if (!isEmbroidery(layer.finish)) return []
  const notes = [`Benang ${THREAD_LABEL[layer.threadSize ?? 'sedang'].toLowerCase()}`]
  for (const c of stitchColorsOf(layer) ?? []) {
    const raised = c.raised ?? layer.finish === 'bordir_3d'
    // Bordir 3D selalu satin melintang garis (pdh3d.js 5.1): jenis & arah tusukan tidak dipakai
    const parts = raised ? ['3D, satin melintang garis'] : [STITCH_LABEL[c.stitch]]
    if (!raised && c.stitch !== 'kontur') parts.push(`arah ${Math.round(c.angle)}°`)
    parts.push(`benang ${(c.thread ?? c.hex).toUpperCase()}`)
    notes.push(`${c.hex.toUpperCase()}: ${parts.join(', ')}`)
  }
  if (layer.finish === 'bordir_tempel') {
    const p = layer.patch ?? DEFAULT_PATCH
    notes.push(`Emblem: kain ${p.cloth.toUpperCase()}, tepi ${p.border.toUpperCase()}`)
  }
  return notes
}
