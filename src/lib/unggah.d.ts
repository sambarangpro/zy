// Deklarasi tipe untuk unggah.js (paket_3d_lanyard 1.1): membaca berkas desain pelanggan menjadi gambar.
/** Isi atribut `accept` untuk pilihan berkasnya. */
export const TERIMA: string
/**
 * PDF, AI (berisi PDF), SVG, JPG, PNG, WebP → `gambar` seukuran bidangnya. EPS, CDR, PSD, TIFF: jenis 'cetak', tanpa gambar.
 * `catatan` = kalimat untuk pelanggan (kosong bila tidak ada). Berkas rusak / terkunci melempar Error berpesan siap tampil.
 */
export function bacaDesain(berkas: File, opsi?: { w_cm?: number; h_cm?: number; px?: number; penuh?: boolean }): Promise<{ jenis: string; gambar: HTMLCanvasElement | null; catatan: string }>
