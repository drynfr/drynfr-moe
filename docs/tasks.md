# Checklist Pengerjaan — `moe.drynfr.my.id`

Daftar tugas bertahap dari brainstorming & desain Figma hingga rilis ke Cloudflare Pages.

---

## Tahap 0: Brainstorming & Sinkronisasi Spesifikasi
- [x] Tentukan identitas visual (Dark Mode, avatar & banner Kyaru, inspirasi AniList + Discord).
- [x] Petakan 9 komponen `sakuga-vfx` (`segmented`, `popover`, `toggle`, `progress`, `slider`, `input`, `checkbox`, `button`, `toast`).
- [x] Tentukan strategi media dinamis (YouTube IFrame API + config JSON di Cloudflare Worker/KV, volume default 25%).
- [x] Tetapkan Guestbook sebagai halaman terpisah (`/guestbook`) + CTA/tombol dari halaman Home.
- [x] Tetapkan arsitektur CSS global (`global.css`) + page-scoped CSS per halaman.
- [x] Finalisasi 3 menu navbar (`Home` · `Anime` · `Guestbook` / ID: `Beranda` · `Anime` · `Buku Tamu`).
- [x] Tetapkan alur halaman `/anime` (khusus Anime): **Favorites** sebagai *fanned curved carousel* ala `gianmarcocavallo.com/playground/carousel/` (ID di KV) + **Watchlist** auto-sync khusus 2 list (`Ongoing` & `Watching`) dari AniList `user/drynfr` tanpa manual import.
- [x] Tetapkan maskot chibi Kyaru untuk Page Loader `1.25s` dan standar UI bebas AI slop.
- [ ] Konfirmasi tech stack frontend (Astro vs lainnya) dan backend Guestbook (D1/KV + email notify).

---

## Tahap 1: Desain & Wireframe (Figma)
- [ ] Siapkan aset identitas: avatar Kyaru, banner Kyaru, stiker loader Kyaru, 3 badge AniList, dan favicon.
- [ ] Definisikan design tokens di Figma (Dark Slate surface, Violet/Cyan accent, tipografi, radius, spacing).
- [ ] Desain Global Shell (Desktop `1440px` & Mobile `390px`): Sticky Navbar (`<sakuga-segmented>`, `<sakuga-toggle>`, `<sakuga-popover>`), Page Loader 1.25s (`<sakuga-progress>`), dan Floating Media Bar (`<sakuga-slider>`).
- [ ] Desain halaman **Home / Activity** (Bento 2 kolom: Profile Card, Social, Currently Playing Endfield, Badges, Guestbook CTA, Featured Media Card, AniList Stats/Now Watching, Bluesky feed, Rating System 1–10).
- [ ] Desain halaman **Anime** (Atas: **Favorites** fanned curved carousel di atas grid gelap; Bawah: **Watchlist** 2 tab `Ongoing` & `Watching` auto-sync AniList).
- [ ] Desain halaman **Guestbook** (form `<sakuga-input>`, `<sakuga-checkbox>`, `<sakuga-button>`, state `<sakuga-toast>`, dan Guestbook Wall).
- [ ] Review final desain desktop & mobile sebelum masuk ke kode.

---

## Tahap 2: Frontend Lokal (Selesai)
- [x] Inisialisasi proyek Astro (`drynfr moe`) + arsitektur `global.css` dan page-scoped CSS (`home.css`, `anime.css`, `guestbook.css`).
- [x] Implementasi Global Shell persisten (Astro `<ClientRouter />` + custom `event.swap` pada `main.page-main`): Navbar 3 menu (`<sakuga-segmented>` / `<sakuga-popover>`), EN/ID `<sakuga-toggle>`, Page Loader `1.25s` di dalam `main.page-main` + GIF Kyaru berjalan, dan YouTube player nonstop lintas halaman (`<sakuga-slider>` default 25%, dock disembunyikan di Home MV mode dan muncul di Anime & Guestbook).
- [x] Bangun 3 halaman lengkap (**Home** dengan umur WIB dinamis + Newest Activity 5 terbaru, **Anime** dengan Favorites Fanned Curved Carousel + live `Ongoing`/`Watching`, **Guestbook** dengan seluruh komponen form Sakuga + `<sakuga-toast>`).
- [x] Catat checklist backend terpisah di `docs/backend-todo.md` untuk session berikutnya.

---

## Tahap 3: Integrasi API, Dinamis Media & `sakuga-vfx`
- [ ] Integrasi **AniList GraphQL API** (`userName: "drynfr"`) lewat proxy-cache Cloudflare Pages Function (`/api/anilist`): Favorites Carousel dari daftar ID di KV + Watchlist langsung dari `MediaListCollection(status: CURRENT)` khusus list `Ongoing` & `Watching`.
- [ ] Integrasi **`bsky-embed`** untuk `@drynfr.my.id` di halaman Home dengan styling Dark Mode.
- [ ] Integrasi **YouTube IFrame Player API** + endpoint/config dinamis Cloudflare Worker/KV (mode `audio` vs `mv`, sync `<sakuga-slider>` default 25%).
- [ ] Integrasi **Guestbook API** (Cloudflare Pages Functions + D1/KV) + notifikasi email ke `dary@drynfr.my.id` saat `<sakuga-checkbox>` dicentang + feedback `<sakuga-toast>`.
- [ ] Pasang dan tuning seluruh 9 komponen **`sakuga-vfx`** dengan dukungan `prefers-reduced-motion`.
- [ ] Uji performa, transisi 1.25s, i18n EN/ID, dan handling rate limit API.

---

## Tahap 4: Deploy (Cloudflare Pages)
- [ ] Konfigurasi build command, output directory, KV/D1 bindings, dan environment variables di Cloudflare Pages.
- [ ] Uji preview deployment (`pages.dev`) secara menyeluruh.
- [ ] Hubungkan custom domain **`moe.drynfr.my.id`** melalui DNS Cloudflare & pastikan SSL/HTTPS aktif.
- [ ] Verifikasi produksi: semua 3 halaman (`Home`, `Anime`, `Guestbook`), AniList proxy-cache, Bluesky, YouTube dynamic config, Guestbook + email notify, dan `sakuga-vfx`.
