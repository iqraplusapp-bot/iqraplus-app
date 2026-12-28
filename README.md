# iqra+

Platform PWA pembelajaran Al-Qur'an interaktif berbahasa Indonesia (mendukung Bahasa Indonesia, English, dan العربية) yang menggabungkan **Ta'lim**, **Tadarus**, **Tahfidz & Murojaah**, **Tafhim 30 Juz & Tafsir**, **Tadabbur**, **AI Ustadz**, **Kelas**, dan **Panduan Ibadah**.

---

## Fitur Utama

- **Ta'lim (`TalimView`)** — Pembelajaran membaca Al-Qur'an multi-metode interaktif dengan latihan pengucapan, audio contoh, dan umpan balik bacaan.
- **Tadarus (`TadarusView`)** — Pembacaan Al-Qur'an dengan panel Tahsin AI terpadu (`UnifiedTahsinPanel`), penomoran ayat angka Arab, dan pelacakan bacaan.
- **Tahfidz & Murojaah (`TahfidzView`)** — Tampilan hafalan per ayat, per surah, maupun per halaman disertai umpan balik Tahsin AI.
- **Tafhim (`TafhimView`)** — Eksplorasi 30 juz dengan tafsir, kosakata kunci, akar kata, serta pertanyaan renungan melalui Gemini AI.
- **Tadabbur (`TadabburView`)** — Jurnal refleksi ayat pribadi yang tersimpan di Cloud Firestore.
- **AI Ustadz (`UstadzView` & `FloatingUstadzChat`)** — Tanya jawab Islami interaktif dengan rujukan dan catatan adab.
- **Kelas & Peran Pengguna (`KelasView`, `AppContext`)** — Dukungan peran `santri`, `guru`, `institusi`, dan `orangtua` dengan autentikasi Firebase (Sign Up & Sign In dengan sesi persisten).
- **Panduan Ibadah (`IbadahView`)** — Jadwal sholat (`prayerTimes.ts`), penjelasan hadits, serta panduan ibadah harian.
- **PWA & Offline-Ready (`vite-plugin-pwa`)** — Dapat dipasang di perangkat mobile/desktop dengan caching aset, font, dan API Islami.

---

## Arsitektur Mesin Tahsin AI

`UnifiedTahsinPanel` (`src/components/UnifiedTahsinPanel.tsx`) mengarahkan fitur **Ta'lim**, **Tadarus**, dan **Tahfidz** ke mesin Tahsin yang sesuai berdasarkan tier akun:

1. **Gratis — Quran Lab TajweedFormer + Firebase AI Logic Tutor**
   - Mesin pengenalan bacaan berjalan langsung di perangkat pengguna (offline setelah unduhan pertama) melalui `@quran-lab/tajweedformer` (`4.1.2`).
   - Penilaian pasca-bacaan dilakukan secara deterministik oleh `src/lib/tajweedEngine.ts` (mengikuti *documented calibration engine*, teruji terhadap vektor uji di `tests/fixtures/engine-vectors-v4.0.json`).
   - **Firebase AI Logic (`src/lib/firebaseAiTutor.ts`)** bertindak khusus sebagai *tutor pedagogis* yang menjelaskan penandaan yang sudah dihitung oleh `tajweedEngine.ts` tanpa menilai ulang audio atau mengeluarkan hukum agama.
   - Akses **Quran Lab TajweedFormer** tetap gratis untuk semua pengguna sesuai lisensi NPL-1.3.

2. **Pro — Nabr Live (`wss://api.qurani.ai/v2`)**
   - Khusus akun dengan `subscriptionTier: "pro"` di dokumen Firestore `users/{uid}` (read-only bagi klien melalui `firestore.rules`).
   - Browser mengirim chunk audio WAV 16 kHz mono s16le (200 ms) ke bridge WebSocket server `/api/nabr/ws`, yang memverifikasi Firebase ID token + tier Pro lalu meneruskan paket MessagePack (`@msgpack/msgpack`) ke server Nabr menggunakan `NABR_API_KEY` server-side.
   - Pengguna Pro tetap dapat beralih kembali ke **Quran Lab TajweedFormer** kapan saja.

---

## Teknologi

- **Frontend:** React 19, TypeScript, Vite 8, Tailwind CSS v4, Lucide React, `vite-plugin-pwa`
- **Backend:** Express 4 (`server.ts`), WebSocket (`ws`), MessagePack (`@msgpack/msgpack`), `tsx`
- **AI & Audio:**
  - `@quran-lab/tajweedformer` `4.1.2` (on-device)
  - Firebase AI Logic (`firebase/ai`, `gemini-2.5-flash`)
  - `@google/genai` (server-side Interactions API untuk `/api/ai/*`)
  - Nabr WebSocket v2 proxy (`/api/nabr/ws`)
- **Database & Auth:** Firebase Authentication & Cloud Firestore (`firebase` `13.5.1`)

---

## Struktur Proyek

```text
.
├── AGENTS.md                       # Catatan kepatuhan & pembaruan Quran Lab SDK
├── .env.example                    # Template variabel lingkungan (tanpa secret)
├── firebase-blueprint.json         # Skema Firestore blueprint
├── firestore.rules                 # Security rules Firestore
├── metadata.json                   # Metadata & izin perangkat aplikasi
├── server.ts                       # Server Express + proxy Nabr WS + route /api/ai/*
├── vite.config.ts                  # Konfigurasi Vite & PWA Workbox
├── public/                         # Ikon PWA dan aset statis
├── tests/
│   ├── fixtures/
│   │   └── engine-vectors-v4.0.json
│   └── tajweedEngine.test.ts       # Pengujian vektor mesin TajweedEngine
└── src/
    ├── App.tsx                     # Shell aplikasi, navigasi & mode ?quranlab-sample
    ├── contexts/                   # State global, auth & tier langganan (AppContext)
    ├── components/                 # Halaman & komponen UI (Ta'lim, Tadarus, Tahfidz, dll.)
    ├── data/                       # Data surah & materi statis
    ├── hooks/                      # Custom hooks
    └── lib/
        ├── firebase.ts             # Inisialisasi Firebase
        ├── firebaseAiTutor.ts      # Tutor AI berbasis Firebase AI Logic SDK
        ├── tajweedFormer.ts        # Wrapper client @quran-lab/tajweedformer
        ├── tajweedEngine.ts        # Engine umpan balik terkalibrasi (post-take)
        ├── nabrClient.ts           # Client browser WebSocket WAV 16 kHz untuk Nabr
        ├── quranApi.ts             # Integrasi data mushaf & tafsir
        ├── prayerTimes.ts          # Perhitungan jadwal sholat
        ├── tajwid.ts               # Utilitas tampilan hukum tajwid
        ├── recitationMatcher.ts    # Utilitas pencocokan teks bacaan
        └── i18n.ts                 # Terjemahan ID / EN / AR
```

---

## Variabel Lingkungan

Salin `.env.example` ke `.env.local` (untuk pengembangan lokal) atau atur melalui **Settings > Secrets** di lingkungan hosting:

| Variabel | Lokasi | Keterangan |
|---|---|---|
| `GEMINI_API_KEY` | Server / Secrets | Kunci API Gemini untuk route `/api/ai/*` (`tahsin`, `tafhim`, `tts`, `hadith-explain`, `ustadz`). |
| `VITE_QURANLAB_KEY` | `.env.local` / Build env | Web SDK key Quran Lab berawalan `qlk_v1_...` (dikunci ke origin HTTPS). Jangan gunakan setup token (`qls_v1_...`) atau assistant token (`qla_v1_...`). |
| `NABR_API_KEY` | Server / Secrets | Kunci API server-side untuk proxy WebSocket Nabr Pro (`/api/nabr/ws`). Tidak pernah diekspos ke browser. |
| `NABR_WS_URL` | Server / Secrets | Opsional. Default: `wss://api.qurani.ai/v2`. |
| `APP_URL` | Server / Hosting | URL publik aplikasi saat di-deploy. |

> Jangan pernah meng-commit `.env.local`, API key, maupun token setup ke repository.

---

## Menjalankan Aplikasi

```bash
# 1. Pasang dependensi
npm install

# 2. Jalankan server pengembangan (Express + Vite middleware pada port 3000)
npm run dev

# 3. Build produksi
npm run build

# 4. Jalankan build produksi
npm run start
```

### Perintah Pemeriksaan & Pengujian

```bash
# Type-check TypeScript
npm run lint

# Uji vektor mesin umpan balik Quran Lab TajweedEngine
npx tsx tests/tajweedEngine.test.ts

# Validasi aturan keamanan Firestore
npx eslint firestore.rules
```

Untuk menguji klip sampel TajweedFormer tanpa mikrofon, buka URL HTTPS yang terdaftar dengan query `?quranlab-sample`.

---

## Endpoint Server

| Method | Endpoint | Fungsi |
|---|---|---|
| `GET` | `/api/health` | Status kesehatan server (`iqra+`). |
| `GET` | `/api/nabr/status` | Status konfigurasi proxy Nabr (`configured`, `protocol: "wss-msgpack-v2"`). |
| `WS` | `/api/nabr/ws` | Bridge WebSocket audio WAV ↔ MessagePack Nabr (memerlukan Firebase ID token & `subscriptionTier: "pro"`). |
| `POST` | `/api/ai/tahsin` | Transkripsi & evaluasi bacaan berbasis Gemini API. |
| `POST` | `/api/ai/tafhim` | Penjelasan kosakata, akar kata, hikmah, dan aksi harian ayat. |
| `POST` | `/api/ai/tts` | Sintesis suara pelafalan Bahasa Arab (`audio/wav`). |
| `POST` | `/api/ai/hadith-explain` | Penjelasan singkat hikmah hadits. |
| `POST` | `/api/ai/ustadz` | Tanya jawab Islami terstruktur. |

---

## Prasyarat Aktivasi Layanan Eksternal

- **Firebase AI Logic:** Aktifkan provider **Gemini Developer API** pada Firebase Console agar fitur AI Tutor (`firebaseAiTutor.ts`) dapat mengalirkan penjelasan pasca-bacaan.
- **Akun Pro Nabr:** Set field `subscriptionTier: "pro"` pada dokumen `users/{uid}` melalui Firebase Console atau backend tepercaya (klien tidak dapat mengubah field ini).
- **Quran Lab SDK:** Pastikan origin domain produksi terdaftar pada web key (`qlk_v1_...`) dan `VITE_QURANLAB_KEY` diset pada environment build produksi.

---

## Catatan Kepatuhan & Keamanan

- **Quran Lab (NPL-1.3):** Baca `AGENTS.md` sebelum mengubah integrasi Quran Lab SDK. Model berjalan di perangkat pengguna, fitur TajweedFormer tetap gratis, dan penilaian otomatis bukan hukum/fatwa agama.
- **Keamanan Secret:** Semua secret server (`GEMINI_API_KEY`, `NABR_API_KEY`) hanya diakses di `server.ts`. Nilai token setup (`qls_v1_...`) dan asisten (`qla_v1_...`) tidak boleh masuk ke kode sumber atau bundle build klien.
- **Izin Browser:** Aplikasi memerlukan izin `microphone` (rekaman bacaan & Tahsin) dan `geolocation` (jadwal sholat akurat).
