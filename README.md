# iqra+

Platform PWA pembelajaran Al-Qur'an interaktif berbahasa Indonesia (mendukung Bahasa Indonesia, English, dan العربية) yang menggabungkan **Ta'lim**, **Tadarus**, **Tahfidz & Murojaah**, **Tafhim 30 Juz & Tafsir**, **Tadabbur**, **AI Ustadz**, **Kelas**, dan **Panduan Ibadah**.

---

## Fitur Utama

- **Ta'lim (`TalimView`)** — Pembelajaran membaca Al-Qur'an multi-metode interaktif dengan latihan pengucapan, audio contoh, dan umpan balik bacaan.
- **Tadarus (`TadarusView`)** — Pembacaan Al-Qur'an dengan panel Tahsin AI terpadu (`UnifiedTahsinPanel`), penomoran ayat angka Arab, dan pelacakan bacaan.
- **Tahfidz & Murojaah (`TahfidzView`)** — Tampilan hafalan per ayat, per surah, maupun per halaman disertai umpan balik Tahsin AI.
- **Tafhim (`TafhimView`)** — Eksplorasi 30 juz dengan tafsir, kosakata kunci, akar kata, serta pertanyaan renungan melalui **OpenRouter Free**.
- **Tadabbur (`TadabburView`)** — Jurnal refleksi ayat pribadi yang tersimpan di Cloud Firestore.
- **AI Ustadz (`UstadzView` & `FloatingUstadzChat`)** — Tanya jawab Islami berbasis **RAG** (Quran Foundation API, Tafsir Kemenag RI `equran.id`, opsional Kalimat.dev & Islamic.app) dengan **OpenRouter Free**, rujukan terverifikasi, dan catatan adab.
- **Kelas & Peran Pengguna (`KelasView`, `AppContext`)** — Dukungan peran `santri`, `guru`, `institusi`, dan `orangtua` dengan autentikasi Firebase (Sign Up & Sign In dengan sesi persisten).
- **Panduan Ibadah (`IbadahView`)** — Jadwal sholat (`prayerTimes.ts`), penjelasan hadits, serta panduan ibadah harian.
- **PWA & Offline-Ready (`vite-plugin-pwa`)** — Dapat dipasang di perangkat mobile/desktop dengan caching aset, font, dan API Islami.

---

## Arsitektur Mesin Tahsin AI

`UnifiedTahsinPanel` (`src/components/UnifiedTahsinPanel.tsx`) mengarahkan fitur **Ta'lim**, **Tadarus**, dan **Tahfidz** ke mesin Tahsin yang sesuai berdasarkan tier akun:

1. **Gratis — Quran Lab TajweedFormer + AI Tutor (OpenRouter Free)**
   - Mesin pengenalan bacaan berjalan langsung di perangkat pengguna (offline setelah unduhan pertama) melalui `@quran-lab/tajweedformer` (`4.1.2`).
   - Penilaian pasca-bacaan dilakukan secara deterministik oleh `src/lib/tajweedEngine.ts` (mengikuti *documented calibration engine*, teruji terhadap vektor uji di `tests/fixtures/engine-vectors-v4.0.json`).
   - **AI Tutor (`src/lib/firebaseAiTutor.ts` → `POST /api/ai/tutor`)** bertindak khusus sebagai *tutor pedagogis* berbasis **OpenRouter Free** (`openrouter/free`) yang menjelaskan penandaan yang sudah dihitung oleh `tajweedEngine.ts` tanpa menilai ulang audio atau mengeluarkan hukum agama.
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
  - **OpenRouter Free** (`openrouter/free` via `server/openrouter.ts`, server-side only, tanpa fallback berbayar)
  - **Islamic RAG** (`server/islamicRag.ts`: Quran Foundation API `api.quran.com/api/v4`, Tafsir Kemenag RI `equran.id`, opsional `KALIMAT_API_KEY` & `ISLAMIC_APP_API_URL`)
  - `@google/genai` (legacy khusus sintesis audio `POST /api/ai/tts`, dengan fallback `speechSynthesis` di browser)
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
├── api/index.ts                    # Vercel Function entry (Express app + proxy Nabr WS)
├── server/
│   ├── app.ts                      # Router Express: /api/ai/*, /api/entitlement, /api/admin/*
│   ├── dev.ts                      # Entry server lokal (Vite middleware + Express)
│   ├── nabrProxy.ts                # Bridge WebSocket Nabr + verifikasi entitlement Pro
│   ├── entitlements.ts             # Entitlement server: admin_pro_access, tier, diagnostik Nabr
│   ├── openrouter.ts               # Klien server-side OpenRouter Free (timeout, 429, JSON parser)
│   └── islamicRag.ts               # Retriever RAG Islami (Quran Foundation, Kemenag, Kalimat, Islamic.app)
├── vercel.json                     # Build Vite statis + rewrite /api/* ke Vercel Function
├── vite.config.ts                  # Konfigurasi Vite & PWA Workbox
├── public/                         # Ikon PWA dan aset statis
├── tests/
│   ├── fixtures/
│   │   └── engine-vectors-v4.0.json
│   ├── tajweedEngine.test.ts       # Pengujian vektor mesin TajweedEngine
│   └── openrouterRag.test.ts       # Pengujian unit OpenRouter Free & Islamic RAG
└── src/
    ├── App.tsx                     # Shell aplikasi, navigasi & mode ?quranlab-sample
    ├── contexts/                   # State global, auth & tier langganan (AppContext)
    ├── components/                 # Halaman & komponen UI (Ta'lim, Tadarus, Tahfidz, dll.)
    ├── data/                       # Data surah & materi statis
    ├── hooks/                      # Custom hooks
    └── lib/
        ├── firebase.ts             # Inisialisasi Firebase
        ├── firebaseAiTutor.ts      # Wrapper client ke POST /api/ai/tutor (OpenRouter Free)
        ├── tajweedFormer.ts        # Wrapper client @quran-lab/tajweedformer
        ├── tajweedEngine.ts        # Engine umpan balik terkalibrasi (post-take)
        ├── nabrClient.ts           # Client browser WebSocket WAV 16 kHz untuk Nabr (protokol v2)
        ├── nabrTracker.ts          # Pemeta TILAWA_RESULT Nabr → id kata `surah:ayah:word`
        ├── quranApi.ts             # Integrasi data mushaf & tafsir
        ├── prayerTimes.ts          # Perhitungan jadwal sholat
        ├── tajwid.ts               # Utilitas tampilan hukum tajwid
        ├── wordHighlight.ts        # Pemeta penanda kata resmi (TajweedFormer/Nabr)
        ├── offlineDb.ts            # Penyimpanan IndexedDB untuk cache offline
        └── i18n.ts                 # Terjemahan ID / EN / AR
```

---

## Variabel Lingkungan

Salin `.env.example` ke `.env.local` (untuk pengembangan lokal) atau atur melalui **Settings > Secrets** di lingkungan hosting:

| Variabel | Lokasi | Keterangan |
|---|---|---|
| `OPENROUTER_API_KEY` | Server / Secrets | Kunci API server-side untuk seluruh fitur AI teks generatif (`openrouter/free`). Tidak pernah diekspos ke frontend. |
| `OPENROUTER_MODEL` | Server / Secrets | Opsional. Default dikunci ke `openrouter/free` (tanpa model berbayar). |
| `QURAN_FOUNDATION_CLIENT_ID` | Server / Secrets | Opsional. Kredensial OAuth2 Quran Foundation (saat ini API publik `api.quran.com/api/v4` sudah aktif tanpa auth). |
| `QURAN_FOUNDATION_CLIENT_SECRET` | Server / Secrets | Opsional. Pasangan secret untuk Quran Foundation API. |
| `KALIMAT_API_KEY` | Server / Secrets | Opsional. Mengaktifkan pencarian semantik Kalimat.dev di RAG AI Ustadz. |
| `ISLAMIC_APP_API_URL` | Server / Secrets | Opsional. Endpoint HTTPS referensi tambahan Islamic.app untuk RAG AI Ustadz. |
| `ISLAMIC_APP_API_KEY` | Server / Secrets | Opsional. Bearer token untuk `ISLAMIC_APP_API_URL`. |
| `GEMINI_API_KEY` | Server / Secrets | Kunci API server-side untuk **AI Coach · Gemini** (`POST /api/ai/tahsin`) dan **Ulasan Ustadz AI · Gemini** (`POST /api/ai/tutor-voice`, teks & suara komentar). |
| `VITE_QURANLAB_KEY` | `.env.local` / Build env | Web SDK key Quran Lab berawalan `qlk_v1_...` (dikunci ke origin HTTPS). Jangan gunakan setup token (`qls_v1_...`) atau assistant token (`qla_v1_...`). |
| `NABR_API_KEY` | Server / Secrets | Kunci API server-side untuk proxy WebSocket Nabr Pro (`/api/nabr/ws`). Tidak pernah diekspos ke browser. |
| `NABR_WS_URL` | Server / Secrets | Opsional. Default: `wss://api.qurani.ai/v2`. Protokol `http(s)` dinormalisasi ke `ws(s)`. |
| `ADMIN_UIDS` | Server / Secrets | Wajib untuk akses uji Pro admin. Daftar UID Firebase dipisah koma yang menerima entitlement `admin_pro_access`. Tidak disimpan di Firestore dan tidak pernah dibaca dari klien. |
| `ADMIN_EMAILS` | Server / Secrets | Opsional. Daftar email dipisah koma; hanya berlaku bila ID token terverifikasi Firebase menyatakan email tersebut `email_verified: true`. |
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

# Uji klien OpenRouter Free & retriever Islamic RAG
npx tsx tests/openrouterRag.test.ts

# Uji pemeta hasil Nabr (TILAWA_RESULT → kata mushaf) & entitlement Pro
npx tsx tests/nabrTracker.test.ts
npx tsx tests/entitlement.test.ts

# Validasi aturan keamanan Firestore
npx eslint firestore.rules
```

Untuk menguji klip sampel TajweedFormer tanpa mikrofon, buka URL HTTPS yang terdaftar dengan query `?quranlab-sample`.

**Cek Vektor Engine (live):** di mode pengembangan / `?quranlab-sample`, tombol **Cek Vektor Engine** pada panel TajweedFormer menjalankan pemeriksaan live `ref/engine.md`: memutar setiap klip sampel model pada CPU engine di setiap konteks berkas vektor (`tests/fixtures/engine-vectors-v4.0.json`), membaca lima head dari `session.finish()`, menjalankan `src/lib/tajweedEngine.ts` dengan `model.calibration` + `model.reference`, lalu membandingkan hasilnya dengan kasus konteks tersebut (termasuk kasus `mutated` dan `probe`). Hasilnya tampil di halaman (`data-testid="quranlab-livecheck"`) dan konsol. Kasus klip `apple-bundled` yang tidak ada pada `model.sampleClips` web dilewati.

### Nabr Live Word Tracking (Pro)

`src/lib/nabrTracker.ts` memetakan event `TILAWA_RESULT` Nabr v2 ke id kata stabil `surah:ayah:word` (1-based, sesuai edisi kata-per-kata Hafs):

- `confirmed_words` / `skipped_words` bersifat inkremental (dikumpulkan, tidak pernah ditimpa).
- `pending_words` adalah snapshot penuh → menggantikan daftar sebelumnya dan ditampilkan sebagai "sedang dibaca" (biru).
- `substituted_words`, `tajweed_mistakes`, `letter_mistakes` menandai kata yang sudah dikonfirmasi sebagai salah (merah) beserta pesan koreksi dari Nabr; duplikat penilaian ulang di-dedupe.
- `verse_index` / `word_index` menjadi kursor posisi; `exit_code` `8` menandai surah selesai.
- Sesi memakai `tajweed_level: 1` (satu-satunya level yang melaporkan kesalahan tajwid & huruf) dan audio 16 kHz mono WAV 200 ms baru dikirim setelah `TILAWA_SESSION_STARTED`.

Verifikasi manual dengan Surah Al-Fatihah: masuk sebagai akun Pro / admin testing, buka Tadarus → tab Tahsin, tekan tombol mikrofon, mulai sesi Nabr Live, lalu baca Al-Fatihah. Kata benar berwarna hijau, kata yang sedang dikenali biru dengan animasi halus, kata salah merah, kata terlewat oranye, dan tampilan mengikuti ayat aktif hanya saat ayat keluar dari area baca.

---

## Endpoint Server

| Method | Endpoint | Fungsi |
|---|---|---|
| `GET` | `/api/health` | Status kesehatan server (`iqra+`). |
| `GET` | `/api/ai/status` | Status konfigurasi OpenRouter Free, RAG, dan legacy TTS (boolean saja, tanpa secret). |
| `GET` | `/api/entitlement` | Entitlement Pro hasil verifikasi server untuk akun yang sedang masuk (Bearer Firebase ID token): `subscriptionTier`, `adminProAccess`, `proAccess`, `proAccessSource`. |
| `GET` | `/api/admin/nabr-diagnostics` | Diagnostik Nabr khusus administrator terverifikasi (boolean saja, tanpa secret). Non-admin mendapat `403`. |
| `GET` | `/api/nabr/status` | Status konfigurasi proxy Nabr (`configured`, `protocol: \"wss-msgpack-v2\"`). |
| `WS` | `/api/nabr/ws` | Bridge WebSocket audio WAV ↔ MessagePack Nabr (memerlukan Firebase ID token dengan `subscriptionTier: \"pro\"` atau entitlement `admin_pro_access`). |
| `POST` | `/api/ai/tahsin` | Analisis bacaan multimodal **AI Coach · Gemini** (`gemini-helium` / `GEMINI_API_KEY`). |
| `POST` | `/api/ai/tutor` | Penjelasan pedagogis hasil `tajweedEngine.ts` melalui OpenRouter Free (patuh NPL-1.3, fallback otomatis). |
| `POST` | `/api/ai/tutor-voice` | Ulasan **Ustadz AI / AI Tutor · Gemini** dari temuan terkonfirmasi TajweedFormer / Nabr Live (patuh NPL-1.3). |
| `POST` | `/api/ai/tafhim` | Penjelasan kosakata, akar kata, hikmah, dan aksi harian ayat (OpenRouter Free). |
| `POST` | `/api/ai/hadith-explain` | Penjelasan singkat hikmah hadits (OpenRouter Free). |
| `POST` | `/api/ai/ustadz` | Tanya jawab Islami berbasis RAG + OpenRouter Free dengan sitasi terverifikasi. |
| `POST` | `/api/ai/tts` | Legacy endpoint (dinonaktifkan; contoh bacaan Qur'an memakai audio Qari terverifikasi). |

---

## Prasyarat Aktivasi Layanan Eksternal & Deployment

- **OpenRouter Free:** Tambahkan `OPENROUTER_API_KEY` pada **Settings > Secrets** atau environment server untuk mengaktifkan `/api/ai/ustadz`, `/api/ai/tutor`, `/api/ai/tafhim`, dan `/api/ai/hadith-explain`.
- **Kalimat.dev / Islamic.app (Opsional):** Tambahkan `KALIMAT_API_KEY` atau `ISLAMIC_APP_API_URL` (HTTPS) untuk memperkaya rujukan RAG AI Ustadz. Pencarian Quran Foundation & Tafsir Kemenag RI bekerja otomatis tanpa kunci API.
- **TTS Arab:** `openrouter/free` hanya mendukung teks; karena itu `POST /api/ai/tts` dipertahankan pada legacy Gemini dengan fallback otomatis ke Web Speech API (`speechSynthesis`) di browser.
- **Akun Pro Nabr:** Set field `subscriptionTier: \"pro\"` pada dokumen `users/{uid}` melalui Firebase Console atau backend tepercaya (klien tidak dapat mengubah field ini).
- **Akses Uji Pro Admin (`admin_pro_access`):** Tambahkan UID Firebase administrator ke `ADMIN_UIDS` (atau email terverifikasi ke `ADMIN_EMAILS`) pada environment server. Server memverifikasi Firebase ID token lalu menghitung entitlement ini secara dinamis; tidak ada field baru di Firestore dan tidak ada bypass yang bisa diaktifkan dari browser. Jika daftar kosong, tidak ada yang menerima akses admin (fail closed).
- **Quran Lab SDK:** Pastikan origin domain produksi terdaftar pada web key (`qlk_v1_...`) dan `VITE_QURANLAB_KEY` diset pada environment build produksi.
- **Kompatibilitas Vercel (Keterbatasan WebSocket Nabr):** `vercel.json` membangun SPA statis (`vite build` → `dist`), menyediakan *SPA fallback* ke `/index.html`, mengatur `maxDuration: 60` untuk `api/index.ts`, dan mengarahkan seluruh `/api/*` ke Vercel Function `api/index.ts`. Pastikan `GEMINI_API_KEY`, `OPENROUTER_API_KEY`, `VITE_QURANLAB_KEY`, `NABR_API_KEY`, dan `ADMIN_UIDS` / `ADMIN_EMAILS` diset pada **Vercel Environment Variables** (lalu *redeploy*). Perlu diperhatikan bahwa **proxy WebSocket `/api/nabr/ws` tidak ideal pada fungsi serverless standar** karena koneksi WebSocket panjang memerlukan Fluid compute dan dapat diputus saat batas durasi fungsi tercapai (klien Nabr akan mencoba *reconnect* hingga 3×). Untuk sesi Nabr Live penuh tanpa putus, jalankan `server/dev.ts` / server Node persisten (mis. Cloud Run, Railway, Fly.io, atau Render). **TajweedFormer** tidak terpengaruh karena berjalan langsung di perangkat pengguna.

---

## Catatan Kepatuhan & Keamanan

- **Quran Lab (NPL-1.3):** Baca `AGENTS.md` sebelum mengubah integrasi Quran Lab SDK. Model berjalan di perangkat pengguna, fitur TajweedFormer tetap gratis, dan penilaian otomatis bukan hukum/fatwa agama.
- **Keamanan Secret:** Semua secret server (`OPENROUTER_API_KEY`, `KALIMAT_API_KEY`, `ISLAMIC_APP_API_KEY`, `GEMINI_API_KEY`, `NABR_API_KEY`) hanya diakses di server (`server/`, `api/index.ts`). Nilai token setup (`qls_v1_...`) dan asisten (`qla_v1_...`) tidak boleh masuk ke kode sumber atau bundle build klien.
- **Izin Browser:** Aplikasi memerlukan izin `microphone` (rekaman bacaan & Tahsin) dan `geolocation` (jadwal sholat akurat).
