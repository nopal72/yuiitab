import { z } from 'zod'
import browser from 'webextension-polyfill'
import { getLocalValue, setLocalValue } from './storage'
import { settingsSchema, type Settings } from './useSettings'
import { todayDocSchema, type Task } from './useTodos'
import { pinsDocSchema, type Pin } from './usePins'
import { calendarDocSchema, dateKeyOf, type CalendarEvent } from './useCalendarEvents'

const SETTINGS_KEY = 'yuiitab.settings.v1'
const TODOS_KEY = 'yuiitab.today.v1'
const PINS_KEY = 'yuiitab.pins.v1'
const EVENTS_KEY = 'yuiitab.calendar.v1'
const EQ_KEY = 'yuiitab.eq.v1'

const eqSchema = z.object({
  presetId: z.string(),
  bands: z.array(z.number()).length(5),
})

const backupSchema = z.object({
  version: z.literal(1),
  exportedAt: z.string(),
  settings: settingsSchema,
  todos: todayDocSchema,
  pins: pinsDocSchema,
  calendarEvents: calendarDocSchema,
  eq: eqSchema.nullable(),
})
export type BackupData = z.infer<typeof backupSchema>
export type BackupMode = 'merge' | 'replace'

/**
 * Ekspor/import HANYA data teks (pengaturan, tugas, pin, kegiatan, EQ).
 * Foto dan berkas musik tidak pernah ikut — keduanya tetap lokal di device.
 */
export async function buildBackup(): Promise<BackupData> {
  const [settingsDoc, todosDoc, pinsDoc, eventsDoc, eqDoc] = await Promise.all([
    getLocalValue(SETTINGS_KEY, settingsSchema).catch(() => null),
    getLocalValue(TODOS_KEY, todayDocSchema).catch(() => null),
    getLocalValue(PINS_KEY, pinsDocSchema).catch(() => null),
    getLocalValue(EVENTS_KEY, calendarDocSchema).catch(() => null),
    getLocalValue(EQ_KEY, eqSchema).catch(() => null),
  ])

  const settings: Settings =
    settingsDoc ??
    ({
      version: 5,
      showSearch: true,
      theme: 'alam',
      layout: 'klasik',
      language: 'id',
      syncTasksPins: true,
      syncCalendar: false,
    } satisfies Settings)

  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    settings: { ...settings, version: 5 },
    todos: todosDoc ?? { version: 1, date: dateKeyOf(new Date()), focus: '', tasks: [] },
    pins: pinsDoc ?? { version: 1, pins: [] },
    calendarEvents: eventsDoc ?? { version: 1, events: [] },
    eq: eqDoc ? { presetId: eqDoc.presetId, bands: eqDoc.bands } : null,
  }
}

export function downloadBackup(data: BackupData): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  const stamp = new Date().toISOString().slice(0, 10)
  anchor.href = url
  anchor.download = `yuiitab-export-${stamp}.json`
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export async function parseBackupFile(file: File): Promise<BackupData> {
  // Data backup teks yang sah berukuran belasan KB — tolak sisanya agar
  // berkas besar tidak menghabiskan memori/storage saat diuraikan.
  if (file.size > 2_000_000) {
    throw new Error('Berkas backup tidak valid untuk YuiiTab.')
  }
  const text = await file.text()
  const parsed = backupSchema.safeParse(JSON.parse(text) as unknown)
  if (!parsed.success) {
    throw new Error('Berkas backup tidak valid untuk YuiiTab.')
  }
  return parsed.data
}

function mergeById<T extends { id: string; updatedAt?: number; createdAt: number }>(
  local: T[],
  incoming: T[],
): T[] {
  const map = new Map(local.map((item) => [item.id, item]))
  for (const item of incoming) {
    const current = map.get(item.id)
    if (!current) {
      map.set(item.id, item)
      continue
    }
    const currentTime = current.updatedAt ?? current.createdAt
    const incomingTime = item.updatedAt ?? item.createdAt
    if (incomingTime >= currentTime) map.set(item.id, item)
  }
  return [...map.values()]
}

export async function applyBackup(data: BackupData, mode: BackupMode): Promise<void> {
  const [settingsDoc, todosDoc, pinsDoc, eventsDoc] = await Promise.all([
    getLocalValue(SETTINGS_KEY, settingsSchema).catch(() => null),
    getLocalValue(TODOS_KEY, todayDocSchema).catch(() => null),
    getLocalValue(PINS_KEY, pinsDocSchema).catch(() => null),
    getLocalValue(EVENTS_KEY, calendarDocSchema).catch(() => null),
  ])

  const settings: Settings = { ...data.settings, version: 5 }
  if (mode === 'merge' && settingsDoc) {
    // Toggle sinkron lokal dipertahankan agar impor tidak diam-diam mengubah privasi.
    settings.syncTasksPins = settingsDoc.syncTasksPins
    settings.syncCalendar = settingsDoc.syncCalendar
  }
  if (mode === 'replace' || !settingsDoc) {
    await setLocalValue(SETTINGS_KEY, settings)
  } else {
    await setLocalValue(SETTINGS_KEY, { ...settingsDoc, ...settings, syncTasksPins: settingsDoc.syncTasksPins, syncCalendar: settingsDoc.syncCalendar })
  }

  const mergedTasks =
    mode === 'replace' || !todosDoc
      ? data.todos.tasks
      : mergeById<Task>(todosDoc.tasks, data.todos.tasks)
  const nextDate =
    mode === 'replace' || !todosDoc
      ? data.todos.date
      : todosDoc.date >= data.todos.date
        ? todosDoc.date
        : data.todos.date
  await setLocalValue(TODOS_KEY, {
    version: 1,
    date: nextDate,
    focus: mode === 'replace' ? data.todos.focus : todosDoc?.focus || data.todos.focus,
    tasks: [...mergedTasks].sort((a, b) => a.createdAt - b.createdAt),
  })

  const mergedPins =
    mode === 'replace' || !pinsDoc
      ? data.pins.pins
      : mergeById<Pin>(pinsDoc.pins, data.pins.pins)
  const sortedPins = [...mergedPins]
    .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0) || a.createdAt - b.createdAt)
    .map((pin, index) => ({ ...pin, sortOrder: index }))
  await setLocalValue(PINS_KEY, { version: 1, pins: sortedPins })

  const mergedEvents =
    mode === 'replace' || !eventsDoc
      ? data.calendarEvents.events
      : mergeById<CalendarEvent>(eventsDoc.events, data.calendarEvents.events)
  await setLocalValue(EVENTS_KEY, {
    version: 1,
    events: [...mergedEvents].sort((a, b) =>
      a.date === b.date ? a.createdAt - b.createdAt : a.date.localeCompare(b.date),
    ),
  })

  if (data.eq) {
    await setLocalValue(EQ_KEY, data.eq)
  }
}

function deleteDatabase(name: string): Promise<void> {
  return new Promise((resolve) => {
    const request = indexedDB.deleteDatabase(name)
    request.onsuccess = () => resolve()
    request.onerror = () => resolve()
    request.onblocked = () => {
      // Ada koneksi terbuka; coba lagi sekali setelah jeda singkat.
      window.setTimeout(() => resolve(), 500)
    }
  })
}

/**
 * Hapus seluruh data lokal YuiiTab (storage extension + IndexedDB foto/musik).
 * Sesi login Supabase (kunci sb-*) dipertahankan agar pengguna tidak ter-logout
 * karena bersih-bersih ini. Panggil location.reload() setelahnya di UI.
 */
export async function clearLocalData(): Promise<void> {
  const all = await browser.storage.local.get(null).catch(() => ({}))
  const keys = Object.keys(all).filter(
    (key) => key.startsWith('yuiitab.') && !key.startsWith('sb-'),
  )
  if (keys.length > 0) {
    await browser.storage.local.remove(keys)
  }
  try {
    for (const key of Object.keys(window.localStorage)) {
      if (key.startsWith('yuiitab.')) window.localStorage.removeItem(key)
    }
  } catch {
    // localStorage tidak tersedia (extension page tertentu) — abaikan.
  }
  await Promise.all([
    deleteDatabase('yuiitab-photos'),
    deleteDatabase('yuiitab-music'),
  ])
}
