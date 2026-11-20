import "server-only";

import type { NextResponse } from "next/server";
import { isSupabasePrivilegedConfigured } from "@/lib/config/env";
import {
  attachRecoveryCookie,
  readRecoveryCookieToken,
} from "@/lib/security/recovery-cookie";
import { recoveryTokenService } from "@/lib/services/foundation";
import { finalizeAttemptWithFlowSync } from "@/lib/services/participant-engine";
import { createSupabasePrivilegedClient } from "@/lib/supabase/admin";

export type AutoResumeStatus =
  | "resumable"
  | "pending_verification"
  | "locked_or_completed"
  | "invalid_or_revoked"
  | "no_credential"
  | "backend_unconfigured";

export interface AutoResumeResolution {
  status: AutoResumeStatus;
  clearCookie: boolean;
  targetPath?: "/assessment/instructions" | "/assessment/test";
  flowId?: string;
  activeFlowAssessmentId?: string;
  activeAttemptId?: string;
  attemptStatus?: "not_started" | "in_progress";
  deadlineAt?: string | null;
  remainingSeconds?: number | null;
}

/**
 * Issues a new cryptographically random recovery token (only its SHA-256 hash is
 * persisted in `recovery_tokens`) and attaches it to the response as an HttpOnly,
 * Secure, SameSite cookie.
 */
export async function issueRecoverySessionCookie(
  response: NextResponse,
  flowId: string,
  ttlHours: number = 72,
): Promise<{ expiresAt: string }> {
  const { rawToken, expiresAt } = await recoveryTokenService.issueToken(
    flowId,
    ttlHours,
  );
  attachRecoveryCookie(response, rawToken, expiresAt);
  return { expiresAt };
}

/**
 * Server-authoritative Auto Resume resolution:
 * - Validates ONLY via the HttpOnly cookie credential hashed against `recovery_tokens`.
 * - Never restores a session using participant name, age, or job position.
 * - Enforces server-side deadline expiration without resetting any active timer.
 * - Rejects completed, expired, rejected, or revoked flows so answers remain locked.
 */
export async function resolveServerAutoResume(): Promise<AutoResumeResolution> {
  const rawToken = await readRecoveryCookieToken();

  if (!rawToken) {
    return {
      status: isSupabasePrivilegedConfigured()
        ? "no_credential"
        : "backend_unconfigured",
      clearCookie: false,
    };
  }

  if (!isSupabasePrivilegedConfigured()) {
    return {
      status: "backend_unconfigured",
      clearCookie: false,
    };
  }

  const session = await recoveryTokenService.validateToken(rawToken);
  if (!session) {
    return {
      status: "invalid_or_revoked",
      clearCookie: true,
    };
  }

  const { flow } = session;

  if (flow.status === "pending_verification") {
    return {
      status: "pending_verification",
      clearCookie: false,
    };
  }

  if (flow.status === "completed" || flow.status === "rejected") {
    await recoveryTokenService.revokeFlowTokens(flow.id);
    return {
      status: "locked_or_completed",
      clearCookie: true,
    };
  }

  const supabase = createSupabasePrivilegedClient();

  const { data: flowAssessments, error: faError } = await supabase
    .from("flow_assessments")
    .select("id, display_order")
    .eq("flow_id", flow.id)
    .order("display_order", { ascending: true });

  if (faError || !flowAssessments || flowAssessments.length === 0) {
    return {
      status: "invalid_or_revoked",
      clearCookie: true,
    };
  }

  const flowAssessmentIds = flowAssessments.map((item) => item.id);
  const { data: attempts, error: attemptError } = await supabase
    .from("attempts")
    .select(
      "id, flow_assessment_id, status, deadline_at, attempt_number, completion_reason",
    )
    .in("flow_assessment_id", flowAssessmentIds)
    .order("attempt_number", { ascending: false });

  if (attemptError) {
    throw new Error(`Failed to inspect flow attempts: ${attemptError.message}`);
  }

  const latestAttemptByFlowAssessment = new Map<
    string,
    NonNullable<typeof attempts>[number]
  >();
  for (const attempt of attempts ?? []) {
    if (!latestAttemptByFlowAssessment.has(attempt.flow_assessment_id)) {
      latestAttemptByFlowAssessment.set(attempt.flow_assessment_id, attempt);
    }
  }

  const nowMs = Date.now();

  for (const fa of flowAssessments) {
    const latest = latestAttemptByFlowAssessment.get(fa.id);

    // Not yet created attempt for this assessment step -> resume at instructions.
    if (!latest) {
      return {
        status: "resumable",
        clearCookie: false,
        targetPath: "/assessment/instructions",
        flowId: flow.id,
        activeFlowAssessmentId: fa.id,
        attemptStatus: "not_started",
        deadlineAt: null,
        remainingSeconds: null,
      };
    }

    if (latest.status === "not_started") {
      return {
        status: "resumable",
        clearCookie: false,
        targetPath: "/assessment/instructions",
        flowId: flow.id,
        activeFlowAssessmentId: fa.id,
        activeAttemptId: latest.id,
        attemptStatus: "not_started",
        deadlineAt: null,
        remainingSeconds: null,
      };
    }

    if (latest.status === "in_progress") {
      // Enforce server deadline: never reset timer; finalize atomically if expired.
      if (latest.deadline_at) {
        const deadlineMs = new Date(latest.deadline_at).getTime();
        if (deadlineMs <= nowMs) {
          await finalizeAttemptWithFlowSync(latest.id, "time_expired");
          continue;
        }

        const remainingSeconds = Math.max(
          0,
          Math.floor((deadlineMs - nowMs) / 1000),
        );

        return {
          status: "resumable",
          clearCookie: false,
          targetPath: "/assessment/test",
          flowId: flow.id,
          activeFlowAssessmentId: fa.id,
          activeAttemptId: latest.id,
          attemptStatus: "in_progress",
          deadlineAt: latest.deadline_at,
          remainingSeconds,
        };
      }

      return {
        status: "resumable",
        clearCookie: false,
        targetPath: "/assessment/test",
        flowId: flow.id,
        activeFlowAssessmentId: fa.id,
        activeAttemptId: latest.id,
        attemptStatus: "in_progress",
        deadlineAt: null,
        remainingSeconds: null,
      };
    }
  }

  // All assessments in this flow are completed or time-expired -> lock & revoke.
  await recoveryTokenService.revokeFlowTokens(flow.id);
  return {
    status: "locked_or_completed",
    clearCookie: true,
  };
}
