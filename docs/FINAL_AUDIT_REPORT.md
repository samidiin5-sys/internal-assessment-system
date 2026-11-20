# Final Audit Report — Internal Psychotest Assessment Platform

**Tanggal Audit:** 20 November 2026  
**Ruang Lingkup:** Audit menyeluruh implementasi Fase 1–6 (Next.js 15.5 App Router, TypeScript strict, Tailwind CSS, shadcn/ui, Supabase PostgreSQL/Auth/Storage, ExcelJS, PDFKit).  
**Status Akhir:** **BLOCKED** *(secara kode seluruh temuan P1/P2 sudah diperbaiki dan seluruh pemeriksaan lokal lolos; namun sign-off akhir UAT terblokir sementara oleh prasyarat lingkungan uji terisolasi, eksekusi migrasi `0006`–`0007`, verifikasi scheduler offline, serta inspeksi visual browser/PDF).*

---

## 1. Audit Scope & Inventaris Proyek

- **Framework & Dependensi Utama:** `next@15.5.0` (runtime 15.5.29), `react@19.1.0`, `typescript@5.8.3`, `@supabase/supabase-js@2.50.0`, `@supabase/ssr@0.6.1`, `zod@3.25.0`, `exceljs@4.4.0`, `pdfkit@0.17.x`.
- **Rute Aplikasi (44 routes terkompilasi):**
  - **Publik / Peserta:** `/`, `/start`, `/resume`, `/assessment/identity`, `/assessment/pending`, `/assessment/instructions`, `/assessment/test`, `/assessment/review`, `/assessment/complete`, `/assessment/resume`.
  - **Admin Terproteksi:** `/admin/login`, `/admin`, `/admin/assessments`, `/admin/assessments/[id]`, `/admin/assessments/[id]/edit`, `/admin/assessments/[id]/preview`, `/admin/participants`, `/admin/participants/[id]`, `/admin/reports`, `/admin/settings`.
  - **API Publik:** `/api/public/register`, `/api/public/session`, `/api/public/resume`, `/api/public/attempts/[attemptId]/start`, `/api/public/attempts/[attemptId]/answers`, `/api/public/attempts/[attemptId]/submit`.
  - **API Admin:** `/api/admin/auth/*`, `/api/admin/assessments/*`, `/api/admin/approvals/[id]`, `/api/admin/notifications`, `/api/admin/participants/[id]/primary-attempt`, `/api/admin/reports/export`, `/api/admin/settings/*`.
  - **API Internal Scheduler:** `/api/internal/finalize-expired`.
- **Database Migrations:** 7 file migrasi berurutan (`20261120000001` s.d. `20261120000007`).
- **Kepatuhan Batasan Produk:** Tidak ditemukan manajemen sesi/periode, tidak ada import soal Excel, tidak ada skor/grafik/klasifikasi DISC otomatis, hanya satu role admin, tidak ada login peserta, tidak ada notifikasi WA/email, dan tidak ada interpretasi AI.
- **Keselamatan Lingkungan Uji (Section 4):** Project Supabase yang terhubung pada `.env.local` (`rrjlmugmubysbyzbjkfb.supabase.co`) teridentifikasi berlabel `PRODUCTION` di dashboard pemilik. Sesuai aturan keselamatan audit, **tidak dilakukan uji tulis/hapus data pada database tersebut**.

---

## 2. Architecture Review

- **Pemisahan Tanggung Jawab:** Client UI, validator Zod, service layer (`server-only`), renderer ExcelJS & PDFKit, serta klien Supabase terpisah bersih. `SUPABASE_SECRET_KEY` dan `createSupabasePrivilegedClient()` hanya digunakan di server (terverifikasi 0 referensi pada seluruh file `"use client"`).
- **Immutability & Snapshot:**
  - Versi soal `published` dan `archived` dikunci melalui trigger database (`trg_assessment_versions_immutability`, `trg_questions_draft_only`, `trg_question_options_draft_only`).
  - `flow_assessments` menyimpan snapshot `assessment_version_id` & `display_order` saat registrasi sehingga perubahan admin di kemudian hari tidak mengubah peserta yang sedang mengerjakan.
  - `attempts` yang sudah `completed` dikunci permanen oleh trigger `trg_attempts_lock_after_completion`; jawaban dikunci oleh `validate_answer_integrity`.
- **Single Source of Truth Laporan:** `src/lib/services/report-dataset.ts` melayani sekaligus Excel dan PDF dengan query ter-batch, pemisahan tegas antara **Peserta Unik** vs **Total Pengerjaan (Attempt)**, dan batas volume aman.

---

## 3. Security Findings

1. **Row Level Security (RLS):** Seluruh 15 tabel mengaktifkan RLS deny-by-default (`0002_rls_policies.sql`) dan least-privilege SQL `GRANT` (`0005_table_grants.sql`). Hanya `platform_settings` yang boleh dibaca publik (`anon`). `recovery_tokens` sepenuhnya server-only.
2. **Autentikasi & Otorisasi Admin:** Middleware melindungi `/admin/*` dan seluruh Route Handler `/api/admin/*` memverifikasi Supabase Auth **serta** keanggotaan eksplisit di `public.admin_profiles` melalui `requireAdminApiAuth()`.
3. **Auto Resume Tanpa Kode Manual:** Token acak 256-bit (`randomBytes(32)`) disimpan sebagai cookie `HttpOnly`, `SameSite=Lax`, `Secure` (di produksi); hanya hash SHA-256 yang tersimpan di `recovery_tokens` dan dibandingkan secara constant-time (`timingSafeEqual`).
4. **Hardening Baru pada Final Audit:**
   - Menambahkan proteksi **Same-Origin CSRF** (`src/lib/security/csrf.ts`) pada middleware untuk seluruh mutasi `/api/admin/*` dan `/api/public/*` (`POST/PUT/PATCH/DELETE`).
   - Menghapus output `devDetail` internal pada respons JSON `/api/admin/auth/login` serta memastikan header `Cache-Control: no-store, private`.
   - Memverifikasi rate limiting pada seluruh endpoint publik, login admin, dan export laporan.
   - Memverifikasi proteksi **Excel Formula Injection** pada seluruh sel teks sumber pengguna.

---

## 4. Identified Bugs & Fixes Implemented

Selama audit kode sumber mendalam ditemukan **5 bug nyata** (2 **P1 — High**, 3 **P2 — Medium**). Seluruhnya telah diperbaiki dan diverifikasi dengan regression test otomatis (detail lengkap di [BUG_REPORT.md](file:///d:/wepsikotest/docs/BUG_REPORT.md)):

| Bug ID | Severity | Ringkasan | Status |
|---|---|---|---|
| **BUG-001** | **P1 — High** | Persetujuan retake tidak membuka kembali `assessment_flows.status = 'completed'` sehingga Auto Resume menolak retake sebagai `locked_or_completed`. | **FIXED & VERIFIED** |
| **BUG-002** | **P1 — High** | Flow duplikat berstatus `rejected` tampil sebagai `not_started` di daftar peserta/laporan, penghitungan jawaban DISC parsial ikut dihitung terjawab, dan filter tanggal `/admin/reports` terpotong 50 baris sebelum filter. | **FIXED & VERIFIED** |
| **BUG-003** | **P2 — Medium** | Belum ada validasi Same-Origin (`Origin` / `Sec-Fetch-Site`) tambahan di middleware untuk mutasi API berbasis cookie. | **FIXED & VERIFIED** |
| **BUG-004** | **P2 — Medium** | Endpoint login admin masih menyertakan detail error internal `devDetail` saat non-prod dan belum menambahkan `Cache-Control: no-store, private`. | **FIXED & VERIFIED** |
| **BUG-005** | **P2 — Medium** | Kontainer tabel DISC (`disc-question-card.tsx`) menggunakan `overflow-hidden` yang berpotensi memotong teks panjang pada layar 375px. | **FIXED & VERIFIED** |

---

## 5. Remaining Risks & Blockers

1. **Lingkungan Uji Database Terisolasi Belum Tersedia:** Database Supabase yang terhubung adalah instance `PRODUCTION`, sehingga uji tulis end-to-end (registrasi, autosave, timer habis, duplikat/retake live) tidak dijalankan terhadap database tersebut.
2. **Migrasi `0006` & `0007` Belum Diterapkan di Database Target:** Harus dijalankan oleh administrator melalui Supabase SQL Editor sebelum staging/UAT live.
3. **Offline Timer Expiration Scheduler Belum Terpasang/Teruji Live:** Endpoint `/api/internal/finalize-expired` dan RPC `finalize_expired_attempts()` sudah siap, namun jadwal cron (`CRON_SECRET` atau `pg_cron`) belum aktif di target hosting.
4. **Verifikasi Visual Browser (375/768/1440px) & Render Visual PDF:** Belum dapat diautomasi karena Playwright/Chrome DevTools remote debugging dan renderer gambar PDF (`pdftoppm`) tidak tersedia di mesin lokal ini.
5. **Rate Limiter In-Memory:** Cocok untuk deployment single-instance Node.js; untuk multi-instance serverless perlu store terdistribusi.

---

## 6. Final Recommendation

Secara kualitas kode, arsitektur, keamanan aplikasi, serta pengujian otomatis lokal (`typecheck`, `lint`, `build`, `npm test`), **0 bug P0/P1/P2 tersisa**. Namun sesuai kriteria penerimaan UAT yang ketat (Section 24 & 26), status akhir ditetapkan sebagai **BLOCKED** hingga tim/pemilik proyek menyelesaikan 4 langkah verifikasi pada environment staging terisolasi:

1. Sediakan project/branch Supabase khusus **Staging** dan jalankan migrasi `0001` s.d. `0007`.
2. Jalankan pemeriksaan **Supabase Security Advisor** serta konfirmasi paket **Backups** & **Auth Redirect URLs**.
3. Aktifkan dan uji cron `POST /api/internal/finalize-expired` dengan `CRON_SECRET`.
4. Lakukan uji visual manual (375px, 768px, 1440px) serta buka/cetak file `.xlsx` & `.pdf` hasil export live.
