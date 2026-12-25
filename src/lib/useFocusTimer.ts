import { useCallback, useEffect, useRef, useState } from 'react'
import { z } from 'zod'
import { getLocalValue, setLocalValue } from './storage'

const STORAGE_KEY = 'yuiitab.focusTimer.v1'

const timerSchema = z.object({
  version: z.literal(1),
  date: z.string(),
  accumulatedSec: z.number().int().min(0),
  runningSince: z.number().nullable(),
})
type TimerState = z.infer<typeof timerSchema>

function todayKey(date = new Date()): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

const emptyState = (): TimerState => ({
  version: 1,
  date: todayKey(),
  accumulatedSec: 0,
  runningSince: null,
})

/**
 * Timer fokus harian ala Momentum ("0m Focused Today"):
 * klik untuk mulai/jeda, akumulasi detik tersimpan per hari di storage lokal.
 */
export function useFocusTimer() {
  const [state, setState] = useState<TimerState>(emptyState)
  const [now, setNow] = useState(() => Date.now())
  const loadedRef = useRef(false)

  useEffect(() => {
    let cancelled = false
    getLocalValue(STORAGE_KEY, timerSchema)
      .then((stored) => {
        if (cancelled) return
        if (stored && stored.date === todayKey()) {
          setState(stored)
        }
        loadedRef.current = true
      })
      .catch(() => {
        loadedRef.current = true
      })
    return () => {
      cancelled = true
    }
  }, [])

  const running = state.runningSince !== null

  useEffect(() => {
    if (!running) return
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [running])

  const elapsedSec =
    state.accumulatedSec +
    (state.runningSince ? Math.max(0, Math.floor((now - state.runningSince) / 1000)) : 0)

  const toggle = useCallback(async () => {
    const base: TimerState =
      state.date === todayKey() ? state : emptyState()
    const next: TimerState = base.runningSince
      ? {
          ...base,
          accumulatedSec:
            base.accumulatedSec +
            Math.max(0, Math.floor((Date.now() - base.runningSince) / 1000)),
          runningSince: null,
        }
      : { ...base, runningSince: Date.now() }
    setState(next)
    setNow(Date.now())
    await setLocalValue(STORAGE_KEY, next)
  }, [state])

  return { elapsedSec, running, toggle }
}

export function formatFocusDuration(totalSec: number): string {
  const minutes = Math.floor(totalSec / 60)
  if (minutes < 60) return `${minutes}m`
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  return rest === 0 ? `${hours}j` : `${hours}j ${rest}m`
}
