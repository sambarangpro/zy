// ==========================================================
// Ukuran baju jadi untuk pesanan penjahit (tailor), satu susunan per orang di daftar nama pesanan.
// Baju 3D di menu Ukuran dibentuk mengikuti angka orang yang dipilih; angkanya ikut ke pesanan, pesan WhatsApp,
// dan SPK. Desainnya sendiri tetap ukuran L. Kosong = ukuran L bawaan modelnya.
// ==========================================================
import type { Design } from '@/lib/design'
import type { Model3DSpec, SleeveId } from '@/lib/model3d'

export type FitId = 'dada' | 'perut' | 'pinggul' | 'bahu' | 'panjang' | 'lengan' | 'lingkarLengan'
export type DesignFit = Partial<Record<FitId, number>>

/** Urutan di menu, pesanan & SPK. `short`: nama di garis ukur saat kanvasnya kecil (HP). */
export const FIT_FIELDS: { id: FitId; name: string; short: string }[] = [
  { id: 'dada', name: 'Lingkar dada', short: 'Dada' },
  { id: 'perut', name: 'Lingkar perut', short: 'Perut' },
  { id: 'pinggul', name: 'Lingkar pinggul', short: 'Pinggul' },
  { id: 'bahu', name: 'Lebar bahu', short: 'Bahu' },
  { id: 'panjang', name: 'Panjang baju', short: 'Panjang' },
  { id: 'lengan', name: 'Panjang lengan', short: 'Lengan' },
  { id: 'lingkarLengan', name: 'Lingkar lengan', short: 'L. lengan' },
]

/**
 * Ukuran L tiap model (cm), dari `ukuran` di berkas paket 3D-nya; ganti bila ukuran dasar paketnya berubah.
 * Lingkar perut diukur dari modelnya, 50 cm di bawah leher. `lengan`: panjang & lebar rata tiap pilihan lengan;
 * lengan digulung memakai panjang sebelum digulung. Paket polo, jaket, hoodie & sweater tidak menyebut ukurannya: dihitung dari garis polanya,
 * dengan cara yang cocok untuk ukuran kaos. Jersey tidak ada di sini: dipesan per ukuran, tanpa menu Ukuran.
 */
const SIZE_L: Partial<Record<Model3DSpec['viewer'], { dada: number; perut: number; pinggul: number; bahu: number; panjang: number; lengan: Partial<Record<SleeveId, [length: number, width: number]>> }>> = {
  kaos: { dada: 100.8, perut: 100, pinggul: 108.8, bahu: 52.5, panjang: 72, lengan: { pendek: [24.7, 20.6], '34': [44.5, 20.5], panjang: [60.2, 20.5] } },
  pdh: { dada: 103, perut: 105, pinggul: 104.8, bahu: 45, panjang: 74.4, lengan: { panjang: [63, 18.6], gulung: [63, 18.6], pendek: [27.1, 19.5] } },
  kemeja: { dada: 103, perut: 105, pinggul: 105.4, bahu: 45, panjang: 77.1, lengan: { panjang: [63, 18.6], tanpa_manset: [63.7, 18.6], gulung: [63, 18.6], pendek: [27.1, 19.5] } },
  alma: { dada: 103.4, perut: 100.5, pinggul: 108.4, bahu: 46.4, panjang: 76.7, lengan: { panjang: [62.7, 19.6] } },
  polo: { dada: 102.8, perut: 105.3, pinggul: 112.6, bahu: 52.5, panjang: 73.7, lengan: { pendek: [27, 20.4], panjang: [60.2, 20.4] } },
  // Hoodie & sweater: pola badan & lengannya sama dengan jaket, dan ribnya berakhir di tempat yang sama
  hoodie: { dada: 107.9, perut: 109.8, pinggul: 116.5, bahu: 52, panjang: 70.5, lengan: { panjang: [61.5, 21] } },
  sweater: { dada: 107.9, perut: 109.8, pinggul: 116.5, bahu: 52, panjang: 70.5, lengan: { panjang: [61.5, 21] } },
  jaket: { dada: 107.9, perut: 109.8, pinggul: 116.5, bahu: 52, panjang: 70.5, lengan: { panjang: [61.5, 21] } },
  rompi: { dada: 111.8, perut: 111, pinggul: 112, bahu: 44.3, panjang: 68.1, lengan: {} },
}
/** Panjang lengan yang tampil di model (digulung = lebih pendek dari ukuran jahitnya). */
export const shownSleeve = (model: Model3DSpec) => (model.sleeve === 'gulung' ? 36.4 : SIZE_L[model.viewer]?.lengan[model.sleeve ?? 'panjang']?.[0])

/** Ukuran asli modelnya (cm), sebelum dibulatkan. */
export function modelFit(model: Model3DSpec, shirt?: Design['shirt']): DesignFit {
  const size = SIZE_L[model.viewer]
  if (!size) return {}
  const { lengan, ...body } = size
  const sleeve = lengan[model.sleeve ?? 'panjang']
  const hem = shirt?.ujung?.panjangCm
  return {
    ...body,
    // Kemeja: badannya bisa sudah dipanjangkan di menu Model
    ...(hem && { panjang: Math.max(hem.depan, hem.belakang) }),
    ...(sleeve && { lengan: sleeve[0], lingkarLengan: sleeve[1] * 2 }),
  }
}

const half = (n: number) => Math.round(n * 2) / 2

/** Ukuran yang bisa diisi untuk model ini, dengan angka bawaannya dan batas wajarnya. */
export function fitFields(model: Model3DSpec, shirt?: Design['shirt']) {
  const base = modelFit(model, shirt)
  return FIT_FIELDS.flatMap((f) => {
    const n = base[f.id]
    return n === undefined ? [] : [{ ...f, base: half(n), min: Math.ceil(n * 0.65), max: Math.floor(n * 1.6) }]
  })
}

/** Ukuran yang dipakai: hanya yang diisi dan masih dalam batas model ini; undefined = ukuran bawaan. */
export function fitOf(model: Model3DSpec | undefined, fit: DesignFit | undefined, shirt?: Design['shirt']): DesignFit | undefined {
  if (!model || !fit) return undefined
  const used = fitFields(model, shirt).flatMap((f) => {
    const n = fit[f.id]
    return n && n >= f.min && n <= f.max ? [[f.id, n]] : []
  })
  return used.length ? (Object.fromEntries(used) as DesignFit) : undefined
}

/** Semua ukuran orang ini, termasuk yang tidak diisi (memakai ukuran L); kosong = tidak diukur sendiri. */
export function fitRows(model: Model3DSpec | undefined, fit: DesignFit | undefined, shirt?: Design['shirt']) {
  const used = fitOf(model, fit, shirt)
  return used ? fitFields(model!, shirt).map((f) => ({ id: f.id, name: f.name, short: f.short, value: used[f.id] ?? f.base })) : []
}

/** Bahu yang jauh lebih lebar dari dadanya biasanya salah ukur: perbandingannya dilihat dari ukuran L modelnya. */
export function fitWarning(model: Model3DSpec, fit: DesignFit | undefined, shirt?: Design['shirt']) {
  const used = fitOf(model, fit, shirt)
  if (!used?.bahu && !used?.dada) return null
  const base = modelFit(model, shirt)
  const bahu = used.bahu ?? base.bahu!
  const dada = used.dada ?? base.dada!
  if (bahu / dada < (base.bahu! / base.dada!) * 1.15) return null
  const n = (x: number) => half(x).toLocaleString('id-ID')
  return `Bahu ${n(bahu)} cm terlalu lebar untuk lingkar dada ${n(dada)} cm. Coba ukur ulang bahu atau dadanya.`
}
