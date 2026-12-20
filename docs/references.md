# Referensi Teknis — `moe.drynfr.my.id`

Dokumen ini merangkum referensi teknis dan arsitektur yang digunakan untuk membangun website `moe.drynfr.my.id`.

---

## 1. `sakuga-vfx` (Animasi UI Gaya Sakuga)

- **Repository:** https://github.com/finktheartist/sakuga-vfx
- **Lisensi:** MIT License
- **Ringkasan:**
  Library komponen UI berbasis Web Components (*zero dependencies*) dengan fisika pegas (*spring overshoot*), *squash & stretch*, *impact bursts*, dan efek visual bergaya animasi kunci anime (*sakuga*) melalui **shared overlay canvas**.
- **Komponen yang Digunakan (9 Elemen):**
  1. `<sakuga-segmented>` — Menu navigasi full website (Desktop).
  2. `<sakuga-popover>` — Dropdown menu navigasi (Mobile).
  3. `<sakuga-toggle>` — Toggle bahasa `EN` / `ID` (default `EN`).
  4. `<sakuga-progress>` — Loading overlay berdurasi fixed **1.25 detik** pada initial load dan setiap perpindahan halaman.
  5. `<sakuga-slider>` — Kontrol volume media player YouTube (default **25%**).
  6. `<sakuga-input>` — Input teks pada form Guestbook.
  7. `<sakuga-checkbox>` — Centang kirim notifikasi email ke `dary@drynfr.my.id` di Guestbook.
  8. `<sakuga-button>` — Primary button `Send` pada form Guestbook.
  9. `<sakuga-toast>` — Notifikasi status sukses/gagal kirim pesan Guestbook.
- **Catatan Implementasi:**
  - Hormati preferensi `prefers-reduced-motion` untuk aksesibilitas.

---

## 2. YouTube IFrame Player API + Cloudflare Dynamic Config

- **Dokumentasi Resmi:** https://developers.google.com/youtube/iframe_api_reference
- **Alasan Pemilihan:** Lebih fleksibel dan hemat bandwidth dibanding hosting file `.webm` statis; media dapat diganti sewaktu-waktu lewat Cloudflare Worker/KV tanpa redeploy frontend.
- **Contoh Struktur Config JSON (Cloudflare KV / Worker Endpoint `/api/media`):**
  ```json
  {
    "mode": "mv",
    "youtubeId": "2kp67GHIIXQ",
    "title": "Featured Track",
    "defaultVolume": 25
  }
  ```
- **Mode Tampilan:**
  - `mode: "audio"` — IFrame YouTube disembunyikan (`1x1px` / off-screen), UI hanya menampilkan mini player (thumbnail, judul, play/pause, dan `<sakuga-slider>`).
  - `mode: "mv"` — Menampilkan video player `16:9` di Featured Media Card pada halaman Home, tetap sinkron dengan `<sakuga-slider>`.
- **Catatan Implementasi:**
  - Hubungkan event input `<sakuga-slider>` ke `player.setVolume(val)` (rentang `0–100`, default `25`).
  - Browser memblokir autoplay dengan suara; pastikan state awal player adalah *Paused* dan mulai memutar saat user menekan Play.

---

## 3. `bsky-embed` (Embed Feed Bluesky)

- **Repository:** https://github.com/Vincenius/bsky-embed
- **Target Akun:** `@drynfr.my.id`
- **Ringkasan:**
  Web component *framework-agnostic* untuk menyematkan feed/timeline Bluesky (mendukung gambar, external cards, dan video/GIF HLS).
- **Catatan Implementasi:**
  - Gunakan atribut `username="drynfr.my.id"`, sesuaikan tema Dark Mode, dan batasi `limit` / tinggi kontainer agar halaman Home tetap proporsional.

---

## 4. AniList GraphQL API v2 (Curated IDs + Auto Sync)

- **Endpoint:** `https://graphql.anilist.co` (`POST`, `Content-Type: application/json`)
- **Target Username:** `drynfr`
- **Dokumentasi Resmi:** https://anilist.gitbook.io/anilist-apiv2-docs
- **Konfigurasi Kurasi Favorites (Cloudflare KV / Worker JSON):**
  Hanya untuk **Favorites Carousel** — cukup masukkan AniList Anime ID (contoh: `108465` dari `https://anilist.co/anime/108465/...`):
  ```json
  {
    "favorites": [108465]
  }
  ```
- **Query Utama (di-proxy Cloudflare Pages Function `/api/anilist`):**
  1. `Page { media(id_in: $ids, type: ANIME) }` — Metadata Favorites Carousel (`id`, `siteUrl`, `title`, `coverImage`, `seasonYear`, `format`).
  2. `MediaListCollection(userName: "drynfr", type: ANIME, status: CURRENT)` — **Watchlist auto-sync** khusus 2 list aktif (`Ongoing` dan `Watching`), tanpa manual import dan tanpa fetch `All` demi hemat kuota GraphQL.
  3. `User(name: "drynfr")` — Statistik profil anime (`count`, `episodesWatched`, `meanScore`) untuk halaman Home.
- **Contoh Query Gabungan:**
  ```graphql
  query ($userName: String, $ids: [Int]) {
    Page(perPage: 20) {
      media(id_in: $ids, type: ANIME) {
        id
        siteUrl
        episodes
        format
        seasonYear
        title { romaji english userPreferred }
        coverImage { large extraLarge }
      }
    }
    MediaListCollection(userName: $userName, type: ANIME, status: CURRENT) {
      lists {
        name
        isCustomList
        entries {
          mediaId
          status
          score
          progress
          media {
            id
            siteUrl
            episodes
            title { userPreferred }
            coverImage { large }
          }
        }
      }
    }
  }
  ```
- **Catatan Implementasi:**
  - Data publik dapat diakses tanpa OAuth token.
  - Gunakan **Cloudflare Pages Function (`/api/anilist`)** sebagai proxy-cache (Edge Cache / KV TTL 15–30 menit) sehingga Favorites & Watchlist tetap sinkron otomatis dengan `user/drynfr` tanpa terkena rate limit (`429 Too Many Requests`).
  - Setiap kartu anime mengarah langsung ke `siteUrl` (`https://anilist.co/anime/<id>`) saat diklik.

---

## 5. Guestbook Backend & Email Notification

- **API Route:** Cloudflare Pages Functions (`/functions/api/guestbook.ts` atau `.js`).
- **Storage:** Cloudflare D1 (SQLite) atau Cloudflare KV untuk menyimpan daftar pesan Guestbook (`id`, `name`, `message`, `createdAt`).
- **Email Notify (`dary@drynfr.my.id`):**
  - Dipicu hanya jika `<sakuga-checkbox>` dicentang saat submit.
  - Opsi pengiriman: Resend API (via `fetch` di Pages Function) atau Cloudflare Email Workers.
  - Tambahkan validasi input & proteksi spam sederhana (mis. rate limit / honeypot / Turnstile).

---

## 6. Referensi UI / Layout & Arsitektur CSS

- **Inspirasi Bento Portfolio (Astro):** https://github.com/Ladvace/astro-bento-portfolio
- **Inspirasi Sliding Carousel (Favorites):** https://gianmarcocavallo.com/playground/carousel/
- **Hosting:** **Cloudflare Pages** (custom domain `moe.drynfr.my.id` via CNAME ke `<project>.pages.dev`).
- **Arsitektur Styling (Global + Page-Scoped):**
  - `styles/global.css` — Design tokens (`:root` variables untuk warna Dark Slate/Violet/Cyan, tipografi, spacing, border-radius), layout shell (navbar, loader, floating media bar), dan utility dasar.
  - `styles/pages/<page>.css` — Styling terisolasi per halaman (`home.css`, `anime.css`, `guestbook.css`) agar halaman standalone yang berbeda dari layout global mudah diatur tanpa efek samping.
