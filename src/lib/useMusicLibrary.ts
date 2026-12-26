import { useCallback, useEffect, useRef, useState } from 'react'
import {
  MUSIC_CHANGED_EVENT,
  addRootHandle,
  deleteMusicTrack,
  getRoot,
  importCopiedEntries,
  indexRoot,
  listMusicRecords,
  listRoots,
  pickMusicFolder,
  removeRoot,
  requestRootPermission,
  setMusicFavorite,
  type MusicRootMeta,
  type MusicTrackMeta,
} from './musicLibrary'

export interface MusicTrack extends MusicTrackMeta {
  coverUrl: string | null
}

export type { MusicRootMeta }

/**
 * Library musik berbasis referensi folder: metadata + handle folder di
 * IndexedDB, audio dibaca langsung dari disk saat diputar.
 */
export function useMusicLibrary() {
  const [tracks, setTracks] = useState<MusicTrack[]>([])
  const [roots, setRoots] = useState<MusicRootMeta[]>([])
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const coverUrlsRef = useRef<string[]>([])

  const refresh = useCallback(
    () =>
      Promise.all([listMusicRecords().catch(() => []), listRoots().catch(() => [])]).then(
        ([records, rootList]) => {
          for (const url of coverUrlsRef.current) URL.revokeObjectURL(url)
          const next = records.map((record) => ({
            ...record,
            coverUrl: record.coverThumb ? URL.createObjectURL(record.coverThumb) : null,
          }))
          coverUrlsRef.current = next
            .map((t) => t.coverUrl)
            .filter((u): u is string => u !== null)
          setTracks(next)
          setRoots(rootList)
        },
      ),
    [],
  )

  const indexAllRoots = useCallback(
    async (requestPermission: boolean) => {
      const rootList = await listRoots().catch(() => [])
      for (const meta of rootList) {
        const root = await getRoot(meta.id)
        if (!root) continue
        await indexRoot(root, requestPermission, (done, total) =>
          setProgress({ done, total }),
        ).catch(() => {})
      }
    },
    [],
  )

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      // Indeks ulang senyap untuk folder yang izinnya masih diberikan.
      await indexAllRoots(false)
      if (!cancelled) await refresh()
    })()
    const handler = () => void refresh()
    window.addEventListener(MUSIC_CHANGED_EVENT, handler)
    return () => {
      cancelled = true
      window.removeEventListener(MUSIC_CHANGED_EVENT, handler)
      for (const url of coverUrlsRef.current) URL.revokeObjectURL(url)
      coverUrlsRef.current = []
    }
  }, [refresh, indexAllRoots])

  const runBusy = useCallback(
    async (fn: () => Promise<void>) => {
      setBusy(true)
      setError(null)
      try {
        await fn()
        await refresh()
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Operasi musik gagal.')
      } finally {
        setBusy(false)
        setProgress(null)
      }
    },
    [refresh],
  )

  const pickFolder = useCallback(
    () =>
      runBusy(async () => {
        const root = await pickMusicFolder()
        if (!root) return
        await indexRoot(root, true, (done, total) => setProgress({ done, total }))
      }),
    [runBusy],
  )

  const importCopied = useCallback(
    (entries: Array<{ file: File; relativePath: string }>) =>
      runBusy(async () => {
        const result = await importCopiedEntries(entries, (done, total) =>
          setProgress({ done, total }),
        )
        if (result.errors.length > 0) {
          setError(result.errors.slice(0, 3).join(' '))
        }
      }),
    [runBusy],
  )

  const importHandles = useCallback(
    (handles: FileSystemDirectoryHandle[]) =>
      runBusy(async () => {
        for (const handle of handles) {
          if (handle.kind !== 'directory') continue
          const root = await addRootHandle(handle)
          await indexRoot(root, true, (done, total) => setProgress({ done, total }))
        }
      }),
    [runBusy],
  )

  const rescanRoot = useCallback(
    (rootId: string) =>
      runBusy(async () => {
        const root = await getRoot(rootId)
        if (!root) return
        await indexRoot(root, true, (done, total) => setProgress({ done, total }))
      }),
    [runBusy],
  )

  const reconnectRoot = useCallback(
    async (rootId: string) => {
      setBusy(true)
      setError(null)
      try {
        const granted = await requestRootPermission(rootId)
        if (granted) {
          const root = await getRoot(rootId)
          if (root) {
            await indexRoot(root, true, (done, total) => setProgress({ done, total }))
          }
        }
        await refresh()
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Gagal menghubungkan ulang folder.')
      } finally {
        setBusy(false)
        setProgress(null)
      }
    },
    [refresh],
  )

  const removeFolder = useCallback(
    async (rootId: string) => {
      await removeRoot(rootId)
      await refresh()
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

  return {
    tracks,
    roots,
    busy,
    progress,
    error,
    pickFolder,
    importCopied,
    importHandles,
    rescanRoot,
    reconnectRoot,
    removeFolder,
    toggleFavorite,
    remove,
  }
}

export function formatDuration(sec: number | null): string {
  if (sec === null || !Number.isFinite(sec)) return '--:--'
  const total = Math.round(sec)
  const m = Math.floor(total / 60)
  const s = total % 60
  return `${m}:${String(s).padStart(2, '0')}`
}
