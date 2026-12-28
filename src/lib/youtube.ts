import { z } from 'zod'
import { getLocalValue, setLocalValue } from './storage'

/**
 * YouTube via jalur RESMI saja:
 * - Playlist dari tempelan link/ID pengguna; judul & daftar lagu dari
 *   feed Atom resmi YouTube (tanpa API key, tanpa login).
 * - Pemutaran lewat embed youtube-nocookie resmi di dokumen offscreen.
 * Tidak ada scraping, ekstraksi stream, OAuth YouTube, atau klien tidak resmi.
 */

const STORAGE_KEY = 'yuiitab.youtube.v1'

export const ytTrackSchema = z.object({
  videoId: z.string(),
  title: z.string(),
  channelTitle: z.string(),
  position: z.number(),
  durationSec: z.number().nullable(),
  embeddable: z.boolean().default(true),
})
export type YtTrack = z.infer<typeof ytTrackSchema>

export const savedPlaylistSchema = z.object({
  id: z.string(),
  title: z.string(),
  itemCount: z.number().default(0),
  addedAt: z.number(),
  tracks: z.array(ytTrackSchema).nullable().default(null),
  tracksFetchedAt: z.number().default(0),
})
export type SavedPlaylist = z.infer<typeof savedPlaylistSchema>

export const ytDocSchema = z.object({
  version: z.literal(1),
  playlists: z.array(savedPlaylistSchema).default([]),
})
export type YtDoc = z.infer<typeof ytDocSchema>

export function emptyYtDoc(): YtDoc {
  return { version: 1, playlists: [] }
}

export async function loadYtDoc(): Promise<YtDoc> {
  const doc = await getLocalValue(STORAGE_KEY, ytDocSchema).catch(() => null)
  return doc ?? emptyYtDoc()
}

export async function saveYtDoc(doc: YtDoc): Promise<void> {
  await setLocalValue(STORAGE_KEY, doc)
}

export type YtErrorCode = 'quota' | 'invalid-key' | 'not-found' | 'forbidden' | 'network' | 'other'

export class YtApiError extends Error {
  readonly code: YtErrorCode
  constructor(code: YtErrorCode, message: string) {
    super(message)
    this.code = code
  }
}

/** Ekstrak ID playlist dari URL YouTube/YouTube Music atau ID mentah. */
export function parsePlaylistId(input: string): string | null {
  const trimmed = input.trim()
  if (!trimmed) return null
  if (/^[A-Za-z0-9_-]{10,64}$/.test(trimmed)) return trimmed
  try {
    const url = new URL(trimmed)
    const list = url.searchParams.get('list')
    if (list) return list
    const pathId = url.pathname.split('/').filter(Boolean).pop()
    if (pathId && /^[A-Za-z0-9_-]{10,64}$/.test(pathId)) return null
    return null
  } catch {
    return null
  }
}

export function watchUrl(playlistId: string, videoId?: string): string {
  // Tanpa `v=`, URL watch?list=… ditolak YouTube ("not currently available
  // on this device") — untuk membuka playlist gunakan /playlist?list=….
  if (!videoId) {
    return `https://www.youtube.com/playlist?list=${encodeURIComponent(playlistId)}`
  }
  const params = new URLSearchParams({ list: playlistId, v: videoId })
  return `https://www.youtube.com/watch?${params.toString()}`
}

/**
 * Judul & lagu awal playlist dari feed Atom resmi YouTube
 * (videos.xml?playlist_id=…). Tanpa API key; hanya ±15 entri pertama dan
 * playlist publik/unlisted. Gagal total -> null, pemanggil memakai fallback.
 */
export async function fetchPlaylistFeed(
  playlistId: string,
): Promise<{ title: string; tracks: YtTrack[] } | null> {
  // Feed ini kadang menjawab terpotong (mis. hanya 1 entri) — coba sampai
  // 3 kali dengan cache-buster berbeda dan pakai hasil dengan entri terbanyak.
  let best: { title: string; tracks: YtTrack[] } | null = null
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch(
        `https://www.youtube.com/feeds/videos.xml?playlist_id=${encodeURIComponent(playlistId)}&ts=${Date.now()}`,
        { signal: AbortSignal.timeout(8_000) },
      )
      if (!res.ok) continue
      const xml = await res.text()
      const doc = new DOMParser().parseFromString(xml, 'application/xml')
      const feedTitle = doc.querySelector(':scope > title')?.textContent?.trim()
      if (!feedTitle) continue
      const tracks: YtTrack[] = []
    doc.querySelectorAll(':scope > entry').forEach((entry, i) => {
      const videoId = entry.querySelector('videoId')?.textContent?.trim()
      if (!videoId) return
      tracks.push({
        videoId,
        title: entry.querySelector(':scope > title')?.textContent?.trim() ?? videoId,
        channelTitle: entry.querySelector(':scope > author > name')?.textContent?.trim() ?? '',
        position: i,
        durationSec: null,
        embeddable: true,
      })
    })
      if (!best || tracks.length > best.tracks.length) {
        best = { title: feedTitle, tracks }
      }
      if (best.tracks.length >= 15) break
    } catch {
      // Percobaan ini gagal — lanjut ke percobaan berikutnya.
    }
    if (attempt < 2) await new Promise((r) => setTimeout(r, 500))
  }
  if (!best) return null
  const { title: feedTitle, tracks } = best
  // Tandai yang tidak boleh di-embed lewat oEmbed resmi (401 = tidak bisa embed).
  await Promise.all(
    tracks.map(async (track) => {
      try {
        const res = await fetch(
          `https://www.youtube.com/oembed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${track.videoId}`)}&format=json`,
          { signal: AbortSignal.timeout(4_000) },
        )
        track.embeddable = res.ok
      } catch {
        track.embeddable = true
      }
    }),
  )
  return { title: feedTitle, tracks }
}

