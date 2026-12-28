import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ChevronDown,
  ChevronUp,
  CloudRain,
  Coffee,
  Disc3,
  ExternalLink,
  FolderOpen,
  Loader2,
  Music2,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Search,
  Shuffle,
  SkipBack,
  SkipForward,
  Square,
  SlidersHorizontal,
  Star,
  Trash2,
  Trees,
  Volume2,
  Waves,
  SquarePlay,
  X,
} from 'lucide-react'
import {
  loadPersistedEQ,
  playLocalTrack,
  playNextLocal,
  playNextRadioStation,
  playStation,
  setEQBand,
  setEQPreset,
  setNoiseLevel,
  seekLocal,
  setPlaylist,
  setShuffle,
  setVolume,
  startNoise,
  stopAll,
  togglePlayback,
  useAudioEngineState,
  type NoiseLayer,
} from '../lib/audioEngine'
import { fetchRadioStations, type RadioStation } from '../lib/radioStations'
import { fmt, useLanguage } from '../lib/i18n'
import { EQ_BANDS, EQ_PRESETS } from '../lib/eqPresets'
import { formatDuration, useMusicLibrary, type MusicTrack } from '../lib/useMusicLibrary'
import { getMusicFile, isAudioFile } from '../lib/musicLibrary'
import { useYoutube } from '../lib/useYoutube'
import {
  embedPlaylistUrl,
  embedVideoUrl,
  parsePlaylistId,
  watchUrl,
  YtApiError,
  type SavedPlaylist,
} from '../lib/youtube'
import browser from 'webextension-polyfill'

function StationRow({ station }: { station: RadioStation }) {
  const { t } = useLanguage()
  const engine = useAudioEngineState()
  const [faviconFailed, setFaviconFailed] = useState(false)
  const active = engine.mode === 'radio' && engine.station?.id === station.id
  const initial = (station.name.trim()[0] ?? '?').toUpperCase()

  return (
    <button
      type="button"
      onClick={() => void playStation(station)}
      className={`flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left transition ${
        active ? 'bg-white/15' : 'hover:bg-white/10'
      }`}
    >
      <span className="relative flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-white/10 text-xs font-bold text-white">
        {initial}
        {station.favicon && !faviconFailed ? (
          <img
            src={station.favicon}
            alt=""
            className="absolute inset-0 h-full w-full object-cover"
            onError={() => setFaviconFailed(true)}
          />
        ) : null}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium">{station.name}</span>
        <span className="block truncate text-[11px] text-white/55">
          {[station.country, station.bitrate ? `${station.bitrate} kbps` : '', station.codec]
            .filter(Boolean)
            .join(' · ')}
        </span>
      </span>
      {active && engine.loading ? (
        <Loader2 size={16} className="shrink-0 animate-spin text-emerald-300" />
      ) : active && engine.playing ? (
        <span className="flex shrink-0 items-end gap-0.5" aria-label={t.nowPlaying}>
          <span className="h-2.5 w-0.5 animate-pulse bg-emerald-300" />
          <span className="h-4 w-0.5 animate-pulse bg-emerald-300 [animation-delay:150ms]" />
          <span className="h-3 w-0.5 animate-pulse bg-emerald-300 [animation-delay:300ms]" />
        </span>
      ) : (
        <Play size={15} className="shrink-0 text-white/50" />
      )}
    </button>
  )
}

const noiseLayers: Array<{ id: NoiseLayer; Icon: typeof CloudRain }> = [
  { id: 'rain', Icon: CloudRain },
  { id: 'ocean', Icon: Waves },
  { id: 'forest', Icon: Trees },
  { id: 'cafe', Icon: Coffee },
]

const noisePresets: Array<{
  nameKey: 'presetRainCafe' | 'presetBeachMorning' | 'presetForestFocus' | 'presetCalmRain'
  levels: Partial<Record<NoiseLayer, number>>
}> = [
  { nameKey: 'presetRainCafe', levels: { rain: 0.7, ocean: 0, forest: 0, cafe: 0.4 } },
  { nameKey: 'presetBeachMorning', levels: { rain: 0.15, ocean: 0.8, forest: 0, cafe: 0 } },
  { nameKey: 'presetForestFocus', levels: { rain: 0.25, ocean: 0, forest: 0.8, cafe: 0 } },
  { nameKey: 'presetCalmRain', levels: { rain: 0.85, ocean: 0, forest: 0, cafe: 0 } },
]

async function collectDroppedHandles(
  items: DataTransferItemList,
): Promise<FileSystemDirectoryHandle[]> {
  const out: FileSystemDirectoryHandle[] = []
  for (const item of Array.from(items)) {
    try {
      const handle = await (
        item as unknown as {
          getAsFileSystemHandle?: () => Promise<FileSystemHandle | null>
        }
      ).getAsFileSystemHandle?.()
      if (handle?.kind === 'directory') {
        out.push(handle as FileSystemDirectoryHandle)
      }
    } catch {
      // Item bukan handle yang bisa dibaca — abaikan.
    }
  }
  return out
}

async function collectDroppedFiles(
  items: DataTransferItemList,
): Promise<Array<{ file: File; relativePath: string }>> {
  const out: Array<{ file: File; relativePath: string }> = []

  async function walk(entry: FileSystemEntry, path: string): Promise<void> {
    if (entry.isFile) {
      const file = await new Promise<File | null>((resolve) => {
        ;(entry as FileSystemFileEntry).file(
          (f) => resolve(f),
          () => resolve(null),
        )
      })
      if (file && isAudioFile(file)) out.push({ file, relativePath: path })
    } else if (entry.isDirectory) {
      const reader = (entry as FileSystemDirectoryEntry).createReader()
      const children = await new Promise<FileSystemEntry[]>((resolve) => {
        const all: FileSystemEntry[] = []
        const read = () =>
          reader.readEntries(
            (entries) => {
              if (entries.length > 0) {
                all.push(...entries)
                read()
              } else {
                resolve(all)
              }
            },
            () => resolve(all),
          )
        read()
      })
      for (const child of children) {
        await walk(child, `${path}/${child.name}`)
      }
    }
  }

  for (const item of Array.from(items)) {
    const entry = item.webkitGetAsEntry()
    if (entry) await walk(entry, entry.name)
  }
  return out
}

interface OffscreenApi {
  createDocument(options: {
    url: string
    reasons: string[]
    justification: string
  }): Promise<void>
  closeDocument(): Promise<void>
  hasDocument?: () => Promise<boolean>
}

function offscreenApi(): OffscreenApi | undefined {
  return (globalThis as { chrome?: { offscreen?: OffscreenApi } }).chrome?.offscreen
}

async function ensureOffscreen(forceRecreate = false): Promise<void> {
  const api = offscreenApi()
  if (!api?.createDocument) throw new Error('offscreen unavailable')
  const exists = api.hasDocument ? await api.hasDocument().catch(() => false) : false
  if (exists && forceRecreate) {
    await api.closeDocument().catch(() => {})
  }
  if (!exists || forceRecreate) {
    await api.createDocument({
      url: 'offscreen.html',
      reasons: ['AUDIO_PLAYBACK'],
      justification: 'YouTube music keeps playing after the panel closes',
    })
  }
}

async function sendToOffscreen(message: Record<string, unknown>): Promise<unknown> {
  return browser.runtime.sendMessage({ target: 'offscreen', ...message })
}

function bandLabel(freq: number): string {
  if (freq >= 1000) return `${(freq / 1000).toString().replace('.0', '')}kHz`
  return `${freq}Hz`
}

export default function AudioPlayer() {
  const { t } = useLanguage()
  const engine = useAudioEngineState()
  const music = useMusicLibrary()
  const [open, setOpen] = useState(false)
  const [tab, setTab] = useState<'radio' | 'noise' | 'library' | 'youtube'>('radio')
  const yt = useYoutube()
  const [ytInput, setYtInput] = useState('')
  const [ytKeyDraft, setYtKeyDraft] = useState('')
  const [ytSelectedId, setYtSelectedId] = useState<string | null>(null)
  const [ytPlaying, setYtPlaying] = useState(false)
  const [ytInline, setYtInline] = useState(false)
  const [ytPos, setYtPos] = useState<{ sec: number; dur: number | null }>({ sec: 0, dur: null })
  const ytInlineRef = useRef<HTMLIFrameElement>(null)
  // Loading hanya pada playlist yang sedang diproses (id-nya), bukan semuanya.
  const [ytBusyId, setYtBusyId] = useState<string | null>(null)
  const ytBusy = ytBusyId !== null
  const ytAddBusy = ytBusyId !== null && !yt.playlists.some((p) => p.id === ytBusyId)
  const [ytError, setYtError] = useState<string | null>(null)
  const [ytIndex, setYtIndex] = useState(0)
  const [ytShuffle, setYtShuffle] = useState(false)
  const ytPlayedRef = useRef<Set<number>>(new Set())
  const [showYtKey, setShowYtKey] = useState(false)
  const [stations, setStations] = useState<RadioStation[]>([])
  const [stationsLoading, setStationsLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [showEQ, setShowEQ] = useState(false)
  const [selectedPlaylist, setSelectedPlaylist] = useState<string>('all')
  const [playError, setPlayError] = useState<string | null>(null)
  const [supportsFsAccess] = useState(
    () => typeof window !== 'undefined' && 'showDirectoryPicker' in window,
  )
  const folderInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    void loadPersistedEQ()
  }, [])

  useEffect(() => {
    let cancelled = false
    fetchRadioStations()
      .then((list) => {
        if (cancelled) return
        setStations(list)
        setPlaylist(list)
      })
      .finally(() => {
        if (!cancelled) setStationsLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  const noiseLabels: Record<NoiseLayer, string> = {
    rain: t.noiseRain,
    ocean: t.noiseOcean,
    forest: t.noiseForest,
    cafe: t.noiseCafe,
  }

  const filteredStations = stations.filter((s) => {
    const q = search.trim().toLowerCase()
    if (!q) return true
    return `${s.name} ${s.country} ${s.tags}`.toLowerCase().includes(q)
  })

  const playlists = useMemo(() => {
    const seen: string[] = []
    for (const track of music.tracks) {
      if (!seen.includes(track.playlist)) seen.push(track.playlist)
    }
    return seen
  }, [music.tracks])

  const playlistTracks = useMemo(() => {
    if (selectedPlaylist === 'all') return music.tracks
    if (selectedPlaylist === 'fav') return music.tracks.filter((tr) => tr.favorite)
    return music.tracks.filter((tr) => tr.playlist === selectedPlaylist)
  }, [music.tracks, selectedPlaylist])

  async function handleTrackClick(track: MusicTrack) {
    setPlayError(null)
    try {
      const entries = []
      for (const tr of playlistTracks) {
        try {
          const file = await getMusicFile(tr)
          entries.push({
            id: tr.id,
            title: tr.title,
            artist: tr.artist,
            coverUrl: tr.coverUrl,
            blob: file,
          })
        } catch {
          // Lagu ini dilewati; sisanya tetap bisa diputar.
        }
      }
      const entry = entries.find((e) => e.id === track.id)
      if (!entry) {
        setPlayError(t.musicPermissionDenied)
        return
      }
      void playLocalTrack(entry, entries)
    } catch {
      setPlayError(t.musicPermissionDenied)
    }
  }

  const ytSelected = yt.playlists.find((p) => p.id === ytSelectedId) ?? null
  // Bar transport bawah panel mengikuti YouTube saat tab-nya aktif / sedang diputar.
  const ytTransport = tab === 'youtube' || ytPlaying

  function ytErrorText(err: unknown): string {
    if (err instanceof YtApiError) {
      if (err.code === 'quota') return t.ytQuotaError
      if (err.code === 'invalid-key') return t.ytInvalidKeyError
      return t.ytLoadError
    }
    return t.ytLoadError
  }

  /** Indeks lagu berikutnya: acak yang belum diputar bila shuffle, else urut. */
  const nextYtIndex = useCallback(
    (tracks: Array<{ embeddable: boolean }>, from: number): number => {
      if (ytShuffle) {
        const candidates = [...tracks.keys()].filter(
          (i) => i !== from && tracks[i].embeddable && !ytPlayedRef.current.has(i),
        )
        const pool =
          candidates.length > 0
            ? candidates
            : [...tracks.keys()].filter((i) => i !== from && tracks[i].embeddable)
        if (pool.length === 0) return -1
        if (candidates.length === 0) ytPlayedRef.current.clear()
        return pool[Math.floor(Math.random() * pool.length)]
      }
      return tracks.findIndex((tr, i) => i > from && tr.embeddable)
    },
    [ytShuffle],
  )

  const playYt = useCallback(
    async (playlistId: string, index: number) => {
      stopAll()
      if (playlistId !== ytSelectedId) ytPlayedRef.current.clear()
      ytPlayedRef.current.add(index)
      setYtSelectedId(playlistId)
      setYtIndex(index)
      setYtPlaying(true)
      const playlist = yt.playlists.find((p) => p.id === playlistId)
      setYtPos({ sec: 0, dur: playlist?.tracks?.[index]?.durationSec ?? null })
      if (!open) {
        // Panel tertutup: putar lewat dokumen latar offscreen.
        setYtInline(false)
        try {
          await ensureOffscreen()
          await sendToOffscreen({
            type: 'ytPlay',
            playlistId,
            title: playlist?.title ?? '',
            tracks: playlist?.tracks ?? [],
            index,
            shuffle: ytShuffle,
          })
        } catch (err) {
          console.error('[YuiiTab yt] offscreen play failed:', err)
          setYtPlaying(false)
          setYtError(t.ytLoadError)
        }
        return
      }
      // Jalur utama saat panel terbuka: embed terlihat di panel. Player
      // latar offscreen hanya mengambil alih saat panel ditutup.
      setYtInline(true)
      try {
        await offscreenApi()?.closeDocument()
      } catch {
        // Tidak ada dokumen latar — abaikan.
      }
    },
    [ytSelectedId, yt.playlists, ytShuffle, open, t],
  )

  // Cermin status putar terbaru untuk transfer saat panel/halaman ditutup.
  const ytPlaybackRef = useRef({
    playing: false,
    inline: false,
    playlistId: '',
    title: '',
    tracks: [] as SavedPlaylist['tracks'],
    index: 0,
    shuffle: false,
  })
  useEffect(() => {
    ytPlaybackRef.current = {
      playing: ytPlaying,
      inline: ytInline,
      playlistId: ytSelectedId ?? '',
      title: ytSelected?.title ?? '',
      tracks: ytSelected?.tracks ?? null,
      index: ytIndex,
      shuffle: ytShuffle,
    }
  })

  const transferToOffscreen = useCallback(async (): Promise<boolean> => {
    const s = ytPlaybackRef.current
    if (!s.playing || !s.inline || !s.playlistId) return false
    try {
      await ensureOffscreen()
      await sendToOffscreen({
        type: 'ytPlay',
        playlistId: s.playlistId,
        title: s.title,
        tracks: s.tracks ?? [],
        index: s.index,
        shuffle: s.shuffle,
      })
      return true
    } catch (err) {
      console.error('[YuiiTab yt] transfer to offscreen failed:', err)
      return false
    }
  }, [])

  const stopYt = useCallback(async () => {
    setYtPlaying(false)
    setYtInline(false)
    try {
      await offscreenApi()?.closeDocument()
    } catch {
      // Dokumen sudah tertutup — abaikan.
    }
  }, [])

  // Sumber audio lain (radio/lokal/noise) mengambil alih: embed YouTube berhenti.
  const [prevEngineMode, setPrevEngineMode] = useState(engine.mode)
  if (prevEngineMode !== engine.mode) {
    setPrevEngineMode(engine.mode)
    if (engine.mode && ytPlaying) setYtPlaying(false)
  }
  if (ytSelectedId && yt.loaded && !yt.playlists.some((p) => p.id === ytSelectedId)) {
    setYtPlaying(false)
    setYtSelectedId(null)
  }

  // Sumber audio lain mengambil alih -> player latar YouTube dimatikan.
  useEffect(() => {
    if (!engine.mode) return
    void (async () => {
      try {
        await offscreenApi()?.closeDocument()
      } catch {
        // Dokumen sudah tertutup — abaikan.
      }
    })()
  }, [engine.mode])

  // Panel ditutup -> embed berpindah ke dokumen offscreen agar lagu tetap
  // bermain di latar. Halaman ditinggalkan -> usaha yang sama (best effort).
  useEffect(() => {
    if (open) return
    void (async () => {
      if (await transferToOffscreen()) setYtInline(false)
    })()
  }, [open, transferToOffscreen])

  useEffect(() => {
    const onPageHide = () => void transferToOffscreen()
    window.addEventListener('pagehide', onPageHide)
    return () => window.removeEventListener('pagehide', onPageHide)
  }, [transferToOffscreen])

  // Sinkronkan status dari dokumen offscreen saat panel dibuka lagi
  // (lagu bisa tetap bermain di latar selagi panel tertutup).
  useEffect(() => {
    if (!open) return
    let cancelled = false
    void (async () => {
      try {
        const res = (await sendToOffscreen({ type: 'ytStatus' })) as
          | { status?: { playing?: boolean; playlistId?: string; index?: number; shuffle?: boolean } }
          | undefined
        const st = res?.status
        if (!cancelled && st?.playing && st.playlistId) {
          setYtInline(false)
          setYtSelectedId(st.playlistId)
          setYtIndex(st.index ?? 0)
          setYtPlaying(true)
          if (typeof st.shuffle === 'boolean') setYtShuffle(st.shuffle)
        }
      } catch {
        // Dokumen offscreen belum ada — tidak ada yang diputar.
      }
    })()
    return () => {
      cancelled = true
    }
  }, [open])

  // Event player inline: posisi dari infoDelivery, selesai -> lanjut,
  // error embed -> tandai permanen lalu lanjut. (Versi offscreen ditangani
  // di dokumen offscreen sendiri.)
  useEffect(() => {
    if (!ytPlaying || !ytInline || !ytSelected) return
    function onMessage(ev: MessageEvent) {
      if (!ev.origin.includes('youtube')) return
      let data: unknown
      try {
        data = typeof ev.data === 'string' ? JSON.parse(ev.data) : ev.data
      } catch {
        return
      }
      if (!data || typeof data !== 'object') return
      const msg = data as {
        event?: string
        info?: number | { playerState?: number; playbackState?: number; currentTime?: number; duration?: number }
        data?: number
      }
      const selected = ytSelected
      if (!selected) return
      const tracks = selected.tracks
      const info = msg.info
      if (msg.event === 'infoDelivery' && info && typeof info === 'object') {
        if (typeof info.currentTime === 'number') {
          setYtPos((p) => ({
            sec: info.currentTime as number,
            dur: typeof info.duration === 'number' ? info.duration : p.dur,
          }))
        }
      }
      if (!tracks || tracks.length === 0) return
      const playerState =
        typeof msg.info === 'number'
          ? msg.info
          : (msg.info?.playerState ?? msg.info?.playbackState)
      if ((msg.event === 'onStateChange' || msg.event === 'infoDelivery') && playerState === 0) {
        const next = nextYtIndex(tracks, ytIndex)
        if (next >= 0) void playYt(selected.id, next)
        return
      }
      if (msg.event === 'onError') {
        const code = typeof msg.data === 'number' ? msg.data : (msg.info as unknown as number)
        if (code === 100 || code === 101 || code === 150) {
          const current = tracks[ytIndex]
          if (current?.embeddable) {
            void yt.markEmbeddable(selected.id, current.videoId, false)
          }
          const next = nextYtIndex(tracks, ytIndex)
          if (next >= 0) void playYt(selected.id, next)
        }
      }
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [ytPlaying, ytInline, ytSelected, ytIndex, yt, ytShuffle, nextYtIndex, playYt])

  // Poll posisi YouTube dari dokumen offscreen untuk slider progres.
  useEffect(() => {
    if (!ytPlaying || ytInline) return
    const timer = window.setInterval(() => {
      void sendToOffscreen({ type: 'ytStatus' })
        .then((res) => {
          const st = (res as { status?: { positionSec?: number; durationSec?: number | null } } | undefined)
            ?.status
          if (st && typeof st.positionSec === 'number') {
            setYtPos({ sec: st.positionSec, dur: st.durationSec ?? null })
          }
        })
        .catch(() => {})
    }, 1000)
    return () => window.clearInterval(timer)
  }, [ytPlaying, ytInline])

  // Segarkan daftar lagu otomatis bila cache-nya sudah tua (>1 menit),
  // supaya lagu yang baru ditambah ke playlist YouTube ikut muncul.
  const ytAutoRef = useRef<Set<string>>(new Set())
  useEffect(() => {
    if (tab !== 'youtube' || !ytSelected) return
    const stale =
      !ytSelected.tracks ||
      ytSelected.tracks.length === 0 ||
      Date.now() - (ytSelected.tracksFetchedAt ?? 0) > 60_000
    if (!stale) return
    const key = `${ytSelected.id}:${ytSelected.tracksFetchedAt ?? 0}`
    if (ytAutoRef.current.has(key)) return
    ytAutoRef.current.add(key)
    const selectedId = ytSelected.id
    setYtBusyId(selectedId)
    void yt
      .loadTracks(selectedId)
      .catch((err) => {
        if (err instanceof YtApiError && err.code === 'quota') setYtError(t.ytQuotaError)
        else if (err instanceof YtApiError && err.code === 'invalid-key') setYtError(t.ytInvalidKeyError)
        else setYtError(t.ytLoadError)
      })
      .finally(() => setYtBusyId((cur) => (cur === selectedId ? null : cur)))
  }, [tab, ytSelected, yt, t])

  const nowPlayingTitle =
    engine.mode === 'radio'
      ? (engine.station?.name ?? 'Radio')
      : engine.mode === 'local'
        ? engine.track
          ? `${engine.track.title}${engine.track.artist ? ` — ${engine.track.artist}` : ''}`
          : '—'
        : engine.mode === 'noise'
          ? t.soundscapeTitle
          : null

  function handleSlider(layer: NoiseLayer, value: number) {
    if (engine.mode !== 'noise') {
      void startNoise({ [layer]: value })
    } else {
      setNoiseLevel(layer, value)
    }
  }

  const currentPresetName =
    engine.eq.presetId === 'custom'
      ? t.eqCustom
      : (EQ_PRESETS.find((p) => p.id === engine.eq.presetId)?.name ?? 'Flat')

  const eqDisabled = engine.mode === 'radio'

  return (
    <div className="relative z-20 flex flex-col items-start gap-3">
      {open ? (
        <section className="scroll-slim absolute bottom-full left-0 z-30 mb-3 max-h-[calc(100vh-7rem)] w-[340px] max-w-[calc(100vw-2.5rem)] overflow-y-auto rounded-2xl border border-white/12 bg-neutral-900 p-4 shadow-2xl">
          <header className="flex items-center justify-between">
            <div className="flex rounded-full bg-white/10 p-1">
              <button
                type="button"
                onClick={() => setTab('radio')}
                aria-pressed={tab === 'radio'}
                className={`whitespace-nowrap rounded-full px-2.5 py-1.5 text-xs font-semibold transition ${
                  tab === 'radio' ? 'bg-white text-gray-800' : 'text-white/75 hover:text-white'
                }`}
              >
                {t.radioTab}
              </button>
              <button
                type="button"
                onClick={() => setTab('noise')}
                aria-pressed={tab === 'noise'}
                className={`whitespace-nowrap rounded-full px-2.5 py-1.5 text-xs font-semibold transition ${
                  tab === 'noise' ? 'bg-white text-gray-800' : 'text-white/75 hover:text-white'
                }`}
              >
                {t.natureTab}
              </button>
              <button
                type="button"
                onClick={() => setTab('library')}
                aria-pressed={tab === 'library'}
                className={`whitespace-nowrap rounded-full px-2.5 py-1.5 text-xs font-semibold transition ${
                  tab === 'library' ? 'bg-white text-gray-800' : 'text-white/75 hover:text-white'
                }`}
              >
                {t.libraryTab}
              </button>
              <button
                type="button"
                onClick={() => setTab('youtube')}
                aria-pressed={tab === 'youtube'}
                className={`whitespace-nowrap rounded-full px-2.5 py-1.5 text-xs font-semibold transition ${
                  tab === 'youtube' ? 'bg-white text-gray-800' : 'text-white/75 hover:text-white'
                }`}
              >
                {t.ytTab}
              </button>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label={t.closeAudioPanel}
              className="rounded-full p-1.5 text-white/70 transition hover:bg-white/15 hover:text-white"
            >
              <X size={16} />
            </button>
          </header>

          {engine.error ? <p className="mt-2 text-xs text-red-300">{engine.error}</p> : null}

          {tab === 'radio' ? (
            <>
              <div className="mt-3 flex items-center gap-2 rounded-full bg-white/10 px-3 py-2">
                <Search size={14} className="shrink-0 text-white/60" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={t.searchStationsPlaceholder}
                  className="w-full bg-transparent text-sm text-white outline-none placeholder:text-white/50"
                  aria-label={t.searchStationsPlaceholder}
                />
              </div>
              <div className="scroll-slim mt-2 max-h-64 space-y-0.5 overflow-y-auto pr-1">
                {stationsLoading ? (
                  <p className="flex items-center gap-2 px-2 py-3 text-sm text-white/60">
                    <Loader2 size={15} className="animate-spin" /> {t.loadingStations}
                  </p>
                ) : filteredStations.length === 0 ? (
                  <p className="px-2 py-3 text-sm text-white/60">{t.noStations}</p>
                ) : (
                  filteredStations.map((station) => <StationRow key={station.id} station={station} />)
                )}
              </div>
            </>
          ) : tab === 'noise' ? (
            <>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {noisePresets.map((preset) => (
                  <button
                    key={preset.nameKey}
                    type="button"
                    onClick={() => void startNoise(preset.levels)}
                    className="rounded-full bg-white/10 px-3 py-1.5 text-xs font-medium transition hover:bg-white/20"
                  >
                    {t[preset.nameKey]}
                  </button>
                ))}
              </div>
              <div className="mt-3 space-y-2.5">
                {noiseLayers.map(({ id, Icon }) => (
                  <label key={id} className="flex items-center gap-3">
                    <Icon size={16} className="shrink-0 text-white/75" />
                    <span className="w-12 text-sm text-white/85">{noiseLabels[id]}</span>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.01}
                      value={engine.noise[id]}
                      onChange={(e) => handleSlider(id, Number(e.target.value))}
                      className="w-full accent-emerald-300"
                      aria-label={noiseLabels[id]}
                    />
                  </label>
                ))}
              </div>
              <p className="mt-3 text-xs leading-relaxed text-white/55">{t.noiseHint}</p>
            </>
          ) : tab === 'library' ? (
            <div
              className="mt-3"
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault()
                void (async () => {
                  const handles = await collectDroppedHandles(e.dataTransfer.items)
                  if (handles.length > 0) {
                    await music.importHandles(handles)
                  } else {
                    await music.importCopied(
                      await collectDroppedFiles(e.dataTransfer.items),
                    )
                  }
                })()
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs text-white/60">
                  {fmt(t.musicLocalOnly, { count: music.tracks.length })}
                </p>
                <button
                  type="button"
                  onClick={() =>
                    supportsFsAccess
                      ? void music.pickFolder()
                      : folderInputRef.current?.click()
                  }
                  disabled={music.busy}
                  className="flex shrink-0 items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-gray-800 transition hover:bg-gray-100 disabled:opacity-60"
                >
                  <FolderOpen size={13} />
                  {music.busy
                    ? music.progress
                      ? fmt(t.indexingProgress, {
                          done: music.progress.done,
                          total: music.progress.total,
                        })
                      : t.processingPhoto
                    : t.chooseFolder}
                </button>
              </div>
              {!supportsFsAccess ? (
                <input
                  ref={folderInputRef}
                  type="file"
                  multiple
                  accept="audio/*,.mp3,.m4a,.aac,.ogg,.opus,.flac,.wav"
                  className="hidden"
                  {...({ webkitdirectory: '' } as Record<string, string>)}
                  onChange={(e) => {
                    const files = Array.from(e.target.files ?? []).filter(isAudioFile)
                    void music.importCopied(
                      files.map((file) => ({
                        file,
                        relativePath:
                          (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name,
                      })),
                    )
                    e.target.value = ''
                  }}
                />
              ) : null}
              <p className="mt-1.5 text-[11px] text-white/45">{t.dropFolderHint}</p>
              {music.error ? <p className="mt-2 text-xs text-red-300">{music.error}</p> : null}
              {playError ? <p className="mt-2 text-xs text-red-300">{playError}</p> : null}

              {playlistTracks.length > 0 ? (
                <button
                  type="button"
                  onClick={() => {
                    setShuffle(true)
                    const randomTrack =
                      playlistTracks[Math.floor(Math.random() * playlistTracks.length)]
                    void handleTrackClick(randomTrack)
                  }}
                  className="mt-2.5 flex w-full items-center justify-center gap-2 rounded-full bg-white/10 py-2 text-sm font-medium transition hover:bg-white/20"
                >
                  <Shuffle size={15} />
                  {t.shufflePlaylist}
                </button>
              ) : null}

              {music.roots.length > 0 ? (
                <div className="mt-2.5 space-y-1.5">
                  {music.roots.map((root) => (
                    <div
                      key={root.id}
                      className="flex items-center gap-2 rounded-lg bg-white/5 px-2.5 py-1.5"
                    >
                      <FolderOpen size={14} className="shrink-0 text-white/70" />
                      <span className="min-w-0 flex-1 truncate text-xs" title={root.name}>
                        {root.name}
                      </span>
                      <span className="shrink-0 text-[11px] text-white/50 tabular-nums">
                        {music.tracks.filter((tr) => tr.rootId === root.id).length}
                      </span>
                      {root.permission !== 'granted' ? (
                        <button
                          type="button"
                          onClick={() => void music.reconnectRoot(root.id)}
                          disabled={music.busy}
                          className="shrink-0 rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-semibold transition hover:bg-white/25 disabled:opacity-50"
                        >
                          {t.reconnectFolder}
                        </button>
                      ) : null}
                      <button
                        type="button"
                        onClick={() => void music.rescanRoot(root.id)}
                        disabled={music.busy}
                        aria-label={t.rescanFolder}
                        title={t.rescanFolder}
                        className="shrink-0 rounded-full p-1.5 text-white/70 transition hover:bg-white/15 hover:text-white disabled:opacity-50"
                      >
                        <RefreshCw size={13} />
                      </button>
                      <button
                        type="button"
                        onClick={() => void music.removeFolder(root.id)}
                        aria-label={t.removeFolder}
                        title={t.removeFolder}
                        className="shrink-0 rounded-full p-1.5 text-white/70 transition hover:bg-red-500/30 hover:text-white"
                      >
                        <X size={13} />
                      </button>
                    </div>
                  ))}
                </div>
              ) : null}

              {music.tracks.length > 0 ? (
                <>
                  <div className="scroll-slim mt-3 flex items-center gap-1.5 overflow-x-auto pb-1">
                    <button
                      type="button"
                      onClick={() => setSelectedPlaylist('all')}
                      aria-pressed={selectedPlaylist === 'all'}
                      className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-medium transition ${
                        selectedPlaylist === 'all' ? 'bg-white text-gray-800' : 'bg-white/10 hover:bg-white/20'
                      }`}
                    >
                      {t.allSongs} · {music.tracks.length}
                    </button>
                    {playlists.map((name) => (
                      <button
                        key={name}
                        type="button"
                        onClick={() => setSelectedPlaylist(name)}
                        aria-pressed={selectedPlaylist === name}
                        className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-medium transition ${
                          selectedPlaylist === name ? 'bg-white text-gray-800' : 'bg-white/10 hover:bg-white/20'
                        }`}
                      >
                        {name} · {music.tracks.filter((tr) => tr.playlist === name).length}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => setSelectedPlaylist('fav')}
                      aria-pressed={selectedPlaylist === 'fav'}
                      className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-medium transition ${
                        selectedPlaylist === 'fav' ? 'bg-white text-gray-800' : 'bg-white/10 hover:bg-white/20'
                      }`}
                    >
                      ★ {music.tracks.filter((tr) => tr.favorite).length}
                    </button>
                    <button
                      type="button"
                      onClick={() => setShuffle(!engine.shuffle)}
                      aria-pressed={engine.shuffle}
                      title={t.shufflePlaylist}
                      className={`ml-auto shrink-0 rounded-full p-2 transition ${
                        engine.shuffle ? 'bg-emerald-300/80 text-gray-900' : 'bg-white/10 hover:bg-white/20'
                      }`}
                    >
                      <Shuffle size={13} />
                    </button>
                  </div>

                  <div className="scroll-slim mt-1 max-h-56 space-y-0.5 overflow-y-auto pr-1">
                    {playlistTracks.length === 0 ? (
                      <p className="px-2 py-3 text-sm text-white/60">{t.noTracks}</p>
                    ) : (
                      playlistTracks.map((track) => {
                        const isActive =
                          engine.mode === 'local' && engine.track?.id === track.id
                        return (
                          <div
                            key={track.id}
                            className={`group flex items-center gap-2.5 rounded-xl px-2.5 py-2 transition ${
                              isActive ? 'bg-white/15' : 'hover:bg-white/10'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => handleTrackClick(track)}
                              className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                              title={track.title}
                            >
                              {track.coverUrl ? (
                                <img
                                  src={track.coverUrl}
                                  alt=""
                                  className="h-8 w-8 shrink-0 rounded-md object-cover"
                                />
                              ) : (
                                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-white/10 text-white/70">
                                  <Music2 size={14} />
                                </span>
                              )}
                              <span className="min-w-0 flex-1">
                                <span className="block truncate text-sm font-medium">{track.title}</span>
                                <span className="block truncate text-[11px] text-white/55">
                                  {[track.artist, track.playlist, formatDuration(track.durationSec)]
                                    .filter(Boolean)
                                    .join(' · ')}
                                </span>
                              </span>
                              {isActive && engine.playing ? (
                                <span className="flex shrink-0 items-end gap-0.5" aria-label={t.nowPlaying}>
                                  <span className="h-2.5 w-0.5 animate-pulse bg-emerald-300" />
                                  <span className="h-4 w-0.5 animate-pulse bg-emerald-300 [animation-delay:150ms]" />
                                  <span className="h-3 w-0.5 animate-pulse bg-emerald-300 [animation-delay:300ms]" />
                                </span>
                              ) : null}
                            </button>
                            <button
                              type="button"
                              onClick={() => void music.toggleFavorite(track.id, !track.favorite)}
                              aria-label={track.favorite ? t.unfavoritePhoto : t.favoritePhoto}
                              className="shrink-0 rounded p-1 transition hover:bg-white/15"
                            >
                              <Star
                                size={14}
                                className={track.favorite ? 'fill-amber-300 text-amber-300' : 'text-white/60'}
                              />
                            </button>
                            <button
                              type="button"
                              onClick={() => void music.remove(track.id)}
                              aria-label={t.deletePhoto}
                              title={t.deletePhoto}
                              className="shrink-0 rounded p-1 text-white/60 opacity-0 transition group-hover:opacity-100 hover:bg-red-500/30 hover:text-white"
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        )
                      })
                    )}
                  </div>
                </>
              ) : null}
            </div>
          ) : (
            <div className="mt-3">
              <div className="flex items-center gap-2 rounded-full bg-white/10 px-3 py-2">
                <SquarePlay size={14} className="shrink-0 text-white/60" />
                <input
                  value={ytInput}
                  onChange={(e) => setYtInput(e.target.value)}
                  placeholder={t.ytPlaceholder}
                  className="w-full bg-transparent text-sm text-white outline-none placeholder:text-white/50"
                  aria-label={t.ytPlaceholder}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      document.getElementById('yt-add-btn')?.click()
                    }
                  }}
                />
                <button
                  id="yt-add-btn"
                  type="button"
                  disabled={ytBusy || !ytInput.trim()}
                  onClick={() => {
                    const newId = parsePlaylistId(ytInput) ?? 'new'
                    setYtBusyId(newId)
                    setYtError(null)
                    void yt
                      .addPlaylistByInput(ytInput)
                      .then(async (saved) => {
                        setYtInput('')
                        setYtSelectedId(saved.id)
                        setYtIndex(0)
                        setYtPlaying(false)
                        if (yt.apiKey) {
                          await yt.loadTracks(saved.id).catch((err) => {
                            setYtError(ytErrorText(err))
                          })
                        }
                      })
                      .catch((err) => setYtError(ytErrorText(err)))
                      .finally(() =>
                        setYtBusyId((cur) => (cur === newId ? null : cur)),
                      )
                  }}
                  className="flex shrink-0 items-center gap-1 rounded-full bg-white px-2.5 py-1 text-xs font-semibold text-gray-800 transition hover:bg-gray-100 disabled:opacity-50"
                >
                  {ytAddBusy ? (
                    <Loader2 size={12} className="animate-spin" />
                  ) : (
                    <Plus size={12} />
                  )}{' '}
                  {t.ytAdd}
                </button>
              </div>

              <button
                type="button"
                onClick={() => setShowYtKey((v) => !v)}
                aria-expanded={showYtKey}
                className="mt-2.5 flex w-full items-center justify-between rounded-xl bg-white/5 px-3 py-2 text-xs font-medium text-white/80 transition hover:bg-white/10"
              >
                <span>{t.ytApiKeyLabel}{yt.apiKey ? ' ••••••••' : ''}</span>
                {showYtKey ? <ChevronDown size={13} /> : <ChevronUp size={13} />}
              </button>
              {showYtKey ? (
              <div className="mt-2 rounded-xl bg-white/5 px-3 py-2.5">
                <div className="flex items-center gap-2">
                  <input
                    type="password"
                    value={ytKeyDraft}
                    onChange={(e) => setYtKeyDraft(e.target.value)}
                    placeholder={yt.apiKey ? '••••••••' : 'AIza…'}
                    className="min-w-0 flex-1 rounded-full bg-white/10 px-3 py-1.5 text-xs text-white outline-none placeholder:text-white/40"
                    aria-label={t.ytApiKeyLabel}
                    autoComplete="off"
                  />
                  <button
                    type="button"
                    disabled={!ytKeyDraft.trim()}
                    onClick={() => {
                      void yt.setApiKey(ytKeyDraft).then(() => {
                        setYtKeyDraft('')
                        setYtError(null)
                        setShowYtKey(false)
                      })
                    }}
                    className="shrink-0 rounded-full bg-white/15 px-2.5 py-1.5 text-xs font-semibold transition hover:bg-white/25 disabled:opacity-50"
                  >
                    {t.ytSaveKey}
                  </button>
                </div>
                <p className="mt-1.5 text-[11px] leading-relaxed text-white/45">{t.ytApiKeyHint}</p>
              </div>
              ) : null}

              {ytError ? <p className="mt-2 text-xs text-red-300">{ytError}</p> : null}

              {yt.playlists.length === 0 ? (
                <p className="mt-3 px-2 py-3 text-sm text-white/60">{t.ytEmpty}</p>
              ) : (
                <>
                  <div className="scroll-slim mt-3 max-h-28 space-y-0.5 overflow-y-auto pr-1">
                    {yt.playlists.map((playlist) => {
                      const active = playlist.id === ytSelectedId
                      return (
                        <div
                          key={playlist.id}
                          className={`group flex items-center gap-2 rounded-xl px-2.5 py-2 transition ${
                            active ? 'bg-white/15' : 'hover:bg-white/10'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setYtSelectedId(playlist.id)
                              setYtIndex(0)
                              setYtPlaying(false)
                            }}
                            className="min-w-0 flex-1 text-left"
                            title={playlist.title}
                          >
                            <span className="block truncate text-sm font-medium">{playlist.title}</span>
                            <span className="block text-[11px] text-white/55">
                              {playlist.itemCount > 0
                                ? `${playlist.itemCount}`
                                : playlist.tracks?.length ?? ''}
                            </span>
                          </button>
                          <button
                            type="button"
                            disabled={ytBusy}
                            aria-label={t.rescanFolder}
                            title={t.rescanFolder}
                            onClick={() => {
                              setYtBusyId(playlist.id)
                              setYtError(null)
                              void yt
                                .loadTracks(playlist.id)
                                .catch((err) => setYtError(ytErrorText(err)))
                                .finally(() =>
                                  setYtBusyId((cur) => (cur === playlist.id ? null : cur)),
                                )
                            }}
                            className="shrink-0 rounded-full p-1.5 text-white/70 transition hover:bg-white/15 hover:text-white disabled:opacity-50"
                          >
                            {ytBusyId === playlist.id ? (
                              <Loader2 size={13} className="animate-spin" />
                            ) : (
                              <RefreshCw size={13} />
                            )}
                          </button>
                          <a
                            href={watchUrl(playlist.id)}
                            target="_blank"
                            rel="noreferrer"
                            aria-label={t.ytOpenYouTube}
                            title={t.ytOpenYouTube}
                            className="shrink-0 rounded-full p-1.5 text-white/70 transition hover:bg-white/15 hover:text-white"
                          >
                            <ExternalLink size={13} />
                          </a>
                          <button
                            type="button"
                            aria-label={t.delete}
                            title={t.delete}
                            onClick={() => void yt.removePlaylist(playlist.id)}
                            className="shrink-0 rounded-full p-1.5 text-white/60 opacity-0 transition group-hover:opacity-100 hover:bg-red-500/30 hover:text-white"
                          >
                            <X size={13} />
                          </button>
                        </div>
                      )
                    })}
                  </div>

                  {ytSelected ? (
                    <div className="mt-3">
                      <div className="mb-2 flex items-center justify-between">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            aria-label={t.ytPrevious}
                            title={t.ytPrevious}
                            disabled={
                              !ytSelected.tracks ||
                              ytSelected.tracks.findLastIndex(
                                (tr, i) => i < ytIndex && tr.embeddable,
                              ) < 0
                            }
                            onClick={() => {
                              const tracks = ytSelected.tracks
                              if (!tracks) return
                              const prev = tracks.findLastIndex(
                                (tr, i) => i < ytIndex && tr.embeddable,
                              )
                              if (prev >= 0) playYt(ytSelected.id, prev)
                            }}
                            className="rounded-full bg-white/10 p-2 text-white/80 transition hover:bg-white/20 disabled:opacity-40"
                          >
                            <SkipBack size={14} />
                          </button>
                          <button
                            type="button"
                            aria-label={t.ytNext}
                            title={t.ytNext}
                            disabled={
                              !ytSelected.tracks ||
                              (ytShuffle
                                ? ytSelected.tracks.filter((tr) => tr.embeddable).length < 2
                                : !ytSelected.tracks.some(
                                    (tr, i) => i > ytIndex && tr.embeddable,
                                  ))
                            }
                            onClick={() => {
                              const tracks = ytSelected.tracks
                              if (!tracks) return
                              const next = nextYtIndex(tracks, ytIndex)
                              if (next >= 0) playYt(ytSelected.id, next)
                            }}
                            className="rounded-full bg-white/10 p-2 text-white/80 transition hover:bg-white/20 disabled:opacity-40"
                          >
                            <SkipForward size={14} />
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            const next = !ytShuffle
                            setYtShuffle(next)
                            void sendToOffscreen({ type: 'ytSetShuffle', shuffle: next }).catch(
                              () => {},
                            )
                          }}
                          aria-pressed={ytShuffle}
                          title={t.shufflePlaylist}
                          className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                            ytShuffle
                              ? 'bg-emerald-300 text-gray-900'
                              : 'bg-white/10 text-white/80 hover:bg-white/20'
                          }`}
                        >
                          <Shuffle size={13} /> {t.shufflePlaylist}
                        </button>
                      </div>
                      {ytPlaying ? (
                        ytInline ? (
                          <>
                            <iframe
                              ref={ytInlineRef}
                              onLoad={(e) => {
                                const w = e.currentTarget.contentWindow
                                w?.postMessage(JSON.stringify({ event: 'listening' }), '*')
                                window.setTimeout(() => {
                                  w?.postMessage(
                                    JSON.stringify({ event: 'command', func: 'playVideo', args: [] }),
                                    '*',
                                  )
                                }, 500)
                              }}
                              key={`${ytSelected.id}-${ytIndex}`}
                              src={
                                ytSelected.tracks && ytSelected.tracks.length > 0
                                  ? embedVideoUrl(
                                      ytSelected.tracks[ytIndex]?.videoId ??
                                        ytSelected.tracks[0].videoId,
                                      window.location.origin,
                                    )
                                  : embedPlaylistUrl(
                                      ytSelected.id,
                                      ytIndex,
                                      true,
                                      window.location.origin,
                                    )
                              }
                              referrerPolicy="strict-origin-when-cross-origin"
                              title={ytSelected.title}
                              className="aspect-video w-full rounded-xl bg-black"
                              allow="autoplay; encrypted-media; picture-in-picture"
                              allowFullScreen
                            />
                            <p className="mt-1.5 text-[11px] text-white/45">{t.ytEmbedNote}</p>
                          </>
                        ) : (
                        <>
                          <div className="flex items-center gap-2.5 rounded-xl bg-white/5 px-2.5 py-2">
                            {ytSelected.tracks?.[ytIndex] ? (
                              <img
                                src={`https://i.ytimg.com/vi/${ytSelected.tracks[ytIndex].videoId}/mqdefault.jpg`}
                                alt=""
                                className="h-9 w-16 shrink-0 rounded-md object-cover"
                              />
                            ) : null}
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-sm font-medium">
                                {ytSelected.tracks?.[ytIndex]?.title ?? ytSelected.title}
                              </span>
                              <span className="block truncate text-[11px] text-white/55">
                                {ytSelected.tracks?.[ytIndex]?.channelTitle ?? ''}
                              </span>
                            </span>
                            <button
                              type="button"
                              onClick={() => void stopYt()}
                              aria-label={t.stop}
                              title={t.stop}
                              className="shrink-0 rounded-full p-2 text-white/80 transition hover:bg-red-500/30 hover:text-white"
                            >
                              <Square size={13} />
                            </button>
                          </div>
                          <p className="mt-1.5 text-[11px] text-white/45">{t.ytEmbedNote}</p>
                        </>
                        )
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            let start = ytIndex
                            if (ytShuffle && ytSelected.tracks && ytSelected.tracks.length > 0) {
                              const picked = nextYtIndex(ytSelected.tracks, -1)
                              if (picked >= 0) start = picked
                            }
                            playYt(ytSelected.id, start)
                          }}
                          disabled={ytBusy}
                          className="flex w-full items-center justify-center gap-2 rounded-full bg-white py-2 text-sm font-semibold text-gray-800 transition hover:bg-gray-100 disabled:opacity-60"
                        >
                          <Play size={15} /> {ytSelected.title}
                        </button>
                      )}

                      {ytSelected.tracks ? (
                        <div className="scroll-slim mt-2 max-h-48 space-y-0.5 overflow-y-auto pr-1">
                          {ytSelected.tracks.map((track, i) => (
                            <button
                              key={`${track.videoId}-${track.position}`}
                              type="button"
                              onClick={() => {
                                if (track.embeddable) {
                                  playYt(ytSelected.id, i)
                                } else {
                                  window.open(
                                    watchUrl(ytSelected.id, track.videoId),
                                    '_blank',
                                    'noopener',
                                  )
                                }
                              }}
                              className={`flex w-full items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-left transition ${
                                ytPlaying && ytIndex === i ? 'bg-white/15' : 'hover:bg-white/10'
                              }`}
                              title={track.title}
                            >
                              <img
                                src={`https://i.ytimg.com/vi/${track.videoId}/mqdefault.jpg`}
                                alt=""
                                className="h-9 w-16 shrink-0 rounded-md object-cover"
                                loading="lazy"
                              />
                              <span className="min-w-0 flex-1">
                                <span
                                  className={`block truncate text-sm font-medium ${
                                    track.embeddable ? '' : 'text-white/50'
                                  }`}
                                >
                                  {track.title}
                                </span>
                                <span className="block truncate text-[11px] text-white/55">
                                  {[
                                    track.channelTitle,
                                    formatDuration(track.durationSec),
                                    track.embeddable ? null : t.ytUnavailable,
                                  ]
                                    .filter(Boolean)
                                    .join(' · ')}
                                </span>
                              </span>
                              {track.embeddable ? (
                                <Play size={14} className="shrink-0 text-white/50" />
                              ) : (
                                <ExternalLink size={14} className="shrink-0 text-white/50" />
                              )}
                            </button>
                          ))}
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={ytBusy}
                          onClick={() => {
                            setYtBusyId(ytSelected.id)
                            setYtError(null)
                            void yt
                              .loadTracks(ytSelected.id)
                              .catch((err) => setYtError(ytErrorText(err)))
                              .finally(() =>
                                setYtBusyId((cur) =>
                                  cur === ytSelected.id ? null : cur,
                                ),
                              )
                          }}
                          className="mt-2 flex w-full items-center justify-center gap-2 rounded-full bg-white/10 py-2 text-sm font-medium transition hover:bg-white/20 disabled:opacity-50"
                        >
                          {ytBusyId === ytSelected.id ? (
                            <Loader2 size={14} className="animate-spin" />
                          ) : (
                            <RefreshCw size={14} />
                          )}{' '}
                          {t.rescanFolder}
                        </button>
                      )}
                    </div>
                  ) : null}
                </>
              )}
            </div>
          )}

          <div className="mt-3 border-t border-white/10 pt-3">
            <button
              type="button"
              onClick={() => setShowEQ((v) => !v)}
              aria-expanded={showEQ}
              className="flex w-full items-center justify-between text-sm font-medium text-white/90"
            >
              <span className="flex items-center gap-2">
                <SlidersHorizontal size={15} />
                {t.eqTitle}
                <span className="rounded-full bg-white/10 px-2 py-0.5 text-[11px] font-semibold text-white/80">
                  {currentPresetName}
                </span>
              </span>
              {showEQ ? <ChevronDown size={15} /> : <ChevronUp size={15} />}
            </button>

            {showEQ ? (
              <div className={eqDisabled ? 'pointer-events-none opacity-40' : ''}>
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {EQ_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => setEQPreset(preset.id)}
                      aria-pressed={engine.eq.presetId === preset.id}
                      className={`rounded-full px-3 py-1.5 text-xs font-medium transition ${
                        engine.eq.presetId === preset.id
                          ? 'bg-white text-gray-800'
                          : 'bg-white/10 hover:bg-white/20'
                      }`}
                    >
                      {preset.name}
                    </button>
                  ))}
                </div>
                <div className="mt-3 space-y-2">
                  {EQ_BANDS.map((band, i) => (
                    <label key={band.freq} className="flex items-center gap-2.5">
                      <span className="w-12 shrink-0 text-xs text-white/60 tabular-nums">
                        {bandLabel(band.freq)}
                      </span>
                      <input
                        type="range"
                        min={-9}
                        max={9}
                        step={0.5}
                        value={engine.eq.bands[i] ?? 0}
                        onChange={(e) => setEQBand(i, Number(e.target.value))}
                        className="w-full accent-emerald-300"
                        aria-label={bandLabel(band.freq)}
                      />
                      <span className="w-11 shrink-0 text-right text-xs text-white/70 tabular-nums">
                        {engine.eq.bands[i] > 0 ? '+' : ''}
                        {engine.eq.bands[i]}dB
                      </span>
                    </label>
                  ))}
                </div>
                {eqDisabled ? (
                  <p className="mt-2 text-[11px] text-white/50">{t.eqRadioNote}</p>
                ) : null}
              </div>
            ) : null}
          </div>

          {(engine.mode === 'local' || ytPlaying) &&
          (ytTransport ? ytPos.dur : engine.durationSec) ? (
            <div className="mt-3">
              <input
                type="range"
                min={0}
                max={Math.floor(ytTransport ? (ytPos.dur ?? 0) : (engine.durationSec ?? 0))}
                step={1}
                value={Math.floor(ytTransport ? ytPos.sec : engine.positionSec)}
                onChange={(e) => {
                  const sec = Number(e.target.value)
                  if (ytTransport) {
                    setYtPos((p) => ({ ...p, sec }))
                    if (ytInline) {
                      ytInlineRef.current?.contentWindow?.postMessage(
                        JSON.stringify({ event: 'command', func: 'seekTo', args: [sec, true] }),
                        '*',
                      )
                    } else {
                      void sendToOffscreen({ type: 'ytSeek', sec }).catch(() => {})
                    }
                  } else {
                    seekLocal(sec)
                  }
                }}
                className="w-full"
                aria-label={t.nowPlaying}
              />
              <div className="mt-0.5 flex justify-between text-[11px] text-white/55 tabular-nums">
                <span>{formatDuration(ytTransport ? ytPos.sec : engine.positionSec)}</span>
                <span>
                  {formatDuration(ytTransport ? ytPos.dur : engine.durationSec)}
                </span>
              </div>
            </div>
          ) : null}

          <div className="mt-3 flex items-center gap-2 border-t border-white/10 pt-3">
            {ytTransport ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    if (ytPlaying) {
                      void stopYt()
                    } else if (ytSelected) {
                      let start = ytIndex
                      if (ytShuffle && ytSelected.tracks && ytSelected.tracks.length > 0) {
                        const picked = nextYtIndex(ytSelected.tracks, -1)
                        if (picked >= 0) start = picked
                      }
                      void playYt(ytSelected.id, start)
                    }
                  }}
                  disabled={!ytPlaying && !ytSelected}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-gray-800 shadow transition hover:bg-gray-100 disabled:opacity-50"
                  aria-label={ytPlaying ? t.stop : t.play}
                  title={ytPlaying ? t.stop : t.play}
                >
                  {ytPlaying ? <Square size={15} /> : <Play size={16} className="ml-0.5" />}
                </button>
                <Volume2 size={16} className="shrink-0 text-white/40" />
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.01}
                  value={engine.volume}
                  disabled
                  className="w-full opacity-40"
                  aria-label={t.volume}
                />
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => void togglePlayback()}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-gray-800 shadow transition hover:bg-gray-100"
                  aria-label={engine.playing ? t.pause : t.play}
                >
                  {engine.loading ? (
                    <Loader2 size={16} className="animate-spin" />
                  ) : engine.playing ? (
                    <Pause size={16} />
                  ) : (
                    <Play size={16} className="ml-0.5" />
                  )}
                </button>
                <Volume2 size={16} className="shrink-0 text-white/70" />
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.01}
                  value={engine.volume}
                  onChange={(e) => setVolume(Number(e.target.value))}
                  className="w-full"
                  aria-label={t.volume}
                />
              </>
            )}
          </div>
        </section>
      ) : null}

      {engine.mode ? (
        <div className="glass-panel flex max-w-[calc(100vw-2.5rem)] items-center gap-2.5 rounded-full py-2 pr-2 pl-3 shadow-lg">
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            className="flex min-w-0 items-center gap-2.5"
            title={t.musicTitle}
          >
            <Disc3
              size={20}
              className={`shrink-0 text-white/85 ${engine.playing ? 'animate-[spin_5s_linear_infinite]' : ''}`}
            />
            <span className="max-w-44 truncate text-sm font-medium">{nowPlayingTitle}</span>
          </button>
          <button
            type="button"
            onClick={() => void togglePlayback()}
            aria-label={engine.playing ? t.pause : t.play}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white text-gray-800 transition hover:bg-gray-100"
          >
            {engine.loading ? (
              <Loader2 size={14} className="animate-spin" />
            ) : engine.playing ? (
              <Pause size={14} />
            ) : (
              <Play size={14} className="ml-0.5" />
            )}
          </button>
          {engine.mode === 'radio' || engine.mode === 'local' ? (
            <button
              type="button"
              onClick={() =>
                engine.mode === 'local' ? playNextLocal() : playNextRadioStation()
              }
              aria-label={t.nextStation}
              className="shrink-0 rounded-full p-1.5 text-white/80 transition hover:bg-white/15 hover:text-white"
            >
              <SkipForward size={15} />
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => stopAll()}
            aria-label={t.stop}
            className="shrink-0 rounded-full p-1.5 text-white/80 transition hover:bg-white/15 hover:text-white"
          >
            <X size={15} />
          </button>
        </div>
      ) : ytPlaying && !open ? (
        <div className="glass-panel flex max-w-[calc(100vw-2.5rem)] items-center gap-2.5 rounded-full py-2 pr-2 pl-3 shadow-lg">
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="flex min-w-0 items-center gap-2.5"
            title={t.musicTitle}
          >
            {ytSelected?.tracks?.[ytIndex] ? (
              <img
                src={`https://i.ytimg.com/vi/${ytSelected.tracks[ytIndex].videoId}/mqdefault.jpg`}
                alt=""
                className="h-8 w-8 shrink-0 rounded-full object-cover"
              />
            ) : (
              <Disc3 size={20} className="shrink-0 animate-[spin_5s_linear_infinite] text-white/85" />
            )}
            <span className="max-w-44 truncate text-sm font-medium">
              {ytSelected?.tracks?.[ytIndex]
                ? `${ytSelected.tracks[ytIndex].channelTitle ? `${ytSelected.tracks[ytIndex].channelTitle} - ` : ''}${ytSelected.tracks[ytIndex].title}`
                : (ytSelected?.title ?? '')}
            </span>
          </button>
          <button
            type="button"
            onClick={() => {
              setYtPlaying(false)
              void sendToOffscreen({ type: 'ytPause' }).catch(() => {})
            }}
            aria-label={t.pause}
            title={t.pause}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white text-gray-800 transition hover:bg-gray-100"
          >
            <Pause size={14} />
          </button>
          <button
            type="button"
            onClick={() => {
              const tracks = ytSelected?.tracks
              if (!tracks || !ytSelected) return
              const next = nextYtIndex(tracks, ytIndex)
              if (next >= 0) void playYt(ytSelected.id, next)
            }}
            aria-label={t.ytNext}
            title={t.ytNext}
            className="shrink-0 rounded-full p-1.5 text-white/80 transition hover:bg-white/15 hover:text-white"
          >
            <SkipForward size={15} />
          </button>
          <button
            type="button"
            onClick={() => void stopYt()}
            aria-label={t.stop}
            title={t.stop}
            className="shrink-0 rounded-full p-1.5 text-white/80 transition hover:bg-white/15 hover:text-white"
          >
            <X size={15} />
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-label={t.musicTitle}
          aria-expanded={open}
          title={t.musicTitle}
          className="glass-panel flex items-center gap-2.5 rounded-full py-2.5 pr-4 pl-4 text-white/95 shadow-lg ring-1 ring-white/25 transition hover:text-white hover:ring-white/45"
        >
          <Music2 size={20} />
          <span className="text-sm font-semibold">{t.musicTitle}</span>
          {open ? (
            <ChevronDown size={16} className="opacity-70" />
          ) : (
            <ChevronUp size={16} className="opacity-70" />
          )}
        </button>
      )}
    </div>
  )
}
