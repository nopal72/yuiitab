import { useState } from 'react'
import browser from 'webextension-polyfill'
import { Check, ChevronLeft, ChevronRight, LogIn } from 'lucide-react'
import { themes, type ThemeId } from '../data/themes'
import { LOCALES, useLanguage, type LocaleId } from '../lib/i18n'

export const ONBOARDED_KEY = 'yuiitab.onboarded.v1'

interface OnboardingProps {
  theme: ThemeId
  onThemeChange: (theme: ThemeId) => void
  language: LocaleId
  onLanguageChange: (language: LocaleId) => void
  userEmail: string | null
  authBusy: boolean
  onSignIn: () => void
  onFinish: (starter: { pinUrl: string; todoTitle: string }) => Promise<void>
}

const STEP_COUNT = 5

export default function Onboarding({
  theme,
  onThemeChange,
  language,
  onLanguageChange,
  userEmail,
  authBusy,
  onSignIn,
  onFinish,
}: OnboardingProps) {
  const { t } = useLanguage()
  const [step, setStep] = useState(0)
  const [pinUrl, setPinUrl] = useState('')
  const [todoTitle, setTodoTitle] = useState('')
  const [finishing, setFinishing] = useState(false)
  const [todayLabel] = useState(() =>
    new Date().toLocaleDateString(undefined, {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    }),
  )

  const isLast = step === STEP_COUNT - 1

  async function finish() {
    if (finishing) return
    setFinishing(true)
    try {
      await onFinish({ pinUrl: pinUrl.trim(), todoTitle: todoTitle.trim() })
    } catch {
      // Starter opsional: kegagalan satu item tidak menahan penyelesaian.
    }
    await browser.storage.local.set({ [ONBOARDED_KEY]: true }).catch(() => {})
    // Flag dipasang terakhir; NewTab menyembunyikan overlay lewat onFinish-nya.
    window.dispatchEvent(new CustomEvent('yuiitab:onboarded'))
  }

  const titles = [
    t.onboardingWelcome,
    t.onboardingLanguage,
    t.onboardingTheme,
    t.onboardingLoginTitle,
    t.onboardingStartTitle,
  ]

  return (
    <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-3xl border border-white/15 bg-neutral-900/95 p-6 text-white shadow-2xl">
        <div className="flex items-center gap-1.5" aria-hidden>
          {Array.from({ length: STEP_COUNT }).map((_, i) => (
            <span
              key={i}
              className={`h-1.5 rounded-full transition-all ${i === step ? 'w-6 bg-white' : 'w-2 bg-white/30'}`}
            />
          ))}
        </div>

        <h2 className="mt-4 text-xl font-semibold">{titles[step]}</h2>

        <div className="mt-4 min-h-44">
          {step === 0 ? (
            <div className="flex h-44 flex-col items-center justify-center text-center">
              <p className="text-4xl leading-none font-medium tabular-nums">YuiiTab</p>
              <p className="mt-3 max-w-xs text-sm text-white/65">{todayLabel}</p>
            </div>
          ) : null}

          {step === 1 ? (
            <div className="grid grid-cols-2 gap-2">
              {LOCALES.map((l) => (
                <button
                  key={l.id}
                  type="button"
                  onClick={() => void onLanguageChange(l.id)}
                  aria-pressed={language === l.id}
                  className={`flex items-center justify-between rounded-xl px-3 py-2.5 text-left text-sm transition ${
                    language === l.id
                      ? 'bg-white text-gray-900'
                      : 'bg-white/10 hover:bg-white/20'
                  }`}
                >
                  <span>{l.label}</span>
                  {language === l.id ? <Check size={15} /> : null}
                </button>
              ))}
            </div>
          ) : null}

          {step === 2 ? (
            <div className="grid grid-cols-3 gap-2">
              {themes.map((th) => {
                const selected = th.id === theme
                return (
                  <button
                    key={th.id}
                    type="button"
                    onClick={() => void onThemeChange(th.id)}
                    aria-pressed={selected}
                    className={`overflow-hidden rounded-xl text-left transition ${
                      selected ? 'ring-2 ring-emerald-300' : 'ring-1 ring-white/15 hover:ring-white/35'
                    }`}
                  >
                    <img
                      src={browser.runtime.getURL(`backgrounds/${th.photos[0].file}`)}
                      alt={th.name}
                      className="h-14 w-full object-cover"
                    />
                    <span className="block bg-black/30 px-2 py-1 text-xs font-semibold">{th.name}</span>
                  </button>
                )
              })}
            </div>
          ) : null}

          {step === 3 ? (
            <div>
              <p className="text-sm text-white/70">{t.onboardingLoginDesc}</p>
              {userEmail ? (
                <p className="mt-4 flex items-center gap-2 rounded-full bg-emerald-400/20 px-3 py-2 text-sm text-emerald-200">
                  <Check size={15} /> {userEmail}
                </p>
              ) : (
                <button
                  type="button"
                  onClick={onSignIn}
                  disabled={authBusy}
                  className="mt-4 flex items-center gap-2 rounded-full bg-white px-4 py-2.5 text-sm font-semibold text-gray-800 transition hover:bg-gray-100 disabled:opacity-60"
                >
                  <LogIn size={15} />
                  {authBusy ? t.signingInGoogle : t.signInGoogle}
                </button>
              )}
            </div>
          ) : null}

          {step === 4 ? (
            <div className="space-y-2.5">
              <input
                value={pinUrl}
                onChange={(e) => setPinUrl(e.target.value)}
                placeholder={t.onboardingPinPlaceholder}
                className="w-full rounded-xl bg-white/10 px-3 py-2.5 text-sm outline-none placeholder:text-white/45 focus:bg-white/15"
                autoComplete="off"
              />
              <input
                value={todoTitle}
                onChange={(e) => setTodoTitle(e.target.value)}
                placeholder={t.onboardingTodoPlaceholder}
                className="w-full rounded-xl bg-white/10 px-3 py-2.5 text-sm outline-none placeholder:text-white/45 focus:bg-white/15"
                autoComplete="off"
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void finish()
                }}
              />
            </div>
          ) : null}
        </div>

        <div className="mt-5 flex items-center justify-between">
          <div>
            {step > 0 ? (
              <button
                type="button"
                onClick={() => setStep((s) => s - 1)}
                className="flex items-center gap-1 rounded-full px-3 py-2 text-sm text-white/75 transition hover:bg-white/10 hover:text-white"
              >
                <ChevronLeft size={15} /> {t.onboardingBack}
              </button>
            ) : null}
          </div>
          <div className="flex items-center gap-2">
            {!isLast ? (
              <button
                type="button"
                onClick={() => setStep((s) => Math.min(STEP_COUNT - 1, s + 1))}
                className="rounded-full px-3 py-2 text-sm text-white/65 transition hover:bg-white/10 hover:text-white"
              >
                {t.onboardingSkip}
              </button>
            ) : null}
            {isLast ? (
              <button
                type="button"
                onClick={() => void finish()}
                disabled={finishing}
                className="flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-sm font-semibold text-gray-800 transition hover:bg-gray-100 disabled:opacity-60"
              >
                {t.onboardingFinish}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setStep((s) => Math.min(STEP_COUNT - 1, s + 1))}
                className="flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-sm font-semibold text-gray-800 transition hover:bg-gray-100"
              >
                {t.onboardingNext} <ChevronRight size={15} />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
