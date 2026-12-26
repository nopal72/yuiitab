import { useCallback, useEffect, useState } from 'react'
import { z } from 'zod'
import browser from 'webextension-polyfill'
import { getLocalValue, setLocalValue } from './storage'
import { detectLocale, type LocaleId } from './i18n'
import type { ThemeId } from '../data/themes'

const STORAGE_KEY = 'yuiitab.settings.v1'
/** Cermin sinkron di localStorage agar render pertama langsung memakai setting tersimpan (tanpa flash). */
const CACHE_KEY = 'yuiitab.settings.cache'

export type LayoutId = 'klasik' | 'fokus' | 'dashboard' | 'poster'

const themeEnum = z.enum(['alam', 'anime', 'kota', 'antariksa', 'minimal', 'ghibli', 'frieren', 'custom'])
const localeEnum = z.enum(['id', 'en', 'zh', 'ja', 'ko', 'jv', 'su', 'bbc', 'ms', 'mad', 'tet'])

const settingsV1Schema = z.object({
  version: z.literal(1),
  showSearch: z.boolean(),
})

const settingsV2Schema = z.object({
  version: z.literal(2),
  showSearch: z.boolean(),
  theme: themeEnum,
})

const settingsV3Schema = z.object({
  version: z.literal(3),
  showSearch: z.boolean(),
  theme: themeEnum,
  layout: z.enum(['klasik', 'fokus', 'dashboard', 'poster']),
})

const settingsV4Schema = z.object({
  version: z.literal(4),
  showSearch: z.boolean(),
  theme: themeEnum,
  layout: z.enum(['klasik', 'fokus', 'dashboard', 'poster']),
  language: localeEnum,
})

export const settingsSchema = z.object({
  version: z.literal(5),
  showSearch: z.boolean(),
  theme: themeEnum,
  layout: z.enum(['klasik', 'fokus', 'dashboard', 'poster']),
  language: localeEnum,
  syncTasksPins: z.boolean(),
  syncCalendar: z.boolean(),
})
export type Settings = z.infer<typeof settingsSchema>

export function defaultSettings(): Settings {
  return {
    version: 5,
    showSearch: true,
    theme: 'alam',
    layout: 'klasik',
    language: detectLocale(),
    syncTasksPins: true,
    syncCalendar: false,
  }
}

function cachedSettings(): Settings | null {
  try {
    const raw = window.localStorage.getItem(CACHE_KEY)
    if (!raw) return null
    const parsed = settingsSchema.safeParse(JSON.parse(raw) as unknown)
    return parsed.success ? parsed.data : null
  } catch {
    return null
  }
}

function writeCache(next: Settings): void {
  try {
    window.localStorage.setItem(CACHE_KEY, JSON.stringify(next))
  } catch {
    // localStorage tidak tersedia — cache hanya optimasi anti-flash.
  }
}

export function useSettings() {
  const [settings, setSettings] = useState<Settings>(() => cachedSettings() ?? defaultSettings())

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      const v5 = await getLocalValue(STORAGE_KEY, settingsSchema).catch(() => null)
      if (!cancelled && v5) {
        setSettings(v5)
        writeCache(v5)
        return
      }
      const v4 = await getLocalValue(STORAGE_KEY, settingsV4Schema).catch(() => null)
      if (!cancelled && v4) {
        const migrated: Settings = { ...v4, version: 5, syncTasksPins: true, syncCalendar: false }
        setSettings(migrated)
        writeCache(migrated)
        await setLocalValue(STORAGE_KEY, migrated)
        return
      }
      const v3 = await getLocalValue(STORAGE_KEY, settingsV3Schema).catch(() => null)
      if (!cancelled && v3) {
        const migrated: Settings = {
          ...v3,
          version: 5,
          language: detectLocale(),
          syncTasksPins: true,
          syncCalendar: false,
        }
        setSettings(migrated)
        writeCache(migrated)
        await setLocalValue(STORAGE_KEY, migrated)
        return
      }
      const v2 = await getLocalValue(STORAGE_KEY, settingsV2Schema).catch(() => null)
      if (!cancelled && v2) {
        const migrated: Settings = {
          ...v2,
          version: 5,
          layout: 'klasik',
          language: detectLocale(),
          syncTasksPins: true,
          syncCalendar: false,
        }
        setSettings(migrated)
        writeCache(migrated)
        await setLocalValue(STORAGE_KEY, migrated)
        return
      }
      const v1 = await getLocalValue(STORAGE_KEY, settingsV1Schema).catch(() => null)
      if (!cancelled && v1) {
        const migrated: Settings = {
          version: 5,
          showSearch: v1.showSearch,
          theme: 'alam',
          layout: 'klasik',
          language: detectLocale(),
          syncTasksPins: true,
          syncCalendar: false,
        }
        setSettings(migrated)
        writeCache(migrated)
        await setLocalValue(STORAGE_KEY, migrated)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])

  // Terima perubahan dari impor backup / konteks lain.
  useEffect(() => {
    const handler = (changes: Record<string, browser.Storage.StorageChange>) => {
      const parsed = settingsSchema.safeParse(changes[STORAGE_KEY]?.newValue)
      if (parsed.success) {
        setSettings(parsed.data)
        writeCache(parsed.data)
      }
    }
    browser.storage.onChanged.addListener(handler)
    return () => browser.storage.onChanged.removeListener(handler)
  }, [])

  const persist = useCallback(async (next: Settings) => {
    setSettings(next)
    writeCache(next)
    await setLocalValue(STORAGE_KEY, next)
  }, [])

  const setShowSearch = useCallback(
    async (showSearch: boolean) => {
      await persist({ ...settings, showSearch })
    },
    [persist, settings],
  )

  const setTheme = useCallback(
    async (theme: ThemeId) => {
      await persist({ ...settings, theme })
    },
    [persist, settings],
  )

  const setLayout = useCallback(
    async (layout: LayoutId) => {
      await persist({ ...settings, layout })
    },
    [persist, settings],
  )

  const setLanguage = useCallback(
    async (language: LocaleId) => {
      await persist({ ...settings, language })
    },
    [persist, settings],
  )

  const setSyncTasksPins = useCallback(
    async (syncTasksPins: boolean) => {
      await persist({ ...settings, syncTasksPins })
    },
    [persist, settings],
  )

  const setSyncCalendar = useCallback(
    async (syncCalendar: boolean) => {
      await persist({ ...settings, syncCalendar })
    },
    [persist, settings],
  )

  return {
    settings,
    setShowSearch,
    setTheme,
    setLayout,
    setLanguage,
    setSyncTasksPins,
    setSyncCalendar,
  }
}
