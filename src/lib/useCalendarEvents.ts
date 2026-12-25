import { useCallback, useEffect, useState } from 'react'
import { z } from 'zod'
import browser from 'webextension-polyfill'
import { getLocalValue, setLocalValue } from './storage'

const STORAGE_KEY = 'yuiitab.calendar.v1'

export const calendarEventSchema = z.object({
  id: z.string().uuid(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  title: z.string().min(1),
  time: z.string().optional(),
  createdAt: z.number(),
  updatedAt: z.number().optional().default(0),
})
export type CalendarEvent = z.infer<typeof calendarEventSchema>

export const calendarDocSchema = z.object({
  version: z.literal(1),
  events: z.array(calendarEventSchema),
})

function sortEvents(events: CalendarEvent[]): CalendarEvent[] {
  return [...events].sort((a, b) => {
    if (a.date !== b.date) return a.date.localeCompare(b.date)
    const at = a.time ?? '99:99'
    const bt = b.time ?? '99:99'
    if (at !== bt) return at.localeCompare(bt)
    return a.createdAt - b.createdAt
  })
}

/** Kegiatan per tanggal (local-first, chrome.storage.local). */
export function useCalendarEvents() {
  const [events, setEvents] = useState<CalendarEvent[]>([])
  const [loaded, setLoaded] = useState(false)

  useEffect(() => {
    let cancelled = false
    getLocalValue(STORAGE_KEY, calendarDocSchema)
      .then((doc) => {
        if (!cancelled && doc) setEvents(sortEvents(doc.events))
      })
      .catch(() => {})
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
      const parsed = calendarDocSchema.safeParse(changes[STORAGE_KEY]?.newValue)
      if (parsed.success) setEvents(sortEvents(parsed.data.events))
    }
    browser.storage.onChanged.addListener(handler)
    return () => browser.storage.onChanged.removeListener(handler)
  }, [])

  const persist = useCallback(async (next: CalendarEvent[]) => {
    const sorted = sortEvents(next)
    setEvents(sorted)
    await setLocalValue(STORAGE_KEY, { version: 1, events: sorted })
  }, [])

  const addEvent = useCallback(
    async (date: string, title: string, time?: string) => {
      const trimmed = title.trim()
      if (!trimmed) return
      const event: CalendarEvent = {
        id: crypto.randomUUID(),
        date,
        title: trimmed,
        ...(time ? { time } : {}),
        createdAt: Date.now(),
        updatedAt: Date.now(),
      }
      await persist([...events, event])
    },
    [events, persist],
  )

  const removeEvent = useCallback(
    async (id: string) => {
      await persist(events.filter((e) => e.id !== id))
    },
    [events, persist],
  )

  return { events, loaded, addEvent, removeEvent }
}

export function dateKeyOf(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}
