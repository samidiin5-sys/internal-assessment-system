# Panduan Operasional, Backup, Keamanan & Kesiapan Produksi

Dokumen ini menjadi panduan operasional bagi administrator dan tim teknis untuk **Platform Psikotes Internal Perusahaan** (Next.js App Router + TypeScript + Supabase PostgreSQL/Auth/Storage).

---

## 1. Environment Variables Wajib

Konfigurasikan variabel berikut pada environment target (misalnya platform hosting Node.js/Next.js) tanpa pernah meng-commit nilai rahasia ke Git:

| Variabel | Sifat | Kegunaan |
|---|---|---|
| `NEXT_PUBLIC_APP_NAME` | Publik | Nama default platform sebelum dimuat dari `platform_settings` |
| `APP_TIMEZONE` | Server | Wajib `Asia/Jakarta` (menetapkan tanggal tes resmi server) |
| `NEXT_PUBLIC_SUPABASE_URL` | Publik | Root URL project Supabase (`https://<ref>.supabase.co`, tanpa `/rest/v1/`) |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Publik | Supabase Publishable / Anon key |
| `SUPABASE_SECRET_KEY` | **RAHASIA (Server-Only)** | Supabase Secret / Service Role key — **jangan pernah** pakai prefix `NEXT_PUBLIC_` |
| `CRON_SECRET` | **RAHASIA (Server-Only)** | Token minimal 16 karakter acak untuk melindungi endpoint `POST /api/internal/finalize-expired` |

> **Catatan keamanan:** Pastikan HTTPS aktif di produksi agar cookie `HttpOnly` Auto Resume (`psychotest_recovery`) otomatis menggunakan atribut `Secure` (`NODE_ENV=production`).

---

## 2. Urutan Migrasi Database Supabase

Jalankan seluruh file migrasi di `supabase/migrations/` secara berurutan melalui **Supabase SQL Editor** atau **Supabase CLI**:

1. `20261120000001_initial_schema.sql` — 15 tabel inti, constraints, triggers immutability versi & jawaban.
2. `20261120000002_rls_policies.sql` — Row Level Security (deny-by-default) pada seluruh 15 tabel.
3. `20261120000003_atomic_functions.sql` — RPC atomik publish, timer server, finalisasi, retake.
4. `20261120000004_storage_platform_logos.sql` — Bucket `platform-logos` & policy storage.
5. `20261120000005_table_grants.sql` — Least-privilege SQL `GRANT` untuk `anon`, `authenticated`, `service_role`.
6. `20261120000006_engine_integrity_and_cron.sql` — Idempotency registrasi, revisi autosave, penghitungan finalisasi & sinkronisasi selesai flow.
7. `20261120000007_primary_attempt_selection.sql` — Penunjukan attempt utama (`flow_assessments.primary_attempt_id`) untuk riwayat retake.

---

## 3. Pengelolaan Akun Administrator

Pendaftaran publik admin **dinonaktifkan**. Untuk menambah administrator baru:

1. Di **Supabase Dashboard → Authentication → Providers → Email**, pastikan **Allow new users to sign up** tetap **OFF**.
2. Buka **Authentication → Users → Add user → Create new user**, masukkan email & password kuat, lalu centang **Auto Confirm User**.
3. Salin `UID` user tersebut, lalu jalankan di **Supabase SQL Editor**:
   ```sql
   INSERT INTO public.admin_profiles (id, name)
   VALUES ('<USER_UID>', '<Nama Administrator>')
   ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name;
   ```
4. Untuk mencabut akses administrator: hapus baris dari `public.admin_profiles` dan nonaktifkan/hapus akun di **Authentication → Users**.

---

## 4. Backup & Restore Database

> **Penting:** Ketersediaan backup otomatis harian (Daily Backups / PITR) bergantung pada paket langganan Supabase yang digunakan (**Pro / Team / Enterprise** memiliki backup otomatis terjadwal; paket **Free** tidak menyertakan backup otomatis terjadwal di dashboard). **Jangan mengasumsikan backup otomatis aktif sebelum memeriksa halaman Project Settings → Database → Backups di dashboard Supabase.**

### A. Backup Manual (Wajib jika memakai paket Free, atau sebelum perubahan besar)
Gunakan `pg_dump` melalui connection string PostgreSQL langsung dari Supabase Dashboard (**Project Settings → Database → Connection string**):
```bash
pg_dump --format=custom --no-owner --no-acl "<POSTGRES_CONNECTION_STRING>" -f backup-psikotes-$(date +%Y%m%d).dump
```
Simpan file backup di penyimpanan internal perusahaan yang terenkripsi dan terbatas aksesnya.

### B. Restore Database
- **Jika menggunakan Supabase Pro+ Backups:** Gunakan fitur **Restore** pada halaman **Database → Backups** di Supabase Dashboard (uji dulu pada staging/branch jika tersedia).
- **Jika menggunakan file `pg_dump`:**
  ```bash
  pg_restore --clean --if-exists --no-owner --no-acl -d "<POSTGRES_CONNECTION_STRING>" backup-psikotes-YYYYMMDD.dump
  ```
- Selalu verifikasi tabel `admin_profiles`, `assessments`, `assessment_versions`, `participants`, `attempts`, dan `answers` setelah restore.

---

## 5. Scheduler Finalisasi Timer Offline

Saat peserta menutup browser dan timer habis, server sudah otomatis memfinalisasi ketika peserta/admin membuka kembali sesi. Namun agar attempt yang ditinggalkan tetap otomatis tertutup tepat waktu di background:

- Jadwalkan pemanggilan tiap 1–5 menit ke endpoint:
  - **Method:** `POST`
  - **URL:** `https://<domain-anda>/api/internal/finalize-expired`
  - **Header:** `Authorization: Bearer <CRON_SECRET>`
- Alternatif langsung di PostgreSQL (jika ekstensi `pg_cron` aktif di Supabase):
  ```sql
  SELECT cron.schedule(
    'finalize-expired-psychotest-attempts',
    '*/2 * * * *',
    $$SELECT public.finalize_expired_attempts();$$
  );
  ```

---

## 6. Monitoring Aktivitas, Keamanan & Error Aplikasi

1. **Aktivitas Admin & Export:** Pantau tabel `public.audit_logs` (mencatat publish versi, perubahan pengaturan, keputusan duplikat/retake, pemilihan attempt utama, dan setiap unduhan laporan Excel/PDF).
2. **Supabase Security Advisor:** Periksa berkala menu **Database → Advisors → Security Advisor** di Supabase Dashboard untuk memastikan seluruh tabel berstatus RLS aktif dan tidak ada peringatan kritis.
3. **Log Error Aplikasi:** Pantau stdout/stderr server Next.js (platform hosting log). Aplikasi sengaja tidak pernah mencatat token pemulihan mentah, password, secret key, maupun isi jawaban peserta di log server.
4. **Supabase Auth Redirect URLs:** Di **Authentication → URL Configuration**, atur **Site URL** ke domain HTTPS produksi resmi perusahaan dan batasi **Redirect URLs** hanya ke domain resmi tersebut.

---

## 7. Panduan Umum Menjalankan Aplikasi di Environment Target

1. Pastikan seluruh migrasi `0001–0007` telah dijalankan di Supabase target.
2. Atur seluruh environment variables wajib (Bagian 1) di server/platform hosting.
3. Jalankan build produksi:
   ```bash
   npm install
   npm run typecheck
   npm run lint
   npm run build
   ```
4. Jalankan server produksi (Node.js runtime, port default `3000` di belakang reverse proxy HTTPS seperti Nginx/Caddy atau platform managed Next.js):
   ```bash
   npm run start
   ```
5. Lakukan uji asap (smoke test) di staging sebelum dibuka ke peserta:
   - Login `/admin/login` dengan akun admin resmi.
   - Uji akses non-admin ke `/api/admin/reports/export` → harus ditolak (`401`).
   - Uji pendaftaran peserta, autosave, Auto Resume, timer, submit, dan penguncian jawaban.
   - Uji **Export Cepat** & **Export Kustom** (Excel & PDF) serta **Download PDF Hasil Peserta**.
