# RUANGBARENG — RECOVERY AUDIT & TECHNICAL DIAGNOSTIC REPORT

**Tanggal Audit:** 8 Desember 2026  
**Target Production URL:** `https://ruangbareng-kolaborasi-belajar-fasilkom-ui.ai.studio`  
**Status Autentikasi:** Google Login Only (`@ui.ac.id` + Whitelist Developer) — UI SSO / CAS2 Dihapus Sepenuhnya

---

## 1. Kondisi Awal & Temuan Audit Repository

Berdasarkan audit menyeluruh terhadap kode sumber (`src/`, `server.ts`, `python_backend/`, `firestore.rules`, dan `firebase-applet-config.json`):

1. **Fragmentasi Struktur Frontend (`src/App.tsx` Monolitik vs Komponen Modular):**
   - Sebelum recovery, `src/App.tsx` masih menggunakan versi monolitik lama yang menyatukan seluruh halaman dalam satu file besar dan masih merender tombol **"Masuk dengan SSO UI (CAS)"** serta teks diagnostik lama.
   - Versi modular terbaru (`AppShell.tsx`, `LoginPage.tsx`, `DashboardPage.tsx`, `BuatSesiPage.tsx`, `JoinSesiPage.tsx`, `DetailSesiPage.tsx`, `SesiSayaPage.tsx`, `ProfilPage.tsx`, `CurriculumExplorerPage.tsx`, `AiTutorPage.tsx`, `AiAdminMonitoringPage.tsx`, `GeminiStudyAssistant.tsx`) telah disinkronkan secara penuh.

2. **Sisa Kode UI SSO / CAS2 & Penyebab Error `Invalid UI_SSO_SERVICE_URL`:**
   - Pada iterasi sebelumnya, environment variable `UI_SSO_SERVICE_URL` di runtime menyimpan potongan kode (`SSO_UI_URL = "https://sso.ui.ac.id/cas2/"`), bukan callback URL aplikasi, sehingga memicu error 500 `Invalid UI_SSO_SERVICE_URL configuration`.
   - Selain itu, server `sso.ui.ac.id/cas2` menolak service URL eksternal yang belum didaftarkan secara resmi ke pengelola TI UI.
   - Sesuai keputusan arsitektur 8 Desember 2026, **UI SSO / CAS2 dihapus sepenuhnya** dari frontend, backend (`server.ts`), `firestore.rules`, dan `.env.example`.

3. **Akar Masalah Google Login & Kuota 100 Pengguna (OAuth Consent Screen):**
   - **Mengapa dibatasi 100 orang?** Jika di Google Cloud Console → **APIs & Services → OAuth consent screen** status publikasi aplikasi masih **Testing** (*User Type: External*), Google secara ketat membatasi login hanya untuk maksimal **100 alamat email** yang didaftarkan manual di daftar *Test users*.
   - **Solusi Permanen untuk Seluruh Mahasiswa & Dosen `@ui.ac.id`:** Ubah status publikasi di **OAuth consent screen** dari **Testing** menjadi **In production** (klik tombol **PUBLISH APP**). Karena aplikasi hanya meminta scope standar (`openid`, `email`, `profile`), Google **tidak** mewajibkan proses verifikasi keamanan berbayar/panjang, dan seluruh pemilik akun Google `@ui.ac.id` dapat langsung login tanpa perlu di-invite satu per satu. Pembatasan domain `@ui.ac.id` tetap dikawal ketat secara berlapis di frontend (`isAllowedUiEmail`), backend (`POST /auth/google/verify-token`), dan database (`firestore.rules`).
   - **Penanganan `auth/unauthorized-domain`:** Apabila domain preview atau domain produksi belum terdaftar di **Firebase Console → Authentication → Settings → Authorized domains**, Firebase melempar `auth/unauthorized-domain`. Fungsi `signInWithUiGoogle()` di `src/lib/firebase.ts` kini menerjemahkan kode error Firebase menjadi panduan Bahasa Indonesia yang jelas bagi pengguna dan administrator.

4. **Perlindungan Pembuatan Sesi Belajar (Anti Auto-Create Bug):**
   - Login dengan Google hanya memverifikasi identitas dan membuka `/pilih-mode` atau `/dashboard` — **tidak pernah** memanggil `POST /api/sessions` atau `POST /api/sessions/drop-in`.
   - Membuka `/kurikulum` (**Lihat Kurikulum**) hanya menampilkan katalog mata kuliah Fasilkom UI (2024).
   - Klik **"Buat Sesi Belajar"** pada kartu mata kuliah:
     - Jika **belum login**: diblokir oleh `evaluateCurriculumCreateSessionAccess({ isAuthenticated: false })` dan menampilkan modal peringatan terpusat (`curriculum-auth-block-alert`).
     - Jika **sudah login**: hanya mengarahkan ke `/buat-sesi` dengan *pre-fill* nama dan kode mata kuliah tanpa membuat sesi di database sampai tombol submit ditekan secara eksplisit.
   - Di sisi backend (`server.ts`), endpoint `POST /api/sessions` dan `POST /api/sessions/drop-in` memverifikasi identitas pengguna secara server-side (`rb_session` cookie / `Authorization: Bearer` token) dan menolak request tanpa autentikasi dengan HTTP `401 Unauthorized`.

5. **Multi-Provider AI Tutor & Animasi Lifecycle Eksplisit:**
   - Backend `server.ts` mengimplementasikan orchestrator multi-provider server-side (`gemini`, `groq`, `nvidia`, `mistral`, `sambanova`, `openrouter`, `cohere`, `cloudflare`) dengan *automatic failover*, *circuit breaker*, dan *cooldown* saat terjadi HTTP 429 / 5xx / timeout.
   - Komponen `src/components/AiLoadingIndicator.tsx` menampilkan animasi status siklus hidup AI (`connecting`, `thinking`, `streaming`, `switching_provider`, `retrying`, `error`, `cancelled`) dengan dukungan penuh terhadap `prefers-reduced-motion`.
