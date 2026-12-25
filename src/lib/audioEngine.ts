import { useSyncExternalStore } from 'react'
import type { RadioStation } from './radioStations'

export type NoiseLayer = 'rain' | 'ocean' | 'forest' | 'cafe'
export type NoiseLevels = Record<NoiseLayer, number>

export interface AudioEngineState {
  mode: 'radio' | 'noise' | null
  playing: boolean
  loading: boolean
  station: RadioStation | null
  volume: number
  noise: NoiseLevels
  error: string | null
}

const initialState: AudioEngineState = {
  mode: null,
  playing: false,
  loading: false,
  station: null,
  volume: 0.8,
  noise: { rain: 0, ocean: 0, forest: 0, cafe: 0 },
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

// ── Radio (<audio> element, tidak dilewatkan WebAudio agar tidak bisu) ──

let audioEl: HTMLAudioElement | null = null
let fadeTimer: number | null = null

function ensureAudio(): HTMLAudioElement {
  if (audioEl) return audioEl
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
    const advanced = playNextRadioStation()
    if (!advanced) {
      setState({ playing: false, loading: false, error: 'Stream radio ini tidak tersedia. Coba stasiun lain.' })
    }
  })
  if ('mediaSession' in navigator) {
    navigator.mediaSession.setActionHandler('play', () => void resumePlayback())
    navigator.mediaSession.setActionHandler('pause', () => void pausePlayback())
    navigator.mediaSession.setActionHandler('nexttrack', () => playNextRadioStation())
  }
  audioEl = el
  return el
}

function fadeRadioVolume(to: number, durationMs = 600): Promise<void> {
  const el = ensureAudio()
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
  stopNoiseGraph()
  const el = ensureAudio()
  if (fadeTimer !== null) {
    window.clearInterval(fadeTimer)
    fadeTimer = null
  }
  el.volume = state.volume
  setState({ mode: 'radio', station, playing: false, loading: true, error: null })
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

// ── Noise generatif (WebAudio) ──

interface NoiseGraph {
  ctx: AudioContext
  master: GainNode
  layerGains: Record<NoiseLayer, GainNode>
  forestFilter: BiquadFilterNode
  babbleGain: GainNode
  intervals: number[]
  thunderTimer: number | null
}

let noiseGraph: NoiseGraph | null = null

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

function scheduleThunder(graph: NoiseGraph): void {
  const delay = 9000 + Math.random() * 19000
  graph.thunderTimer = window.setTimeout(() => {
    const { ctx, master } = graph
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
      src.connect(filter).connect(gain).connect(master)
      src.start()
      src.stop(now + 3)
    }
    if (noiseGraph === graph) scheduleThunder(graph)
  }, delay)
}

function ensureNoiseGraph(): NoiseGraph {
  if (noiseGraph) return noiseGraph
  const ctx = new AudioContext()
  const master = ctx.createGain()
  master.gain.value = state.volume
  master.connect(ctx.destination)

  const makeLayer = (): GainNode => {
    const gain = ctx.createGain()
    gain.gain.value = 0
    gain.connect(master)
    return gain
  }

  const layerGains: Record<NoiseLayer, GainNode> = {
    rain: makeLayer(),
    ocean: makeLayer(),
    forest: makeLayer(),
    cafe: makeLayer(),
  }

  // Hujan: pink noise low-pass + patter band-pass
  const rainLow = ctx.createBiquadFilter()
  rainLow.type = 'lowpass'
  rainLow.frequency.value = 750
  const rainSrc1 = loopSource(ctx, makeNoiseBuffer(ctx, 'pink'))
  rainSrc1.connect(rainLow)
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

  // Ombak: brown noise low-pass + LFO laut
  const oceanFilter = ctx.createBiquadFilter()
  oceanFilter.type = 'lowpass'
  oceanFilter.frequency.value = 480
  const oceanSrc = loopSource(ctx, makeNoiseBuffer(ctx, 'brown'))
  oceanSrc.connect(oceanFilter).connect(layerGains.ocean)
  oceanSrc.start()
  const lfo = ctx.createOscillator()
  lfo.frequency.value = 0.07
  lfo.type = 'sine'
  const lfoDepth = ctx.createGain()
  lfoDepth.gain.value = 0.18
  lfo.connect(lfoDepth).connect(layerGains.ocean.gain)
  lfo.start()

  // Hutan: pink noise band-pass yang berubah acak perlahan
  const forestFilter = ctx.createBiquadFilter()
  forestFilter.type = 'bandpass'
  forestFilter.frequency.value = 850
  forestFilter.Q.value = 0.6
  const forestSrc = loopSource(ctx, makeNoiseBuffer(ctx, 'pink'))
  forestSrc.connect(forestFilter).connect(layerGains.forest)
  forestSrc.start()

  // Kafe: brown noise + babble band-pass dengan burst acak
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
      if (state.noise.forest > 0) {
        forestFilter.frequency.setTargetAtTime(600 + Math.random() * 600, ctx.currentTime, 1.2)
      }
    }, 2200),
  )
  intervals.push(
    window.setInterval(() => {
      const level = state.noise.cafe
      const target = level > 0 ? Math.random() * 0.4 * level : 0
      babbleGain.gain.setTargetAtTime(target, ctx.currentTime, 0.35)
    }, 800),
  )

  noiseGraph = { ctx, master, layerGains, forestFilter, babbleGain, intervals, thunderTimer: null }
  scheduleThunder(noiseGraph)
  return noiseGraph
}

function applyNoiseLevels() {
  if (!noiseGraph) return
  const { ctx, layerGains } = noiseGraph
  ;(Object.keys(state.noise) as NoiseLayer[]).forEach((layer) => {
    layerGains[layer].gain.setTargetAtTime(state.noise[layer] * 0.55, ctx.currentTime, 0.4)
  })
}

function stopNoiseGraph() {
  if (!noiseGraph) return
  const graph = noiseGraph
  noiseGraph = null
  for (const id of graph.intervals) window.clearInterval(id)
  if (graph.thunderTimer !== null) window.clearTimeout(graph.thunderTimer)
  void graph.ctx.suspend()
}

export async function startNoise(levels?: Partial<NoiseLevels>): Promise<void> {
  if (audioEl) audioEl.pause()
  const graph = ensureNoiseGraph()
  const noise = { ...state.noise, ...(levels ?? {}) }
  if (Object.values(noise).every((v) => v <= 0)) {
    noise.rain = 0.65
  }
  setState({ mode: 'noise', station: null, playing: true, loading: false, error: null, noise })
  graph.master.gain.setTargetAtTime(state.volume, graph.ctx.currentTime, 0.2)
  await graph.ctx.resume()
  applyNoiseLevels()
}

export function setNoiseLevel(layer: NoiseLayer, value: number): void {
  const noise = { ...state.noise, [layer]: Math.max(0, Math.min(1, value)) }
  setState({ noise, error: null })
  if (noiseGraph && state.mode === 'noise') {
    applyNoiseLevels()
  }
}

// ── Kontrol umum ──

export async function pausePlayback(): Promise<void> {
  if (state.mode === 'radio' && audioEl) {
    await fadeRadioVolume(0, 500)
    audioEl.pause()
    audioEl.volume = state.volume
    setState({ playing: false, loading: false })
  } else if (state.mode === 'noise' && noiseGraph) {
    const { ctx, master } = noiseGraph
    master.gain.setTargetAtTime(0, ctx.currentTime, 0.25)
    window.setTimeout(() => {
      void ctx.suspend()
    }, 700)
    setState({ playing: false })
  }
}

export async function resumePlayback(): Promise<void> {
  if (state.mode === 'radio' && audioEl) {
    audioEl.volume = state.volume
    try {
      await audioEl.play()
      setState({ playing: true, error: null })
    } catch {
      setState({ error: 'Gagal melanjutkan radio. Coba stasiun lain.' })
    }
  } else if (state.mode === 'noise' && noiseGraph) {
    noiseGraph.master.gain.setTargetAtTime(state.volume, noiseGraph.ctx.currentTime, 0.2)
    await noiseGraph.ctx.resume()
    applyNoiseLevels()
    setState({ playing: true, error: null })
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
  if (state.mode && state.station) {
    await resumePlayback()
  } else if (state.mode === 'noise') {
    await resumePlayback()
  } else {
    await startNoise({ rain: 0.65, ocean: 0, forest: 0, cafe: 0.35 })
  }
}

export function stopAll(): void {
  if (audioEl) audioEl.pause()
  stopNoiseGraph()
  setState({ mode: null, playing: false, loading: false, station: null, error: null })
}

export function setVolume(value: number): void {
  const volume = Math.max(0, Math.min(1, value))
  setState({ volume })
  if (audioEl) audioEl.volume = volume
  if (noiseGraph) {
    noiseGraph.master.gain.setTargetAtTime(volume, noiseGraph.ctx.currentTime, 0.15)
  }
}

// ── Media Session ──

function syncMediaSession() {
  if (!('mediaSession' in navigator)) return
  const { mode, station, playing } = state
  if (!mode) {
    navigator.mediaSession.playbackState = 'none'
    return
  }
  const title =
    mode === 'radio' ? (station?.name ?? 'Radio') : 'Soundscape YuiiTab'
  const artist = mode === 'radio' ? 'Radio Browser · YuiiTab' : 'Noise Generatif · YuiiTab'
  navigator.mediaSession.metadata = new MediaMetadata({
    title,
    artist,
    album: 'YuiiTab Focus Audio',
    artwork: station?.favicon ? [{ src: station.favicon, sizes: '64x64', type: 'image/png' }] : [],
  })
  navigator.mediaSession.playbackState = playing ? 'playing' : 'paused'
}
