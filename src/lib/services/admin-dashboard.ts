import "server-only";

import { createSupabasePrivilegedClient } from "@/lib/supabase/admin";
import type { ScoringMode } from "@/types/database";

export interface DashboardMetrics {
  /** Jumlah peserta unik yang tercatat pada tabel participants */
  totalParticipants: number;
  /** Jumlah attempt pengerjaan yang berstatus in_progress */
  inProgressAttempts: number;
  /** Jumlah attempt yang selesai secara normal (completion_reason = 'submitted') */
  completedSubmittedAttempts: number;
  /** Jumlah attempt yang selesai karena waktu habis (completion_reason = 'time_expired') */
  timeExpiredAttempts: number;
  /** Jumlah permintaan verifikasi duplikat & izin tes ulang berstatus pending */
  pendingVerifications: number;
}

export interface RecentActivityItem {
  id: string;
  action: string;
  entityType: string;
  adminName: string | null;
  createdAt: string;
}

export interface RecentCompletionItem {
  attemptId: string;
  participantId: string;
  participantName: string;
  jobPosition: string;
  assessmentTitle: string;
  completionReason: "submitted" | "time_expired";
  completedAt: string;
}

export interface ActiveAssessmentSummaryItem {
  id: string;
  title: string;
  displayOrder: number;
  timerEnabled: boolean;
  durationMinutes: number | null;
  scoringMode: ScoringMode;
  publishedVersionNumber: number | null;
  publishedQuestionCount: number;
}

export interface AdminDashboardOverview {
  metrics: DashboardMetrics;
  recentActivities: RecentActivityItem[];
  recentCompletions: RecentCompletionItem[];
  activeAssessments: ActiveAssessmentSummaryItem[];
}

export async function getAdminDashboardOverview(): Promise<AdminDashboardOverview> {
  const supabase = createSupabasePrivilegedClient();

  const [
    participantsCountRes,
    inProgressRes,
    submittedRes,
    expiredRes,
    pendingApprovalRes,
    pendingFlowsRes,
    auditLogsRes,
    adminsRes,
    recentAttemptsRes,
    activeAssessmentsRes,
  ] = await Promise.all([
    supabase
      .from("participants")
      .select("id", { count: "exact", head: true }),
    supabase
      .from("attempts")
      .select("id", { count: "exact", head: true })
      .eq("status", "in_progress"),
    supabase
      .from("attempts")
      .select("id", { count: "exact", head: true })
      .eq("status", "completed")
      .eq("completion_reason", "submitted"),
    supabase
      .from("attempts")
      .select("id", { count: "exact", head: true })
      .eq("status", "completed")
      .eq("completion_reason", "time_expired"),
    supabase
      .from("approval_requests")
      .select("id", { count: "exact", head: true })
      .eq("status", "pending"),
    supabase
      .from("assessment_flows")
      .select("id", { count: "exact", head: true })
      .eq("status", "pending_verification"),
    supabase
      .from("audit_logs")
      .select("id, admin_id, action, entity_type, created_at")
      .order("created_at", { ascending: false })
      .limit(8),
    supabase.from("admin_profiles").select("id, name"),
    supabase
      .from("attempts")
      .select(
        "id, flow_assessment_id, completion_reason, completed_at",
      )
      .eq("status", "completed")
      .not("completed_at", "is", null)
      .order("completed_at", { ascending: false })
      .limit(6),
    supabase
      .from("assessments")
      .select(
        "id, title, display_order, timer_enabled, duration_minutes, scoring_mode",
      )
      .eq("is_active", true)
      .order("display_order", { ascending: true }),
  ]);

  const adminNameById = new Map(
    (adminsRes.data ?? []).map((admin) => [admin.id, admin.name]),
  );

  const recentActivities: RecentActivityItem[] = (auditLogsRes.data ?? []).map(
    (row) => ({
      id: row.id,
      action: row.action,
      entityType: row.entity_type,
      adminName: row.admin_id ? (adminNameById.get(row.admin_id) ?? "Admin") : "Sistem",
      createdAt: row.created_at,
    }),
  );

  // Hydrate recent completions from normalized relations
  const recentCompletions: RecentCompletionItem[] = [];
  const completedAttempts = recentAttemptsRes.data ?? [];
  if (completedAttempts.length > 0) {
    const faIds = [...new Set(completedAttempts.map((a) => a.flow_assessment_id))];
    const { data: faRows } = await supabase
      .from("flow_assessments")
      .select("id, flow_id, assessment_version_id")
      .in("id", faIds);

    const flowIds = [...new Set((faRows ?? []).map((fa) => fa.flow_id))];
    const versionIds = [
      ...new Set((faRows ?? []).map((fa) => fa.assessment_version_id)),
    ];

    const [flowsRes, versionsRes] = await Promise.all([
      flowIds.length > 0
        ? supabase
            .from("assessment_flows")
            .select("id, participant_id")
            .in("id", flowIds)
        : Promise.resolve({ data: [] }),
      versionIds.length > 0
        ? supabase
            .from("assessment_versions")
            .select("id, assessment_id")
            .in("id", versionIds)
        : Promise.resolve({ data: [] }),
    ]);

    const participantIds = [
      ...new Set((flowsRes.data ?? []).map((f) => f.participant_id)),
    ];
    const assessmentIds = [
      ...new Set((versionsRes.data ?? []).map((v) => v.assessment_id)),
    ];

    const [participantsRes, assessmentsRes] = await Promise.all([
      participantIds.length > 0
        ? supabase
            .from("participants")
            .select("id, full_name, job_position")
            .in("id", participantIds)
        : Promise.resolve({ data: [] }),
      assessmentIds.length > 0
        ? supabase
            .from("assessments")
            .select("id, title")
            .in("id", assessmentIds)
        : Promise.resolve({ data: [] }),
    ]);

    const faMap = new Map((faRows ?? []).map((fa) => [fa.id, fa]));
    const flowMap = new Map((flowsRes.data ?? []).map((f) => [f.id, f]));
    const versionMap = new Map((versionsRes.data ?? []).map((v) => [v.id, v]));
    const participantMap = new Map(
      (participantsRes.data ?? []).map((p) => [p.id, p]),
    );
    const assessmentMap = new Map(
      (assessmentsRes.data ?? []).map((a) => [a.id, a]),
    );

    for (const attempt of completedAttempts) {
      const fa = faMap.get(attempt.flow_assessment_id);
      const flow = fa ? flowMap.get(fa.flow_id) : undefined;
      const participant = flow ? participantMap.get(flow.participant_id) : undefined;
      const version = fa ? versionMap.get(fa.assessment_version_id) : undefined;
      const assessment = version ? assessmentMap.get(version.assessment_id) : undefined;

      if (participant && assessment && attempt.completed_at && attempt.completion_reason) {
        recentCompletions.push({
          attemptId: attempt.id,
          participantId: participant.id,
          participantName: participant.full_name,
          jobPosition: participant.job_position,
          assessmentTitle: assessment.title,
          completionReason: attempt.completion_reason,
          completedAt: attempt.completed_at,
        });
      }
    }
  }

  // Hydrate active assessments summary with published version & question counts
  const activeAssessments: ActiveAssessmentSummaryItem[] = [];
  const activeRows = activeAssessmentsRes.data ?? [];
  if (activeRows.length > 0) {
    const activeIds = activeRows.map((a) => a.id);
    const { data: publishedVersions } = await supabase
      .from("assessment_versions")
      .select("id, assessment_id, version_number")
      .in("assessment_id", activeIds)
      .eq("status", "published");

    const publishedVersionIds = (publishedVersions ?? []).map((v) => v.id);
    const { data: questionRows } =
      publishedVersionIds.length > 0
        ? await supabase
            .from("questions")
            .select("id, assessment_version_id")
            .in("assessment_version_id", publishedVersionIds)
        : { data: [] };

    const countByVersionId = new Map<string, number>();
    for (const q of questionRows ?? []) {
      countByVersionId.set(
        q.assessment_version_id,
        (countByVersionId.get(q.assessment_version_id) ?? 0) + 1,
      );
    }

    const versionByAssessmentId = new Map(
      (publishedVersions ?? []).map((v) => [v.assessment_id, v]),
    );

    for (const item of activeRows) {
      const pub = versionByAssessmentId.get(item.id);
      activeAssessments.push({
        id: item.id,
        title: item.title,
        displayOrder: item.display_order,
        timerEnabled: item.timer_enabled,
        durationMinutes: item.duration_minutes,
        scoringMode: item.scoring_mode,
        publishedVersionNumber: pub?.version_number ?? null,
        publishedQuestionCount: pub ? (countByVersionId.get(pub.id) ?? 0) : 0,
      });
    }
  }

  const pendingVerifications =
    (pendingApprovalRes.count ?? 0) > 0
      ? (pendingApprovalRes.count ?? 0)
      : (pendingFlowsRes.count ?? 0);

  return {
    metrics: {
      totalParticipants: participantsCountRes.count ?? 0,
      inProgressAttempts: inProgressRes.count ?? 0,
      completedSubmittedAttempts: submittedRes.count ?? 0,
      timeExpiredAttempts: expiredRes.count ?? 0,
      pendingVerifications,
    },
    recentActivities,
    recentCompletions,
    activeAssessments,
  };
}
