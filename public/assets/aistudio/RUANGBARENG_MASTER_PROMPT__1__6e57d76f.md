# RUANGBARENG — MASTER PROMPT, AUDIT, RECOVERY, DAN IMPLEMENTATION GUIDE

**Versi:** 1.1  
**Tanggal penyusunan:** 8 Desember 2026  
**Tujuan:** Menjadi dokumen konteks utama yang wajib dibaca AI coding agent sebelum mengaudit, memperbaiki, atau mengembangkan RuangBareng.

> **KEPUTUSAN TERBARU PEMILIK PROYEK (8 DESEMBER 2026): HAPUS UI SSO/CAS2. GOOGLE LOGIN ADALAH SATU-SATUNYA METODE AUTENTIKASI RUANGBARENG. Instruksi lama yang menyuruh implementasi CAS, callback CAS, ticket CAS, atau login SSO telah digantikan oleh keputusan ini.**

> **Instruksi terpenting:** Website RuangBareng dilaporkan rusak setelah beberapa instruksi sebelumnya ditafsirkan keliru oleh AI. Jangan langsung menulis ulang aplikasi, mengganti framework, mengubah database, atau menambahkan semua fitur sekaligus. Audit kondisi aktual, selamatkan keadaan proyek, cari akar masalah, lalu lakukan perubahan sekecil dan seaman mungkin.

---

# 0. CARA MEMAKAI DOKUMEN INI

1. Letakkan file ini di root repository RuangBareng dengan nama `RUANGBARENG_MASTER_PROMPT.md`.
2. Buka repository RuangBareng yang benar di Google AI Studio Build Mode atau AI coding agent yang digunakan.
3. Pastikan agent dapat membaca seluruh source code proyek utama.
4. Jangan lampirkan atau menyalin proyek UIKembali. Integrasi UI SSO/CAS2 sudah diputuskan untuk dihapus dari RuangBareng.
5. Tempel instruksi pada bagian **“PROMPT EKSEKUSI UNTUK AI CODING AGENT”** di bagian akhir dokumen ini.
6. Minta agent membaca dokumen ini sampai selesai sebelum menyentuh source code.

Dokumen ini merangkum kebutuhan dan keputusan dari percakapan. Dokumen ini bukan bukti bahwa seluruh fitur telah selesai dibuat atau diuji. Source code RuangBareng yang sedang aktif tetap menjadi sumber kebenaran untuk menentukan file, framework, endpoint, domain, dan konfigurasi yang benar.

# 1. IDENTITAS DAN TUJUAN PRODUK

## 1.1 Nama proyek

**RuangBareng** — aplikasi untuk membantu mahasiswa menemukan, membuat, dan mengikuti sesi belajar bersama.

## 1.2 Gambaran fitur yang pernah dibahas

Kebutuhan produk yang pernah disampaikan mencakup:

- Melihat daftar sesi belajar.
- Melihat detail sesi belajar.
- Membuat sesi belajar.
- Bergabung dengan sesi belajar.
- Membatalkan keikutsertaan jika fitur tersebut sudah tersedia.
- Mengelola sesi yang dibuat dan sesi yang diikuti.
- Informasi mata kuliah atau topik, tanggal, waktu, kapasitas, dan format belajar.
- Pilihan suasana belajar seperti Silent, Music, dan Discussion jika memang sudah termasuk scope implementasi.
- Fitur **Lihat Kurikulum** untuk membuka informasi kurikulum secara langsung.
- AI Tutor sebagai pendamping belajar.
- Autentikasi pengguna melalui Google Login sebagai satu-satunya metode login.

**Jangan menganggap semua item di atas sudah ada di source code.** Audit implementasi aktual dan bedakan fitur yang sudah ada, belum ada, rusak, atau baru berupa rencana.

## 1.3 Prinsip prioritas

1. Pulihkan website dan fungsi MVP terlebih dahulu.
2. Jaga data dan fitur yang sudah bekerja.
3. Jadikan Google Login satu-satunya metode autentikasi pengguna.
4. Hapus integrasi UI SSO/CAS2 dan seluruh sisa implementasinya dengan aman.
5. Stabilkan AI Tutor dan fallback provider.
6. Rapikan pengalaman loading dan navigasi.
7. Hindari penambahan fitur yang tidak dibutuhkan untuk menyelesaikan masalah.

# 2. KONDISI DAN BATASAN YANG SUDAH DIKETAHUI

## 2.1 Website dilaporkan rusak

Pemilik proyek menyampaikan bahwa website menjadi rusak karena AI sebelumnya salah menangkap instruksi. Karena itu, pekerjaan pertama adalah **recovery audit**, bukan langsung menambahkan kode baru.

Agent wajib memeriksa:

- Status Git dan branch aktif.
- Perubahan yang belum di-commit.
- Diff terhadap commit sebelumnya.
- File yang baru dibuat, diubah, atau dihapus.
- Error build, runtime, browser console, dan server log.
- Perubahan routing dan middleware.
- Perubahan autentikasi, session, database, dan environment variable.
- Apakah ada perubahan AI sebelumnya yang menyebabkan route, halaman, API, atau state menjadi rusak.

Jangan menjalankan `git reset --hard`, `git clean -fd`, menghapus database, menghapus migration, atau menimpa file besar secara otomatis. Perintah destruktif hanya boleh dilakukan setelah dampaknya dipahami dan backup tersedia.

## 2.2 Source code yang tersedia dalam konteks audit ini

Materi sebelumnya yang relevan dengan keputusan autentikasi adalah:

- Arsip `ui-kembali-main.zip` pernah diberikan sebagai referensi CAS, tetapi kini tidak lagi diperlukan dan tidak boleh dijadikan dasar untuk mempertahankan atau membangun ulang fitur tersebut.
- Screenshot Google AI Studio Secrets yang memperlihatkan `APP_BASE_URL` serta empat secret lama terkait UI SSO/CAS: `UI_SSO_ENV`, `UI_SSO_SERVICE_URL`, `CAS_SERVER`, dan `UI_SSO_CAS_BASE_URL`.

Empat secret UI SSO/CAS tersebut kini dianggap legacy dan akan dihapus dari konfigurasi setelah dipastikan tidak lagi dipakai oleh source code. `APP_BASE_URL` hanya dipertahankan jika memang digunakan oleh aplikasi atau konfigurasi Google OAuth.

**Source code RuangBareng yang sedang rusak tidak tersedia dalam paket audit ini.** Jadi, tidak ada dasar untuk menyebut file RuangBareng tertentu, framework aktual, callback route final, atau penyebab pasti kerusakan. Agent harus melakukan audit terhadap repository RuangBareng yang dibukanya sendiri.

Jika terdapat ZIP lain bernama mirip seperti `BELAJAR-BARENG`, jangan otomatis menganggapnya sebagai source code RuangBareng. Pastikan identitas proyek dari struktur dan isi file terlebih dahulu.

# 3. DOMAIN, URL, DAN GOOGLE AI STUDIO SECRETS

## 3.1 Nama domain yang dibahas

Nama domain yang pernah dipertimbangkan:

- `ruangbareng-ui.netlify.app`
- `ruangbareng.netlify.app`
- `ruangbareng-fasilkom.netlify.app`

Pengguna menginginkan unsur **Fasilkom** terlihat pada nama domain. Rekomendasi percakapan terakhir adalah `ruangbareng-fasilkom.netlify.app`.

**Belum ada bukti bahwa domain tersebut sudah dibuat atau tersedia.** Jangan hard-code kandidat sebagai domain production sebelum memeriksa Site URL sebenarnya pada platform hosting.

## 3.2 Pengelolaan URL aplikasi dan Google OAuth

- `APP_BASE_URL` dapat dipertahankan hanya jika source code atau konfigurasi deployment benar-benar menggunakannya.
- Tentukan origin publik aplikasi dari domain deployment yang benar-benar aktif.
- Temukan callback Google OAuth dari routing aktual aplikasi. Jangan mengarang path callback.
- `Authorized JavaScript origins` dan `Authorized redirect URIs` pada Google Cloud Console harus cocok persis dengan origin dan callback yang benar-benar digunakan.
- Jika frontend dan backend berada pada host berbeda, gunakan callback backend yang sebenarnya dan atur origin/CORS secara eksplisit.

## 3.3 Penghapusan secret legacy UI SSO/CAS

Screenshot Google AI Studio Secrets sebelumnya memperlihatkan nama berikut:

```text
UI_SSO_ENV
UI_SSO_SERVICE_URL
CAS_SERVER
UI_SSO_CAS_BASE_URL
```

Keempat secret tersebut **tidak lagi dibutuhkan** setelah fitur UI SSO/CAS dihapus dari aplikasi. Namun, jangan sekadar menghapus secret sebelum memeriksa apakah source code masih membacanya.

Urutan yang wajib dilakukan:

1. Cari semua pemakaian keempat nama variabel tersebut di seluruh repository, file konfigurasi, function, workflow, dan deployment.
2. Hapus kode CAS/SSO dan seluruh referensi konfigurasi yang hanya digunakan olehnya.
3. Jalankan build dan test untuk memastikan tidak ada import, route, atau runtime dependency yang tertinggal.
4. Setelah tidak ada pemakaian, hapus secret `UI_SSO_ENV`, `UI_SSO_SERVICE_URL`, `CAS_SERVER`, dan `UI_SSO_CAS_BASE_URL` dari Google AI Studio/hosting.
5. Jangan menghapus `APP_BASE_URL` jika masih diperlukan oleh aplikasi atau Google OAuth.

Jangan mengganti secret CAS dengan nilai Google OAuth. Google Login memakai konfigurasi OAuth/OIDC miliknya sendiri.

## 3.4 Secret management umum

- Secret production harus tersimpan di secret manager/environment hosting.
- Jangan mengirim secret melalui frontend.
- Jangan commit `.env` berisi nilai asli.
- Jangan memasukkan secret ke ZIP distribusi.
- Jangan mencetak secret dalam log, screenshot, test report, atau jawaban.
- Sediakan `.env.example` berisi nama variabel saja dan tanpa nilai rahasia.
- Secret pada satu platform tidak otomatis ikut ketika source code diekspor ke ZIP atau dipindah ke hosting lain. Konfigurasi ulang pada secret manager hosting tujuan bila diperlukan.
- Netlify static hosting saja tidak otomatis menjadi backend aman untuk menyimpan dan memanggil API rahasia. Gunakan backend/API/function sesuai arsitektur aktual.

# 4. GOOGLE LOGIN SEBAGAI SATU-SATUNYA METODE AUTENTIKASI

## 4.1 Keputusan produk

**Google Login adalah satu-satunya metode login RuangBareng. Hapus fitur UI SSO Universitas Indonesia melalui CAS2 karena dianggap redundan.**

Jangan menampilkan dua tombol login, jangan menawarkan CAS sebagai alternatif, dan jangan membuat fallback autentikasi ke CAS ketika Google Login gagal. Jika Google OAuth bermasalah, tampilkan error yang jelas dan bantu diagnosis; jangan diam-diam mengganti metode autentikasi.

Target pengguna yang perlu didukung adalah pemilik akun Google Universitas Indonesia dengan domain `@ui.ac.id`, sesuai kebijakan aplikasi dan kebijakan Google Workspace yang berlaku.

## 4.2 Masalah Google Login yang pernah dilaporkan

Pengguna melaporkan bahwa akun Google `@ui.ac.id` tetap ditolak. Penyebabnya belum diketahui. Jangan menyimpulkan penyebab tanpa memeriksa error aktual dan konfigurasi OAuth.

Audit:

- Google Client ID dan Client Secret.
- OAuth consent screen dan audience/user type.
- Authorized JavaScript origins.
- Authorized redirect URI.
- Callback frontend dan backend.
- Environment development, preview, dan production.
- Token verification.
- Session creation.
- Domain restriction.
- Database user dan strategi account linking.
- Kebijakan Google Workspace/administrator.

Identifikasi error spesifik, misalnya `redirect_uri_mismatch`, `invalid_client`, `access_denied`, `org_internal`, `admin_policy_enforced`, `unauthorized_client`, token invalid, email belum terverifikasi, atau session failure. Jangan menyamarkan semua error menjadi “Login gagal”.

## 4.3 Validasi identitas

Validasi token pada backend memakai library/mekanisme Google OpenID Connect yang terawat. Periksa signature, issuer, audience, expiry, email, `email_verified`, dan claim hosted domain (`hd`) jika tersedia dan relevan.

Jangan hanya memeriksa `email.endsWith('@ui.ac.id')` di frontend. Jangan memperlakukan parameter `hd` yang dikirim browser sebagai bukti identitas. Jika organisasi membatasi aplikasi OAuth, jangan mencoba melewati kebijakan administrator.

## 4.4 Account linking dan data pengguna lama

- Pertahankan primary key user lokal dan relasi data sesi belajar.
- Hindari akun duplikat jika identitas Google yang telah diverifikasi sudah terhubung.
- Jangan menghubungkan akun lama secara otomatis hanya karena email terlihat sama tanpa verifikasi yang memadai.
- Jika sebelumnya ada akun yang terhubung melalui CAS/SSO, jangan menghapus akun atau relasi datanya secara otomatis. Audit dan buat strategi migrasi identitas ke Google Login yang aman.
- Jika pemilik akun tidak dapat diverifikasi, jangan mengambil alih akun lama; tandai sebagai kasus yang membutuhkan penanganan admin/pemilik akun.

## 4.5 Hapus UI SSO/CAS dari aplikasi

Hapus secara menyeluruh fitur UI SSO/CAS, termasuk jika ditemukan:

- Tombol, label, halaman, modal, menu, atau pilihan “Masuk dengan SSO UI”.
- Route login, callback, ticket, validasi, dan logout CAS.
- Middleware, decorator, service, helper, client library, dan dependency yang khusus untuk CAS.
- Environment variable dan konfigurasi `UI_SSO_*`, `CAS_SERVER`, serta `UI_SSO_CAS_BASE_URL`.
- Unit test, integration test, mock, dokumentasi, dan instruksi deployment khusus CAS.
- Opsi login CAS pada halaman login, onboarding, profil, atau admin.

Hapus hanya bagian yang terbukti khusus untuk CAS. Jangan menghapus session manager, model User, middleware autentikasi umum, atau Google OAuth yang masih digunakan. Jangan menghapus akun pengguna, kredensial Google yang masih valid, maupun data sesi belajar.

Setelah penghapusan, pastikan tidak ada referensi CAS/SSO yang tertinggal di codebase, konfigurasi deployment, atau antarmuka. Jika sebuah paket dipakai fitur lain, jangan mencopotnya.

# 5. ALUR LOGIN, OTORISASI, DAN PEMBUATAN SESI BELAJAR

Bagian ini merupakan kebutuhan fungsional yang sangat penting.

## 5.1 Login tidak boleh membuat sesi belajar

**Login berhasil tidak boleh otomatis membuat record sesi belajar.** Login hanya mengautentikasi pengguna dan membentuk sesi autentikasi aplikasi.

Setelah login:

- Jika pengguna membuka aplikasi secara normal, arahkan ke dashboard/halaman utama.
- Jika pengguna awalnya meminta halaman terlindungi seperti halaman Buat Sesi, setelah login arahkan kembali ke halaman form tersebut bila aman.
- Jangan memanggil API create study session pada callback Google OAuth.
- Jangan membuat draft/record sesi belajar tanpa tindakan eksplisit pengguna.
- Jangan mengirim POST pembuatan sesi melalui `useEffect`, callback login, atau event yang tidak berkaitan.

## 5.2 Pengguna harus login sebelum membuat sesi belajar

Pembuatan sesi harus dilindungi di frontend **dan backend**.

Frontend:

- Tombol/halaman Buat Sesi memeriksa status autentikasi.
- Jika belum login, arahkan ke login dan pertahankan tujuan internal awal.
- Setelah login, pengguna kembali ke halaman form Buat Sesi, bukan langsung membuat record.
- Form hanya dikirim setelah pengguna menekan Submit secara sadar.

Backend:

- Semua endpoint create session wajib memeriksa identitas/session yang telah diverifikasi server.
- Ambil user ID dari session/token server yang valid, bukan dari nilai user ID yang dipercaya begitu saja dari frontend.
- Pengguna tanpa autentikasi menerima 401 atau respons setara.
- Pengguna terautentikasi tanpa izin menerima 403 bila berlaku.
- Tidak boleh ada record database yang terbentuk dari request tidak terautentikasi.
- Validasi seluruh input dan cegah double submission/duplikasi.

Jangan mengandalkan penyembunyian tombol frontend sebagai satu-satunya proteksi.

## 5.3 Audit kemungkinan akar bug

Cari:

- `useEffect` atau lifecycle yang memanggil API create session secara otomatis.
- Callback login yang menjalankan fungsi pembuatan sesi.
- State lama yang memicu submit ulang.
- Double-click/double request.
- API yang mempercayai user ID dari frontend.
- Race condition ketika status login belum selesai diperbarui.
- Redirect yang membawa pengguna ke route yang salah.
- Middleware/route guard yang hanya melindungi tampilan, bukan API.

Cari akar masalah dari kode dan network request, bukan hanya menghilangkan tombol.

# 6. FITUR LIHAT KURIKULUM

Ketika pengguna menekan **Lihat Kurikulum**, aplikasi harus membuka halaman/fitur kurikulum yang dimaksud secara langsung.

Pastikan:

- Event handler tombol mengarah ke route kurikulum yang benar.
- Tidak mengarahkan pengguna ke form Buat Sesi secara tidak sengaja.
- Tidak memanggil API create session.
- Tidak membuat record sesi belajar.
- Tidak mengubah status login.
- Tidak membuka modal yang salah.
- Tidak terjadi redirect loop.

Jika konten kurikulum memang publik, jangan mewajibkan login hanya untuk membacanya. Jika ada bagian terbatas, ikuti aturan akses aktual proyek.

Audit route, event handler, navigation, modal state, route guard, dan API kurikulum. Uji dari browser dan network panel.

# 7. AI TUTOR — MULTI-PROVIDER DAN AUTOMATIC FALLBACK

## 7.1 Provider yang harus didukung

Gunakan pemetaan secret berikut. Nilai secret tidak boleh ditulis dalam dokumen ini atau source code:

| Provider | Environment/Secret name |
|---|---|
| NVIDIA NIM | `NVIDIA_NIM_API_KEY` |
| Cohere | `COHERE_API_KEY` |
| Groq | `GROQ_API_KEY` |
| Cloudflare Workers AI | `CLOUDFLARE_API_TOKEN` |
| Mistral AI | `MISTRAL_API_KEY` |
| SambaNova | `SAMBANOVA_API_KEY` |
| OpenRouter | `OPENROUTER_API_KEY` |

Cloudflare mungkin memerlukan `CLOUDFLARE_ACCOUNT_ID` dan konfigurasi endpoint/model tertentu. Verifikasi dari dokumentasi resmi dan kebutuhan API aktual.

**Credential yang pernah ditempel di percakapan harus dianggap terekspos. Jangan salin atau gunakan kembali nilai lama. Pemilik proyek harus revoke/rotate key di dashboard provider, lalu menyimpan key pengganti melalui Secrets.**

## 7.2 Tujuan sistem

Semua fitur AI Tutor menggunakan satu AI backend/provider manager. Jika provider utama mengalami limit, kuota habis, timeout, gangguan jaringan, server error, atau model tidak tersedia, sistem mencoba provider alternatif yang sudah dikonfigurasi.

Jangan membuat pengguna harus mengganti provider manual ketika fallback normal dapat dilakukan.

## 7.3 Arsitektur adapter

Gunakan adapter terpisah per provider. Setiap adapter menangani:

- Autentikasi.
- Base URL/endpoint resmi.
- Model ID yang masih tersedia.
- Normalisasi request.
- Normalisasi response.
- Error mapping.
- Timeout.
- Streaming jika didukung.
- Usage metadata jika provider mengembalikannya.
- Health check yang aman.

Jangan menganggap semua provider memakai protokol OpenAI-compatible. Jika sebagian menyediakan compatibility layer, verifikasi endpoint dan batasannya.

## 7.4 Validasi provider dan model

- Gunakan dokumentasi resmi provider pada saat implementasi.
- Verifikasi model ID saat ini, bukan menyalin daftar model lama.
- Verifikasi endpoint, request schema, autentikasi, konteks, dan streaming.
- Jangan mengklaim layanan gratis atau unlimited tanpa bukti aktual.
- Provider tanpa secret yang valid harus dilewati.
- Jangan menampilkan secret untuk mengindikasikan status.

## 7.5 Fallback dan error handling

Fallback dapat dipicu oleh rate limit/kuota (misalnya 429), timeout, network failure, server 5xx, service unavailable, atau model unavailable yang terkonfirmasi.

Untuk 401/403:

- Tandai provider sebagai gagal autentikasi/izin.
- Jangan retry berulang dengan credential yang sama.
- Berikan status aman kepada admin.
- Provider lain boleh dicoba jika konfigurasi mengizinkan.

Jangan fallback tanpa batas pada error request invalid, parameter salah, atau konteks terlalu besar. Terapkan:

- Maximum retry.
- Timeout.
- Exponential backoff dengan batas.
- Cooldown.
- Circuit breaker.
- Error classification.
- Pencegahan infinite loop.
- Deduplikasi provider/model/rute agar tidak mengulang upstream yang sama, terutama jika OpenRouter mengarah ke penyedia yang sama.

Jangan beralih ke layanan berbayar di luar batas biaya/persetujuan yang ditetapkan pemilik aplikasi.

## 7.6 Konteks percakapan

Ketika berpindah provider, pertahankan system instruction AI Tutor, riwayat percakapan relevan, pertanyaan terakhir, konteks materi, serta preferensi belajar. Pangkas konteks secara aman sesuai batas token model alternatif.

Jangan mengirim data sensitif yang tidak diperlukan kepada provider. Jangan mengirim secret ke browser. Jika streaming sudah mengirim sebagian jawaban lalu gagal, jangan mengulang seluruh jawaban secara diam-diam dan menghasilkan duplikasi. Gunakan buffering sebelum token pertama atau strategi transisi yang transparan.

## 7.7 Kuota dan biaya

Kuota setiap provider dapat berubah dan tidak selalu dapat dibaca melalui API. Jangan mengarang angka. Gunakan usage/quota metadata jika benar-benar disediakan. Jika tidak tersedia, tampilkan “tidak diketahui”. Buat batas retry dan kebijakan biaya. Jangan menyatakan sistem unlimited.

# 8. ANIMASI LOADING PADA SELURUH AI TUTOR

Audit semua halaman, komponen, dan request yang menggunakan AI Tutor. Jangan hanya menambahkan indikator di satu halaman atau satu provider.

Gunakan komponen loading bersama bila sesuai arsitektur. Tampilannya harus konsisten dengan desain RuangBareng: ringan, halus, responsif, tidak menutupi seluruh halaman, dan tidak mengganggu chat.

State yang direkomendasikan:

```text
idle
connecting
thinking
streaming
switching_provider
retrying
success
error
cancelled
```

Perilaku:

1. Pengguna menekan Kirim.
2. Pesan pengguna langsung tampil.
3. Loading muncul ketika request benar-benar dimulai.
4. Ketika streaming dimulai, jawaban ditampilkan.
5. Jika fallback benar-benar berlangsung, tampilkan status “Menghubungkan ke AI Tutor lain…” atau teks setara.
6. Setelah jawaban selesai, loading berhenti.
7. Jika semua provider gagal, tampilkan error dan opsi coba lagi.

Cegah pengiriman ganda, loading permanen, dan animasi palsu. Dukung mobile, aksesibilitas, dan `prefers-reduced-motion`. Jika pembatalan request didukung stack, pastikan state dan request dibersihkan.

# 9. SECRET MANAGEMENT, FILE .ENV, ZIP, DAN DEPLOYMENT

## 9.1 Nama secret AI

Gunakan nama di Bagian 9.1.

## 9.2 Template `.env.example`

Buat/update template tanpa nilai rahasia, sesuai stack aktual. Contoh konseptual:

```env
# Application
APP_BASE_URL=

# Google OAuth
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=

# AI Providers
NVIDIA_NIM_API_KEY=
COHERE_API_KEY=
GROQ_API_KEY=
CLOUDFLARE_API_TOKEN=
CLOUDFLARE_ACCOUNT_ID=
MISTRAL_API_KEY=
SAMBANOVA_API_KEY=
OPENROUTER_API_KEY=

# AI routing — sesuaikan nama dan dukungan dengan implementasi
AI_PRIMARY_PROVIDER=
AI_FALLBACK_ENABLED=true
AI_MAX_RETRIES=2
AI_TIMEOUT_SECONDS=30
```

Jangan menambahkan variabel yang tidak digunakan tanpa alasan. Jika nama environment aktual berbeda, dokumentasikan pemetaan yang jelas.

## 9.3 `.gitignore` dan ZIP

Pastikan file rahasia diabaikan dari Git dan ZIP, misalnya:

```gitignore
.env
.env.*
!.env.example
secrets/
*.pem
*.key
```

Sesuaikan dengan struktur aktual agar tidak mengabaikan file yang justru dibutuhkan proyek. Jangan menyimpan credential di source code, dokumentasi, frontend, atau bundle yang dikirim ke browser.

## 9.4 Google AI Studio dan hosting eksternal

Pengguna mengelola Secrets di Google AI Studio dan mempertimbangkan Netlify. Secret yang tersedia di satu runtime tidak boleh diasumsikan otomatis tersedia di hosting berbeda atau di dalam ZIP.

Agent harus:

- Memeriksa cara aplikasi saat ini membaca secret di lingkungan Google AI Studio.
- Menggunakan mekanisme server-side yang didukung runtime sebenarnya.
- Mendokumentasikan secret yang harus dipasang pada Netlify atau hosting backend tujuan.
- Memastikan frontend tidak pernah menerima API key.
- Membuat health/config status yang tidak membocorkan nilai secret.
- Tidak mengklaim secret telah tersimpan jika agent tidak memiliki akses untuk menyimpannya.

**Penting:** Netlify static hosting saja tidak otomatis menjadi backend aman untuk menyimpan dan memanggil semua API rahasia. Jika aplikasi membutuhkan backend, gunakan server/API/function yang sesuai dengan arsitektur dan platform hosting aktual.

# 10. STRATEGI PEMULIHAN WEBSITE YANG RUSAK

Ini adalah prioritas pertama sebelum fitur baru.

## Fase 0 — Amankan kondisi proyek

1. Identifikasi repository dan branch yang benar.
2. Jalankan pemeriksaan read-only: `git status`, `git log`, diff, struktur file, dependency, dan konfigurasi.
3. Identifikasi file yang berubah sejak keadaan terakhir yang diketahui baik.
4. Buat backup/snapshot atau branch recovery sebelum edit jika Git tersedia.
5. Jangan menyertakan `.env`, secret, database dump sensitif, atau file privat ke dalam backup yang dibagikan.
6. Jangan menghapus atau mereset perubahan sebelum dipahami.

## Fase 1 — Audit read-only

Buat `docs/RECOVERY_AUDIT.md` berisi:

- Stack aktual.
- Arsitektur frontend/backend.
- Cara aplikasi dijalankan.
- Error build/runtime/browser/server yang terlihat.
- Halaman/fitur yang rusak.
- Perubahan yang kemungkinan menyebabkan kerusakan.
- File dan fungsi yang relevan.
- Perbedaan antara perilaku yang diharapkan dan aktual.
- Dugaan akar masalah, masing-masing dengan bukti.
- Risiko dan rencana rollback.

Jangan mengubah kode ketika bukti belum cukup untuk memahami masalah utama.

## Fase 2 — Stabilkan MVP

Perbaiki bug yang paling mendasar dengan patch sekecil mungkin. Jalankan build/test setelah tiap kelompok perubahan. Jangan menumpuk semua perubahan menjadi satu refactor besar.

Urutan stabilisasi:

1. Aplikasi bisa start/build.
2. Routing dan halaman inti dapat dibuka.
3. Database dan model tetap konsisten.
4. Session dan autentikasi berjalan.
5. Pembuatan sesi dilindungi di backend.
6. Lihat Kurikulum membuka halaman yang benar.
7. Fitur daftar/detail/join/cancel sesi tidak rusak.

## Fase 3 — Google Login sebagai satu-satunya autentikasi

Setelah fondasi stabil, jadikan Google Login sebagai satu-satunya metode autentikasi. Perbaiki OAuth untuk akun `@ui.ac.id`, verifikasi token di backend, dan uji session serta account linking. Hapus seluruh implementasi UI SSO/CAS yang legacy.

Sebelum menghapus integrasi lama, identifikasi data akun yang pernah dibuat melalui CAS/SSO. Pertahankan seluruh user record, primary key, kepemilikan sesi belajar, keanggotaan sesi, dan relasi lainnya. Hanya hapus mekanisme login CAS; jangan menghapus akun atau data bisnis. Jika account linking Google belum dapat diverifikasi, tandai sebagai kebutuhan manual, jangan otomatis menggabungkan atau menghapus akun.

## Fase 4 — AI Tutor

Setelah fitur inti stabil, implementasikan adapter, fallback, context handling, dan loading animation. Jangan merombak AI Tutor yang sudah berfungsi jika perbaikannya dapat dilakukan dengan integrasi modular.

## Fase 5 — Regression dan deployment

Uji seluruh alur dan dokumentasikan semua blocker eksternal. Jangan menyatakan siap production jika Google Login nyata atau provider penting belum diuji.

# 11. TEST PLAN DAN ACCEPTANCE CRITERIA

Gunakan status yang jujur:

- **PASS** — benar-benar diuji dan berhasil.
- **FAIL** — diuji dan gagal.
- **BLOCKED** — terhambat izin/konfigurasi eksternal.
- **NOT TESTED** — belum diuji.

Jangan mengklaim PASS hanya karena kode telah dibuat.

## 11.1 Recovery dan aplikasi

- Aplikasi dapat di-install/build/start.
- Route utama terbuka.
- Tidak ada error runtime kritis.
- Tidak ada perubahan data yang hilang.
- Regression test fitur inti lulus.

## 11.2 Google Login

- Akun UI yang sah dapat login jika kebijakan OAuth mengizinkan.
- Akun non-UI ditangani sesuai kebijakan produk.
- Token invalid/expired/audience salah ditolak.
- Email verification dan domain diperiksa server-side.
- Session benar.
- Tidak membuat akun duplikat.
- Kebijakan Google Workspace yang memblokir ditandai sebagai BLOCKED, bukan dibypass.

## 11.3 Buat sesi belajar

- Login tidak membuat sesi belajar.
- Pengguna belum login tidak dapat memanggil API create.
- Sesudah login, pengguna dibawa ke form jika itu tujuan awal.
- Record baru hanya dibuat setelah submit manual.
- User pemilik diambil dari session server.
- Tidak ada duplikasi karena double click.
- Database tidak berubah ketika request tanpa login ditolak.

## 11.4 Lihat Kurikulum

- Tombol membuka route kurikulum.
- Konten kurikulum tampil.
- Tidak memanggil create session API.
- Tidak membuat record sesi.
- Tidak memicu redirect loop.

## 11.5 AI providers dan fallback

- Setiap adapter memakai endpoint/model yang diverifikasi.
- Secret hanya digunakan di backend.
- Provider tanpa key dilewati.
- Test sukses dan error dilakukan dengan mock.
- Request nyata diuji hanya dengan key baru yang aman.
- 429/timeout/5xx dapat memicu fallback yang dibatasi.
- Error autentikasi tidak memicu retry tanpa batas.
- Tidak terjadi infinite loop atau duplikasi jawaban.
- Semua provider gagal menghasilkan pesan error jujur.
- Batas biaya dipatuhi.

## 11.6 Loading AI Tutor

- Semua halaman AI Tutor teridentifikasi.
- Loading muncul saat request aktif.
- Status fallback terlihat saat fallback benar-benar dimulai.
- Streaming bekerja jika didukung.
- Loading berhenti saat selesai/gagal/dibatalkan.
- Tidak ada request ganda atau loading permanen.
- Responsif di desktop dan mobile.

# 12. HAL YANG BELUM DIKETAHUI — JANGAN DIKARANG

Agent wajib menemukan fakta berikut dari source code atau menandainya sebagai belum tersedia:

1. Framework dan versi RuangBareng.
2. Backend dan database aktual.
3. Hosting frontend dan backend aktual.
4. Domain production Netlify/hosting yang benar-benar dibuat.
5. Penggunaan nyata `APP_BASE_URL` dan nilai environment yang diterima aplikasi.
6. Route callback Google OAuth yang benar-benar tersedia.
7. Penyebab pasti error Google Login.
8. Apakah Google Workspace UI mengizinkan OAuth client.
9. Model ID, kuota, dan ketersediaan aktual tujuh provider AI.
10. Apakah semua halaman AI Tutor menggunakan endpoint yang sama.
11. Status perubahan yang menyebabkan website rusak.
12. Apakah data pengguna lama pernah dibuat melalui metode login CAS/SSO dan membutuhkan account-linking/migrasi.

Jangan meminta pengguna mengulang informasi yang sudah jelas di dokumen ini. Namun, jika suatu nilai tidak dapat ditemukan dari source code atau panel deployment, jangan menebak; laporkan nama informasi yang dibutuhkan beserta alasan teknisnya.

# 13. FORMAT LAPORAN AKHIR WAJIB

Setelah audit dan perbaikan, berikan laporan dalam format:

## A. Ringkasan kondisi awal
- Apa yang rusak.
- Sejak perubahan apa, jika dapat dibuktikan.
- Dampak pada pengguna dan data.

## B. Akar masalah
| Masalah | Bukti | Root cause atau dugaan | Kepastian |
|---|---|---|---|

Pisahkan fakta dari hipotesis.

## C. Perlindungan dan recovery
- Backup/snapshot yang dibuat.
- Branch/commit awal.
- Strategi rollback.
- Risiko yang masih ada.

## D. File yang diubah
| File | Perubahan aktual | Alasan |
|---|---|---|

Jangan cantumkan file yang tidak benar-benar diubah.

## E. Hasil per fitur
- Website/build.
- Google Login.
- Pembuatan sesi belajar.
- Lihat Kurikulum.
- AI provider/fallback.
- AI Tutor loading.

## F. Test report
| Test | Status | Bukti |
|---|---|---|

## G. Environment variables
Berikan nama secret dan deskripsi saja. Jangan menampilkan nilainya.

## H. Blocker eksternal
Misalnya Google Workspace membatasi OAuth client, callback Google belum sesuai, domain deployment belum ditetapkan, atau secret backend belum dikonfigurasi.

## I. Instruksi deployment
Tuliskan perintah berdasarkan stack aktual, cara mengatur environment variable di hosting aktual, migration bila perlu, dan langkah smoke test.

## J. Kesimpulan
Nyatakan apa yang benar-benar sudah pulih, apa yang sudah diuji, dan apa yang belum dapat diverifikasi.

---

# 14. PROMPT EKSEKUSI UNTUK AI CODING AGENT

Salin seluruh teks dalam bagian ini ke Google AI Studio Build Mode atau AI coding agent setelah repository RuangBareng yang benar dibuka.

---

**MULAI EKSEKUSI — BACA DOKUMEN MASTER INI SAMPAI SELESAI.**

Kamu bertugas sebagai Senior Full-Stack Engineer, Authentication/Security Engineer, AI Integration Engineer, dan QA Engineer untuk proyek RuangBareng.

Website saat ini dilaporkan rusak karena perubahan AI sebelumnya salah memahami instruksi. Karena itu, jangan langsung membuat fitur baru atau menulis ulang aplikasi.

Ikuti urutan ini:

1. Baca `RUANGBARENG_MASTER_PROMPT.md` sampai selesai.
2. Periksa repository dan pastikan ini benar-benar source code RuangBareng.
3. Lakukan pemeriksaan read-only terhadap Git status, commit, diff, struktur file, framework, dependency, routes, environment variables, database, log, dan error build/runtime.
4. Buat backup/snapshot atau branch recovery. Jangan jalankan perintah destruktif dan jangan menghapus data.
5. Buat `docs/RECOVERY_AUDIT.md` yang memuat bukti, masalah, dugaan root cause, risiko, dan rencana perbaikan.
6. Setelah audit, lanjutkan perbaikan minimal yang dapat dibuktikan sebagai penyebab masalah. Jangan melakukan rewrite besar. Jika ada tindakan irreversible, minta persetujuan sebelum tindakan tersebut.
7. Pastikan website dan fitur MVP stabil sebelum melanjutkan fitur autentikasi atau AI.
8. Jadikan Google Login sebagai satu-satunya metode autentikasi. Hapus integrasi UI SSO/CAS2 dan seluruh sisa route, callback, ticket, logout, UI, library, dependency, environment variables, test, serta dokumentasi CAS yang khusus, setelah memastikan tidak ada bagian umum yang masih dipakai.
9. Pastikan login tidak pernah membuat sesi belajar. Semua endpoint pembuatan sesi harus dilindungi autentikasi backend. Setelah login, arahkan pengguna ke halaman tujuan yang aman, tetapi tunggu submit manual sebelum membuat record.
10. Pastikan tombol Lihat Kurikulum membuka halaman kurikulum yang benar dan tidak membuat sesi belajar.
11. Audit dan perbaiki Google Login untuk akun `@ui.ac.id` berdasarkan error sebenarnya. Jangan bypass kebijakan Google Workspace.
12. Integrasikan tujuh provider AI melalui secret server-side dengan adapter modular, model/endpoint resmi yang diverifikasi, fallback terbatas, cooldown, retry, dan penjagaan biaya.
13. Jangan gunakan kembali API key yang pernah ditempel di percakapan; anggap telah terekspos dan minta pemilik proyek melakukan rotasi. Gunakan hanya key pengganti yang dimasukkan ke Secrets. Jangan mencetak atau menyimpan nilainya dalam source code, log, Git, ZIP, atau laporan.
14. Terapkan loading animation yang konsisten di seluruh AI Tutor dan hubungkan ke lifecycle request sebenarnya.
15. Uji setiap perubahan dan jalankan regression test seluruh fitur yang relevan.
16. Perbarui dokumentasi deployment dan environment variables sesuai hosting yang benar-benar digunakan.
17. Berikan laporan akhir sesuai Bagian 13. Tandai PASS, FAIL, BLOCKED, atau NOT TESTED berdasarkan bukti nyata.

**KENDALI MUTU:**

- Jangan mengarang nama file, endpoint, environment variable, callback route, model ID, kuota, atau hasil test.
- Jangan menetapkan `ruangbareng-fasilkom.netlify.app` sebagai domain final sebelum diverifikasi telah dibuat dan dipakai.
- Jangan menganggap callback Google OAuth sudah ada. Periksa routing aktual dan konfigurasi Google Cloud Console.
- Hapus referensi environment variable CAS/SSO legacy setelah memastikan tidak lagi dipakai.
- Jangan menganggap secret Google AI Studio otomatis ikut masuk ke ZIP atau ke hosting lain.
- Jangan mengorbankan fitur MVP demi fitur tambahan.
- Jangan mengklaim Google Login berhasil jika autentikasi nyata belum dilakukan.
- Jangan menyembunyikan blocker eksternal.
- Jangan commit, push, mengubah production, menghapus database, atau melakukan operasi destruktif tanpa izin eksplisit.

**PRINSIP KERJA:** AUDIT → AMANKAN → PAHAMI → TEMUKAN ROOT CAUSE → PERBAIKI MINIMAL → UJI → REGRESSION → DOKUMENTASIKAN.

**TARGET:** Pulihkan RuangBareng terlebih dahulu, kemudian pastikan Google Login sebagai satu-satunya metode autentikasi, pembuatan sesi yang terlindungi, kurikulum, AI Tutor, multi-provider fallback, secret management, dan deployment berjalan berdasarkan bukti nyata tanpa merusak fungsi yang sudah ada.

---

# 15. CATATAN SINGKAT UNTUK PEMILIK PROYEK

Sebelum memberikan akses kepada AI coding agent:

- Pastikan repository yang dibuka adalah source code RuangBareng yang benar.
- Simpan backup source code dan database jika ada.
- Jangan membagikan `.env` atau secret asli ke chat.
- API key provider yang pernah ditempel ke percakapan harus dirotasi sebelum dipakai lagi.
- Pastikan domain Netlify final benar-benar tersedia dan sudah dibuat.
- Pastikan Google OAuth client, origin, dan callback telah dikonfigurasi sesuai domain deployment final.
- Simpan hasil audit dan diff perubahan agar setiap perbaikan dapat ditinjau dan dibatalkan bila diperlukan.

**Dokumen ini adalah master context dan instruksi kerja. Keadaan source code aktual selalu menjadi sumber kebenaran terakhir.**
