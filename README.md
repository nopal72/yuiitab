# YuiiTab

YuiiTab adalah halaman New Tab untuk Chromium (target utama: Brave), terinspirasi oleh Momentum. Ia menampilkan jam, sapaan, latar yang berganti setiap hari, pin web favoritmu, dan tugas hari ini — sebenarnya hal-hal kecil yang sama seperti new tab pada umumnya. Bedanya ada pada detailnya.

Ada kalender libur Indonesia, empat layout yang bisa diganti kapan saja, dan antarmuka dalam tujuh bahasa, termasuk Basa Jawa dan Basa Sunda. Ada juga pemutar musik yang tinggal di halaman yang sama dengan tugas-tugasmu: folder musik di komputermu sendiri, radio internet, dan suara alam yang dihasilkan langsung di browser. Bagian terakhir ini mungkin yang paling tidak terduga dari sebuah halaman tab baru.

Semua data pribadimu — tugas, pin, kegiatan kalender, foto, dan musik — tersimpan di browsermu sendiri. Tidak ada analytics, iklan, atau pelacak.

## Tangkapan Layar

![Halaman utama YuiiTab: jam, sapaan, pencarian, fokus, pin, widget kanan atas, kalender, dan tugas](docs/screenshots/main.jpg)
*Halaman utama — tema Alam, layout Klasik, kalender di atas panel tugas.*

![Panel Pengaturan: tema latar, layout, foto saya lokal, bahasa, dan akun](docs/screenshots/settings.jpg)
*Pengaturan (gear ⚙) — tema latar, empat layout, Foto Saya lokal, bahasa, dan akun.*

![Panel audio dengan daftar stasiun radio lofi dan preset SomaFM](docs/screenshots/audio.jpg)
*Musik & Alam — panel audio dengan radio lofi (Radio Browser + preset SomaFM), mixer suara alam, perpustakaan folder musik lokal, dan EQ 5-band.*

![Layout Fokus dengan jam besar di tengah dan rail pin ikon-saja](docs/screenshots/fokus.jpg)
*Layout Fokus — jam mendominasi, pin menjadi rail ikon.*

![Layout Poster dengan jam rata kiri di bawah](docs/screenshots/poster.jpg)
*Layout Poster — blok jam-sapaan-fokus rata kiri bawah ala majalah.*

## Fitur

### Musik & Suara

Sebagian besar halaman tab baru berhenti di wallpaper dan daftar tugas. Musik biasanya tinggal di aplikasi lain, yang berarti kamu harus berpindah-pindah hanya untuk menyalakan lagu menemani bekerja. Karena itu YuiiTab membawa pemutarnya ke halaman yang sama, lewat tombol **Musik & Alam** di kiri bawah. Ada tiga tab di dalamnya:

- **Perpustakaan lokal** — pilih folder tempat kamu menyimpan musik, dan YuiiTab menyusunnya menjadi daftar putar: judul, artis, dan cover diambil dari tag file (ID3v2/ID3v1/FLAC), sedangkan subfoldermu menjadi playlist sendiri-sendiri. Di Chrome dan Edge, file tidak perlu disalin — YuiiTab cukup mengingat foldernya dan membaca lagu langsung dari disk saat diputar. Di Brave, yang tidak menyediakan cara itu, file disimpan hanya di storage browsermu sendiri. Bagaimanapun jalurnya, musikmu tidak pernah diunggah ke mana pun, dan lagu yang kamu tambahkan di Explorer akan ikut muncul setelah folder dipindai ulang. Ada juga tombol **Acak** untuk satu klik lagu acak dari playlist yang sedang kamu buka, dan tanda ★ untuk lagu favorit
- **Radio** — stasiun-stasiun lofi, chillhip, dan ambient dari Radio Browser API (gratis, tanpa API key; hanya stream HTTPS yang lolos pemeriksaan) beserta preset SomaFM. Bila sebuah stream mati di tengah jalan, YuiiTab berpindah ke stasiun berikutnya
- **Suara Alam** — hujan (dengan petir acak), ombak, hutan, dan kafe, dihasilkan langsung oleh WebAudio tanpa file audio apa pun, jadi ia tetap bekerja saat kamu offline. Ada empat preset siap pakai: *Hujan Kafe*, *Pantai Pagi*, *Fokus Hutan*, dan *Hujan Tenang*

Ketiganya berbagi satu rantai audio yang sama, lengkap dengan EQ lima band (preset bawaan plus Custom yang kamu simpan sendiri) dan limiter agar suara tidak pecah. Radio sengaja melewati EQ supaya stream terdengar apa adanya. Saat musik bermain, pemutar mini tetap terlihat di halaman, tombol media di keyboard atau sistem operasi menampilkan judul lagu, dan timer fokus di kanan atas terhubung dengannya: mulai fokus, musik ikut mulai; jeda, musik ikut memudar.

### Latar & Tema
- **7 tema kurasi**, masing-masing 12 foto 1920px:
  - **Alam** — foto alam dari Unsplash
  - **Anime 4K** — ilustrasi anime scenery dari Wallhaven
  - **Ghibli** — suasana Studio Ghibli dari Wallhaven
  - **Frieren** — perjalanan Frieren dari Wallhaven
  - **Kota Malam** — arsitektur & jalanan kota (Unsplash)
  - **Antariksa** — nebula, galaksi, aurora (NASA, domain publik, terverifikasi ≥2560px)
  - **Minimal** — komposisi sepi dan tekstur tenang (Unsplash)
- **Foto Saya** — tema kedelapan: upload fotomu sendiri (drag & drop, otomatis dikompresi), disimpan hanya di IndexedDB perangkat ini; bisa ditandai favorit untuk rotasi
- Rotasi otomatis **berubah setiap hari**, plus tombol acak / sebelumnya / berikutnya; pilihan manual tersimpan per hari
- Mikro-kredit fotografer tampil sopan di pojok kiri bawah

### Layout
Empat preset susunan yang bisa diganti kapan saja dari panel gear ⚙:

- **Klasik** — seimbang seperti Momentum (jam tengah, pin kiri, tugas kanan bawah)
- **Fokus** — jam besar mendominasi tengah layar, rail pin menjadi ikon-saja
- **Dashboard** — panel tugas besar memanjang di kolom kanan
- **Poster** — jam rata kiri bawah ala poster majalah

Di layar sempit (<1024px) semua layout otomatis memakai susunan responsif yang aman (rail ikon-saja, widget ringkas).

### Produktivitas Sehari-hari
- **Pin web** di rail kiri — tambah dari URL apa pun (judul otomatis dari domain, favicon situs), ubah/hapus saat hover, terbuka di tab yang sama; bawaan awal: YouTube, Gmail, Google Drive, GitHub
- **Pencarian Google** di pill tengah — ketik kata kunci untuk mencari, atau ketik domain untuk langsung menuju situs
- **Fokus hari ini** — satu baris tujuan terjawab harian tepat di bawah jam, klik untuk mengubah
- **Tugas hari ini** — panel kanan bawah ala Task Inbox Momentum: tambah (Enter), centang selesai, hapus; tugas belum selesai otomatis terbawa ke hari berikutnya
- **Widget kanan atas** — timer fokus harian (*Focused Today*, klik untuk mulai/jeda), tanggal hari ini, dan cuaca (Open-Meteo; meminta izin lokasi browser, fallback IP/Semarang)

### Kalender
- Klik widget tanggal di kanan atas membuka panel kalender di sisi kanan, tepat di atas panel tugas (bisa diciutkan, statusnya tersimpan)
- **Tanggal merah Indonesia** lengkap untuk 2026 (termasuk cuti bersama SKB 3 Menteri seperti 18 Agustus & 24 Desember) — dibundel dari dayoffapi, Minggu juga merah
- **Input kegiatan per tanggal** (judul + jam opsional), titik penanda di grid, hapus per item
- Tanggal Hijriah tampil di panel detail via kalender Islam bawaan browser

### Bahasa (7)
Antarmuka tersedia dalam **Bahasa Indonesia, English, 中文 (简体), 日本語, 한국어, Basa Jawa, dan Basa Sunda** — dipilih dari gear ⚙ → Bahasa, tersimpan permanen, dan langsung diterapkan (termasuk sapaan waktu, format jam per locale, dan atribut `lang` dokumen). Deteksi otomatis browser dipakai hanya saat pertama kali.

### Login Google (opsional)
Tombol **Masuk dengan Google** memakai Supabase Auth (OAuth PKCE) untuk sesi/akun. Fitur inti (tema, tugas, pin, kalender, musik) tetap berfungsi penuh tanpa login dan tanpa koneksi internet (kecuali cuaca & radio yang memang butuh jaringan).

## Cara Menggunakan

### Pasang dari rilis (paling mudah)
1. Unduh file zip rilis terbaru dari halaman **Releases** repo ini, lalu ekstrak
2. Di Brave/Chrome buka `brave://extensions` → aktifkan **Developer mode**
3. Klik **Load unpacked** → pilih folder hasil ekstrak (yang berisi `manifest.json`)
4. Buka tab baru — YuiiTab langsung aktif menggantikan halaman New Tab

### Pasang dari kode sumber
Butuh Node.js ≥20.19 (atau ≥22.12) dan npm:

```powershell
git clone https://github.com/nopal72/yuiitab.git
cd yuiitab
npm install
npm run build
```

Hasil build ada di folder `dist/` — muat folder itu lewat **Load unpacked** seperti langkah di atas. Perintah lain:

```powershell
npm run dev        # pengembangan dengan HMR
npm run typecheck  # pemeriksaan tipe TypeScript
npm run lint       # lint (oxlint)
```

### Opsional: aktifkan login Google & cuaca sejak rakitan sendiri
Build dari sumber membaca file `.env` (salin dari `.env.example`):

- `VITE_SUPABASE_URL` + `VITE_SUPABASE_PUBLISHABLE_KEY` — dari project Supabase milikmu sendiri (Authentication → Providers → Google diaktifkan dengan OAuth client bertipe Web; URL redirect yang diizinkan: `https://<ID-extension>.chromiumapp.org/**`). Tanpa ini, tombol login menampilkan pesan ramah dan seluruh fitur lokal tetap jalan
- `VITE_GOOGLE_CLIENT_ID` — dibaca manifest saat build (`npm run build` ulang setelah mengisinya)

## Ringkasan Penggunaan Harian

| Kebutuhan | Di mana |
|---|---|
| Ganti tema / upload foto / ganti layout / bahasa / akun | Gear ⚙ kanan atas → Pengaturan |
| Ganti wallpaper saat itu juga | Tombol ‹ › 🔀 kiri bawah |
| Tambah situs favorit | **+ Tambah tautan** di rail kiri |
| Cari / langsung ke situs | Pill pencarian tengah (Enter) |
| Tulis tujuan hari ini | Baris bergaris di bawah jam |
| Tambah & centang tugas | Panel **Tugas Hari Ini** kanan bawah |
| Lihat/tambah kegiatan | Klik widget tanggal kanan atas, atau panel kalender di atas tugas |
| Mulai sesi fokus + musik | Klik lingkaran fokus kanan atas, atau tombol **Musik & Alam** |
| Putar musik dari folder sendiri | **Musik & Alam → Perpustakaan → Pilih Folder Musik**, lalu klik lagu atau **Acak** |
| Ganti bahasa | Gear ⚙ → Bahasa |

Data bersifat **local-first**: halaman selalu dirender dari chrome.storage.local + IndexedDB (foto & musik lokal) tanpa menunggu jaringan. Bila kamu login Google, tugas/pin/kegiatan kalender **tersinkron teks-saja** ke Supabase milikmu sendiri dan bisa dimatikan per kategori di Pengaturan → Data & Privasi (Kalender default mati). File foto dan musik **tidak pernah** ikut tersinkron ke mana pun.

## Privasi

- Foto yang kamu upload (tema Foto Saya) dan file musik dari foldermu **tidak pernah meninggalkan perangkatmu** — tidak ke cloud, tidak ke repo, tidak ke mana pun; sengaja begitu agar proyek open-source ini tidak pernah menampung data pengguna. Di Chrome/Edge musik hanya diindeks sebagai referensi folder; di Brave salinannya pun hanya berada di IndexedDB profil browsermu sendiri
- Tidak ada analytics/telemetry pihak ketiga; panggilan jaringan hanya ke: Supabase (login, bila dikonfigurasi), Open-Meteo + BigDataCloud/ipapi (cuaca), Radio Browser API + stream stasiun (musik), layanan favicon Google & Simple Icons (ikon pin), dan DNS-over-HTTPS tidak dipakai
- Izin lokasi untuk cuaca hanya dipakai mengambil koordinat; penolakanmu dihormati dengan fallback IP/Semarang dan tidak ditanya ulang selama 7 hari

## Teknologi

React 19 + TypeScript + Vite + `@crxjs/vite-plugin` (Manifest V3, `chrome_url_overrides.newtab`), Tailwind CSS v4, Zustand, Zod, Supabase-js, WebExtension Polyfill, font Plus Jakarta Sans ter-bundle lokal.

Struktur inti:

```
src/
  newtab/      halaman New Tab (grid zona layout, panel, modal kalender)
  lib/         i18n (7 bahasa), audio engine, storage, hooks fitur
  data/        tema & foto, dataset libur Indonesia, quote
scripts/       pengunduh kurasi tema (Wallhaven/Picsum/NASA) & dataset libur
public/        foto tema (WebP 1920px) & font
docs/          checklist manual & kredit tema
```

## Kredit & Lisensi Aset

- Tema **Alam, Kota Malam, Minimal**: foto Unsplash via Lorem Picsum — bebas lisensi, kredit fotografer di footer & `src/data/themes.ts`
- Tema **Antariksa**: foto domain publik NASA — bebas lisensi
- Tema **Anime 4K, Ghibli, Frieren**: kurasi Wallhaven (≥3840px, SFW) — **hak cipta tetap milik artis/studio aslinya**; bundel ini ditujukan untuk pemakaian pribadi. Kredit dan sumber artis per foto tercatat di `docs/THEME-CREDITS.md`
- Quote harian berbahasa Inggris tampil apa adanya di semua locale

## Roadmap

- Sinkronisasi pengaturan (tema/bahasa/EQ) antar-device lewat tabel profil Supabase
- Kegiatan berulang di kalender (mis. ulang tahun) dan dataset libur 2027+
- Lokalisasi kutipan harian untuk bahasa lain
- Rilis otomatis lewat GitHub Actions

---

Dibuat oleh [@nopal72](https://github.com/nopal72) — terima kasih sudah mampir. Kalau YuiiTab menemani harimu membuka tab baru, bintang di repo ini akan sangat membantu.
