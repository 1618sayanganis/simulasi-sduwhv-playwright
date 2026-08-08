# 🇮🇩 SDUWHV Bot — Simulator + Auto-Clicker

Sistem dua bot untuk mendeteksi dan mengklik tombol **"Ajukan Permohonan"** pada website SDUWHV secara otomatis.

| Bot | File | Fungsi |
|-----|------|--------|
| **Bot A** (Server) | `server.js` | Simulasi web SDUWHV — tombol muncul sesuai jadwal atau trigger dinamis |
| **Bot B** (Detector) | `bot-detector.js` | Polling halaman, otomatis klik saat tombol muncul, simpan semua data |

---

## 📦 Instalasi

```bash
# 1. Install dependencies
npm install

# 2. Install Playwright browser (jika belum)
npx playwright install chromium
```

---

## 🚀 Cara Pakai

### Langkah 1 — Jalankan Bot A (Server)

```bash
npm run server
```

Output di terminal:

```
╔═══════════════════════════════════════════════════════════════╗
║         🇮🇩  SDUWHV SIMULATOR — Bot A (Server)  🇮🇩            ║
╠═══════════════════════════════════════════════════════════════╣
║  Server     : http://localhost:3000
║  Waktu      : 21:00:00 WIB
║  Schedule   : 09:00 – 09:10 WIB
║  Tombol     : 🔴 HIDDEN
║
║  📡 Dynamic Trigger:
║  curl -X POST "http://localhost:3000/api/trigger?delay=15"
╚═══════════════════════════════════════════════════════════════╝
```

### Langkah 2 — Jalankan Bot B (Detector)

Di **terminal terpisah**:

```bash
npm run bot
```

Bot B akan membuka browser Chromium dan mulai polling halaman setiap 500ms. Ketika tombol "Ajukan Permohonan" terdeteksi, bot langsung klik dan simpan hasilnya.

### Langkah 3 — Trigger Tombol (Opsional)

Di **terminal ketiga**, kirim trigger kapan tombol harus muncul:

```bash
# Tombol muncul 15 detik lagi
curl -X POST "http://localhost:3000/api/trigger?delay=15"

# Tombol muncul 60 detik lagi, visible selama 30 detik
curl -X POST "http://localhost:3000/api/trigger?delay=60&duration=30"

# Tombol muncul SEKARANG
curl -X POST "http://localhost:3000/api/trigger?delay=0"
```

---

## 📂 Hasil Output

Setelah Bot B berhasil klik tombol, file disimpan di folder `output/`:

```
output/
├── hasil-klik.txt           # URL, cookies, localStorage, timestamp
└── screenshot-formulir.png  # Screenshot halaman formulir
```

Contoh isi `hasil-klik.txt`:

```
════════════════════════════════════════════════════════════
  HASIL KLIK — AJUKAN PERMOHONAN
  Waktu Klik: 11/06/2026, 21.17.35 WIB
════════════════════════════════════════════════════════════

URL Formulir:
  http://localhost:3000/permohonan/formulir/bd663f1f-d86d-4c9c-b156-e73acf97b95e

────────────────────────────────────────────────────────────
Cookies:
  - session_id = df6b8dd3a9e4594f155c290ebf90690c
  - permohonan_id = bd663f1f-d86d-4c9c-b156-e73acf97b95e
  - submitted_at = 2026-06-11T14%3A17%3A35.624Z

────────────────────────────────────────────────────────────
LocalStorage:
  - formulir_url = http://localhost:3000/permohonan/formulir/...
  - permohonan_id = bd663f1f-d86d-4c9c-b156-e73acf97b95e

────────────────────────────────────────────────────────────
Screenshot: screenshot-formulir.png
════════════════════════════════════════════════════════════
```

---

## ⚙️ Konfigurasi (.env)

| Variabel | Default | Deskripsi |
|----------|---------|-----------|
| `SERVER_PORT` | `3000` | Port server Bot A |
| `BUTTON_SHOW_HOUR` | `9` | Jam tombol muncul (format 24 jam) |
| `BUTTON_SHOW_MINUTE` | `0` | Menit tombol muncul |
| `BUTTON_DURATION_MINUTES` | `10` | Durasi tombol visible (menit) |
| `TIMEZONE` | `Asia/Jakarta` | Timezone untuk jadwal |
| `BUTTON_DELAY_SECONDS` | `0` | Auto-trigger saat server start (0 = nonaktif) |
| `TRIGGER_VISIBLE_DURATION_SECONDS` | `60` | Durasi default tombol visible setelah trigger (detik) |
| `TARGET_URL` | `http://localhost:3000` | URL yang dipantau Bot B |
| `POLL_INTERVAL_MS` | `500` | Interval polling Bot B (ms) |
| `BUTTON_TEXT` | `Ajukan Permohonan` | Teks tombol yang dicari Bot B & dirender Bot A |

---

## 📡 API Endpoints

### `GET /` — Halaman Utama
Menampilkan halaman SDUWHV dengan atau tanpa tombol, tergantung jadwal/trigger.

### `GET /api/status` — Cek Status Tombol
```bash
curl http://localhost:3000/api/status
```
Response:
```json
{
  "isVisible": false,
  "currentTime": "21:00:00",
  "windowStart": "09:00",
  "windowEnd": "09:10",
  "mode": "schedule",
  "triggerRemainingMs": 0
}
```

### `POST /api/trigger?delay=N` — Trigger Dinamis
```bash
# Wajib: delay (detik)
# Opsional: duration (detik, default 60)
curl -X POST "http://localhost:3000/api/trigger?delay=15"
curl -X POST "http://localhost:3000/api/trigger?delay=60&duration=30"
```

### `POST /api/trigger/cancel` — Batalkan Trigger
```bash
curl -X POST "http://localhost:3000/api/trigger/cancel"
```

### `POST /api/ajukan` — Submit Permohonan
Dipanggil saat tombol diklik. Generate UUID dan redirect ke halaman formulir.

---

## 🧪 Testing Cepat

Untuk test cepat tanpa menunggu jadwal jam 9:

**Opsi 1 — Auto-trigger saat server start:**
```bash
# Edit .env
BUTTON_DELAY_SECONDS=10

# Start server → tombol muncul 10 detik kemudian
npm run server
```

**Opsi 2 — Trigger manual via curl:**
```bash
# Terminal 1: Start server
npm run server

# Terminal 2: Start bot
npm run bot

# Terminal 3: Trigger tombol muncul 5 detik lagi
curl -X POST "http://localhost:3000/api/trigger?delay=5"
```

---

## 🎯 Untuk Website Asli

Untuk menggunakan Bot B pada website asli `sduwhv.imigrasi.go.id`, cukup ubah di `.env`:

```env
TARGET_URL=https://sduwhv.imigrasi.go.id
```

Lalu jalankan Bot B saja (tanpa Bot A):

```bash
npm run bot
```

> ⚠️ **Catatan:** Pastikan sudah login terlebih dahulu atau sesuaikan Bot B untuk menangani autentikasi.

---

## 📁 Struktur Project

```
simulasi-sduwhv-playwright/
├── .env                    # Konfigurasi
├── server.js               # Bot A — Server simulator
├── bot-detector.js         # Bot B — Playwright auto-clicker
├── package.json            # Dependencies & scripts
├── output/                 # Hasil output (auto-generated)
│   ├── hasil-klik.txt
│   └── screenshot-formulir.png
└── tests/                  # Playwright tests (registrasi)
    └── register-and-login.spec.js
```

---

## 📋 NPM Scripts

| Script | Perintah | Deskripsi |
|--------|----------|-----------|
| `npm run server` | `node server.js` | Jalankan Bot A (server simulator) |
| `npm run bot` | `node bot-detector.js` | Jalankan Bot B (detector & clicker) |
| `npm test` | `npx playwright test` | Jalankan Playwright tests |
| `npm run test:headed` | `npx playwright test --headed` | Test dengan browser visible |
