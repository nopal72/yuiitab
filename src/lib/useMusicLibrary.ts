import { useCallback, useEffect, useRef, useState } from 'react'
import {
  MUSIC_CHANGED_EVENT,
  addMusicFiles,
  deleteMusicTrack,
  listMusicRecords,
  setMusicFavorite,
  type MusicTrackRecord,
} from './musicLibrary'

export interface MusicTrack extends Omit<MusicTrackRecord, 'blob' | 'coverThumb'> {
  blob: Blob
  coverUrl: string | null
}

/** Daftar lagu lokal + object URL cover untuk UI dan pemutaran. */
export function useMusicLibrary() {
  const [tracks, setTracks] = useState<MusicTrack[]>([])
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const coverUrlsRef = useRef<string[]>([])

  const refresh = useCallback(
    () =>
      listMusicRecords()
        .catch(() => [])
        .then((records) => {
          for (const url of coverUrlsRef.current) URL.revokeObjectURL(url)
          const next = records.map((record) => ({
            ...record,
            coverUrl: record.coverThumb ? URL.createObjectURL(record.coverThumb) : null,
          }))
          coverUrlsRef.current = next
            .map((t) => t.coverUrl)
            .filter((u): u is string => u !== null)
          setTracks(next)
        }),
    [],
  )

  useEffect(() => {
    void refresh()
    const handler = () => void refresh()
    window.addEventListener(MUSIC_CHANGED_EVENT, handler)
    return () => {
      window.removeEventListener(MUSIC_CHANGED_EVENT, handler)
      for (const url of coverUrlsRef.current) URL.revokeObjectURL(url)
      coverUrlsRef.current = []
    }
  }, [refresh])

  const upload = useCallback(
    async (entries: Array<{ file: File; relativePath: string }>) => {
      if (entries.length === 0) return
      setBusy(true)
      setError(null)
      setProgress({ done: 0, total: entries.length })
      try {
        const result = await addMusicFiles(entries, (done, total) =>
          setProgress({ done, total }),
        )
        if (result.errors.length > 0) {
          setError(result.errors.slice(0, 3).join(' '))
        }
        await refresh()
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Gagal mengimpor musik.')
      } finally {
        setBusy(false)
        setProgress(null)
      }
    },
    [refresh],
  )

  const toggleFavorite = useCallback(
    async (id: string, favorite: boolean) => {
      await setMusicFavorite(id, favorite)
      await refresh()
    },
    [refresh],
  )

  const remove = useCallback(
    async (id: string) => {
      await deleteMusicTrack(id)
      await refresh()
    },
    [refresh],
  )

  return { tracks, busy, progress, error, upload, toggleFavorite, remove }
}

export function formatDuration(sec: number | null): string {
  if (sec === null || !Number.isFinite(sec)) return '--:--'
  const total = Math.round(sec)
  const m = Math.floor(total / 60)
  const s = total % 60
  return `${m}:${String(s).padStart(2, '0')}`
}
