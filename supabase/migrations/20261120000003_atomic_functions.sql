-- =============================================================================
-- Migration 0003: Atomic Database Operations & Server-Side Timer Foundation
-- =============================================================================
-- Provides transactional database functions for sensitive state transitions:
-- 1. publish_assessment_version: validates draft questions & archives prior version
-- 2. start_attempt_server_timer: calculates server-authoritative deadline_at
-- 3. finalize_attempt: atomically locks an attempt (submitted or time_expired)
-- 4. finalize_expired_attempts: batch finalizer for expired attempts (to be
--    invoked by server checks and/or scheduled background job in backend phase)
-- 5. authorize_retake_attempt: atomically approves retake & creates next attempt
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Publish Assessment Version (Atomic)
-- -----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.publish_assessment_version(
  p_version_id UUID,
  p_admin_id UUID
)
RETURNS public.assessment_versions
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_version public.assessment_versions;
  v_question_count INTEGER;
  v_invalid_disc_count INTEGER;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.admin_profiles WHERE id = p_admin_id) THEN
    RAISE EXCEPTION 'Unauthorized administrator';
  END IF;

  SELECT * INTO v_version
  FROM public.assessment_versions
  WHERE id = p_version_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Assessment version (%) not found', p_version_id;
  END IF;

  IF v_version.status <> 'draft' THEN
    RAISE EXCEPTION 'Only draft assessment versions can be published';
  END IF;

  SELECT count(*) INTO v_question_count
  FROM public.questions
  WHERE assessment_version_id = p_version_id;

  IF v_question_count = 0 THEN
    RAISE EXCEPTION 'Cannot publish an assessment version with zero questions';
  END IF;

  -- Every DISC question must have exactly 4 statement options.
  SELECT count(*) INTO v_invalid_disc_count
  FROM public.questions q
  WHERE q.assessment_version_id = p_version_id
    AND q.question_type = 'disc_pk'
    AND (
      SELECT count(*)
      FROM public.question_options qo
      WHERE qo.question_id = q.id
    ) <> 4;

  IF v_invalid_disc_count > 0 THEN
    RAISE EXCEPTION 'Every DISC question must have exactly 4 statement options before publishing';
  END IF;

  -- Archive currently published version for the same assessment, if any.
  UPDATE public.assessment_versions
  SET status = 'archived'
  WHERE assessment_id = v_version.assessment_id
    AND status = 'published';

  UPDATE public.assessment_versions
  SET status = 'published',
      published_at = now()
  WHERE id = p_version_id
  RETURNING * INTO v_version;

  INSERT INTO public.audit_logs (admin_id, action, entity_type, entity_id, metadata)
  VALUES (
    p_admin_id,
    'assessment_version.published',
    'assessment_version',
    v_version.id,
    jsonb_build_object(
      'assessment_id', v_version.assessment_id,
      'version_number', v_version.version_number,
      'question_count', v_question_count
    )
  );

  RETURN v_version;
END;
$$;

-- -----------------------------------------------------------------------------
-- 2. Start Attempt & Calculate Server-Side Deadline (Atomic)
-- -----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.start_attempt_server_timer(
  p_attempt_id UUID
)
RETURNS public.attempts
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_attempt public.attempts;
  v_timer_enabled BOOLEAN;
  v_duration_minutes INTEGER;
  v_now TIMESTAMPTZ := now();
  v_deadline TIMESTAMPTZ := NULL;
BEGIN
  SELECT * INTO v_attempt
  FROM public.attempts
  WHERE id = p_attempt_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Attempt (%) not found', p_attempt_id;
  END IF;

  -- Idempotent: if already started, preserve original started_at and deadline_at.
  IF v_attempt.status = 'in_progress' THEN
    RETURN v_attempt;
  END IF;

  IF v_attempt.status = 'completed' THEN
    RAISE EXCEPTION 'Attempt (%) is already completed and locked', p_attempt_id;
  END IF;

  SELECT a.timer_enabled, a.duration_minutes
  INTO v_timer_enabled, v_duration_minutes
  FROM public.flow_assessments fa
  JOIN public.assessment_versions av ON av.id = fa.assessment_version_id
  JOIN public.assessments a ON a.id = av.assessment_id
  WHERE fa.id = v_attempt.flow_assessment_id;

  IF v_timer_enabled AND v_duration_minutes IS NOT NULL AND v_duration_minutes > 0 THEN
    v_deadline := v_now + make_interval(mins => v_duration_minutes);
  END IF;

  UPDATE public.attempts
  SET status = 'in_progress',
      started_at = v_now,
      deadline_at = v_deadline
  WHERE id = p_attempt_id
  RETURNING * INTO v_attempt;

  -- Ensure parent flow started_at is recorded once.
  UPDATE public.assessment_flows af
  SET started_at = COALESCE(af.started_at, v_now)
  FROM public.flow_assessments fa
  WHERE fa.id = v_attempt.flow_assessment_id
    AND af.id = fa.flow_id;

  RETURN v_attempt;
END;
$$;

-- -----------------------------------------------------------------------------
-- 3. Finalize Attempt (Atomic — Submitted or Time Expired)
-- -----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.finalize_attempt(
  p_attempt_id UUID,
  p_reason TEXT
)
RETURNS public.attempts
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_attempt public.attempts;
  v_effective_reason TEXT := p_reason;
  v_now TIMESTAMPTZ := now();
BEGIN
  IF p_reason NOT IN ('submitted', 'time_expired') THEN
    RAISE EXCEPTION 'Invalid completion_reason: %', p_reason;
  END IF;

  SELECT * INTO v_attempt
  FROM public.attempts
  WHERE id = p_attempt_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Attempt (%) not found', p_attempt_id;
  END IF;

  IF v_attempt.status = 'completed' THEN
    RETURN v_attempt;
  END IF;

  IF v_attempt.status <> 'in_progress' THEN
    RAISE EXCEPTION 'Cannot finalize attempt (%) from status %', p_attempt_id, v_attempt.status;
  END IF;

  -- Server-authoritative expiration override: if past deadline, record time_expired.
  IF v_attempt.deadline_at IS NOT NULL AND v_now >= v_attempt.deadline_at THEN
    v_effective_reason := 'time_expired';
  END IF;

  UPDATE public.attempts
  SET status = 'completed',
      completed_at = v_now,
      completion_reason = v_effective_reason
  WHERE id = p_attempt_id
  RETURNING * INTO v_attempt;

  RETURN v_attempt;
END;
$$;

-- -----------------------------------------------------------------------------
-- 4. Batch Finalize Expired Attempts (Timer Offline Expiration Foundation)
-- -----------------------------------------------------------------------------
-- NOTE: Background scheduling (e.g., Supabase pg_cron or scheduled Edge Function)
-- will invoke this function in the backend implementation phase.

CREATE OR REPLACE FUNCTION public.finalize_expired_attempts()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count INTEGER;
BEGIN
  WITH expired AS (
    UPDATE public.attempts
    SET status = 'completed',
        completed_at = COALESCE(deadline_at, now()),
        completion_reason = 'time_expired'
    WHERE status = 'in_progress'
      AND deadline_at IS NOT NULL
      AND deadline_at <= now()
    RETURNING id
  )
  SELECT count(*) INTO v_count FROM expired;

  RETURN v_count;
END;
$$;

-- -----------------------------------------------------------------------------
-- 5. Authorize Retake (Atomic: keeps original attempt immutable & creates next)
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

-- Restrict direct RPC execution from unauthenticated/public roles.
REVOKE ALL ON FUNCTION public.publish_assessment_version(UUID, UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.start_attempt_server_timer(UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.finalize_attempt(UUID, TEXT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.finalize_expired_attempts() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.authorize_retake_attempt(UUID, UUID, TEXT) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.publish_assessment_version(UUID, UUID) TO service_role;
GRANT EXECUTE ON FUNCTION public.start_attempt_server_timer(UUID) TO service_role;
GRANT EXECUTE ON FUNCTION public.finalize_attempt(UUID, TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION public.finalize_expired_attempts() TO service_role;
GRANT EXECUTE ON FUNCTION public.authorize_retake_attempt(UUID, UUID, TEXT) TO service_role;
