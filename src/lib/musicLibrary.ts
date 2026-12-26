/**
 * Library musik lokal berbasis REFERENSI FOLDER (bukan salinan file).
 *
 * Folder musik dibuka lewat File System Access API; hanya handle folder +
 * metadata hasil indeks (judul/artis/cover thumbnail/durasi) yang disimpan
 * di IndexedDB. Audio dibaca langsung dari disk saat diputar via
 * FileSystemFileHandle.getFile() — tidak ada berkas musik yang disalin
 * ke storage browser dan tidak ada yang diunggah ke cloud.
 */

export interface MusicRootRecord {
  id: string
  name: string
  handle: FileSystemDirectoryHandle
  addedAt: number
}

export interface MusicTrackRecord {
  id: string
  rootId: string
  fingerprint: string
  relativePath: string
  playlist: string
  name: string
  title: string
  artist: string
  album: string
  durationSec: number | null
  favorite: boolean
  addedAt: number
  coverThumb: Blob | null
  /** Hanya untuk lagu hasil impor salinan (fallback browser tanpa File System Access). */
  blob?: Blob
}

export type MusicTrackMeta = MusicTrackRecord

export interface MusicRootMeta {
  id: string
  name: string
  permission: PermissionState
}

const DB_NAME = 'yuiitab-music'
const TRACKS_STORE = 'tracks'
const ROOTS_STORE = 'roots'
const DB_VERSION = 2
export const MUSIC_CHANGED_EVENT = 'yuiitab:music-changed'

export function notifyMusicChanged(): void {
  window.dispatchEvent(new Event(MUSIC_CHANGED_EVENT))
}

const AUDIO_EXTENSIONS = new Set(['mp3', 'm4a', 'aac', 'ogg', 'oga', 'opus', 'flac', 'wav', 'webm'])

export function isAudioFile(file: File): boolean {
  if (file.type.startsWith('audio/')) return true
  const ext = file.name.split('.').pop()?.toLowerCase() ?? ''
  return AUDIO_EXTENSIONS.has(ext)
}

export function playlistOf(relativePath: string): string {
  const segments = relativePath.split('/').filter(Boolean)
  if (segments.length >= 3) return segments[1]
  return segments[0] ?? 'Musik'
}

function fingerprint(relativePath: string, file: File): string {
  return `${relativePath}|${file.size}|${file.lastModified}`
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION)
    request.onupgradeneeded = () => {
      const db = request.result
      if (!db.objectStoreNames.contains(TRACKS_STORE)) {
        db.createObjectStore(TRACKS_STORE, { keyPath: 'id' })
      }
      if (!db.objectStoreNames.contains(ROOTS_STORE)) {
        db.createObjectStore(ROOTS_STORE, { keyPath: 'id' })
      }
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

async function runTx<T>(
  storeName: string,
  mode: IDBTransactionMode,
  fn: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const db = await openDb()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, mode)
    const req = fn(tx.objectStore(storeName))
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
    tx.oncomplete = () => db.close()
    tx.onerror = () => reject(tx.error)
  })
}

// ── Tag parsing (ID3v1/v2 + FLAC) ──

interface Mp3Tags {
  title?: string
  artist?: string
  album?: string
  picture?: { data: Uint8Array; format: string }
}

function decodeTagText(bytes: Uint8Array, encoding: number): string {
  try {
    if (encoding === 1 || encoding === 2) {
      const swapped = encoding === 2
      const buf = new Uint8Array(bytes.length)
      if (swapped) {
        for (let i = 0; i + 1 < bytes.length; i += 2) {
          buf[i] = bytes[i + 1]
          buf[i + 1] = bytes[i]
        }
      } else {
        buf.set(bytes)
      }
      return new TextDecoder('utf-16le').decode(buf).replace(/^\uFEFF/, '')
    }
    if (encoding === 3) return new TextDecoder('utf-8').decode(bytes)
    return new TextDecoder('iso-8859-1').decode(bytes)
  } catch {
    return ''
  }
}

function cleanTagText(text: string): string {
  return text.replace(/\0+$/g, '').trim()
}

function parseId3v2(buf: Uint8Array): Mp3Tags {
  const tags: Mp3Tags = {}
  if (buf.length < 10 || buf[0] !== 0x49 || buf[1] !== 0x44 || buf[2] !== 0x33) return tags
  const major = buf[3]
  const size =
    ((buf[6] & 0x7f) << 21) | ((buf[7] & 0x7f) << 14) | ((buf[8] & 0x7f) << 7) | (buf[9] & 0x7f)
  const end = Math.min(buf.length, 10 + size)
  let offset = 10
  while (offset + 10 <= end) {
    const frameId = String.fromCharCode(buf[offset], buf[offset + 1], buf[offset + 2], buf[offset + 3])
    if (frameId.startsWith('\0')) break
    const frameSize =
      major >= 4
        ? ((buf[offset + 4] & 0x7f) << 21) |
          ((buf[offset + 5] & 0x7f) << 14) |
          ((buf[offset + 6] & 0x7f) << 7) |
          (buf[offset + 7] & 0x7f)
        : ((buf[offset + 4] << 24) | (buf[offset + 5] << 16) | (buf[offset + 6] << 8) | buf[offset + 7]) >>>
          0
    const dataStart = offset + 10
    const dataEnd = Math.min(end, dataStart + frameSize)
    const chunk = buf.subarray(dataStart, dataEnd)
    if (chunk.length > 0) {
      if (frameId === 'TIT2') tags.title = cleanTagText(decodeTagText(chunk.subarray(1), chunk[0]))
      else if (frameId === 'TPE1') tags.artist = cleanTagText(decodeTagText(chunk.subarray(1), chunk[0]))
      else if (frameId === 'TALB') tags.album = cleanTagText(decodeTagText(chunk.subarray(1), chunk[0]))
      else if (frameId === 'APIC' && !tags.picture) {
        const enc = chunk[0]
        let idx = 1
        let mimeEnd = idx
        while (mimeEnd < chunk.length && chunk[mimeEnd] !== 0) mimeEnd++
        const mime = new TextDecoder('iso-8859-1').decode(chunk.subarray(idx, mimeEnd))
        idx = mimeEnd + 1
        idx += 1
        if (enc === 1 || enc === 2) {
          while (idx + 1 < chunk.length && !(chunk[idx] === 0 && chunk[idx + 1] === 0)) idx += 2
          idx += 2
        } else {
          while (idx < chunk.length && chunk[idx] !== 0) idx++
          idx += 1
        }
        if (idx < chunk.length) {
          tags.picture = { data: new Uint8Array(chunk.subarray(idx)), format: mime || 'image/jpeg' }
        }
      }
    }
    if (frameSize <= 0) break
    offset = dataEnd
  }
  return tags
}

function parseFlac(buf: Uint8Array): Mp3Tags {
  const tags: Mp3Tags = {}
  if (buf.length < 4 || buf[0] !== 0x66 || buf[1] !== 0x4c || buf[2] !== 0x61 || buf[3] !== 0x43) return tags
  let offset = 4
  while (offset + 4 <= buf.length) {
    const header = buf[offset]
    const isLast = (header & 0x80) !== 0
    const type = header & 0x7f
    const length = (buf[offset + 1] << 16) | (buf[offset + 2] << 8) | buf[offset + 3]
    const dataStart = offset + 4
    const dataEnd = Math.min(buf.length, dataStart + length)
    const block = buf.subarray(dataStart, dataEnd)
    if (type === 4 && block.length >= 8) {
      let p = 0
      const readU32 = () => {
        const v = block[p] | (block[p + 1] << 8) | (block[p + 2] << 16) | (block[p + 3] << 24)
        p += 4
        return v >>> 0
      }
      p += readU32()
      const count = readU32()
      for (let i = 0; i < count && p + 4 <= block.length; i++) {
        const len = readU32()
        const text = new TextDecoder('utf-8').decode(block.subarray(p, p + len))
        p += len
        const eq = text.indexOf('=')
        if (eq > 0) {
          const key = text.slice(0, eq).toUpperCase()
          const value = text.slice(eq + 1)
          if (key === 'TITLE') tags.title = value
          else if (key === 'ARTIST') tags.artist = value
          else if (key === 'ALBUM') tags.album = value
        }
      }
    } else if (type === 6 && !tags.picture && block.length >= 4) {
      let p = 4
      const readU32BE = () => {
        const v = (block[p] << 24) | (block[p + 1] << 16) | (block[p + 2] << 8) | block[p + 3]
        p += 4
        return v >>> 0
      }
      if (p + 4 <= block.length) {
        readU32BE()
        const mimeLen = readU32BE()
        const mime = new TextDecoder('iso-8859-1').decode(block.subarray(p, p + mimeLen))
        p += mimeLen
        const descLen = readU32BE()
        p += descLen
        if (p + 16 <= block.length) {
          p += 16
          const dataLen = readU32BE()
          tags.picture = {
            data: new Uint8Array(block.subarray(p, p + dataLen)),
            format: mime || 'image/jpeg',
          }
        }
      }
    }
    if (isLast) break
    offset = dataEnd
  }
  return tags
}

function parseId3v1(tail: Uint8Array): Mp3Tags {
  if (tail.length < 128 || String.fromCharCode(tail[0], tail[1], tail[2]) !== 'TAG') return {}
  const dec = (start: number, len: number) =>
    new TextDecoder('iso-8859-1').decode(tail.subarray(start, start + len)).replace(/\0+$/g, '').trim()
  return { title: dec(3, 30), artist: dec(33, 30), album: dec(63, 30) }
}

async function readTags(file: File): Promise<Mp3Tags> {
  try {
    const head = new Uint8Array(await file.slice(0, Math.min(file.size, 2 * 1024 * 1024)).arrayBuffer())
    if (head[0] === 0x49 && head[1] === 0x44 && head[2] === 0x33) return parseId3v2(head)
    if (head[0] === 0x66 && head[1] === 0x4c && head[2] === 0x61 && head[3] === 0x43) return parseFlac(head)
    if (file.size >= 128) {
      const tail = new Uint8Array(await file.slice(file.size - 128).arrayBuffer())
      return parseId3v1(tail)
    }
  } catch {
    // Fallback ke nama berkas.
  }
  return {}
}

function loadDuration(file: File): Promise<number | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file)
    const audio = new Audio()
    const finish = (value: number | null) => {
      URL.revokeObjectURL(url)
      resolve(value)
    }
    const timer = window.setTimeout(() => finish(null), 8000)
    audio.preload = 'metadata'
    audio.onloadedmetadata = () => {
      window.clearTimeout(timer)
      finish(Number.isFinite(audio.duration) ? audio.duration : null)
    }
    audio.onerror = () => {
      window.clearTimeout(timer)
      finish(null)
    }
    audio.src = url
  })
}

async function makeCoverThumb(picture: Mp3Tags['picture']): Promise<Blob | null> {
  if (!picture?.data?.length) return null
  try {
    const blob = new Blob([picture.data as BlobPart], { type: picture.format || 'image/jpeg' })
    const bitmap = await createImageBitmap(blob)
    const scale = Math.min(1, 128 / Math.max(bitmap.width, bitmap.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(bitmap.width * scale))
    canvas.height = Math.max(1, Math.round(bitmap.height * scale))
    const ctx = canvas.getContext('2d')
    if (!ctx) return null
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    bitmap.close()
    return await new Promise<Blob | null>((resolve) => {
      canvas.toBlob((b) => resolve(b), 'image/webp', 0.8)
    })
  } catch {
    return null
  }
}

// ── Roots (handle folder) ──

interface PermissibleHandle extends FileSystemHandle {
  queryPermission(options?: { mode?: string }): Promise<PermissionState>
  requestPermission(options?: { mode?: string }): Promise<PermissionState>
}

async function ensureReadPermission(handle: FileSystemHandle, request: boolean): Promise<boolean> {
  const opts = { mode: 'read' as const }
  const h = handle as unknown as PermissibleHandle
  if ((await h.queryPermission(opts)) === 'granted') return true
  if (request) {
    return (await h.requestPermission(opts)) === 'granted'
  }
  return false
}

export async function listRoots(): Promise<MusicRootMeta[]> {
  const roots = await runTx<MusicRootRecord[]>(ROOTS_STORE, 'readonly', (store) => store.getAll()).catch(() => [])
  return Promise.all(
    roots.map(async (root) => ({
      id: root.id,
      name: root.name,
      permission: await (root.handle as unknown as PermissibleHandle)
        .queryPermission({ mode: 'read' })
        .catch(() => 'denied' as PermissionState),
    })),
  )
}

export async function getRoot(id: string): Promise<MusicRootRecord | null> {
  const root = await runTx<MusicRootRecord | undefined>(ROOTS_STORE, 'readonly', (store) => store.get(id)).catch(() => undefined)
  return root ?? null
}

export async function requestRootPermission(id: string): Promise<boolean> {
  const root = await getRoot(id)
  if (!root) return false
  return ensureReadPermission(root.handle, true)
}

export async function removeRoot(id: string): Promise<void> {
  const tracks = await listMusicRecords()
  for (const track of tracks) {
    if (track.rootId === id) {
      await runTx(TRACKS_STORE, 'readwrite', (store) => store.delete(track.id))
    }
  }
  await runTx(ROOTS_STORE, 'readwrite', (store) => store.delete(id))
  notifyMusicChanged()
}

export async function pickMusicFolder(): Promise<MusicRootRecord | null> {
  const picker = (window as unknown as {
    showDirectoryPicker?: (options?: { mode?: string }) => Promise<FileSystemDirectoryHandle>
  }).showDirectoryPicker
  if (!picker) throw new Error('File System Access API tidak didukung browser ini.')
  const handle = await picker({ mode: 'read' })
  return addRootHandle(handle)
}

export async function addRootHandle(handle: FileSystemDirectoryHandle): Promise<MusicRootRecord> {
  const existing = await runTx<MusicRootRecord[]>(ROOTS_STORE, 'readonly', (store) => store.getAll()).catch(() => [])
  const sameName = existing.find((r) => r.name === handle.name)
  const record: MusicRootRecord = sameName ?? {
    id: crypto.randomUUID(),
    name: handle.name,
    handle,
    addedAt: Date.now(),
  }
  if (sameName) record.handle = handle
  await runTx(ROOTS_STORE, 'readwrite', (store) => store.put(record))
  return record
}

// ── Pengindeksan ──

interface FoundFile {
  file: File
  relativePath: string
}

async function walkDirectory(
  dir: FileSystemDirectoryHandle,
  prefix: string,
  out: FoundFile[],
): Promise<void> {
  const entries = dir.entries() as AsyncIterable<[string, FileSystemHandle]>
  for await (const [name, handle] of entries) {
    if (handle.kind === 'file') {
      const file = await (handle as FileSystemFileHandle).getFile()
      if (isAudioFile(file)) out.push({ file, relativePath: `${prefix}/${name}` })
    } else if (handle.kind === 'directory') {
      await walkDirectory(handle as FileSystemDirectoryHandle, `${prefix}/${name}`, out)
    }
  }
}

export async function indexRoot(
  root: MusicRootRecord,
  requestPermission: boolean,
  onProgress?: (done: number, total: number) => void,
): Promise<{ indexed: number; removed: number; permissionNeeded: boolean }> {
  const granted = await ensureReadPermission(root.handle, requestPermission)
  if (!granted) return { indexed: 0, removed: 0, permissionNeeded: true }

  const found: FoundFile[] = []
  await walkDirectory(root.handle, root.name, found)

  const existing = (await listMusicRecords()).filter((t) => t.rootId === root.id)
  const byFingerprint = new Map(existing.map((t) => [t.fingerprint, t]))
  const byPath = new Map(existing.map((t) => [t.relativePath, t]))
  const seenFingerprints = new Set<string>()
  let indexed = 0

  for (let i = 0; i < found.length; i++) {
    const { file, relativePath } = found[i]
    onProgress?.(i + 1, found.length)
    const fp = fingerprint(relativePath, file)
    seenFingerprints.add(fp)
    if (byFingerprint.has(fp)) continue

    const [tags, durationSec] = await Promise.all([readTags(file), loadDuration(file)])
    const coverThumb = await makeCoverThumb(tags.picture)
    const baseName = file.name.replace(/\.[^.]+$/, '')
    const previous = byPath.get(relativePath)
    const record: MusicTrackRecord = {
      id: previous?.id ?? crypto.randomUUID(),
      rootId: root.id,
      fingerprint: fp,
      relativePath,
      playlist: playlistOf(relativePath),
      name: file.name,
      title: tags.title?.trim() || baseName,
      artist: tags.artist?.trim() || '',
      album: tags.album?.trim() || '',
      durationSec,
      favorite: previous?.favorite ?? false,
      addedAt: previous?.addedAt ?? Date.now(),
      coverThumb,
    }
    await runTx(TRACKS_STORE, 'readwrite', (store) => store.put(record))
    indexed++
  }

  let removed = 0
  for (const track of existing) {
    if (!seenFingerprints.has(track.fingerprint)) {
      await runTx(TRACKS_STORE, 'readwrite', (store) => store.delete(track.id))
      removed++
    }
  }

  if (indexed > 0 || removed > 0) notifyMusicChanged()
  return { indexed, removed, permissionNeeded: false }
}

/**
 * Impor salinan (fallback untuk browser tanpa showDirectoryPicker, mis. Brave):
 * file disalin ke IndexedDB agar tetap bisa diputar persisten. rootId bukan
 * folder asli melainkan penanda 'copied'; playlist tetap diturunkan dari path.
 */
export async function importCopiedEntries(
  entries: Array<{ file: File; relativePath: string }>,
  onProgress?: (done: number, total: number) => void,
): Promise<{ added: number; skipped: number; errors: string[] }> {
  const existing = await listMusicRecords()
  const byFingerprint = new Map(existing.map((r) => [r.fingerprint, r]))
  const byPath = new Map(existing.map((r) => [r.relativePath, r]))
  const errors: string[] = []
  let added = 0
  let skipped = 0

  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i]
    onProgress?.(i + 1, entries.length)
    const fp = fingerprint(entry.relativePath, entry.file)
    if (byFingerprint.has(fp)) {
      skipped++
      continue
    }
    try {
      const [tags, durationSec] = await Promise.all([readTags(entry.file), loadDuration(entry.file)])
      const coverThumb = await makeCoverThumb(tags.picture)
      const baseName = entry.file.name.replace(/\.[^.]+$/, '')
      const previous = byPath.get(entry.relativePath)
      const record: MusicTrackRecord = {
        id: previous?.id ?? crypto.randomUUID(),
        rootId: previous?.rootId ?? 'copied',
        fingerprint: fp,
        relativePath: entry.relativePath,
        playlist: playlistOf(entry.relativePath),
        name: entry.file.name,
        title: tags.title?.trim() || baseName,
        artist: tags.artist?.trim() || '',
        album: tags.album?.trim() || '',
        durationSec,
        favorite: previous?.favorite ?? false,
        addedAt: previous?.addedAt ?? Date.now(),
        coverThumb,
        blob: entry.file,
      }
      await runTx(TRACKS_STORE, 'readwrite', (store) => store.put(record))
      added++
    } catch (err) {
      errors.push(`${entry.file.name}: ${err instanceof Error ? err.message : 'gagal diproses'}`)
    }
  }
  if (added > 0) notifyMusicChanged()
  return { added, skipped, errors }
}

export async function supportsDirectoryPicker(): Promise<boolean> {
  return typeof window !== 'undefined' && 'showDirectoryPicker' in window
}

export async function listMusicRecords(): Promise<MusicTrackRecord[]> {
  const records = await runTx<MusicTrackRecord[]>(TRACKS_STORE, 'readonly', (store) => store.getAll()).catch(() => [])
  // Abaikan catatan lama (hasil salinan versi awal) yang tidak punya rootId.
  return records
    .filter((r) => (typeof r.rootId === 'string' && r.rootId) || r.blob)
    .sort((a, b) => a.addedAt - b.addedAt)
}

export async function setMusicFavorite(id: string, favorite: boolean): Promise<void> {
  const record = await runTx<MusicTrackRecord | undefined>(TRACKS_STORE, 'readwrite', (store) => store.get(id))
  if (!record) return
  record.favorite = favorite
  await runTx(TRACKS_STORE, 'readwrite', (store) => store.put(record))
  notifyMusicChanged()
}

export async function deleteMusicTrack(id: string): Promise<void> {
  await runTx(TRACKS_STORE, 'readwrite', (store) => store.delete(id))
  notifyMusicChanged()
}

/**
 * Ambil File langsung dari disk lewat handle folder (tanpa menyalin).
 * Meminta izin baca bila sesi baru (harus dari gestur pengguna, mis. klik putar).
 */
export async function getMusicFile(track: MusicTrackMeta): Promise<File> {
  const stored = await runTx<MusicTrackRecord | undefined>(TRACKS_STORE, 'readonly', (store) =>
    store.get(track.id),
  ).catch(() => undefined)
  if (stored?.blob) return stored.blob as File
  if (track.blob) return track.blob as File
  const root = await getRoot(track.rootId)
  if (!root) throw new Error('music-root-missing')
  if (!(await ensureReadPermission(root.handle, true))) {
    throw new Error('music-permission-denied')
  }
  const segments = track.relativePath.split('/').filter(Boolean)
  // segments[0] adalah nama folder akar.
  let dir: FileSystemDirectoryHandle = root.handle
  for (const segment of segments.slice(1, -1)) {
    dir = await dir.getDirectoryHandle(segment)
  }
  const fileHandle = await dir.getFileHandle(segments[segments.length - 1])
  return fileHandle.getFile()
}
