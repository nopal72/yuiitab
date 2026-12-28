import { useSyncExternalStore } from 'react'
import { z } from 'zod'
import { EQ_BANDS, EQ_PRESETS, FLAT_GAINS, type EqPresetId } from './eqPresets'
import type { RadioStation } from './radioStations'
import { getLocalValue, setLocalValue } from './storage'

export type NoiseLayer = 'rain' | 'ocean' | 'forest' | 'cafe'
export type NoiseLevels = Record<NoiseLayer, number>

export interface LocalPlaying {
  id: string
  title: string
  artist: string
  coverUrl: string | null
}

export interface LocalQueueEntry extends LocalPlaying {
  blob: Blob
}

export interface AudioEngineState {
  mode: 'radio' | 'noise' | 'local' | null
  playing: boolean
  loading: boolean
  station: RadioStation | null
  track: LocalPlaying | null
  shuffle: boolean
  volume: number
  positionSec: number
  durationSec: number | null
  noise: NoiseLevels
  eq: { presetId: EqPresetId; bands: number[] }
  error: string | null
}

const EQ_KEY = 'yuiitab.eq.v1'
const eqSchema = z.object({
  presetId: z.string(),
  bands: z.array(z.number()).length(5),
})

const initialState: AudioEngineState = {
  mode: null,
  playing: false,
  loading: false,
  station: null,
  track: null,
  shuffle: false,
  volume: 0.8,
  positionSec: 0,
  durationSec: null,
  noise: { rain: 0, ocean: 0, forest: 0, cafe: 0 },
  eq: { presetId: 'flat', bands: [...FLAT_GAINS] },
  error: null,
}

let state: AudioEngineState = initialState
const listeners = new Set<() => void>()
let playlist: RadioStation[] = []

function notify() {
  syncMediaSession()
  for (const listener of listeners) listener()
}

function setState(patch: Partial<AudioEngineState>) {
  state = { ...state, ...patch }
  notify()
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function getSnapshot(): AudioEngineState {
  return state
}

export function useAudioEngineState(): AudioEngineState {
  return useSyncExternalStore(subscribe, getSnapshot)
}

export function getAudioState(): AudioEngineState {
  return state
}

export function setPlaylist(stations: RadioStation[]): void {
  playlist = stations
}

// ── EQ ──

let eqLoaded = false

export async function loadPersistedEQ(): Promise<void> {
  if (eqLoaded) return
  eqLoaded = true
  try {
    const doc = await getLocalValue(EQ_KEY, eqSchema)
    if (doc) {
      setState({ eq: { presetId: doc.presetId as EqPresetId, bands: doc.bands } })
      applyEQ()
    }
  } catch {
    // Abaikan — default Flat tetap dipakai.
  }
}

function persistEQ(): void {
  void setLocalValue(EQ_KEY, state.eq).catch(() => {})
}

function applyEQ(): void {
  if (!graph) return
  const g = graph
  g.filters.forEach((filter, i) => {
    filter.gain.setTargetAtTime(state.eq.bands[i] ?? 0, g.ctx.currentTime, 0.05)
  })
}

export function setEQPreset(presetId: EqPresetId): void {
  const preset = EQ_PRESETS.find((p) => p.id === presetId)
  if (!preset) return
  setState({ eq: { presetId, bands: [...preset.gains] } })
  applyEQ()
  persistEQ()
}

export function setEQBand(index: number, db: number): void {
  const bands = [...state.eq.bands]
  bands[index] = Math.max(-9, Math.min(9, db))
  setState({ eq: { presetId: 'custom', bands } })
  applyEQ()
  persistEQ()
}

export function setShuffle(value: boolean): void {
  setState({ shuffle: value })
}

// ── Radio (<audio> element terpisah, bypass WebAudio) ──

let radioEl: HTMLAudioElement | null = null
let fadeTimer: number | null = null

function ensureRadioEl(): HTMLAudioElement {
  if (radioEl) return radioEl
  const el = new Audio()
  el.preload = 'none'
  el.addEventListener('playing', () => {
    if (state.mode === 'radio') setState({ playing: true, loading: false, error: null })
  })
  el.addEventListener('waiting', () => {
    if (state.mode === 'radio') setState({ loading: true })
  })
  el.addEventListener('pause', () => {
    if (state.mode === 'radio') setState({ playing: false, loading: false })
  })
  el.addEventListener('error', () => {
    if (state.mode !== 'radio' || !state.station) return
    if (!playNextRadioStation()) {
      setState({ playing: false, loading: false, error: 'Stream radio ini tidak tersedia. Coba stasiun lain.' })
    }
  })
  radioEl = el
  return el
}

function fadeRadioVolume(to: number, durationMs = 600): Promise<void> {
  const el = ensureRadioEl()
  if (fadeTimer !== null) window.clearInterval(fadeTimer)
  const from = el.volume
  const steps = Math.max(1, Math.round(durationMs / 100))
  let step = 0
  return new Promise((resolve) => {
    fadeTimer = window.setInterval(() => {
      step++
      el.volume = Math.max(0, Math.min(1, from + (to - from) * (step / steps)))
      if (step >= steps) {
        if (fadeTimer !== null) window.clearInterval(fadeTimer)
        fadeTimer = null
        resolve()
      }
    }, 100)
  })
}

export async function playStation(station: RadioStation): Promise<void> {
  silenceNoiseLayers()
  if (localEl) localEl.pause()
  const el = ensureRadioEl()
  if (fadeTimer !== null) {
    window.clearInterval(fadeTimer)
    fadeTimer = null
  }
  el.volume = state.volume
  setState({ mode: 'radio', station, track: null, playing: false, loading: true, error: null })
  el.src = station.streamUrl
  try {
    await el.play()
  } catch {
    if (!playNextRadioStation()) {
      setState({ playing: false, loading: false, error: 'Gagal memutar stasiun ini. Coba stasiun lain.' })
    }
  }
}

export function playNextRadioStation(): boolean {
  if (playlist.length === 0) return false
  const currentId = state.station?.id
  const idx = playlist.findIndex((s) => s.id === currentId)
  const nextStation = playlist[(idx + 1) % playlist.length]
  void playStation(nextStation)
  return true
}

// ── Grafik WebAudio bersama: noise + file lokal -> EQ -> limiter -> master ──

interface Graph {
  ctx: AudioContext
  master: GainNode
  eqInput: GainNode
  noiseBus: GainNode
  filters: BiquadFilterNode[]
  layerGains: Record<NoiseLayer, GainNode>
  intervals: number[]
  thunderTimer: number | null
}

let graph: Graph | null = null
let localEl: HTMLAudioElement | null = null
let localObjectUrl: string | null = null
let localQueue: LocalQueueEntry[] = []

function ensureLocalEl(): HTMLAudioElement {
  if (localEl) return localEl
  const el = new Audio()
  el.preload = 'auto'
  el.addEventListener('playing', () => {
    if (state.mode === 'local') setState({ playing: true, loading: false, error: null })
  })
  el.addEventListener('waiting', () => {
    if (state.mode === 'local') setState({ loading: true })
  })
  el.addEventListener('pause', () => {
    if (state.mode === 'local') setState({ playing: false, loading: false })
  })
  el.addEventListener('loadedmetadata', () => {
    if (state.mode !== 'local') return
    setState({
      durationSec: Number.isFinite(el.duration) ? el.duration : null,
      positionSec: el.currentTime,
    })
  })
  el.addEventListener('timeupdate', () => {
    if (state.mode !== 'local') return
    if (Math.floor(el.currentTime) !== Math.floor(state.positionSec)) {
      setState({ positionSec: el.currentTime })
    }
  })
  el.addEventListener('ended', () => {
    if (state.mode === 'local') playNextLocal()
  })
  el.addEventListener('error', () => {
    if (state.mode !== 'local') return
    setState({ playing: false, loading: false, error: 'Gagal memutar berkas audio ini.' })
  })
  localEl = el
  return el
}

function makeNoiseBuffer(ctx: AudioContext, kind: 'white' | 'pink' | 'brown'): AudioBuffer {
  const length = ctx.sampleRate * 4
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate)
  const data = buffer.getChannelData(0)
  if (kind === 'white') {
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1
  } else if (kind === 'pink') {
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1
      b0 = 0.99886 * b0 + white * 0.0555179
      b1 = 0.99332 * b1 + white * 0.0750759
      b2 = 0.96900 * b2 + white * 0.1538520
      b3 = 0.86650 * b3 + white * 0.3104856
      b4 = 0.55000 * b4 + white * 0.5329522
      b5 = -0.7616 * b5 - white * 0.0168980
      data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11
      b6 = white * 0.115926
    }
  } else {
    let last = 0
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1
      last = (last + 0.02 * white) / 1.02
      data[i] = last * 3.5
    }
  }
  return buffer
}

function loopSource(ctx: AudioContext, buffer: AudioBuffer): AudioBufferSourceNode {
  const src = ctx.createBufferSource()
  src.buffer = buffer
  src.loop = true
  return src
}

function scheduleThunder(g: Graph): void {
  const delay = 9000 + Math.random() * 19000
  g.thunderTimer = window.setTimeout(() => {
    const { ctx } = g
    const rainLevel = state.noise.rain
    if (ctx.state === 'running' && rainLevel > 0.05 && state.mode === 'noise') {
      const src = loopSource(ctx, makeNoiseBuffer(ctx, 'brown'))
      const filter = ctx.createBiquadFilter()
      filter.type = 'lowpass'
      filter.frequency.value = 140
      const gain = ctx.createGain()
      const now = ctx.currentTime
      gain.gain.setValueAtTime(0, now)
      gain.gain.linearRampToValueAtTime(0.9 * rainLevel, now + 0.08)
      gain.gain.exponentialRampToValueAtTime(0.001, now + 2.8)
      src.connect(filter).connect(gain).connect(g.noiseBus)
      src.start()
      src.stop(now + 3)
    }
    if (graph === g) scheduleThunder(g)
  }, delay)
}

function ensureGraph(): Graph {
  if (graph) return graph
  const ctx = new AudioContext()
  const master = ctx.createGain()
  master.gain.value = state.volume
  master.connect(ctx.destination)

  const compressor = ctx.createDynamicsCompressor()
  compressor.threshold.value = -3
  compressor.knee.value = 20
  compressor.ratio.value = 12
  compressor.attack.value = 0.003
  compressor.release.value = 0.25
  compressor.connect(master)

  const filters = EQ_BANDS.map((band, i) => {
    const filter = ctx.createBiquadFilter()
    filter.type = band.type
    filter.frequency.value = band.freq
    filter.Q.value = band.q
    filter.gain.value = state.eq.bands[i] ?? 0
    return filter
  })
  const eqInput = ctx.createGain()
  let tail: AudioNode = eqInput
  for (const filter of filters) {
    tail.connect(filter)
    tail = filter
  }
  tail.connect(compressor)

  // Semua lapisan Suara Alam melewati satu bus ini; digerbang 0 saat mode
  // radio/lokal aktif sehingga tidak ada lapisan alam yang bisa bocor.
  const noiseBus = ctx.createGain()
  noiseBus.gain.value = 0
  noiseBus.connect(eqInput)

  const makeLayer = (): GainNode => {
    const gain = ctx.createGain()
    gain.gain.value = 0
    gain.connect(noiseBus)
    return gain
  }
  const layerGains: Record<NoiseLayer, GainNode> = {
    rain: makeLayer(),
    ocean: makeLayer(),
    forest: makeLayer(),
    cafe: makeLayer(),
  }

  // Hujan
  const rainLow = ctx.createBiquadFilter()
  rainLow.type = 'lowpass'
  rainLow.frequency.value = 750
  const rainSrc1 = loopSource(ctx, makeNoiseBuffer(ctx, 'pink'))
  rainSrc1.connect(rainLow).connect(layerGains.rain)
  rainSrc1.start()
  const rainBand = ctx.createBiquadFilter()
  rainBand.type = 'bandpass'
  rainBand.frequency.value = 2800
  rainBand.Q.value = 0.7
  const rainPatterGain = ctx.createGain()
  rainPatterGain.gain.value = 0.35
  const rainSrc2 = loopSource(ctx, makeNoiseBuffer(ctx, 'white'))
  rainSrc2.connect(rainBand).connect(rainPatterGain).connect(layerGains.rain)
  rainSrc2.start()

  // Ombak + LFO
  const oceanFilter = ctx.createBiquadFilter()
  oceanFilter.type = 'lowpass'
  oceanFilter.frequency.value = 480
  const oceanSrc = loopSource(ctx, makeNoiseBuffer(ctx, 'brown'))
  // LFO menumpang pada swellGain SEBELUM layerGain: saat slider lapisan 0,
  // layerGain menutup penuh sehingga tidak ada kebocoran bunyi ombak.
  const swellGain = ctx.createGain()
  swellGain.gain.value = 0.55
  oceanSrc.connect(oceanFilter).connect(swellGain).connect(layerGains.ocean)
  oceanSrc.start()
  const lfo = ctx.createOscillator()
  lfo.frequency.value = 0.07
  lfo.type = 'sine'
  const lfoDepth = ctx.createGain()
  lfoDepth.gain.value = 0.3
  lfo.connect(lfoDepth).connect(swellGain.gain)
  lfo.start()

  // Hutan
  const forestFilter = ctx.createBiquadFilter()
  forestFilter.type = 'bandpass'
  forestFilter.frequency.value = 850
  forestFilter.Q.value = 0.6
  const forestSrc = loopSource(ctx, makeNoiseBuffer(ctx, 'pink'))
  forestSrc.connect(forestFilter).connect(layerGains.forest)
  forestSrc.start()

  // Kafe + babble
  const cafeFilter = ctx.createBiquadFilter()
  cafeFilter.type = 'lowpass'
  cafeFilter.frequency.value = 900
  const cafeSrc = loopSource(ctx, makeNoiseBuffer(ctx, 'brown'))
  cafeSrc.connect(cafeFilter).connect(layerGains.cafe)
  cafeSrc.start()
  const babbleFilter = ctx.createBiquadFilter()
  babbleFilter.type = 'bandpass'
  babbleFilter.frequency.value = 1100
  babbleFilter.Q.value = 1.2
  const babbleGain = ctx.createGain()
  babbleGain.gain.value = 0
  const babbleSrc = loopSource(ctx, makeNoiseBuffer(ctx, 'white'))
  babbleSrc.connect(babbleFilter).connect(babbleGain).connect(layerGains.cafe)
  babbleSrc.start()

  const intervals: number[] = []
  intervals.push(
    window.setInterval(() => {
      if (state.mode === 'noise' && state.noise.forest > 0) {
        forestFilter.frequency.setTargetAtTime(600 + Math.random() * 600, ctx.currentTime, 1.2)
      }
    }, 2200),
  )
  intervals.push(
    window.setInterval(() => {
      const level = state.mode === 'noise' ? state.noise.cafe : 0
      const target = level > 0 ? Math.random() * 0.4 * level : 0
      babbleGain.gain.setTargetAtTime(target, ctx.currentTime, 0.35)
    }, 800),
  )

  // File lokal: elemen audio khusus yang selalu lewat rantai EQ.
  const mediaSource = ctx.createMediaElementSource(ensureLocalEl())
  mediaSource.connect(eqInput)

  graph = { ctx, master, eqInput, noiseBus, filters, layerGains, intervals, thunderTimer: null }
  scheduleThunder(graph)
  return graph
}

function silenceNoiseLayers(): void {
  if (!graph) return
  const g = graph
  g.noiseBus.gain.setTargetAtTime(0, g.ctx.currentTime, 0.1)
  for (const layer of Object.values(g.layerGains)) {
    layer.gain.setTargetAtTime(0, g.ctx.currentTime, 0.15)
  }
}

function applyNoiseLevels(): void {
  if (!graph) return
  const g = graph
  g.noiseBus.gain.setTargetAtTime(1, g.ctx.currentTime, 0.2)
  ;(Object.keys(state.noise) as NoiseLayer[]).forEach((layer) => {
    g.layerGains[layer].gain.setTargetAtTime(state.noise[layer] * 0.55, g.ctx.currentTime, 0.4)
  })
}

export async function startNoise(levels?: Partial<NoiseLevels>): Promise<void> {
  if (radioEl) radioEl.pause()
  if (localEl) localEl.pause()
  const g = ensureGraph()
  const noise = { ...state.noise, ...(levels ?? {}) }
  if (Object.values(noise).every((v) => v <= 0)) noise.rain = 0.65
  setState({ mode: 'noise', station: null, track: null, playing: true, loading: false, error: null, noise })
  g.master.gain.setTargetAtTime(state.volume, g.ctx.currentTime, 0.2)
  await g.ctx.resume()
  applyNoiseLevels()
}

export function setNoiseLevel(layer: NoiseLayer, value: number): void {
  const noise = { ...state.noise, [layer]: Math.max(0, Math.min(1, value)) }
  setState({ noise, error: null })
  if (graph && state.mode === 'noise') applyNoiseLevels()
}

// ── File lokal ──

export async function playLocalTrack(entry: LocalQueueEntry, queue: LocalQueueEntry[]): Promise<void> {
  if (radioEl) radioEl.pause()
  const g = ensureGraph()
  silenceNoiseLayers()
  localQueue = queue
  const el = ensureLocalEl()
  if (localObjectUrl) URL.revokeObjectURL(localObjectUrl)
  localObjectUrl = URL.createObjectURL(entry.blob)
  el.src = localObjectUrl
  el.volume = 1
  g.master.gain.setTargetAtTime(state.volume, g.ctx.currentTime, 0.1)
  setState({
    mode: 'local',
    station: null,
    track: { id: entry.id, title: entry.title, artist: entry.artist, coverUrl: entry.coverUrl },
    playing: false,
    loading: true,
    error: null,
    positionSec: 0,
    durationSec: null,
  })
  try {
    await g.ctx.resume()
    await el.play()
  } catch {
    setState({ playing: false, loading: false, error: 'Gagal memutar berkas audio ini.' })
  }
}

export function seekLocal(seconds: number): void {
  if (!localEl || state.mode !== 'local') return
  const target = Math.max(0, seconds)
  localEl.currentTime = target
  setState({ positionSec: target })
}

export function playNextLocal(): boolean {
  if (localQueue.length === 0) return false
  const currentId = state.track?.id
  const idx = localQueue.findIndex((t) => t.id === currentId)
  let nextIdx: number
  if (state.shuffle && localQueue.length > 1) {
    do {
      nextIdx = Math.floor(Math.random() * localQueue.length)
    } while (nextIdx === idx)
  } else {
    nextIdx = (idx + 1) % localQueue.length
  }
  void playLocalTrack(localQueue[nextIdx], localQueue)
  return true
}

// ── Kontrol umum ──

export async function pausePlayback(): Promise<void> {
  if (state.mode === 'radio' && radioEl) {
    await fadeRadioVolume(0, 500)
    radioEl.pause()
    radioEl.volume = state.volume
    setState({ playing: false, loading: false })
  } else if (state.mode === 'noise' && graph) {
    const { ctx, master } = graph
    master.gain.setTargetAtTime(0, ctx.currentTime, 0.25)
    window.setTimeout(() => {
      void ctx.suspend()
    }, 700)
    setState({ playing: false })
  } else if (state.mode === 'local' && graph && localEl) {
    const { ctx, master } = graph
    const el = localEl
    master.gain.setTargetAtTime(0, ctx.currentTime, 0.15)
    setState({ playing: false })
    window.setTimeout(() => {
      el.pause()
      master.gain.setTargetAtTime(state.volume, ctx.currentTime, 0.1)
    }, 650)
  }
}

export async function resumePlayback(): Promise<void> {
  if (state.mode === 'radio' && radioEl) {
    radioEl.volume = state.volume
    try {
      await radioEl.play()
      setState({ playing: true, error: null })
    } catch {
      setState({ error: 'Gagal melanjutkan radio. Coba stasiun lain.' })
    }
  } else if (state.mode === 'noise' && graph) {
    graph.master.gain.setTargetAtTime(state.volume, graph.ctx.currentTime, 0.2)
    await graph.ctx.resume()
    applyNoiseLevels()
    setState({ playing: true, error: null })
  } else if (state.mode === 'local' && graph && localEl) {
    graph.master.gain.setTargetAtTime(state.volume, graph.ctx.currentTime, 0.15)
    try {
      await graph.ctx.resume()
      await localEl.play()
      setState({ playing: true, error: null })
    } catch {
      setState({ error: 'Gagal melanjutkan pemutaran.' })
    }
  }
}

export async function togglePlayback(): Promise<void> {
  if (state.playing) {
    await pausePlayback()
  } else if (state.mode) {
    await resumePlayback()
  } else {
    await startNoise()
  }
}

/** Untuk timer fokus: lanjutkan audio terakhir, atau mulai soundscape default. */
export async function resumeOrStartDefault(): Promise<void> {
  if (state.mode === 'local' || state.mode === 'noise') {
    await resumePlayback()
  } else if (state.mode === 'radio' && state.station) {
    await resumePlayback()
  } else {
    await startNoise({ rain: 0.65, ocean: 0, forest: 0, cafe: 0.35 })
  }
}

export function stopAll(): void {
  if (radioEl) radioEl.pause()
  if (localEl) localEl.pause()
  silenceNoiseLayers()
  if (graph) void graph.ctx.suspend()
  setState({ mode: null, playing: false, loading: false, station: null, track: null, error: null })
}

export function setVolume(value: number): void {
  const volume = Math.max(0, Math.min(1, value))
  setState({ volume })
  if (radioEl) radioEl.volume = volume
  if (graph) {
    graph.master.gain.setTargetAtTime(volume, graph.ctx.currentTime, 0.15)
  }
}

// ── Media Session ──

function syncMediaSession() {
  if (!('mediaSession' in navigator)) return
  const { mode, station, track, playing } = state
  if (!mode) {
    navigator.mediaSession.playbackState = 'none'
    return
  }
  if (mode === 'local' && track) {
    navigator.mediaSession.metadata = new MediaMetadata({
      title: track.title,
      artist: track.artist || 'YuiiTab',
      album: 'YuiiTab · Perpustakaan Lokal',
      artwork: track.coverUrl ? [{ src: track.coverUrl, sizes: '128x128', type: 'image/jpeg' }] : [],
    })
  } else {
    const title = mode === 'radio' ? (station?.name ?? 'Radio') : 'Soundscape YuiiTab'
    const artist = mode === 'radio' ? 'Radio Browser · YuiiTab' : 'Noise Generatif · YuiiTab'
    navigator.mediaSession.metadata = new MediaMetadata({
      title,
      artist,
      album: 'YuiiTab Focus Audio',
      artwork: station?.favicon ? [{ src: station.favicon, sizes: '64x64', type: 'image/png' }] : [],
    })
  }
  navigator.mediaSession.playbackState = playing ? 'playing' : 'paused'
}

// Handler media session dipasang sekali dari ensureRadioEl path pertama.
try {
  if ('mediaSession' in navigator) {
    navigator.mediaSession.setActionHandler('play', () => void resumePlayback())
    navigator.mediaSession.setActionHandler('pause', () => void pausePlayback())
    navigator.mediaSession.setActionHandler('nexttrack', () => {
      if (state.mode === 'local') playNextLocal()
      else playNextRadioStation()
    })
  }
} catch {
  // Media Session tidak tersedia di lingkungan ini.
}
