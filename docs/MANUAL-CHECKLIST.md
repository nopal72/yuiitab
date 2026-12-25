# Checklist Manual — Bagian yang Dikerjakan User

Agent tidak bisa melakukan langkah berlabel **MANUAL** karena butuh akun, browser login, atau secret milikmu.
**Jangan pernah menempel password / client secret / nilai `.env` ke chat.** Cukup laporkan "sudah" per nomor.

## A. Sekarang, Paralel dengan M0

### A1. MANUAL — Install GitHub CLI

```powershell
winget install --id GitHub.cli
gh auth login
```

Pilih login via browser saat diminta. Ini dipakai agent nanti untuk repo & rilis di M5.

### A2. MANUAL — Buat project Supabase Cloud

1. Buka https://supabase.com → buat project baru, nama bebas (mis. `yuiitab`; nama project ini internal, tidak harus sama dengan nama extension)
2. Region: **Singapore** (`ap-southeast-1`)
3. Buat DB password yang kuat, simpan di password manager (jangan dibagikan ke siapa pun)
4. Tunggu project selesai dibuat (beberapa menit)

### A3. MANUAL — Isi `.env` dari Supabase

1. Di project baru: Settings → API. Salin **Project URL** dan **publishable key**
2. Di folder project ini, buat file `.env` (salin dari `.env.example`) lalu isi:
   - `VITE_SUPABASE_URL` = Project URL
   - `VITE_SUPABASE_PUBLISHABLE_KEY` = publishable key
3. Baris `VITE_GOOGLE_CLIENT_ID` biarkan dulu (diisi di Bagian C)

> Publishable key memang aman berada di aplikasi klien — yang menjaganya adalah Row Level Security. Yang **tidak** boleh pernah muncul di repo/chat/CSS/JS adalah secret key Supabase dan client secret Google.

### A4. MANUAL — Daftarkan Brave untuk Chrome DevTools MCP

```powershell
setx BRAVE_EXE "C:\Program Files\BraveSoftware\Brave-Browser\Application\brave.exe"
```

Lalu tutup dan buka ulang terminal/OpenCode agar terbaca.

## B. Setelah Agent Selesai M0 (Build Pertama)

### B1. MANUAL — Muat extension di Brave & verifikasi

1. Jalankan `npm run build` (atau minta agent menjalankannya)
2. Buka `brave://extensions` → aktifkan **Developer mode**
3. **Load unpacked** → pilih folder `dist/` di project ini
4. Pastikan ID extension yang tampil sama dengan ID stabil kita:
   `fdemafdhfmmnglchkggjpnnbkbfedapk`
5. Buka **New Tab** baru → harus tampil halaman "YuiiTab" dengan jam berjalan
6. Laporkan ke agent: berhasil / error apa (screenshot error boleh, jangan screenshot secret)

ID di langkah 4 penting: ID inilah yang akan didaftarkan ke Google Cloud pada Bagian C.

## C. Setelah ID Terverifikasi (Prasyarat Spike Login Google / M0.5)

### C1. MANUAL — Google Cloud Console

1. Buka https://console.cloud.google.com → buat/select project (mis. `yuiitab`), abaikan billing — OAuth murni gratis
2. **APIs & Services → OAuth consent screen:** External, nama aplikasi `YuiiTab`, email support = email Google milikmu. Izinkan scope dasar saja (`openid`, email, profile — bawaan). Jika status masih Testing, tambahkan email Google milikmu sebagai **Test user**
3. **Credentials → Create credentials → OAuth client ID**, tipe aplikasi **Chrome Extension**
4. Item ID diisi dengan ID dari Bagian B: `fdemafdhfmmnglchkggjpnnbkbfedapk`
5. Simpan hasilnya: **Client ID** → tulis ke `.env` di baris `VITE_GOOGLE_CLIENT_ID`. **Client secret** → simpan di password manager saja (dipakai di C2, tidak ditulis ke `.env` extension)

### C2. MANUAL — Aktifkan Google di Supabase

1. Dashboard Supabase project-mu → Authentication → Providers → **Google** → Enable
2. Tempel **Client ID** dan **Client secret** dari C1 ke halaman provider tersebut → Save
3. Authentication → URL Configuration: biarkan Site URL default project; tidak perlu redirect extension di sini untuk jalur `signInWithIdToken`

### C3. MANUAL — Sambungkan Supabase MCP ke OpenCode

Setelah project Supabase ada (A2), jalankan sekali di terminal:

```powershell
opencode mcp add supabase --global --url "https://mcp.supabase.com/mcp?project_ref=<PROJECT_REF>&read_only=true&features=database,docs,development"
```

Ganti `<PROJECT_REF>` dengan ref project dari URL dashboard (`https://supabase.com/dashboard/project/<PROJECT_REF>`).
Lalu di OpenCode jalankan `/mcps`, pilih `supabase`, dan login — proses OAuth di browser, token tidak disimpan di file config.

> Mode MCP di atas **read-only** untuk kerja harian. Migration pertama (Bagian D) tetap lewat SQL Editor manual.

## D. Saat Agent Menyediakan Migration Pertama (M3)

### D1. MANUAL — Jalankan SQL di Supabase

1. Agent memberi file di `supabase/migrations/…sql`
2. Dashboard Supabase → SQL Editor → New query → tempel seluruh isi file → Run
3. Pastikan tidak ada error; laporkan hasilnya ke agent (teks error aman dibagikan, tidak mengandung secret)
4. Ulangi pola yang sama untuk setiap file migration berikutnya

### D2. MANUAL — Tes Login Google Pertama (spike M0.5)

Dilakukan bersama agent: klik **Masuk dengan Google** di halaman New Tab, pilih akun Google milikmu di popup, setujui consent. Agent mengamati lewat Chrome DevTools MCP — **agent tidak akan pernah meminta atau mengetik password Google-mu**.

## E. Saat Sync Diuji (M3)

### E1. MANUAL — Profil Brave Kedua

1. Menu profil Brave → buat profil baru (nama bebas, mis. `YuiiTab-Test`)
2. Di profil baru: `brave://extensions` → Developer mode → Load unpacked folder `dist/` yang sama
3. Login Google yang sama di profil baru
4. Tes penerimaan: buat 1 todo di profil utama → harus muncul di profil kedua setelah New Tab dibuka ulang, begitu pula sebaliknya

## F. Menjelang Rilis ke GitHub (M5)

### F1. MANUAL — Keputusan & Otorisasi Repo

1. Tentukan repo `yuiitab` **public** atau **private** (extension hasil build tidak mengandung secret; `.env` tetap tidak ikut)
2. Pastikan `gh auth login` (A1) sudah bisa: cek dengan `gh auth status`
3. Agent yang membuat repo, push kode, dan membuat Release berisi zip — tidak ada langkah manual selain menyetujui nama & visibilitas repo

## Ringkasan Urutan

```
A1 gh ─┐
A2 Supabase cloud ─→ A3 .env ─┐
A4 BRAVE_EXE ─────────────────┤
Agent M0 ─→ B1 load unpacked di Brave ─→ C1 Google Cloud (pakai ID dari B1)
                                        ─→ C2 Google di Supabase ─→ C3 MCP
                                        ─→ D2 spike login Google (M0.5)
Agent M1–M3 ─→ D1 paste SQL ─→ E1 tes dua profil Brave
Semua hijau ─→ F1 repo & rilis GitHub (M5)
```
