# Panduan Tambah / Kurangi Anime Favorit & Ganti Media — `moe.drynfr.my.id`

Dokumen ini menjelaskan cara cepat mengubah daftar **Favorites Carousel** (`/anime`) dan **Now Listening YouTube** (`/`) tanpa perlu edit kode atau redeploy frontend.

---

## 1. Mengelola Daftar Anime Favorit (`MOE_KV` key: `favorites`)

### Batas Jumlah Anime Favorit
- **Batas maksimal teknis (Backend & CLI):** **25 anime** (`functions/api/anilist.js` & `scripts/kv-admin.mjs`).
- **Rekomendasi visual Carousel:** **5–10 anime** (pas dengan jumlah dot indikator dan lengkungan fanned deck).

### Cara Ambil AniList Anime ID
Buka halaman anime di AniList, ambil angka setelah `/anime/`:
- `https://anilist.co/anime/108465/Mushoku-Tensei/` → **`108465`**
- `https://anilist.co/anime/20954/Koe-no-Katachi/` → **`20954`**
- `https://anilist.co/anime/5081/Bakemonogatari/` → **`5081`**
- `https://anilist.co/anime/9253/SteinsGate/` → **`9253`**
- `https://anilist.co/anime/107871/Princess-Connect-ReDive/` → **`107871`**

Urutan ID yang kamu kirim menentukan urutan kartu di carousel dari awal sampai akhir.

### Cara Tambah / Kurangi / Ubah Urutan (1 Perintah CLI)

**Untuk Testing Lokal (`wrangler pages dev`):**
```bash
npm run kv:favorites -- 108465 20954 5081 9253 107871
```
*(Contoh menambah jadi 6 anime: cukup tambahkan ID baru di belakangnya. Contoh mengurangi: cukup hapus ID yang tidak diinginkan dari daftar).*

**Untuk Produksi Cloudflare (`moe.drynfr.my.id`):**
Tambahkan flag `--remote`:
```bash
npm run kv:favorites -- 108465 20954 5081 9253 107871 --remote
```

### Cara Ubah Lewat Cloudflare Dashboard (Tanpa CLI)
1. Buka **Cloudflare Dashboard → Storage & Databases → Workers KV → `MOE_KV`**.
2. Edit key **`favorites`** dengan format JSON array angka:
   ```json
   [108465, 20954, 5081, 9253, 107871]
   ```
3. Simpan. `/api/anilist` otomatis memakai cache key baru begitu isi `favorites` berubah (tanpa tunggu cache 20 menit kedaluwarsa!).
*(Catatan: di browser lokal saat testing, jika data lama masih muncul dari `localStorage`, lakukan hard refresh atau hapus key `moe_anime_page_v3` di DevTools → Application → Local Storage).*

---

## 2. Mengganti Video / Lagu YouTube (`MOE_KV` key: `media`)

**Mode MV (video 16:9 tampil di Home):**
```bash
# Lokal
npm run kv:media -- --id 2kp67GHIIXQ --mode mv --vol 25

# Produksi
npm run kv:media -- --id 2kp67GHIIXQ --mode mv --vol 25 --remote
```

**Mode Audio-Only (hanya audio + mini player dock):**
```bash
# Lokal
npm run kv:media -- --id 2kp67GHIIXQ --mode audio --vol 25

# Produksi
npm run kv:media -- --id 2kp67GHIIXQ --mode audio --vol 25 --remote
```

Judul video ditarik otomatis dari YouTube oEmbed oleh `/api/media`. Jika ingin menimpa judul manual, tambahkan `--title "Judul Custom"`.

---

## 3. Menambah / Mengubah Badges Dinamis (`MOE_KV` key: `badges`)

Bagian **Badges** di halaman Home mendukung hingga **24 badge** (otomatis turun rapi 3 kolom per baris) lewat endpoint `/api/badges` dan Cloudflare KV key **`badges`**.

### Format JSON di Cloudflare KV (`MOE_KV` → key `badges`)
```json
[
  {
    "label": "New Friends",
    "image": "https://i.postimg.cc/bwVj7PXN/newfriends-badge.png",
    "url": "https://anilist.co/activity/360585462"
  },
  {
    "label": "Intimate Friends",
    "image": "https://i.postimg.cc/G2kVmwfD/intimatefriends-badge.png",
    "url": "https://anilist.co/activity/360585462"
  },
  {
    "label": "Best Friends",
    "image": "https://i.postimg.cc/yNTpMX3h/bestfriends-badge.png",
    "url": "https://anilist.co/activity/360585462"
  }
]
```

- **Lewat Dashboard Cloudflare:** Buka **Workers KV → `MOE_KV` → Edit/Add key `badges`**, tempel array JSON di atas dan tambah objek baru (wajib `https://` untuk `image` dan `url`).
- **Lewat CLI:** Simpan JSON ke file lalu jalankan:
  ```bash
  # Lokal
  npm run kv:badges -- --file badges.json

  # Produksi
  npm run kv:badges -- --file badges.json --remote
  ```
