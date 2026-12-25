import { z } from 'zod'
import { getLocalValue, setLocalValue } from './storage'

export const radioStationSchema = z.object({
  id: z.string(),
  name: z.string(),
  streamUrl: z.string(),
  favicon: z.string(),
  country: z.string(),
  bitrate: z.number(),
  codec: z.string(),
  tags: z.string(),
})
export type RadioStation = z.infer<typeof radioStationSchema>

const CACHE_KEY = 'yuiitab.radioStations.v1'
const CACHE_MS = 24 * 60 * 60 * 1000

const cacheSchema = z.object({
  fetchedAt: z.number(),
  stations: z.array(radioStationSchema),
})

const MIRRORS = [
  'https://de1.api.radio-browser.info/json/stations/search',
  'https://de2.api.radio-browser.info/json/stations/search',
]

/** Preset stabil yang selalu tersedia walau API/cache gagal. */
export const presetStations: RadioStation[] = [
  {
    id: 'somafm-groovesalad',
    name: 'Groove Salad (SomaFM)',
    streamUrl: 'https://ice1.somafm.com/groovesalad-128-mp3',
    favicon: '',
    country: 'US',
    bitrate: 128,
    codec: 'MP3',
    tags: 'ambient,chill',
  },
  {
    id: 'somafm-dronezone',
    name: 'Drone Zone (SomaFM)',
    streamUrl: 'https://ice1.somafm.com/dronezone-128-mp3',
    favicon: '',
    country: 'US',
    bitrate: 128,
    codec: 'MP3',
    tags: 'ambient,deep space',
  },
  {
    id: 'somafm-fluid',
    name: 'Fluid (SomaFM)',
    streamUrl: 'https://ice1.somafm.com/fluid-128-mp3',
    favicon: '',
    country: 'US',
    bitrate: 128,
    codec: 'MP3',
    tags: 'instrumental,chill',
  },
  {
    id: 'somafm-secretagent',
    name: 'Secret Agent (SomaFM)',
    streamUrl: 'https://ice1.somafm.com/secretagent-128-mp3',
    favicon: '',
    country: 'US',
    bitrate: 128,
    codec: 'MP3',
    tags: 'lounge,spy jazz',
  },
]

interface ApiStation {
  stationuuid?: string
  name?: string
  url_resolved?: string
  favicon?: string
  country?: string
  bitrate?: number
  codec?: string
  tags?: string
  lastcheckok?: number
  ssl_error?: number
}

async function fetchFromMirror(mirror: string, tag: string, limit: number): Promise<RadioStation[]> {
  const params = new URLSearchParams({
    tag,
    order: 'clickcount',
    reverse: 'true',
    limit: String(limit),
    hidebroken: 'true',
  })
  const res = await fetch(`${mirror}?${params.toString()}`)
  if (!res.ok) throw new Error(`Radio Browser API gagal (${res.status}).`)
  const data = (await res.json()) as ApiStation[]
  return data
    .filter(
      (s) =>
        s.stationuuid &&
        s.name &&
        s.url_resolved?.startsWith('https://') &&
        s.lastcheckok === 1 &&
        (s.bitrate ?? 0) >= 96,
    )
    .map((s) => ({
      id: s.stationuuid as string,
      name: (s.name as string).trim(),
      streamUrl: s.url_resolved as string,
      favicon: s.favicon ?? '',
      country: s.country ?? '',
      bitrate: s.bitrate ?? 0,
      codec: s.codec ?? '',
      tags: s.tags ?? '',
    }))
}

export async function fetchRadioStations(): Promise<RadioStation[]> {
  try {
    const cached = await getLocalValue(CACHE_KEY, cacheSchema)
    if (cached && Date.now() - cached.fetchedAt < CACHE_MS && cached.stations.length > 0) {
      return [...presetStations, ...cached.stations]
    }
  } catch {
    // Abaikan cache rusak; lanjut ambil dari API.
  }

  const collected: RadioStation[] = []
  const seen = new Set<string>()
  const queries: Array<[string, number]> = [
    ['lofi', 25],
    ['chillout', 15],
    ['chillhop', 15],
  ]

  for (const mirror of MIRRORS) {
    try {
      const batches = await Promise.all(
        queries.map(([tag, limit]) => fetchFromMirror(mirror, tag, limit).catch(() => [])),
      )
      for (const batch of batches) {
        for (const station of batch) {
          if (!seen.has(station.id)) {
            seen.add(station.id)
            collected.push(station)
          }
        }
      }
      if (collected.length > 0) break
    } catch {
      // Coba mirror berikutnya.
    }
  }

  if (collected.length > 0) {
    await setLocalValue(CACHE_KEY, { fetchedAt: Date.now(), stations: collected }).catch(() => {})
  }
  return [...presetStations, ...collected]
}
