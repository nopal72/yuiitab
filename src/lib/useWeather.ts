import { useEffect, useState } from 'react'
import { z } from 'zod'
import { getLocalValue, setLocalValue } from './storage'

const STORAGE_KEY = 'yuiitab.weather.v1'
const CACHE_MS = 60 * 60 * 1000
const GEO_DENIED_RETRY_MS = 7 * 24 * 60 * 60 * 1000

const weatherDocSchema = z.object({
  version: z.literal(1),
  temp: z.number().nullable(),
  code: z.number().int().nullable(),
  city: z.string().nullable(),
  lat: z.number().nullable(),
  lon: z.number().nullable(),
  fetchedAt: z.number(),
  geoDeniedAt: z.number().nullable(),
})
type WeatherDoc = z.infer<typeof weatherDocSchema>

export interface WeatherState {
  temp: number | null
  code: number | null
  city: string | null
  loading: boolean
}

interface Coords {
  lat: number
  lon: number
  city: string | null
}

const FALLBACK_COORDS: Coords = { lat: -6.9667, lon: 110.4167, city: 'Semarang' }

function getGeoPosition(): Promise<Coords> {
  return new Promise((resolve, reject) => {
    if (!('geolocation' in navigator)) {
      reject(new Error('Geolocation tidak tersedia'))
      return
    }
    navigator.geolocation.getCurrentPosition(
      (pos) =>
        resolve({
          lat: pos.coords.latitude,
          lon: pos.coords.longitude,
          city: null,
        }),
      (err) => reject(err),
      { timeout: 5000, maximumAge: CACHE_MS },
    )
  })
}

async function getIpCoords(): Promise<Coords> {
  const res = await fetch('https://ipapi.co/json/')
  if (!res.ok) throw new Error(`IP lookup gagal (${res.status})`)
  const data = (await res.json()) as {
    latitude?: number
    longitude?: number
    city?: string
  }
  if (typeof data.latitude !== 'number' || typeof data.longitude !== 'number') {
    throw new Error('IP lookup tidak mengembalikan koordinat')
  }
  return { lat: data.latitude, lon: data.longitude, city: data.city ?? null }
}

async function reverseCity(lat: number, lon: number): Promise<string | null> {
  try {
    const res = await fetch(
      `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lon}&localityLanguage=id`,
    )
    if (!res.ok) return null
    const data = (await res.json()) as { city?: string; locality?: string }
    return data.city ?? data.locality ?? null
  } catch {
    return null
  }
}

/**
 * Cuaca dari Open-Meteo (gratis, tanpa API key).
 * Urutan lokasi: cache koordinat -> geolokasi browser -> lookup IP -> Semarang.
 * Dicegah memicu prompt lokasi berulang bila user menolak.
 */
export function useWeather(): WeatherState {
  const [state, setState] = useState<WeatherState>({
    temp: null,
    code: null,
    city: null,
    loading: true,
  })

  useEffect(() => {
    let cancelled = false

    async function load() {
      let cached: WeatherDoc | null = null
      try {
        cached = await getLocalValue(STORAGE_KEY, weatherDocSchema)
      } catch {
        cached = null
      }

      if (cached && Date.now() - cached.fetchedAt < CACHE_MS && cached.temp !== null) {
        if (!cancelled) {
          setState({ temp: cached.temp, code: cached.code, city: cached.city, loading: false })
        }
        return
      }

      let coords: Coords | null =
        cached?.lat !== null && cached?.lat !== undefined && cached?.lon != null
          ? { lat: cached.lat, lon: cached.lon, city: cached.city }
          : null
      let geoDeniedAt = cached?.geoDeniedAt ?? null

      if (!coords) {
        const deniedRecently =
          geoDeniedAt !== null && Date.now() - geoDeniedAt < GEO_DENIED_RETRY_MS
        if (!deniedRecently) {
          try {
            coords = await getGeoPosition()
          } catch {
            geoDeniedAt = Date.now()
          }
        }
      }
      if (!coords) {
        try {
          coords = await getIpCoords()
        } catch {
          coords = FALLBACK_COORDS
        }
      }

      let temp: number | null = null
      let code: number | null = null
      try {
        const res = await fetch(
          `https://api.open-meteo.com/v1/forecast?latitude=${coords.lat}&longitude=${coords.lon}&current=temperature_2m,weather_code&timezone=auto`,
        )
        if (res.ok) {
          const data = (await res.json()) as {
            current?: { temperature_2m?: number; weather_code?: number }
          }
          temp = data.current?.temperature_2m ?? null
          code = data.current?.weather_code ?? null
        }
      } catch {
        temp = null
        code = null
      }

      const city = coords.city ?? (await reverseCity(coords.lat, coords.lon))
      const doc: WeatherDoc = {
        version: 1,
        temp,
        code,
        city,
        lat: coords.lat,
        lon: coords.lon,
        fetchedAt: Date.now(),
        geoDeniedAt,
      }
      await setLocalValue(STORAGE_KEY, doc).catch(() => {})
      if (!cancelled) {
        setState({ temp, code, city, loading: false })
      }
    }

    void load()
    return () => {
      cancelled = true
    }
  }, [])

  return state
}

export function weatherIconKind(code: number | null): string {
  if (code === null) return 'cloud'
  if (code === 0) return 'sun'
  if (code === 1 || code === 2) return 'cloud-sun'
  if (code === 3) return 'cloud'
  if (code === 45 || code === 48) return 'cloud-fog'
  if ([51, 53, 55, 56, 57].includes(code)) return 'cloud-drizzle'
  if ([61, 63, 65, 66, 67, 80, 81, 82].includes(code)) return 'cloud-rain'
  if ([71, 73, 75, 77, 85, 86].includes(code)) return 'cloud-snow'
  if ([95, 96, 99].includes(code)) return 'cloud-lightning'
  return 'cloud'
}
