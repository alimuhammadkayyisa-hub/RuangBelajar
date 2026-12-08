# RuangBareng — Kolaborasi Belajar Fasilkom UI

Platform kolaborasi belajar, jadwal sesi peer-study, dan **RuangBareng AI Tutor** multi-provider dengan *automatic failover* gratis tanpa fallback berbayar diam-diam.

---

## Persiapan Hosting Eksternal Setelah Ekspor ZIP

> **Catatan Keamanan Penting:** Saat Anda mengekspor proyek ini sebagai **ZIP** dari Google AI Studio, **Secrets (API Key / Token) TIDAK ikut disalin ke dalam file ZIP**. Anda wajib memasang kembali environment variables berikut pada platform hosting baru (VPS, Railway, Render, Fly.io, Cloud Run, dll.) atau di file `.env` server lokal yang tidak masuk ke Git.

### 1. Daftar Environment Variables yang Harus Dipasang

Salin `.env.example` menjadi `.env` (untuk server lokal/VPS) atau masukkan ke menu **Environment Variables / Secrets** di hosting Anda:

| Variabel | Wajib / Opsional | Keterangan |
| :--- | :--- | :--- |
| `GEMINI_API_KEY` | Opsional (sangat disarankan) | Kunci Google Gemini API (termasuk analisis multimodal gambar/PDF scan). |
| `NVIDIA_NIM_API_KEY` | Opsional | API key NVIDIA NIM (`build.nvidia.com`). |
| `COHERE_API_KEY` | Opsional | API key Cohere Trial (`dashboard.cohere.com`). |
| `GROQ_API_KEY` | Opsional | API key Groq Cloud (`console.groq.com`). |
| `CLOUDFLARE_API_TOKEN` | Opsional | Token Cloudflare Workers AI (disarankan menyertakan izin Workers AI & Account Read). |
| `CLOUDFLARE_ACCOUNT_ID` | Opsional | ID akun Cloudflare. Jika kosong dan `CLOUDFLARE_API_TOKEN` terpasang, server mencoba mendeteksi Account ID otomatis. |
| `MISTRAL_API_KEY` | Opsional | API key Mistral La Plateforme (`console.mistral.ai`). |
| `SAMBANOVA_API_KEY` | Opsional | API key SambaNova Cloud (`cloud.sambanova.ai`). |
| `OPENROUTER_API_KEY` | Opsional | API key OpenRouter (hanya model suffix `:free` / `openrouter/free` yang diizinkan). |
| `APP_URL` / `APP_BASE_URL` | Disarankan | URL publik tempat aplikasi di-host. |
| `PORT` | Opsional | Port server Express (default `3000`). |
| `NODE_ENV` | Produksi: `production` | Mengaktifkan penyajian static bundle `dist/` dari Express. |
| `RUANGBARENG_ADMIN_EMAILS` | Disarankan | Daftar email `@ui.ac.id` admin dipisahkan koma untuk akses `/admin-ai`. |
| `RUANGBARENG_ADMIN_PASSCODE` | Sangat disarankan | Passcode konsol `/admin-ai` (min. 8 karakter) saat di-host di luar AI Studio. |
| `VITE_GOOGLE_MAPS_API_KEY` | Opsional | Kunci publik browser jika memakai Google Maps JS API. |

*Catatan: Minimal **satu** provider AI di atas harus terisi agar fitur AI Tutor & Ruang Belajar dapat menjawab. Provider yang belum diisi dilewati otomatis, dan orkestrator akan melakukan failover otomatis saat terjadi rate limit (`429`), kuota habis, timeout, gangguan server (`5xx`), atau model tidak tersedia.*

---

## 2. Menjalankan Secara Lokal atau di Hosting Baru

**Prasyarat:** Node.js `>= 22.18` (untuk menjalankan `node server.ts` langsung) dan Python 3 (untuk modul `python_backend`).

```bash
# 1. Install dependensi
npm install

# 2. Siapkan environment variables (.env jangan pernah di-commit ke Git)
cp .env.example .env
# Edit .env dan isi API key / passcode admin yang diinginkan

# 3. Build frontend produksi (dist/)
npm run build

# 4. Jalankan server produksi
NODE_ENV=production npm start
```

Untuk pengembangan lokal dengan Vite middleware:

```bash
npm run dev
```

---

## 3. Verifikasi Koneksi Provider AI Setelah Deploy

1. Buka `/admin-ai` pada aplikasi yang sudah berjalan dan masuk sebagai admin.
2. Periksa badge status keberadaan setiap env var (`Terpasang` / `Kosong`) — nilai kunci tidak pernah dikirim ke browser.
3. Klik **Uji Koneksi API Nyata** untuk menguji respons API aktual ke setiap provider yang terkonfigurasi, serta atur urutan prioritas dan model gratis aktif sesuai kebutuhan.

Lihat dokumentasi teknis lengkap pada [`docs/AI_ORCHESTRATOR.md`](docs/AI_ORCHESTRATOR.md).
