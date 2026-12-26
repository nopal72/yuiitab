import { useEffect, useRef, useState, type CSSProperties } from 'react'
import {
  CalendarDays,
  AtSign,
  Check,
  ChevronDown,
  Cloud,
  CloudDrizzle,
  CloudFog,
  CloudLightning,
  CloudRain,
  CloudSnow,
  CloudSun,
  ImagePlus,
  Languages,
  LogIn,
  LogOut,
  Search,
  Settings as SettingsIcon,
  Star,
  Sun,
  Download,
  Trash2,
  Upload,
} from 'lucide-react'
import browser from 'webextension-polyfill'
import { themes, type ThemeId } from '../data/themes'
import { pausePlayback, resumeOrStartDefault } from '../lib/audioEngine'
import { formatFocusDuration, useFocusTimer } from '../lib/useFocusTimer'
import { useCustomPhotos } from '../lib/useCustomPhotos'
import { selectBackgroundPhoto } from '../lib/useBackground'
import { useWeather, weatherIconKind } from '../lib/useWeather'
import type { LayoutId } from '../lib/useSettings'
import { LOCALES, fmt, useLanguage, type LocaleId } from '../lib/i18n'
import {
  applyBackup,
  buildBackup,
  clearLocalData,
  downloadBackup,
  parseBackupFile,
  type BackupData,
} from '../lib/backup'

const LAYOUT_OPTIONS: Array<{ id: LayoutId; nameKey: 'layoutClassic' | 'layoutFocus' | 'layoutDashboard' | 'layoutPoster'; descKey: 'layoutClassicDesc' | 'layoutFocusDesc' | 'layoutDashboardDesc' | 'layoutPosterDesc' }> = [
  { id: 'klasik', nameKey: 'layoutClassic', descKey: 'layoutClassicDesc' },
  { id: 'fokus', nameKey: 'layoutFocus', descKey: 'layoutFocusDesc' },
  { id: 'dashboard', nameKey: 'layoutDashboard', descKey: 'layoutDashboardDesc' },
  { id: 'poster', nameKey: 'layoutPoster', descKey: 'layoutPosterDesc' },
]

function LayoutPreview({ layout }: { layout: LayoutId }) {
  const zones: Record<LayoutId, Array<{ className: string; style: CSSProperties }>> = {
    klasik: [
      { className: 'bg-sky-300/60', style: { left: 4, top: 4, bottom: 4, width: '12%' } },
      { className: 'bg-rose-300/60', style: { right: 4, top: 4, width: '34%', height: '18%' } },
      { className: 'bg-emerald-300/70', style: { left: '50%', top: '46%', width: '42%', height: '36%', transform: 'translate(-50%,-50%)' } },
      { className: 'bg-amber-300/60', style: { right: 4, bottom: 4, width: '32%', height: '36%' } },
    ],
    fokus: [
      { className: 'bg-sky-300/60', style: { left: 4, top: 4, bottom: 4, width: '8%' } },
      { className: 'bg-rose-300/60', style: { right: 4, top: 4, width: '30%', height: '16%' } },
      { className: 'bg-emerald-300/70', style: { left: '54%', top: '48%', width: '58%', height: '48%', transform: 'translate(-50%,-50%)' } },
      { className: 'bg-amber-300/60', style: { right: 4, bottom: 4, width: '26%', height: '24%' } },
    ],
    dashboard: [
      { className: 'bg-sky-300/60', style: { left: 4, top: 4, bottom: 4, width: '12%' } },
      { className: 'bg-rose-300/60', style: { right: 4, top: 4, width: '34%', height: '18%' } },
      { className: 'bg-emerald-300/70', style: { left: '42%', top: '26%', width: '36%', height: '28%', transform: 'translateX(-50%)' } },
      { className: 'bg-amber-300/60', style: { right: 4, top: '22%', bottom: 4, width: '34%' } },
    ],
    poster: [
      { className: 'bg-sky-300/60', style: { left: 4, top: 4, width: '12%', height: '30%' } },
      { className: 'bg-rose-300/60', style: { right: 4, top: 4, width: '34%', height: '18%' } },
      { className: 'bg-emerald-300/70', style: { left: 4, bottom: 4, width: '56%', height: '42%' } },
      { className: 'bg-amber-300/60', style: { right: 4, bottom: 4, width: '30%', height: '36%' } },
    ],
  }
  return (
    <span className="relative block h-12 w-full overflow-hidden rounded-lg bg-white/5 ring-1 ring-white/10">
      {zones[layout].map((zone, i) => (
        <span key={i} className={`absolute rounded-[3px] ${zone.className}`} style={zone.style} />
      ))}
    </span>
  )
}

interface TopRightBarProps {
  userEmail: string | null
  userPhotoUrl: string | null
  authBusy: boolean
  authError: string | null
  onSignIn: () => void
  onSignOut: () => void
  showSearch: boolean
  onToggleSearch: (value: boolean) => void
  theme: ThemeId
  onThemeChange: (theme: ThemeId) => void
  layout: LayoutId
  onLayoutChange: (layout: LayoutId) => void
  language: LocaleId
  onLanguageChange: (language: LocaleId) => void
  syncTasksPins: boolean
  onSyncTasksPinsChange: (value: boolean) => void
  syncCalendar: boolean
  onSyncCalendarChange: (value: boolean) => void
  agendaLabel: string
  onOpenCalendar: () => void
}

/** Dropdown bahasa kustom bergaya panel kaca yang sama dengan panel lain. */
function LanguageSelect({
  value,
  onChange,
  label,
}: {
  value: LocaleId
  onChange: (language: LocaleId) => void
  label: string
}) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const current = LOCALES.find((l) => l.id === value) ?? LOCALES[0]

  useEffect(() => {
    if (!open) return
    function onPointerDown(event: PointerEvent) {
      if (ref.current && !ref.current.contains(event.target as Node)) setOpen(false)
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={label}
        className="flex max-w-[170px] items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 text-sm text-white transition hover:bg-white/20"
      >
        <span className="truncate">{current.label}</span>
        <ChevronDown
          size={14}
          className={`shrink-0 transition-transform ${open ? 'rotate-180' : ''}`}
        />
      </button>
      {open ? (
        <ul
          role="listbox"
          aria-label={label}
          className="scroll-slim absolute top-full right-0 z-40 mt-1.5 max-h-52 w-44 overflow-y-auto rounded-xl border border-white/12 bg-neutral-900 p-1 shadow-2xl"
        >
          {LOCALES.map((l) => {
            const selected = l.id === value
            return (
              <li key={l.id}>
                <button
                  type="button"
                  role="option"
                  aria-selected={selected}
                  onClick={() => {
                    void onChange(l.id)
                    setOpen(false)
                  }}
                  className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-sm transition hover:bg-white/15 ${
                    selected ? 'bg-white/15 font-semibold' : ''
                  }`}
                >
                  <span>{l.label}</span>
                  {selected ? <Check size={14} className="shrink-0" /> : null}
                </button>
              </li>
            )
          })}
        </ul>
      ) : null}
    </div>
  )
}

function WeatherIcon({ code }: { code: number | null }) {
  const kind = weatherIconKind(code)
  const props = { size: 21, strokeWidth: 1.8 }
  switch (kind) {
    case 'sun':
      return <Sun {...props} />
    case 'cloud-sun':
      return <CloudSun {...props} />
    case 'cloud-fog':
      return <CloudFog {...props} />
    case 'cloud-drizzle':
      return <CloudDrizzle {...props} />
    case 'cloud-rain':
      return <CloudRain {...props} />
    case 'cloud-snow':
      return <CloudSnow {...props} />
    case 'cloud-lightning':
      return <CloudLightning {...props} />
    default:
      return <Cloud {...props} />
  }
}

export default function TopRightBar({
  userEmail,
  userPhotoUrl,
  authBusy,
  authError,
  onSignIn,
  onSignOut,
  showSearch,
  onToggleSearch,
  theme,
  onThemeChange,
  layout,
  onLayoutChange,
  language,
  onLanguageChange,
  syncTasksPins,
  onSyncTasksPinsChange,
  syncCalendar,
  onSyncCalendarChange,
  agendaLabel,
  onOpenCalendar,
}: TopRightBarProps) {
  const { t: tr } = useLanguage()
  const [avatarFailed, setAvatarFailed] = useState(false)
  const focusTimer = useFocusTimer()
  const weather = useWeather()
  const custom = useCustomPhotos()
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)
  const backupInputRef = useRef<HTMLInputElement>(null)
  const [pendingBackup, setPendingBackup] = useState<BackupData | null>(null)
  const [backupError, setBackupError] = useState<string | null>(null)
  const [confirmReplace, setConfirmReplace] = useState(false)
  const [confirmClear, setConfirmClear] = useState(false)
  const [storageLabel, setStorageLabel] = useState<string | null>(null)

  useEffect(() => {
    if (!settingsOpen) return
    let cancelled = false
    navigator.storage
      .estimate()
      .then((est) => {
        if (cancelled) return
        const usage = est.usage ?? 0
        const label =
          usage >= 1024 * 1024
            ? `${(usage / (1024 * 1024)).toFixed(1)} MB`
            : `${Math.max(1, Math.round(usage / 1024))} KB`
        setStorageLabel(label)
      })
      .catch(() => setStorageLabel(null))
    return () => {
      cancelled = true
    }
  }, [settingsOpen])

  useEffect(() => {
    if (!settingsOpen) return
    function onPointerDown(event: PointerEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setSettingsOpen(false)
      }
    }
    document.addEventListener('pointerdown', onPointerDown)
    return () => document.removeEventListener('pointerdown', onPointerDown)
  }, [settingsOpen])

  const focusValue =
    focusTimer.running && focusTimer.elapsedSec < 60
      ? `${focusTimer.elapsedSec}s`
      : formatFocusDuration(focusTimer.elapsedSec)
  const [todayDay] = useState(() => String(new Date().getDate()).padStart(2, '0'))

  return (
    <div ref={containerRef} className="relative z-20 flex flex-col items-end gap-2">
      <div className="flex items-start gap-5 text-white">
        {/* Focused Today */}
        <button
          type="button"
          onClick={() =>
            void (async () => {
              await focusTimer.toggle()
              if (focusTimer.running) {
                await pausePlayback()
              } else {
                await resumeOrStartDefault()
              }
            })()
          }
          title={focusTimer.running ? tr.focusPause : tr.focusStart}
          className="text-shadow-soft flex flex-col items-center gap-0.5"
        >
          <span className="flex items-center gap-1.5">
            <span
              className={`flex h-[20px] w-[20px] items-center justify-center rounded-full border-2 ${
                focusTimer.running
                  ? 'animate-pulse border-emerald-300 bg-emerald-300/30'
                  : 'border-white/85'
              }`}
            />
            <span className="text-2xl leading-none font-medium tabular-nums">{focusValue}</span>
          </span>
          <span className="hidden text-[13px] text-white/75 md:block">{tr.focusToday}</span>
        </button>

        {/* Agenda / No events */}
        <button
          type="button"
          onClick={onOpenCalendar}
          title={agendaLabel}
          aria-label={tr.calendarTitle}
          className="text-shadow-soft flex flex-col items-center gap-0.5 transition hover:text-white"
        >
          <span className="flex items-center gap-1.5">
            <CalendarDays size={21} strokeWidth={1.8} />
            <span className="text-2xl leading-none font-medium tabular-nums">{todayDay}</span>
          </span>
          <span className="hidden max-w-32 truncate text-[13px] text-white/75 md:block">{agendaLabel}</span>
        </button>

        {/* Cuaca */}
        <div
          className="text-shadow-soft flex flex-col items-center gap-0.5"
          title={weather.city ? `Cuaca ${weather.city}` : 'Cuaca'}
        >
          <span className="flex items-center gap-1.5">
            <WeatherIcon code={weather.code} />
            <span className="text-2xl leading-none font-medium tabular-nums">
              {weather.temp !== null ? `${Math.round(weather.temp)}°` : '--°'}
            </span>
          </span>
          <span className="hidden max-w-24 truncate text-[13px] text-white/75 md:block">
            {weather.city ?? (weather.loading ? tr.weatherLoading : tr.weather)}
          </span>
        </div>

        {userEmail ? (
          <button
            type="button"
            onClick={() => setSettingsOpen((v) => !v)}
            title={userEmail}
            aria-label={tr.account}
            className="relative mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-white/20 text-sm font-bold text-white ring-1 ring-white/35 transition hover:ring-white/60"
          >
            {(userEmail[0] ?? '?').toUpperCase()}
            {userPhotoUrl && !avatarFailed ? (
              <img
                src={userPhotoUrl}
                alt=""
                className="absolute inset-0 h-full w-full object-cover"
                onError={() => setAvatarFailed(true)}
              />
            ) : null}
          </button>
        ) : null}

        {/* Settings */}
        <button
          type="button"
          onClick={() => setSettingsOpen((v) => !v)}
          aria-label="Pengaturan"
          aria-expanded={settingsOpen}
          title="Pengaturan"
          className="mt-0.5 rounded-full bg-black/25 p-1.5 text-white/85 backdrop-blur transition hover:bg-black/45"
        >
          <SettingsIcon size={16} />
        </button>
      </div>

      {!userEmail && !settingsOpen ? (
        <button
          type="button"
          onClick={onSignIn}
          disabled={authBusy}
          className="flex items-center gap-2 rounded-full bg-white px-4 py-2 text-sm font-semibold text-gray-800 shadow-lg transition hover:bg-gray-100 disabled:opacity-60"
        >
          <LogIn size={15} />
          {authBusy ? tr.signingInGoogle : tr.signInGoogle}
        </button>
      ) : null}

      {authError && !settingsOpen ? (
        <p className="text-shadow-soft max-w-72 text-right text-xs text-red-200">{authError}</p>
      ) : null}

      {settingsOpen ? (
        <div className="scroll-slim absolute top-full right-0 z-30 mt-2 max-h-[calc(100vh-10rem)] w-[26rem] max-w-[calc(100vw-2.5rem)] overflow-y-auto rounded-2xl border border-white/12 bg-neutral-900 p-4 text-left shadow-2xl">
          <h2 className="text-sm font-semibold">{tr.settings}</h2>

          <div className="mt-3 border-t border-white/10 pt-3">
            <p className="text-xs tracking-wide text-white/60 uppercase">{tr.themeBackground}</p>
            <div className="mt-2 grid grid-cols-3 gap-2">
              {themes.map((t) => {
                const selected = t.id === theme
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => void onThemeChange(t.id)}
                    aria-pressed={selected}
                    title={t.description}
                    className={`overflow-hidden rounded-xl text-left transition ${
                      selected ? 'ring-2 ring-emerald-300' : 'ring-1 ring-white/15 hover:ring-white/35'
                    }`}
                  >
                    <img
                      src={browser.runtime.getURL(`backgrounds/${t.photos[0].file}`)}
                      alt={t.name}
                      className="h-11 w-full object-cover"
                    />
                    <span className="block bg-black/30 px-2.5 py-1.5">
                      <span className="block text-xs font-semibold text-white">{t.name}</span>
                      <span className="block text-[11px] text-white/60">
                        {fmt(tr.photoCount, { count: t.photos.length })}
                      </span>
                    </span>
                  </button>
                )
              })}
              <button
                type="button"
                onClick={() => {
                  if (custom.photos.length === 0) {
                    fileInputRef.current?.click()
                  } else {
                    void onThemeChange('custom')
                  }
                }}
                aria-pressed={theme === 'custom'}
                title="Foto milikmu, tersimpan hanya di perangkat ini"
                className={`overflow-hidden rounded-xl text-left transition ${
                  theme === 'custom' ? 'ring-2 ring-emerald-300' : 'ring-1 ring-white/15 hover:ring-white/35'
                }`}
              >
                {custom.photos[0] ? (
                  <img src={custom.photos[0].thumbUrl} alt="Foto Saya" className="h-11 w-full object-cover" />
                ) : (
                  <span className="flex h-11 w-full items-center justify-center bg-white/10 text-white/70">
                    <ImagePlus size={20} />
                  </span>
                )}
                <span className="block bg-black/30 px-2.5 py-1.5">
                  <span className="block text-xs font-semibold text-white">Foto Saya</span>
                  <span className="block text-[11px] text-white/60">
                    {fmt(tr.photosLocalOnly, { count: custom.photos.length })}
                  </span>
                </span>
              </button>
            </div>
          </div>

          <div className="mt-3 border-t border-white/10 pt-3">
            <p className="text-xs tracking-wide text-white/60 uppercase">{tr.layout}</p>
            <div className="mt-2 grid grid-cols-2 gap-2">
              {LAYOUT_OPTIONS.map((opt) => {
                const selected = opt.id === layout
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => void onLayoutChange(opt.id)}
                    aria-pressed={selected}
                    className={`rounded-xl p-1.5 text-left transition ${
                      selected ? 'bg-white/15 ring-2 ring-emerald-300' : 'bg-white/5 ring-1 ring-white/10 hover:ring-white/30'
                    }`}
                  >
                    <LayoutPreview layout={opt.id} />
                    <span className="mt-1.5 block px-0.5 text-xs font-semibold text-white">{tr[opt.nameKey]}</span>
                    <span className="block px-0.5 text-[11px] text-white/55">{tr[opt.descKey]}</span>
                  </button>
                )
              })}
            </div>
          </div>

          <div className="mt-3 border-t border-white/10 pt-3">
            <p className="text-xs tracking-wide text-white/60 uppercase">{tr.myPhotosTitle}</p>
            <div
              className="mt-2 rounded-xl border border-dashed border-white/20 p-2.5"
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault()
                void custom.upload(Array.from(e.dataTransfer.files))
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs text-white/60">
                  {fmt(tr.photosLocalOnly, { count: custom.photos.length })}
                </p>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={custom.busy}
                  className="flex shrink-0 items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-gray-800 transition hover:bg-gray-100 disabled:opacity-60"
                >
                  <ImagePlus size={13} /> {custom.busy ? tr.processingPhoto : tr.addPhoto}
                </button>
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={(e) => {
                  void custom.upload(Array.from(e.target.files ?? []))
                  e.target.value = ''
                }}
              />
              {custom.error ? <p className="mt-2 text-xs text-red-300">{custom.error}</p> : null}
              {custom.photos.length > 0 ? (
                <div className="mt-2.5 grid grid-cols-4 gap-2">
                  {custom.photos.map((photo) => (
                    <div key={photo.id} className="min-w-0">
                      <div className="group relative">
                        <button
                          type="button"
                          onClick={() => {
                            void selectBackgroundPhoto('custom', `custom:${photo.id}`).then(() =>
                              onThemeChange('custom'),
                            )
                          }}
                          title={fmt(tr.usePhotoTitle, { name: photo.name })}
                          className="block w-full overflow-hidden rounded-lg ring-1 ring-white/15 transition hover:ring-white/40"
                        >
                          <img src={photo.thumbUrl} alt={photo.name} className="h-11 w-full object-cover" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void custom.toggleFavorite(photo.id, !photo.favorite)}
                          aria-label={photo.favorite ? tr.unfavoritePhoto : tr.favoritePhoto}
                          title={photo.favorite ? tr.unfavoritePhoto : tr.favoritePhoto}
                          className="absolute top-1 right-1 rounded-full bg-black/50 p-1 transition hover:bg-black/70"
                        >
                          <Star
                            size={11}
                            className={photo.favorite ? 'fill-amber-300 text-amber-300' : 'text-white'}
                          />
                        </button>
                        <button
                          type="button"
                          onClick={() => void custom.remove(photo.id)}
                          aria-label={tr.deletePhoto}
                          title={tr.deletePhoto}
                          className="absolute right-1 bottom-1 rounded-full bg-black/50 p-1 text-white/80 opacity-0 transition group-hover:opacity-100 hover:bg-red-500/70 hover:text-white"
                        >
                          <Trash2 size={11} />
                        </button>
                      </div>
                      <p className="mt-0.5 truncate text-[10px] text-white/55" title={photo.name}>
                        {photo.name}
                      </p>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="mt-2 text-xs text-white/50">
                  {tr.dragDropHint}
                </p>
              )}
            </div>
          </div>

          <div className="mt-3 border-t border-white/10 pt-3">
            <label className="flex items-center justify-between gap-3">
              <span className="flex items-center gap-2 text-sm text-white/90">
                <Languages size={14} /> {tr.language}
              </span>
              <LanguageSelect
                value={language}
                onChange={onLanguageChange}
                label={tr.language}
              />
            </label>
          </div>

          <div className="mt-3 border-t border-white/10 pt-3">
            <p className="text-xs tracking-wide text-white/60 uppercase">{tr.account}</p>
            {userEmail ? (
              <div className="mt-1.5 flex items-center justify-between gap-2">
                <span className="min-w-0 truncate text-sm text-white/90" title={userEmail}>
                  {userEmail}
                </span>
                <button
                  type="button"
                  onClick={onSignOut}
                  disabled={authBusy}
                  className="flex shrink-0 items-center gap-1.5 rounded-full bg-white/15 px-3 py-1.5 text-xs font-medium transition hover:bg-white/25 disabled:opacity-50"
                >
                  <LogOut size={13} /> {tr.signOut}
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={onSignIn}
                disabled={authBusy}
                className="mt-1.5 flex items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 text-xs font-semibold text-gray-800 transition hover:bg-gray-100 disabled:opacity-60"
              >
                <LogIn size={13} /> {authBusy ? tr.signingInGoogle : tr.signInGoogle}
              </button>
            )}
            {authError ? <p className="mt-2 text-xs text-red-300">{authError}</p> : null}
          </div>

          <div className="mt-3 border-t border-white/10 pt-3">
            <label className="flex cursor-pointer items-center justify-between gap-3">
              <span className="flex items-center gap-2 text-sm text-white/90">
                <Search size={14} /> {tr.showSearch}
              </span>
              <input
                type="checkbox"
                checked={showSearch}
                onChange={(e) => void onToggleSearch(e.target.checked)}
                className="h-4 w-4"
              />
            </label>
          </div>

          <div className="mt-3 border-t border-white/10 pt-3">
            <p className="text-xs tracking-wide text-white/60 uppercase">{tr.dataPrivacy}</p>

            <label className="mt-2.5 flex cursor-pointer items-center justify-between gap-3">
              <span className="flex items-center gap-2 text-sm text-white/90">
                <Cloud size={14} /> {tr.syncTasksPins}
              </span>
              <input
                type="checkbox"
                checked={syncTasksPins}
                onChange={(e) => void onSyncTasksPinsChange(e.target.checked)}
                className="h-4 w-4"
              />
            </label>
            <label className="mt-2 flex cursor-pointer items-center justify-between gap-3">
              <span className="flex items-center gap-2 text-sm text-white/90">
                <CalendarDays size={14} /> {tr.syncCalendar}
              </span>
              <input
                type="checkbox"
                checked={syncCalendar}
                onChange={(e) => void onSyncCalendarChange(e.target.checked)}
                className="h-4 w-4"
              />
            </label>

            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void buildBackup().then(downloadBackup)}
                className="flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1.5 text-xs font-semibold transition hover:bg-white/25"
              >
                <Download size={13} /> {tr.exportData}
              </button>
              <button
                type="button"
                onClick={() => backupInputRef.current?.click()}
                className="flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1.5 text-xs font-semibold transition hover:bg-white/25"
              >
                <Upload size={13} /> {tr.importData}
              </button>
              <input
                ref={backupInputRef}
                type="file"
                accept="application/json,.json"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0]
                  e.target.value = ''
                  if (!file) return
                  setBackupError(null)
                  setConfirmReplace(false)
                  void parseBackupFile(file)
                    .then(setPendingBackup)
                    .catch((err) =>
                      setBackupError(err instanceof Error ? err.message : 'Import gagal.'),
                    )
                }}
              />
            </div>

            {pendingBackup ? (
              <div className="mt-2.5 rounded-xl bg-white/5 px-3 py-2.5">
                <p className="text-xs text-white/70">
                  {pendingBackup.todos.tasks.length} · {pendingBackup.pins.pins.length} ·{' '}
                  {pendingBackup.calendarEvents.events.length}
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      void applyBackup(pendingBackup, 'merge').then(() =>
                        window.location.reload(),
                      )
                    }
                    className="rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-gray-800 transition hover:bg-gray-100"
                  >
                    {tr.importMerge}
                  </button>
                  {confirmReplace ? (
                    <button
                      type="button"
                      onClick={() =>
                        void applyBackup(pendingBackup, 'replace').then(() =>
                          window.location.reload(),
                        )
                      }
                      className="rounded-full bg-red-500 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-red-400"
                    >
                      {tr.clearConfirm} {tr.importReplace}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmReplace(true)}
                      className="rounded-full bg-white/15 px-3 py-1.5 text-xs font-semibold transition hover:bg-red-500/40"
                    >
                      {tr.importReplace}
                    </button>
                  )}
                </div>
              </div>
            ) : null}
            {backupError ? <p className="mt-2 text-xs text-red-300">{backupError}</p> : null}

            {storageLabel ? (
              <p className="mt-3 text-xs text-white/55">
                {tr.storageUsage}: {storageLabel}
              </p>
            ) : null}

            <div className="mt-2.5">
              {confirmClear ? (
                <button
                  type="button"
                  onClick={() => void clearLocalData().then(() => window.location.reload())}
                  className="rounded-full bg-red-500 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-red-400"
                >
                  {tr.clearConfirm} {tr.clearLocalData}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmClear(true)}
                  className="flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 text-xs font-medium text-red-200 transition hover:bg-red-500/30"
                >
                  <Trash2 size={13} /> {tr.clearLocalData}
                </button>
              )}
            </div>
          </div>

          <div className="mt-3 border-t border-white/10 pt-3">
            <a
              href="https://github.com/nopal72"
              target="_blank"
              rel="noreferrer"
              className="flex items-center gap-2 text-sm text-white/80 transition hover:text-white"
            >
              <AtSign size={15} className="shrink-0" />
              <span>{fmt(tr.githubCredit, { user: 'nopal72' })}</span>
            </a>
          </div>

        </div>
      ) : null}
    </div>
  )
}
