# Kredit Tema Latar

## Tema Alam

12 foto dari Lorem Picsum (Unsplash). Kredit fotografer tampil di footer New Tab
dan di `src/data/themes.ts`.

## Tema Anime 4K

12 ilustrasi anime dari Wallhaven (https://wallhaven.cc), dikurasi dari kategori
anime ≥3840px purity SFW, lalu dikecilkan ke 1920px WebP oleh
`scripts/fetch-anime-theme.py`. Hak cipta karya asli tetap milik artis masing-masing;
tema ini untuk pemakaian pribadi. Sumber artis per foto (field `source` API Wallhaven):

| ID Wallhaven | Resolusi asli | Sumber artis |
|---|---|---|
| 9mjoy1 | 3840×2160 | https://www.artstation.com/artwork/EaDPkK |
| x6128o | 3840×2160 | https://www.pixiv.net/artworks/69618131 |
| 571998 | 3840×2160 | (tidak dicantumkan di Wallhaven) |
| gpzve7 | 4096×2494 | https://twitter.com/echosdoodle/status/1574347607639412736 |
| yjk6ml | 6000×3375 | https://www.deviantart.com/hangmoon/art/Five-minutes-of-silence-676043151 |
| 72vwpo | 5465×2842 | https://www.pixiv.net/artworks/98112426 |
| 72yzje | 5120×2880 | https://www.pixiv.net/en/artworks/94171738 |
| 96l5xd | 3840×2160 | (tidak dicantumkan di Wallhaven) |
| wy6vqx | 3840×2160 | https://www.pixiv.net/member_illust.php?mode=medium&illust_id=74510189 |
| gwdvxq | 3840×2160 | https://x.com/SSgamer77/status/2089876152781562050 |
| w55m8x | 3840×2160 | https://www.pixiv.net/artworks/115001263 |
| oxv6gl | 3840×2160 | https://www.pixiv.net/en/artworks/78619369 |

Halaman Wallhaven per foto: `https://wallhaven.cc/w/<ID>`.

## Tema Kota Malam & Minimal

Foto dari Lorem Picsum (Unsplash), dipilih dari contact sheet ID 1028–1084 dan
dikecilkan ke WebP 1920px oleh `scripts/fetch-city-minimal-theme.py`.
Kredit per foto tampil di footer New Tab; daftar ID:

- **Kota Malam:** 1029 (Freddie Marriage), 1033 (Erez Attias), 1047 (Sergee Bee),
  1048 (Anthony Delanoix), 1054 (Sérgio Rola), 1065 (Bertrand Zuchuat),
  1067 (Kevin Young), 1071 (Tim Stief), 1075 (Verne Ho), 1078 (Vladimir Kudinov),
  1081 (Julien Moreau), 1063 (Alexandre Perotto)
- **Minimal:** 1031 (Mike Wilson), 1049 (Rosan Harmens), 1051 (Ales Krivec),
  1052 (Annie Spratt), 1055 (Neil Thomas), 1056 (Susanne Feldt),
  1064 (Olivier Miche), 1068 (Padurariu Alexandru), 1073 (Patrick Tomasso),
  1076 (Samuel Zeller), 1079 (Kamesh Vedula), 1082 (Lukas Budimaier)

## Tema Antariksa

Foto domain publik NASA (https://images.nasa.gov), dikecilkan ke WebP 1920px oleh
`scripts/fetch-space-theme.py`. Kredit tampil sebagai "NASA" di footer. ID NASA:

PIA04921, PIA12348, PIA14417, PIA26276, as08-14-2383, PIA21439,
GSFC_20171208_Archive_e000842, GSFC_20171208_Archive_e002076, iss030e119777,
GSFC_20171208_Archive_e001955, PIA03606, iss040e124583

Seleksi v2 (script kini menolak file sumber < 2560px; versi sebelumnya yang
~1024px diganti): semua ID di atas terverifikasi ≥2560px dari file asli NASA.

## Tema Ghibli & Frieren

Dari Wallhaven (kategori anime, purity SFW, ≥3840px), dikecilkan ke WebP 1920px
oleh `scripts/fetch-ghibli-frieren-theme.py`. Hak cipta karya asli tetap milik
artis/studio masing-masing; untuk pemakaian pribadi. Halaman Wallhaven per foto:
`https://wallhaven.cc/w/<ID>`. Kredit per foto tampil di footer New Tab.

- **Ghibli:** 0pk2yp, 1p2ojg, 6dzvzw, 7pqyqe, 85mk1k, 96lx71, 9dz1e8, qz1k95
  (Stephen Njoto), r2oy3w (ricodz), vg8mo8, x621xo, yx5kml (Studio Ghibli)
- **Frieren:** 2yj9mx, gpl8d3, gpvq63, lyjvl2, o5zrj7, ogdrk5 (Morimori), p967oe,
  vq3ykl, 9depzk, e8y51o, kxmx71, 6dxq67 — mayoritas via Pixiv (detail sumber
  ada di output script)
