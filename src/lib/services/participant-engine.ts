import "server-only";

import {
  mapDbVersionToPreviewDefinition,
  parseVersionInstructions,
  splitMinutesToHoursAndMinutes,
} from "@/lib/services/admin-assessments";
import {
  attemptService,
  recoveryTokenService,
} from "@/lib/services/foundation";
import { readRecoveryCookieToken } from "@/lib/security/recovery-cookie";
import { getCurrentBusinessDate } from "@/lib/security/timezone";
import { createSupabasePrivilegedClient } from "@/lib/supabase/admin";
import type {
  PublicAutosaveAnswerInput,
  PublicRegisterInput,
} from "@/lib/validators/public-engine";
import type {
  AnswerValue,
  AssessmentDefinition,
  ParticipantIdentity,
} from "@/types/assessment";
import type {
  AssessmentFlowStatus,
  Database,
} from "@/types/database";

type QuestionRow = Database["public"]["Tables"]["questions"]["Row"];
type OptionRow = Database["public"]["Tables"]["question_options"]["Row"];
type AnswerRow = Database["public"]["Tables"]["answers"]["Row"];
type AttemptRow = Database["public"]["Tables"]["attempts"]["Row"];

export class EngineError extends Error {
  constructor(
    public readonly code:
      | "NO_ACTIVE_ASSESSMENTS"
      | "UNAUTHORIZED"
      | "FORBIDDEN"
      | "NOT_FOUND"
      | "ATTEMPT_LOCKED"
      | "ATTEMPT_EXPIRED"
      | "ATTEMPT_NOT_STARTED"
      | "INCOMPLETE_REQUIRED"
      | "INVALID_ANSWER"
      | "FLOW_PENDING"
      | "FLOW_REJECTED",
    message: string,
    public readonly httpStatus: number = 400,
    public readonly details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = "EngineError";
  }
}

export interface ServerAttemptSnapshot {
  attemptId: string;
  flowAssessmentId: string;
  assessmentVersionId: string;
  attemptNumber: number;
  status: "not_started" | "in_progress" | "completed";
  startedAt: string | null;
  deadlineAt: string | null;
  completedAt: string | null;
  completionReason: "submitted" | "time_expired" | null;
  answers: Record<string, AnswerValue>;
  firstUnansweredIndex: number;
}

export interface ParticipantSessionPayload {
  serverNow: string;
  flowId: string;
  flowStatus: AssessmentFlowStatus;
  identity: ParticipantIdentity;
  assessments: AssessmentDefinition[];
  attemptsByVersionId: Record<string, ServerAttemptSnapshot>;
  activeAssessmentIndex: number;
  allCompleted: boolean;
}

// Short-lived in-process idempotency cache (protects rapid double-clicks even before migration 0006)
const recentRegistrations = new Map<
  string,
  {
    flowId: string;
    flowStatus: "in_progress" | "pending_verification";
    expiresAtMs: number;
  }
>();

function normalizeText(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

export async function getActivePublishedAssessmentsCount(): Promise<{
  count: number;
  titles: string[];
}> {
  const supabase = createSupabasePrivilegedClient();
  const { data: activeAssessments } = await supabase
    .from("assessments")
    .select("id, title, display_order")
    .eq("is_active", true)
    .order("display_order", { ascending: true });

  if (!activeAssessments || activeAssessments.length === 0) {
    return { count: 0, titles: [] };
  }

  const ids = activeAssessments.map((a) => a.id);
  const { data: pubVersions } = await supabase
    .from("assessment_versions")
    .select("assessment_id")
    .in("assessment_id", ids)
    .eq("status", "published");

  const pubSet = new Set((pubVersions ?? []).map((v) => v.assessment_id));
  const ready = activeAssessments.filter((a) => pubSet.has(a.id));

  return {
    count: ready.length,
    titles: ready.map((a) => a.title),
  };
}

/**
 * Finalizes an attempt atomically and guarantees parent flow completion is synchronized.
 */
export async function finalizeAttemptWithFlowSync(
  attemptId: string,
  reason: "submitted" | "time_expired",
): Promise<AttemptRow> {
  const finalized = await attemptService.finalizeAttempt(attemptId, reason);
  const supabase = createSupabasePrivilegedClient();

  const { data: fa } = await supabase
    .from("flow_assessments")
    .select("flow_id")
    .eq("id", finalized.flow_assessment_id)
    .maybeSingle();

  if (fa?.flow_id) {
    // Check if all flow_assessments in this flow now have a completed latest attempt
    const { data: allFa } = await supabase
      .from("flow_assessments")
      .select("id, display_order")
      .eq("flow_id", fa.flow_id)
      .order("display_order", { ascending: true });

    if (allFa && allFa.length > 0) {
      const faIds = allFa.map((item) => item.id);
      const { data: allAttempts } = await supabase
        .from("attempts")
        .select("id, flow_assessment_id, status, attempt_number")
        .in("flow_assessment_id", faIds)
        .order("attempt_number", { ascending: false });

      const latestByFa = new Map<string, { status: string }>();
      for (const att of allAttempts ?? []) {
        if (!latestByFa.has(att.flow_assessment_id)) {
          latestByFa.set(att.flow_assessment_id, att);
        }
      }

      const everyStepDone = allFa.every(
        (step) => latestByFa.get(step.id)?.status === "completed",
      );

      if (everyStepDone) {
        const nowIso = new Date().toISOString();
        await supabase
          .from("assessment_flows")
          .update({
            status: "completed",
            started_at: finalized.started_at ?? nowIso,
            completed_at: nowIso,
          })
          .eq("id", fa.flow_id)
          .neq("status", "completed");
      } else {
        // Ensure next unstarted step has an initial attempt ready
        const nextStep = allFa.find((step) => !latestByFa.has(step.id));
        if (nextStep) {
          await supabase
            .from("attempts")
            .insert({
              flow_assessment_id: nextStep.id,
              status: "not_started",
              attempt_number: 1,
            })
            .select("id")
            .maybeSingle();
        }
      }
    }
  }

  return finalized;
}

/**
 * Registers a participant (with Asia/Jakarta server test_date), checks duplicate heuristics,
 * creates an atomic assessment flow with published version snapshot, and returns the flow ID.
 */
export async function registerParticipantAndCreateFlow(
  input: PublicRegisterInput,
): Promise<{
  flowId: string;
  flowStatus: "in_progress" | "pending_verification";
  participantId: string;
}> {
  const supabase = createSupabasePrivilegedClient();

  // 1. Check in-process idempotency cache for immediate duplicate clicks
  if (input.idempotencyKey) {
    const cached = recentRegistrations.get(input.idempotencyKey);
    if (cached && cached.expiresAtMs > Date.now()) {
      const { data: existingFlow } = await supabase
        .from("assessment_flows")
        .select("id, participant_id, status")
        .eq("id", cached.flowId)
        .maybeSingle();

      if (existingFlow) {
        return {
          flowId: existingFlow.id,
          participantId: existingFlow.participant_id,
          flowStatus:
            existingFlow.status === "pending_verification"
              ? "pending_verification"
              : "in_progress",
        };
      }
    }

    // Check DB idempotency_key if migration 0006 has been applied
    const { data: existingParticipant, error: idemErr } = await supabase
      .from("participants")
      .select("id")
      .eq("idempotency_key", input.idempotencyKey)
      .maybeSingle();

    if (!idemErr && existingParticipant) {
      const { data: existingFlow } = await supabase
        .from("assessment_flows")
        .select("id, status")
        .eq("participant_id", existingParticipant.id)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (existingFlow) {
        return {
          flowId: existingFlow.id,
          participantId: existingParticipant.id,
          flowStatus:
            existingFlow.status === "pending_verification"
              ? "pending_verification"
              : "in_progress",
        };
      }
    }
  }

  // 2. Load active assessments that have a published version
  const { data: activeAssessments, error: assError } = await supabase
    .from("assessments")
    .select("*")
    .eq("is_active", true)
    .order("display_order", { ascending: true });

  if (assError) {
    throw new Error(`Gagal memuat assessment aktif: ${assError.message}`);
  }

  if (!activeAssessments || activeAssessments.length === 0) {
    throw new EngineError(
      "NO_ACTIVE_ASSESSMENTS",
      "Saat ini belum ada assessment aktif yang tersedia. Silakan hubungi administrator perusahaan.",
      409,
    );
  }

  const activeIds = activeAssessments.map((a) => a.id);
  const { data: publishedVersions, error: verError } = await supabase
    .from("assessment_versions")
    .select("*")
    .in("assessment_id", activeIds)
    .eq("status", "published");

  if (verError) {
    throw new Error(`Gagal memuat versi published: ${verError.message}`);
  }

  const publishedByAssessmentId = new Map(
    (publishedVersions ?? []).map((v) => [v.assessment_id, v]),
  );

  const orderedSnapshotVersions = activeAssessments
    .map((a) => publishedByAssessmentId.get(a.id))
    .filter((v): v is NonNullable<typeof v> => Boolean(v));

  if (orderedSnapshotVersions.length === 0) {
    throw new EngineError(
      "NO_ACTIVE_ASSESSMENTS",
      "Belum ada versi assessment terpublikasi yang siap dikerjakan. Silakan hubungi administrator perusahaan.",
      409,
    );
  }

  // 3. Heuristic duplicate detection (never treated as proof of identity, never leaks prior PII)
  const serverTestDate = getCurrentBusinessDate();
  const normalizedName = normalizeText(input.fullName);
  const normalizedJob = normalizeText(input.jobPosition);

  const { data: candidates } = await supabase
    .from("participants")
    .select("id, full_name, age, gender, job_position, test_date")
    .ilike("full_name", input.fullName.trim())
    .eq("gender", input.gender)
    .limit(20);

  let possibleDuplicateMatchId: string | null = null;
  const matchingCandidateIds = (candidates ?? [])
    .filter((c) => {
      const sameName = normalizeText(c.full_name) === normalizedName;
      const sameAge = c.age === input.age;
      const sameJob = normalizeText(c.job_position) === normalizedJob;
      return sameName && (sameAge || sameJob);
    })
    .map((c) => c.id);

  if (matchingCandidateIds.length > 0) {
    // Check if any matching candidate has a relevant non-rejected flow on active assessment scope
    const { data: candidateFlows } = await supabase
      .from("assessment_flows")
      .select("id, participant_id, status")
      .in("participant_id", matchingCandidateIds)
      .in("status", ["in_progress", "completed", "pending_verification"]);

    if (candidateFlows && candidateFlows.length > 0) {
      possibleDuplicateMatchId = candidateFlows[0]!.participant_id;
    }
  }

  // 4. Create participant record (with server-generated Asia/Jakarta test_date)
  const baseInsert = {
    full_name: input.fullName.trim(),
    age: input.age,
    gender: input.gender,
    job_position: input.jobPosition.trim(),
    test_date: serverTestDate,
  };

  let participantRow: { id: string } | null = null;

  if (input.idempotencyKey) {
    const withIdem = await supabase
      .from("participants")
      .insert({ ...baseInsert, idempotency_key: input.idempotencyKey })
      .select("id")
      .single();

    const isMissingIdempotencyColumn = Boolean(
      withIdem.error &&
        (withIdem.error.code === "42703" ||
          withIdem.error.code === "PGRST204" ||
          withIdem.error.message.toLowerCase().includes("idempotency_key")),
    );

    if (withIdem.error && withIdem.error.code === "23505") {
      // Concurrent double-submit race after migration 0006 -> reuse existing flow
      const { data: racedParticipant } = await supabase
        .from("participants")
        .select("id")
        .eq("idempotency_key", input.idempotencyKey)
        .maybeSingle();

      if (racedParticipant) {
        const { data: racedFlow } = await supabase
          .from("assessment_flows")
          .select("id, status")
          .eq("participant_id", racedParticipant.id)
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle();

        if (racedFlow) {
          return {
            flowId: racedFlow.id,
            participantId: racedParticipant.id,
            flowStatus:
              racedFlow.status === "pending_verification"
                ? "pending_verification"
                : "in_progress",
          };
        }
      }
    }

    if (isMissingIdempotencyColumn) {
      // Migration 0006 column not applied yet -> fallback cleanly to 0001 schema
      const fallback = await supabase
        .from("participants")
        .insert(baseInsert)
        .select("id")
        .single();
      if (fallback.error || !fallback.data) {
        throw new Error(
          `Gagal menyimpan data peserta: ${fallback.error?.message ?? "Unknown error"}`,
        );
      }
      participantRow = fallback.data;
    } else if (withIdem.error || !withIdem.data) {
      throw new Error(
        `Gagal menyimpan data peserta: ${withIdem.error?.message ?? "Unknown error"}`,
      );
    } else {
      participantRow = withIdem.data;
    }
  } else {
    const res = await supabase
      .from("participants")
      .insert(baseInsert)
      .select("id")
      .single();
    if (res.error || !res.data) {
      throw new Error(
        `Gagal menyimpan data peserta: ${res.error?.message ?? "Unknown error"}`,
      );
    }
    participantRow = res.data;
  }

  const flowStatus: "in_progress" | "pending_verification" =
    possibleDuplicateMatchId ? "pending_verification" : "in_progress";

  // 5. Create individual assessment flow & immutable snapshot of published versions
  const { data: flowRow, error: flowErr } = await supabase
    .from("assessment_flows")
    .insert({
      participant_id: participantRow.id,
      status: flowStatus,
    })
    .select("id")
    .single();

  if (flowErr || !flowRow) {
    throw new Error(
      `Gagal membuat alur assessment: ${flowErr?.message ?? "Unknown error"}`,
    );
  }

  const { data: flowAssessments, error: faErr } = await supabase
    .from("flow_assessments")
    .insert(
      orderedSnapshotVersions.map((ver, index) => ({
        flow_id: flowRow.id,
        assessment_version_id: ver.id,
        display_order: index + 1,
      })),
    )
    .select("id, display_order")
    .order("display_order", { ascending: true });

  if (faErr || !flowAssessments || flowAssessments.length === 0) {
    throw new Error(
      `Gagal membuat snapshot urutan assessment: ${faErr?.message ?? "Unknown error"}`,
    );
  }

  // Create initial attempt (not_started) for the first assessment in the sequence
  const firstStep = flowAssessments[0]!;
  const { error: attemptErr } = await supabase.from("attempts").insert({
    flow_assessment_id: firstStep.id,
    status: "not_started",
    attempt_number: 1,
  });

  if (attemptErr) {
    throw new Error(`Gagal menyiapkan attempt awal: ${attemptErr.message}`);
  }

  // 6. If heuristic duplicate detected, create pending approval request & notify admins
  if (possibleDuplicateMatchId) {
    await supabase.from("approval_requests").insert({
      participant_id: participantRow.id,
      request_type: "possible_duplicate",
      status: "pending",
      reason:
        "Terdeteksi kemiripan heuristik (nama & usia/jabatan) dengan pendaftaran sebelumnya. Memerlukan verifikasi administrator.",
    });

    const { data: admins } = await supabase
      .from("admin_profiles")
      .select("id");
    if (admins && admins.length > 0) {
      await supabase.from("admin_notifications").insert(
        admins.map((admin) => ({
          admin_id: admin.id,
          notification_type: "possible_duplicate" as const,
          title: "Verifikasi Potensi Duplikat Baru",
          message: `Pendaftaran atas nama ${input.fullName.trim()} (${input.jobPosition.trim()}) ditahan untuk verifikasi duplikat.`,
        })),
      );
    }
  }

  if (input.idempotencyKey) {
    recentRegistrations.set(input.idempotencyKey, {
      flowId: flowRow.id,
      flowStatus,
      expiresAtMs: Date.now() + 2 * 60 * 1000,
    });
  }

  return {
    flowId: flowRow.id,
    flowStatus,
    participantId: participantRow.id,
  };
}

function dbAnswerRowToClientValue(
  questionType: QuestionRow["question_type"],
  row: AnswerRow,
): AnswerValue | null {
  switch (questionType) {
    case "disc_pk":
      if (!row.selected_p_option_id && !row.selected_k_option_id) return null;
      return {
        type: "disc",
        mostOptionId: row.selected_p_option_id,
        leastOptionId: row.selected_k_option_id,
      };
    case "single_choice":
      if (!row.selected_option_id) return null;
      return {
        type: "single_choice",
        selectedOptionId: row.selected_option_id,
      };
    case "rating_scale":
      if (row.answer_value === null) return null;
      return {
        type: "rating_scale",
        rating: Number(row.answer_value),
      };
    case "text":
      if (row.answer_text === null) return null;
      return {
        type: "text",
        text: row.answer_text,
      };
  }
}

function isDbAnswerComplete(
  question: QuestionRow,
  answer: AnswerValue | undefined,
): boolean {
  if (!answer) return !question.is_required;
  switch (question.question_type) {
    case "disc_pk":
      return (
        answer.type === "disc" &&
        Boolean(answer.mostOptionId) &&
        Boolean(answer.leastOptionId) &&
        answer.mostOptionId !== answer.leastOptionId
      );
    case "single_choice":
      return answer.type === "single_choice" && Boolean(answer.selectedOptionId);
    case "rating_scale":
      return answer.type === "rating_scale" && Number.isFinite(answer.rating);
    case "text":
      return (
        answer.type === "text" &&
        (!question.is_required || answer.text.trim().length > 0)
      );
  }
}

async function resolveVerifiedFlowFromCookie() {
  const rawToken = await readRecoveryCookieToken();
  if (!rawToken) {
    throw new EngineError(
      "UNAUTHORIZED",
      "Sesi pengerjaan tidak ditemukan pada browser ini.",
      401,
    );
  }

  const session = await recoveryTokenService.validateToken(rawToken);
  if (!session) {
    throw new EngineError(
      "UNAUTHORIZED",
      "Kredensial sesi tidak valid, kedaluwarsa, atau telah dicabut.",
      401,
    );
  }

  return session;
}

/**
 * Hydrates the full participant session strictly from the verified HttpOnly cookie.
 * Enforces server-side deadline expiration on every read and strips scoring_config.
 */
export async function getAuthenticatedParticipantSession(): Promise<ParticipantSessionPayload> {
  const session = await resolveVerifiedFlowFromCookie();
  const { flow } = session;
  const supabase = createSupabasePrivilegedClient();

  const [participantRes, flowAssessmentsRes] = await Promise.all([
    supabase
      .from("participants")
      .select("id, full_name, age, gender, job_position, test_date")
      .eq("id", flow.participant_id)
      .single(),
    supabase
      .from("flow_assessments")
      .select("id, flow_id, assessment_version_id, display_order")
      .eq("flow_id", flow.id)
      .order("display_order", { ascending: true }),
  ]);

  if (participantRes.error || !participantRes.data) {
    throw new EngineError("NOT_FOUND", "Data peserta tidak ditemukan.", 404);
  }

  const flowAssessments = flowAssessmentsRes.data ?? [];
  const faIds = flowAssessments.map((fa) => fa.id);
  const versionIds = flowAssessments.map((fa) => fa.assessment_version_id);

  const [versionsRes, questionsRes, attemptsRes] = await Promise.all([
    versionIds.length > 0
      ? supabase
          .from("assessment_versions")
          .select("*")
          .in("id", versionIds)
      : Promise.resolve({ data: [] }),
    versionIds.length > 0
      ? supabase
          .from("questions")
          .select("*")
          .in("assessment_version_id", versionIds)
          .order("display_order", { ascending: true })
      : Promise.resolve({ data: [] }),
    faIds.length > 0
      ? supabase
          .from("attempts")
          .select("*")
          .in("flow_assessment_id", faIds)
          .order("attempt_number", { ascending: false })
      : Promise.resolve({ data: [] }),
  ]);

  const versions = versionsRes.data ?? [];
  const assessmentIds = [...new Set(versions.map((v) => v.assessment_id))];
  const questions = questionsRes.data ?? [];
  const questionIds = questions.map((q) => q.id);

  // Check and enforce server deadlines on any expired in_progress attempts
  const nowMs = Date.now();
  const latestAttemptByFa = new Map<string, AttemptRow>();
  for (const att of attemptsRes.data ?? []) {
    if (!latestAttemptByFa.has(att.flow_assessment_id)) {
      let effectiveAttempt = att;
      if (
        att.status === "in_progress" &&
        att.deadline_at &&
        new Date(att.deadline_at).getTime() <= nowMs
      ) {
        effectiveAttempt = await finalizeAttemptWithFlowSync(
          att.id,
          "time_expired",
        );
      }
      latestAttemptByFa.set(att.flow_assessment_id, effectiveAttempt);
    }
  }

  // Ensure the active (first non-completed) step has an attempt row ready
  for (const fa of flowAssessments) {
    const existing = latestAttemptByFa.get(fa.id);
    if (!existing) {
      const { data: created } = await supabase
        .from("attempts")
        .insert({
          flow_assessment_id: fa.id,
          status: "not_started",
          attempt_number: 1,
        })
        .select("*")
        .single();
      if (created) {
        latestAttemptByFa.set(fa.id, created);
      }
      break;
    }
    if (existing.status !== "completed") {
      break;
    }
  }

  const activeAttemptIds = [...latestAttemptByFa.values()].map((a) => a.id);

  // Fetch assessments, sanitized options (no scoring_config exposed), and saved answers
  const [assessmentsRes, optionsRes, answersRes, refreshedFlowRes] =
    await Promise.all([
      assessmentIds.length > 0
        ? supabase.from("assessments").select("*").in("id", assessmentIds)
        : Promise.resolve({ data: [] }),
      questionIds.length > 0
        ? supabase
            .from("question_options")
            .select("id, question_id, option_text, display_order")
            .in("question_id", questionIds)
            .order("display_order", { ascending: true })
        : Promise.resolve({ data: [] }),
      activeAttemptIds.length > 0
        ? supabase
            .from("answers")
            .select("*")
            .in("attempt_id", activeAttemptIds)
        : Promise.resolve({ data: [] }),
      supabase
        .from("assessment_flows")
        .select("status")
        .eq("id", flow.id)
        .single(),
    ]);

  const assessmentMap = new Map(
    (assessmentsRes.data ?? []).map((a) => [a.id, a]),
  );
  const versionMap = new Map(versions.map((v) => [v.id, v]));

  const optionsByQuestion = new Map<string, OptionRow[]>();
  for (const opt of optionsRes.data ?? []) {
    const list = optionsByQuestion.get(opt.question_id) ?? [];
    list.push({ ...opt, scoring_config: {} });
    optionsByQuestion.set(opt.question_id, list);
  }

  const questionsByVersion = new Map<string, QuestionRow[]>();
  for (const q of questions) {
    const list = questionsByVersion.get(q.assessment_version_id) ?? [];
    list.push(q);
    questionsByVersion.set(q.assessment_version_id, list);
  }

  const answersByAttempt = new Map<string, AnswerRow[]>();
  for (const ans of answersRes.data ?? []) {
    const list = answersByAttempt.get(ans.attempt_id) ?? [];
    list.push(ans);
    answersByAttempt.set(ans.attempt_id, list);
  }

  const definitions: AssessmentDefinition[] = [];
  const attemptsByVersionId: Record<string, ServerAttemptSnapshot> = {};

  for (const fa of flowAssessments) {
    const version = versionMap.get(fa.assessment_version_id);
    const assessment = version
      ? assessmentMap.get(version.assessment_id)
      : undefined;
    if (!version || !assessment) continue;

    const versionQuestions = questionsByVersion.get(version.id) ?? [];
    const previewDef = mapDbVersionToPreviewDefinition({
      assessment: {
        ...assessment,
        display_order: fa.display_order,
      },
      versions: [
        {
          id: version.id,
          version_number: version.version_number,
          status: version.status,
          published_at: version.published_at,
          created_at: version.created_at,
          question_count: versionQuestions.length,
        },
      ],
      selectedVersion: version,
      questions: versionQuestions.map((q) => ({
        ...q,
        options: optionsByQuestion.get(q.id) ?? [],
      })),
    });

    // Override categoryLabel to clean participant-friendly label (not admin version tag)
    const { hours, minutes } = splitMinutesToHoursAndMinutes(
      assessment.duration_minutes,
    );
    const parsedInst = parseVersionInstructions(version.instructions);
    definitions.push({
      ...previewDef,
      categoryLabel:
        parsedInst.type === "disc"
          ? "Asesmen Perilaku Kerja"
          : "Asesmen Internal",
      timer: {
        enabled: assessment.timer_enabled,
        hours,
        minutes,
      },
    });

    const latestAttempt = latestAttemptByFa.get(fa.id);
    if (latestAttempt) {
      const qTypeById = new Map(
        versionQuestions.map((q) => [q.id, q.question_type]),
      );
      const clientAnswers: Record<string, AnswerValue> = {};
      for (const row of answersByAttempt.get(latestAttempt.id) ?? []) {
        const qType = qTypeById.get(row.question_id);
        if (!qType) continue;
        const mapped = dbAnswerRowToClientValue(qType, row);
        if (mapped) {
          clientAnswers[row.question_id] = mapped;
        }
      }

      const firstUnanswered = versionQuestions.findIndex(
        (q) => !isDbAnswerComplete(q, clientAnswers[q.id]),
      );

      attemptsByVersionId[version.id] = {
        attemptId: latestAttempt.id,
        flowAssessmentId: fa.id,
        assessmentVersionId: version.id,
        attemptNumber: latestAttempt.attempt_number,
        status: latestAttempt.status,
        startedAt: latestAttempt.started_at,
        deadlineAt: latestAttempt.deadline_at,
        completedAt: latestAttempt.completed_at,
        completionReason: latestAttempt.completion_reason,
        answers: clientAnswers,
        firstUnansweredIndex:
          firstUnanswered === -1
            ? Math.max(0, versionQuestions.length - 1)
            : firstUnanswered,
      };
    }
  }

  const firstOpenIdx = definitions.findIndex((def) => {
    const att = attemptsByVersionId[def.id];
    return !att || att.status !== "completed";
  });

  const allCompleted =
    definitions.length > 0 &&
    definitions.every(
      (def) => attemptsByVersionId[def.id]?.status === "completed",
    );

  const effectiveFlowStatus =
    refreshedFlowRes.data?.status ?? flow.status;

  return {
    serverNow: new Date().toISOString(),
    flowId: flow.id,
    flowStatus: effectiveFlowStatus,
    identity: {
      fullName: participantRes.data.full_name,
      age: participantRes.data.age,
      gender: participantRes.data.gender,
      jobPosition: participantRes.data.job_position,
      testDate: participantRes.data.test_date,
    },
    assessments: definitions,
    attemptsByVersionId,
    activeAssessmentIndex:
      firstOpenIdx === -1 ? Math.max(0, definitions.length - 1) : firstOpenIdx,
    allCompleted,
  };
}

async function verifyAttemptOwnership(attemptId: string) {
  const session = await resolveVerifiedFlowFromCookie();
  const { flow } = session;

  if (flow.status === "pending_verification") {
    throw new EngineError(
      "FLOW_PENDING",
      "Pendaftaran Anda masih menunggu verifikasi administrator.",
      403,
    );
  }
  if (flow.status === "rejected") {
    throw new EngineError(
      "FLOW_REJECTED",
      "Akses pengerjaan tidak disetujui. Silakan hubungi administrator.",
      403,
    );
  }

  const supabase = createSupabasePrivilegedClient();
  const { data: attempt, error: attErr } = await supabase
    .from("attempts")
    .select("*")
    .eq("id", attemptId)
    .maybeSingle();

  if (attErr || !attempt) {
    throw new EngineError("NOT_FOUND", "Attempt tidak ditemukan.", 404);
  }

  const { data: flowAssessment, error: faErr } = await supabase
    .from("flow_assessments")
    .select("id, flow_id, assessment_version_id, display_order")
    .eq("id", attempt.flow_assessment_id)
    .maybeSingle();

  if (faErr || !flowAssessment || flowAssessment.flow_id !== flow.id) {
    throw new EngineError(
      "FORBIDDEN",
      "Anda tidak memiliki akses terhadap pengerjaan ini.",
      403,
    );
  }

  return { flow, attempt, flowAssessment };
}

/**
 * Starts an attempt and calculates server-authoritative `started_at` and `deadline_at`.
 */
export async function startParticipantAttempt(attemptId: string): Promise<{
  attempt: AttemptRow;
  serverNow: string;
}> {
  const { flow, attempt, flowAssessment } =
    await verifyAttemptOwnership(attemptId);

  if (attempt.status === "completed") {
    throw new EngineError(
      "ATTEMPT_LOCKED",
      "Assessment ini sudah selesai dan terkunci.",
      409,
    );
  }

  // Enforce sequential order: all previous flow_assessments must be completed
  const supabase = createSupabasePrivilegedClient();
  const { data: priorSteps } = await supabase
    .from("flow_assessments")
    .select("id")
    .eq("flow_id", flow.id)
    .lt("display_order", flowAssessment.display_order);

  if (priorSteps && priorSteps.length > 0) {
    const priorIds = priorSteps.map((s) => s.id);
    const { data: priorAttempts } = await supabase
      .from("attempts")
      .select("flow_assessment_id, status, attempt_number")
      .in("flow_assessment_id", priorIds)
      .order("attempt_number", { ascending: false });

    const latestPrior = new Map<string, string>();
    for (const pa of priorAttempts ?? []) {
      if (!latestPrior.has(pa.flow_assessment_id)) {
        latestPrior.set(pa.flow_assessment_id, pa.status);
      }
    }

    const anyPriorIncomplete = priorIds.some(
      (id) => latestPrior.get(id) !== "completed",
    );
    if (anyPriorIncomplete) {
      throw new EngineError(
        "FORBIDDEN",
        "Selesaikan assessment sebelumnya terlebih dahulu.",
        409,
      );
    }
  }

  const started = await attemptService.startAttemptTimer(attemptId);
  return {
    attempt: started,
    serverNow: new Date().toISOString(),
  };
}

/**
 * Server-validated real autosave with deadline enforcement, cross-version & option
 * validation, DISC P != K check, and revision-based concurrency control.
 */
export async function saveParticipantAnswer(
  attemptId: string,
  input: PublicAutosaveAnswerInput,
): Promise<{
  savedAt: string;
  revision: number;
}> {
  const { attempt, flowAssessment } = await verifyAttemptOwnership(attemptId);

  if (attempt.status === "completed") {
    throw new EngineError(
      "ATTEMPT_LOCKED",
      "Jawaban sudah terkunci karena assessment telah selesai.",
      409,
    );
  }

  if (attempt.status !== "in_progress") {
    throw new EngineError(
      "ATTEMPT_NOT_STARTED",
      "Assessment belum dimulai.",
      409,
    );
  }

  if (
    attempt.deadline_at &&
    new Date(attempt.deadline_at).getTime() <= Date.now()
  ) {
    await finalizeAttemptWithFlowSync(attempt.id, "time_expired");
    throw new EngineError(
      "ATTEMPT_EXPIRED",
      "Batas waktu pengerjaan telah berakhir. Jawaban tersimpan sebelumnya telah dikunci otomatis.",
      409,
    );
  }

  const supabase = createSupabasePrivilegedClient();

  // Verify question belongs to the exact snapshotted assessment_version_id
  const { data: question } = await supabase
    .from("questions")
    .select("*")
    .eq("id", input.questionId)
    .eq("assessment_version_id", flowAssessment.assessment_version_id)
    .maybeSingle();

  if (!question) {
    throw new EngineError(
      "INVALID_ANSWER",
      "Pertanyaan tidak sesuai dengan versi assessment yang sedang dikerjakan.",
      400,
    );
  }

  let selectedOptionId: string | null = null;
  let selectedPOptionId: string | null = null;
  let selectedKOptionId: string | null = null;
  let answerText: string | null = null;
  let answerValue: number | null = null;

  if (question.question_type === "disc_pk") {
    if (input.answer.type !== "disc") {
      throw new EngineError(
        "INVALID_ANSWER",
        "Format jawaban tidak sesuai untuk soal DISC P/K.",
        400,
      );
    }
    const { mostOptionId, leastOptionId } = input.answer;
    if (mostOptionId && leastOptionId && mostOptionId === leastOptionId) {
      throw new EngineError(
        "INVALID_ANSWER",
        "Pilihan P dan K tidak boleh merujuk pernyataan yang sama.",
        400,
      );
    }
    const optionIdsToCheck = [mostOptionId, leastOptionId].filter(
      (id): id is string => Boolean(id),
    );
    if (optionIdsToCheck.length > 0) {
      const { data: validOpts } = await supabase
        .from("question_options")
        .select("id")
        .eq("question_id", question.id)
        .in("id", optionIdsToCheck);

      if ((validOpts ?? []).length !== optionIdsToCheck.length) {
        throw new EngineError(
          "INVALID_ANSWER",
          "Pilihan pernyataan tidak valid untuk pertanyaan ini.",
          400,
        );
      }
    }
    selectedPOptionId = mostOptionId;
    selectedKOptionId = leastOptionId;
  } else if (question.question_type === "single_choice") {
    if (input.answer.type !== "single_choice") {
      throw new EngineError(
        "INVALID_ANSWER",
        "Format jawaban tidak sesuai untuk soal pilihan ganda.",
        400,
      );
    }
    const { data: validOpt } = await supabase
      .from("question_options")
      .select("id")
      .eq("question_id", question.id)
      .eq("id", input.answer.selectedOptionId)
      .maybeSingle();

    if (!validOpt) {
      throw new EngineError(
        "INVALID_ANSWER",
        "Opsi jawaban tidak valid untuk pertanyaan ini.",
        400,
      );
    }
    selectedOptionId = input.answer.selectedOptionId;
  } else if (question.question_type === "rating_scale") {
    if (input.answer.type !== "rating_scale") {
      throw new EngineError(
        "INVALID_ANSWER",
        "Format jawaban tidak sesuai untuk soal skala penilaian.",
        400,
      );
    }
    const cfg =
      question.config &&
      typeof question.config === "object" &&
      !Array.isArray(question.config)
        ? (question.config as Record<string, unknown>)
        : {};
    const min = typeof cfg.min === "number" ? cfg.min : 1;
    const max = typeof cfg.max === "number" ? cfg.max : 5;
    if (input.answer.rating < min || input.answer.rating > max) {
      throw new EngineError(
        "INVALID_ANSWER",
        `Nilai skala harus berada di antara ${min} dan ${max}.`,
        400,
      );
    }
    answerValue = input.answer.rating;
  } else if (question.question_type === "text") {
    if (input.answer.type !== "text") {
      throw new EngineError(
        "INVALID_ANSWER",
        "Format jawaban tidak sesuai untuk soal uraian.",
        400,
      );
    }
    const cfg =
      question.config &&
      typeof question.config === "object" &&
      !Array.isArray(question.config)
        ? (question.config as Record<string, unknown>)
        : {};
    const maxLen = typeof cfg.max_length === "number" ? cfg.max_length : 5000;
    answerText = input.answer.text.slice(0, maxLen);
  }

  // Try atomic revision-checked RPC (migration 0006); fallback cleanly if 0006 not applied yet
  const rpcRes = await supabase.rpc("upsert_attempt_answer", {
    p_attempt_id: attempt.id,
    p_question_id: question.id,
    p_selected_option_id: selectedOptionId,
    p_selected_p_option_id: selectedPOptionId,
    p_selected_k_option_id: selectedKOptionId,
    p_answer_text: answerText,
    p_answer_value: answerValue,
    p_client_revision: input.clientRevision,
  });

  if (rpcRes.error) {
    // PostgreSQL undefined_function (42883) or PostgREST PGRST202 -> fallback to standard upsert
    if (rpcRes.error.code === "42883" || rpcRes.error.code === "PGRST202") {
      const { data: upserted, error: upsertErr } = await supabase
        .from("answers")
        .upsert(
          {
            attempt_id: attempt.id,
            question_id: question.id,
            selected_option_id: selectedOptionId,
            selected_p_option_id: selectedPOptionId,
            selected_k_option_id: selectedKOptionId,
            answer_text: answerText,
            answer_value: answerValue,
          },
          { onConflict: "attempt_id,question_id" },
        )
        .select("updated_at")
        .single();

      if (upsertErr || !upserted) {
        if (upsertErr?.message.toLowerCase().includes("deadline")) {
          await finalizeAttemptWithFlowSync(attempt.id, "time_expired");
          throw new EngineError(
            "ATTEMPT_EXPIRED",
            "Batas waktu pengerjaan telah berakhir.",
            409,
          );
        }
        throw new Error(
          `Gagal menyimpan jawaban: ${upsertErr?.message ?? "Unknown error"}`,
        );
      }

      return {
        savedAt: upserted.updated_at,
        revision: input.clientRevision,
      };
    }

    if (rpcRes.error.message.toLowerCase().includes("deadline")) {
      await finalizeAttemptWithFlowSync(attempt.id, "time_expired");
      throw new EngineError(
        "ATTEMPT_EXPIRED",
        "Batas waktu pengerjaan telah berakhir.",
        409,
      );
    }

    throw new Error(`Gagal menyimpan jawaban: ${rpcRes.error.message}`);
  }

  return {
    savedAt: rpcRes.data?.updated_at ?? new Date().toISOString(),
    revision: rpcRes.data?.client_revision ?? input.clientRevision,
  };
}

/**
 * Atomically submits and locks an attempt after validating required questions
 * (for normal submission) or records `time_expired` when deadline has elapsed.
 */
export async function submitParticipantAttempt(attemptId: string): Promise<{
  attempt: AttemptRow;
  allFlowCompleted: boolean;
  hasNextAssessment: boolean;
  alreadyCompleted: boolean;
}> {
  const { flow, attempt, flowAssessment } =
    await verifyAttemptOwnership(attemptId);

  const supabase = createSupabasePrivilegedClient();

  if (attempt.status === "completed") {
    const { data: refreshedFlow } = await supabase
      .from("assessment_flows")
      .select("status")
      .eq("id", flow.id)
      .single();
    const allDone = refreshedFlow?.status === "completed";
    return {
      attempt,
      allFlowCompleted: allDone,
      hasNextAssessment: !allDone,
      alreadyCompleted: true,
    };
  }

  if (attempt.status !== "in_progress") {
    throw new EngineError(
      "ATTEMPT_NOT_STARTED",
      "Assessment belum dimulai sehingga tidak dapat dikirim.",
      409,
    );
  }

  const isExpired = Boolean(
    attempt.deadline_at &&
      new Date(attempt.deadline_at).getTime() <= Date.now(),
  );

  // For normal submission (not time_expired), strictly validate all required questions
  if (!isExpired) {
    const [questionsRes, answersRes] = await Promise.all([
      supabase
        .from("questions")
        .select("*")
        .eq("assessment_version_id", flowAssessment.assessment_version_id)
        .order("display_order", { ascending: true }),
      supabase.from("answers").select("*").eq("attempt_id", attempt.id),
    ]);

    const questions = questionsRes.data ?? [];
    const answersByQuestion = new Map(
      (answersRes.data ?? []).map((a) => [a.question_id, a]),
    );

    const missingOrders: number[] = [];
    for (const q of questions) {
      if (!q.is_required) continue;
      const row = answersByQuestion.get(q.id);
      const clientVal = row
        ? dbAnswerRowToClientValue(q.question_type, row)
        : null;
      if (!isDbAnswerComplete(q, clientVal ?? undefined)) {
        missingOrders.push(q.display_order);
      }
    }

    if (missingOrders.length > 0) {
      throw new EngineError(
        "INCOMPLETE_REQUIRED",
        `Masih terdapat ${missingOrders.length} pertanyaan wajib yang belum dijawab lengkap (Nomor: ${missingOrders.slice(0, 8).join(", ")}${missingOrders.length > 8 ? ", ..." : ""}).`,
        422,
        { missingOrders },
      );
    }
  }

  const finalized = await finalizeAttemptWithFlowSync(
    attempt.id,
    isExpired ? "time_expired" : "submitted",
  );

  const { data: refreshedFlow } = await supabase
    .from("assessment_flows")
    .select("status")
    .eq("id", flow.id)
    .single();

  const allFlowCompleted = refreshedFlow?.status === "completed";

  // Revoke recovery tokens once the entire participant flow is permanently completed
  if (allFlowCompleted) {
    await recoveryTokenService.revokeFlowTokens(flow.id);
  }

  return {
    attempt: finalized,
    allFlowCompleted,
    hasNextAssessment: !allFlowCompleted,
    alreadyCompleted: false,
  };
}
