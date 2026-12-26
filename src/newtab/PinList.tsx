import { useEffect, useState } from 'react'
import { ChevronDown, ChevronRight, Link2, Pencil, Plus, X } from 'lucide-react'
import { z } from 'zod'
import { getLocalValue, setLocalValue } from '../lib/storage'
import { useLanguage } from '../lib/i18n'
import type { Pin } from '../lib/usePins'

const OPEN_KEY = 'yuiitab.linksOpen.v1'
const openSchema = z.boolean()

/** Slug Simple Icons untuk domain yang dikenal, agar ikonnya glyph putih bersih seperti Momentum. */
const brandSlugs: Array<{ domain: string; slug: string }> = [
  { domain: 'youtube.com', slug: 'youtube' },
  { domain: 'mail.google.com', slug: 'gmail' },
  { domain: 'gmail.com', slug: 'gmail' },
  { domain: 'drive.google.com', slug: 'googledrive' },
  { domain: 'github.com', slug: 'github' },
  { domain: 'web.whatsapp.com', slug: 'whatsapp' },
  { domain: 'whatsapp.com', slug: 'whatsapp' },
  { domain: 'facebook.com', slug: 'facebook' },
  { domain: 'instagram.com', slug: 'instagram' },
  { domain: 'x.com', slug: 'x' },
  { domain: 'twitter.com', slug: 'x' },
  { domain: 'chatgpt.com', slug: 'chatgpt' },
  { domain: 'notion.so', slug: 'notion' },
  { domain: 'notion.com', slug: 'notion' },
  { domain: 'gemini.google.com', slug: 'googlegemini' },
  { domain: 'google.com', slug: 'google' },
]

function brandSlugForHost(host: string): string | null {
  const found = brandSlugs.find(
    (entry) => host === entry.domain || host.endsWith(`.${entry.domain}`),
  )
  return found?.slug ?? null
}

type IconStage = 'brand' | 'favicon' | 'letter'

function PinItem({
  pin,
  compact,
  isDragging,
  dropIndicator,
  onEdit,
  onRemove,
  onDragStart,
  onDragOver,
  onDrop,
  onDragEnd,
}: {
  pin: Pin
  compact: boolean
  isDragging: boolean
  dropIndicator: 'before' | 'after' | null
  onEdit: () => void
  onRemove: () => void
  onDragStart: (event: React.DragEvent) => void
  onDragOver: (event: React.DragEvent) => void
  onDrop: (event: React.DragEvent) => void
  onDragEnd: () => void
}) {
  const { t } = useLanguage()
  const host = (() => {
    try {
      return new URL(pin.url).hostname
    } catch {
      return pin.url
    }
  })()
  const brandSlug = brandSlugForHost(host)
  const [stage, setStage] = useState<IconStage>(brandSlug ? 'brand' : 'favicon')
  const initial = (pin.title.trim()[0] ?? '?').toUpperCase()

  return (
    <div
      draggable
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDrop={onDrop}
      onDragEnd={onDragEnd}
      className={`group relative flex cursor-grab items-center gap-2.5 rounded-lg px-2 py-[5px] transition hover:bg-white/5 active:cursor-grabbing ${
        isDragging ? 'opacity-40' : ''
      }`}
    >
      {dropIndicator === 'before' ? (
        <span className="absolute -top-[3px] right-2 left-2 h-[3px] rounded-full bg-emerald-300" aria-hidden />
      ) : null}
      {dropIndicator === 'after' ? (
        <span className="absolute -bottom-[3px] right-2 left-2 h-[3px] rounded-full bg-emerald-300" aria-hidden />
      ) : null}
      <a
        href={pin.url}
        rel="noopener noreferrer"
        draggable={false}
        className="flex min-w-0 flex-1 items-center justify-center gap-2.5 lg:justify-start"
        title={pin.url}
      >
        <span className="relative flex h-[18px] w-[18px] shrink-0 items-center justify-center text-[11px] font-bold text-white">
          {stage === 'letter' ? initial : null}
          {stage === 'brand' && brandSlug ? (
            <img
              src={`https://cdn.simpleicons.org/${brandSlug}/ffffff`}
              alt=""
              className="absolute inset-0 h-full w-full object-contain"
              draggable={false}
              onError={() => setStage('favicon')}
            />
          ) : null}
          {stage === 'favicon' ? (
            <img
              src={`https://www.google.com/s2/favicons?domain=${encodeURIComponent(host)}&sz=64`}
              alt=""
              className="absolute inset-0 h-full w-full object-contain"
              style={{ filter: 'grayscale(1) brightness(1.3) contrast(1.05)' }}
              draggable={false}
              onError={() => setStage('letter')}
            />
          ) : null}
        </span>
        <span className={`truncate text-base text-white/95 ${compact ? 'hidden' : 'hidden lg:block'}`}>
          {pin.title}
        </span>
      </a>
      <button
        type="button"
        onClick={onEdit}
        aria-label={t.edit}
        className={`shrink-0 rounded p-0.5 text-white/60 opacity-0 transition group-hover:opacity-90 hover:text-white ${compact ? 'hidden' : 'hidden lg:block'}`}
      >
        <Pencil size={12} />
      </button>
      <button
        type="button"
        onClick={onRemove}
        aria-label={t.delete}
        className={`shrink-0 rounded p-0.5 text-white/60 opacity-0 transition group-hover:opacity-90 hover:text-white ${compact ? 'hidden' : 'hidden lg:block'}`}
      >
        <X size={13} />
      </button>
    </div>
  )
}

function PinForm({
  initialTitle,
  initialUrl,
  submitLabel,
  onSubmit,
  onCancel,
}: {
  initialTitle: string
  initialUrl: string
  submitLabel: string
  onSubmit: (title: string, url: string) => Promise<unknown>
  onCancel: () => void
}) {
  const { t } = useLanguage()
  const [title, setTitle] = useState(initialTitle)
  const [url, setUrl] = useState(initialUrl)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await onSubmit(title, url)
      onCancel()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'URL tidak valid.')
    } finally {
      setBusy(false)
    }
  }

  const inputClass =
    'w-full rounded-xl bg-white/10 px-2.5 py-2 text-sm text-white placeholder-white/50 outline-none focus:bg-white/20'

  return (
    <form onSubmit={handleSubmit} className="space-y-2 rounded-xl bg-black/40 p-3 backdrop-blur">
      <input
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder={t.pinTitlePlaceholder}
        className={inputClass}
        autoFocus
      />
      <input
        value={url}
        onChange={(e) => setUrl(e.target.value)}
        placeholder={t.pinUrlPlaceholder}
        className={inputClass}
        inputMode="url"
      />
      {error ? <p className="text-xs text-red-300">{error}</p> : null}
      <div className="flex gap-2">
        <button
          type="submit"
          disabled={busy || !url.trim()}
          className="flex-1 rounded-full bg-white px-3 py-2 text-xs font-semibold text-gray-800 transition hover:bg-gray-100 disabled:opacity-50"
        >
          {submitLabel}
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="rounded-full bg-white/15 px-3 py-2 text-xs font-medium transition hover:bg-white/25"
        >
          {t.cancel}
        </button>
      </div>
    </form>
  )
}

interface PinListProps {
  pins: Pin[]
  forceCompact?: boolean
  onAdd: (title: string, url: string) => Promise<unknown>
  onUpdate: (id: string, title: string, url: string) => Promise<unknown>
  onRemove: (id: string) => Promise<unknown>
  onMove: (dragId: string, targetId: string, before: boolean) => Promise<unknown>
}

export default function PinList({ pins, forceCompact = false, onAdd, onUpdate, onRemove, onMove }: PinListProps) {
  const { t } = useLanguage()
  const [adding, setAdding] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [dragId, setDragId] = useState<string | null>(null)
  const [dropTarget, setDropTarget] = useState<{ id: string; before: boolean } | null>(null)
  const [open, setOpen] = useState(true)

  useEffect(() => {
    let cancelled = false
    getLocalValue(OPEN_KEY, openSchema)
      .then((stored) => {
        if (!cancelled && stored !== null) setOpen(stored)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [])

  async function toggleOpen() {
    const next = !open
    setOpen(next)
    if (!next) {
      setAdding(false)
      setEditingId(null)
    }
    await setLocalValue(OPEN_KEY, next)
  }

  return (
    <aside className={`relative z-10 ${forceCompact ? 'w-14' : 'w-14 lg:w-52'}`}>
      <button
        type="button"
        onClick={() => void toggleOpen()}
        aria-expanded={open}
        className="flex items-start gap-1.5 rounded-lg px-1 py-1 text-white/90 transition hover:bg-white/10"
      >
        <span className="flex w-11 flex-col items-center gap-1">
          <Link2 size={20} />
          <span className={`text-[11px] leading-none ${forceCompact ? 'hidden' : 'hidden lg:block'}`}>{t.linksTitle}</span>
        </span>
        {open ? (
          <ChevronDown size={14} className="mt-1 opacity-70" />
        ) : (
          <ChevronRight size={14} className="mt-1 opacity-70" />
        )}
      </button>
      {open ? (
        <>
          <nav className="scroll-slim mt-2 max-h-[58vh] space-y-0.5 overflow-y-auto pr-1">
            {pins.map((pin) => (
              <div key={pin.id}>
                <PinItem
                  pin={pin}
                  compact={forceCompact}
                  isDragging={dragId === pin.id}
                  dropIndicator={dropTarget?.id === pin.id ? (dropTarget.before ? 'before' : 'after') : null}
                  onDragStart={(e) => {
                    e.dataTransfer.setData('text/plain', pin.id)
                    e.dataTransfer.effectAllowed = 'move'
                    setDragId(pin.id)
                  }}
                  onDragOver={(e) => {
                    e.preventDefault()
                    e.dataTransfer.dropEffect = 'move'
                    if (!dragId || dragId === pin.id) {
                      setDropTarget(null)
                      return
                    }
                    const rect = e.currentTarget.getBoundingClientRect()
                    const before = e.clientY < rect.top + rect.height / 2
                    setDropTarget((prev) =>
                      prev?.id === pin.id && prev.before === before ? prev : { id: pin.id, before },
                    )
                  }}
                  onDrop={(e) => {
                    e.preventDefault()
                    if (dragId && dragId !== pin.id && dropTarget?.id === pin.id) {
                      void onMove(dragId, pin.id, dropTarget.before)
                    }
                    setDragId(null)
                    setDropTarget(null)
                  }}
                  onDragEnd={() => {
                    setDragId(null)
                    setDropTarget(null)
                  }}
                  onEdit={() => {
                    setEditingId(pin.id)
                    setAdding(false)
                  }}
                  onRemove={() => void onRemove(pin.id)}
                />
                {editingId === pin.id ? (
                  <div className="mt-1 mb-2 w-52 max-w-[80vw]">
                    <PinForm
                      initialTitle={pin.title}
                      initialUrl={pin.url}
                      submitLabel={t.save}
                      onSubmit={(title, url) => onUpdate(pin.id, title, url)}
                      onCancel={() => setEditingId(null)}
                    />
                  </div>
                ) : null}
              </div>
            ))}
            {pins.length === 0 && !adding ? (
              <p className={`px-2 py-1 text-[13px] text-white/60 ${forceCompact ? 'hidden' : 'hidden lg:block'}`}>{t.noLinks}</p>
            ) : null}
          </nav>
          {adding ? (
            <div className="mt-2 w-52 max-w-[80vw]">
              <PinForm
                initialTitle=""
                initialUrl=""
                submitLabel={t.add}
                onSubmit={async (title, url) => {
                  await onAdd(title, url)
                }}
                onCancel={() => setAdding(false)}
              />
            </div>
          ) : (
            <button
              type="button"
              onClick={() => {
                setAdding(true)
                setEditingId(null)
              }}
              className="mt-1.5 flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-[15px] text-white/80 transition hover:text-white"
            >
              <Plus size={15} />
          <span className={forceCompact ? 'hidden' : 'hidden lg:inline'}>{t.addLink}</span>
            </button>
          )}
        </>
      ) : null}
    </aside>
  )
}
