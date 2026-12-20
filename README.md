# drynfr moe (`moe.drynfr.my.id`)

Personal hobby hub, anime tracker, and guestbook built with **Astro**, **`sakuga-vfx`**, and **Cloudflare Pages Functions** (KV, D1, Turnstile, Resend).

- **Live:** https://moe.drynfr.my.id
- **Portfolio:** https://drynfr.my.id
- **AniList:** https://anilist.co/user/drynfr

## Features

- **Home (`/`)** — Profile card (dynamic WIB age), socials, currently playing, dynamic badges (`/api/badges` via KV), persistent YouTube MV/audio player (`/api/media`), AniList stats, and 5 latest `ANIME_LIST` activities.
- **Anime (`/anime`)** — Curved fanned Favorites carousel (auto-slide, hover pause, 5s cooldown, direct AniList open link) and live `Ongoing` / `Watching` lists (mobile list view + desktop grid).
- **Guestbook (`/guestbook`)** — Sakuga UI form backed by Cloudflare D1 with strict 1 post / 15 min per IP rate limiting, 50/500 char bounds, XSS protection, ID/EN profanity & spam filtering, honeypot, optional Cloudflare Turnstile verification, and optional email notifications via Resend.
- **Persistent SPA Shell** — Astro `<ClientRouter />` swaps only `<main.page-main>` so navigation and YouTube playback never reset across pages.
- **Bilingual UI** — `EN` / `ID` toggle (default `EN`).

## Tech Stack

- **Frontend:** Astro 5, vanilla CSS (global tokens + page-scoped stylesheets), `sakuga-vfx` Web Components
- **Backend:** Cloudflare Pages Functions (`functions/api/`)
- **Storage & Edge:** Cloudflare KV (`MOE_KV`), Cloudflare D1 (`MOE_DB`), Edge Cache (`caches.default`)
- **Security & Notify:** Cloudflare Turnstile, Resend API, WAF & Edge Rate Limiting

## Project Structure

```text
functions/api/        Cloudflare Pages Functions (/api/anilist, /api/media, /api/badges, /api/guestbook)
lib/backend/          Shared security middleware helpers & bilingual profanity/spam filter
migrations/           Cloudflare D1 SQL migrations
public/               Static images & sakuga-vfx Web Components
scripts/kv-admin.mjs  CLI helper to manage KV keys (media, favorites, badges)
src/                  Astro layouts, pages, mock data, i18n, and stylesheets
docs/                 Technical specs, content guide, backend checklist, and WAF rules
```

## Local Development

```bash
npm install
cp .dev.vars.example .dev.vars   # fill in local test keys if needed
npm run build
npm run kv:seed:local            # seed local D1 schema + KV keys
npm run pages:dev                # run Astro dist + Pages Functions on http://localhost:8788
```

## Dynamic Content Management (KV)

No redeploy required for updating media, favorites, or badges:

```bash
# Update YouTube player (mv | audio)
npm run kv:media -- --id 2kp67GHIIXQ --mode mv --vol 25 --remote

# Update Favorites Carousel (AniList Anime IDs, order preserved)
npm run kv:favorites -- 108465 20954 5081 9253 107871 --remote

# Update Home Badges from JSON file
npm run kv:badges -- --file badges.json --remote
```

## Docs

- [`docs/spec.md`](./docs/spec.md) — Site & UI specification
- [`docs/content-guide.md`](./docs/content-guide.md) — Managing Favorites, Media, and Badges
- [`docs/cloudflare-security-waf.md`](./docs/cloudflare-security-waf.md) — Production setup & Cloudflare WAF/Rate Limiting rules
- [`docs/backend-todo.md`](./docs/backend-todo.md) — Backend status checklist
- [`docs/references.md`](./docs/references.md) — External libraries & API references

## License

Personal project by [@drynfr](https://github.com/drynfr). `sakuga-vfx` is MIT-licensed.
