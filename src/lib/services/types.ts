import type {
  ApprovalRequestStatus,
  AssessmentFlowStatus,
  AttemptCompletionReason,
  Database,
  Json,
  ParticipantGender,
} from "@/types/database";

export type AssessmentRow = Database["public"]["Tables"]["assessments"]["Row"];
export type AssessmentVersionRow =
  Database["public"]["Tables"]["assessment_versions"]["Row"];
export type QuestionRow = Database["public"]["Tables"]["questions"]["Row"];
export type QuestionOptionRow =
  Database["public"]["Tables"]["question_options"]["Row"];
export type ParticipantRow = Database["public"]["Tables"]["participants"]["Row"];
export type AssessmentFlowRow =
  Database["public"]["Tables"]["assessment_flows"]["Row"];
export type FlowAssessmentRow =
  Database["public"]["Tables"]["flow_assessments"]["Row"];
export type AttemptRow = Database["public"]["Tables"]["attempts"]["Row"];
export type AnswerRow = Database["public"]["Tables"]["answers"]["Row"];
export type ApprovalRequestRow =
  Database["public"]["Tables"]["approval_requests"]["Row"];
export type AuditLogRow = Database["public"]["Tables"]["audit_logs"]["Row"];

export interface ActivePublishedAssessment {
  assessment: AssessmentRow;
  publishedVersion: AssessmentVersionRow;
}

export interface QuestionWithOptions {
  question: QuestionRow;
  options: QuestionOptionRow[];
}

export interface RegisterParticipantInput {
  fullName: string;
  age: number;
  gender: ParticipantGender;
  jobPosition: string;
}

export interface UpsertAnswerInput {
  attemptId: string;
  questionId: string;
  selectedOptionId?: string | null;
  selectedPOptionId?: string | null;
  selectedKOptionId?: string | null;
  answerText?: string | null;
  answerValue?: number | null;
}

export interface ValidatedRecoverySession {
  tokenId: string;
  flow: AssessmentFlowRow;
  expiresAt: string;
}

export interface AssessmentRetrievalService {
  getActivePublishedAssessments(): Promise<ActivePublishedAssessment[]>;
  getVersionQuestions(versionId: string): Promise<QuestionWithOptions[]>;
}

export interface ParticipantRegistrationService {
  registerParticipant(input: RegisterParticipantInput): Promise<ParticipantRow>;
}

export interface AssessmentFlowService {
  createFlowWithPublishedSnapshot(params: {
    participantId: string;
    initialStatus?: Extract<
      AssessmentFlowStatus,
      "in_progress" | "pending_verification"
    >;
  }): Promise<{
    flow: AssessmentFlowRow;
    flowAssessments: FlowAssessmentRow[];
  }>;
}

export interface AttemptService {
  createInitialAttempt(flowAssessmentId: string): Promise<AttemptRow>;
  startAttemptTimer(attemptId: string): Promise<AttemptRow>;
  finalizeAttempt(
    attemptId: string,
    reason: AttemptCompletionReason,
  ): Promise<AttemptRow>;
  finalizeExpiredAttemptsBatch(): Promise<number>;
}

export interface AnswerPersistenceService {
  upsertAnswer(input: UpsertAnswerInput): Promise<AnswerRow>;
}

export interface RecoveryTokenService {
  issueToken(
    flowId: string,
    ttlHours?: number,
  ): Promise<{ rawToken: string; expiresAt: string }>;
  validateToken(rawToken: string): Promise<ValidatedRecoverySession | null>;
  revokeFlowTokens(flowId: string): Promise<void>;
}

export interface DuplicateReviewService {
  createDuplicateRequest(params: {
    participantId: string;
    reason: string;
  }): Promise<ApprovalRequestRow>;
  resolveDuplicateRequest(params: {
    requestId: string;
    adminId: string;
    decision: Extract<ApprovalRequestStatus, "approved" | "rejected">;
    reason?: string;
  }): Promise<ApprovalRequestRow>;
}

export interface RetakeAuthorizationService {
  createRetakeRequest(params: {
    participantId: string;
    relatedAttemptId: string;
    reason: string;
  }): Promise<ApprovalRequestRow>;
  authorizeRetake(params: {
    approvalRequestId: string;
    adminId: string;
    reason?: string;
  }): Promise<AttemptRow>;
}

export interface AuditLogService {
  record(params: {
    adminId?: string | null;
    action: string;
    entityType: string;
    entityId?: string | null;
    metadata?: Record<string, Json>;
  }): Promise<AuditLogRow>;
}
