import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { z } from 'zod'
import browser from 'webextension-polyfill'
import { themeById, type ThemeId } from '../data/themes'
import { PHOTOS_CHANGED_EVENT, listPhotoRecords } from './photoLibrary'

const STORAGE_KEY = 'yuiitab.background.v2'
export const BACKGROUND_PHOTO_EVENT = 'yuiitab:background-photo'

const backgroundStateSchema = z.object({
  date: z.string(),
  theme: z.enum(['alam', 'anime', 'kota', 'antariksa', 'minimal', 'ghibli', 'frieren', 'custom']),
  key: z.string(),
})

type BackgroundState = z.infer<typeof backgroundStateSchema>

export interface BackgroundDisplay {
  key: string
  title: string
  credit: string
  url: string
}

function todayKey(date = new Date()): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function dailyIndex(poolSize: number, date = new Date()): number {
  const startOfDay = new Date(date.getFullYear(), date.getMonth(), date.getDate())
  const days = Math.floor(startOfDay.getTime() / 86_400_000)
  return ((days % poolSize) + poolSize) % poolSize
}

/** Simpan pilihan foto tertentu (dipakai pemilih tema Foto Saya) + beri tahu hook dalam tab yang sama. */
export async function selectBackgroundPhoto(theme: ThemeId, key: string): Promise<void> {
  const state: BackgroundState = { date: todayKey(), theme, key }
  await browser.storage.local.set({ [STORAGE_KEY]: state })
  window.dispatchEvent(new CustomEvent(BACKGROUND_PHOTO_EVENT, { detail: { theme, key } }))
}

export interface UseBackgroundResult {
  current: BackgroundDisplay
  index: number
  total: number
  next: () => void
  prev: () => void
  shuffle: () => void
}

/**
 * Rotasi harian deterministik di dalam tema aktif. Tema `custom` berputar di
 * antara foto lokal pengguna (hanya favorit bila ada yang ditandai, selain
 * itu semua foto). Pilihan manual disimpan per hari+tema berdasarkan key foto.
 */
export function useBackground(themeId: ThemeId): UseBackgroundResult {
  const [manual, setManual] = useState<{ theme: ThemeId; key: string } | null>(null)
  const [customItems, setCustomItems] = useState<BackgroundDisplay[]>([])
  const customUrlsRef = useRef<string[]>([])

  const bundledPool = useMemo<BackgroundDisplay[]>(() => {
    if (themeId === 'custom') return []
    return themeById(themeId).photos.map((p) => ({
      key: `bundled:${p.id}`,
      title: p.title,
      credit: p.credit,
      url: browser.runtime.getURL(`backgrounds/${p.file}`),
    }))
  }, [themeId])

  const alamPool = useMemo<BackgroundDisplay[]>(
    () =>
      themeById('alam').photos.map((p) => ({
        key: `bundled:${p.id}`,
        title: p.title,
        credit: p.credit,
        url: browser.runtime.getURL(`backgrounds/${p.file}`),
      })),
    [],
  )

  const pool = themeId === 'custom' && customItems.length > 0 ? customItems : bundledPool.length > 0 ? bundledPool : alamPool

  // Muat pilihan manual hari ini + dengarkan pemilihan foto dari pengaturan.
  useEffect(() => {
    let cancelled = false
    browser.storage.local
      .get(STORAGE_KEY)
      .then((result) => {
        if (cancelled) return
        const parsed = backgroundStateSchema.safeParse(result[STORAGE_KEY])
        if (parsed.success && parsed.data.date === todayKey()) {
          setManual({ theme: parsed.data.theme, key: parsed.data.key })
        }
      })
      .catch(() => {})

    function onSelect(event: Event) {
      const detail = (event as CustomEvent<{ theme: ThemeId; key: string }>).detail
      if (detail?.theme && detail?.key) {
        setManual({ theme: detail.theme, key: detail.key })
      }
    }
    window.addEventListener(BACKGROUND_PHOTO_EVENT, onSelect)
    return () => {
      cancelled = true
      window.removeEventListener(BACKGROUND_PHOTO_EVENT, onSelect)
    }
  }, [])

  // Muat foto lokal (IndexedDB) untuk tema custom; muat ulang saat berubah.
  useEffect(() => {
    let cancelled = false
    async function loadCustom() {
      const records = await listPhotoRecords().catch(() => [])
      if (cancelled) return
      const favorites = records.filter((r) => r.favorite)
      const source = favorites.length > 0 ? favorites : records
      const items: BackgroundDisplay[] = source.map((r) => ({
        key: `custom:${r.id}`,
        title: r.name,
        credit: 'Foto Saya',
        url: URL.createObjectURL(r.blob),
      }))
      for (const url of customUrlsRef.current) URL.revokeObjectURL(url)
      customUrlsRef.current = items.map((i) => i.url)
      setCustomItems(items)
    }
    void loadCustom()
    window.addEventListener(PHOTOS_CHANGED_EVENT, loadCustom)
    return () => {
      cancelled = true
      window.removeEventListener(PHOTOS_CHANGED_EVENT, loadCustom)
    }
  }, [])

  useEffect(() => {
    const urls = customUrlsRef.current
    return () => {
      for (const url of urls) URL.revokeObjectURL(url)
    }
  }, [])

  const manualIndex =
    manual && manual.theme === themeId ? pool.findIndex((p) => p.key === manual.key) : -1
  const index = manualIndex >= 0 ? manualIndex : dailyIndex(pool.length)

  const persist = useCallback(
    (key: string) => {
      setManual({ theme: themeId, key })
      const state: BackgroundState = { date: todayKey(), theme: themeId, key }
      browser.storage.local.set({ [STORAGE_KEY]: state }).catch(() => {})
    },
    [themeId],
  )

  const goTo = useCallback(
    (updater: (current: number) => number) => {
      const nextIndex = ((updater(index) % pool.length) + pool.length) % pool.length
      persist(pool[nextIndex].key)
    },
    [index, persist, pool],
  )

  const next = useCallback(() => goTo((i) => i + 1), [goTo])
  const prev = useCallback(() => goTo((i) => i - 1), [goTo])
  const shuffle = useCallback(
    () =>
      goTo((current) => {
        if (pool.length <= 1) return current
        let candidate = Math.floor(Math.random() * pool.length)
        if (candidate === current) candidate = (candidate + 1) % pool.length
        return candidate
      }),
    [goTo, pool.length],
  )

  useEffect(() => {
    const upcoming = pool[(index + 1) % pool.length]
    if (upcoming) {
      const img = new Image()
      img.src = upcoming.url
    }
  }, [index, pool])

  return {
    current: pool[index],
    index,
    total: pool.length,
    next,
    prev,
    shuffle,
  }
}
