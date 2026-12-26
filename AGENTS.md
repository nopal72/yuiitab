# YuiiTab — Aturan Agent

Ekstensi Chromium (Manifest V3) halaman New Tab: background berganti, todo harian, pin web.
Target utama: Brave. Bahasa UI: Indonesia. Distribusi: GitHub (bukan Web Store).

## Stack yang Dikunci

- Vite + React + TypeScript + `@crxjs/vite-plugin` (urutan plugin: `react()`, `tailwindcss()`, `crx()`)
- Tailwind CSS v4 (`@tailwindcss/vite`)
- State: Zustand untuk UI; data persisten lewat wrapper `src/lib/storage.ts`
- Backend: Supabase cloud (Auth Google + Postgres + RLS). Tidak ada Supabase lokal/Docker.
- `webextension-polyfill` untuk portabilitas browser ke depan

## Aturan Keras

1. **Local-first**: New Tab selalu render dari `chrome.storage.local` dulu, sync ke Supabase di background. Jangan pernah menunggu network sebelum render.
2. Semua akses storage lewat `src/lib/storage.ts`. Dilarang akses `chrome.storage` langsung dari komponen.
3. Semua data yang dibaca dari storage/network divalidasi dengan `zod` sebelum dipakai.
4. Permission manifest seminimal mungkin supaya review ringan: `storage`, `identity` (login Google). Host permission hanya domain Supabase project ini.
5. **Tidak ada remote code**: script/font hanya dari bundle lokal (aturan CSP MV3). Dilarang CDN script, termasuk Google GSI — login Google memakai `chrome.identity.launchWebAuthFlow` membuka alur Supabase OAuth PKCE (`signInWithOAuth` → redirect ke `chromiumapp.org` → `exchangeCodeForSession`).
   Catatan: `connect-src` di CSP manifest **wajib** memuat semua origin fetch (Supabase, Open-Meteo, BigDataCloud, ipapi, Radio Browser) — ketiadaannya membuat fetch gagal sebagai "Failed to fetch" (pernah mematahkan login & refresh sesi).
6. **Secrets**: jangan pernah membaca, mencetak, menulis, atau meng-commit isi `.env`, `.secrets/`, Supabase secret key, atau Google client secret. Publishable key Supabase aman di klien karena RLS — yang lain tidak.
7. Jangan dump isi tabel pribadi ke log/chat; verifikasi schema via Supabase MCP read-only secukupnya.
8. Ikuti urutan milestone di `docs/MANUAL-CHECKLIST.md`; satu milestone selesai dan terverifikasi sebelum lanjut.

## Tema Latar

- Tema `alam`: foto Unsplash via Lorem Picsum (bebas lisensi, kredit di data tema).
- Tema `anime`: kurasi Wallhaven ≥4K untuk pemakaian pribadi (hak cipta artis asli; kredit & sumber di `docs/THEME-CREDITS.md`, script unduhan di `scripts/fetch-anime-theme.py`). Jangan publikkan repo berisi tema ini tanpa meninjau ulang lisensinya.
- Tema `kota` & `minimal`: foto Unsplash via Lorem Picsum (script `scripts/fetch-city-minimal-theme.py`).
- Tema `ghibli` & `frieren`: kurasi Wallhaven ≥4K untuk pemakaian pribadi (script `scripts/fetch-ghibli-frieren-theme.py`, kredit di `docs/THEME-CREDITS.md`).
- Tema `antariksa`: foto domain publik NASA, semua terverifikasi ≥2560px dari file asli (script `scripts/fetch-space-theme.py`).
- Tema `custom` ("Foto Saya"): foto upload pengguna **hanya di IndexedDB lokal device ini** (`src/lib/photoLibrary.ts`) — jangan pernah unggah ke cloud/repo.

## Perintah

```powershell
npm run dev        # HMR untuk pengembangan
npm run build      # typecheck + build extension ke dist/ + zip ke release/
npm run typecheck  # hanya pemeriksaan tipe
npm run lint       # oxlint
```

## Selesai Satu Fitur Artinya

- `npm run build` hijau
- Extension dimuat ulang di Brave (`brave://extensions` → Reload) dan New Tab dibuka tanpa error console
- Dilaporkan ke user: yang berubah, cara menguji manual, dan langkah manual berikutnya bila ada
