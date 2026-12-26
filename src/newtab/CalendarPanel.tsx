import { useEffect, useMemo, useRef, useState } from 'react'
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Plus, Trash2 } from 'lucide-react'
import { z } from 'zod'
import { idHolidays } from '../data/idHolidays'
import { intlTag, useLanguage } from '../lib/i18n'
import { getLocalValue, setLocalValue } from '../lib/storage'
import { dateKeyOf, type CalendarEvent } from '../lib/useCalendarEvents'

const COLLAPSED_KEY = 'yuiitab.calendarCollapsed.v1'
const collapsedSchema = z.boolean()

interface CalendarPanelProps {
  events: CalendarEvent[]
  onAdd: (date: string, title: string, time?: string) => Promise<unknown>
  onRemove: (id: string) => Promise<unknown>
  /** Meningkat setiap kali widget tanggal diklik — sinyal untuk membuka panel. */
  openSignal: number
}

/**
 * Panel kalender yang mengembara di kolom kanan, tepat di atas panel tugas.
 * Bisa diciutkan menjadi bar judul; status ciut tersimpan lokal.
 */
export default function CalendarPanel({ events, onAdd, onRemove, openSignal }: CalendarPanelProps) {
  const { t, locale } = useLanguage()
  const intl = intlTag(locale)
  const [today] = useState(() => new Date())
  const todayKey = dateKeyOf(today)
  const [cursor, setCursor] = useState(() => new Date(today.getFullYear(), today.getMonth(), 1))
  const [selectedKey, setSelectedKey] = useState(todayKey)
  const [draftTitle, setDraftTitle] = useState('')
  const [draftTime, setDraftTime] = useState('')
  const [collapsed, setCollapsed] = useState(false)
  const [prevSignal, setPrevSignal] = useState(openSignal)
  const loadedRef = useRef(false)

  useEffect(() => {
    let cancelled = false
    getLocalValue(COLLAPSED_KEY, collapsedSchema)
      .then((stored) => {
        if (cancelled) return
        loadedRef.current = true
        if (stored !== null) setCollapsed(stored)
      })
      .catch(() => {
        loadedRef.current = true
      })
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    if (loadedRef.current) {
      void setLocalValue(COLLAPSED_KEY, collapsed)
    }
  }, [collapsed])

  // Sinyal dari widget tanggal: buka panel (pola adjust-state-during-render).
  if (openSignal !== prevSignal) {
    setPrevSignal(openSignal)
    if (openSignal > 0) setCollapsed(false)
  }

  const eventsByDate = useMemo(() => {
    const map = new Map<string, CalendarEvent[]>()
    for (const event of events) {
      const list = map.get(event.date) ?? []
      list.push(event)
      map.set(event.date, list)
    }
    return map
  }, [events])

  const cells = useMemo(() => {
    const year = cursor.getFullYear()
    const month = cursor.getMonth()
    const first = new Date(year, month, 1)
    const startOffset = first.getDay()
    const start = new Date(year, month, 1 - startOffset)
    return Array.from({ length: 42 }, (_, i) => {
      const date = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i)
      return {
        date,
        key: dateKeyOf(date),
        inMonth: date.getMonth() === month,
        isSunday: date.getDay() === 0,
      }
    })
  }, [cursor])

  const weekdayLabels = useMemo(() => {
    return Array.from({ length: 7 }, (_, i) =>
      new Intl.DateTimeFormat(intl, { weekday: 'narrow' }).format(new Date(2023, 0, 1 + i)),
    )
  }, [intl])

  const monthLabel = new Intl.DateTimeFormat(intl, { month: 'long', year: 'numeric' }).format(cursor)
  const selectedHoliday = idHolidays[selectedKey]
  const selectedEvents = eventsByDate.get(selectedKey) ?? []
  const selectedDate = useMemo(() => {
    const [y, m, d] = selectedKey.split('-').map(Number)
    return new Date(y, (m ?? 1) - 1, d ?? 1)
  }, [selectedKey])
  const selectedLabel = new Intl.DateTimeFormat(intl, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(selectedDate)
  const hijriLabel = useMemo(() => {
    try {
      return new Intl.DateTimeFormat(`${intl}-u-ca-islamic`, {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      }).format(selectedDate)
    } catch {
      return null
    }
  }, [intl, selectedDate])

  function shiftMonth(delta: number) {
    setCursor((c) => new Date(c.getFullYear(), c.getMonth() + delta, 1))
  }

  function goToday() {
    setCursor(new Date(today.getFullYear(), today.getMonth(), 1))
    setSelectedKey(todayKey)
  }

  async function handleAdd(event: React.FormEvent) {
    event.preventDefault()
    if (!draftTitle.trim()) return
    await onAdd(selectedKey, draftTitle, draftTime || undefined)
    setDraftTitle('')
    setDraftTime('')
  }

  return (
    <section
      className="glass-panel w-[340px] max-w-[calc(100vw-2.5rem)] rounded-2xl p-4 shadow-xl"
      aria-label={t.calendarTitle}
    >
      <header className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1">
          <button
            type="button"
            onClick={() => shiftMonth(-1)}
            aria-label={t.prevMonth}
            className="rounded-full p-1.5 text-white/80 transition hover:bg-white/15 hover:text-white"
          >
            <ChevronLeft size={16} />
          </button>
          <h2 className="min-w-0 truncate text-sm font-semibold capitalize">{monthLabel}</h2>
          <button
            type="button"
            onClick={() => shiftMonth(1)}
            aria-label={t.nextMonth}
            className="rounded-full p-1.5 text-white/80 transition hover:bg-white/15 hover:text-white"
          >
            <ChevronRight size={16} />
          </button>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={goToday}
            className="rounded-full bg-white/10 px-3 py-1.5 text-xs font-semibold transition hover:bg-white/20"
          >
            {t.goToday}
          </button>
          <button
            type="button"
            onClick={() => setCollapsed((v) => !v)}
            aria-label={collapsed ? t.calendarExpand : t.calendarCollapse}
            aria-expanded={!collapsed}
            className="rounded-full p-1.5 text-white/75 transition hover:bg-white/15 hover:text-white"
          >
            {collapsed ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
          </button>
        </div>
      </header>

      {collapsed ? null : (
        <>
          <div className="mt-3 grid grid-cols-7 text-center">
            {weekdayLabels.map((label, i) => (
              <span
                key={i}
                className={`pb-1 text-[11px] font-semibold ${i === 0 ? 'text-red-300' : 'text-white/55'}`}
              >
                {label}
              </span>
            ))}
            {cells.map((cell) => {
              const holiday = idHolidays[cell.key]
              const isToday = cell.key === todayKey
              const isSelected = cell.key === selectedKey
              const dayEvents = eventsByDate.get(cell.key) ?? []
              return (
                <button
                  key={cell.key}
                  type="button"
                  onClick={() => setSelectedKey(cell.key)}
                  aria-label={cell.key}
                  aria-pressed={isSelected}
                  className={`relative flex h-9 flex-col items-center justify-center gap-0.5 rounded-lg text-[13px] transition ${
                    isToday
                      ? 'bg-white font-bold text-gray-900'
                      : isSelected
                        ? 'ring-2 ring-emerald-300'
                        : 'hover:bg-white/10'
                  } ${!cell.inMonth ? 'opacity-35' : ''} ${
                    !isToday && (holiday || cell.isSunday)
                      ? 'font-semibold text-red-300'
                      : isToday
                        ? ''
                        : 'text-white/90'
                  }`}
                >
                  {cell.date.getDate()}
                  {dayEvents.length > 0 ? (
                    <span className="flex items-center gap-0.5">
                      {dayEvents.slice(0, 3).map((event) => (
                        <span
                          key={event.id}
                          className={`h-1 w-1 rounded-full ${isToday ? 'bg-gray-700' : 'bg-emerald-300'}`}
                        />
                      ))}
                    </span>
                  ) : (
                    <span className="h-1" />
                  )}
                </button>
              )
            })}
          </div>

          <div className="mt-3 border-t border-white/10 pt-3">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-semibold">{selectedLabel}</h3>
              {selectedHoliday ? (
                <span className="rounded-full bg-red-500/25 px-2.5 py-0.5 text-[11px] font-semibold text-red-200 ring-1 ring-red-300/40">
                  {t.nationalHoliday}: {selectedHoliday}
                </span>
              ) : null}
            </div>
            {hijriLabel ? <p className="mt-1 text-xs text-white/55">{hijriLabel}</p> : null}

            <ul className="scroll-slim mt-2.5 max-h-32 space-y-1.5 overflow-y-auto pr-1">
              {selectedEvents.map((event) => (
                <li
                  key={event.id}
                  className="group flex items-center gap-2.5 rounded-lg bg-white/5 px-2.5 py-2"
                >
                  <span className="w-12 shrink-0 text-xs text-white/60 tabular-nums">{event.time ?? '--:--'}</span>
                  <span className="min-w-0 flex-1 truncate text-sm">{event.title}</span>
                  <button
                    type="button"
                    onClick={() => void onRemove(event.id)}
                    aria-label={t.deleteEvent}
                    title={t.deleteEvent}
                    className="shrink-0 rounded p-1 text-white/60 opacity-0 transition group-hover:opacity-100 hover:bg-red-500/30 hover:text-white"
                  >
                    <Trash2 size={13} />
                  </button>
                </li>
              ))}
              {selectedEvents.length === 0 ? (
                <li className="rounded-lg bg-white/5 px-2.5 py-2 text-sm text-white/55">{t.noEventsOnDate}</li>
              ) : null}
            </ul>

            <form onSubmit={handleAdd} className="mt-2.5 flex items-center gap-2">
              <input
                value={draftTitle}
                onChange={(e) => setDraftTitle(e.target.value)}
                placeholder={t.addEventPlaceholder}
                className="min-w-0 flex-1 rounded-full bg-white/10 px-3.5 py-2 text-sm text-white outline-none placeholder:text-white/50 focus:bg-white/15"
                aria-label={t.addEventPlaceholder}
              />
              <input
                type="time"
                value={draftTime}
                onChange={(e) => setDraftTime(e.target.value)}
                className="w-24 shrink-0 rounded-full bg-white/10 px-2.5 py-2 text-sm text-white outline-none [color-scheme:dark] focus:bg-white/15"
                aria-label={t.eventTimeAria}
              />
              <button
                type="submit"
                disabled={!draftTitle.trim()}
                aria-label={t.add}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-gray-800 transition hover:bg-gray-100 disabled:opacity-40"
              >
                <Plus size={16} />
              </button>
            </form>
          </div>
        </>
      )}
    </section>
  )
}
