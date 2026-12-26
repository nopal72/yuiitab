# YuiiTab

YuiiTab is a New Tab page for Chromium (Brave first), inspired by Momentum. It shows the clock, a greeting, a background that changes every day, your favourite links, and today's tasks — pretty much the same small things as any new tab page. The difference is in the details.

There is a calendar of Indonesian holidays, four layouts you can switch between whenever you like, and an interface in eleven languages — including Javanese, Sundanese, Batak Toba, Malay, Madurese, and Tetun from Timor. There is also a music player living on the same page as your tasks: a folder of music on your own computer, internet radio, and nature sounds generated right in the browser. That last part is perhaps the most unexpected thing about a new tab page.

All of your personal data — tasks, pins, calendar events, photos, and music — stays in your own browser. No analytics, no ads, no trackers.

## Screenshots

![The YuiiTab home page: clock, greeting, search, focus, pins, top-right widgets, calendar, and tasks](docs/screenshots/main.jpg)
*Home page — Alam theme, Classic layout, with the calendar and task panels open on the right.*

![The first-run onboarding: a welcome card over the blurred home page](docs/screenshots/onboarding.jpg)
*First run — a short, skippable onboarding: language, theme, optional sign-in, and a first link or task.*

![The Settings panel: background theme, layout, local photos, language, and account](docs/screenshots/settings.jpg)
*Settings (gear ⚙) — background theme, four layouts, local photos, language, and account.*

![Settings scrolled to the Data & Privacy section: sync toggles, export/import, storage usage, and clear-local-data](docs/screenshots/settings-data.jpg)
*Settings, continued — per-category sync toggles, JSON export/import, local storage usage, and clear-local-data.*

![The audio panel with a list of lofi radio stations and SomaFM presets](docs/screenshots/audio.jpg)
*Music & Nature — radio: lofi stations from the Radio Browser API plus SomaFM presets.*

![The Nature Sounds tab with rain, ocean, forest, and café sliders and presets](docs/screenshots/noise.jpg)
*Nature Sounds — a generative mixer (rain, ocean, forest, café) with presets; no audio files, works offline.*

![The Library tab with demo playlists derived from subfolders, favourites, and a Shuffle button](docs/screenshots/library.jpg)
*Local library — playlists formed from subfolders, favourites, and shuffle; demo tracks shown for illustration.*

![The Focus layout with a large central clock and an icon-only pin rail](docs/screenshots/fokus.jpg)
*Focus layout — the clock fills the centre, pins become an icon rail.*

![The Dashboard layout with a tall task panel running down the right column](docs/screenshots/dashboard.jpg)
*Dashboard layout — a larger task panel in the right-hand column.*

![The Poster layout with the clock and greeting aligned bottom-left](docs/screenshots/poster.jpg)
*Poster layout — the clock-greeting-focus block sits bottom-left, magazine style.*

## Features

### Music & Sounds

Most new tab pages stop at a wallpaper and a task list. Music usually lives in another app, which means switching back and forth just to put a song on while you work. So YuiiTab brings the player onto the same page, behind the **Music & Nature** button at the bottom-left. Inside there are three tabs:

- **Local library** — pick the folder where you keep your music, and YuiiTab arranges it into playlists: titles, artists, and covers come from the file tags (ID3v2/ID3v1/FLAC), while your subfolders become playlists of their own. On Chrome and Edge the files don't need to be copied at all — YuiiTab simply remembers the folder and reads each song straight from disk when you play it. On Brave, which doesn't offer that, files are stored only in your own browser storage. Either way, your music is never uploaded anywhere, and songs you add in your file manager show up after the folder is rescanned. There's also a **Shuffle** button for one click of a random song from the playlist you're viewing, and a ★ for favourites
- **Radio** — lofi, chillhop, and ambient stations from the Radio Browser API (free, no API key; only HTTPS streams that pass a health check), along with SomaFM presets. If a stream dies midway, YuiiTab moves on to the next station
- **Nature Sounds** — rain (with occasional distant thunder), ocean, forest, and café, generated directly with WebAudio without any audio files, so they keep working offline. Four ready-made presets are included: *Rainy Café*, *Morning Beach*, *Forest Focus*, and *Calm Rain*
- **YouTube** — paste any playlist link (yours or someone else's) and play it in the official embedded player, right on the page. With your own free YouTube Data API key (stored only on your device), YuiiTab also lists the playlist's tracks with thumbnails and durations. Nothing is scraped or downloaded — metadata comes from Google's official API and playback happens in YouTube's own player; videos whose owners disallow embedding link out to YouTube instead

All three share one audio chain, complete with a five-band EQ (built-in presets, plus a Custom setting of your own) and a limiter so nothing clips. Radio deliberately bypasses the EQ so streams sound as they are. While music plays, a mini player stays on the page, media keys and OS controls show the track title, and the focus timer in the top-right is connected to it: start focusing and the music starts with you; pause and it fades out.

### Backgrounds & Themes

- **7 curated themes**, 12 photos each at 1920px:
  - **Alam** — nature photography from Unsplash
  - **Anime 4K** — anime scenery illustrations from Wallhaven
  - **Ghibli** — Studio Ghibli atmospheres from Wallhaven
  - **Frieren** — Frieren's journey from Wallhaven
  - **Kota Malam** — city architecture and streets at night (Unsplash)
  - **Antariksa** — nebulae, galaxies, and auroras (NASA, public domain, verified ≥2560px)
  - **Minimal** — quiet compositions and calm textures (Unsplash)
- **Foto Saya (My Photos)** — an eighth theme: your own photos (drag & drop, automatically compressed), stored only in this device's IndexedDB; any of them can be starred for the rotation
- The background **changes every day** on its own, with shuffle / previous / next buttons when you want a different one; a manual pick is remembered for the day
- A small photographer credit sits discreetly in the bottom-left corner

### Layouts

Four arrangements you can switch between any time from the gear ⚙ panel:

- **Classic** — balanced, like Momentum (clock centre, pins left, tasks bottom-right)
- **Focus** — a large clock takes over the centre of the screen, and the pin rail becomes icons only
- **Dashboard** — a tall task panel runs down the right-hand column
- **Poster** — the clock sits bottom-left, magazine style

On narrow screens (<1024px) every layout falls back to a safe responsive arrangement (icon-only rail, compact widgets).

### Everyday Productivity

- **Web pins** in the left rail — add any URL (title from the domain, site favicon), edit or remove on hover, opens in the same tab; sensible defaults: YouTube, Gmail, Google Drive, GitHub
- **Google search** in the centre pill — type keywords to search, or a domain to go straight there
- **Today's focus** — one line for your daily intention, right under the clock; click to edit
- **Today's tasks** — a panel in the bottom-right, Momentum Task Inbox style: add (Enter), tick off, remove; unfinished tasks carry over to the next day automatically
- **Top-right widgets** — a daily focus timer (*Focused Today*, click to start/pause), today's date, and weather (Open-Meteo; asks the browser for location permission, with IP/Semarang fallback)

### Calendar

- Clicking the date widget at the top-right opens the calendar panel on the right side, just above the task panel (it can be collapsed, and that choice is remembered)
- A complete set of **Indonesian public holidays for 2026** (including joint-leave days such as 18 August & 24 December) — bundled from dayoffapi, with Sundays in red too
- **Per-date events** (title + optional time), a dot marker on the grid, remove per item
- The Hijri date shows in the detail panel via the browser's built-in Islamic calendar

### Languages (11)

The interface is available in **Bahasa Indonesia, English, 中文 (简体), 日本語, 한국어, Basa Jawa, Basa Sunda, Hata Batak (Toba), Bahasa Melayu, Bhâsa Madhurâ, and Lia Tetun** — picked from gear ⚙ → Language, saved permanently, and applied immediately (including time-of-day greetings, per-locale clock formats, and the document `lang` attribute). Browser detection is used only on the first run.

### Google Sign-In (optional)

The **Sign in with Google** button uses Supabase Auth (OAuth PKCE) for your session/account. Core features (themes, tasks, pins, calendar, music) work fully without signing in, and without an internet connection (except weather and radio, which naturally need the network).

## Getting Started

### Install from a release (easiest)

1. Download the latest release zip from this repo's **Releases** page and extract it
2. In Brave/Chrome open `brave://extensions` → turn on **Developer mode**
3. Click **Load unpacked** → choose the extracted folder (the one containing `manifest.json`)
4. Open a new tab — YuiiTab takes over the New Tab page right away

### Install from source

Needs Node.js ≥20.19 (or ≥22.12) and npm:

```powershell
git clone https://github.com/nopal72/yuiitab.git
cd yuiitab
npm install
npm run build
```

The build lands in `dist/` — load that folder with **Load unpacked** as above. Other commands:

```powershell
npm run dev        # development with HMR
npm run typecheck  # TypeScript type checking
npm run lint       # lint (oxlint)
```

### Optional: enable Google sign-in & weather in your own build

A source build reads a `.env` file (copy from `.env.example`):

- `VITE_SUPABASE_URL` + `VITE_SUPABASE_PUBLISHABLE_KEY` — from your own Supabase project (Authentication → Providers → Google enabled with an OAuth client of type Web; allowed redirect URL: `https://<extension-id>.chromiumapp.org/**`). Without these, the sign-in button shows a friendly message and every local feature still works
- `VITE_GOOGLE_CLIENT_ID` — read into the manifest at build time (run `npm run build` again after filling it in)

## Daily Use at a Glance

| What you need | Where |
|---|---|
| Change theme / upload photos / switch layout / language / account | Gear ⚙ top-right → Settings |
| Change the wallpaper right now | ‹ › 🔀 buttons bottom-left |
| Add a favourite site | **+ Add link** in the left rail |
| Search / go straight to a site | Centre search pill (Enter) |
| Write today's intention | The underlined line under the clock |
| Add & tick off tasks | **Today's Tasks** panel, bottom-right |
| See/add events | Click the date widget top-right, or the calendar panel above tasks |
| Start a focus session + music | Click the focus circle top-right, or the **Music & Nature** button |
| Play music from your own folder | **Music & Nature → Library → Choose Music Folder**, click a song or **Shuffle** |
| Change language | Gear ⚙ → Language |

Data is **local-first**: the page always renders from chrome.storage.local + IndexedDB (local photos & music) without waiting for the network. If you sign in with Google, tasks/pins/calendar events **sync as text only** to your own Supabase, and each category can be turned off in Settings → Data & Privacy (Calendar is off by default). Photo and music files **never** sync anywhere.

## Privacy

- Photos you upload (the Foto Saya theme) and music files from your folder **never leave your device** — not to the cloud, not to this repo, nowhere; that is deliberate, so this open-source project never holds user data. On Chrome/Edge music is indexed as a folder reference; on Brave even the copy lives only in your browser profile's IndexedDB
- No third-party analytics/telemetry; network calls go only to: Supabase (sign-in, if configured), Open-Meteo + BigDataCloud/ipapi (weather), the Radio Browser API + station streams (music), and Google & Simple Icons favicon services (pin icons). No DNS-over-HTTPS
- Location permission for weather is used only to get coordinates; a refusal is respected with an IP/Semarang fallback and is not asked again for 7 days

## Tech Stack

React 19 + TypeScript + Vite + `@crxjs/vite-plugin` (Manifest V3, `chrome_url_overrides.newtab`), Tailwind CSS v4, Zustand, Zod, Supabase-js, WebExtension Polyfill, and the Plus Jakarta Sans font bundled locally.

Core structure:

```
src/
  newtab/      the New Tab page (layout zone grid, panels, calendar modal)
  lib/         i18n (11 languages), audio engine, storage, feature hooks
  data/        themes & photos, Indonesian holiday dataset, quotes
scripts/       theme curation downloaders (Wallhaven/Picsum/NASA) & holiday dataset
public/        theme photos (WebP 1920px) & fonts
docs/          manual checklist & theme credits
```

## Asset Credits & Licensing

- **Alam, Kota Malam, Minimal** themes: Unsplash photos via Lorem Picsum — freely licensed, photographer credits in the footer & `src/data/themes.ts`
- **Antariksa**: NASA public-domain photos — freely licensed
- **Anime 4K, Ghibli, Frieren**: Wallhaven curation (≥3840px, SFW) — **copyright remains with the original artists/studios**; this bundle is intended for personal use. Credits and per-photo artist sources are recorded in `docs/THEME-CREDITS.md`
- The daily quote is shown in English, as-is, in every locale

## Roadmap

- Sync settings (theme/language/EQ) across devices via a Supabase profile table
- Recurring calendar events (e.g. birthdays) and the 2027+ holiday dataset
- Daily quote localisation for other languages
- Automated releases through GitHub Actions

---

Made by [@nopal72](https://github.com/nopal72) — thanks for stopping by. If YuiiTab keeps you company whenever you open a new tab, a star on this repo would really help.
