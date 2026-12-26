import { useEffect, useMemo, useRef, useState } from 'react'
import { Check, CloudCheck, CloudOff, ExternalLink, Images, Lock, LockOpen, Palette, RefreshCw, Ruler, Tag, UploadCloud, Volume2, VolumeX } from 'lucide-react'
import { useApp } from '@/app/store'
import { navigate } from '@/app/router'
import { Button, Eyebrow } from '@/components/ui/button'
import { MockupDashboard } from '@/components/MockupDashboard'
import { catalogSource, pushMockupsToCloud, setActiveMockupId, unsyncedMockupIds } from '@/services/mockupStorage'
import { adminSignIn, adminSignOut, CLOUD_LATE_EVENT, CLOUD_SAVE_EVENT, isCloudAdmin, retryCloud, type CloudSaveEvent } from '@/lib/cloud'
import { productIdOf } from '@/lib/catalog'
import { ZyMark } from '@/components/brand/ZyLogo'
import { syncThemeFromCloud, THEMES, currentTheme, saveTheme, type SiteTheme } from '@/lib/theme'
import { saveSite, type SiteSaved } from '@/lib/site'
import { cn } from '@/lib/utils'
import { armRackSound, sampleRackSound, setRackSound, setRackVolume, useRackSound, useRackVolume } from '@/features/rack/rackSound'
import { PortfolioAdmin } from './PortfolioAdmin'

const savedNote = (where: SiteSaved, what: string) =>
  where === 'cloud'
    ? `Tersimpan. Semua perangkat dan pengunjung langsung memakai ${what} ini.`
    : where === 'file'
      ? `Tersimpan ke file situs. Commit & push supaya semua pengunjung memakai ${what} ini.`
      : 'Gagal menyimpan. Pastikan sudah masuk sebagai admin dan tersambung ke internet.'

/** Pilihan tema situs: hitam putih atau oranye. */
function ThemePicker() {
  const [theme, setTheme] = useState<SiteTheme>(currentTheme)
  const [note, setNote] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  // Pilihan mengikuti tema dari database, juga bila datangnya menyusul
  useEffect(() => {
    const load = () => void syncThemeFromCloud().then((t) => t && setTheme(t))
    load()
    window.addEventListener(CLOUD_LATE_EVENT, load)
    return () => window.removeEventListener(CLOUD_LATE_EVENT, load)
  }, [])

  const choose = async (next: SiteTheme) => {
    if (busy || next === theme) return
    setTheme(next)
    setBusy(true)
    const where = await saveTheme(next)
    setBusy(false)
    setNote(savedNote(where, 'tema'))
  }

  return (
    <section className="paper mt-3 p-5">
      <div className="flex items-center gap-2">
        <Palette className="size-4 text-muted-foreground" />
        <h2 className="text-sm font-semibold">Tema situs</h2>
      </div>
      <p className="mt-1 text-xs text-muted-foreground">Warna logo, nama brand, tombol utama, dan aksen di seluruh situs.</p>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        {THEMES.map((t) => {
          const on = t.id === theme
          return (
            <button
              key={t.id}
              type="button"
              aria-pressed={on}
              disabled={busy}
              onClick={() => choose(t.id)}
              className={cn(
                'flex cursor-pointer items-center gap-4 rounded-2xl border bg-card p-4 text-left transition-colors disabled:cursor-wait',
                on ? 'border-foreground ring-1 ring-foreground' : 'border-border hover:border-foreground/40',
              )}
            >
              <span className="flex size-12 shrink-0 items-center justify-center rounded-xl border border-border bg-background">
                <ZyMark className="size-6" style={{ color: t.swatches[0] }} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2 text-sm font-semibold">
                  {t.label}
                  {on && <Check className="size-4" />}
                </span>
                <span className="mt-0.5 block text-xs leading-snug text-muted-foreground">{t.hint}</span>
                <span className="mt-2 flex gap-1.5">
                  {t.swatches.map((c) => (
                    <span key={c} className="size-4 rounded-full border border-border" style={{ background: c }} />
                  ))}
                </span>
              </span>
            </button>
          )
        })}
      </div>
      {note && <p className="mt-3 text-xs text-muted-foreground">{note}</p>}
    </section>
  )
}

/** Volume suara rak di beranda: digeser, langsung terdengar contohnya, lalu tersimpan untuk semua pengunjung. */
function VolumePicker() {
  const volume = useRackVolume()
  const sound = useRackSound()
  const [note, setNote] = useState<string | null>(null)
  const job = useRef({ timer: 0, saving: false, next: null as number | null })
  useEffect(armRackSound, [])

  // Geseran beruntun disimpan bergiliran; yang terakhir selalu menang
  const save = async (value: number) => {
    const j = job.current
    j.next = value
    if (j.saving) return
    j.saving = true
    let where: SiteSaved = 'failed'
    while (j.next !== null) {
      const v: number = j.next
      j.next = null
      where = await saveSite({ volume: v })
    }
    j.saving = false
    // Penggeser sudah bergerak lagi: kabarnya menunggu simpanan berikutnya
    if (!j.timer) setNote(savedNote(where, 'volume'))
  }

  const change = (next: number) => {
    setRackVolume(next)
    setNote('Menyimpan…')
    // Perangkat ini sedang dibisukan: nyalakan, supaya contohnya terdengar
    if (!sound) setRackSound(true)
    window.clearTimeout(job.current.timer)
    job.current.timer = window.setTimeout(() => {
      job.current.timer = 0
      void sampleRackSound()
      void save(next)
    }, 400)
  }

  return (
    <section className="paper mt-3 p-5">
      <div className="flex items-center gap-2">
        <Volume2 className="size-4 text-muted-foreground" />
        <h2 className="text-sm font-semibold">Suara rak</h2>
        <span className="ml-auto text-sm font-semibold tabular-nums">{volume ? `${volume}%` : 'Mati'}</span>
      </div>
      <p className="mt-1 text-xs text-muted-foreground">
        Volume bunyi saat baju di beranda disentuh, digeser, dan diambil. Geser untuk mendengar contohnya.
      </p>
      <div className="mt-3 flex items-center gap-3 text-muted-foreground">
        <VolumeX className="size-4 shrink-0" />
        <input
          type="range"
          min={0}
          max={100}
          step={5}
          value={volume}
          onChange={(e) => change(Number(e.target.value))}
          aria-label="Volume suara rak"
          aria-valuetext={volume ? `${volume}%` : 'Mati'}
          className="h-10 min-w-0 flex-1 cursor-pointer accent-foreground"
        />
        <Volume2 className="size-4 shrink-0" />
      </div>
      {note && <p className="mt-2 text-xs text-muted-foreground">{note}</p>}
    </section>
  )
}

/** Masuk admin dengan akun database (email + kata sandi milik pemilik toko). */
function AdminLogin({ onDone }: { onDone: () => void }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!email.trim() || !password) return setError('Isi email dan kata sandi.')
    setBusy(true)
    setError(null)
    const err = await adminSignIn(email, password)
    setBusy(false)
    if (err) setError(err)
    else onDone()
  }

  const field = 'w-full rounded-xl border border-border bg-card px-3 py-2.5 text-sm outline-none focus:border-foreground/40'
  return (
    <form onSubmit={submit} className="mt-2 flex w-full flex-col gap-3 text-left">
      <label className="block">
        <span className="mb-1 block text-xs font-semibold">Email</span>
        <input type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} className={field} />
      </label>
      <label className="block">
        <span className="mb-1 block text-xs font-semibold">Kata sandi</span>
        <input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} className={field} />
      </label>
      {error && <p className="text-xs text-destructive">{error}</p>}
      <Button size="lg" type="submit" disabled={busy}>
        <LockOpen /> {busy ? 'Memeriksa…' : 'Masuk'}
      </Button>
    </form>
  )
}

/** Keadaan simpan ke database: tersambung, gagal, atau ada perubahan lama di perangkat ini. */
function CloudStatus() {
  const { ready } = useApp()
  const [last, setLast] = useState<CloudSaveEvent | null>(null)
  const [busy, setBusy] = useState(false)
  // Dibaca tiap gambar ulang: berubah saat katalog dimuat ulang dari database
  const pending = unsyncedMockupIds.length
  const offline = catalogSource === 'offline'
  useEffect(() => {
    const on = (e: Event) => setLast((e as CustomEvent<CloudSaveEvent>).detail)
    window.addEventListener(CLOUD_SAVE_EVENT, on)
    return () => window.removeEventListener(CLOUD_SAVE_EVENT, on)
  }, [])

  const push = async () => {
    setBusy(true)
    try {
      await pushMockupsToCloud()
      setLast({ key: 'mockups', ok: true })
    } catch (e) {
      setLast({ key: 'mockups', ok: false, message: (e as Error).message })
    } finally {
      setBusy(false)
    }
  }

  const retry = async () => {
    setBusy(true)
    const ok = await retryCloud()
    setBusy(false)
    if (!ok) setLast({ key: 'mockups', ok: false, message: 'Database masih belum bisa dihubungi. Periksa sambungan internet.' })
    else setLast(null)
  }

  if (!ready) return null
  if (offline)
    return (
      <div className="mt-6 space-y-2">
        <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-destructive/40 bg-destructive/5 px-3 py-2.5 text-xs">
          <CloudOff className="size-4 shrink-0 text-destructive" />
          <span className="min-w-0 flex-1">
            Database belum terbaca. Yang tampil adalah data cadangan, mungkin bukan yang terbaru. Sambungkan dulu sebelum mengubah apa pun.
          </span>
          <Button size="sm" variant="outline" disabled={busy} onClick={retry}>
            <RefreshCw /> {busy ? 'Menghubungi…' : 'Coba lagi'}
          </Button>
        </div>
        {last && !last.ok && <p className="px-3 text-xs text-destructive">{last.message}</p>}
      </div>
    )

  return (
    <div className="mt-6 space-y-2">
      <p className="flex items-center gap-2 text-xs text-muted-foreground">
        <CloudCheck className="size-4" />
        Tersambung ke database: perubahan langsung terlihat di semua perangkat.
      </p>
      {catalogSource === 'file' && pending === 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-dashed border-foreground/25 bg-card px-3 py-2.5 text-xs">
          <span className="min-w-0 flex-1">
            Katalog belum dipindahkan ke database. Kirim dari perangkat yang isinya paling lengkap; perangkat lain lalu ikut.
          </span>
          <Button size="sm" variant="outline" disabled={busy} onClick={push}>
            <UploadCloud /> {busy ? 'Mengirim…' : 'Kirim katalog ke database'}
          </Button>
        </div>
      )}
      {last && !last.ok && (
        <p className="flex items-center gap-2 rounded-2xl border border-destructive/40 bg-destructive/5 px-3 py-2 text-xs text-destructive">
          <CloudOff className="size-4 shrink-0" /> {last.message ?? 'Gagal menyimpan ke database.'}
        </p>
      )}
      {pending > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-dashed border-foreground/25 bg-card px-3 py-2.5 text-xs">
          <span className="min-w-0 flex-1">
            Perangkat ini menyimpan {pending} perubahan katalog lama yang belum ada di database, jadi belum terlihat di perangkat lain.
          </span>
          <Button size="sm" variant="outline" disabled={busy} onClick={push}>
            <UploadCloud /> {busy ? 'Mengirim…' : 'Kirim ke database'}
          </Button>
        </div>
      )}
    </div>
  )
}

export function AdminPage() {
  const { admin, setAdmin, mockups, setMockups, catalog } = useApp()
  // Mode admin lama (tanpa login) atau sesi habis: kembali ke layar masuk. Pratinjau komputer dikecualikan.
  useEffect(() => {
    if (!admin || import.meta.env.DEV) return
    let alive = true
    isCloudAdmin().then((ok) => alive && !ok && setAdmin(false))
    return () => {
      alive = false
    }
  }, [admin, setAdmin])

  const stats = useMemo(() => {
    const real = mockups.filter((m) => !m.id.startsWith('demo_') && !m.model3d)
    return {
      models: catalog.filter((p) => !p.unpriced).length,
      photos: real.length,
      zones: real.reduce((n, m) => n + (m.printZones?.length ?? 0), 0),
      parts: real.reduce((n, m) => n + (m.colorParts?.length ?? 0), 0),
    }
  }, [mockups, catalog])

  if (!admin) {
    return (
      <div className="mx-auto flex w-full max-w-sm flex-1 flex-col items-center justify-center gap-4 px-6 py-24 text-center">
        <Eyebrow>Admin</Eyebrow>
        <h1 className="font-display text-5xl leading-none">Khusus pemilik toko</h1>
        <p className="text-muted-foreground">Masuk dengan akun admin. Perubahan langsung tersimpan untuk semua perangkat.</p>
        <AdminLogin onDone={() => setAdmin(true)} />
        {import.meta.env.DEV && (
          <button type="button" onClick={() => setAdmin(true)} className="cursor-pointer text-xs text-muted-foreground underline underline-offset-4">
            Pratinjau tanpa masuk (simpan ke file di komputer ini)
          </button>
        )}
      </div>
    )
  }

  return (
    <div className="mx-auto w-full max-w-7xl px-4 pt-8 pb-16 sm:px-6">
      <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
        <div>
          <Eyebrow>Dasbor admin</Eyebrow>
          <h1 className="mt-2 font-display text-5xl leading-none sm:text-6xl">Kelola katalog</h1>
          <p className="mt-3 max-w-xl text-muted-foreground">
            Unggah foto seragam (4 sisi untuk Studio, depan & samping bergantungan untuk rak), tandai bagian kain yang bisa diwarnai, dan atur titik cetak beserta harganya. Kaos 3D dan PDH 3D bawaan ikut di daftar: nama, harga, dan harga titik cetaknya diatur di sini juga.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => navigate({ name: 'rack' })}>
            <ExternalLink /> Lihat rak
          </Button>
          <Button
            variant="ghost"
            onClick={() => {
              void adminSignOut()
              setAdmin(false)
              navigate({ name: 'rack' })
            }}
          >
            <Lock /> Keluar admin
          </Button>
        </div>
      </div>

      <div className="mt-8 grid grid-cols-2 gap-3 md:grid-cols-4">
        {[
          { icon: Tag, label: 'Model di rak', value: stats.models },
          { icon: Images, label: 'Mockup foto', value: stats.photos },
          { icon: Ruler, label: 'Titik cetak', value: stats.zones },
          { icon: Tag, label: 'Bagian berwarna', value: stats.parts },
        ].map((s) => (
          <div key={s.label} className="paper p-5">
            <s.icon className="size-4 text-muted-foreground" />
            <p className="mt-3 font-display text-4xl leading-none tabular-nums">{s.value}</p>
            <p className="mt-1 text-xs text-muted-foreground">{s.label}</p>
          </div>
        ))}
      </div>

      <CloudStatus />

      <ThemePicker />
      <VolumePicker />
      <PortfolioAdmin />

      <div className="zy-legacy mt-10">
        <MockupDashboard
          mockups={mockups}
          activeMockupId={null}
          onMockupsChange={setMockups}
          onSelectAndOpenCanvas={(id) => {
            setActiveMockupId(id)
            const m = mockups.find((x) => x.id === id)
            navigate({ name: 'studio', productId: m ? productIdOf(m) : `m-${id}` })
          }}
        />
      </div>
    </div>
  )
}
