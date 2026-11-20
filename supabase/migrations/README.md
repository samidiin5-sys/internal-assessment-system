# Supabase Migrations & Local Verification

Direktori ini berisi seluruh migrasi SQL PostgreSQL untuk **Internal Psychotest Assessment Platform** (Fase 3).

> **Status saat ini:** Proyek Supabase live **belum dibuat/terhubung**. File migrasi di bawah ini baru dibuat secara lokal dan **belum diterapkan** ke database Supabase mana pun.

## Daftar Migrasi

1. `20261120000001_initial_schema.sql` — 15 tabel ternormalisasi, PK/FK/Unique/Check constraints, indeks, trigger immutability versi & jawaban final, serta seed singleton `platform_settings`.
2. `20261120000002_rls_policies.sql` — Helper `is_registered_admin()`, aktivasi RLS deny-by-default pada seluruh 15 tabel, dan kebijakan akses admin vs publik.
3. `20261120000003_atomic_functions.sql` — Fungsi PostgreSQL atomik untuk publikasi versi, start timer server-side, finalisasi attempt, batch finalisasi attempt kedaluwarsa, dan otorisasi retake.
4. `20261120000004_storage_platform_logos.sql` — Bucket Storage `platform-logos` (maks 2 MiB, hanya PNG/JPEG/WEBP) dan kebijakan upload khusus admin.

## Cara Menjalankan Setelah Proyek Supabase Dibuat

1. Instal Supabase CLI (`npm install -g supabase` atau sesuai panduan resmi Supabase) dan login (`supabase login`).
2. Tautkan proyek Anda:
   ```bash
   supabase link --project-ref <PROJECT_REF>
   ```
3. Terapkan migrasi:
   ```bash
   supabase db push
   ```
4. Regenerasi tipe TypeScript dari schema live:
   ```bash
   supabase gen types typescript --linked > src/types/database.ts
   ```
5. Jalankan verifikasi constraints & RLS (opsional di staging/lokal) menggunakan `supabase/tests/schema_and_rls_test.sql` (seluruh test berjalan di dalam `BEGIN ... ROLLBACK` memakai data dummy).
6. Provisikan akun administrator pertama secara terkontrol di Supabase Auth Dashboard, lalu masukkan UUID user tersebut ke tabel `public.admin_profiles`.
