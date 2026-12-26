import { useCallback, useEffect, useState } from 'react'
import browser from 'webextension-polyfill'
import {
  fetchPlaylistFeed,
  fetchPlaylistMeta,
  fetchPlaylistTracks,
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
  const [doc, setDoc] = useState<YtDoc>({ version: 1, apiKey: '', playlists: [] })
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

  const setApiKey = useCallback(
    async (apiKey: string) => {
      await persist({ ...doc, apiKey: apiKey.trim() })
    },
    [doc, persist],
  )

  const credential = useCallback(() => ({ apiKey: doc.apiKey || undefined }), [doc.apiKey])

  /** Tambah playlist dari URL/ID tempelan. Mengembalikan playlist tersimpan. */
  const addPlaylistByInput = useCallback(
    async (input: string): Promise<SavedPlaylist> => {
      const id = parsePlaylistId(input)
      if (!id) throw new YtApiError('other', 'invalid playlist url')
      const existing = doc.playlists.find((p) => p.id === id)
      if (existing) {
        // Sudah tersimpan: segarkan daftar lagunya (mungkin baru ditambah di YouTube).
        if (!doc.apiKey) {
          const feed = await fetchPlaylistFeed(id).catch(() => null)
          if (feed && feed.tracks.length > 0) {
            // Feed bisa sebagian/kedaluwarsa sesaat — jangan pernah mengecilkan daftar.
            const tracks =
              feed.tracks.length >= (existing.tracks?.length ?? 0)
                ? feed.tracks
                : existing.tracks
            const refreshed: SavedPlaylist = {
              ...existing,
              title: feed.title || existing.title,
              tracks,
              itemCount: tracks?.length ?? feed.tracks.length,
              tracksFetchedAt: Date.now(),
            }
            await persist({
              ...doc,
              playlists: doc.playlists.map((p) => (p.id === id ? refreshed : p)),
            })
            return refreshed
          }
        }
        return existing
      }
      let title = `Playlist ${id.slice(0, 8)}…`
      let itemCount = 0
      let tracks: SavedPlaylist['tracks'] = null
      if (doc.apiKey) {
        const meta = await fetchPlaylistMeta(id, credential())
        title = meta.title
        itemCount = meta.itemCount
      } else {
        // Tanpa API key: judul (dan lagu awal) dari feed Atom resmi YouTube.
        const feed = await fetchPlaylistFeed(id)
        if (feed) {
          title = feed.title
          tracks = feed.tracks
          itemCount = feed.tracks.length
        }
      }
      const saved: SavedPlaylist = {
        id,
        title,
        itemCount,
        addedAt: Date.now(),
        tracks,
        tracksFetchedAt: tracks ? Date.now() : 0,
      }
      await persist({ ...doc, playlists: [saved, ...doc.playlists] })
      return saved
    },
    [credential, doc, persist],
  )

  /** Ambil/segarkan daftar lagu sebuah playlist (API key, atau feed resmi tanpa key). */
  const loadTracks = useCallback(
    async (playlistId: string): Promise<void> => {
      const cred: { apiKey?: string } = credential()
      if (!cred.apiKey) {
        const feed = await fetchPlaylistFeed(playlistId)
        if (!feed || feed.tracks.length === 0) {
          throw new YtApiError('invalid-key', 'API key missing.')
        }
        await persist({
          ...doc,
          playlists: doc.playlists.map((p) => {
            if (p.id !== playlistId) return p
            const tracks =
              feed.tracks.length >= (p.tracks?.length ?? 0) ? feed.tracks : p.tracks
            return {
              ...p,
              title: feed.title || p.title,
              tracks,
              itemCount: tracks?.length ?? feed.tracks.length,
              tracksFetchedAt: Date.now(),
            }
          }),
        })
        return
      }
      const tracks = await fetchPlaylistTracks(playlistId, cred)
      await persist({
        ...doc,
        playlists: doc.playlists.map((p) =>
          p.id === playlistId
            ? { ...p, tracks, itemCount: tracks.length, tracksFetchedAt: Date.now() }
            : p,
        ),
      })
    },
    [credential, doc, persist],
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
    apiKey: doc.apiKey,
    playlists: doc.playlists,
    loaded,
    setApiKey,
    addPlaylistByInput,
    loadTracks,
    markEmbeddable,
    removePlaylist,
  }
}
