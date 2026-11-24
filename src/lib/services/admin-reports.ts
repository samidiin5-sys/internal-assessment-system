import "server-only";

import {
  listParticipantsWithAttempts,
  type ParticipantListItem,
} from "@/lib/services/admin-participants";
import { createSupabasePrivilegedClient } from "@/lib/supabase/admin";

export interface ReportParticipantOption {
  id: string;
  fullName: string;
  jobPosition: string;
  testDate: string;
}

export interface ReportsFoundationData {
  items: ParticipantListItem[];
  totalCount: number;
  assessments: Array<{ id: string; title: string }>;
  jobPositions: string[];
  participants: ReportParticipantOption[];
  summary: {
    uniqueParticipants: number;
    totalAttempts: number;
    submittedCount: number;
    timeExpiredCount: number;
    inProgressCount: number;
    pendingVerificationCount: number;
    totalAnsweredResponses: number;
  };
}

/**
 * Queries real participant attempt summaries from Supabase for `/admin/reports`
 * with assessment, job position, status, and date-range filters, keeping unique participant counts
 * strictly distinct from attempt counts.
 */
export async function getReportsFoundationData(params: {
  assessmentId?: string;
  jobPosition?: string;
  status?: string;
  startDate?: string;
  endDate?: string;
}): Promise<ReportsFoundationData> {
  const supabase = createSupabasePrivilegedClient();

  const [result, participantsListRes] = await Promise.all([
    listParticipantsWithAttempts({
      assessmentId: params.assessmentId,
      jobPosition: params.jobPosition,
      status: params.status,
      startDate: params.startDate,
      endDate: params.endDate,
      page: 1,
      pageSize: 100,
    }),
    supabase
      .from("participants")
      .select("id, full_name, job_position, test_date")
      .order("created_at", { ascending: false })
      .limit(300),
  ]);

  const dateFiltered = result.items;

  const uniqueParticipantIds = new Set<string>();
  let totalAttempts = 0;
  let submittedCount = 0;
  let timeExpiredCount = 0;
  let inProgressCount = 0;
  let pendingVerificationCount = 0;
  let totalAnsweredResponses = 0;

  for (const row of dateFiltered) {
    uniqueParticipantIds.add(row.participantId);
    if (row.status === "pending_verification") {
      pendingVerificationCount += 1;
    } else {
      totalAttempts += 1;
    }
    if (row.status === "submitted") submittedCount += 1;
    if (row.status === "time_expired") timeExpiredCount += 1;
    if (row.status === "in_progress") inProgressCount += 1;
    totalAnsweredResponses += row.answeredCount;
  }

  return {
    items: dateFiltered,
    totalCount: dateFiltered.length,
    assessments: result.assessmentsFilterOptions,
    jobPositions: result.jobPositionFilterOptions,
    participants: (participantsListRes.data ?? []).map((p) => ({
      id: p.id,
      fullName: p.full_name,
      jobPosition: p.job_position,
      testDate: p.test_date,
    })),
    summary: {
      uniqueParticipants: uniqueParticipantIds.size,
      totalAttempts,
      submittedCount,
      timeExpiredCount,
      inProgressCount,
      pendingVerificationCount,
      totalAnsweredResponses,
    },
  };
}
