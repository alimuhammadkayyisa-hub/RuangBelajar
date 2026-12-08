# RuangBareng AI Intelligence — Multi-LLM Orchestration Architecture

RuangBareng AI Intelligence menyediakan satu asisten belajar terpadu (**RuangBareng AI Tutor**) yang didukung oleh direktori penyedia LLM gratis terverifikasi di seluruh dunia dengan *automatic failover*, perlindungan kuota cerdas, dan batas ketat **tanpa fallback berbayar diam-diam**.

---

## 1. Filosofi Inti

- **Satu Antarmuka AI**: Mahasiswa menggunakan satu workspace (`RuangBareng AI Tutor` di `/ai-tutor` serta asisten di ruang sesi belajar) tanpa perlu memikirkan atau memilih penyedia model secara manual.
- **Multi-Provider Free Ecosystem**: Jika satu penyedia mengalami `429 Rate Limit`, `503 Unavailable`, timeout, atau kesalahan konfigurasi, orkestrator secara otomatis mengalihkan permintaan ke penyedia gratis lain yang sehat.
- **Keamanan & Privasi Kredensial**: Semua kunci API hanya dibaca di server Express (`process.env`), tidak pernah diekspos ke client bundle (`VITE_*` dilarang untuk rahasia), dan prompt dibersihkan dari pola rahasia/PII sebelum dikirim keluar.
- **No Silent Paid Fallback**: Model atau penyedia yang membutuhkan kartu kredit, saldo prabayar, atau kuota gratis bernilai `0` secara otomatis diblokir oleh kebijakan `isFreeTierEligibleModel(...)`.

---

## 2. Arsitektur Modul

| Komponen | Lokasi | Fungsi Utama |
| :--- | :--- | :--- |
| **Global Free LLM Discovery Registry** | `server/ai/providerRegistry.ts` | Menyimpan profil terverifikasi 10 ekosistem penyedia LLM, batas kuota terdokumentasi, kapabilitas bahasa/kode/matematika, status kelayakan gratis, dan allowlist model gratis. |
| **Standard Adapter Interface** | `server/ai/adapterTypes.ts`, `server/ai/adapters/geminiAdapter.ts`, `server/ai/adapters/openAiCompatibleAdapter.ts` | Abstraksi 10-metode untuk Gemini (`@google/genai`), Groq, OpenRouter (`:free`), Cloudflare Workers AI, NVIDIA NIM, SambaNova, Mistral, dan Cohere. |
| **Quota Intelligence Engine** | `server/ai/quotaEngine.ts` | Melacak jendela bergulir RPM/RPD/TPM/TPD, estimasi vs header kuota resmi (`x-ratelimit-*`), circuit breaker (`CLOSED/OPEN/HALF_OPEN`), cooldown, soft-throttling (`>=85%`), dan pemilihan penyedia multi-faktor. |
| **Pedagogical Tutor Engine** | `server/ai/pedagogy.ts` | Menerapkan protokol internal *Think -> Refine -> Validate*, Taksonomi Bloom, Active Recall, 6 mode belajar (`EXPLAIN`, `PRACTICE`, `QUIZ`, `DEBUG`, `SUMMARIZE`, `ASK_ANYTHING`), kompresi riwayat percakapan panjang, dan redaksi rahasia. |
| **RuangBareng AI Orchestrator** | `server/ai/orchestrator.ts` | Eksekutor failover otomatis dengan backoff + jitter, timeout (`AbortController`), cache idempotensi anti-duplikasi, pemulihan konteks panjang, dan streaming aman (failover hanya sebelum chunk pertama; abort aman bila terputus di tengah). |
| **Conversation Store & Admin RBAC** | `server/ai/conversationStore.ts` | Persistensi percakapan terisolasi per `userId`, rate limiter sliding-window per mahasiswa, dan autentikasi Admin Monitoring berbasis email admin terverifikasi atau passcode server yang di-hash dengan `scrypt`. |

---

## 3. Ringkasan Ekosistem Free LLM Terverifikasi

| Penyedia | Status Free Tier | Auto-Failover | Catatan Batas & Kebijakan Resmi | Env Var di Secrets |
| :--- | :--- | :--- | :--- | :--- |
| **Google Gemini API** | Aktif (`active_free`) | Ya | `gemini-4-hydrogen` / `gemini-3.1-flash-lite` gratis (~15 RPM). Model berbayar (`gemini-4-carbon`, `gemini-4-neon`, `gemini-4-argon`) diblokir (`limit: 0` di Free Tier). | `GEMINI_API_KEY` |
| **Groq Cloud** | Aktif (`active_free`) | Ya | Free plan permanen tanpa kartu kredit (~30 RPM, 1K–14.4K RPD, header kuota resmi). | `GROQ_API_KEY` |
| **OpenRouter (`:free`)** | Aktif (`active_free`) | Ya | Hanya mengizinkan `openrouter/free` dan suffix `:free` (20 RPM, 50–1,000 RPD). | `OPENROUTER_API_KEY` |
| **Cloudflare Workers AI** | Aktif (`active_free`) | Ya | 10.000 Neurons/hari gratis (reset 00:00 UTC) tanpa tagihan otomatis. `CLOUDFLARE_ACCOUNT_ID` opsional (ditemukan otomatis via API token bila kosong). | `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID` |
| **NVIDIA NIM** | Trial Evaluasi (`trial_free`) | Ya | Akses prototipe non-komersial tanpa kartu kredit (~40 RPM dinamis). | `NVIDIA_NIM_API_KEY` |
| **SambaNova Cloud** | Aktif (`active_free`) | Ya | Free tier tanpa kartu kredit (~20 RPM, kuota harian terbatas ~20 RPD). | `SAMBANOVA_API_KEY` |
| **Mistral La Plateforme** | Experiment (`active_free`) | Ya | Mode Experiment pada model open/small (`mistral-small-latest`, `open-mistral-nemo`). | `MISTRAL_API_KEY` |
| **Cohere Trial API** | Trial Evaluasi (`trial_free`) | Ya | Non-komersial tanpa kartu kredit, dibatasi ketat 1.000 panggilan/bulan. | `COHERE_API_KEY` |
| **Hugging Face Inference** | Kredit Berbayar (`requires_credits`) | **Diblokir** | Akun gratis standar tidak lagi memiliki kuota inferensi permanen (HTTP `402`). | `HF_TOKEN` (non-aktif otomatis) |
| **GitHub Models** | Pensiun (`discontinued`) | **Diblokir** | Resmi dihentikan per 30 Juli 2026; disimpan di direktori hanya untuk transparansi audit. | — |

---

## 4. Menambahkan Penyedia Gratis & Uji Koneksi API Nyata

1. Buka panel **Settings > Secrets** di Google AI Studio (atau menu Environment Variables di penyedia hosting Anda).
2. Tambahkan satu atau lebih secret berikut (provider yang belum diisi otomatis dilewati oleh orkestrator):
   - `GEMINI_API_KEY`
   - `NVIDIA_NIM_API_KEY`
   - `COHERE_API_KEY`
   - `GROQ_API_KEY`
   - `CLOUDFLARE_API_TOKEN` (opsional: `CLOUDFLARE_ACCOUNT_ID`, jika kosong akan dideteksi otomatis dari akun Cloudflare milik token)
   - `MISTRAL_API_KEY`
   - `SAMBANOVA_API_KEY`
   - `OPENROUTER_API_KEY`
3. Buka halaman **Monitor AI** (`/admin-ai`), lalu klik **Uji Koneksi API Nyata** untuk memverifikasi respons API sebenarnya (tidak hanya mengecek keberadaan variable) serta mengatur prioritas dan model gratis aktif per provider.

---

## 5. Panduan Ekspor ke ZIP & Hosting di Luar Google AI Studio

> **PENTING**: Saat proyek ini diekspor ke file **ZIP** dari Google AI Studio, seluruh nilai **Secrets** (`API key` / `token`) **TIDAK ikut terbawa** di dalam arsip ZIP demi keamanan.

Agar seluruh fitur **AI Tutor** dan **Asisten Sesi Belajar** tetap berfungsi normal saat dijalankan di server VPS, Railway, Render, Fly.io, Cloud Run, atau Docker eksternal:

1. **Siapkan Node.js `>= 22.18`** (direkomendasikan Node 22 LTS agar `node server.ts` berjalan langsung dengan type-stripping bawaan) serta Python 3 (untuk database mata kuliah `python_backend`).
2. **Pasang seluruh Environment Variables pada platform hosting baru** (atau buat file `.env` di root proyek pada server — `server.ts` sudah memuat `dotenv/config` otomatis):
   - **AI Provider Secrets** (isi minimal satu agar AI aktif; isi semuanya untuk failover penuh):
     - `GEMINI_API_KEY`
     - `NVIDIA_NIM_API_KEY`
     - `COHERE_API_KEY`
     - `GROQ_API_KEY`
     - `CLOUDFLARE_API_TOKEN` (dan opsional `CLOUDFLARE_ACCOUNT_ID`)
     - `MISTRAL_API_KEY`
     - `SAMBANOVA_API_KEY`
     - `OPENROUTER_API_KEY`
   - **Aplikasi & Keamanan Admin**:
     - `PORT` (default `3000`)
     - `NODE_ENV=production`
     - `APP_URL` / `APP_BASE_URL` (URL domain hosting baru Anda)
     - `RUANGBARENG_ADMIN_EMAILS` (daftar email admin `@ui.ac.id` dipisahkan koma)
     - `RUANGBARENG_ADMIN_PASSCODE` (passcode konsol `/admin-ai`, minimal 8 karakter)
     - `VITE_GOOGLE_MAPS_API_KEY` *(opsional, hanya jika memakai Google Maps JS API di browser)*
3. **Build & Jalankan di Server Baru**:
   ```bash
   npm install
   npm run build
   NODE_ENV=production npm start
   ```
4. **Verifikasi Setelah Deploy**: Buka `/admin-ai`, masuk dengan admin passcode/email, lalu klik **Uji Koneksi API Nyata** untuk memastikan seluruh kunci API pada hosting baru terhubung sempurna. Jangan pernah menyertakan file `.env` ke dalam ZIP atau repository Git publik.
