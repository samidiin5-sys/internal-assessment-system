-- =============================================================================
-- Migration 0006: Assessment Engine Integrity, Concurrency Control & Offline Expiry
-- =============================================================================
-- Minimal, backward-compatible additions required for Phase 5:
-- 1. participants.idempotency_key -> prevents duplicate participant creation on
--    double-click / network retry.
-- 2. answers.client_revision -> prevents out-of-order stale autosave requests
--    from overwriting newer answers.
-- 3. attempts.answered_count & attempts.unanswered_required_count -> persists
--    objective completion counts upon finalization (especially time_expired).
-- 4. upsert_attempt_answer() -> atomic, revision-checked autosave RPC.
-- 5. finalize_attempt() & finalize_expired_attempts() -> records counts and
--    automatically completes parent assessment_flows when all steps are done.
-- =============================================================================

-- 1. Registration Idempotency Key (nullable, unique when provided)
ALTER TABLE public.participants
  ADD COLUMN IF NOT EXISTS idempotency_key TEXT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_participants_idempotency_key
  ON public.participants (idempotency_key)
  WHERE idempotency_key IS NOT NULL;

-- 2. Answer Concurrency Revision (prevents older autosave overwriting newer)
ALTER TABLE public.answers
  ADD COLUMN IF NOT EXISTS client_revision BIGINT NOT NULL DEFAULT 0;

-- 3. Finalization Answer Count Snapshots on Attempts
ALTER TABLE public.attempts
  ADD COLUMN IF NOT EXISTS answered_count INTEGER NULL CHECK (answered_count IS NULL OR answered_count >= 0),
  ADD COLUMN IF NOT EXISTS unanswered_required_count INTEGER NULL CHECK (unanswered_required_count IS NULL OR unanswered_required_count >= 0);

-- 4. Helper: Recompute Flow Completion Status Atomically
CREATE OR REPLACE FUNCTION public.sync_flow_completion_if_done(p_flow_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_total_steps INTEGER;
  v_completed_steps INTEGER;
BEGIN
  SELECT count(*) INTO v_total_steps
  FROM public.flow_assessments
  WHERE flow_id = p_flow_id;

  IF v_total_steps = 0 THEN
    RETURN;
  END IF;

  -- Count flow_assessments whose latest attempt is completed
  SELECT count(*) INTO v_completed_steps
  FROM public.flow_assessments fa
  WHERE fa.flow_id = p_flow_id
    AND EXISTS (
      SELECT 1
      FROM public.attempts a
      WHERE a.flow_assessment_id = fa.id
        AND a.attempt_number = (
          SELECT max(a2.attempt_number)
          FROM public.attempts a2
          WHERE a2.flow_assessment_id = fa.id
        )
        AND a.status = 'completed'
    );

  IF v_completed_steps = v_total_steps THEN
    UPDATE public.assessment_flows
    SET status = 'completed',
        started_at = COALESCE(started_at, now()),
        completed_at = COALESCE(completed_at, now())
    WHERE id = p_flow_id
      AND status <> 'completed';
  END IF;
END;
$$;

-- 5. Atomic Revision-Checked Answer Upsert RPC
CREATE OR REPLACE FUNCTION public.upsert_attempt_answer(
  p_attempt_id UUID,
  p_question_id UUID,
  p_selected_option_id UUID DEFAULT NULL,
  p_selected_p_option_id UUID DEFAULT NULL,
  p_selected_k_option_id UUID DEFAULT NULL,
  p_answer_text TEXT DEFAULT NULL,
  p_answer_value NUMERIC DEFAULT NULL,
  p_client_revision BIGINT DEFAULT 0
)
RETURNS public.answers
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_existing public.answers;
  v_result public.answers;
BEGIN
  SELECT * INTO v_existing
  FROM public.answers
  WHERE attempt_id = p_attempt_id
    AND question_id = p_question_id
  FOR UPDATE;

  -- Ignore stale out-of-order autosave requests without overwriting newer data.
  IF FOUND AND p_client_revision > 0 AND v_existing.client_revision > p_client_revision THEN
    RETURN v_existing;
  END IF;

  INSERT INTO public.answers (
    attempt_id,
    question_id,
    selected_option_id,
    selected_p_option_id,
    selected_k_option_id,
    answer_text,
    answer_value,
    client_revision,
    updated_at
  )
  VALUES (
    p_attempt_id,
    p_question_id,
    p_selected_option_id,
    p_selected_p_option_id,
    p_selected_k_option_id,
    p_answer_text,
    p_answer_value,
    GREATEST(p_client_revision, 0),
    now()
  )
  ON CONFLICT (attempt_id, question_id)
  DO UPDATE SET
    selected_option_id = EXCLUDED.selected_option_id,
    selected_p_option_id = EXCLUDED.selected_p_option_id,
    selected_k_option_id = EXCLUDED.selected_k_option_id,
    answer_text = EXCLUDED.answer_text,
    answer_value = EXCLUDED.answer_value,
    client_revision = GREATEST(public.answers.client_revision, EXCLUDED.client_revision),
    updated_at = now()
  RETURNING * INTO v_result;

  RETURN v_result;
END;
$$;

-- 6. Upgrade finalize_attempt: atomic counts + flow completion sync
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
  v_flow_id UUID;
  v_version_id UUID;
  v_answered INTEGER := 0;
  v_unanswered_required INTEGER := 0;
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

  IF v_attempt.deadline_at IS NOT NULL AND v_now >= v_attempt.deadline_at THEN
    v_effective_reason := 'time_expired';
  END IF;

  SELECT fa.flow_id, fa.assessment_version_id
  INTO v_flow_id, v_version_id
  FROM public.flow_assessments fa
  WHERE fa.id = v_attempt.flow_assessment_id;

  -- Compute valid answered & unanswered required counts from stored answers
  SELECT
    count(*) FILTER (
      WHERE (
        (q.question_type = 'disc_pk'
          AND ans.selected_p_option_id IS NOT NULL
          AND ans.selected_k_option_id IS NOT NULL
          AND ans.selected_p_option_id <> ans.selected_k_option_id)
        OR (q.question_type = 'single_choice' AND ans.selected_option_id IS NOT NULL)
        OR (q.question_type = 'rating_scale' AND ans.answer_value IS NOT NULL)
        OR (q.question_type = 'text' AND ans.answer_text IS NOT NULL AND length(trim(ans.answer_text)) > 0)
      )
    ),
    count(*) FILTER (
      WHERE q.is_required = true
        AND NOT (
          (q.question_type = 'disc_pk'
            AND ans.selected_p_option_id IS NOT NULL
            AND ans.selected_k_option_id IS NOT NULL
            AND ans.selected_p_option_id <> ans.selected_k_option_id)
          OR (q.question_type = 'single_choice' AND ans.selected_option_id IS NOT NULL)
          OR (q.question_type = 'rating_scale' AND ans.answer_value IS NOT NULL)
          OR (q.question_type = 'text' AND ans.answer_text IS NOT NULL AND length(trim(ans.answer_text)) > 0)
        )
    )
  INTO v_answered, v_unanswered_required
  FROM public.questions q
  LEFT JOIN public.answers ans
    ON ans.question_id = q.id
    AND ans.attempt_id = v_attempt.id
  WHERE q.assessment_version_id = v_version_id;

  UPDATE public.attempts
  SET status = 'completed',
      completed_at = CASE
        WHEN v_effective_reason = 'time_expired' AND v_attempt.deadline_at IS NOT NULL
          THEN LEAST(v_now, GREATEST(v_attempt.deadline_at, v_attempt.started_at))
        ELSE v_now
      END,
      completion_reason = v_effective_reason,
      answered_count = v_answered,
      unanswered_required_count = v_unanswered_required
  WHERE id = p_attempt_id
  RETURNING * INTO v_attempt;

  PERFORM public.sync_flow_completion_if_done(v_flow_id);

  RETURN v_attempt;
END;
$$;

-- 7. Upgrade finalize_expired_attempts: safe idempotent offline batch finalizer
CREATE OR REPLACE FUNCTION public.finalize_expired_attempts()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row RECORD;
  v_count INTEGER := 0;
BEGIN
  FOR v_row IN
    SELECT id
    FROM public.attempts
    WHERE status = 'in_progress'
      AND deadline_at IS NOT NULL
      AND deadline_at <= now()
    ORDER BY deadline_at ASC
    LIMIT 200
  LOOP
    PERFORM public.finalize_attempt(v_row.id, 'time_expired');
    v_count := v_count + 1;
  END LOOP;

  RETURN v_count;
END;
$$;

-- Restrict RPC execution strictly to server-only privileged role
REVOKE ALL ON FUNCTION public.sync_flow_completion_if_done(UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.upsert_attempt_answer(UUID, UUID, UUID, UUID, UUID, TEXT, NUMERIC, BIGINT) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.sync_flow_completion_if_done(UUID) TO service_role;
GRANT EXECUTE ON FUNCTION public.upsert_attempt_answer(UUID, UUID, UUID, UUID, UUID, TEXT, NUMERIC, BIGINT) TO service_role;

-- -----------------------------------------------------------------------------
-- Optional Supabase pg_cron Setup (run manually once pg_cron extension is enabled
-- in Supabase Dashboard -> Database -> Extensions -> pg_cron):
--
--   SELECT cron.schedule(
--     'finalize-expired-psychotest-attempts',
--     '* * * * *',
--     $$SELECT public.finalize_expired_attempts();$$
--   );
-- -----------------------------------------------------------------------------
