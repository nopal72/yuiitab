import { useRef, useState } from 'react'
import { Search } from 'lucide-react'
import { useLanguage } from '../lib/i18n'

function looksLikeUrl(value: string): boolean {
  if (/\s/.test(value)) return false
  return /^[\w-]+(\.[\w-]+)+(:\d+)?(\/\S*)?$/.test(value)
}

/**
 * Search bar yang selalu terbuka (pill lebar ala referensi).
 * Submit menavigasi di tab yang sama — bukan tab baru —
 * ke hasil pencarian Google, atau langsung ke alamat bila menyerupai URL.
 */
export default function SearchBar() {
  const { t } = useLanguage()
  const [query, setQuery] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault()
    const q = query.trim()
    if (!q) return
    const target = looksLikeUrl(q)
      ? q.startsWith('http') ? q : `https://${q}`
      : `https://www.google.com/search?q=${encodeURIComponent(q)}`
    window.location.assign(target)
  }

  function handleClear() {
    setQuery('')
    inputRef.current?.focus()
  }

  return (
    <form
      onSubmit={handleSubmit}
      role="search"
      className="glass-panel mx-auto mt-8 flex w-full max-w-2xl items-center gap-3 rounded-full px-5 py-3 shadow-lg"
    >
      <Search size={18} className="shrink-0 text-white/70" />
      <input
        ref={inputRef}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') handleClear()
        }}
        placeholder={t.searchPlaceholder}
        className="w-full bg-transparent text-[15px] text-white outline-none placeholder:text-white/75"
        aria-label={t.searchAria}
        autoComplete="off"
      />
    </form>
  )
}
