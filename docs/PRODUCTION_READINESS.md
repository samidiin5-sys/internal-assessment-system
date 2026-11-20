# Production Readiness Checklist — Internal Psychotest Assessment Platform

**Tanggal Evaluasi:** 20 November 2026  
**Build Terverifikasi:** Next.js `15.5.29` (`npm run build` — 44 routes, First Load JS shared `103 kB`)  
**Panduan Operasional Lengkap:** [PRODUCTION_READINESS_AND_OPERATIONS.md](file:///d:/wepsikotest/docs/PRODUCTION_READINESS_AND_OPERATIONS.md)

---

## 1. Environment Requirements

| Variabel | Wajib | Status Kode | Keterangan |
|---|---|---|---|
| `NEXT_PUBLIC_APP_NAME` | Ya | Siap | Nama default platform |
| `APP_TIMEZONE` | Ya | Siap | Wajib `Asia/Jakarta` |
| `NEXT_PUBLIC_SUPABASE_URL` | Ya | Siap | Root URL (`https://<ref>.supabase.co`, tanpa `/rest/v1/`) |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Ya | Siap | Publishable / Anon key Supabase |
| `SUPABASE_SECRET_KEY` | Ya | Server-only | Rahasia; jangan pernah diberi prefix `NEXT_PUBLIC_` |
| `CRON_SECRET` | Ya (Staging/Prod) | Server-only | Minimal 16 karakter acak untuk `POST /api/internal/finalize-expired` |

---

## 2. Supabase Configuration Checklist

- [x] Migrasi `0001`–`0005` telah diterapkan pada project Supabase saat ini.
- [ ] **WAJIB SEBELUM STAGING:** Jalankan migrasi [20261120000006_engine_integrity_and_cron.sql](file:///d:/wepsikotest/supabase/migrations/20261120000006_engine_integrity_and_cron.sql).
- [ ] **WAJIB SEBELUM STAGING:** Jalankan migrasi [20261120000007_primary_attempt_selection.sql](file:///d:/wepsikotest/supabase/migrations/20261120000007_primary_attempt_selection.sql).
- [ ] Pastikan **Email Provider** aktif dan **Allow new users to sign up** tetap **OFF**.
- [ ] Atur **Site URL** dan **Redirect URLs** di Supabase Auth ke domain HTTPS resmi staging/produksi.
- [ ] Jalankan **Supabase Database → Advisors → Security Advisor** dan pastikan 0 peringatan kritis.
- [ ] Verifikasi bucket Storage `platform-logos` aktif dan policy hanya mengizinkan admin menulis.

---

## 3. Security Checklist

- [x] RLS aktif (deny-by-default) pada seluruh 15 tabel aplikasi.
- [x] Least-privilege SQL `GRANT` diterapkan (`0005`).
- [x] Seluruh halaman `/admin/*` & API `/api/admin/*` terproteksi Auth + `admin_profiles` di server.
- [x] Same-Origin CSRF guard aktif pada middleware untuk mutasi `/api/admin/*` dan `/api/public/*`.
- [x] Rate limiting aktif pada seluruh endpoint publik, login admin, dan export laporan.
- [x] Cookie Auto Resume menggunakan `HttpOnly`, `SameSite=Lax`, dan `Secure` otomatis pada produksi (`NODE_ENV=production`).
- [x] Token pemulihan 256-bit acak hanya disimpan dalam bentuk hash SHA-256 dan diverifikasi dengan `timingSafeEqual`.
- [x] Proteksi Excel Formula Injection aktif pada seluruh sel teks input pengguna.
- [x] Header HTTP keamanan (`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`) dan `Cache-Control: no-store, private` aktif.
- [x] Tidak ada secret key atau `.env.local` yang ter-commit ke Git.

---

## 4. Backup Readiness

- **Status:** **BELUM TERVERIFIKASI DI DASHBOARD SUPABASE.**
- Backup otomatis terjadwal (Daily Backups / PITR) hanya tersedia pada paket **Supabase Pro ke atas**. Paket **Free** tidak menyediakan backup otomatis terjadwal.
- **Tindakan Wajib:** Periksa halaman **Project Settings → Database → Backups** di Supabase Dashboard. Jika memakai paket Free, terapkan jadwal backup manual `pg_dump` terenkripsi sebelum peluncuran (prosedur lengkap tersedia pada [PRODUCTION_READINESS_AND_OPERATIONS.md](file:///d:/wepsikotest/docs/PRODUCTION_READINESS_AND_OPERATIONS.md)).

---

## 5. Scheduler Verification (Offline Timer Expiration)

- **Kode:** Endpoint `POST /api/internal/finalize-expired` (dilindungi `Authorization: Bearer <CRON_SECRET>`) dan RPC `public.finalize_expired_attempts()` telah diimplementasikan.
- **Status Eksekusi Live:** **NOT TESTED** — belum terhubung ke cron scheduler hosting target maupun `pg_cron`.
- **Tindakan Wajib:** Pasang cron job tiap 1–5 menit pada staging, uji dengan attempt berdurasi 1 menit saat browser ditutup, lalu verifikasi status attempt berubah menjadi `completed` (`time_expired`) dan flow tersinkronisasi tanpa intervensi browser.

---

## 6. Build & Automated Test Status

| Pemeriksaan | Perintah | Status |
|---|---|---|
| TypeScript Strict Check | `npm run typecheck` | **PASS** |
| ESLint (`--max-warnings=0`) | `npm run lint` | **PASS** |
| Automated UAT Suite | `npm test` | **PASS (8/8)** |
| Production Build | `npm run build` | **PASS (44 routes)** |

---

## 7. Deployment Prerequisites (Menuju Staging → Produksi)

1. Siapkan database Supabase terisolasi untuk **Staging** (jangan menguji tulis dengan data dummy di DB `PRODUCTION`).
2. Terapkan seluruh 7 migrasi (`0001`–`0007`) secara berurutan.
3. Konfigurasikan seluruh 6 environment variables wajib pada hosting HTTPS.
4. Aktifkan dan verifikasi cron finalisasi timer offline.
5. Lakukan uji terima pengguna (UAT manual) pada desktop (1440px), tablet (768px), dan mobile (375px), termasuk membuka file `.xlsx` di Microsoft Excel dan mencetak file `.pdf` untuk memastikan tampilan cetak sempurna.
6. Dapatkan persetujuan eksplisit sebelum mempromosikan ke produksi.

---

## 8. Known Limitations

1. **Format Logo pada PDF:** `PDFKit` hanya menyematkan logo format **PNG** dan **JPEG** secara native. Logo berformat **WEBP** tetap tampil di website, sementara PDF otomatis memakai header teks bersih tanpa error.
2. **Rate Limiter In-Memory:** Efektif untuk deployment single-instance Node.js; untuk skala multi-instance serverless perlu backend Redis/Upstash.
3. **Batas Volume Export per Unduhan:** Maksimal `2.500` baris attempt untuk Excel, `800` baris untuk PDF rekap ringkas, dan `120` attempt untuk PDF detail lengkap guna menjaga stabilitas memori server (gunakan filter tanggal/assessment untuk memecah periode besar).
