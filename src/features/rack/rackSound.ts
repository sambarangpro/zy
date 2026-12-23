// ==========================================================
// Suara etalase: gesekan kain, kait gantungan di batang besi, dan baju diambil / digantung lagi.
//
// Bunyinya rekaman asli (pilihan pemilik), dipotong-potong dan digabung dalam satu berkas rack-sounds.mp3.
// Isinya tidak diolah: hanya digunting dan disamakan volumenya. Jangan disaring lagi, nanti terdengar buatan.
// Tiap gerakan punya beberapa potongan yang diputar acak bergiliran, jadi tidak terdengar berulang.
// Berkasnya baru diunduh sesudah rak tampil. Browser baru mengizinkan suara sesudah pengunjung mengetuk /
// mengklik halaman sekali; sebelum itu rak diam.
// ==========================================================
import { useSyncExternalStore } from 'react'
import type { RailSound } from '@/components/ui/product-rail-gallery'
import { CLOUD_LATE_EVENT } from '@/lib/cloud'
import { publishedVolume, siteVolume } from '@/lib/site'
import soundFile from './rack-sounds.mp3'

const KEY = 'zy_rack_sound'
const RATE = 44_100
/** Keras pada volume 100%. */
const LOUDEST = 0.6

// ---------- Hidup / mati ----------

function readOn() {
  try {
    return localStorage.getItem(KEY) !== 'off'
  } catch {
    return true
  }
}

let on = readOn()
const listeners = new Set<() => void>()

export function useRackSound() {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn)
      return () => listeners.delete(fn)
    },
    () => on,
  )
}

export function setRackSound(next: boolean) {
  on = next
  try {
    localStorage.setItem(KEY, next ? 'on' : 'off')
  } catch {
    // tidak tersimpan: berlaku sampai halaman ditutup
  }
  listeners.forEach((fn) => fn())
  if (next) {
    wake()
    playRail({ type: 'touch', pan: 0 })
  } else {
    slide(0, 0)
    void engine?.ctx.suspend()
  }
}

// ---------- Volume (diatur di Dasbor Admin, sama untuk semua pengunjung) ----------

let volume = publishedVolume
/** Telinga menangkap keras secara bertingkat: dengan kuadrat, tiap langkah penggeser terasa sama besarnya. */
const loudness = () => LOUDEST * (volume / 100) ** 2

/** Volume rak sekarang, 0 (mati) sampai 100. */
export function useRackVolume() {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn)
      return () => listeners.delete(fn)
    },
    () => volume,
  )
}

export function setRackVolume(next: number) {
  if (next === volume) return
  volume = next
  if (engine) engine.out.gain.value = loudness()
  listeners.forEach((fn) => fn())
}

/** Contoh bunyi untuk pengaturan volume: kain tersentuh, lalu gantungan beradu. */
export async function sampleRackSound() {
  await waking
  playRail({ type: 'touch', pan: 0 })
  window.setTimeout(() => playRail({ type: 'end', strength: 0.8, pan: 0 }), 500)
}

// ---------- Potongan rekaman ----------

/** Letak tiap potongan di dalam berkas: [mulai, lama] dalam detik. Tiap potongan satu ketukan / satu sapuan. */
const CLIPS = {
  // kain tersentuh
  rustle: [
    [0.25, 0.318], [0.638, 0.435], [1.143, 0.6], [1.813, 0.61], [2.493, 0.44], [3.003, 0.36], [3.433, 0.4],
    [3.903, 0.47], [4.443, 0.275], [4.788, 0.44],
  ],
  // kain terayun, saat baju diambil / dibawa
  swish: [
    [5.298, 0.98], [6.348, 0.93], [7.348, 0.85], [8.268, 0.73], [9.068, 0.69], [9.828, 0.57],
  ],
  // gantungan bersenggolan
  knock: [
    [10.468, 0.175], [10.713, 0.1356], [10.9186, 0.2137], [11.2022, 0.1151], [11.3873, 0.2362], [11.6935, 0.1179],
    [11.8815, 0.2433],
  ],
  // gantungan beradu di ujung batang
  stop: [
    [12.1948, 0.3206], [12.5854, 0.3174], [12.9728, 0.3208], [13.3636, 0.3181], [13.7517, 0.3074],
    [14.1292, 0.3058], [14.505, 0.325],
  ],
  // kait dipasang lagi ke batang
  hang: [
    [14.9, 0.325], [15.295, 0.1227], [15.4878, 0.2973], [15.8551, 0.291], [16.2161, 0.3158], [16.6019, 0.275],
  ],
  // gesekan yang diputar berulang selama baju digeser
  drag: [
    [16.9469, 1.76], [18.7769, 1.43], [20.277, 1.24],
  ],
} satisfies Record<string, [number, number][]>

type Name = keyof typeof CLIPS
type Bank = Record<Name, AudioBuffer[]>

/** Ketukan penanda di awal berkas (tidak pernah diputar). Tiap browser membuka mp3 dengan geseran beberapa
 *  milidetik; dari letak penanda ini geserannya dihitung. */
const MARK = 0.1

const rand = (a: number, b: number) => a + Math.random() * (b - a)

async function decode(data: ArrayBuffer) {
  const Offline =
    window.OfflineAudioContext ?? (window as unknown as { webkitOfflineAudioContext: typeof OfflineAudioContext }).webkitOfflineAudioContext
  const ctx = new Offline(1, 1, RATE)
  // Bentuk dengan callback: Safari lama belum mengembalikan janji (promise)
  const whole = await new Promise<AudioBuffer>((ok, fail) => void ctx.decodeAudioData(data, ok, fail)?.catch(() => {}))
  const all = whole.getChannelData(0)
  const seen = all.subarray(0, Math.round(0.2 * RATE)).findIndex((v) => Math.abs(v) > 0.3)
  const shift = seen < 0 ? 0 : seen - Math.round(MARK * RATE)
  const cut = ([at, length]: [number, number]) => {
    const start = Math.round(at * RATE) + shift
    const part = all.subarray(start, start + Math.round(length * RATE))
    const buffer = ctx.createBuffer(1, part.length, RATE)
    buffer.getChannelData(0).set(part)
    return buffer
  }
  return Object.fromEntries(Object.entries(CLIPS).map(([name, list]) => [name, list.map(cut)])) as Bank
}

let bank: Bank | null = null
let loading: Promise<void> | null = null

/** Unduh dan buka rekamannya, sekali saja. Kalau gagal, dicoba lagi pada ketukan berikutnya. */
function load() {
  loading ??= fetch(soundFile)
    .then((res) => (res.ok ? res.arrayBuffer() : Promise.reject(new Error(String(res.status)))))
    .then(decode)
    .then((ready) => {
      bank = ready
    })
    .catch(() => {
      loading = null
    })
  return loading
}

/** Ambil acak seperti mengocok kartu: semua potongan terpakai dulu sebelum ada yang terulang. */
const decks: Partial<Record<Name, AudioBuffer[]>> = {}
const lastDrawn: Partial<Record<Name, AudioBuffer>> = {}

function draw(from: Bank, name: Name) {
  let deck = decks[name]
  if (!deck?.length) {
    deck = [...from[name]]
    for (let i = deck.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      ;[deck[i], deck[j]] = [deck[j]!, deck[i]!]
    }
    // Kocokan baru tidak dibuka dengan potongan yang barusan terdengar
    if (deck.length > 1 && deck.at(-1) === lastDrawn[name]) deck.unshift(deck.pop()!)
    decks[name] = deck
  }
  return (lastDrawn[name] = deck.pop()!)
}

// ---------- Mesin suara ----------

type Engine = { ctx: AudioContext; out: GainNode; slideGain: GainNode; slidePan: StereoPannerNode }

let engine: Engine | null = null

function start(): Engine | null {
  if (engine) return engine
  const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Ctx) return null
  // iPhone / iPad: jangan menghentikan musik yang sedang diputar pengunjung
  const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession
  if (session) session.type = 'ambient'
  const ctx = new Ctx()
  const master = ctx.createGain()
  master.gain.value = loudness()
  // Tanpa penyeimbang otomatis (compressor): alat itu mengeraskan ekor bunyi sehingga terdengar bergema
  master.connect(ctx.destination)
  const slideGain = ctx.createGain()
  slideGain.gain.value = 0
  const slidePan = ctx.createStereoPanner()
  slideGain.connect(slidePan).connect(master)
  engine = { ctx, out: master, slideGain, slidePan }
  return engine
}

/** Bangunkan suara; hanya berhasil di dalam ketukan / klik / tombol. */
function wake() {
  const e = start()
  if (!e) return
  const jobs: Promise<void>[] = []
  if (e.ctx.state !== 'running') jobs.push(e.ctx.resume().catch(() => {}))
  if (!bank) jobs.push(load())
  if (!jobs.length) return
  const job = Promise.all(jobs)
  waking = job
  void job.then(() => {
    if (waking === job) waking = null
  })
}
let waking: Promise<unknown> | null = null

/** Dipasang selama rak tampil. Mengembalikan pembersihnya. */
export function armRackSound() {
  const gestures = ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']
  const onGesture = () => {
    if (on && volume && (engine?.ctx.state !== 'running' || !bank)) wake()
  }
  const onHide = () => {
    if (document.visibilityState === 'hidden') void engine?.ctx.suspend()
    else if (on) void engine?.ctx.resume().catch(() => {})
  }
  const follow = () => void siteVolume().then(setRackVolume)
  follow()
  window.addEventListener(CLOUD_LATE_EVENT, follow)
  // Ditunda sebentar supaya tidak berebut jaringan dengan foto rak; volume 0 = tidak perlu diunduh
  const early = window.setTimeout(() => void siteVolume().then((v) => void (on && v && load())), 1500)
  gestures.forEach((g) => window.addEventListener(g, onGesture, { capture: true, passive: true }))
  document.addEventListener('visibilitychange', onHide)
  return () => {
    window.clearTimeout(early)
    window.removeEventListener(CLOUD_LATE_EVENT, follow)
    gestures.forEach((g) => window.removeEventListener(g, onGesture, { capture: true }))
    document.removeEventListener('visibilitychange', onHide)
    slide(0, 0)
  }
}

// ---------- Memutar ----------

/** Bunyi yang sedang terdengar. Hanya satu pada satu waktu: bunyi baru memadamkan yang lama, tidak ditumpuk. */
let playing: { source: AudioBufferSourceNode; volume: GainNode } | null = null

function shot(name: Name, gain: number, pan: number, delay = 0) {
  const e = engine
  if (!e || !bank) return
  const now = e.ctx.currentTime
  if (playing && !delay) {
    playing.volume.gain.setTargetAtTime(0, now, 0.012)
    playing.source.stop(now + 0.08)
  }
  const source = e.ctx.createBufferSource()
  source.buffer = draw(bank, name)
  source.playbackRate.value = rand(0.97, 1.03)
  const volume = e.ctx.createGain()
  volume.gain.value = gain * rand(0.85, 1)
  const side = e.ctx.createStereoPanner()
  side.pan.value = pan * 0.65
  source.connect(volume).connect(side).connect(e.out)
  source.start(now + delay)
  playing = { source, volume }
}

/** Gesekan yang sedang berbunyi. Tiap geseran baru memakai rekaman lain, mulai dari titik acak. */
let dragging: AudioBufferSourceNode | null = null
let quietTimer = 0

function slide(speed: number, pan: number) {
  const e = engine
  if (!e || !bank) return
  const now = e.ctx.currentTime
  // Mulai terdengar pada geseran pelan, lalu makin keras dan makin tinggi; berhenti cepat saat baju diam
  const level = speed < 0.015 ? 0 : 0.45 * speed ** 0.7
  if (level > 0) {
    window.clearTimeout(quietTimer)
    quietTimer = 0
    if (!dragging) {
      dragging = e.ctx.createBufferSource()
      dragging.buffer = draw(bank, 'drag')
      dragging.loop = true
      dragging.connect(e.slideGain)
      dragging.start(now, rand(0, dragging.buffer.duration))
    }
  } else if (dragging && !quietTimer) {
    quietTimer = window.setTimeout(() => {
      dragging?.stop()
      dragging?.disconnect()
      dragging = null
      quietTimer = 0
    }, 350)
  }
  e.slideGain.gain.setTargetAtTime(level, now, level > e.slideGain.gain.value ? 0.02 : 0.05)
  e.slidePan.pan.setTargetAtTime(pan * 0.65, now, 0.05)
  dragging?.playbackRate.setTargetAtTime(0.92 + speed * 0.16, now, 0.05)
}

/** Bunyi kecil (sentuh, senggol) ditahan sampai waktu ini, supaya tidak memotong atau menyusul bunyi utama. */
let holdUntil = 0

export function playRail(sound: RailSound) {
  if (!on || !volume || !engine) return
  if (engine.ctx.state !== 'running' || !bank) {
    // Ketukan pertama sekaligus membangunkan suara: bunyinya menyusul begitu suara siap
    const asked = performance.now()
    if (sound.type !== 'slide')
      void waking?.then(() => {
        if (engine?.ctx.state === 'running' && bank && performance.now() - asked < 400) playRail(sound)
      })
    return
  }
  const { pan } = sound
  if (sound.type === 'slide') return slide(sound.speed, pan)
  const now = performance.now()
  if (sound.type === 'touch') {
    if (now < holdUntil || (dragging && !quietTimer)) return
    holdUntil = now + 110
    shot('rustle', 0.5, pan)
  } else if (sound.type === 'bump') {
    if (now < holdUntil) return
    holdUntil = now + 140
    shot('knock', 0.3 + 0.4 * sound.strength, pan)
  } else if (sound.type === 'end') {
    if (now < holdUntil) return
    holdUntil = now + 300
    shot('stop', 0.3 + 0.5 * sound.strength, pan)
  } else if (sound.type === 'take') {
    // Kait terangkat dari batang, disusul bajunya terayun mendekat
    holdUntil = now + 700
    shot('knock', 0.6, pan)
    shot('swish', 0.85, pan * 0.5, 0.15)
  } else if (sound.type === 'carry') {
    holdUntil = now + 500
    shot('swish', 0.6, pan)
  } else if (sound.type === 'hang') {
    holdUntil = now + 500
    shot('hang', 0.75, pan)
  }
}
