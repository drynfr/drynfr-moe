# Backend Handoff & Checklist — `drynfr moe` (`moe.drynfr.my.id`)

Dokumen ini merangkum status **Frontend (selesai di lokal)** dan daftar **Backend + Infrastruktur Cloudflare Pages** yang perlu diselesaikan di session berikutnya.

---

## 1. Status Frontend (Sudah Selesai)

Seluruh UI dan arsitektur frontend Astro sudah selesai dibangun dan lulus build statis (`npm run build` → `dist/`):

- **Brand & Tema:** `drynfr moe`, Dark Charcoal Bento (`#111113` / `#17171A` / `#8B5CF6`), CSS terpisah antara global (`src/styles/global.css`) dan page-scoped (`src/styles/pages/{home,anime,guestbook}.css`).
- **9 Komponen `sakuga-vfx` Aktif:** `<sakuga-segmented>`, `<sakuga-popover>`, `<sakuga-toggle>` (EN/ID, default EN), `<sakuga-progress>` (1.25s di dalam `main.page-main` + GIF Kyaru berjalan), `<sakuga-slider>` (default 25%), `<sakuga-input>`, `<sakuga-checkbox>`, `<sakuga-button>`, `<sakuga-toast>`.
- **SPA Swap Anti-Putus:** Custom `event.swap` pada Astro `<ClientRouter />` hanya menukar isi `<main.page-main>` tanpa melepas `<body>`, `<header>`, `#yt-persistent-shell`, atau `#media-dock` — animasi navbar mulus dan YouTube player jalan terus lintas halaman tanpa reset.
- **Dynamic Playback Visibility:** Dock pemutar bawah disembunyikan di `Home` (saat mode `mv`) dan muncul otomatis di `Anime` & `Guestbook` dengan judul otomatis dari video YouTube.
- **Umur Dinamis WIB:** Dihitung otomatis dari `10 Desember 2005` terkunci ke zona waktu `Asia/Jakarta` (WIB) untuk semua pengunjung.
- **Halaman:**
  - `/` (`Home`): Profile Kyaru, Bio WIB dinamis, Socials, Currently Playing (Arknights: Endfield), Badges, Guestbook CTA, Now Listening (YouTube MV/Audio), AniList Stats, Newest Activity (5 terbaru filter `ANIME_LIST`), Rating System 1–10.
  - `/anime`: Favorites Fanned Curved Carousel (`gianmarcocavallo` style) + Now Watching (`Ongoing` & `Watching` live dari AniList `drynfr`).
  - `/guestbook`: Form Sakuga UI + Message Wall (sementara fallback `localStorage` jika `/api/guestbook` belum online).

---

## 2. Status Backend & Hardening (Selesai di Lokal — Siap Deploy Produksi)

Seluruh Cloudflare Pages Functions di `functions/api/` sudah di-hardening dan diuji secara lokal via Wrangler (`MOE_KV` + `MOE_DB` D1):

### A. Setup Cloudflare Pages & Wrangler Lokal
- [x] `wrangler.toml` dibuat untuk development lokal (`npm run pages:dev` / `npx wrangler pages dev dist`) lengkap dengan binding KV `MOE_KV` dan D1 `MOE_DB`.
- [x] Security baseline global di `functions/api/_middleware.js` + `lib/backend/security.js` (strict CORS `https://moe.drynfr.my.id`, CSP/nosniff/DENY headers, method & `Content-Type: application/json` check, streaming body cap 4 KB → `413`, sanitasi XSS/control/zero-width chars).
- [x] Panduan lengkap aturan **Cloudflare WAF & Edge Rate Limiting** tersedia di [`docs/cloudflare-security-waf.md`](./cloudflare-security-waf.md).
- [ ] Deploy: hubungkan repo ke **Cloudflare Pages** (`npm run build` → `dist`), isi `id` KV & `database_id` D1 produksi di `wrangler.toml`, dan arahkan CNAME `moe.drynfr.my.id`.

### B. Cloudflare KV Namespace (`MOE_KV`) — Dynamic Config
- [x] Validasi ketat `youtubeId` (`/^[a-zA-Z0-9_-]{11}$/`), `mode` (`mv` | `audio`), `defaultVolume` (`0..100`), serta server-side YouTube oEmbed auto-title dengan Edge Cache + KV Cache 24 jam di `functions/api/media.js`.
- [x] CLI helper cepat tersedia (`npm run kv:media`, `npm run kv:favorites`, `npm run kv:seed:local` lewat `scripts/kv-admin.mjs`).
- [ ] Buat KV Namespace `MOE_KV` di akun Cloudflare produksi & jalankan `npm run kv:media -- --remote` dan `npm run kv:favorites -- --remote`.

### C. AniList Proxy & Edge Caching (`functions/api/anilist.js`)
- [x] Read-only allowlisted GraphQL query (tanpa passthrough query bebas dari client, tahan serangan cache-busting query string).
- [x] Dual-layer caching: `caches.default` + KV cache TTL 20 menit (`stale-while-error` 60 menit jika AniList `429`/`5xx`) + per-IP burst rate limit.
- [x] Mengembalikan `stats`, `activities` (5 terbaru `ANIME_LIST`), `favorites`, `ongoing`, dan `watching` untuk `drynfr` (`userId: 5307703`).

### D. Guestbook Storage (`MOE_DB` D1) & Email Notify (`functions/api/guestbook.js`)
- [x] Migrasi SQLite D1 (`migrations/0001_guestbook.sql`) bebas race condition + auto-bootstrap schema.
- [x] Rate limit ketat **1 pesan per 15 menit (`900s`) per IP** (`CF-Connecting-IP` di-hash SHA-256 di KV + D1 + isolate memory, mengembalikan `429` + `Retry-After` + countdown waktu tunggu).
- [x] Batas panjang ketat: Nama `1..50` karakter, Pesan `1..500` karakter (menolak kosong atau melebihi batas).
- [x] Bilingual word & spam filter ketat (ID + EN) di `lib/backend/profanity.js` (anti-leetspeak, wildcard `f*ck`, spasi/titik `a.n.j.i.n.g`, `4nj1ng`, SARA, NSFW, dan blokir link/phishing/judol).
- [x] Honeypot field (`website`), deduplikasi pesan identik (`409`), dan verifikasi Cloudflare Turnstile opsional/otomatis saat `TURNSTILE_SECRET_KEY` & `TURNSTILE_SITE_KEY` diisi.
- [x] Pengiriman email notifikasi ter-sanitize ke `dary@drynfr.my.id` via Resend (`RESEND_API_KEY`) hanya saat `notify === true`.
- [ ] Produksi: verifikasi domain `drynfr.my.id` di Resend dan set secret `RESEND_API_KEY` (+ opsional `TURNSTILE_SECRET_KEY`, `IP_HASH_SALT`) di Cloudflare Pages.
