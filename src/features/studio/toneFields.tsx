// ==========================================================
// Satu bagian kain dari satu, dua, atau tiga warna yang disambung (miring, tegak, atau mendatar): warna tambahannya,
// letak & kemiringan tiap sambungan, dan susunan siap pakai. Dipakai bis kain, saku, dan bis di garis potong.
// ==========================================================
import { useRef } from 'react'
import type { Join } from '@/lib/design'
import { cn } from '@/lib/utils'
import { Choice, ColorPick, Slider } from './panels'

export interface Tones extends Join {
  warna: string
  warna2: string | null
  /** Hanya bagian yang bisa tiga warna (saku bibir). */
  third?: Join & { warna: string | null }
}
/** Perubahannya saja; `letak3` & `miring3` milik sambungan warna ketiga. */
export type TonePatch = Partial<{ warna2: string | null; letak: number; miring: number; warna3: string | null; letak3: number; miring3: number }>

const same = (a?: string | null, b?: string | null) => (a ?? '').toLowerCase() === (b ?? '').toLowerCase()
/** Warna pertama yang ditawarkan, dari katalog kain: putih gading, biru dongker, oranye, merah marun. */
const SPARE = ['#f5f5ee', '#162238', '#ff5e00', '#7f1d1d']
const otherThan = (used: (string | null)[]) => SPARE.find((c) => !used.some((u) => same(u, c)))!

interface Preset {
  name: string
  at: [letak: number, miring: number]
  at3?: [letak: number, miring: number]
  /** Warna ketiganya sama dengan warna utama: strip di tengah. */
  strip?: boolean
}
const PRESETS: Record<2 | 3, Preset[]> = {
  2: [
    { name: 'Miring', at: [60, 40] },
    { name: 'Tegak', at: [50, 0] },
    { name: 'Lis di tepi atas', at: [74, -90] },
    { name: 'Lis di tepi bawah', at: [74, 90] },
  ],
  3: [
    { name: 'Strip miring di tengah', at: [42, 40], at3: [62, 40], strip: true },
    { name: 'Tiga bagian miring', at: [36, 40], at3: [66, 40] },
    { name: 'Miring berlawanan arah', at: [32, 40], at3: [68, -40] },
    { name: 'Miring, dengan lis di tepi atas', at: [62, 40], at3: [78, -90] },
  ],
}

/** Gambar kecil susunannya: lajur 44 × 16 dengan sambungan yang sama seperti di bajunya. */
function PresetPicture({ preset: p, colors, flipped }: { preset: Preset; colors: [string, string, string]; flipped: boolean }) {
  const area = ([letak, miring]: [number, number]) => {
    const r = (miring * Math.PI) / 180
    const x = Math.cos(r)
    const y = Math.sin(r)
    const reach = [[-22, -8], [-22, 8], [22, -8], [22, 8]].map(([u, v]) => u! * x + v! * y)
    const q = Math.min(...reach) + ((Math.max(...reach) - Math.min(...reach)) * letak) / 100
    return [[0, 99], [0, -99], [99, -99], [99, 99]].map(([m, n]) => `${(22 + (q + m!) * x - n! * y).toFixed(1)},${(8 + (q + m!) * y + n! * x).toFixed(1)}`).join(' ')
  }
  return (
    <svg viewBox="0 0 44 16" className="w-full rounded-md" aria-hidden>
      <g transform={flipped ? 'translate(44 0) scale(-1 1)' : undefined}>
        <rect width="44" height="16" fill={colors[0]} />
        <polygon fill={colors[1]} points={area(p.at)} />
        {p.at3 && <polygon fill={colors[2]} points={area(p.at3)} />}
      </g>
    </svg>
  )
}

export function ToneFields({
  value: v,
  tilt = [-75, 75],
  leans = ['ke kiri', 'ke kanan'],
  straight = 'tegak',
  at = (letak) => `${Math.round(letak)}%`,
  fresh = false,
  fresh3 = false,
  flipped = false,
  extra,
  disabled,
  onChange,
  onCommit,
}: {
  value: Tones
  /** Batas kemiringan (derajat); ±90 = sambungan mendatar. */
  tilt?: [number, number]
  /** Kata untuk miring negatif & positif. */
  leans?: [string, string]
  /** Kata untuk kemiringan 0. */
  straight?: string
  /** Tulisan letak sambungan. */
  at?: (letak: number) => string
  /** Sambungan pertama / ketiganya belum pernah diatur: pertama kali dipakai, bagiannya dibuat seimbang. */
  fresh?: boolean
  fresh3?: boolean
  /** Sisi luarnya ada di kiri: gambar kecilnya dicerminkan. */
  flipped?: boolean
  /** Tambahan harga bila lebih dari satu warna. */
  extra?: string
  disabled?: boolean
  onChange: (patch: TonePatch, live?: boolean) => void
  onCommit: () => void
}) {
  // Warna yang pernah dipakai diingat: kembali ke dua / tiga warna tidak mulai dari awal
  const last = useRef<{ second?: string; third?: string }>({})
  const three = v.third
  const count = three?.warna ? 3 : v.warna2 ? 2 : 1
  const remember = () => {
    if (v.warna2) last.current.second = v.warna2
    if (three?.warna && !same(three.warna, v.warna)) last.current.third = three.warna
  }
  const thirdColor = (second: string | null) => last.current.third ?? otherThan([v.warna, second])

  const pick = (n: number) => {
    if (n === count) return
    remember()
    const patch: TonePatch = {}
    if (n < 2) patch.warna2 = null
    else if (!v.warna2) patch.warna2 = last.current.second ?? (same(v.warna, '#ff5e00') ? '#162238' : '#ff5e00')
    if (n < 3) {
      if (three?.warna) patch.warna3 = null
    } else {
      patch.warna3 = thirdColor(patch.warna2 ?? v.warna2)
      if (fresh3) Object.assign(patch, fresh ? { letak: 36, miring: 40, letak3: 66, miring3: 40 } : { letak3: Math.round((100 + v.letak) / 2), miring3: v.miring })
    }
    onChange(patch)
  }
  const applyPreset = (p: Preset) => {
    remember()
    const patch: TonePatch = { letak: p.at[0], miring: p.at[1] }
    if (p.at3) {
      Object.assign(patch, { letak3: p.at3[0], miring3: p.at3[1] })
      if (p.strip) patch.warna3 = v.warna
      else if (same(three?.warna, v.warna)) patch.warna3 = thirdColor(v.warna2)
    }
    onChange(patch)
  }
  const isPreset = (p: Preset) =>
    p.at[0] === v.letak && p.at[1] === v.miring && (count < 3 || (p.at3![0] === three!.letak && p.at3![1] === three!.miring && !!p.strip === same(three!.warna, v.warna)))
  const tiltText = (deg: number) => (!deg ? straight : Math.abs(deg) === 90 ? `mendatar, di ${deg > 0 ? 'bawah' : 'atas'}` : `${Math.abs(deg)}° ${leans[deg > 0 ? 1 : 0]}`)

  return (
    <div className="space-y-3">
      <Choice
        label="Banyaknya warna"
        value={String(count)}
        disabled={disabled}
        options={[
          ['1', 'Satu warna'],
          ['2', 'Dua warna', count < 2 ? extra : ''],
          ...(three ? [['3', 'Tiga warna', count < 2 ? extra : ''] as [string, string, string?]] : []),
        ]}
        onPick={(n) => pick(Number(n))}
      />
      {count > 1 && three && (
        <div role="group" aria-label="Susunan siap pakai" className="grid grid-cols-4 gap-1.5">
          {PRESETS[count as 2 | 3].map((p) => (
            <button key={p.name} title={p.name} aria-label={p.name} aria-pressed={isPreset(p)} disabled={disabled} onClick={() => applyPreset(p)} className={cn('cursor-pointer rounded-xl border p-1 transition-colors disabled:cursor-wait', isPreset(p) ? 'border-foreground' : 'border-border bg-card hover:border-foreground/35')}>
              <PresetPicture preset={p} flipped={flipped} colors={[v.warna, v.warna2!, p.strip ? v.warna : three.warna && !same(three.warna, v.warna) ? three.warna : thirdColor(v.warna2)]} />
            </button>
          ))}
        </div>
      )}
      {v.warna2 && (
        <>
          <ColorPick label="Warna kedua" value={v.warna2} onPreview={(warna2) => onChange({ warna2 }, true)} onCommit={onCommit} />
          <Slider label="Letak sambungan" value={v.letak} min={0} max={100} step={1} format={at} onChange={(letak) => onChange({ letak }, true)} onCommit={onCommit} />
          <Slider label="Kemiringan sambungan" value={v.miring} min={tilt[0]} max={tilt[1]} step={5} format={tiltText} onChange={(miring) => onChange({ miring }, true)} onCommit={onCommit} />
        </>
      )}
      {three?.warna && (
        <>
          <ColorPick label="Warna ketiga" value={three.warna} onPreview={(warna3) => onChange({ warna3 }, true)} onCommit={onCommit} />
          <Slider label="Letak sambungannya" value={three.letak} min={0} max={100} step={1} format={at} onChange={(letak3) => onChange({ letak3 }, true)} onCommit={onCommit} />
          <Slider label="Kemiringan sambungannya" value={three.miring} min={tilt[0]} max={tilt[1]} step={5} format={tiltText} onChange={(miring3) => onChange({ miring3 }, true)} onCommit={onCommit} />
        </>
      )}
    </div>
  )
}
