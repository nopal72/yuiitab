import { useCallback, useEffect, useState } from 'react'
import { z } from 'zod'
import browser from 'webextension-polyfill'
import { getLocalValue, setLocalValue } from './storage'

const STORAGE_KEY = 'yuiitab.today.v1'

export const taskSchema = z.object({
  id: z.string().uuid(),
  title: z.string().min(1),
  done: z.boolean(),
  createdAt: z.number(),
  updatedAt: z.number().optional().default(0),
})
export type Task = z.infer<typeof taskSchema>

export const todayDocSchema = z.object({
  version: z.literal(1),
  date: z.string(),
  focus: z.string(),
  tasks: z.array(taskSchema),
})
type TodayDoc = z.infer<typeof todayDocSchema>

function todayKey(date = new Date()): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function emptyDoc(): TodayDoc {
  return { version: 1, date: todayKey(), focus: '', tasks: [] }
}

/**
 * Todo model Momentum: daftar per hari. Saat tanggal berganti, tugas yang
 * belum selesai terbawa ke hari baru, yang selesai dibersihkan, dan
 * fokus harian mulai kosong lagi.
 */
export function useTodos() {
  const [doc, setDoc] = useState<TodayDoc>(() => emptyDoc())
  const [loaded, setLoaded] = useState(false)

  useEffect(() => {
    let cancelled = false
    getLocalValue(STORAGE_KEY, todayDocSchema)
      .then(async (stored) => {
        if (cancelled) return
        if (!stored) {
          setDoc(emptyDoc())
          return
        }
        if (stored.date === todayKey()) {
          setDoc(stored)
        } else {
          const rolledAt = Date.now()
          const rolled: TodayDoc = {
            version: 1,
            date: todayKey(),
            focus: '',
            tasks: stored.tasks
              .filter((t) => !t.done)
              .map((t) => ({ ...t, updatedAt: rolledAt })),
          }
          setDoc(rolled)
          await setLocalValue(STORAGE_KEY, rolled)
        }
      })
      .catch(() => {
        if (!cancelled) setDoc(emptyDoc())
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
      const parsed = todayDocSchema.safeParse(changes[STORAGE_KEY]?.newValue)
      if (parsed.success) setDoc(parsed.data)
    }
    browser.storage.onChanged.addListener(handler)
    return () => browser.storage.onChanged.removeListener(handler)
  }, [])

  const persist = useCallback(async (next: TodayDoc) => {
    setDoc(next)
    await setLocalValue(STORAGE_KEY, next)
  }, [])

  const addTask = useCallback(
    async (title: string) => {
      const trimmed = title.trim()
      if (!trimmed) return
      const now = Date.now()
      const task: Task = {
        id: crypto.randomUUID(),
        title: trimmed,
        done: false,
        createdAt: now,
        updatedAt: now,
      }
      await persist({ ...doc, tasks: [...doc.tasks, task] })
    },
    [doc, persist],
  )

  const toggleTask = useCallback(
    async (id: string) => {
      await persist({
        ...doc,
        tasks: doc.tasks.map((t) =>
          t.id === id ? { ...t, done: !t.done, updatedAt: Date.now() } : t,
        ),
      })
    },
    [doc, persist],
  )

  const removeTask = useCallback(
    async (id: string) => {
      await persist({ ...doc, tasks: doc.tasks.filter((t) => t.id !== id) })
    },
    [doc, persist],
  )

  const setFocus = useCallback(
    async (focus: string) => {
      await persist({ ...doc, focus })
    },
    [doc, persist],
  )

  return {
    tasks: doc.tasks,
    focus: doc.focus,
    loaded,
    addTask,
    toggleTask,
    removeTask,
    setFocus,
  }
}
