# Spesifikasi Website — `moe.drynfr.my.id`

Website personal hobby & anime tracker untuk domain **`moe.drynfr.my.id`**, di-host di **Cloudflare Pages**. Identitas visual menggunakan **avatar anime Kyaru** (tanpa foto wajah asli) dengan tema **Dark Mode** dan interaksi bergaya animasi *sakuga* (`sakuga-vfx`).

---

## 1. Tujuan, Identitas & Prinsip Styling

- **Domain:** `moe.drynfr.my.id`
- **Hosting:** Cloudflare Pages + Cloudflare Workers/Pages Functions (+ KV/D1 untuk data dinamis)
- **Identitas & Akun:**
  - Handle: `Drynfr` (`HE/HIM | INFP | 🇮🇩`)
  - AniList: `drynfr`
  - Bluesky: `@drynfr.my.id`
  - Email Notifikasi Guestbook: `dary@drynfr.my.id`
- **Privasi:** Tanpa foto wajah; seluruh profil, banner, dan stiker loader menggunakan ilustrasi/avatar anime (Kyaru).
- **Tema Visual:** Dark Bento Dashboard (terinspirasi AniList + Discord profile):
  - Surface: Dark Slate (`#0F1117` / `#181B24`)
  - Accent: Violet (`#8B5CF6`) + Cyan highlight (`#38BDF8`)
- **Bahasa UI:** Bilingual **EN / ID** melalui `<sakuga-toggle>`, **default EN**.
- **Arsitektur CSS (Vibe-Coding Friendly):**
  - **Global Stylesheet (`global.css`):** Memuat design tokens (CSS variables warna, spacing, radius, tipografi), reset, dan komponen shell global agar tampilan konsisten di semua halaman.
  - **Page-Scoped Stylesheet (`home.css`, `anime.css`, `favorites.css`, `guestbook.css`, dll.):** Styling khusus tiap halaman dipisah agar halaman standalone mudah diubah atau di-override tanpa merusak konsistensi global.

---

## 2. Global Shell & Pemetaan Komponen `sakuga-vfx`

Seluruh kontrol interaktif utama menggunakan Web Components dari `sakuga-vfx` (dengan dukungan `prefers-reduced-motion`):

| Komponen `sakuga-vfx` | Peran & Lokasi |
| --- | --- |
| `<sakuga-segmented>` | Menu navigasi utama website (Desktop, sticky top navbar) |
| `<sakuga-popover>` | Dropdown menu navigasi (Mobile) |
| `<sakuga-toggle>` | Switch bahasa `EN` / `ID` di navbar (default: `EN`) |
| `<sakuga-progress>` | Page loader berdurasi fixed **1.25 detik** di dalam `main.page-main` (navbar & media bar tetap terlihat, tidak bertabrakan dengan animasi menu) ditemani GIF Kyaru berjalan di bawah bar |
| `<sakuga-slider>` | Kontrol volume media player YouTube (**default 25%**) di floating/docked media bar |
| `<sakuga-input>` | Input nama & pesan di form Guestbook |
| `<sakuga-checkbox>` | Centang opsi kirim notifikasi ke `dary@drynfr.my.id` di Guestbook |
| `<sakuga-button>` | Tombol Primary `Send` untuk mengirim pesan Guestbook |
| `<sakuga-toast>` | Banner notifikasi berhasil / gagal kirim pesan Guestbook (bukan button) |

---

## 3. Arsitektur Halaman & Navigasi

Navigasi global terdiri dari **3 menu utama** di `<sakuga-segmented>` (Desktop) / `<sakuga-popover>` (Mobile):
- **EN (default):** `Home` · `Anime` · `Guestbook`
- **ID:** `Beranda` · `Anime` · `Buku Tamu`

### A. Home / Activity (`/`)
Layout **Dark Bento 2 Kolom** di desktop (Sidebar Kiri sticky 4 kolom + Konten Kanan 8 kolom), menumpuk 1 kolom di mobile:
1. **Sidebar Kiri (Identity Card gaya Discord + AniList):**
   - **Hero / Profile:** Banner Kyaru + Avatar Kyaru, nama `Drynfr`, tag `HE/HIM | INFP | 🇮🇩`.
   - **About Me:** Bio singkat (*call me Dary, 21, hanging out since April 21st 2021, J-pop enjoyer*) + catatan *non-native English speaker*. *(Catatan: credit `tharsis on Pixiv` dan link `Photo Dump` dihilangkan).*
   - **Social Links:** `X`, `Last.fm`, `Spotify`, `Discord`, `AniList`, `Bluesky`.
   - **Currently Playing:** `Arknights: Endfield` (`UID: 4444713262`), daftar game rotasi (mis. Rainbow Six Siege), serta link `My Last.fm Stats & Charts`.
   - **My Badges:** 3 badge AniList (`newfriends`, `intimatefriends`, `bestfriends`).
   - **Guestbook CTA:** Tombol / card ajakan menuju halaman `/guestbook`.
2. **Konten Kanan (Activity Stack):**
   - **Featured Media / MV Card:** Player YouTube dinamis (sync dengan `<sakuga-slider>` volume 25%).
   - **AniList Stats & Now Watching:** Statistik ringkas (total anime, episode, mean score) + cuplikan anime *Currently Watching*.
   - **Newest Activity (AniList List Activity):** 5 aktivitas anime list terbaru (`type: ANIME_LIST`, `sort: ID_DESC`) milik `drynfr` lengkap dengan cover, status/progress, waktu relatif, dan link langsung ke AniList (menggantikan embed Bluesky).
   - **Rating System (1–10):** Grid ringkas 2 kolom (1–5 Nope s/d 10 Personal Masterpiece) + catatan perbedaan skor anime vs manga.

### B. Anime (`/anime`) — Favorites Fanned Carousel + Watchlist (`Ongoing` & `Watching`)
Halaman anime terpadu (khusus **Anime**, tanpa manga) dalam 1 alur vertikal:
1. **Bagian Atas — Favorites (Curved / Fanned Sliding Carousel):**
   - Mengikuti gaya `gianmarcocavallo.com/playground/carousel/`: latar grid gelap halus dengan dek kartu poster melengkung/miring (kartu tengah tegak 0° penuh, kartu kiri-kanan miring progresif dan meredup).
   - Data kurasi lewat AniList Anime ID di Cloudflare Worker/KV; metadata (cover, judul, tahun rilis) diambil dari AniList API; klik kartu membuka halaman AniList (`siteUrl`).
2. **Bagian Bawah — Watchlist (`Ongoing` & `Watching` Auto-Sync):**
   - **100% sinkron langsung dengan AniList `user/drynfr`** tanpa manual import.
   - Demi menghemat request GraphQL API, **tidak** mengambil list `All` (ratusan judul). Hanya menampilkan 2 list aktif:
     - **`Ongoing`** (`https://anilist.co/user/drynfr/animelist/Ongoing`)
     - **`Watching`** (`https://anilist.co/user/drynfr/animelist/Watching`)
   - Menampilkan cover, judul, progres episode (`progress / episodes`), dan skor; klik kartu membuka halaman AniList.

### C. Guestbook (`/guestbook`)
Halaman terpisah untuk buku tamu pengunjung (juga dapat diakses lewat tombol/CTA di Home):
1. **Form Guestbook:**
   - `<sakuga-input>` untuk Nama/Handle dan Pesan.
   - `<sakuga-checkbox>` untuk mengirim notifikasi email ke `dary@drynfr.my.id`.
   - `<sakuga-button>` Primary (`Send`) untuk submit.
2. **Feedback:** `<sakuga-toast>` menampilkan status berhasil atau gagal terkirim.
3. **Guestbook Wall:** Daftar kartu pesan dari pengunjung yang tersimpan.

---

## 4. Arsitektur Integrasi Data & API

### A. Dynamic Media Player (YouTube IFrame Player API + Cloudflare KV/Worker)
- **Sumber Media:** YouTube IFrame Player API (dipilih daripada WebM agar ringan & dinamis tanpa redeploy).
- **Konfigurasi Dinamis:** Disimpan di Cloudflare Worker/KV dalam format JSON (mis. `{ "mode": "audio" | "mv", "youtubeId": "2kp67GHIIXQ", "title": "..." }`) sehingga bisa diganti kapan saja antara mode lagu saja (*audio-only*, iframe tersembunyi) atau tampil penuh sebagai MV (`16:9`).
- **Kontrol Volume:** `<sakuga-slider>` mengatur `player.setVolume(value)` dengan nilai default `25%`.
- **Autoplay Policy:** State awal di UI adalah *Paused (Click to Play · 25%)* mengikuti kebijakan autoplay browser.

### B. AniList GraphQL API (Favorites Curated IDs + Auto-Sync `Ongoing` & `Watching`)
- **Sumber Data:** `https://graphql.anilist.co` (`POST`, `userName: "drynfr"`)
  - **Favorites Carousel:** Array `favorites: [108465, ...]` di Cloudflare KV/Worker → fetch metadata via `Page { media(id_in: $ids, type: ANIME) }`.
  - **Watchlist (`Ongoing` & `Watching`):** Langsung dari `MediaListCollection(userName: "drynfr", type: ANIME, status: CURRENT)` (disaring ke list `Ongoing` dan `Watching` saja agar payload ringan dan hemat kuota API; tanpa manual import dan tanpa fetch `All`).
  - **Home Stats:** `User(name: "drynfr") { statistics { anime { count episodesWatched meanScore } } }`.
- **Caching:** Di-proxy lewat Cloudflare Pages Function (`/api/anilist`) dengan Edge Cache / KV TTL 15–30 menit (plus `localStorage` & mock data fallback).

### C. Bluesky Embed (`bsky-embed`)
- **Target Akun:** `@drynfr.my.id` via `<bsky-embed>` di halaman Home, disesuaikan dengan tema Dark Mode dan batas jumlah post (`limit`).

### D. Guestbook Backend & Email Notification
- **Endpoint:** Cloudflare Pages Functions (`/api/guestbook`) untuk `GET` daftar pesan dan `POST` pesan baru.
- **Storage & Notify:** Pesan disimpan di Cloudflare D1 / KV; jika `<sakuga-checkbox>` dicentang, worker memicu pengiriman email notifikasi ke `dary@drynfr.my.id`.

---

## 5. Pertanyaan Terbuka (Brainstorming Sebelum Masuk Figma)

Hal-hal berikut perlu dikunci sebelum mulai membuat desain & kode:
1. **Tech Stack Frontend:** Astro (selaras referensi `astro-bento-portfolio`), React/Vite, atau Plain HTML/CSS/JS?
2. **Backend Guestbook:** Storage pilihan (Cloudflare D1 vs KV) dan layanan kirim email ke `dary@drynfr.my.id` (mis. Resend / Cloudflare Email Workers).
