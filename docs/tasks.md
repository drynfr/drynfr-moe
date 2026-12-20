# Checklist Pengerjaan — `moe.drynfr.my.id`

Daftar status pengerjaan dari spesifikasi awal hingga rilis produksi di Cloudflare Pages (`https://moe.drynfr.my.id`).

---

## Tahap 0: Brainstorming & Spesifikasi
- [x] Tentukan identitas visual (Dark Mode Charcoal Bento, avatar & banner Kyaru, inspirasi AniList + Discord).
- [x] Petakan 9 komponen `sakuga-vfx` (`segmented`, `popover`, `toggle`, `progress`, `slider`, `input`, `checkbox`, `button`, `toast`).
- [x] Tentukan strategi media dinamis (YouTube IFrame API + config JSON di Cloudflare KV, volume default 25%).
- [x] Tetapkan Guestbook sebagai halaman terpisah (`/guestbook`) + CTA dari Home.
- [x] Tetapkan arsitektur CSS global (`global.css`) + page-scoped CSS per halaman.
- [x] Finalisasi 3 menu navbar (`Home` · `Anime` · `Guestbook` / ID: `Beranda` · `Anime` · `Buku Tamu`).
- [x] Tetapkan alur halaman `/anime`: **Favorites** fanned curved carousel (ID di KV) + **Watchlist** auto-sync khusus 2 list (`Ongoing` & `Watching`) dari AniList `user/drynfr`.
- [x] Konfirmasi tech stack final: **Astro 5** + **Cloudflare Pages Functions** + **KV (`MOE_KV`)** + **D1 (`MOE_DB`)** + **Resend** + **Turnstile**.

---

## Tahap 1: Aset & Desain UI
- [x] Siapkan aset identitas: avatar Kyaru, banner Kyaru, loader GIF/PNG Kyaru, dan favicon.
- [x] Definisikan design tokens (`global.css`) dan styling terisolasi per halaman (`home.css`, `anime.css`, `guestbook.css`).
- [x] Tuning mobile layout (Now Watching list compact bergaya AniList di `<= 768px`, Sakuga loader skala `0.6x`).

---

## Tahap 2: Frontend Astro
- [x] Implementasi Global Shell persisten (`BaseLayout.astro` + `<ClientRouter />` custom swap `main.page-main`).
- [x] Bangun 3 halaman lengkap (`Home`, `Anime`, `Guestbook`) dengan i18n bilingual `EN`/`ID`.
- [x] Perbaiki Favorites Carousel (auto-slide `3.5s`, hover pause, cooldown `5s`, tombol `Open`/`Buka` pojok kanan atas, fix double-jump).
- [x] Sembunyikan alamat email pribadi dari HTML publik form Guestbook.

---

## Tahap 3: Backend Hardening & API (`functions/api/`)
- [x] Security middleware global (`_middleware.js` + `lib/backend/security.js`): strict CORS, CSP/nosniff/DENY/HSTS, validasi method/Content-Type, batas payload 4 KB (`413`), sanitasi XSS.
- [x] `/api/anilist`: allowlisted query + Edge/KV cache 20 menit + per-IP burst rate limit.
- [x] `/api/media`: validasi `youtubeId` 11 karakter + YouTube oEmbed auto-title cache 24 jam.
- [x] `/api/badges`: dynamic badges dari KV (`MOE_KV` key `badges`, maks 24 item).
- [x] `/api/guestbook`: D1 storage, cooldown 15 menit/IP, batas 50/500 karakter, strict profanity/spam filter ID/EN, honeypot, dedup, Turnstile hostname check, Resend notify.
- [x] CLI helper `scripts/kv-admin.mjs` (`kv:media`, `kv:favorites`, `kv:badges`, `kv:seed:local`) & lulus 17/17 uji endpoint/attack lokal.

---

## Tahap 4: Deploy Produksi (Cloudflare Pages)
- [x] Push repo public GitHub (`drynfr/drynfr-moe`) lengkap dengan `README.md` & `.gitignore` aman.
- [x] Buat & bind produksi `MOE_KV`, `MOE_DB` (migrasi diterapkan, dummy dibersihkan), serta secrets (`RESEND_API_KEY`, `TURNSTILE_SECRET_KEY`, `IP_HASH_SALT`).
- [x] Hubungkan custom domain **`moe.drynfr.my.id`** (`Active`, SSL Full, TLS 1.2+, Always Use HTTPS).
- [ ] *(Opsional)* Pasang Cloudflare WAF Custom Rules & Edge Rate Limiting Rules dari `docs/cloudflare-security-waf.md`.
