import { defineManifest } from '@crxjs/vite-plugin'
import { loadEnv } from 'vite'

export default defineManifest(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  return {
  manifest_version: 3,
  name: 'YuiiTab',
  version: '0.1.0',
  description: 'Tab baru yang tenang: todo, pin web, dan background berganti untuk hari yang fokus.',
  // Kunci publik stabil: membuat Item ID extension sama di semua device/profile.
  // Private key pendamping disimpan lokal di .secrets/ (gitignored), tidak untuk dibagikan.
  key: 'MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAta+hEY3md1YwGrwMYIwqL/HKCxp3TDTXRnROiByy0ibQIzq0YJBsPt4xT5sAVP0udnbyT1l5TExj4bHJyqOwdcYNRgq7cgAxH5wJpJj1FRJEudcCGEY8Ex2o0mRfIS/hsC1tKI4LFBi87UeaQ8ecFiRvyHhFemcL4+MuAxVnsUgO1JXq360IGuOumahE968lwavbXYbJJ1EmdvQPibo++ML/yRHz1RMwW2EdTVDi6BINjfbr0RxdwKtX6GuSCbQlWSkputQTIWxN3q7Lk+epFcs5dRxZgaF3EiR+TOaxE6IRuxzq5pRNljEmHHZ6XONV0pnmLVqAEvXVOKLCJG2ZawIDAQAB',
  permissions: ['storage', 'identity', 'declarativeNetRequestWithHostAccess', 'offscreen'],
  host_permissions: [
    'https://fdvmlqnoiybckxgrcqvj.supabase.co/*',
    'https://api.open-meteo.com/*',
    'https://api.bigdatacloud.net/*',
    'https://ipapi.co/*',
    'https://www.youtube-nocookie.com/*',
    'https://www.youtube.com/feeds/*',
    'https://www.youtube.com/oembed*',
  ],
  declarative_net_request: {
    rule_resources: [
      {
        id: 'youtube_referer',
        enabled: true,
        path: 'rules/youtube-referer.json',
      },
    ],
  },
  content_security_policy: {
    extension_pages: "script-src 'self' 'wasm-unsafe-eval'; object-src 'self'; img-src 'self' data: https://www.google.com https://cdn.simpleicons.org https://*.googleusercontent.com https://i.ytimg.com; media-src 'self' blob: https:; frame-src https://www.youtube-nocookie.com; connect-src 'self' https://fdvmlqnoiybckxgrcqvj.supabase.co https://api.open-meteo.com https://api.bigdatacloud.net https://ipapi.co https://*.radio-browser.info https://*.api.radio-browser.info https://youtube.googleapis.com https://www.googleapis.com https://www.youtube.com;",
  },
  oauth2: {
    // Diisi dari VITE_GOOGLE_CLIENT_ID saat build (lihat .env.example)
    client_id: env.VITE_GOOGLE_CLIENT_ID ?? 'REPLACE_WITH_GOOGLE_CLIENT_ID',
    scopes: ['openid', 'email', 'profile'],
  },
  chrome_url_overrides: {
    newtab: 'src/newtab/index.html',
  },
  }
})
