-- =============================================================================
-- Migration 0001: Initial Normalized PostgreSQL Schema & Integrity Constraints
-- Platform: Internal Psychotest Assessment Platform
-- =============================================================================
-- Business timezone default: Asia/Jakarta
-- Scoring policy: DISC uses scoring_mode = 'none' (no automated DISC scoring).
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- -----------------------------------------------------------------------------
-- Shared Trigger Helpers
-- -----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

-- -----------------------------------------------------------------------------
-- 1. admin_profiles (Single administrator level; explicitly provisioned only)
-- -----------------------------------------------------------------------------

CREATE TABLE public.admin_profiles (
  id UUID PRIMARY KEY REFERENCES auth.users (id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (length(trim(name)) >= 2),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_admin_profiles_updated_at
  BEFORE UPDATE ON public.admin_profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 2. platform_settings (Singleton: only platform_name and logo_path editable)
-- -----------------------------------------------------------------------------

CREATE TABLE public.platform_settings (
  id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  platform_name TEXT NOT NULL CHECK (length(trim(platform_name)) >= 2 AND length(trim(platform_name)) <= 120),
  logo_path TEXT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_platform_settings_updated_at
  BEFORE UPDATE ON public.platform_settings
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

INSERT INTO public.platform_settings (id, platform_name, logo_path)
VALUES (1, 'Internal Psychotest Platform', NULL)
ON CONFLICT (id) DO NOTHING;

-- -----------------------------------------------------------------------------
-- 3. assessments
-- -----------------------------------------------------------------------------

CREATE TABLE public.assessments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL CHECK (length(trim(title)) >= 2 AND length(trim(title)) <= 160),
  description TEXT NOT NULL DEFAULT '',
  is_active BOOLEAN NOT NULL DEFAULT false,
  display_order INTEGER NOT NULL CHECK (display_order > 0),
  timer_enabled BOOLEAN NOT NULL DEFAULT false,
  duration_minutes INTEGER NULL,
  scoring_mode TEXT NOT NULL CHECK (scoring_mode IN ('automatic', 'manual', 'none')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT chk_assessments_timer_duration CHECK (
    (timer_enabled = false AND (duration_minutes IS NULL OR duration_minutes >= 0))
    OR (timer_enabled = true AND duration_minutes IS NOT NULL AND duration_minutes > 0 AND duration_minutes <= 1440)
  )
);

CREATE UNIQUE INDEX idx_assessments_active_display_order
  ON public.assessments (display_order)
  WHERE is_active = true;

CREATE INDEX idx_assessments_display_order
  ON public.assessments (display_order);

CREATE TRIGGER trg_assessments_updated_at
  BEFORE UPDATE ON public.assessments
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 4. assessment_versions (Published versions are strictly immutable)
-- -----------------------------------------------------------------------------

CREATE TABLE public.assessment_versions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  assessment_id UUID NOT NULL REFERENCES public.assessments (id) ON DELETE RESTRICT,
  version_number INTEGER NOT NULL CHECK (version_number > 0),
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'archived')),
  instructions JSONB NOT NULL DEFAULT '{}'::jsonb,
  published_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_assessment_versions_number UNIQUE (assessment_id, version_number),
  CONSTRAINT chk_assessment_versions_published_at CHECK (
    (status = 'draft' AND published_at IS NULL)
    OR (status IN ('published', 'archived') AND published_at IS NOT NULL)
  )
);

-- At most one active published version per assessment at any time.
CREATE UNIQUE INDEX idx_assessment_versions_one_published
  ON public.assessment_versions (assessment_id)
  WHERE status = 'published';

CREATE INDEX idx_assessment_versions_assessment_id
  ON public.assessment_versions (assessment_id, version_number DESC);

CREATE OR REPLACE FUNCTION public.enforce_assessment_version_immutability()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.status <> 'draft' THEN
      RAISE EXCEPTION 'Cannot delete a published or archived assessment version (%)', OLD.id;
    END IF;
    RETURN OLD;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF OLD.status = 'archived' THEN
      RAISE EXCEPTION 'Archived assessment version (%) is immutable', OLD.id;
    END IF;

    IF OLD.status = 'published' THEN
      -- Published versions may only transition to archived without mutating content.
      IF NEW.status <> 'archived'
         OR NEW.assessment_id <> OLD.assessment_id
         OR NEW.version_number <> OLD.version_number
         OR NEW.instructions IS DISTINCT FROM OLD.instructions
         OR NEW.published_at IS DISTINCT FROM OLD.published_at
      THEN
        RAISE EXCEPTION 'Published assessment version (%) is immutable; create a new draft version to edit', OLD.id;
      END IF;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_assessment_versions_immutability
  BEFORE UPDATE OR DELETE ON public.assessment_versions
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_assessment_version_immutability();

-- -----------------------------------------------------------------------------
-- 5. questions (Immutable once parent assessment_version is not draft)
-- -----------------------------------------------------------------------------

CREATE TABLE public.questions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  assessment_version_id UUID NOT NULL REFERENCES public.assessment_versions (id) ON DELETE CASCADE,
  question_type TEXT NOT NULL CHECK (question_type IN ('disc_pk', 'single_choice', 'rating_scale', 'text')),
  question_text TEXT NOT NULL CHECK (length(trim(question_text)) >= 1),
  display_order INTEGER NOT NULL CHECK (display_order > 0),
  is_required BOOLEAN NOT NULL DEFAULT true,
  config JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_questions_version_order UNIQUE (assessment_version_id, display_order),
  CONSTRAINT uq_questions_id_version UNIQUE (id, assessment_version_id)
);

CREATE INDEX idx_questions_version_order
  ON public.questions (assessment_version_id, display_order);

CREATE OR REPLACE FUNCTION public.enforce_question_draft_only()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_version_id UUID;
  v_status TEXT;
BEGIN
  v_version_id := COALESCE(NEW.assessment_version_id, OLD.assessment_version_id);

  SELECT status INTO v_status
  FROM public.assessment_versions
  WHERE id = v_version_id;

  IF v_status IS DISTINCT FROM 'draft' THEN
    RAISE EXCEPTION 'Questions can only be modified while the assessment version is in draft status';
  END IF;

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_questions_draft_only
  BEFORE INSERT OR UPDATE OR DELETE ON public.questions
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_question_draft_only();

-- -----------------------------------------------------------------------------
-- 6. question_options (Immutable once parent assessment_version is not draft)
-- -----------------------------------------------------------------------------

CREATE TABLE public.question_options (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  question_id UUID NOT NULL REFERENCES public.questions (id) ON DELETE CASCADE,
  option_text TEXT NOT NULL CHECK (length(trim(option_text)) >= 1),
  display_order INTEGER NOT NULL CHECK (display_order > 0),
  scoring_config JSONB NOT NULL DEFAULT '{}'::jsonb,
  CONSTRAINT uq_question_options_order UNIQUE (question_id, display_order),
  CONSTRAINT uq_question_options_id_question UNIQUE (id, question_id)
);

CREATE INDEX idx_question_options_question_id
  ON public.question_options (question_id, display_order);

CREATE OR REPLACE FUNCTION public.enforce_question_option_draft_only()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_question_id UUID;
  v_status TEXT;
BEGIN
  v_question_id := COALESCE(NEW.question_id, OLD.question_id);

  SELECT av.status INTO v_status
  FROM public.questions q
  JOIN public.assessment_versions av ON av.id = q.assessment_version_id
  WHERE q.id = v_question_id;

  IF v_status IS DISTINCT FROM 'draft' THEN
    RAISE EXCEPTION 'Question options can only be modified while the assessment version is in draft status';
  END IF;

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_question_options_draft_only
  BEFORE INSERT OR UPDATE OR DELETE ON public.question_options
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_question_option_draft_only();

-- -----------------------------------------------------------------------------
-- 7. participants (Exactly 5 required identity attributes; no email/phone/ID)
-- -----------------------------------------------------------------------------

CREATE TABLE public.participants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name TEXT NOT NULL CHECK (length(trim(full_name)) >= 2 AND length(trim(full_name)) <= 120),
  age INTEGER NOT NULL CHECK (age >= 15 AND age <= 100),
  gender TEXT NOT NULL CHECK (gender IN ('Laki-laki', 'Perempuan')),
  job_position TEXT NOT NULL CHECK (length(trim(job_position)) >= 2 AND length(trim(job_position)) <= 120),
  test_date DATE NOT NULL DEFAULT ((now() AT TIME ZONE 'Asia/Jakarta')::date),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_participants_test_date
  ON public.participants (test_date DESC, created_at DESC);

CREATE INDEX idx_participants_duplicate_heuristic
  ON public.participants (
    lower(trim(full_name)),
    age,
    gender,
    lower(trim(job_position)),
    test_date DESC
  );

-- -----------------------------------------------------------------------------
-- 8. assessment_flows (Individual multi-assessment progression, NOT sessions)
-- -----------------------------------------------------------------------------

CREATE TABLE public.assessment_flows (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  participant_id UUID NOT NULL REFERENCES public.participants (id) ON DELETE RESTRICT,
  status TEXT NOT NULL DEFAULT 'in_progress' CHECK (
    status IN ('pending_verification', 'in_progress', 'completed', 'rejected')
  ),
  started_at TIMESTAMPTZ NULL,
  completed_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT chk_assessment_flows_timestamps CHECK (
    completed_at IS NULL
    OR (started_at IS NOT NULL AND completed_at >= started_at)
  ),
  CONSTRAINT chk_assessment_flows_completed_status CHECK (
    (status = 'completed' AND completed_at IS NOT NULL)
    OR (status <> 'completed' AND completed_at IS NULL)
  )
);

CREATE INDEX idx_assessment_flows_participant_id
  ON public.assessment_flows (participant_id, created_at DESC);

CREATE INDEX idx_assessment_flows_status
  ON public.assessment_flows (status, created_at DESC);

-- -----------------------------------------------------------------------------
-- 9. flow_assessments (Immutable snapshot of assessment versions & sequence)
-- -----------------------------------------------------------------------------

CREATE TABLE public.flow_assessments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  flow_id UUID NOT NULL REFERENCES public.assessment_flows (id) ON DELETE CASCADE,
  assessment_version_id UUID NOT NULL REFERENCES public.assessment_versions (id) ON DELETE RESTRICT,
  display_order INTEGER NOT NULL CHECK (display_order > 0),
  CONSTRAINT uq_flow_assessments_order UNIQUE (flow_id, display_order),
  CONSTRAINT uq_flow_assessments_version UNIQUE (flow_id, assessment_version_id)
);

CREATE INDEX idx_flow_assessments_flow_id
  ON public.flow_assessments (flow_id, display_order);

CREATE OR REPLACE FUNCTION public.validate_flow_assessment_published()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_status TEXT;
BEGIN
  SELECT status INTO v_status
  FROM public.assessment_versions
  WHERE id = NEW.assessment_version_id;

  IF v_status IS DISTINCT FROM 'published' THEN
    RAISE EXCEPTION 'Flow assessments may only reference published assessment versions';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_flow_assessments_published_only
  BEFORE INSERT ON public.flow_assessments
  FOR EACH ROW
  EXECUTE FUNCTION public.validate_flow_assessment_published();

-- -----------------------------------------------------------------------------
-- 10. attempts (Server-authoritative timer & finalization lock)
-- -----------------------------------------------------------------------------

CREATE TABLE public.attempts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  flow_assessment_id UUID NOT NULL REFERENCES public.flow_assessments (id) ON DELETE RESTRICT,
  status TEXT NOT NULL DEFAULT 'not_started' CHECK (
    status IN ('not_started', 'in_progress', 'completed')
  ),
  started_at TIMESTAMPTZ NULL,
  deadline_at TIMESTAMPTZ NULL,
  completed_at TIMESTAMPTZ NULL,
  completion_reason TEXT NULL CHECK (
    completion_reason IN ('submitted', 'time_expired')
  ),
  attempt_number INTEGER NOT NULL DEFAULT 1 CHECK (attempt_number > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_attempts_flow_assessment_number UNIQUE (flow_assessment_id, attempt_number),
  CONSTRAINT chk_attempts_state_consistency CHECK (
    (
      status = 'not_started'
      AND started_at IS NULL
      AND deadline_at IS NULL
      AND completed_at IS NULL
      AND completion_reason IS NULL
    )
    OR (
      status = 'in_progress'
      AND started_at IS NOT NULL
      AND completed_at IS NULL
      AND completion_reason IS NULL
      AND (deadline_at IS NULL OR deadline_at > started_at)
    )
    OR (
      status = 'completed'
      AND started_at IS NOT NULL
      AND completed_at IS NOT NULL
      AND completion_reason IS NOT NULL
      AND completed_at >= started_at
      AND (deadline_at IS NULL OR deadline_at > started_at)
    )
  )
);

-- Prevent concurrent duplicate open attempts for the same flow_assessment.
CREATE UNIQUE INDEX idx_attempts_one_open_per_flow_assessment
  ON public.attempts (flow_assessment_id)
  WHERE status IN ('not_started', 'in_progress');

CREATE INDEX idx_attempts_deadline_scan
  ON public.attempts (deadline_at)
  WHERE status = 'in_progress' AND deadline_at IS NOT NULL;

CREATE INDEX idx_attempts_status_created
  ON public.attempts (status, created_at DESC);

CREATE OR REPLACE FUNCTION public.enforce_attempt_lock_after_completion()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.status = 'completed' THEN
      RAISE EXCEPTION 'Completed attempt (%) cannot be deleted', OLD.id;
    END IF;
    RETURN OLD;
  END IF;

  IF OLD.status = 'completed' THEN
    RAISE EXCEPTION 'Completed attempt (%) is locked and immutable', OLD.id;
  END IF;

  -- Once started, started_at and deadline_at must not be extended/altered by clients.
  IF OLD.status = 'in_progress' THEN
    IF NEW.started_at IS DISTINCT FROM OLD.started_at
       OR NEW.deadline_at IS DISTINCT FROM OLD.deadline_at
       OR NEW.attempt_number <> OLD.attempt_number
       OR NEW.flow_assessment_id <> OLD.flow_assessment_id
    THEN
      RAISE EXCEPTION 'Attempt timing and identity metadata cannot be modified after starting';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_attempts_lock_after_completion
  BEFORE UPDATE OR DELETE ON public.attempts
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_attempt_lock_after_completion();

-- -----------------------------------------------------------------------------
-- 11. answers (Strict version, type, P!=K, uniqueness & final-lock enforcement)
-- -----------------------------------------------------------------------------

CREATE TABLE public.answers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  attempt_id UUID NOT NULL REFERENCES public.attempts (id) ON DELETE RESTRICT,
  question_id UUID NOT NULL REFERENCES public.questions (id) ON DELETE RESTRICT,
  selected_option_id UUID NULL,
  selected_p_option_id UUID NULL,
  selected_k_option_id UUID NULL,
  answer_text TEXT NULL,
  answer_value NUMERIC NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_answers_attempt_question UNIQUE (attempt_id, question_id),
  CONSTRAINT fk_answers_selected_option FOREIGN KEY (selected_option_id, question_id)
    REFERENCES public.question_options (id, question_id) ON DELETE RESTRICT,
  CONSTRAINT fk_answers_selected_p_option FOREIGN KEY (selected_p_option_id, question_id)
    REFERENCES public.question_options (id, question_id) ON DELETE RESTRICT,
  CONSTRAINT fk_answers_selected_k_option FOREIGN KEY (selected_k_option_id, question_id)
    REFERENCES public.question_options (id, question_id) ON DELETE RESTRICT,
  CONSTRAINT chk_answers_disc_p_ne_k CHECK (
    selected_p_option_id IS NULL
    OR selected_k_option_id IS NULL
    OR selected_p_option_id <> selected_k_option_id
  )
);

CREATE INDEX idx_answers_attempt_id
  ON public.answers (attempt_id);

CREATE OR REPLACE FUNCTION public.validate_answer_integrity()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_attempt_id UUID;
  v_attempt_status TEXT;
  v_attempt_deadline TIMESTAMPTZ;
  v_attempt_version_id UUID;
  v_question_version_id UUID;
  v_question_type TEXT;
BEGIN
  v_attempt_id := COALESCE(NEW.attempt_id, OLD.attempt_id);

  SELECT a.status, a.deadline_at, fa.assessment_version_id
  INTO v_attempt_status, v_attempt_deadline, v_attempt_version_id
  FROM public.attempts a
  JOIN public.flow_assessments fa ON fa.id = a.flow_assessment_id
  WHERE a.id = v_attempt_id;

  IF v_attempt_status IS NULL THEN
    RAISE EXCEPTION 'Referenced attempt (%) does not exist', v_attempt_id;
  END IF;

  IF v_attempt_status <> 'in_progress' THEN
    RAISE EXCEPTION 'Answers cannot be modified when attempt status is %', v_attempt_status;
  END IF;

  IF v_attempt_deadline IS NOT NULL AND now() > v_attempt_deadline THEN
    RAISE EXCEPTION 'Attempt (%) deadline has expired; answers are locked', v_attempt_id;
  END IF;

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;

  -- Prevent referencing a question from a different assessment version.
  SELECT q.assessment_version_id, q.question_type
  INTO v_question_version_id, v_question_type
  FROM public.questions q
  WHERE q.id = NEW.question_id;

  IF v_question_version_id IS DISTINCT FROM v_attempt_version_id THEN
    RAISE EXCEPTION 'Question (%) does not belong to the attempt assessment version (%)',
      NEW.question_id, v_attempt_version_id;
  END IF;

  -- Validate populated answer columns against question_type.
  IF v_question_type = 'disc_pk' THEN
    IF NEW.selected_option_id IS NOT NULL
       OR NEW.answer_text IS NOT NULL
       OR NEW.answer_value IS NOT NULL
    THEN
      RAISE EXCEPTION 'Invalid answer columns populated for disc_pk question';
    END IF;
    IF NEW.selected_p_option_id IS NOT NULL
       AND NEW.selected_k_option_id IS NOT NULL
       AND NEW.selected_p_option_id = NEW.selected_k_option_id
    THEN
      RAISE EXCEPTION 'DISC P and K selections must reference different statements';
    END IF;
  ELSIF v_question_type = 'single_choice' THEN
    IF NEW.selected_p_option_id IS NOT NULL
       OR NEW.selected_k_option_id IS NOT NULL
       OR NEW.answer_text IS NOT NULL
       OR NEW.answer_value IS NOT NULL
    THEN
      RAISE EXCEPTION 'Invalid answer columns populated for single_choice question';
    END IF;
  ELSIF v_question_type = 'rating_scale' THEN
    IF NEW.selected_option_id IS NOT NULL
       OR NEW.selected_p_option_id IS NOT NULL
       OR NEW.selected_k_option_id IS NOT NULL
       OR NEW.answer_text IS NOT NULL
    THEN
      RAISE EXCEPTION 'Invalid answer columns populated for rating_scale question';
    END IF;
  ELSIF v_question_type = 'text' THEN
    IF NEW.selected_option_id IS NOT NULL
       OR NEW.selected_p_option_id IS NOT NULL
       OR NEW.selected_k_option_id IS NOT NULL
       OR NEW.answer_value IS NOT NULL
    THEN
      RAISE EXCEPTION 'Invalid answer columns populated for text question';
    END IF;
  END IF;

  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_answers_integrity
  BEFORE INSERT OR UPDATE OR DELETE ON public.answers
  FOR EACH ROW
  EXECUTE FUNCTION public.validate_answer_integrity();

-- -----------------------------------------------------------------------------
-- 12. recovery_tokens (Stores SHA-256 hash only; never plaintext tokens)
-- -----------------------------------------------------------------------------

CREATE TABLE public.recovery_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  flow_id UUID NOT NULL REFERENCES public.assessment_flows (id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE CHECK (token_hash ~ '^[a-f0-9]{64}$'),
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT chk_recovery_tokens_expiry CHECK (expires_at > created_at)
);

CREATE INDEX idx_recovery_tokens_flow_id
  ON public.recovery_tokens (flow_id);

-- -----------------------------------------------------------------------------
-- 13. approval_requests (Possible duplicate review & retake authorization)
-- -----------------------------------------------------------------------------

CREATE TABLE public.approval_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  participant_id UUID NOT NULL REFERENCES public.participants (id) ON DELETE RESTRICT,
  related_attempt_id UUID NULL REFERENCES public.attempts (id) ON DELETE RESTRICT,
  request_type TEXT NOT NULL CHECK (request_type IN ('possible_duplicate', 'retake')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  reason TEXT NOT NULL DEFAULT '',
  reviewed_by UUID NULL REFERENCES public.admin_profiles (id) ON DELETE RESTRICT,
  reviewed_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT chk_approval_requests_review_consistency CHECK (
    (status = 'pending' AND reviewed_by IS NULL AND reviewed_at IS NULL)
    OR (status IN ('approved', 'rejected') AND reviewed_by IS NOT NULL AND reviewed_at IS NOT NULL)
  ),
  CONSTRAINT chk_approval_requests_retake_attempt CHECK (
    request_type <> 'retake' OR related_attempt_id IS NOT NULL
  )
);

CREATE INDEX idx_approval_requests_status
  ON public.approval_requests (status, request_type, created_at DESC);

CREATE INDEX idx_approval_requests_participant_id
  ON public.approval_requests (participant_id, created_at DESC);

-- -----------------------------------------------------------------------------
-- 14. admin_notifications (Dashboard-only persistent notifications)
-- -----------------------------------------------------------------------------

CREATE TABLE public.admin_notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_id UUID NOT NULL REFERENCES public.admin_profiles (id) ON DELETE CASCADE,
  notification_type TEXT NOT NULL CHECK (
    notification_type IN ('possible_duplicate', 'pending_approval', 'retake_decision')
  ),
  title TEXT NOT NULL CHECK (length(trim(title)) >= 1),
  message TEXT NOT NULL CHECK (length(trim(message)) >= 1),
  is_read BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_admin_notifications_inbox
  ON public.admin_notifications (admin_id, is_read, created_at DESC);

-- -----------------------------------------------------------------------------
-- 15. audit_logs (Append-only security & admin action trail; no secrets)
-- -----------------------------------------------------------------------------

CREATE TABLE public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_id UUID NULL REFERENCES public.admin_profiles (id) ON DELETE RESTRICT,
  action TEXT NOT NULL CHECK (length(trim(action)) >= 2),
  entity_type TEXT NOT NULL CHECK (length(trim(entity_type)) >= 2),
  entity_id UUID NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_audit_logs_created_at
  ON public.audit_logs (created_at DESC);

CREATE INDEX idx_audit_logs_entity
  ON public.audit_logs (entity_type, entity_id);

CREATE OR REPLACE FUNCTION public.prevent_audit_log_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'audit_logs records are append-only and cannot be updated or deleted';
END;
$$;

CREATE TRIGGER trg_audit_logs_immutable
  BEFORE UPDATE OR DELETE ON public.audit_logs
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_audit_log_mutation();
