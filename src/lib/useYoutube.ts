import { useCallback, useEffect, useState } from 'react'
import browser from 'webextension-polyfill'
import {
  fetchMyPlaylists,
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
      if (existing) return existing
      let title = `Playlist ${id.slice(0, 8)}…`
      let itemCount = 0
      if (doc.apiKey) {
        const meta = await fetchPlaylistMeta(id, credential())
        title = meta.title
        itemCount = meta.itemCount
      }
      const saved: SavedPlaylist = {
        id,
        title,
        itemCount,
        addedAt: Date.now(),
        tracks: null,
      }
      await persist({ ...doc, playlists: [saved, ...doc.playlists] })
      return saved
    },
    [credential, doc, persist],
  )

  /** Tambah playlist dari hasil "Playlist Saya" (OAuth). */
  const addMinePlaylists = useCallback(
    async (accessToken: string): Promise<number> => {
      const metas = await fetchMyPlaylists(accessToken)
      const byId = new Map(doc.playlists.map((p) => [p.id, p]))
      let added = 0
      for (const meta of metas) {
        if (!byId.has(meta.id)) {
          byId.set(meta.id, {
            id: meta.id,
            title: meta.title,
            itemCount: meta.itemCount,
            addedAt: Date.now(),
            tracks: null,
          })
          added++
        }
      }
      if (added > 0) {
        await persist({
          ...doc,
          playlists: [...byId.values()].sort((a, b) => b.addedAt - a.addedAt),
        })
      }
      return added
    },
    [doc, persist],
  )

  /** Ambil/segarkan daftar lagu sebuah playlist (API key atau access token). */
  const loadTracks = useCallback(
    async (playlistId: string, accessToken?: string): Promise<void> => {
      const cred: { apiKey?: string; accessToken?: string } = accessToken
        ? { accessToken }
        : credential()
      if (!cred.apiKey && !cred.accessToken) {
        throw new YtApiError('invalid-key', 'API key missing.')
      }
      const tracks = await fetchPlaylistTracks(playlistId, cred)
      await persist({
        ...doc,
        playlists: doc.playlists.map((p) =>
          p.id === playlistId ? { ...p, tracks, itemCount: tracks.length } : p,
        ),
      })
    },
    [credential, doc, persist],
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
    addMinePlaylists,
    loadTracks,
    removePlaylist,
  }
}
