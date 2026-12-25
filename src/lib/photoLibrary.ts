/**
 * Library foto lokal pengguna (tema Foto Saya).
 *
 * Semua foto HANYA tersimpan di IndexedDB pada device ini — tidak pernah
 * diunggah ke cloud, Supabase, atau repo. Ini disengaja untuk proyek
 * open-source: foto pengguna adalah milik pengguna.
 */

export interface PhotoRecord {
  id: string
  name: string
  createdAt: number
  width: number
  height: number
  favorite: boolean
  /** Blob gambar terkompresi maks 1920px WebP. */
  blob: Blob
  /** Thumbnail 480px untuk grid pengaturan. */
  thumb: Blob
}

export interface PhotoMeta {
  id: string
  name: string
  createdAt: number
  width: number
  height: number
  favorite: boolean
}

const DB_NAME = 'yuiitab-photos'
const STORE_NAME = 'photos'
export const PHOTOS_CHANGED_EVENT = 'yuiitab:photos-changed'

export function notifyPhotosChanged(): void {
  window.dispatchEvent(new Event(PHOTOS_CHANGED_EVENT))
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1)
    request.onupgradeneeded = () => {
      const db = request.result
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' })
      }
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

async function runTx<T>(
  mode: IDBTransactionMode,
  fn: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const db = await openDb()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, mode)
    const req = fn(tx.objectStore(STORE_NAME))
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
    tx.oncomplete = () => db.close()
    tx.onerror = () => reject(tx.error)
  })
}

function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob)
        else reject(new Error('Gagal mengompresi gambar.'))
      },
      type,
      quality,
    )
  })
}

async function processImageFile(file: File): Promise<Omit<PhotoRecord, 'id' | 'createdAt' | 'favorite'>> {
  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(file)
  } catch {
    throw new Error(`Tidak dapat membaca "${file.name}". Format mungkin tidak didukung browser.`)
  }

  try {
    const scale = Math.min(1, 1920 / Math.max(bitmap.width, bitmap.height))
    const width = Math.max(1, Math.round(bitmap.width * scale))
    const height = Math.max(1, Math.round(bitmap.height * scale))

    const full = document.createElement('canvas')
    full.width = width
    full.height = height
    const fullCtx = full.getContext('2d')
    if (!fullCtx) throw new Error('Canvas tidak tersedia.')
    fullCtx.drawImage(bitmap, 0, 0, width, height)

    let blob: Blob
    try {
      blob = await canvasToBlob(full, 'image/webp', 0.82)
    } catch {
      blob = await canvasToBlob(full, 'image/jpeg', 0.85)
    }

    const thumbScale = Math.min(1, 480 / width)
    const thumb = document.createElement('canvas')
    thumb.width = Math.max(1, Math.round(width * thumbScale))
    thumb.height = Math.max(1, Math.round(height * thumbScale))
    const thumbCtx = thumb.getContext('2d')
    if (!thumbCtx) throw new Error('Canvas tidak tersedia.')
    thumbCtx.drawImage(full, 0, 0, thumb.width, thumb.height)
    const thumbBlob = await canvasToBlob(thumb, 'image/webp', 0.75).catch(() =>
      canvasToBlob(thumb, 'image/jpeg', 0.8),
    )

    return { name: file.name, width, height, blob, thumb: thumbBlob }
  } finally {
    bitmap.close()
  }
}

export async function addPhotos(files: File[]): Promise<{ added: number; errors: string[] }> {
  const errors: string[] = []
  let added = 0
  for (const file of files) {
    try {
      const processed = await processImageFile(file)
      const record: PhotoRecord = {
        ...processed,
        id: crypto.randomUUID(),
        createdAt: Date.now(),
        favorite: false,
      }
      await runTx('readwrite', (store) => store.put(record))
      added++
    } catch (err) {
      errors.push(err instanceof Error ? err.message : `Gagal memproses "${file.name}".`)
    }
  }
  if (added > 0) notifyPhotosChanged()
  return { added, errors }
}

export async function listPhotoRecords(): Promise<PhotoRecord[]> {
  const records = await runTx<PhotoRecord[]>('readonly', (store) => store.getAll())
  return records.sort((a, b) => a.createdAt - b.createdAt)
}

export async function listPhotoMetas(): Promise<PhotoMeta[]> {
  const records = await listPhotoRecords()
  return records.map(({ blob: _blob, thumb: _thumb, ...meta }) => meta)
}

export async function setFavorite(id: string, favorite: boolean): Promise<void> {
  const records = await runTx<PhotoRecord | undefined>('readwrite', (store) => store.get(id))
  if (!records) return
  records.favorite = favorite
  await runTx('readwrite', (store) => store.put(records))
  notifyPhotosChanged()
}

export async function deletePhoto(id: string): Promise<void> {
  await runTx('readwrite', (store) => store.delete(id))
  notifyPhotosChanged()
}
