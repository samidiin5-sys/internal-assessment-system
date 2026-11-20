import "server-only";

import { z } from "zod";
import { hashRecoveryToken, generateRecoveryToken } from "@/lib/security/recovery-token";
import { getCurrentBusinessDate } from "@/lib/security/timezone";
import { createSupabasePrivilegedClient } from "@/lib/supabase/admin";
import type {
  ActivePublishedAssessment,
  AnswerPersistenceService,
  AssessmentFlowService,
  AssessmentRetrievalService,
  AttemptService,
  AuditLogService,
  DuplicateReviewService,
  ParticipantRegistrationService,
  QuestionWithOptions,
  RecoveryTokenService,
  RegisterParticipantInput,
  RetakeAuthorizationService,
  UpsertAnswerInput,
  ValidatedRecoverySession,
} from "@/lib/services/types";
import type { Json } from "@/types/database";

const registerParticipantSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  age: z.number().int().min(15).max(100),
  gender: z.enum(["Laki-laki", "Perempuan"]),
  jobPosition: z.string().trim().min(2).max(120),
});

const upsertAnswerSchema = z
  .object({
    attemptId: z.string().uuid(),
    questionId: z.string().uuid(),
    selectedOptionId: z.string().uuid().nullable().optional(),
    selectedPOptionId: z.string().uuid().nullable().optional(),
    selectedKOptionId: z.string().uuid().nullable().optional(),
    answerText: z.string().max(5000).nullable().optional(),
    answerValue: z.number().finite().nullable().optional(),
  })
  .refine(
    (data) =>
      !data.selectedPOptionId ||
      !data.selectedKOptionId ||
      data.selectedPOptionId !== data.selectedKOptionId,
    {
      message: "DISC P and K options must refer to different statements.",
    },
  );

const SENSITIVE_AUDIT_KEYS = new Set([
  "password",
  "token",
  "rawtoken",
  "secret",
  "authorization",
  "cookie",
  "service_role_key",
]);

/**
 * Strips any potentially sensitive keys before persisting metadata to audit_logs.
 */
export function sanitizeAuditMetadata(
  metadata: Record<string, Json> = {},
): Record<string, Json> {
  const sanitized: Record<string, Json> = {};

  for (const [key, value] of Object.entries(metadata)) {
    if (SENSITIVE_AUDIT_KEYS.has(key.toLowerCase())) {
      continue;
    }
    sanitized[key] = value;
  }

  return sanitized;
}

export const assessmentRetrievalService: AssessmentRetrievalService = {
  async getActivePublishedAssessments(): Promise<ActivePublishedAssessment[]> {
    const supabase = createSupabasePrivilegedClient();

    const { data: assessments, error: assessmentError } = await supabase
      .from("assessments")
      .select("*")
      .eq("is_active", true)
      .order("display_order", { ascending: true });

    if (assessmentError) {
      throw new Error(
        `Failed to fetch active assessments: ${assessmentError.message}`,
      );
    }

    if (!assessments || assessments.length === 0) {
      return [];
    }

    const assessmentIds = assessments.map((item) => item.id);
    const { data: versions, error: versionError } = await supabase
      .from("assessment_versions")
      .select("*")
      .in("assessment_id", assessmentIds)
      .eq("status", "published");

    if (versionError) {
      throw new Error(
        `Failed to fetch published assessment versions: ${versionError.message}`,
      );
    }

    const versionByAssessment = new Map(
      (versions ?? []).map((version) => [version.assessment_id, version]),
    );

    const results: ActivePublishedAssessment[] = [];
    for (const assessment of assessments) {
      const publishedVersion = versionByAssessment.get(assessment.id);
      if (publishedVersion) {
        results.push({ assessment, publishedVersion });
      }
    }

    return results;
  },

  async getVersionQuestions(versionId: string): Promise<QuestionWithOptions[]> {
    const validVersionId = z.string().uuid().parse(versionId);
    const supabase = createSupabasePrivilegedClient();

    const { data: questions, error: qError } = await supabase
      .from("questions")
      .select("*")
      .eq("assessment_version_id", validVersionId)
      .order("display_order", { ascending: true });

    if (qError) {
      throw new Error(`Failed to fetch version questions: ${qError.message}`);
    }

    if (!questions || questions.length === 0) {
      return [];
    }

    const questionIds = questions.map((q) => q.id);
    const { data: options, error: optError } = await supabase
      .from("question_options")
      .select("*")
      .in("question_id", questionIds)
      .order("display_order", { ascending: true });

    if (optError) {
      throw new Error(`Failed to fetch question options: ${optError.message}`);
    }

    const optionsByQuestion = new Map<string, QuestionWithOptions["options"]>();
    for (const option of options ?? []) {
      const list = optionsByQuestion.get(option.question_id) ?? [];
      list.push(option);
      optionsByQuestion.set(option.question_id, list);
    }

    return questions.map((question) => ({
      question,
      options: optionsByQuestion.get(question.id) ?? [],
    }));
  },
};

export const participantRegistrationService: ParticipantRegistrationService = {
  async registerParticipant(input: RegisterParticipantInput) {
    const parsed = registerParticipantSchema.parse(input);
    const supabase = createSupabasePrivilegedClient();
    const serverTestDate = getCurrentBusinessDate();

    const { data, error } = await supabase
      .from("participants")
      .insert({
        full_name: parsed.fullName,
        age: parsed.age,
        gender: parsed.gender,
        job_position: parsed.jobPosition,
        test_date: serverTestDate,
      })
      .select("*")
      .single();

    if (error || !data) {
      throw new Error(
        `Failed to register participant: ${error?.message ?? "Unknown error"}`,
      );
    }

    return data;
  },
};

export const assessmentFlowService: AssessmentFlowService = {
  async createFlowWithPublishedSnapshot({
    participantId,
    initialStatus = "in_progress",
  }) {
    const validParticipantId = z.string().uuid().parse(participantId);
    const activePublished =
      await assessmentRetrievalService.getActivePublishedAssessments();

    if (activePublished.length === 0) {
      throw new Error("No active published assessments are configured.");
    }

    const supabase = createSupabasePrivilegedClient();
    const { data: flow, error: flowError } = await supabase
      .from("assessment_flows")
      .insert({
        participant_id: validParticipantId,
        status: initialStatus,
      })
      .select("*")
      .single();

    if (flowError || !flow) {
      throw new Error(
        `Failed to create assessment flow: ${flowError?.message ?? "Unknown error"}`,
      );
    }

    const snapshotRows = activePublished.map((item, idx) => ({
      flow_id: flow.id,
      assessment_version_id: item.publishedVersion.id,
      display_order: idx + 1,
    }));

    const { data: flowAssessments, error: faError } = await supabase
      .from("flow_assessments")
      .insert(snapshotRows)
      .select("*")
      .order("display_order", { ascending: true });

    if (faError || !flowAssessments) {
      throw new Error(
        `Failed to snapshot flow assessments: ${faError?.message ?? "Unknown error"}`,
      );
    }

    return { flow, flowAssessments };
  },
};

export const attemptService: AttemptService = {
  async createInitialAttempt(flowAssessmentId: string) {
    const validId = z.string().uuid().parse(flowAssessmentId);
    const supabase = createSupabasePrivilegedClient();

    const { data, error } = await supabase
      .from("attempts")
      .insert({
        flow_assessment_id: validId,
        status: "not_started",
        attempt_number: 1,
      })
      .select("*")
      .single();

    if (error || !data) {
      throw new Error(
        `Failed to create attempt: ${error?.message ?? "Unknown error"}`,
      );
    }

    return data;
  },

  async startAttemptTimer(attemptId: string) {
    const validId = z.string().uuid().parse(attemptId);
    const supabase = createSupabasePrivilegedClient();

    const { data, error } = await supabase.rpc("start_attempt_server_timer", {
      p_attempt_id: validId,
    });

    if (error || !data) {
      throw new Error(
        `Failed to start attempt timer: ${error?.message ?? "Unknown error"}`,
      );
    }

    return data;
  },

  async finalizeAttempt(attemptId: string, reason) {
    const validId = z.string().uuid().parse(attemptId);
    const supabase = createSupabasePrivilegedClient();

    const { data, error } = await supabase.rpc("finalize_attempt", {
      p_attempt_id: validId,
      p_reason: reason,
    });

    if (error || !data) {
      throw new Error(
        `Failed to finalize attempt: ${error?.message ?? "Unknown error"}`,
      );
    }

    return data;
  },

  async finalizeExpiredAttemptsBatch() {
    const supabase = createSupabasePrivilegedClient();
    const { data, error } = await supabase.rpc("finalize_expired_attempts");

    if (error) {
      throw new Error(
        `Failed to finalize expired attempts batch: ${error.message}`,
      );
    }

    return typeof data === "number" ? data : 0;
  },
};

export const answerPersistenceService: AnswerPersistenceService = {
  async upsertAnswer(input: UpsertAnswerInput) {
    const parsed = upsertAnswerSchema.parse(input);
    const supabase = createSupabasePrivilegedClient();

    const { data, error } = await supabase
      .from("answers")
      .upsert(
        {
          attempt_id: parsed.attemptId,
          question_id: parsed.questionId,
          selected_option_id: parsed.selectedOptionId ?? null,
          selected_p_option_id: parsed.selectedPOptionId ?? null,
          selected_k_option_id: parsed.selectedKOptionId ?? null,
          answer_text: parsed.answerText ?? null,
          answer_value: parsed.answerValue ?? null,
        },
        { onConflict: "attempt_id,question_id" },
      )
      .select("*")
      .single();

    if (error || !data) {
      throw new Error(
        `Failed to persist answer: ${error?.message ?? "Unknown error"}`,
      );
    }

    return data;
  },
};

export const recoveryTokenService: RecoveryTokenService = {
  async issueToken(flowId: string, ttlHours: number = 72) {
    const validFlowId = z.string().uuid().parse(flowId);
    const safeTtlHours = Math.min(Math.max(ttlHours, 1), 24 * 14);
    const { rawToken, tokenHash } = generateRecoveryToken();
    const expiresAt = new Date(
      Date.now() + safeTtlHours * 60 * 60 * 1000,
    ).toISOString();

    const supabase = createSupabasePrivilegedClient();
    const { error } = await supabase.from("recovery_tokens").insert({
      flow_id: validFlowId,
      token_hash: tokenHash,
      expires_at: expiresAt,
    });

    if (error) {
      throw new Error(`Failed to issue recovery token: ${error.message}`);
    }

    return { rawToken, expiresAt };
  },

  async validateToken(rawToken: string): Promise<ValidatedRecoverySession | null> {
    const trimmed = rawToken.trim();
    if (trimmed.length < 16) {
      return null;
    }

    const tokenHash = hashRecoveryToken(trimmed);
    const supabase = createSupabasePrivilegedClient();

    const { data: tokenRow, error: tokenError } = await supabase
      .from("recovery_tokens")
      .select("id, flow_id, expires_at, revoked_at")
      .eq("token_hash", tokenHash)
      .maybeSingle();

    if (tokenError || !tokenRow) {
      return null;
    }

    if (tokenRow.revoked_at !== null) {
      return null;
    }

    if (new Date(tokenRow.expires_at).getTime() <= Date.now()) {
      return null;
    }

    const { data: flow, error: flowError } = await supabase
      .from("assessment_flows")
      .select("*")
      .eq("id", tokenRow.flow_id)
      .maybeSingle();

    if (flowError || !flow) {
      return null;
    }

    return {
      tokenId: tokenRow.id,
      flow,
      expiresAt: tokenRow.expires_at,
    };
  },

  async revokeFlowTokens(flowId: string) {
    const validFlowId = z.string().uuid().parse(flowId);
    const supabase = createSupabasePrivilegedClient();

    const { error } = await supabase
      .from("recovery_tokens")
      .update({ revoked_at: new Date().toISOString() })
      .eq("flow_id", validFlowId)
      .is("revoked_at", null);

    if (error) {
      throw new Error(`Failed to revoke recovery tokens: ${error.message}`);
    }
  },
};

export const duplicateReviewService: DuplicateReviewService = {
  async createDuplicateRequest({ participantId, reason }) {
    const validParticipantId = z.string().uuid().parse(participantId);
    const supabase = createSupabasePrivilegedClient();

    const { data, error } = await supabase
      .from("approval_requests")
      .insert({
        participant_id: validParticipantId,
        request_type: "possible_duplicate",
        status: "pending",
        reason: reason.trim(),
      })
      .select("*")
      .single();

    if (error || !data) {
      throw new Error(
        `Failed to create duplicate review request: ${error?.message ?? "Unknown error"}`,
      );
    }

    return data;
  },

  async resolveDuplicateRequest({ requestId, adminId, decision, reason }) {
    const validRequestId = z.string().uuid().parse(requestId);
    const validAdminId = z.string().uuid().parse(adminId);
    const supabase = createSupabasePrivilegedClient();

    const { data, error } = await supabase
      .from("approval_requests")
      .update({
        status: decision,
        reviewed_by: validAdminId,
        reviewed_at: new Date().toISOString(),
        ...(reason !== undefined ? { reason: reason.trim() } : {}),
      })
      .eq("id", validRequestId)
      .eq("request_type", "possible_duplicate")
      .eq("status", "pending")
      .select("*")
      .single();

    if (error || !data) {
      throw new Error(
        `Failed to resolve duplicate review request: ${error?.message ?? "Unknown error"}`,
      );
    }

    return data;
  },
};

export const retakeAuthorizationService: RetakeAuthorizationService = {
  async createRetakeRequest({ participantId, relatedAttemptId, reason }) {
    const validParticipantId = z.string().uuid().parse(participantId);
    const validAttemptId = z.string().uuid().parse(relatedAttemptId);
    const supabase = createSupabasePrivilegedClient();

    const { data, error } = await supabase
      .from("approval_requests")
      .insert({
        participant_id: validParticipantId,
        related_attempt_id: validAttemptId,
        request_type: "retake",
        status: "pending",
        reason: reason.trim(),
      })
      .select("*")
      .single();

    if (error || !data) {
      throw new Error(
        `Failed to create retake request: ${error?.message ?? "Unknown error"}`,
      );
    }

    return data;
  },

  async authorizeRetake({ approvalRequestId, adminId, reason = "" }) {
    const validRequestId = z.string().uuid().parse(approvalRequestId);
    const validAdminId = z.string().uuid().parse(adminId);
    const supabase = createSupabasePrivilegedClient();

    const { data, error } = await supabase.rpc("authorize_retake_attempt", {
      p_approval_request_id: validRequestId,
      p_admin_id: validAdminId,
      p_reason: reason.trim(),
    });

    if (error || !data) {
      throw new Error(
        `Failed to authorize retake: ${error?.message ?? "Unknown error"}`,
      );
    }

    return data;
  },
};

export const auditLogService: AuditLogService = {
  async record({ adminId = null, action, entityType, entityId = null, metadata }) {
    const supabase = createSupabasePrivilegedClient();

    const { data, error } = await supabase
      .from("audit_logs")
      .insert({
        admin_id: adminId,
        action: action.trim(),
        entity_type: entityType.trim(),
        entity_id: entityId,
        metadata: sanitizeAuditMetadata(metadata),
      })
      .select("*")
      .single();

    if (error || !data) {
      throw new Error(
        `Failed to write audit log: ${error?.message ?? "Unknown error"}`,
      );
    }

    return data;
  },
};
