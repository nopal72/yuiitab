import { useEffect, useState } from 'react'
import {
  ChevronDown,
  ChevronUp,
  CloudRain,
  Coffee,
  Disc3,
  Loader2,
  Music2,
  Pause,
  Play,
  Search,
  SkipForward,
  Trees,
  Volume2,
  Waves,
  X,
} from 'lucide-react'
import {
  playNextRadioStation,
  playStation,
  setNoiseLevel,
  setPlaylist,
  setVolume,
  startNoise,
  stopAll,
  togglePlayback,
  useAudioEngineState,
  type NoiseLayer,
} from '../lib/audioEngine'
import { fetchRadioStations, type RadioStation } from '../lib/radioStations'
import { useLanguage } from '../lib/i18n'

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

export default function AudioPlayer() {
  const { t } = useLanguage()
  const engine = useAudioEngineState()
  const [open, setOpen] = useState(false)
  const [tab, setTab] = useState<'radio' | 'noise'>('radio')
  const [stations, setStations] = useState<RadioStation[]>([])
  const [stationsLoading, setStationsLoading] = useState(true)
  const [search, setSearch] = useState('')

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

  const filteredStations = stations.filter((s) => {
    const q = search.trim().toLowerCase()
    if (!q) return true
    return `${s.name} ${s.country} ${s.tags}`.toLowerCase().includes(q)
  })

  const noiseLabels: Record<NoiseLayer, string> = {
    rain: t.noiseRain,
    ocean: t.noiseOcean,
    forest: t.noiseForest,
    cafe: t.noiseCafe,
  }
  const nowPlayingTitle =
    engine.mode === 'radio'
      ? (engine.station?.name ?? 'Radio')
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

  return (
    <div className="relative z-20 flex flex-col items-start gap-3">
      {open ? (
        <section className="glass-panel absolute bottom-full left-0 z-30 mb-3 w-[340px] max-w-[calc(100vw-2.5rem)] rounded-2xl p-4 shadow-2xl">
          <header className="flex items-center justify-between">
            <div className="flex rounded-full bg-white/10 p-1">
              <button
                type="button"
                onClick={() => setTab('radio')}
                aria-pressed={tab === 'radio'}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                  tab === 'radio' ? 'bg-white text-gray-800' : 'text-white/75 hover:text-white'
                }`}
              >
                {t.radioTab}
              </button>
              <button
                type="button"
                onClick={() => setTab('noise')}
                aria-pressed={tab === 'noise'}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                  tab === 'noise' ? 'bg-white text-gray-800' : 'text-white/75 hover:text-white'
                }`}
              >
                {t.natureTab}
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
                  aria-label="Cari stasiun"
                />
              </div>
              <div className="mt-2 max-h-64 space-y-0.5 overflow-y-auto pr-1">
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
          ) : (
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
              <p className="mt-3 text-xs leading-relaxed text-white/55">
                {t.noiseHint}
              </p>
            </>
          )}

          <div className="mt-3 flex items-center gap-2 border-t border-white/10 pt-3">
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
              className="w-full accent-emerald-300"
              aria-label={t.volume}
            />
          </div>
        </section>
      ) : null}

      {engine.mode ? (
        <div className="glass-panel flex max-w-[calc(100vw-2.5rem)] items-center gap-2.5 rounded-full py-2 pr-2 pl-3 shadow-lg">
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            className="flex min-w-0 items-center gap-2.5"
            title="Buka panel audio"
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
          {engine.mode === 'radio' ? (
            <button
              type="button"
              onClick={() => playNextRadioStation()}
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
