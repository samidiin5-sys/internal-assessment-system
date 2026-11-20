-- =============================================================================
-- Migration 0007: Primary Attempt Designation for Retake Reporting
-- =============================================================================
-- Minimal, backward-compatible schema enhancement for Phase 6:
-- 1. Adds `primary_attempt_id` to `public.flow_assessments` so administrators
--    can designate which attempt is the authoritative primary attempt when a
--    participant has retake history, WITHOUT mutating immutable completed rows
--    in `public.attempts`.
-- 2. Enforces referential integrity via trigger so `primary_attempt_id` can
--    only reference an attempt belonging to the same `flow_assessment_id`.
-- 3. Updates `public.authorize_retake_attempt`? Not required — original attempts
--    remain untouched and admin explicitly selects pArimary attempt when needed
--    (defaulting to latest completed attempt in reporting when NULL).
-- =============================================================================

ALTER TABLE public.flow_assessments
  ADD COLUMN IF NOT EXISTS primary_attempt_id UUID NULL
  REFERENCES public.attempts (id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_flow_assessments_primary_attempt
  ON public.flow_assessments (primary_attempt_id)
  WHERE primary_attempt_id IS NOT NULL;

CREATE OR REPLACE FUNCTION public.validate_primary_attempt_ownership()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_attempt_fa_id UUID;
BEGIN
  IF NEW.primary_attempt_id IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT flow_assessment_id INTO v_attempt_fa_id
  FROM public.attempts
  WHERE id = NEW.primary_attempt_id;

  IF v_attempt_fa_id IS NULL OR v_attempt_fa_id <> NEW.id THEN
    RAISE EXCEPTION 'Primary attempt (%) must belong to flow_assessment (%)',
      NEW.primary_attempt_id, NEW.id;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_flow_assessments_primary_attempt ON public.flow_assessments;

CREATE TRIGGER trg_flow_assessments_primary_attempt
  BEFORE INSERT OR UPDATE OF primary_attempt_id ON public.flow_assessments
  FOR EACH ROW
  EXECUTE FUNCTION public.validate_primary_attempt_ownership();
