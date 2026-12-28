/**
 * Dokumen offscreen pemutar YouTube latar (Chrome Offscreen API).
 * Embed resmi youtube-nocookie hidup di sini agar lagu tetap bermain
 * setelah panel/New Tab ditutup. Kontrol datang lewat runtime messaging
 * dari halaman New Tab; tombol media keyboard diterima lewat MediaSession.
 */
const container = document.getElementById('player')
let iframe = null
let queue = []
let index = 0
let shuffle = false
let playlistId = ''
let playlistTitle = ''
let played = new Set()
let timer = null
let posSec = 0
let durSec = null
let endedHandled = false
let pausedFlag = false

function embedVideoUrl(videoId) {
  const origin = `chrome-extension://${chrome.runtime.id}`
  const params = new URLSearchParams({
    autoplay: '1',
    rel: '0',
    enablejsapi: '1',
    origin,
    widget_referrer: `https://yuiitab.${chrome.runtime.id}`,
  })
  return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(videoId)}?${params.toString()}`
}

function embedPlaylistUrl(id, atIndex) {
  const origin = `chrome-extension://${chrome.runtime.id}`
  const params = new URLSearchParams({
    listType: 'playlist',
    list: id,
    rel: '0',
    enablejsapi: '1',
    origin,
    widget_referrer: `https://yuiitab.${chrome.runtime.id}`,
  })
  if (typeof atIndex === 'number' && atIndex > 0) params.set('index', String(atIndex + 1))
  return `https://www.youtube-nocookie.com/embed?${params.toString()}`
}

function clearTimer() {
  if (timer !== null) {
    clearTimeout(timer)
    timer = null
  }
}

let loadToken = 0

function ensureIframe(src) {
  if (!iframe) {
    iframe = document.createElement('iframe')
    iframe.setAttribute('allow', 'autoplay; encrypted-media; picture-in-picture')
    // Ukuran player minimum yang direkomendasikan YouTube (480x270).
    iframe.setAttribute('width', '480')
    iframe.setAttribute('height', '270')
    // Autoplay di dokumen offscreen diblokir tanpa aktivasi — mulai manual
    // lewat perintah playVideo setelah iframe dimuat (terbukti bekerja).
    iframe.addEventListener('load', () => {
      const token = loadToken
      // Jabat tangan widget: tanpa ini player tidak mengirim event/posisi.
      iframe.contentWindow?.postMessage(JSON.stringify({ event: 'listening' }), '*')
      for (const delay of [400, 1600]) {
        setTimeout(() => {
          if (token === loadToken && iframe) {
            iframe.contentWindow?.postMessage(
              JSON.stringify({ event: 'command', func: 'playVideo', args: [] }),
              '*',
            )
          }
        }, delay)
      }
    })
    container.appendChild(iframe)
  }
  if (iframe.src !== src) iframe.src = src
}

function pickNext(from) {
  const embeddable = queue.map((tr, i) => i).filter((i) => queue[i].embeddable)
  if (embeddable.length === 0) return -1
  if (shuffle) {
    const candidates = embeddable.filter((i) => i !== from && !played.has(i))
    const pool = candidates.length > 0 ? candidates : embeddable.filter((i) => i !== from)
    if (candidates.length === 0) played.clear()
    if (pool.length === 0) return -1
    return pool[Math.floor(Math.random() * pool.length)]
  }
  return queue.findIndex((tr, i) => i > from && tr.embeddable)
}

function sendCommand(func, args) {
  iframe?.contentWindow?.postMessage(
    JSON.stringify({ event: 'command', func, args: args || [] }),
    '*',
  )
}

function armTimer() {
  clearTimer()
  const track = queue[index]
  if (!track || typeof track.durationSec !== 'number' || pausedFlag) return
  const remaining = Math.max(0, track.durationSec - posSec + 3)
  timer = setTimeout(() => {
    const next = pickNext(index)
    if (next >= 0) {
      index = next
      loadCurrent()
    }
  }, remaining * 1000)
}

function pausePlayback() {
  // Pause asli: player tetap hidup & posisinya dipertahankan.
  sendCommand('pauseVideo')
  pausedFlag = true
  clearTimer()
  try {
    if ('mediaSession' in navigator) navigator.mediaSession.playbackState = 'paused'
  } catch {}
}

function resumePlayback() {
  if (!iframe || !iframe.src || iframe.src.endsWith('about:blank')) {
    loadCurrent()
    return
  }
  sendCommand('playVideo')
  pausedFlag = false
  try {
    if ('mediaSession' in navigator) navigator.mediaSession.playbackState = 'playing'
  } catch {}
  armTimer()
}

function loadCurrent() {
  clearTimer()
  loadToken++
  posSec = 0
  endedHandled = false
  pausedFlag = false
  const track = queue[index]
  if (!track) {
    ensureIframe(embedPlaylistUrl(playlistId))
    setSession('', '')
    return
  }
  played.add(index)
  durSec = typeof track.durationSec === 'number' ? track.durationSec : null
  setSession(track.title, track.channelTitle)
  // Selalu embed per-video: embed playlist memetakan index secara salah
  // untuk playlist YouTube Music (lagu kedua bisa "unavailable").
  ensureIframe(embedVideoUrl(track.videoId))
  if (typeof track.durationSec === 'number') {
    // Durasi diketahui (jalur API key): timer sebagai cadangan auto-lanjut.
    armTimer()
  }
}

async function persistEmbeddable(videoId, embeddable) {
  try {
    const key = 'yuiitab.youtube.v1'
    const stored = await chrome.storage.local.get(key)
    const doc = stored[key]
    if (!doc || !Array.isArray(doc.playlists)) return
    doc.playlists = doc.playlists.map((p) =>
      p.id === playlistId && Array.isArray(p.tracks)
        ? {
            ...p,
            tracks: p.tracks.map((tr) =>
              tr.videoId === videoId ? { ...tr, embeddable } : tr,
            ),
          }
        : p,
    )
    await chrome.storage.local.set({ [key]: doc })
  } catch {
    // Tandai kegagalan persist tidak fatal — antrean tetap jalan.
  }
}

// Event player (selesai/error) — diterima di sini karena dokumen ini
// yang menjadi induk langsung iframe.
window.addEventListener('message', (ev) => {
  if (!ev.origin.includes('youtube')) return
  let data
  try {
    data = typeof ev.data === 'string' ? JSON.parse(ev.data) : ev.data
  } catch {
    return
  }
  if (!data || typeof data !== 'object') return
  const info = data.info
  const state =
    typeof info === 'number' ? info : (info?.playerState ?? info?.playbackState)
  if (data.event === 'infoDelivery' && info && typeof info === 'object') {
    if (typeof info.currentTime === 'number') posSec = info.currentTime
    const d = info.duration ?? info.videoData?.lengthSeconds
    if (typeof d === 'number' && d > 0) durSec = d
  }
  if (state === 1) pausedFlag = false
  else if (state === 2) pausedFlag = true
  if ((data.event === 'onStateChange' || data.event === 'infoDelivery') && state === 0) {
    if (endedHandled) return
    endedHandled = true
    const next = pickNext(index)
    if (next >= 0) {
      index = next
      loadCurrent()
    }
    return
  }
  if (data.event === 'onError') {
    const code = typeof data.data === 'number' ? data.data : info
    if (code === 100 || code === 101 || code === 150) {
      const current = queue[index]
      if (current?.embeddable) {
        current.embeddable = false
        void persistEmbeddable(current.videoId, false)
      }
      const next = pickNext(index)
      if (next >= 0) {
        index = next
        loadCurrent()
      }
    }
  }
})

function setSession(title, artist) {
  try {
    if ('mediaSession' in navigator) {
      navigator.mediaSession.metadata = title
        ? new MediaMetadata({ title, artist: artist || playlistTitle })
        : null
      navigator.mediaSession.playbackState = title ? 'playing' : 'none'
    }
  } catch {
    // MediaSession tidak tersedia — pemutaran tetap jalan.
  }
}

function unload() {
  clearTimer()
  if (iframe) iframe.src = 'about:blank'
  setSession('', '')
}

function status() {
  return {
    playing: Boolean(iframe && iframe.src && !iframe.src.endsWith('about:blank')),
    playlistId,
    title: playlistTitle,
    index,
    shuffle,
    positionSec: posSec,
    durationSec: durSec,
    paused: pausedFlag,
  }
}

if ('mediaSession' in navigator) {
  const on = (action, handler) => {
    try {
      navigator.mediaSession.setActionHandler(action, handler)
    } catch {
      // Action tidak didukung browser ini — abaikan, yang lain tetap jalan.
    }
  }
  on('nexttrack', () => {
    const next = pickNext(index)
    if (next >= 0) {
      index = next
      loadCurrent()
    }
  })
  on('previoustrack', () => {
    for (let i = index - 1; i >= 0; i--) {
      if (queue[i].embeddable) {
        index = i
        loadCurrent()
        break
      }
    }
  })
  on('play', () => resumePlayback())
  on('pause', () => pausePlayback())
  on('stop', () => unload())
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || message.target !== 'offscreen') return
  const { type } = message
  if (type === 'ytPlay') {
    const incoming = Array.isArray(message.tracks) ? message.tracks : []
    if (message.playlistId !== playlistId) played.clear()
    playlistId = message.playlistId || ''
    playlistTitle = message.title || ''
    queue = incoming
    shuffle = Boolean(message.shuffle)
    index = Math.max(0, Math.min(message.index || 0, Math.max(0, queue.length - 1)))
    loadCurrent()
    sendResponse({ ok: true, status: status() })
  } else if (type === 'ytPause') {
    pausePlayback()
    sendResponse({ ok: true, status: status() })
  } else if (type === 'ytResume') {
    resumePlayback()
    sendResponse({ ok: true, status: status() })
  } else if (type === 'ytStop') {
    unload()
    sendResponse({ ok: true, status: status() })
  } else if (type === 'ytNext') {
    const next = pickNext(index)
    if (next >= 0) {
      index = next
      loadCurrent()
    }
    sendResponse({ ok: true, status: status() })
  } else if (type === 'ytPrev') {
    for (let i = index - 1; i >= 0; i--) {
      if (queue[i].embeddable) {
        index = i
        break
      }
    }
    loadCurrent()
    sendResponse({ ok: true, status: status() })
  } else if (type === 'ytSetShuffle') {
    shuffle = Boolean(message.shuffle)
    sendResponse({ ok: true, status: status() })
  } else if (type === 'ytSeek') {
    const sec = Number(message.sec)
    if (Number.isFinite(sec) && iframe) {
      iframe.contentWindow?.postMessage(
        JSON.stringify({ event: 'command', func: 'seekTo', args: [sec, true] }),
        '*',
      )
      posSec = sec
    }
    sendResponse({ ok: true, status: status() })
  } else if (type === 'ytStatus') {
    sendResponse({ ok: true, status: status() })
  }
  return true
})
