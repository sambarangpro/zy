// ==========================================================
// Menu Model & Motif jersey bola / futsal. Panjang lengannya dipilih di atas kanvas, seperti produk lain.
// ==========================================================
import { useRef, useState } from 'react'
import { Copy, FileText, Trash2, Upload } from 'lucide-react'
import type { JerseyPrices } from '@/types'
import type { DesignJersey, JerseyPart } from '@/lib/design'
import { Button } from '@/components/ui/button'
import { jerseyInfo, jerseyNecks, motifParts } from '@/lib/jersey'
import { cm, type Model3DSpec } from '@/lib/model3d'
import { plus, SwitchRow } from './modelFields'
import { chipClass, Choice, Label, Note, PanelTitle, Slider } from './panels'
import type { JerseyActions } from './useJersey'

interface PanelProps {
  model: Model3DSpec
  jersey: DesignJersey
  actions: JerseyActions
  prices: JerseyPrices
}

export function JerseyPanel({ model, jersey: j, actions, prices }: PanelProps) {
  const info = jerseyInfo(model)
  const shirt = j.tampil !== 'celana'
  const neck = jerseyNecks(model).find((k) => k.id === j.kerah)
  return (
    <div className="space-y-5">
      <PanelTitle hint={shirt && !j.pola ? 'Panjang lengannya dipilih di atas gambar.' : undefined}>Model jersey</PanelTitle>
      <Note>{actions.note}</Note>
      <Choice label="Yang dibuat" value={j.tampil} options={info.tampil.map((t) => [t.id, t.nama])} onPick={(tampil) => actions.change({ tampil })} />
      {j.tampil === 'setelan' && (
        <Choice
          label="Cara memakai baju"
          value={j.masuk ? 'masuk' : 'luar'}
          options={[
            ['luar', 'Di luar'],
            ['masuk', 'Dimasukkan'],
          ]}
          onPick={(v) => actions.change({ masuk: v === 'masuk' })}
        />
      )}
      {shirt && (
        <>
          <Choice label="Kerah" value={j.kerah} options={jerseyNecks(model).map((k) => [k.id, k.nama, plus(prices.collars?.[k.id])])} onPick={(kerah) => actions.change({ kerah })} />
          {neck?.tali && (
            <>
              <Choice
                label="Tudung"
                value={j.tudung}
                options={[
                  ['dipakai', 'Dipakai'],
                  ['pundak', 'Di pundak'],
                ]}
                onPick={(tudung) => actions.change({ tudung })}
              />
              <SwitchRow title="Tali tudung" hint="Dua ujung tali di depan leher" on={j.tali} disabled={false} onToggle={() => actions.change({ tali: !j.tali })} />
            </>
          )}
          {j.pola ? (
            <p className="text-xs leading-relaxed text-muted-foreground">Potongan bajunya {j.potongan === 'raglan' ? 'raglan' : 'lengan biasa'}, mengikuti berkas pola di menu Motif.</p>
          ) : (
            <Choice label="Potongan" value={j.potongan} options={info.potongan.map((p) => [p.id, p.nama, p.id === 'raglan' ? plus(prices.raglan) : ''])} onPick={(potongan) => actions.change({ potongan })} />
          )}
          <Choice label="Ujung lengan" value={j.ujung} options={info.ujung_lengan.map((u) => [u.id, u.nama, plus(prices.cuffs?.[u.id])])} onPick={(ujung) => actions.change({ ujung })} />
        </>
      )}
    </div>
  )
}

/** Tombol pilih satu berkas. */
function FileButton({ label, accept, disabled, primary, onFile }: { label: string; accept: string; disabled: boolean; primary?: boolean; onFile: (f: File) => void }) {
  const input = useRef<HTMLInputElement>(null)
  return (
    <>
      <Button variant={primary ? 'primary' : 'outline'} size="sm" disabled={disabled} onClick={() => input.current?.click()}>
        <Upload /> {label}
      </Button>
      <input
        ref={input}
        type="file"
        accept={accept}
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0]
          e.target.value = ''
          if (file) onFile(file)
        }}
      />
    </>
  )
}

export function MotifPanel({ jersey: j, actions, prices }: Omit<PanelProps, 'model'>) {
  const parts = motifParts(j)
  const [picked, setPicked] = useState<JerseyPart>('depan')
  const part = parts.find((p) => p.id === picked) ?? parts[0]!
  const motif = j.motif?.[part.id]
  const others = parts.filter((p) => p.id !== part.id)
  const reach = part.id === 'kerah' ? 30 : 40
  return (
    <div className="space-y-5">
      <PanelTitle hint={`Gambar menutup penuh satu bagian dan ikut tercetak bersama kainnya.${prices.print ? ` Cetak motif ${plus(prices.print)} per pcs.` : ''}`}>Motif</PanelTitle>
      <Note>{actions.reading ? 'Membaca berkas…' : actions.note}</Note>

      <div>
        <Label>Bagian</Label>
        <div role="radiogroup" aria-label="Bagian" className="flex flex-wrap gap-1.5">
          {parts.map((p) => (
            <button
              key={p.id}
              role="radio"
              aria-checked={p.id === part.id}
              onClick={() => {
                setPicked(p.id)
                actions.facePart(p.id)
              }}
              className={chipClass(p.id === part.id)}
            >
              {j.motif?.[p.id] && <img src={j.motif[p.id]!.src} alt="" className="-ml-1.5 size-5 rounded-full object-cover" />}
              {p.name}
            </button>
          ))}
        </div>
      </div>

      {motif ? (
        <div className="space-y-4 rounded-2xl border border-border bg-card p-3">
          <div className="flex items-center gap-3">
            <img src={motif.src} alt="" className="size-14 shrink-0 rounded-xl border border-border object-cover" />
            <span className="min-w-0 flex-1 truncate text-sm">{motif.name}</span>
            <FileButton label="Ganti" accept="image/*" disabled={actions.reading} onFile={(f) => void actions.uploadMotif(part.id, f)} />
          </div>
          <Slider label="Ukuran" value={Math.round(motif.scale * 100)} min={15} max={250} format={(v) => (v < 100 ? `${v}% (berulang)` : `${v}%`)} onChange={(v) => actions.adjustMotif(part.id, { scale: v / 100 })} onCommit={actions.commit} />
          <Slider label="Geser kiri / kanan" value={motif.x} min={-reach} max={reach} step={0.5} format={cm} onChange={(x) => actions.adjustMotif(part.id, { x })} onCommit={actions.commit} />
          <Slider label="Geser atas / bawah" value={motif.y} min={-reach} max={reach} step={0.5} format={cm} onChange={(y) => actions.adjustMotif(part.id, { y })} onCommit={actions.commit} />
          <div className="flex flex-wrap gap-2">
            {others.length > 0 && (
              <Button variant="outline" size="sm" onClick={() => actions.setMotif(others.map((p) => p.id), motif)}>
                <Copy /> Pakai di semua bagian
              </Button>
            )}
            <Button variant="ghost" size="sm" onClick={() => actions.setMotif([part.id])}>
              <Trash2 /> Hapus
            </Button>
          </div>
        </div>
      ) : (
        <div className="rounded-2xl border border-dashed border-foreground/25 bg-card p-4 text-center">
          <p className="mb-3 text-sm text-muted-foreground">{part.name} masih polos.</p>
          <FileButton label="Unggah gambar motif" accept="image/*" primary disabled={actions.reading} onFile={(f) => void actions.uploadMotif(part.id, f)} />
        </div>
      )}

      <div>
        <Label>Desain satu berkas</Label>
        {j.pola ? (
          <div className="space-y-3 rounded-2xl border border-border bg-card p-3">
            <p className="flex items-center gap-2 text-sm">
              <FileText className="size-4 shrink-0" />
              <span className="min-w-0 truncate">{j.pola.name}</span>
            </p>
            <p className="text-xs leading-relaxed text-muted-foreground">Badan, lengan pendek, dan kerahnya mengikuti berkas ini. Celananya diatur sendiri di menu ini dan menu Warna. Kirim berkas aslinya lewat WhatsApp saat memesan.</p>
            <div className="flex flex-wrap gap-2">
              <FileButton label="Ganti" accept=".svg,image/*" disabled={actions.reading} onFile={(f) => void actions.attachPattern(f)} />
              <Button variant="ghost" size="sm" onClick={actions.detachPattern}>
                <Trash2 /> Lepas
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-3 rounded-2xl border border-border bg-card p-3">
            <p className="text-xs leading-relaxed text-muted-foreground">Sudah punya desain jersey yang disusun di pola cutting ZY? Unggah satu berkasnya (SVG, PNG, atau JPG), bajunya langsung terisi. Motif dan warna baju yang sekarang diganti.</p>
            <FileButton label="Unggah desain pola" accept=".svg,image/*" disabled={actions.reading} onFile={(f) => void actions.attachPattern(f)} />
          </div>
        )}
      </div>
    </div>
  )
}
