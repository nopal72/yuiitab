import { Suspense, lazy, useEffect, useState } from 'react'
import type { User } from '@supabase/supabase-js'
import { signInWithGoogle, signOut } from '../lib/auth'
import { supabase } from '../lib/supabaseClient'
import { useBackground } from '../lib/useBackground'
import { usePins } from '../lib/usePins'
import { useTodos } from '../lib/useTodos'
import { dateKeyOf, useCalendarEvents } from '../lib/useCalendarEvents'
import { startSyncEngine } from '../lib/syncEngine'
import { idHolidays } from '../data/idHolidays'
import { useSettings, type LayoutId } from '../lib/useSettings'
import { dictionaries, intlTag, type LocaleId, type Messages } from '../lib/i18n'
import { LanguageProvider } from '../lib/LanguageProvider'
import { quoteOfDay } from '../data/quotes'
// Panel audio (radio/musik/noise/YouTube) adalah bagian terberat halaman —
// muat malas agar New Tab pertama tampil secepat mungkin.
const AudioPlayer = lazy(() => import('./AudioPlayer'))
import BackgroundLayer, { WallpaperControls } from './BackgroundLayer'
import PinList from './PinList'
import SearchBar from './SearchBar'
import TodoPanel from './TodoPanel'
import CalendarPanel from './CalendarPanel'
import TopRightBar from './TopRightBar'
import Onboarding, { ONBOARDED_KEY } from './Onboarding'
import browser from 'webextension-polyfill'

function greetingKey(hour: number): keyof Messages {
  if (hour < 4) return 'greetingNight'
  if (hour < 11) return 'greetingMorning'
  if (hour < 15) return 'greetingAfternoon'
  if (hour < 19) return 'greetingEvening'
  return 'greetingNight'
}

/** Normalisasi nama untuk sapaan: rapikan spasi, kecilkan semua, kapitalkan awal tiap kata. */
function normalizeName(raw: string): string {
  return raw
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase()
    .replace(/(^|[\s\-'])(\p{L})/gu, (_match, sep: string, ch: string) => sep + ch.toUpperCase())
}

function userPhotoUrl(user: User | null): string | null {
  if (!user) return null
  const meta = user.user_metadata as Record<string, unknown>
  return typeof meta.picture === 'string' && meta.picture ? meta.picture : null
}

function displayName(user: User | null): string | null {
  if (!user) return null
  const meta = user.user_metadata as Record<string, unknown>
  const full = meta.full_name ?? meta.name ?? meta.given_name
  if (typeof full === 'string' && full.trim()) return normalizeName(full)
  const emailName = user.email?.split('@')[0]
  return emailName ? normalizeName(emailName.replace(/[._]+/g, ' ')) : null
}

function FocusEditor({
  initial,
  placeholder,
  onSave,
}: {
  initial: string
  placeholder: string
  onSave: (value: string) => Promise<void>
}) {
  const [draft, setDraft] = useState(initial)
  return (
    <input
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => void onSave(draft)}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.preventDefault()
          void onSave(draft)
        }
        if (e.key === 'Escape') {
          void onSave(initial)
        }
      }}
      placeholder={placeholder}
      className="hero-goal w-full border-b-2 border-white/70 bg-transparent pb-2 text-center font-light outline-none placeholder:text-white/80 focus:border-white"
      aria-label="Fokus hari ini"
      autoComplete="off"
      autoFocus
    />
  )
}

/**
 * Jam + sapaan dengan intervalnya sendiri, supaya NewTab tidak render
 * ulang seluruh pohon setiap detik.
 */
function HeroClock({ locale, name }: { locale: LocaleId; name: string | null }) {
  const t = dictionaries[locale]
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000)
    return () => window.clearInterval(timer)
  }, [])
  const time = now.toLocaleTimeString(intlTag(locale), {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  })
  const greetingText = `${t[greetingKey(now.getHours())]}${name ? `, ${name}` : ''}.`
  const greetingFontSize =
    greetingText.length > 44
      ? 'clamp(1.15rem, 2.2vw, 28px)'
      : greetingText.length > 32
        ? 'clamp(1.35rem, 2.8vw, 36px)'
        : undefined
  return (
    <>
      <p className="hero-clock text-shadow-hero leading-none font-medium tabular-nums">{time}</p>
      <h1
        className="hero-greeting text-shadow-soft mt-4 font-medium"
        style={greetingFontSize ? { fontSize: greetingFontSize } : undefined}
        title={greetingText}
      >
        <span className="block leading-tight">{greetingText}</span>
      </h1>
    </>
  )
}

const LAYOUT_AREAS: Record<LayoutId, string> = {
  klasik: '"pins topright topright" "pins center todo" "bottomleft bottomcenter todo"',
  fokus: '"topright topright topright" "center center center" "bottomleft bottomcenter bottomright"',
  dashboard: '"pins topright topright" "pins center todo" "bottomleft bottomcenter todo"',
  poster: '"pins topright topright" "pins center todo" "bottomleft bottomcenter todo"',
}

export default function NewTab() {
  const settings = useSettings()
  const locale = settings.settings.language
  const t = dictionaries[locale]
  const [isNarrow, setIsNarrow] = useState(() => window.matchMedia('(max-width: 1023px)').matches)

  useEffect(() => {
    const media = window.matchMedia('(max-width: 1023px)')
    const onChange = (e: MediaQueryListEvent) => setIsNarrow(e.matches)
    media.addEventListener('change', onChange)
    return () => media.removeEventListener('change', onChange)
  }, [])

  useEffect(() => {
    document.documentElement.lang = intlTag(locale)
  }, [locale])

  useEffect(() => {
    startSyncEngine()
  }, [])

  const background = useBackground(settings.settings.theme)
  const pins = usePins()
  const todos = useTodos()
  const calendar = useCalendarEvents()
  const [calendarSignal, setCalendarSignal] = useState(0)
  const [user, setUser] = useState<User | null>(null)
  const [authBusy, setAuthBusy] = useState(false)
  const [authError, setAuthError] = useState<string | null>(null)
  const [isEditingFocus, setIsEditingFocus] = useState(false)
  const [focusEditSession, setFocusEditSession] = useState(0)
  const [showOnboarding, setShowOnboarding] = useState(false)

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      const raw = (await browser.storage.local
        .get([ONBOARDED_KEY, 'yuiitab.settings.v1', 'yuiitab.pins.v1'])
        .catch(() => ({}))) as Record<string, unknown>
      if (cancelled) return
      if (raw[ONBOARDED_KEY] === true) return
      // Pengguna lama (upgrade): sudah punya data → jangan ganggu, tandai selesai.
      if (raw['yuiitab.settings.v1'] || raw['yuiitab.pins.v1']) {
        await browser.storage.local.set({ [ONBOARDED_KEY]: true }).catch(() => {})
        return
      }
      setShowOnboarding(true)
    })()
    const onDone = () => setShowOnboarding(false)
    window.addEventListener('yuiitab:onboarded', onDone)
    return () => {
      cancelled = true
      window.removeEventListener('yuiitab:onboarded', onDone)
    }
  }, [])

  useEffect(() => {
    // Cukup langganan ini: INITIAL_SESSION langsung membawa sesi tersimpan
    // (dan me-refresh bila perlu) tanpa panggilan getSession() terpisah.
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null)
    })
    return () => {
      subscription.unsubscribe()
    }
  }, [])

  async function handleGoogleSignIn() {
    setAuthBusy(true)
    setAuthError(null)
    try {
      await signInWithGoogle()
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Login Google gagal.'
      setAuthError(
        message.includes('Only one web auth flow')
          ? t.authOneFlow
          : message.includes('dibatalkan')
            ? t.authCancelled
            : message,
      )
    } finally {
      setAuthBusy(false)
    }
  }

  async function handleSignOut() {
    setAuthBusy(true)
    setAuthError(null)
    try {
      await signOut()
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Keluar gagal.')
    } finally {
      setAuthBusy(false)
    }
  }

  async function handleFocusSave(value: string) {
    const next = value.trim()
    setIsEditingFocus(false)
    if (next !== todos.focus) {
      await todos.setFocus(next)
    }
  }

  const name = displayName(user)
  const [today] = useState(() => new Date())
  const quote = quoteOfDay(today, 'en')
  const effectiveLayout: LayoutId = isNarrow ? 'klasik' : settings.settings.layout
  const todayKeyStr = dateKeyOf(today)
  const agendaLabel =
    idHolidays[todayKeyStr] ??
    calendar.events.find((e) => e.date === todayKeyStr)?.title ??
    t.noEvents

  return (
    <LanguageProvider locale={locale}>
    <main
      data-layout={effectiveLayout}
      className="relative grid min-h-screen overflow-hidden bg-neutral-900 text-white"
      style={{
        gridTemplateAreas: LAYOUT_AREAS[effectiveLayout],
        gridTemplateColumns: 'auto minmax(0, 1fr) auto',
        gridTemplateRows: 'auto minmax(0, 1fr) auto',
      }}
    >
      <div className="pointer-events-none absolute inset-0 z-0">
        <BackgroundLayer current={background.current} />
      </div>

      <div
        style={
          effectiveLayout === 'fokus'
            ? { position: 'absolute', top: 20, left: 20, zIndex: 10 }
            : { gridArea: 'pins' }
        }
        className={effectiveLayout === 'fokus' ? 'z-10 min-w-0' : 'z-10 min-w-0 p-5 pr-0 pb-0'}
      >
        <PinList
          pins={pins.pins}
          forceCompact={effectiveLayout === 'fokus'}
          onAdd={pins.addPin}
          onUpdate={pins.updatePin}
          onRemove={pins.removePin}
          onMove={pins.movePin}
        />
      </div>

      <div style={{ gridArea: 'topright' }} className="relative z-20 min-w-0 justify-self-end p-5 pb-0">
        <TopRightBar
        userEmail={user?.email ?? null}
        userPhotoUrl={userPhotoUrl(user)}
        authBusy={authBusy}
        authError={authError}
        onSignIn={() => void handleGoogleSignIn()}
        onSignOut={() => void handleSignOut()}
        showSearch={settings.settings.showSearch}
        onToggleSearch={settings.setShowSearch}
        theme={settings.settings.theme}
        onThemeChange={settings.setTheme}
        layout={settings.settings.layout}
        onLayoutChange={settings.setLayout}
        language={locale}
        onLanguageChange={settings.setLanguage}
        syncTasksPins={settings.settings.syncTasksPins}
        onSyncTasksPinsChange={settings.setSyncTasksPins}
        syncCalendar={settings.settings.syncCalendar}
        onSyncCalendarChange={settings.setSyncCalendar}
        agendaLabel={agendaLabel}
        onOpenCalendar={() => setCalendarSignal((s) => s + 1)}
        />
      </div>

      <div
        style={{ gridArea: 'center' }}
        className={`z-10 w-full min-w-0 px-2 ${
          effectiveLayout === 'poster' ? 'justify-self-start self-end pb-4' : 'justify-self-center self-center'
        }`}
      >
      <section className={`relative w-full max-w-3xl px-6 ${effectiveLayout === 'poster' ? 'mx-0 text-left' : 'mx-auto text-center'}`}>
        <HeroClock locale={locale} name={name} />
        {settings.settings.showSearch ? <SearchBar /> : null}

        <div className="goal-wrap text-shadow-soft mx-auto mt-12 w-full max-w-2xl">
          {isEditingFocus || !todos.focus ? (
            <FocusEditor
              key={todos.focus ? `edit-${focusEditSession}` : 'empty'}
              initial={todos.focus}
              placeholder={t.focusPlaceholder}
              onSave={handleFocusSave}
            />
          ) : (
            <button
              type="button"
              onClick={() => {
                setFocusEditSession((s) => s + 1)
                setIsEditingFocus(true)
              }}
              className="hero-goal group w-full border-b-2 border-white/40 pb-2 font-light transition hover:border-white/80"
              title={t.focusPlaceholder}
            >
              {todos.focus}
            </button>
          )}
        </div>
      </section>
      </div>

      <div style={{ gridArea: 'bottomleft' }} className="relative z-10 flex min-w-0 flex-col items-start justify-end gap-3 p-5 pt-0">
        <Suspense fallback={null}>
          <AudioPlayer />
        </Suspense>
        <WallpaperControls
          current={background.current}
          index={background.index}
          total={background.total}
          onPrev={background.prev}
          onNext={background.next}
          onShuffle={background.shuffle}
        />
      </div>

      <div style={{ gridArea: 'bottomcenter' }} className="relative z-10 hidden min-w-0 self-end pb-5 md:block">
        <blockquote className="pointer-events-none mx-auto w-full max-w-md px-6 text-center">
          <p className="text-shadow-soft text-[17px] leading-snug text-white/90 italic">{quote.text}</p>
          <cite className="text-shadow-soft mt-1.5 block text-[13px] text-white/70 not-italic">— {quote.author}</cite>
        </blockquote>
      </div>

      <div
        style={
          effectiveLayout === 'fokus'
            ? { position: 'absolute', right: 0, bottom: 0, zIndex: 10 }
            : { gridArea: 'todo' }
        }
        className="relative z-10 flex min-w-0 flex-col items-end gap-3 justify-self-end self-end p-5 pt-0 pl-0"
      >
        <CalendarPanel
          events={calendar.events}
          onAdd={calendar.addEvent}
          onRemove={calendar.removeEvent}
          openSignal={calendarSignal}
        />
        <TodoPanel
          tasks={todos.tasks}
          onAdd={todos.addTask}
          onToggle={todos.toggleTask}
          onRemove={todos.removeTask}
        />
      </div>

      {showOnboarding ? (
        <Onboarding
          theme={settings.settings.theme}
          onThemeChange={settings.setTheme}
          language={locale}
          onLanguageChange={settings.setLanguage}
          userEmail={user?.email ?? null}
          authBusy={authBusy}
          onSignIn={() => void handleGoogleSignIn()}
          onFinish={async ({ pinUrl, todoTitle }) => {
            if (pinUrl) {
              try {
                await pins.addPin('', pinUrl)
              } catch {
                // URL starter tidak valid — abaikan, onboarding tetap selesai.
              }
            }
            if (todoTitle) {
              await todos.addTask(todoTitle)
            }
          }}
        />
      ) : null}

    </main>
    </LanguageProvider>
  )
}
