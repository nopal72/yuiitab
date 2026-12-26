import { z } from 'zod'
import { getLocalValue, setLocalValue } from './storage'

/**
 * YouTube via jalur RESMI saja:
 * - Playlist dari tempelan link/ID pengguna; metadata dari YouTube Data
 *   API v3 dengan API key pengguna sendiri (BYOK), atau judul & lagu awal
 *   dari feed Atom resmi YouTube tanpa key.
 * - Pemutaran lewat embed youtube-nocookie resmi di komponen UI.
 * Tidak ada scraping, ekstraksi stream, OAuth YouTube, atau klien tidak resmi.
 */

const API_BASE = 'https://youtube.googleapis.com/youtube/v3'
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
  apiKey: z.string().default(''),
  playlists: z.array(savedPlaylistSchema).default([]),
})
export type YtDoc = z.infer<typeof ytDocSchema>

export function emptyYtDoc(): YtDoc {
  return { version: 1, apiKey: '', playlists: [] }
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

/** URL embed playlist resmi (tanpa script eksternal; kontrol via postMessage). */
export function embedPlaylistUrl(
  playlistId: string,
  index = 0,
  autoplay = true,
  origin?: string,
): string {
  const params = new URLSearchParams({
    listType: 'playlist',
    list: playlistId,
    index: String(Math.max(0, index) + 1),
    rel: '0',
    enablejsapi: '1',
  })
  if (origin) {
    params.set('origin', origin)
    try {
      // Identifikasi klien embed untuk origin chrome-extension:// (error 153):
      // format resmi `<app-name>.<store-app-id>` sebagai widget_referrer.
      params.set('widget_referrer', `https://yuiitab.${new URL(origin).host}`)
    } catch {
      // origin bukan URL valid — abaikan, `origin` saja yang dikirim.
    }
  }
  if (autoplay) params.set('autoplay', '1')
  return `https://www.youtube-nocookie.com/embed?${params.toString()}`
}

/** URL embed satu video (kontrol antrean di sisi kita, bukan oleh player). */
export function embedVideoUrl(videoId: string, origin?: string): string {
  const params = new URLSearchParams({
    autoplay: '1',
    rel: '0',
    enablejsapi: '1',
  })
  if (origin) {
    params.set('origin', origin)
    try {
      params.set('widget_referrer', `https://yuiitab.${new URL(origin).host}`)
    } catch {
      // abaikan origin tidak valid
    }
  }
  return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(videoId)}?${params.toString()}`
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

interface ApiResponseShape {
  items?: Array<Record<string, unknown>>
  nextPageToken?: string
  error?: { code?: number; message?: string; errors?: Array<{ reason?: string }> }
}

async function apiGet(
  path: string,
  params: Record<string, string>,
  credential: { apiKey?: string; accessToken?: string },
): Promise<ApiResponseShape> {
  const query = new URLSearchParams({ ...params })
  const headers: Record<string, string> = {}
  if (credential.accessToken) {
    headers.Authorization = `Bearer ${credential.accessToken}`
  } else if (credential.apiKey) {
    query.set('key', credential.apiKey)
  } else {
    throw new YtApiError('invalid-key', 'API key missing.')
  }
  let res: Response
  try {
    res = await fetch(`${API_BASE}/${path}?${query.toString()}`, { headers })
  } catch {
    throw new YtApiError('network', 'Network request failed.')
  }
  const body = (await res.json().catch(() => ({}))) as ApiResponseShape
  if (!res.ok || body.error) {
    const reason = body.error?.errors?.[0]?.reason ?? ''
    const message = body.error?.message ?? `YouTube API error ${res.status}`
    if (reason === 'quotaExceeded' || reason === 'dailyLimitExceeded') {
      throw new YtApiError('quota', message)
    }
    if (reason === 'keyInvalid' || reason === 'apiKeyExpired' || res.status === 400) {
      throw new YtApiError('invalid-key', message)
    }
    if (reason === 'playlistNotFound' || res.status === 404) {
      throw new YtApiError('not-found', message)
    }
    if (res.status === 401 || res.status === 403) {
      throw new YtApiError('forbidden', message)
    }
    throw new YtApiError('other', message)
  }
  return body
}

function str(value: unknown): string {
  return typeof value === 'string' ? value : ''
}

export interface PlaylistMeta {
  id: string
  title: string
  itemCount: number
}

function toMeta(item: Record<string, unknown>): PlaylistMeta {
  const snippet = (item.snippet ?? {}) as Record<string, unknown>
  const contentDetails = (item.contentDetails ?? {}) as Record<string, unknown>
  return {
    id: str(item.id),
    title: str(snippet.title) || 'Untitled playlist',
    itemCount: typeof contentDetails.itemCount === 'number' ? contentDetails.itemCount : 0,
  }
}

export async function fetchPlaylistMeta(
  playlistId: string,
  credential: { apiKey?: string; accessToken?: string },
): Promise<PlaylistMeta> {
  const body = await apiGet('playlists', { part: 'snippet,contentDetails', id: playlistId }, credential)
  const first = body.items?.[0]
  if (!first) throw new YtApiError('not-found', 'Playlist not found.')
  return toMeta(first)
}

export function parseIsoDuration(iso: string): number | null {
  const match = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(iso)
  if (!match) return null
  const days = Number(match[1] ?? 0)
  const hours = Number(match[2] ?? 0)
  const mins = Number(match[3] ?? 0)
  const secs = Number(match[4] ?? 0)
  return days * 86400 + hours * 3600 + mins * 60 + secs
}

interface VideoInfo {
  durationSec: number | null
  embeddable: boolean
}

async function fetchVideoInfo(
  videoIds: string[],
  credential: { apiKey?: string; accessToken?: string },
): Promise<Map<string, VideoInfo>> {
  const infos = new Map<string, VideoInfo>()
  for (let i = 0; i < videoIds.length; i += 50) {
    const chunk = videoIds.slice(i, i + 50)
    const body = await apiGet(
      'videos',
      { part: 'contentDetails,status', id: chunk.join(',') },
      credential,
    )
    for (const item of body.items ?? []) {
      const details = (item.contentDetails ?? {}) as Record<string, unknown>
      const status = (item.status ?? {}) as Record<string, unknown>
      infos.set(str(item.id), {
        durationSec:
          typeof details.duration === 'string' ? parseIsoDuration(details.duration) : null,
        embeddable: status.embeddable !== false,
      })
    }
  }
  return infos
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

export async function fetchPlaylistTracks(
  playlistId: string,
  credential: { apiKey?: string; accessToken?: string },
): Promise<YtTrack[]> {
  const tracks: YtTrack[] = []
  let pageToken: string | undefined
  do {
    const params: Record<string, string> = {
      part: 'snippet,contentDetails',
      playlistId,
      maxResults: '50',
    }
    if (pageToken) params.pageToken = pageToken
    const body: ApiResponseShape = await apiGet('playlistItems', params, credential)
    for (const item of body.items ?? []) {
      const snippet = (item.snippet ?? {}) as Record<string, unknown>
      const resourceId = (snippet.resourceId ?? {}) as Record<string, unknown>
      const videoId = str(resourceId.videoId)
      if (!videoId) continue
      tracks.push({
        videoId,
        title: str(snippet.title),
        channelTitle: str(snippet.channelTitle),
        position: typeof snippet.position === 'number' ? snippet.position : tracks.length,
        durationSec: null,
        embeddable: true,
      })
    }
    pageToken = body.nextPageToken
  } while (pageToken)

  tracks.sort((a, b) => a.position - b.position)
  const infos = await fetchVideoInfo(
    [...new Set(tracks.map((t) => t.videoId))],
    credential,
  ).catch(() => new Map<string, VideoInfo>())
  return tracks.map((t) => ({
    ...t,
    durationSec: infos.get(t.videoId)?.durationSec ?? null,
    embeddable: infos.get(t.videoId)?.embeddable ?? true,
  }))
}
