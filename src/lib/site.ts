// ==========================================================
// Setelan situs (tema, volume suara rak) — dipilih di Dasbor Admin, disimpan di database online
// (lib/cloud.ts), jadi berlaku untuk semua pengunjung. Cadangannya src/config/site.json (ikut terbit).
// ==========================================================
import published from '@/config/site.json'
import { cloudValue, isCloudAdmin, loadCloud, mustFinish, saveCloud } from '@/lib/cloud'

type SiteSettings = { theme?: unknown; volume?: unknown }

/**
 * 'cloud' = tersimpan di database (admin yang sudah masuk): semua perangkat langsung ikut.
 * 'file'  = pratinjau komputer pemilik: src/config/site.json ditulis (ikut terbit setelah commit).
 * 'failed' = tidak tersimpan di mana pun.
 */
export type SiteSaved = 'cloud' | 'file' | 'failed'

let queue: Promise<unknown> = Promise.resolve()

/** Simpan sebagian setelan. Bergiliran, supaya tema dan volume yang diubah berdekatan tidak saling menimpa. */
export function saveSite(patch: SiteSettings): Promise<SiteSaved> {
  const job = queue.then(() => writeSite(patch))
  queue = job
  return mustFinish(job)
}

/** Setelan lain diambil segar dari database, supaya tidak tertimpa nilai lama. Tidak pernah melempar galat. */
async function writeSite(patch: SiteSettings): Promise<SiteSaved> {
  if (await isCloudAdmin()) {
    try {
      const fresh = await loadCloud(true)
      if (!fresh) throw new Error('Database belum bisa dihubungi')
      await saveCloud<SiteSettings>('site', { ...(fresh.site as SiteSettings | undefined), ...patch })
      return 'cloud'
    } catch {
      // coba file pratinjau di bawah
    }
  }
  try {
    const res = await fetch('/api/site', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...published, ...patch }),
    })
    if (res.ok) return 'file'
  } catch {
    // tidak ada server pratinjau
  }
  return 'failed'
}

// ---------- Volume suara rak ----------

const isVolume = (v: unknown): v is number => typeof v === 'number' && v >= 0 && v <= 100

/** Volume yang ikut terbit (0 = mati, 100 = paling keras), dipakai sebelum database menjawab. */
export const publishedVolume = isVolume(published.volume) ? published.volume : 45

/** Volume pilihan admin dari database. */
export async function siteVolume(): Promise<number> {
  const saved = (await cloudValue<SiteSettings>('site'))?.volume
  return isVolume(saved) ? saved : publishedVolume
}
