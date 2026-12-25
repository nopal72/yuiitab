import { useCallback, useEffect, useRef, useState } from 'react'
import {
  PHOTOS_CHANGED_EVENT,
  addPhotos,
  deletePhoto,
  listPhotoRecords,
  setFavorite,
  type PhotoMeta,
} from './photoLibrary'

export interface CustomPhoto extends PhotoMeta {
  thumbUrl: string
}

/**
 * Daftar foto lokal untuk grid pengaturan Foto Saya.
 * Object URL thumbnail dibuat di sini dan dicabut saat refresh/unmount.
 */
export function useCustomPhotos() {
  const [photos, setPhotos] = useState<CustomPhoto[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const thumbUrlsRef = useRef<string[]>([])

  const refresh = useCallback(
    () =>
      listPhotoRecords()
        .catch(() => [])
        .then((records) => {
          for (const url of thumbUrlsRef.current) URL.revokeObjectURL(url)
          const next = records.map((record) => ({
            id: record.id,
            name: record.name,
            createdAt: record.createdAt,
            width: record.width,
            height: record.height,
            favorite: record.favorite,
            thumbUrl: URL.createObjectURL(record.thumb),
          }))
          thumbUrlsRef.current = next.map((p) => p.thumbUrl)
          setPhotos(next)
        }),
    [],
  )

  useEffect(() => {
    void refresh()
    const handler = () => void refresh()
    window.addEventListener(PHOTOS_CHANGED_EVENT, handler)
    return () => {
      window.removeEventListener(PHOTOS_CHANGED_EVENT, handler)
      for (const url of thumbUrlsRef.current) URL.revokeObjectURL(url)
      thumbUrlsRef.current = []
    }
  }, [refresh])

  const upload = useCallback(
    async (files: File[]) => {
      if (files.length === 0) return
      setBusy(true)
      setError(null)
      try {
        const result = await addPhotos(files)
        if (result.errors.length > 0) {
          setError(result.errors.join(' '))
        }
        await refresh()
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Gagal mengunggah foto.')
      } finally {
        setBusy(false)
      }
    },
    [refresh],
  )

  const toggleFavorite = useCallback(
    async (id: string, favorite: boolean) => {
      await setFavorite(id, favorite)
      await refresh()
    },
    [refresh],
  )

  const remove = useCallback(
    async (id: string) => {
      await deletePhoto(id)
      await refresh()
    },
    [refresh],
  )

  return { photos, busy, error, upload, toggleFavorite, remove, refresh }
}
