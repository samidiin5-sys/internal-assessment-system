-- =============================================================================
-- Migration 0005: Explicit Least-Privilege PostgreSQL Table Grants
-- =============================================================================
-- Ensures explicit SQL-level GRANT privileges align with our deny-by-default
-- RLS policies from Migration 0002 (required on Supabase instances where
-- tables created manually in SQL Editor do not inherit default grants).
-- =============================================================================

GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;

-- 1. Server-only privileged role (service_role / SUPABASE_SECRET_KEY)
GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO service_role;

-- 2. Public unauthenticated role (anon): ONLY platform branding is readable
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;
GRANT SELECT ON public.platform_settings TO anon;

-- 3. Authenticated role (still strictly gated by is_registered_admin() RLS)
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM authenticated;

GRANT SELECT, UPDATE ON public.admin_profiles TO authenticated;
GRANT SELECT, UPDATE ON public.platform_settings TO authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.assessments TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.assessment_versions TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.questions TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.question_options TO authenticated;

GRANT SELECT ON public.participants TO authenticated;
GRANT SELECT ON public.assessment_flows TO authenticated;
GRANT SELECT ON public.flow_assessments TO authenticated;
GRANT SELECT ON public.attempts TO authenticated;
GRANT SELECT ON public.answers TO authenticated;

GRANT SELECT, UPDATE ON public.approval_requests TO authenticated;
GRANT SELECT, UPDATE ON public.admin_notifications TO authenticated;
GRANT SELECT, INSERT ON public.audit_logs TO authenticated;

-- recovery_tokens remains strictly server-only
REVOKE ALL ON public.recovery_tokens FROM anon, authenticated;
