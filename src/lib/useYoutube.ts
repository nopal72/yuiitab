import { useCallback, useEffect, useState } from 'react'
import browser from 'webextension-polyfill'
import {
  fetchPlaylistFeed,
  loadYtDoc,
  parsePlaylistId,
  saveYtDoc,
  ytDocSchema,
  YtApiError,
  type SavedPlaylist,
  type YtDoc,
} from './youtube'

const STORAGE_KEY = 'yuiitab.youtube.v1'

export function useYoutube() {
  const [doc, setDoc] = useState<YtDoc>({ version: 1, playlists: [] })
  const [loaded, setLoaded] = useState(false)

  useEffect(() => {
    let cancelled = false
    loadYtDoc()
      .then((loadedDoc) => {
        if (!cancelled) setDoc(loadedDoc)
      })
      .finally(() => {
        if (!cancelled) setLoaded(true)
      })
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    const handler = (changes: Record<string, browser.Storage.StorageChange>) => {
      const parsed = ytDocSchema.safeParse(changes[STORAGE_KEY]?.newValue)
      if (parsed.success) setDoc(parsed.data)
    }
    browser.storage.onChanged.addListener(handler)
    return () => browser.storage.onChanged.removeListener(handler)
  }, [])

  const persist = useCallback(async (next: YtDoc) => {
    setDoc(next)
    await saveYtDoc(next)
  }, [])

  /** Tambah playlist dari URL/ID tempelan. Mengembalikan playlist tersimpan. */
  const addPlaylistByInput = useCallback(
    async (input: string): Promise<SavedPlaylist> => {
      const id = parsePlaylistId(input)
      if (!id) throw new YtApiError('other', 'invalid playlist url')
      const existing = doc.playlists.find((p) => p.id === id)
      const feed = await fetchPlaylistFeed(id).catch(() => null)
      if (existing) {
        // Sudah tersimpan: segarkan daftar lagunya (mungkin baru diubah di YouTube).
        // Terima hasil segar apa adanya (termasuk lebih pendek): feed sudah
        // diambil dari percobaan terbanyak, dan lagu yang dihapus pengguna
        // di YouTube harus ikut hilang dari daftar.
        if (feed && feed.tracks.length > 0) {
          const refreshed: SavedPlaylist = {
            ...existing,
            title: feed.title || existing.title,
            tracks: feed.tracks,
            itemCount: feed.tracks.length,
            tracksFetchedAt: Date.now(),
          }
          await persist({
            ...doc,
            playlists: doc.playlists.map((p) => (p.id === id ? refreshed : p)),
          })
          return refreshed
        }
        return existing
      }
      const saved: SavedPlaylist = {
        id,
        title: feed?.title ?? `Playlist ${id.slice(0, 8)}…`,
        itemCount: feed?.tracks.length ?? 0,
        addedAt: Date.now(),
        tracks: feed?.tracks ?? null,
        tracksFetchedAt: feed ? Date.now() : 0,
      }
      await persist({ ...doc, playlists: [saved, ...doc.playlists] })
      return saved
    },
    [doc, persist],
  )

  /** Ambil/segarkan daftar lagu sebuah playlist dari feed resmi YouTube. */
  const loadTracks = useCallback(
    async (playlistId: string): Promise<void> => {
      const feed = await fetchPlaylistFeed(playlistId)
      if (!feed || feed.tracks.length === 0) {
        throw new YtApiError('not-found', 'Playlist feed empty.')
      }
      await persist({
        ...doc,
        playlists: doc.playlists.map((p) =>
          p.id === playlistId
            ? {
                ...p,
                title: feed.title || p.title,
                tracks: feed.tracks,
                itemCount: feed.tracks.length,
                tracksFetchedAt: Date.now(),
              }
            : p,
        ),
      })
    },
    [doc, persist],
  )

  /** Tandai lagu tidak bisa di-embed (dari event error player) agar tersimpan. */
  const markEmbeddable = useCallback(
    async (playlistId: string, videoId: string, embeddable: boolean) => {
      await persist({
        ...doc,
        playlists: doc.playlists.map((p) =>
          p.id === playlistId && p.tracks
            ? {
                ...p,
                tracks: p.tracks.map((t) =>
                  t.videoId === videoId ? { ...t, embeddable } : t,
                ),
              }
            : p,
        ),
      })
    },
    [doc, persist],
  )

  const removePlaylist = useCallback(
    async (id: string) => {
      await persist({ ...doc, playlists: doc.playlists.filter((p) => p.id !== id) })
    },
    [doc, persist],
  )

  return {
    playlists: doc.playlists,
    loaded,
    addPlaylistByInput,
    loadTracks,
    markEmbeddable,
    removePlaylist,
  }
}
