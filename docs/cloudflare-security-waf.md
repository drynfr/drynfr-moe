# Cloudflare Edge Security, WAF & Rate Limiting Guide — `moe.drynfr.my.id`

Dokumen ini berisi panduan deployment infrastruktur Cloudflare Pages (`MOE_KV`, `MOE_DB`, Resend, Turnstile) serta aturan **Cloudflare WAF Custom Rules & Edge Rate Limiting Rules** siap tempel untuk melindungi seluruh endpoint `/api/*` di level edge sebelum request menyentuh Worker/D1/KV.

---

## 1. Setup Produksi Cloudflare (`KV`, `D1`, `Resend`, `Turnstile`)

### A. Buat KV Namespace (`MOE_KV`) & D1 Database (`MOE_DB`)
```bash
# 1. Buat KV Namespace produksi
npx wrangler kv namespace create MOE_KV

# 2. Buat D1 Database produksi
npx wrangler d1 create moe-drynfr-db
```
Masukkan `id` KV dan `database_id` D1 yang keluar dari perintah di atas ke [`wrangler.toml`](../wrangler.toml), lalu jalankan migrasi D1 dan isi config awal KV:
```bash
# Migrasi tabel guestbook_entries ke D1 produksi
npm run db:migrate:remote

# Seed config awal YouTube Media & AniList Favorites ke KV produksi
npm run kv:media -- --id 2kp67GHIIXQ --mode mv --vol 25 --remote
npm run kv:favorites -- 108465 154587 130003 9253 107871 --remote
```

### B. Pasang Secrets di Cloudflare Pages
1. Verifikasi domain `drynfr.my.id` di dashboard **Resend** (tambahkan record DNS `SPF` & `DKIM` di Cloudflare DNS).
2. Simpan secret ke project Cloudflare Pages (`moe-drynfr`):
```bash
npx wrangler pages secret put RESEND_API_KEY --project-name moe-drynfr
npx wrangler pages secret put IP_HASH_SALT --project-name moe-drynfr

# Opsional: aktifkan verifikasi wajib Cloudflare Turnstile di form Guestbook
npx wrangler pages secret put TURNSTILE_SECRET_KEY --project-name moe-drynfr
```
*(Jika memakai Turnstile, isi juga `TURNSTILE_SITE_KEY = "0x4AAAAAAA..."` di bagian `[vars]` pada `wrangler.toml` — form `/guestbook` otomatis mendeteksi dan merender widget Turnstile dark theme tanpa mengubah layout saat kosong).*

---

## 2. Cloudflare WAF Custom Rules (Dashboard → Security → WAF → Custom rules)

Cloudflare Free Plan menyediakan hingga **5 Custom Rules**. Pasang 3 rule berikut secara berurutan agar trafik berbahaya langsung diblokir di Edge (menghemat kuota Pages Functions, KV, dan D1):

### Rule 1 — `API Method & Content-Type Allowlist` (Action: **Block**)
Memblokir seluruh HTTP method ilegal pada `/api/*`, menolak selain `GET/HEAD/OPTIONS` pada `/api/anilist` & `/api/media`, dan mewajibkan `Content-Type: application/json` pada `POST /api/guestbook`:

```txt
(
  http.host eq "moe.drynfr.my.id" and
  starts_with(http.request.uri.path, "/api/") and
  not http.request.method in {"GET" "HEAD" "POST" "OPTIONS"}
) or (
  http.host eq "moe.drynfr.my.id" and
  http.request.uri.path in {"/api/anilist" "/api/media" "/api/badges"} and
  not http.request.method in {"GET" "HEAD" "OPTIONS"}
) or (
  http.host eq "moe.drynfr.my.id" and
  http.request.uri.path eq "/api/guestbook" and
  http.request.method eq "POST" and
  not starts_with(lower(http.request.headers["content-type"][0]), "application/json")
)
```

### Rule 2 — `Guestbook Cross-Origin & Jumbo Payload Shield` (Action: **Block**)
Memblokir `POST /api/guestbook` lintas domain (CSRF/cross-origin spammer), request tanpa `User-Agent`, atau body > 4 KB (`4096` bytes) langsung di Edge:

```txt
(
  http.host eq "moe.drynfr.my.id" and
  http.request.uri.path eq "/api/guestbook" and
  http.request.method eq "POST"
) and (
  (len(http.request.headers["origin"]) gt 0 and any(http.request.headers["origin"][*] ne "https://moe.drynfr.my.id")) or
  (http.request.headers["sec-fetch-site"][0] eq "cross-site") or
  (http.request.body.size gt 4096) or
  (http.user_agent eq "")
)
```

### Rule 3 — `High Threat Score / Bad Bot Challenge on /api/*` (Action: **Managed Challenge**)
Menantang IP bereputasi buruk atau bot otomatis yang mencoba memukul `/api/*`:

```txt
(
  http.host eq "moe.drynfr.my.id" and
  starts_with(http.request.uri.path, "/api/")
) and (
  cf.threat_score gt 15 or
  (http.request.uri.path eq "/api/guestbook" and http.request.method eq "POST" and cf.client.bot)
)
```

---

## 3. Cloudflare Edge Rate Limiting Rules (Security → WAF → Rate limiting rules)

> **Catatan Arsitektur 2-Lapis:**
> - **Lapis 1 (Edge WAF Rate Limit):** Menahan serangan banjir DDoS / burst bot di level jaringan sebelum masuk Worker.
> - **Lapis 2 (Application KV + D1 Rate Limit di `functions/api/guestbook.js`):** Menegakkan aturan bisnis ketat **maksimal 1 pesan per 15 menit (`900` detik) per IP** secara presisi lengkap dengan JSON countdown sisa waktu tunggu (`Retry-After`).

### Rate Limit Rule A — `Guestbook POST Flood Shield`
- **If incoming requests match:**
  ```txt
  (http.host eq "moe.drynfr.my.id" and http.request.uri.path eq "/api/guestbook" and http.request.method eq "POST")
  ```
- **With the same:** `IP`
- **Threshold:**
  - *Cloudflare Free Plan (window 10 detik):* **3 requests per 10 seconds** → Action: **Block** for `10 seconds` (pesan kedua yang lolos dalam <15 menit tetap ditolak `429` oleh KV + D1 cooldown `900s`).
  - *Cloudflare Pro Plan (window 15 menit):* **2 requests per 15 minutes** → Action: **Block** for `15 minutes` dengan custom response JSON `{"error":"Rate limit: max 1 message per 15 minutes."}` (`429`).

### Rate Limit Rule B — `API Read Flood Shield (/api/*)`
Melindungi `/api/anilist`, `/api/media`, dan `GET /api/guestbook` dari scraping agresif:
- **If incoming requests match:**
  ```txt
  (http.host eq "moe.drynfr.my.id" and starts_with(http.request.uri.path, "/api/") and http.request.method in {"GET" "HEAD"})
  ```
- **With the same:** `IP`
- **Threshold:** **25 requests per 10 seconds** → Action: **Block** (atau **Managed Challenge**).

---

## 4. Pengaturan Tambahan Cloudflare Dashboard yang Direkomendasikan

1. **Security → Bots:** Aktifkan **Bot Fight Mode** (Free Plan).
2. **SSL/TLS → Edge Certificates:**
   - **Always Use HTTPS:** `On`
   - **Minimum TLS Version:** `TLS 1.2`
   - **HSTS:** `Enabled` (`max-age: 12 months`, `Include subdomains`, `No-Sniff header: On`).
3. **Scrape Shield:** Matikan *Email Address Obfuscation* untuk path `/api/*` (via Configuration Rule bila perlu) agar JSON API tidak pernah disentuh HTML rewriter.
