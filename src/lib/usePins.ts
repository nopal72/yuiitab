import { useCallback, useEffect, useState } from 'react'
import { z } from 'zod'
import browser from 'webextension-polyfill'
import { getLocalValue, setLocalValue } from './storage'

const STORAGE_KEY = 'yuiitab.pins.v1'

export const pinSchema = z.object({
  id: z.string().uuid(),
  title: z.string().min(1),
  url: z.string().url(),
  createdAt: z.number(),
  updatedAt: z.number(),
  sortOrder: z.number().optional().default(0),
})
export type Pin = z.infer<typeof pinSchema>

export const pinsDocSchema = z.object({
  version: z.literal(1),
  pins: z.array(pinSchema),
})

function normalizeUrl(raw: string): string {
  const trimmed = raw.trim()
  if (!trimmed) throw new Error('URL kosong.')
  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(trimmed) ? trimmed : `https://${trimmed}`
  const url = new URL(withScheme)
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error('Hanya URL http/https yang didukung.')
  }
  return url.href
}

function defaultTitle(urlString: string): string {
  const host = new URL(urlString).hostname.replace(/^www\./, '')
  const first = host.split('.')[0] ?? host
  return first.charAt(0).toUpperCase() + first.slice(1)
}

const seedPins: Pin[] = [
  { title: 'YouTube', url: 'https://www.youtube.com/' },
  { title: 'Gmail', url: 'https://mail.google.com/' },
  { title: 'Google Drive', url: 'https://drive.google.com/' },
  { title: 'GitHub', url: 'https://github.com/' },
].map((seed, i) => ({
  id: crypto.randomUUID(),
  title: seed.title,
  url: seed.url,
  createdAt: Date.now() + i,
  updatedAt: Date.now() + i,
  sortOrder: i,
}))

export function usePins() {
  const [pins, setPins] = useState<Pin[]>([])
  const [loaded, setLoaded] = useState(false)

  useEffect(() => {
    let cancelled = false
    getLocalValue(STORAGE_KEY, pinsDocSchema)
      .then(async (doc) => {
        if (cancelled) return
        if (doc) {
          setPins(doc.pins)
        } else {
          setPins(seedPins)
          await setLocalValue(STORAGE_KEY, { version: 1, pins: seedPins })
        }
      })
      .catch(() => {
        if (!cancelled) setPins([])
      })
      .finally(() => {
        if (!cancelled) setLoaded(true)
      })
    return () => {
      cancelled = true
    }
  }, [])

  // Terima perubahan dari sync engine (device lain) tanpa reload.
  useEffect(() => {
    const handler = (changes: Record<string, browser.Storage.StorageChange>) => {
      const parsed = pinsDocSchema.safeParse(changes[STORAGE_KEY]?.newValue)
      if (parsed.success) setPins(parsed.data.pins)
    }
    browser.storage.onChanged.addListener(handler)
    return () => browser.storage.onChanged.removeListener(handler)
  }, [])

  const persist = useCallback(async (next: Pin[]) => {
    const ordered = next.map((pin, index) => ({ ...pin, sortOrder: index }))
    setPins(ordered)
    await setLocalValue(STORAGE_KEY, { version: 1, pins: ordered })
  }, [])

  const movePin = useCallback(
    async (dragId: string, targetId: string, before: boolean) => {
      if (dragId === targetId) return
      const next = [...pins]
      const fromIndex = next.findIndex((p) => p.id === dragId)
      if (fromIndex < 0) return
      const [item] = next.splice(fromIndex, 1)
      let toIndex = next.findIndex((p) => p.id === targetId)
      if (toIndex < 0) return
      if (!before) toIndex += 1
      next.splice(toIndex, 0, item)
      await persist(next)
    },
    [persist, pins],
  )

  const addPin = useCallback(
    async (title: string, rawUrl: string) => {
      const url = normalizeUrl(rawUrl)
      const now = Date.now()
      const pin: Pin = {
        id: crypto.randomUUID(),
        title: title.trim() || defaultTitle(url),
        url,
        createdAt: now,
        updatedAt: now,
        sortOrder: pins.length,
      }
      await persist([...pins, pin])
      return pin
    },
    [persist, pins],
  )

  const updatePin = useCallback(
    async (id: string, title: string, rawUrl: string) => {
      const url = normalizeUrl(rawUrl)
      const now = Date.now()
      await persist(
        pins.map((p) =>
          p.id === id
            ? { ...p, title: title.trim() || defaultTitle(url), url, updatedAt: now }
            : p,
        ),
      )
    },
    [persist, pins],
  )

  const removePin = useCallback(
    async (id: string) => {
      await persist(pins.filter((p) => p.id !== id))
    },
    [persist, pins],
  )

  return { pins, loaded, addPin, updatePin, removePin, movePin }
}
