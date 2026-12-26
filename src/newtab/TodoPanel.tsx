import { useEffect, useState } from 'react'
import { CheckSquare, ChevronDown, Plus, X } from 'lucide-react'
import { z } from 'zod'
import { getLocalValue, setLocalValue } from '../lib/storage'
import { fmt, useLanguage } from '../lib/i18n'
import type { Task } from '../lib/useTodos'

const COLLAPSED_KEY = 'yuiitab.tasksCollapsed.v1'
const collapsedSchema = z.boolean()

interface TodoPanelProps {
  tasks: Task[]
  onAdd: (title: string) => Promise<unknown>
  onToggle: (id: string) => Promise<unknown>
  onRemove: (id: string) => Promise<unknown>
}

export default function TodoPanel({ tasks, onAdd, onToggle, onRemove }: TodoPanelProps) {
  const { t } = useLanguage()
  const [draft, setDraft] = useState('')
  const [collapsed, setCollapsed] = useState(false)
  const remaining = tasks.filter((t) => !t.done).length

  useEffect(() => {
    let cancelled = false
    getLocalValue(COLLAPSED_KEY, collapsedSchema)
      .then((stored) => {
        if (!cancelled && stored !== null) setCollapsed(stored)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [])

  async function setCollapsedPersisted(value: boolean) {
    setCollapsed(value)
    await setLocalValue(COLLAPSED_KEY, value)
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault()
    if (!draft.trim()) return
    await onAdd(draft)
    setDraft('')
  }

  if (collapsed) {
    return (
      <button
        type="button"
        onClick={() => void setCollapsedPersisted(false)}
        className="glass-panel relative z-10 flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium shadow-lg transition hover:bg-black/55"
        aria-label={t.expandTasks}
      >
        <CheckSquare size={19} />
        <span>{t.tasksTitle}</span>
        {remaining > 0 ? (
          <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-emerald-400/90 px-1 text-[11px] font-bold text-black">
            {remaining}
          </span>
        ) : null}
      </button>
    )
  }

  return (
    <section className="glass-panel relative z-10 w-[420px] max-w-[calc(100vw-2.5rem)] rounded-2xl p-[18px] shadow-2xl">
      <header className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <CheckSquare size={19} />
          <h2 className="text-[17px] font-semibold">{t.tasksTitle}</h2>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-[13px] text-white/60 tabular-nums">{fmt(t.tasksRemaining, { count: remaining })}</span>
          <button
            type="button"
            onClick={() => void setCollapsedPersisted(true)}
            aria-label={t.collapseTasks}
            className="rounded-full p-1 text-white/70 transition hover:bg-white/15 hover:text-white"
          >
            <ChevronDown size={16} />
          </button>
        </div>
      </header>

      <ul className="scroll-slim todo-list mt-3 max-h-60 space-y-1 overflow-y-auto pr-1">
        {tasks.map((task) => (
          <li
            key={task.id}
            className="group flex items-start gap-2.5 rounded-lg px-2 py-1.5 transition hover:bg-white/10"
          >
            <button
              type="button"
              role="checkbox"
              aria-checked={task.done}
              aria-label={task.title}
              onClick={() => void onToggle(task.id)}
              className={`mt-0.5 flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded border text-[11px] leading-none transition ${
                task.done
                  ? 'border-emerald-400 bg-emerald-400/80 text-white'
                  : 'border-white/50 hover:border-white'
              }`}
            >
              {task.done ? '✓' : ''}
            </button>
            <span
              className={`min-w-0 flex-1 text-[17px] ${
                task.done ? 'text-white/50 line-through' : 'text-white/95'
              }`}
            >
              {task.title}
            </span>
            <button
              type="button"
              onClick={() => void onRemove(task.id)}
              aria-label={t.delete}
              className="shrink-0 rounded p-0.5 opacity-0 transition group-hover:opacity-80 hover:opacity-100"
            >
              <X size={14} />
            </button>
          </li>
        ))}
        {tasks.length === 0 ? (
          <li className="px-2 py-1 text-sm text-white/60">{t.noTasks}</li>
        ) : null}
      </ul>

      <form onSubmit={handleSubmit} className="mt-2 flex items-center gap-2 px-2">
        <Plus size={16} className="shrink-0 text-white/70" />
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={t.addTaskPlaceholder}
          className="w-full bg-transparent text-[15px] text-white outline-none placeholder:text-white/50"
          aria-label="Tugas baru"
        />
      </form>
    </section>
  )
}
