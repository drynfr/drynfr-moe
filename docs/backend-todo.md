# Backend Handoff & Checklist — `drynfr moe` (`moe.drynfr.my.id`)

Dokumen ini merangkum status **Frontend**, **Backend Hardening**, dan **Infrastruktur Produksi Cloudflare Pages** (`drynfr-moe`) yang sudah live di **`https://moe.drynfr.my.id`**.

---

## 1. Status Frontend (Live di Produksi)

Seluruh UI dan arsitektur frontend Astro lulus build statis (`npm run build` → `dist/`) dan aktif di Cloudflare Pages:

- **Brand & Tema:** `drynfr moe`, Dark Charcoal Bento (`#111113` / `#17171A` / `#8B5CF6`), CSS terpisah antara global (`src/styles/global.css`) dan page-scoped (`src/styles/pages/{home,anime,guestbook}.css`).
- **9 Komponen `sakuga-vfx` Aktif:** `<sakuga-segmented>`, `<sakuga-popover>`, `<sakuga-toggle>` (EN/ID, default EN), `<sakuga-progress>` (1.25s skala `0.6x` di dalam `main.page-main` + GIF Kyaru berjalan), `<sakuga-slider>` (default 25%), `<sakuga-input>`, `<sakuga-checkbox>`, `<sakuga-button>`, `<sakuga-toast>`.
- **SPA Swap Anti-Putus:** Custom `event.swap` pada Astro `<ClientRouter />` hanya menukar isi `<main.page-main>` tanpa melepas `<body>`, `<header>`, `#yt-persistent-shell`, atau `#media-dock` — animasi navbar mulus dan YouTube player jalan terus lintas halaman tanpa reset.
- **Dynamic Playback Visibility:** Dock pemutar bawah disembunyikan di `Home` (saat mode `mv`) dan muncul otomatis di `Anime` & `Guestbook` dengan judul otomatis dari YouTube oEmbed.
- **Umur Dinamis WIB:** Dihitung otomatis dari `10 Desember 2005` terkunci ke zona waktu `Asia/Jakarta` (WIB).
- **Halaman:**
  - `/` (`Home`): Profile Kyaru, Bio WIB dinamis, Socials, Currently Playing (Arknights: Endfield), Badges dinamis (`/api/badges` via KV), Guestbook CTA, Now Listening (YouTube MV/Audio), AniList Stats, Newest Activity (5 terbaru filter `ANIME_LIST`), Rating System 1–10.
  - `/anime`: Favorites Fanned Curved Carousel (auto-slide `3.5s`, pause saat hover, cooldown `5s`, tombol `Open`/`Buka` pojok kanan atas) + Now Watching (`Ongoing` & `Watching` live dari AniList `drynfr`; grid di desktop, compact list di mobile).
  - `/guestbook`: Form Sakuga UI (email tujuan disembunyikan dari HTML publik) + Cloudflare Turnstile + Message Wall D1.

---

## 2. Status Backend & Produksi Cloudflare Pages (`drynfr-moe`)

### A. Cloudflare Pages, Domain & Security Baseline
- [x] `wrangler.toml` terkonfigurasi (`name = "drynfr-moe"`, `MOE_KV`, `MOE_DB`, `TURNSTILE_SITE_KEY`).
- [x] Security baseline global di `functions/api/_middleware.js` + `lib/backend/security.js` (strict CORS `https://moe.drynfr.my.id`, CSP/nosniff/DENY/CORP/HSTS headers, validasi method `405` & `Content-Type: application/json` `415`, streaming body cap 4 KB → `413`, sanitasi XSS/control/zero-width chars).
- [x] Repo terhubung ke **Cloudflare Pages** (`drynfr-moe`, build `npm run build` → `dist`).
- [x] Custom domain **`moe.drynfr.my.id`** aktif (`CNAME → drynfr-moe.pages.dev`, SSL Full, TLS 1.2+, Always Use HTTPS).
- [ ] *(Opsional Edge Layer)* Pasang 2–3 WAF Custom Rules & Edge Rate Limiting Rules di Cloudflare Dashboard dari [`docs/cloudflare-security-waf.md`](./cloudflare-security-waf.md).

### B. Cloudflare KV Namespace (`MOE_KV`) — Dynamic Config
- [x] `/api/media`: Validasi ketat `youtubeId` (`/^[a-zA-Z0-9_-]{11}$/`), `mode` (`mv` | `audio`), `defaultVolume` (`0..100`), serta server-side YouTube oEmbed auto-title dengan Edge Cache + KV Cache 24 jam.
- [x] `/api/badges`: Dynamic badges hingga 24 item (validasi URL `https://`), fallback 3 badge bawaan.
- [x] CLI helper cepat tersedia (`npm run kv:media`, `npm run kv:favorites`, `npm run kv:badges`, `npm run kv:seed:local` lewat `scripts/kv-admin.mjs`) & panduan di [`docs/content-guide.md`](./content-guide.md).
- [x] KV Namespace `MOE_KV` produksi ter-bind dan sudah di-seed (`media` & `favorites`).

### C. AniList Proxy & Edge Caching (`functions/api/anilist.js`)
- [x] Read-only allowlisted GraphQL query (tanpa passthrough query bebas, kebal cache-busting query string).
- [x] Dual-layer caching: `caches.default` + KV cache TTL 20 menit (`stale-while-error` 60 menit) + per-IP burst rate limit.
- [x] Mengembalikan `stats`, `activities` (5 terbaru `ANIME_LIST`), `favorites` (`[108465, 20954, 5081, 9253, 107871]`), `ongoing`, dan `watching` untuk `drynfr` (`userId: 5307703`).

### D. Guestbook (`MOE_DB` D1), Turnstile & Resend (`functions/api/guestbook.js`)
- [x] Migrasi SQLite D1 (`migrations/0001_guestbook.sql`) bebas race condition + data dummy sudah dibersihkan di D1 produksi.
- [x] Rate limit ketat **1 pesan per 15 menit (`900s`) per IP** (`CF-Connecting-IP` di-hash SHA-256 dengan `IP_HASH_SALT` di KV + D1 + isolate memory → `429` + `Retry-After`).
- [x] Batas panjang ketat: Nama `1..50` karakter, Pesan `1..500` karakter.
- [x] Bilingual word & spam filter ketat (ID + EN) di `lib/backend/profanity.js` (anti-leetspeak, wildcard, spasi/titik, SARA, NSFW, link/phishing/judol).
- [x] Honeypot field (`website`), deduplikasi pesan identik (`409`), dan Cloudflare Turnstile (`managed`, validasi `hostname` ketat) aktif di produksi.
- [x] Secrets produksi terpasang terenkripsi di Cloudflare Pages (`RESEND_API_KEY`, `TURNSTILE_SECRET_KEY`, `IP_HASH_SALT`).
