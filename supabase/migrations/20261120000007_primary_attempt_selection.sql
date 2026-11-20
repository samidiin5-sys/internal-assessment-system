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

-- -----------------------------------------------------------------------------
-- 4. Upgrade authorize_retake_attempt: reopen completed parent assessment_flow
--    so authorized retakes can be resumed and completed without remaining locked
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.authorize_retake_attempt(
  p_approval_request_id UUID,
  p_admin_id UUID,
  p_reason TEXT DEFAULT ''
)
RETURNS public.attempts
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_request public.approval_requests;
  v_prev_attempt public.attempts;
  v_flow_id UUID;
  v_next_number INTEGER;
  v_new_attempt public.attempts;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.admin_profiles WHERE id = p_admin_id) THEN
    RAISE EXCEPTION 'Unauthorized administrator';
  END IF;

  SELECT * INTO v_request
  FROM public.approval_requests
  WHERE id = p_approval_request_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Approval request (%) not found', p_approval_request_id;
  END IF;

  IF v_request.request_type <> 'retake' OR v_request.status <> 'pending' THEN
    RAISE EXCEPTION 'Approval request (%) is not a pending retake request', p_approval_request_id;
  END IF;

  SELECT * INTO v_prev_attempt
  FROM public.attempts
  WHERE id = v_request.related_attempt_id
  FOR UPDATE;

  IF NOT FOUND OR v_prev_attempt.status <> 'completed' THEN
    RAISE EXCEPTION 'Retake can only be authorized for a completed prior attempt';
  END IF;

  SELECT fa.flow_id INTO v_flow_id
  FROM public.flow_assessments fa
  WHERE fa.id = v_prev_attempt.flow_assessment_id;

  SELECT COALESCE(MAX(attempt_number), 0) + 1
  INTO v_next_number
  FROM public.attempts
  WHERE flow_assessment_id = v_prev_attempt.flow_assessment_id;

  UPDATE public.approval_requests
  SET status = 'approved',
      reason = CASE WHEN length(trim(p_reason)) > 0 THEN p_reason ELSE reason END,
      reviewed_by = p_admin_id,
      reviewed_at = now()
  WHERE id = p_approval_request_id;

  INSERT INTO public.attempts (flow_assessment_id, status, attempt_number)
  VALUES (v_prev_attempt.flow_assessment_id, 'not_started', v_next_number)
  RETURNING * INTO v_new_attempt;

  -- Reopen parent flow cleanly so the new retake attempt can be executed
  IF v_flow_id IS NOT NULL THEN
    UPDATE public.assessment_flows
    SET status = 'in_progress',
        completed_at = NULL
    WHERE id = v_flow_id
      AND status = 'completed';
  END IF;

  INSERT INTO public.audit_logs (admin_id, action, entity_type, entity_id, metadata)
  VALUES (
    p_admin_id,
    'retake.authorized',
    'attempt',
    v_new_attempt.id,
    jsonb_build_object(
      'approval_request_id', p_approval_request_id,
      'previous_attempt_id', v_prev_attempt.id,
      'attempt_number', v_next_number
    )
  );

  RETURN v_new_attempt;
END;
$$;

REVOKE ALL ON FUNCTION public.authorize_retake_attempt(UUID, UUID, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.authorize_retake_attempt(UUID, UUID, TEXT) TO service_role;
