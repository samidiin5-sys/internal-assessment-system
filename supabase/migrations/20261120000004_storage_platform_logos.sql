-- =============================================================================
-- Migration 0004: Supabase Storage Bucket & Policies for Platform Logos
-- =============================================================================
-- Requirements:
-- - Dedicated bucket for company/platform logos only (no general file manager).
-- - Strict MIME type whitelist (PNG, JPEG, WEBP — SVG rejected to prevent XSS).
-- - Maximum file size: 2 MiB (2,097,152 bytes).
-- - Public read for displaying branding; strictly admin-only insert/update/delete.
-- =============================================================================

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'platform-logos',
  'platform-logos',
  true,
  2097152,
  ARRAY['image/png', 'image/jpeg', 'image/webp']
)
ON CONFLICT (id) DO UPDATE
SET public = EXCLUDED.public,
    file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

CREATE POLICY "Public can view platform logos"
  ON storage.objects
  FOR SELECT
  TO anon, authenticated
  USING (bucket_id = 'platform-logos');

CREATE POLICY "Admins can upload platform logos"
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'platform-logos'
    AND public.is_registered_admin()
    AND (storage.foldername(name))[1] = 'logos'
  );

CREATE POLICY "Admins can update platform logos"
  ON storage.objects
  FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'platform-logos'
    AND public.is_registered_admin()
    AND (storage.foldername(name))[1] = 'logos'
  )
  WITH CHECK (
    bucket_id = 'platform-logos'
    AND public.is_registered_admin()
    AND (storage.foldername(name))[1] = 'logos'
  );

CREATE POLICY "Admins can delete platform logos"
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'platform-logos'
    AND public.is_registered_admin()
    AND (storage.foldername(name))[1] = 'logos'
  );
