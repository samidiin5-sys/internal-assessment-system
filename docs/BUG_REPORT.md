# Bug Report — Final Audit & UAT

Dokumen ini mencatat seluruh cacat (bug) yang ditemukan melalui inspeksi kode sumber dan pengujian selama **Final Audit & UAT**, beserta akar masalah, perbaikan, dan hasil verifikasi regresinya.

---

## BUG-001 — Retake Authorization Meninggalkan `assessment_flows.status` Tetap `'completed'`

- **Severity:** **P1 — High**
- **Langkah Reproduksi:**
  1. Peserta menyelesaikan seluruh assessment pada flow → `assessment_flows.status` menjadi `'completed'` (`completed_at IS NOT NULL`).
  2. Admin menyetujui permintaan retake (`approval_requests` tipe `retake`).
  3. RPC `authorize_retake_attempt` membuat `attempt` baru (`attempt_number = 2, status = 'not_started'`), namun `assessment_flows.status` tetap `'completed'`.
  4. Saat peserta mengakses Auto Resume, `resolveServerAutoResume()` memeriksa `flow.status === "completed"` dan langsung menolak sesi sebagai `locked_or_completed`.
- **Root Cause:** `authorize_retake_attempt` di `20261120000003_atomic_functions.sql` dan `resolveApprovalRequest` di `src/lib/services/admin-participants.ts` belum membuka kembali status parent `assessment_flows` saat retake disetujui.
- **File Terdampak:**
  - `supabase/migrations/20261120000007_primary_attempt_selection.sql`
  - `src/lib/services/admin-participants.ts`
- **Perbaikan yang Diterapkan:**
  - Memperbarui fungsi `public.authorize_retake_attempt` pada migrasi `0007` untuk secara atomik mengubah `assessment_flows` dari `'completed'` kembali ke `'in_progress'` (`completed_at = NULL`), memenuhi constraint `chk_assessment_flows_completed_status`.
  - Menambahkan pembaruan fallback yang sama pada `resolveApprovalRequest` di `src/lib/services/admin-participants.ts` agar tetap aman bahkan sebelum migrasi `0007` diterapkan.
- **Hasil Verifikasi:** **PASS** (`tests/uat-suite.test.mjs` `UAT-SEC-03`, `typecheck`, `lint`, `build`).
- **Sisa Catatan:** Perlu eksekusi migrasi `0007` di Supabase SQL Editor untuk menegakkan atomisitas di level database.

---

## BUG-002 — Flow Duplikat Ditolak Tampil Sebagai `not_started`, Hitungan Jawaban DISC Parsial Tidak Konsisten, & Filter Tanggal Laporan Terpotong 50 Baris

- **Severity:** **P1 — High**
- **Langkah Reproduksi:**
  1. Admin menolak pendaftaran duplikat → `assessment_flows.status = 'rejected'`. Buka `/admin/participants` atau `/admin/reports` → baris tersebut muncul dengan badge **Belum Mulai** (`not_started`) dan ikut terhitung dalam metrik laporan.
  2. Peserta baru memilih `P` saja tanpa `K` pada 1 soal DISC → `/admin/participants` menghitung soal itu sebagai terjawab (`1/24`), berbeda dengan hasil export Excel/PDF (`0/24`).
  3. Jika terdapat > 50 baris peserta dan admin memfilter rentang tanggal lama di `/admin/reports`, `listParticipantsWithAttempts` memotong 50 baris terbaru dulu sebelum filter tanggal diterapkan.
- **Root Cause:** `listParticipantsWithAttempts` di `src/lib/services/admin-participants.ts` tidak menyaring `flow.status === "rejected"`, hanya menghitung jumlah baris mentah tabel `answers`, dan belum menerima filter `startDate`/`endDate` sebelum pagination.
- **File Terdampak:**
  - `src/lib/services/admin-participants.ts`
  - `src/lib/services/admin-reports.ts`
- **Perbaikan yang Diterapkan:**
  - Menyaring `flow.status === "rejected"` agar tidak tampil sebagai pengerjaan aktif/not_started (tetap tercatat auditable pada riwayat approval & halaman detail peserta).
  - Menyamakan logika `answeredCountByAttempt` dengan `report-dataset.ts` (DISC hanya dihitung jika `P` dan `K` terisi lengkap & berbeda; teks hanya dihitung jika tidak kosong).
  - Memindahkan filter `startDate` & `endDate` langsung ke query Supabase di `listParticipantsWithAttempts` sebelum pagination.
- **Hasil Verifikasi:** **PASS** (`tests/uat-suite.test.mjs` `UAT-SEC-03`, `typecheck`, `lint`, `build`).
- **Sisa Catatan:** Tidak ada.

---

## BUG-003 — Tidak Ada Pemeriksaan Same-Origin CSRF Eksplisit untuk Mutasi API Berbasis Cookie

- **Severity:** **P2 — Medium**
- **Langkah Reproduksi:**
  - Permintaan `POST`/`PUT`/`PATCH`/`DELETE` dari origin eksternal ke `/api/admin/*` atau `/api/public/*` sebelumnya hanya mengandalkan atribut cookie `SameSite=Lax` tanpa verifikasi header `Origin` / `Sec-Fetch-Site` di server.
- **Root Cause:** Middleware Next.js (`src/lib/supabase/middleware.ts`) belum memiliki guard CSRF Same-Origin untuk request mutasi.
- **File Terdampak:**
  - `src/lib/security/csrf.ts` *(baru)*
  - `src/lib/supabase/middleware.ts`
- **Perbaikan yang Diterapkan:**
  - Menambahkan fungsi `isCrossSiteApiMutation()` yang menolak request mutasi ke `/api/admin/*` dan `/api/public/*` apabila `Sec-Fetch-Site: cross-site` atau host `Origin` tidak cocok dengan host server (mengembalikan HTTP `403`), sambil tetap mengizinkan `/api/internal/*` (Bearer token).
- **Hasil Verifikasi:** **PASS** (`tests/uat-suite.test.mjs` `UAT-SEC-01`, `typecheck`, `lint`, `build`).
- **Sisa Catatan:** Tidak ada.

---

## BUG-004 — Respons Error Login Admin Menyertakan String Diagnostik Internal (`devDetail`) & Tanpa Header `Cache-Control: no-store`

- **Severity:** **P2 — Medium**
- **Langkah Reproduksi:**
  - Pada mode non-production, respons error login admin menyertakan `[dev: uid=..., err=...]` dalam JSON response body dan tidak menyertakan header `Cache-Control: no-store, private`.
- **Root Cause:** Sisa kode diagnostik dari debugging awal provisioning admin di Fase 3.
- **File Terdampak:**
  - `src/app/api/admin/auth/login/route.ts`
- **Perbaikan yang Diterapkan:**
  - Menghapus seluruh `devDetail` dari response JSON dan menambahkan header `Cache-Control: no-store, private` pada respons login (`401`, `403`, `200`).
- **Hasil Verifikasi:** **PASS** (`tests/uat-suite.test.mjs` `UAT-SEC-03`, `typecheck`, `lint`, `build`).
- **Sisa Catatan:** Tidak ada.

---

## BUG-005 — Potensi Horizontal Clipping Tabel DISC pada Layar Mobile Sempit (375px)

- **Severity:** **P2 — Medium**
- **Langkah Reproduksi:**
  - Kontainer tabel DISC (`No. | P | K | Gambaran Diri`) menggunakan `overflow-hidden`, sehingga bila admin memasukkan kata sangat panjang tanpa spasi, konten berisiko terpotong pada viewport 375px.
- **Root Cause:** Kelas Tailwind `overflow-hidden` pada pembungkus tabel di `src/components/participant/disc-question-card.tsx`.
- **File Terdampak:**
  - `src/components/participant/disc-question-card.tsx`
- **Perbaikan yang Diterapkan:**
  - Mengubah `overflow-hidden` menjadi `overflow-x-auto` agar tabel dapat digulir secara aman tanpa memotong teks atau menyebabkan overflow halaman.
- **Hasil Verifikasi:** **PASS** (`typecheck`, `lint`, `build`).
- **Sisa Catatan:** Perlu inspeksi visual langsung pada perangkat mobile 375px saat UAT staging.
