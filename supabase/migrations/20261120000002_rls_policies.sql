-- =============================================================================
-- Migration 0002: Row Level Security (RLS) Policies — Deny-by-Default
-- =============================================================================
-- Security model:
-- 1. All exposed public tables have RLS enabled.
-- 2. Only explicitly provisioned users present in public.admin_profiles are
--    recognized as administrators.
-- 3. Unauthenticated (anon) and non-admin authenticated users have NO direct
--    SELECT/INSERT/UPDATE/DELETE access to participant, attempt, answer,
--    recovery_token, approval, notification, or audit tables.
-- 4. Only platform_settings (brand name & logo path) is publicly readable.
-- 5. Participant endpoints must operate through validated server-side handlers
--    using recovery token verification and atomic database operations.
-- =============================================================================

CREATE OR REPLACE FUNCTION public.is_registered_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT auth.uid() IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM public.admin_profiles ap
      WHERE ap.id = auth.uid()
    );
$$;

REVOKE ALL ON FUNCTION public.is_registered_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_registered_admin() TO authenticated;

-- -----------------------------------------------------------------------------
-- Enable RLS on all 15 application tables
-- -----------------------------------------------------------------------------

ALTER TABLE public.admin_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assessments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assessment_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.question_options ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.participants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assessment_flows ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.flow_assessments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.answers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.recovery_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.approval_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- Revoke broad default privileges from anon/authenticated where not needed
REVOKE ALL ON public.recovery_tokens FROM anon, authenticated;

-- -----------------------------------------------------------------------------
-- 1. admin_profiles
-- -----------------------------------------------------------------------------

CREATE POLICY "Admins can view admin profiles"
  ON public.admin_profiles
  FOR SELECT
  TO authenticated
  USING (public.is_registered_admin());

CREATE POLICY "Admins can update own profile name"
  ON public.admin_profiles
  FOR UPDATE
  TO authenticated
  USING (id = auth.uid() AND public.is_registered_admin())
  WITH CHECK (id = auth.uid() AND public.is_registered_admin());

-- -----------------------------------------------------------------------------
-- 2. platform_settings (Public branding read; Admin-only update)
-- -----------------------------------------------------------------------------

CREATE POLICY "Public can read platform branding"
  ON public.platform_settings
  FOR SELECT
  TO anon, authenticated
  USING (id = 1);

CREATE POLICY "Admins can update platform branding"
  ON public.platform_settings
  FOR UPDATE
  TO authenticated
  USING (id = 1 AND public.is_registered_admin())
  WITH CHECK (id = 1 AND public.is_registered_admin());

-- -----------------------------------------------------------------------------
-- 3-6. assessments, assessment_versions, questions, question_options (Admin only)
-- -----------------------------------------------------------------------------

CREATE POLICY "Admins can manage assessments"
  ON public.assessments
  FOR ALL
  TO authenticated
  USING (public.is_registered_admin())
  WITH CHECK (public.is_registered_admin());

CREATE POLICY "Admins can manage assessment versions"
  ON public.assessment_versions
  FOR ALL
  TO authenticated
  USING (public.is_registered_admin())
  WITH CHECK (public.is_registered_admin());

CREATE POLICY "Admins can manage questions"
  ON public.questions
  FOR ALL
  TO authenticated
  USING (public.is_registered_admin())
  WITH CHECK (public.is_registered_admin());

CREATE POLICY "Admins can manage question options"
  ON public.question_options
  FOR ALL
  TO authenticated
  USING (public.is_registered_admin())
  WITH CHECK (public.is_registered_admin());

-- -----------------------------------------------------------------------------
-- 7-11. participants, assessment_flows, flow_assessments, attempts, answers
--       (Strictly denied to anon/non-admin; read-only direct access for admins;
--        all participant writes go through validated server endpoints)
-- -----------------------------------------------------------------------------

CREATE POLICY "Admins can view participants"
  ON public.participants
  FOR SELECT
  TO authenticated
  USING (public.is_registered_admin());

CREATE POLICY "Admins can view assessment flows"
  ON public.assessment_flows
  FOR SELECT
  TO authenticated
  USING (public.is_registered_admin());

CREATE POLICY "Admins can view flow assessments"
  ON public.flow_assessments
  FOR SELECT
  TO authenticated
  USING (public.is_registered_admin());

CREATE POLICY "Admins can view attempts"
  ON public.attempts
  FOR SELECT
  TO authenticated
  USING (public.is_registered_admin());

CREATE POLICY "Admins can view raw answers"
  ON public.answers
  FOR SELECT
  TO authenticated
  USING (public.is_registered_admin());

-- -----------------------------------------------------------------------------
-- 12. recovery_tokens (Server-only; zero client policies for anon/authenticated)
-- -----------------------------------------------------------------------------
-- Intentionally no policies for anon or authenticated roles.

-- -----------------------------------------------------------------------------
-- 13. approval_requests (Admin read & review)
-- -----------------------------------------------------------------------------

CREATE POLICY "Admins can view approval requests"
  ON public.approval_requests
  FOR SELECT
  TO authenticated
  USING (public.is_registered_admin());

CREATE POLICY "Admins can update approval requests"
  ON public.approval_requests
  FOR UPDATE
  TO authenticated
  USING (public.is_registered_admin())
  WITH CHECK (public.is_registered_admin());

-- -----------------------------------------------------------------------------
-- 14. admin_notifications (Scoped strictly to each admin's own inbox)
-- -----------------------------------------------------------------------------

CREATE POLICY "Admins can view own notifications"
  ON public.admin_notifications
  FOR SELECT
  TO authenticated
  USING (admin_id = auth.uid() AND public.is_registered_admin());

CREATE POLICY "Admins can mark own notifications read"
  ON public.admin_notifications
  FOR UPDATE
  TO authenticated
  USING (admin_id = auth.uid() AND public.is_registered_admin())
  WITH CHECK (admin_id = auth.uid() AND public.is_registered_admin());

-- -----------------------------------------------------------------------------
-- 15. audit_logs (Admin read & append-only insert; no update/delete)
-- -----------------------------------------------------------------------------

CREATE POLICY "Admins can view audit logs"
  ON public.audit_logs
  FOR SELECT
  TO authenticated
  USING (public.is_registered_admin());

CREATE POLICY "Admins can append audit logs"
  ON public.audit_logs
  FOR INSERT
  TO authenticated
  WITH CHECK (
    public.is_registered_admin()
    AND (admin_id IS NULL OR admin_id = auth.uid())
  );
