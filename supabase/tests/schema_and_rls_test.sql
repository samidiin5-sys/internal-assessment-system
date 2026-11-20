-- =============================================================================
-- Verification Suite (Dummy Data Only): Constraints, Immutability & RLS
-- =============================================================================
-- Run inside a transaction (ROLLBACK at end) against a local or staging
-- Supabase PostgreSQL instance after applying migrations 0001..0004.
-- Never run with real participant data.
-- =============================================================================

BEGIN;

DO $$
DECLARE
  v_admin_user_id UUID := gen_random_uuid();
  v_non_admin_user_id UUID := gen_random_uuid();
  v_assessment_id UUID;
  v_version_id UUID;
  v_other_assessment_id UUID;
  v_other_version_id UUID;
  v_disc_question_id UUID;
  v_other_question_id UUID;
  v_opt_1 UUID;
  v_opt_2 UUID;
  v_opt_3 UUID;
  v_opt_4 UUID;
  v_participant_id UUID;
  v_flow_id UUID;
  v_flow_assessment_id UUID;
  v_attempt_id UUID;
  v_error_caught BOOLEAN;
BEGIN
  -- 1. Seed dummy auth users & one provisioned admin
  INSERT INTO auth.users (id, aud, role, email)
  VALUES
    (v_admin_user_id, 'authenticated', 'authenticated', 'admin.dummy@example.test'),
    (v_non_admin_user_id, 'authenticated', 'authenticated', 'user.dummy@example.test');

  INSERT INTO public.admin_profiles (id, name)
  VALUES (v_admin_user_id, 'Dummy Admin');

  -- 2. Create dummy DISC assessment + draft version + 4 options
  INSERT INTO public.assessments (title, description, is_active, display_order, timer_enabled, duration_minutes, scoring_mode)
  VALUES ('DISC Dummy', 'Test assessment', true, 1, true, 25, 'none')
  RETURNING id INTO v_assessment_id;

  INSERT INTO public.assessment_versions (assessment_id, version_number, status, instructions)
  VALUES (v_assessment_id, 1, 'draft', '{"type":"disc"}'::jsonb)
  RETURNING id INTO v_version_id;

  INSERT INTO public.questions (assessment_version_id, question_type, question_text, display_order, is_required)
  VALUES (v_version_id, 'disc_pk', 'Kelompok 1', 1, true)
  RETURNING id INTO v_disc_question_id;

  INSERT INTO public.question_options (question_id, option_text, display_order)
  VALUES (v_disc_question_id, 'Opsi A', 1) RETURNING id INTO v_opt_1;
  INSERT INTO public.question_options (question_id, option_text, display_order)
  VALUES (v_disc_question_id, 'Opsi B', 2) RETURNING id INTO v_opt_2;
  INSERT INTO public.question_options (question_id, option_text, display_order)
  VALUES (v_disc_question_id, 'Opsi C', 3) RETURNING id INTO v_opt_3;
  INSERT INTO public.question_options (question_id, option_text, display_order)
  VALUES (v_disc_question_id, 'Opsi D', 4) RETURNING id INTO v_opt_4;

  -- Second assessment to test cross-version answer rejection
  INSERT INTO public.assessments (title, description, is_active, display_order, timer_enabled, duration_minutes, scoring_mode)
  VALUES ('Other Dummy', 'Other', true, 2, false, NULL, 'manual')
  RETURNING id INTO v_other_assessment_id;

  INSERT INTO public.assessment_versions (assessment_id, version_number, status, instructions)
  VALUES (v_other_assessment_id, 1, 'draft', '{}'::jsonb)
  RETURNING id INTO v_other_version_id;

  INSERT INTO public.questions (assessment_version_id, question_type, question_text, display_order, is_required)
  VALUES (v_other_version_id, 'text', 'Pertanyaan lain', 1, true)
  RETURNING id INTO v_other_question_id;

  -- 3. Publish DISC version via atomic function
  PERFORM public.publish_assessment_version(v_version_id, v_admin_user_id);

  -- 4. Verify published version immutability (must fail on edit)
  v_error_caught := false;
  BEGIN
    UPDATE public.assessment_versions
    SET instructions = '{"tampered":true}'::jsonb
    WHERE id = v_version_id;
  EXCEPTION WHEN OTHERS THEN
    v_error_caught := true;
  END;
  IF NOT v_error_caught THEN
    RAISE EXCEPTION 'TEST FAILED: Published assessment version allowed mutation';
  END IF;

  -- 5. Create dummy participant, flow, snapshot & attempt
  INSERT INTO public.participants (full_name, age, gender, job_position)
  VALUES ('Peserta Dummy', 28, 'Laki-laki', 'Outlet Manager')
  RETURNING id INTO v_participant_id;

  INSERT INTO public.assessment_flows (participant_id, status)
  VALUES (v_participant_id, 'in_progress')
  RETURNING id INTO v_flow_id;

  INSERT INTO public.flow_assessments (flow_id, assessment_version_id, display_order)
  VALUES (v_flow_id, v_version_id, 1)
  RETURNING id INTO v_flow_assessment_id;

  INSERT INTO public.attempts (flow_assessment_id, status, attempt_number)
  VALUES (v_flow_assessment_id, 'not_started', 1)
  RETURNING id INTO v_attempt_id;

  PERFORM public.start_attempt_server_timer(v_attempt_id);

  -- 6. Verify DISC P == K rejection
  v_error_caught := false;
  BEGIN
    INSERT INTO public.answers (attempt_id, question_id, selected_p_option_id, selected_k_option_id)
    VALUES (v_attempt_id, v_disc_question_id, v_opt_1, v_opt_1);
  EXCEPTION WHEN OTHERS THEN
    v_error_caught := true;
  END;
  IF NOT v_error_caught THEN
    RAISE EXCEPTION 'TEST FAILED: DISC P == K was not rejected';
  END IF;

  -- 7. Verify cross-version question rejection
  v_error_caught := false;
  BEGIN
    INSERT INTO public.answers (attempt_id, question_id, answer_text)
    VALUES (v_attempt_id, v_other_question_id, 'Should fail');
  EXCEPTION WHEN OTHERS THEN
    v_error_caught := true;
  END;
  IF NOT v_error_caught THEN
    RAISE EXCEPTION 'TEST FAILED: Cross-version question answer was not rejected';
  END IF;

  -- 8. Save valid DISC answer & verify unique constraint on (attempt_id, question_id)
  INSERT INTO public.answers (attempt_id, question_id, selected_p_option_id, selected_k_option_id)
  VALUES (v_attempt_id, v_disc_question_id, v_opt_1, v_opt_3);

  v_error_caught := false;
  BEGIN
    INSERT INTO public.answers (attempt_id, question_id, selected_p_option_id, selected_k_option_id)
    VALUES (v_attempt_id, v_disc_question_id, v_opt_2, v_opt_4);
  EXCEPTION WHEN unique_violation THEN
    v_error_caught := true;
  END;
  IF NOT v_error_caught THEN
    RAISE EXCEPTION 'TEST FAILED: Duplicate answer for same (attempt_id, question_id) was allowed';
  END IF;

  -- 9. Finalize attempt & verify final answers are immutable
  PERFORM public.finalize_attempt(v_attempt_id, 'submitted');

  v_error_caught := false;
  BEGIN
    UPDATE public.answers
    SET selected_p_option_id = v_opt_2
    WHERE attempt_id = v_attempt_id;
  EXCEPTION WHEN OTHERS THEN
    v_error_caught := true;
  END;
  IF NOT v_error_caught THEN
    RAISE EXCEPTION 'TEST FAILED: Finalized attempt answer allowed mutation';
  END IF;

  -- 10. Verify RLS denies anon & non-admin authenticated reads on participants
  EXECUTE 'SET LOCAL ROLE anon';
  IF (SELECT count(*) FROM public.participants) <> 0 THEN
    RAISE EXCEPTION 'TEST FAILED: anon role could read participants';
  END IF;
  RESET ROLE;

  PERFORM set_config('request.jwt.claim.sub', v_non_admin_user_id::text, true);
  EXECUTE 'SET LOCAL ROLE authenticated';
  IF (SELECT count(*) FROM public.participants) <> 0 THEN
    RAISE EXCEPTION 'TEST FAILED: non-admin authenticated user could read participants';
  END IF;
  RESET ROLE;

  -- 11. Verify provisioned admin CAN read participants
  PERFORM set_config('request.jwt.claim.sub', v_admin_user_id::text, true);
  EXECUTE 'SET LOCAL ROLE authenticated';
  IF (SELECT count(*) FROM public.participants) < 1 THEN
    RAISE EXCEPTION 'TEST FAILED: registered admin could not read participants';
  END IF;
  RESET ROLE;

  RAISE NOTICE 'ALL_SQL_INTEGRITY_AND_RLS_TESTS_PASSED';
END;
$$;

ROLLBACK;
