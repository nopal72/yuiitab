import { ChevronLeft, ChevronRight, Shuffle } from 'lucide-react'
import type { BackgroundDisplay } from '../lib/useBackground'
import { useLanguage } from '../lib/i18n'

/**
 * Latar fullscreen + scrim berlapis.
 * Kontrol wallpaper dipindah ke komponen terpisah (WallpaperControls)
 * agar posisinya diatur grid zona di NewTab, bukan absolute.
 */
export default function BackgroundLayer({ current }: { current: BackgroundDisplay }) {
  return (
    <>
      <img
        key={current.key}
        src={current.url}
        alt={current.title}
        className="bg-fade absolute inset-0 h-full w-full object-cover"
        draggable={false}
      />
      {/* Scrim berlapis: radial di tengah (area jam/teks), linear atas-bawah, vignette tepi */}
      <div
        className="absolute inset-0"
        aria-hidden
        style={{
          background:
            'radial-gradient(ellipse 85% 65% at 50% 45%, rgba(0,0,0,0.44) 0%, rgba(0,0,0,0.16) 55%, rgba(0,0,0,0) 78%)',
        }}
      />
      <div className="absolute inset-0 bg-gradient-to-b from-black/35 via-transparent to-black/55" aria-hidden />
      <div
        className="absolute inset-0"
        aria-hidden
        style={{
          background:
            'linear-gradient(90deg, rgba(0,0,0,0.38) 0%, rgba(0,0,0,0) 16%, rgba(0,0,0,0) 84%, rgba(0,0,0,0.38) 100%)',
        }}
      />
      {/* Scrim khusus Poster: sudut kiri-bawah agar teks terang tetap terbaca */}
      <div
        className="bg-poster-scrim absolute inset-0"
        aria-hidden
        style={{
          background:
            'linear-gradient(12deg, rgba(0,0,0,0.62) 0%, rgba(0,0,0,0.34) 42%, rgba(0,0,0,0) 72%)',
        }}
      />
    </>
  )
}

interface WallpaperControlsProps {
  current: BackgroundDisplay
  index: number
  total: number
  onPrev: () => void
  onNext: () => void
  onShuffle: () => void
}

export function WallpaperControls({
  current,
  index,
  total,
  onPrev,
  onNext,
  onShuffle,
}: WallpaperControlsProps) {
  const { t } = useLanguage()
  const buttonClass =
    'rounded-full bg-black/30 p-2 text-white backdrop-blur transition hover:bg-black/50'

  return (
    <div className="flex items-center gap-2">
      <button type="button" onClick={onPrev} aria-label={t.backgroundPrev} className={buttonClass}>
        <ChevronLeft size={20} />
      </button>
      <button type="button" onClick={onShuffle} aria-label={t.backgroundShuffle} className={buttonClass}>
        <Shuffle size={18} />
      </button>
      <button type="button" onClick={onNext} aria-label={t.backgroundNext} className={buttonClass}>
        <ChevronRight size={20} />
      </button>
      <span className="ml-1 text-sm font-medium text-white/80 tabular-nums">
        {index + 1} / {total}
      </span>
      <span
        className="ml-3 hidden max-w-[18vw] truncate text-[13px] text-white/70 min-[1600px]:block"
        title={`${current.title} — ${current.credit}`}
      >
        {current.credit === 'Foto Saya' ? current.title : `Foto: ${current.credit}`}
      </span>
    </div>
  )
}
