import browser from 'webextension-polyfill'
import { supabase } from './supabaseClient'
import { getLocalValue, setLocalValue } from './storage'
import { todayDocSchema, type Task } from './useTodos'
import { pinsDocSchema, type Pin } from './usePins'
import { calendarDocSchema, type CalendarEvent } from './useCalendarEvents'
import { settingsSchema } from './useSettings'

/**
 * M3 — Sinkronisasi Supabase (local-first).
 *
 * Prinsip: data lokal di chrome.storage adalah sumber tampilan setiap saat.
 * Engine ini hanya menyelaraskan salinan lokal <-> tabel Supabase milik
 * pengguna yang sedang login:
 * - Perubahan lokal (terdeteksi via storage.onChanged) di-push (debounce)
 * - Saat login / online / app dibuka, pull dulu lalu gabung per item:
 *   yang updated_at-nya lebih baru menang (last-write-wins)
 * - Penghapusan disebarkan sebagai tombstone (deleted_at), bukan DELETE SQL,
 *   agar device lain ikut menghilangkan item yang sama
 * - Semua kegagalan (tabel belum dibuat, offline, dll.) hanya dicatat ke
 *   console — UI tidak pernah rusak karena sync.
 */

const TODOS_KEY = 'yuiitab.today.v1'
const PINS_KEY = 'yuiitab.pins.v1'
const EVENTS_KEY = 'yuiitab.calendar.v1'
const SETTINGS_KEY = 'yuiitab.settings.v1'
const WATCHED_KEYS = new Set([TODOS_KEY, PINS_KEY, EVENTS_KEY, SETTINGS_KEY])

let started = false
let applyingRemote = false
let syncing = false
let queued = false
let currentUserId: string | null = null
let debounceTimer: number | null = null

const lastSynced = {
  todos: new Map<string, string>(),
  pins: new Map<string, string>(),
  events: new Map<string, string>(),
}

function todayKey(date = new Date()): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function iso(ms: number): string {
  return new Date(ms).toISOString()
}

function parseTime(value: unknown): number {
  const t = typeof value === 'string' ? Date.parse(value) : NaN
  return Number.isNaN(t) ? 0 : t
}

interface SyncItem {
  id: string
  updatedAt: number
}

async function syncEntity<T extends SyncItem>(opts: {
  table: 'todos' | 'pins' | 'calendar_events'
  userId: string
  localItems: T[]
  signature: (item: T) => string
  toRow: (item: T) => Record<string, unknown>
  fromRow: (row: Record<string, unknown>) => T
  synced: Map<string, string>
}): Promise<T[]> {
  // Supabase membatasi hasil 1000 baris per permintaan — ambil per halaman
  // agar sinkronisasi tetap benar untuk pengguna dengan data besar.
  const remoteRows: Array<Record<string, unknown>> = []
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase
      .from(opts.table)
      .select('*')
      .eq('user_id', opts.userId)
      .range(from, from + 999)
    if (error) throw error
    const rows = (data ?? []) as Array<Record<string, unknown>>
    remoteRows.push(...rows)
    if (rows.length < 1000) break
  }

  type AnyRow = Record<string, unknown> & { id: string; updated_at?: string; deleted_at?: string | null }
  const remoteMap = new Map<string, AnyRow>()
  for (const row of (remoteRows ?? []) as AnyRow[]) remoteMap.set(row.id, row)
  const localMap = new Map(opts.localItems.map((item) => [item.id, item]))

  const upserts: Record<string, unknown>[] = []

  // Penghapusan lokal atas item yang pernah tersinkron -> tombstone.
  const nowIso = iso(Date.now())
  for (const id of [...opts.synced.keys()]) {
    if (localMap.has(id)) continue
    const remote = remoteMap.get(id)
    if (remote && !remote.deleted_at) {
      upserts.push({ ...remote, deleted_at: nowIso, updated_at: nowIso })
    }
  }

  const merged: T[] = []
  for (const id of new Set([...localMap.keys(), ...remoteMap.keys()])) {
    const local = localMap.get(id)
    const remote = remoteMap.get(id)
    const remoteDeleted = Boolean(remote?.deleted_at)
    const remoteItem = remote && !remoteDeleted ? opts.fromRow(remote) : null

    if (local && !remote) {
      upserts.push(opts.toRow(local))
      merged.push(local)
    } else if (local && remoteDeleted) {
      if (local.updatedAt > parseTime(remote?.updated_at)) {
        upserts.push(opts.toRow(local))
        merged.push(local)
      }
      // Tombstone remote lebih baru: item hilang dari lokal.
    } else if (local && remoteItem) {
      if (opts.signature(local) === opts.signature(remoteItem)) {
        merged.push(local)
      } else if (local.updatedAt > remoteItem.updatedAt) {
        upserts.push(opts.toRow(local))
        merged.push(local)
      } else {
        merged.push(remoteItem)
      }
    } else if (!local && remoteItem) {
      merged.push(remoteItem)
    }
  }

  if (upserts.length > 0) {
    const { error: upsertError } = await supabase.from(opts.table).upsert(upserts)
    if (upsertError) throw upsertError
  }

  opts.synced.clear()
  for (const item of merged) opts.synced.set(item.id, opts.signature(item))
  return merged
}

function todoSignature(task: Task, day: string): string {
  return JSON.stringify([task.title, task.done, day, task.createdAt, task.updatedAt])
}

async function syncTodos(userId: string): Promise<void> {
  const doc = await getLocalValue(TODOS_KEY, todayDocSchema)
  const localTasks: Task[] = doc?.tasks ?? []
  const day = doc?.date ?? todayKey()
  const merged = await syncEntity<Task>({
    table: 'todos',
    userId,
    localItems: localTasks,
    signature: (task) => todoSignature(task, day),
    toRow: (task) => ({
      id: task.id,
      user_id: userId,
      title: task.title,
      done: task.done,
      day,
      created_at: iso(task.createdAt),
      updated_at: iso(task.updatedAt || task.createdAt),
      deleted_at: null,
    }),
    fromRow: (row) => ({
      id: String(row.id),
      title: String(row.title),
      done: Boolean(row.done),
      createdAt: parseTime(row.created_at),
      updatedAt: parseTime(row.updated_at),
    }),
    synced: lastSynced.todos,
  })
  const sorted = [...merged].sort((a, b) => a.createdAt - b.createdAt)
  applyingRemote = true
  try {
    await setLocalValue(TODOS_KEY, {
      version: 1,
      date: day,
      focus: doc?.focus ?? '',
      tasks: sorted,
    })
  } finally {
    applyingRemote = false
  }
}

async function syncPins(userId: string): Promise<void> {
  const doc = await getLocalValue(PINS_KEY, pinsDocSchema)
  const merged = await syncEntity<Pin>({
    table: 'pins',
    userId,
    localItems: doc?.pins ?? [],
    signature: (pin) =>
      JSON.stringify([pin.title, pin.url, pin.createdAt, pin.updatedAt, pin.sortOrder]),
    toRow: (pin) => ({
      id: pin.id,
      user_id: userId,
      title: pin.title,
      url: pin.url,
      sort_order: pin.sortOrder ?? 0,
      created_at: iso(pin.createdAt),
      updated_at: iso(pin.updatedAt),
      deleted_at: null,
    }),
    fromRow: (row) => ({
      id: String(row.id),
      title: String(row.title),
      url: String(row.url),
      createdAt: parseTime(row.created_at),
      updatedAt: parseTime(row.updated_at),
      sortOrder: typeof row.sort_order === 'number' ? row.sort_order : 0,
    }),
    synced: lastSynced.pins,
  })
  const sorted = [...merged].sort(
    (a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0) || a.createdAt - b.createdAt,
  )
  applyingRemote = true
  try {
    await setLocalValue(PINS_KEY, { version: 1, pins: sorted })
  } finally {
    applyingRemote = false
  }
}

async function syncEvents(userId: string): Promise<void> {
  const doc = await getLocalValue(EVENTS_KEY, calendarDocSchema)
  const merged = await syncEntity<CalendarEvent>({
    table: 'calendar_events',
    userId,
    localItems: doc?.events ?? [],
    signature: (e) => JSON.stringify([e.date, e.title, e.time ?? null, e.createdAt, e.updatedAt]),
    toRow: (e) => ({
      id: e.id,
      user_id: userId,
      event_date: e.date,
      title: e.title,
      event_time: e.time ?? null,
      created_at: iso(e.createdAt),
      updated_at: iso(e.updatedAt || e.createdAt),
      deleted_at: null,
    }),
    fromRow: (row) => ({
      id: String(row.id),
      date: String(row.event_date),
      title: String(row.title),
      ...(typeof row.event_time === 'string' && row.event_time ? { time: row.event_time } : {}),
      createdAt: parseTime(row.created_at),
      updatedAt: parseTime(row.updated_at),
    }),
    synced: lastSynced.events,
  })
  const sorted = [...merged].sort((a, b) => {
    if (a.date !== b.date) return a.date.localeCompare(b.date)
    const at = a.time ?? '99:99'
    const bt = b.time ?? '99:99'
    if (at !== bt) return at.localeCompare(bt)
    return a.createdAt - b.createdAt
  })
  applyingRemote = true
  try {
    await setLocalValue(EVENTS_KEY, { version: 1, events: sorted })
  } finally {
    applyingRemote = false
  }
}

export async function syncNow(): Promise<void> {
  if (!currentUserId) return
  if (syncing) {
    queued = true
    return
  }
  syncing = true
  const userId = currentUserId
  try {
    // Toggle M4 per kategori: kategori yang mati tidak di-pull maupun di-push.
    // Menyala kembali mengunggah susulan lewat syncNow berikutnya (termasuk
    // saat toggle diubah — settings ikut dipantau di bawah).
    const settings = await getLocalValue(SETTINGS_KEY, settingsSchema).catch(() => null)
    const syncTasksPins = settings?.syncTasksPins ?? true
    const syncCalendar = settings?.syncCalendar ?? false
    if (syncTasksPins) {
      await syncTodos(userId).catch((e) => console.warn('[YuiiTab sync] todos:', e))
      await syncPins(userId).catch((e) => console.warn('[YuiiTab sync] pins:', e))
    }
    if (syncCalendar) {
      await syncEvents(userId).catch((e) => console.warn('[YuiiTab sync] calendar:', e))
    }
  } finally {
    syncing = false
    if (queued) {
      queued = false
      scheduleSync(300)
    }
  }
}

function scheduleSync(delayMs = 800): void {
  if (debounceTimer !== null) window.clearTimeout(debounceTimer)
  debounceTimer = window.setTimeout(() => {
    debounceTimer = null
    void syncNow()
  }, delayMs)
}

export function startSyncEngine(): void {
  if (started) return
  started = true

  // Hanya berlangganan onAuthStateChange (event INITIAL_SESSION membawa sesi
  // awal) — sengaja tanpa getSession() tambahan agar tidak memicu refresh
  // token berulang dari banyak tab sekaligus.
  supabase.auth.onAuthStateChange((event, session) => {
    if (event === 'SIGNED_OUT') {
      console.warn('[YuiiTab sync] sesi berakhir (SIGNED_OUT)')
    }
    const userId = session?.user.id ?? null
    if (!userId) {
      currentUserId = null
      lastSynced.todos.clear()
      lastSynced.pins.clear()
      lastSynced.events.clear()
      return
    }
    currentUserId = userId
    void syncNow()
  })

  browser.storage.onChanged.addListener((changes, areaName) => {
    if (areaName !== 'local' || applyingRemote) return
    if (Object.keys(changes).some((key) => WATCHED_KEYS.has(key))) {
      scheduleSync()
    }
  })

  window.addEventListener('online', () => scheduleSync(500))
}
