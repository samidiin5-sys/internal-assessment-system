import "server-only";

import {
  auditLogService,
  duplicateReviewService,
  retakeAuthorizationService,
} from "@/lib/services/foundation";
import { resolvePrimaryAttemptId } from "@/lib/services/report-dataset";
import { createSupabasePrivilegedClient } from "@/lib/supabase/admin";
import type {
  ApprovalRequestStatus,
  ApprovalRequestType,
  Database,
  DbQuestionType,
  ParticipantGender,
} from "@/types/database";

type FlowAssessmentRow =
  Database["public"]["Tables"]["flow_assessments"]["Row"];
type AttemptRow = Database["public"]["Tables"]["attempts"]["Row"];
type QuestionRow = Database["public"]["Tables"]["questions"]["Row"];

export type ParticipantRowStatus =
  | "in_progress"
  | "submitted"
  | "time_expired"
  | "pending_verification"
  | "not_started";

export interface ParticipantListItem {
  rowKey: string;
  participantId: string;
  fullName: string;
  age: number;
  gender: ParticipantGender;
  jobPosition: string;
  testDate: string;
  assessmentId: string | null;
  assessmentTitle: string;
  versionNumber: number | null;
  attemptId: string | null;
  attemptNumber: number | null;
  answeredCount: number;
  totalQuestions: number;
  status: ParticipantRowStatus;
  startedAt: string | null;
  completedAt: string | null;
}

export interface ParticipantListResult {
  items: ParticipantListItem[];
  totalCount: number;
  page: number;
  pageSize: number;
  assessmentsFilterOptions: Array<{ id: string; title: string }>;
  jobPositionFilterOptions: string[];
}

export interface ParticipantDetailAnswer {
  questionId: string;
  displayOrder: number;
  questionType: DbQuestionType;
  questionText: string;
  options: Array<{ id: string; optionText: string; displayOrder: number }>;
  selectedOptionId: string | null;
  selectedPOptionId: string | null;
  selectedKOptionId: string | null;
  answerText: string | null;
  answerValue: number | null;
  updatedAt: string | null;
}

export interface ParticipantDetailAttempt {
  attemptId: string;
  flowAssessmentId: string;
  attemptNumber: number;
  isPrimary: boolean;
  hasRetakes: boolean;
  assessmentId: string;
  assessmentTitle: string;
  versionNumber: number;
  status: "not_started" | "in_progress" | "completed";
  completionReason: "submitted" | "time_expired" | null;
  startedAt: string | null;
  deadlineAt: string | null;
  completedAt: string | null;
  isImmutable: boolean;
  answers: ParticipantDetailAnswer[];
}

export interface ParticipantDetailData {
  participant: {
    id: string;
    fullName: string;
    age: number;
    gender: ParticipantGender;
    jobPosition: string;
    testDate: string;
    createdAt: string;
  };
  flows: Array<{
    id: string;
    status: string;
    startedAt: string | null;
    completedAt: string | null;
    createdAt: string;
    attempts: ParticipantDetailAttempt[];
  }>;
  approvalHistory: ApprovalRequestListItem[];
}

export interface ApprovalRequestListItem {
  id: string;
  participantId: string;
  participantName: string;
  participantAge: number;
  participantGender: ParticipantGender;
  participantJobPosition: string;
  participantTestDate: string;
  relatedAttemptId: string | null;
  relatedAssessmentTitle: string | null;
  relatedAttemptNumber: number | null;
  requestType: ApprovalRequestType;
  status: ApprovalRequestStatus;
  reason: string;
  reviewedByName: string | null;
  reviewedAt: string | null;
  createdAt: string;
}

export async function listParticipantsWithAttempts(params: {
  search?: string;
  jobPosition?: string;
  assessmentId?: string;
  status?: string;
  startDate?: string;
  endDate?: string;
  page?: number;
  pageSize?: number;
}): Promise<ParticipantListResult> {
  const supabase = createSupabasePrivilegedClient();
  const page = Math.max(1, params.page ?? 1);
  const pageSize = Math.min(200, Math.max(5, params.pageSize ?? 15));

  const [participantsRes, assessmentsRes, allJobPositionsRes] =
    await Promise.all([
      (() => {
        let query = supabase
          .from("participants")
          .select("*")
          .order("created_at", { ascending: false });
        const trimmedSearch = params.search?.trim();
        if (trimmedSearch) {
          query = query.ilike("full_name", `%${trimmedSearch}%`);
        }
        const trimmedJob = params.jobPosition?.trim();
        if (trimmedJob && trimmedJob !== "all") {
          query = query.ilike("job_position", `%${trimmedJob}%`);
        }
        if (params.startDate) {
          query = query.gte("test_date", params.startDate);
        }
        if (params.endDate) {
          query = query.lte("test_date", params.endDate);
        }
        return query;
      })(),
      supabase
        .from("assessments")
        .select("id, title")
        .order("display_order", { ascending: true }),
      supabase.from("participants").select("job_position"),
    ]);

  const assessmentsFilterOptions = assessmentsRes.data ?? [];
  const jobPositionFilterOptions = [
    ...new Set(
      (allJobPositionsRes.data ?? [])
        .map((row) => row.job_position.trim())
        .filter(Boolean),
    ),
  ].sort((a, b) => a.localeCompare(b, "id"));
  const participants = participantsRes.data ?? [];

  if (participants.length === 0) {
    return {
      items: [],
      totalCount: 0,
      page,
      pageSize,
      assessmentsFilterOptions,
      jobPositionFilterOptions,
    };
  }

  const participantIds = participants.map((p) => p.id);
  const { data: flows } = await supabase
    .from("assessment_flows")
    .select("*")
    .in("participant_id", participantIds)
    .order("created_at", { ascending: false });

  const flowIds = (flows ?? []).map((f) => f.id);
  const { data: flowAssessments } =
    flowIds.length > 0
      ? await supabase
          .from("flow_assessments")
          .select("*")
          .in("flow_id", flowIds)
          .order("display_order", { ascending: true })
      : { data: [] };

  const faIds = (flowAssessments ?? []).map((fa) => fa.id);
  const versionIds = [
    ...new Set((flowAssessments ?? []).map((fa) => fa.assessment_version_id)),
  ];

  const [attemptsRes, versionsRes, questionsRes] = await Promise.all([
    faIds.length > 0
      ? supabase
          .from("attempts")
          .select("*")
          .in("flow_assessment_id", faIds)
          .order("attempt_number", { ascending: false })
      : Promise.resolve({ data: [] }),
    versionIds.length > 0
      ? supabase
          .from("assessment_versions")
          .select("id, assessment_id, version_number")
          .in("id", versionIds)
      : Promise.resolve({ data: [] }),
    versionIds.length > 0
      ? supabase
          .from("questions")
          .select("id, assessment_version_id")
          .in("assessment_version_id", versionIds)
      : Promise.resolve({ data: [] }),
  ]);

  const attemptIds = (attemptsRes.data ?? []).map((a) => a.id);
  const { data: answersRows } =
    attemptIds.length > 0
      ? await supabase
          .from("answers")
          .select(
            "attempt_id, selected_option_id, selected_p_option_id, selected_k_option_id, answer_text, answer_value",
          )
          .in("attempt_id", attemptIds)
      : { data: [] };

  const assessmentTitleById = new Map(
    assessmentsFilterOptions.map((a) => [a.id, a.title]),
  );
  const versionById = new Map((versionsRes.data ?? []).map((v) => [v.id, v]));

  const totalQuestionsByVersion = new Map<string, number>();
  for (const q of questionsRes.data ?? []) {
    totalQuestionsByVersion.set(
      q.assessment_version_id,
      (totalQuestionsByVersion.get(q.assessment_version_id) ?? 0) + 1,
    );
  }

  const answeredCountByAttempt = new Map<string, number>();
  for (const ans of answersRows ?? []) {
    const isCompleteDisc = Boolean(
      ans.selected_p_option_id &&
        ans.selected_k_option_id &&
        ans.selected_p_option_id !== ans.selected_k_option_id,
    );
    const isCompleteOther =
      Boolean(ans.selected_option_id) ||
      ans.answer_value !== null ||
      (typeof ans.answer_text === "string" && ans.answer_text.trim().length > 0);
    if (!isCompleteDisc && !isCompleteOther) continue;

    answeredCountByAttempt.set(
      ans.attempt_id,
      (answeredCountByAttempt.get(ans.attempt_id) ?? 0) + 1,
    );
  }

  const flowsByParticipant = new Map<string, NonNullable<typeof flows>>();
  for (const f of flows ?? []) {
    const list = flowsByParticipant.get(f.participant_id) ?? [];
    list.push(f);
    flowsByParticipant.set(f.participant_id, list);
  }

  const faByFlow = new Map<string, FlowAssessmentRow[]>();
  for (const fa of flowAssessments ?? []) {
    const list = faByFlow.get(fa.flow_id) ?? [];
    list.push(fa);
    faByFlow.set(fa.flow_id, list);
  }

  const attemptsByFa = new Map<string, AttemptRow[]>();
  for (const att of attemptsRes.data ?? []) {
    const list = attemptsByFa.get(att.flow_assessment_id) ?? [];
    list.push(att);
    attemptsByFa.set(att.flow_assessment_id, list);
  }

  // Expand per participant × assessment attempt so multi-assessment and retakes are accurately visible.
  const rows: ParticipantListItem[] = [];

  for (const p of participants) {
    const pFlows = flowsByParticipant.get(p.id) ?? [];
    if (pFlows.length === 0) {
      rows.push({
        rowKey: `${p.id}-none`,
        participantId: p.id,
        fullName: p.full_name,
        age: p.age,
        gender: p.gender,
        jobPosition: p.job_position,
        testDate: p.test_date,
        assessmentId: null,
        assessmentTitle: "Belum memulai assessment",
        versionNumber: null,
        attemptId: null,
        attemptNumber: null,
        answeredCount: 0,
        totalQuestions: 0,
        status: "not_started",
        startedAt: null,
        completedAt: null,
      });
      continue;
    }

    for (const flow of pFlows) {
      if (flow.status === "rejected") {
        // Rejected duplicate flows remain auditable in participant detail & approval history,
        // without masquerading as active/not_started participant attempts.
        continue;
      }

      const fas = faByFlow.get(flow.id) ?? [];
      if (flow.status === "pending_verification" || fas.length === 0) {
        rows.push({
          rowKey: `${p.id}-${flow.id}`,
          participantId: p.id,
          fullName: p.full_name,
          age: p.age,
          gender: p.gender,
          jobPosition: p.job_position,
          testDate: p.test_date,
          assessmentId: null,
          assessmentTitle:
            flow.status === "pending_verification"
              ? "Menunggu Verifikasi"
              : "Rangkaian Assessment",
          versionNumber: null,
          attemptId: null,
          attemptNumber: null,
          answeredCount: 0,
          totalQuestions: 0,
          status:
            flow.status === "pending_verification"
              ? "pending_verification"
              : "not_started",
          startedAt: flow.started_at,
          completedAt: flow.completed_at,
        });
        continue;
      }

      for (const fa of fas) {
        const version = versionById.get(fa.assessment_version_id);
        const assessmentId = version?.assessment_id ?? null;
        const assessmentTitle = assessmentId
          ? (assessmentTitleById.get(assessmentId) ?? "Assessment")
          : "Assessment";
        const totalQuestions =
          totalQuestionsByVersion.get(fa.assessment_version_id) ?? 0;

        const faAttempts = attemptsByFa.get(fa.id) ?? [];
        if (faAttempts.length === 0) {
          rows.push({
            rowKey: `${p.id}-${fa.id}`,
            participantId: p.id,
            fullName: p.full_name,
            age: p.age,
            gender: p.gender,
            jobPosition: p.job_position,
            testDate: p.test_date,
            assessmentId,
            assessmentTitle,
            versionNumber: version?.version_number ?? null,
            attemptId: null,
            attemptNumber: null,
            answeredCount: 0,
            totalQuestions,
            status: "not_started",
            startedAt: null,
            completedAt: null,
          });
          continue;
        }

        for (const attempt of faAttempts) {
          let rowStatus: ParticipantRowStatus = "not_started";
          if (attempt.status === "in_progress") {
            rowStatus = "in_progress";
          } else if (attempt.status === "completed") {
            rowStatus =
              attempt.completion_reason === "time_expired"
                ? "time_expired"
                : "submitted";
          }

          rows.push({
            rowKey: attempt.id,
            participantId: p.id,
            fullName: p.full_name,
            age: p.age,
            gender: p.gender,
            jobPosition: p.job_position,
            testDate: p.test_date,
            assessmentId,
            assessmentTitle,
            versionNumber: version?.version_number ?? null,
            attemptId: attempt.id,
            attemptNumber: attempt.attempt_number,
            answeredCount: answeredCountByAttempt.get(attempt.id) ?? 0,
            totalQuestions,
            status: rowStatus,
            startedAt: attempt.started_at,
            completedAt: attempt.completed_at,
          });
        }
      }
    }
  }

  // Apply assessment & status filters
  const filtered = rows.filter((row) => {
    if (params.assessmentId && params.assessmentId !== "all") {
      if (row.assessmentId !== params.assessmentId) return false;
    }
    if (params.status && params.status !== "all") {
      if (row.status !== params.status) return false;
    }
    return true;
  });

  const start = (page - 1) * pageSize;
  const paginated = filtered.slice(start, start + pageSize);

  return {
    items: paginated,
    totalCount: filtered.length,
    page,
    pageSize,
    assessmentsFilterOptions,
    jobPositionFilterOptions,
  };
}

export async function getParticipantDetailById(
  participantId: string,
): Promise<ParticipantDetailData | null> {
  const supabase = createSupabasePrivilegedClient();

  const { data: participant, error: pError } = await supabase
    .from("participants")
    .select("*")
    .eq("id", participantId)
    .maybeSingle();

  if (pError || !participant) {
    return null;
  }

  const [flowsRes, approvalsList] = await Promise.all([
    supabase
      .from("assessment_flows")
      .select("*")
      .eq("participant_id", participantId)
      .order("created_at", { ascending: false }),
    listApprovalRequests({ participantId }),
  ]);

  const flows = flowsRes.data ?? [];
  const flowIds = flows.map((f) => f.id);

  const { data: flowAssessments } =
    flowIds.length > 0
      ? await supabase
          .from("flow_assessments")
          .select("*")
          .in("flow_id", flowIds)
          .order("display_order", { ascending: true })
      : { data: [] };

  const faIds = (flowAssessments ?? []).map((fa) => fa.id);
  const versionIds = [
    ...new Set((flowAssessments ?? []).map((fa) => fa.assessment_version_id)),
  ];

  const [attemptsRes, versionsRes, questionsRes] = await Promise.all([
    faIds.length > 0
      ? supabase
          .from("attempts")
          .select("*")
          .in("flow_assessment_id", faIds)
          .order("attempt_number", { ascending: true })
      : Promise.resolve({ data: [] }),
    versionIds.length > 0
      ? supabase
          .from("assessment_versions")
          .select("id, assessment_id, version_number")
          .in("id", versionIds)
      : Promise.resolve({ data: [] }),
    versionIds.length > 0
      ? supabase
          .from("questions")
          .select("*")
          .in("assessment_version_id", versionIds)
          .order("display_order", { ascending: true })
      : Promise.resolve({ data: [] }),
  ]);

  const assessmentIds = [
    ...new Set((versionsRes.data ?? []).map((v) => v.assessment_id)),
  ];
  const questionIds = (questionsRes.data ?? []).map((q) => q.id);
  const attemptIds = (attemptsRes.data ?? []).map((a) => a.id);

  const [assessmentsRes, optionsRes, answersRes] = await Promise.all([
    assessmentIds.length > 0
      ? supabase
          .from("assessments")
          .select("id, title")
          .in("id", assessmentIds)
      : Promise.resolve({ data: [] }),
    questionIds.length > 0
      ? supabase
          .from("question_options")
          .select("*")
          .in("question_id", questionIds)
          .order("display_order", { ascending: true })
      : Promise.resolve({ data: [] }),
    attemptIds.length > 0
      ? supabase.from("answers").select("*").in("attempt_id", attemptIds)
      : Promise.resolve({ data: [] }),
  ]);

  const assessmentMap = new Map(
    (assessmentsRes.data ?? []).map((a) => [a.id, a.title]),
  );
  const versionMap = new Map((versionsRes.data ?? []).map((v) => [v.id, v]));

  const questionsByVersion = new Map<string, QuestionRow[]>();
  for (const q of questionsRes.data ?? []) {
    const list = questionsByVersion.get(q.assessment_version_id) ?? [];
    list.push(q);
    questionsByVersion.set(q.assessment_version_id, list);
  }

  const optionsByQuestion = new Map<
    string,
    Array<{ id: string; optionText: string; displayOrder: number }>
  >();
  for (const opt of optionsRes.data ?? []) {
    const list = optionsByQuestion.get(opt.question_id) ?? [];
    list.push({
      id: opt.id,
      optionText: opt.option_text,
      displayOrder: opt.display_order,
    });
    optionsByQuestion.set(opt.question_id, list);
  }

  const answerByAttemptQuestion = new Map(
    (answersRes.data ?? []).map((ans) => [
      `${ans.attempt_id}:${ans.question_id}`,
      ans,
    ]),
  );

  const faByFlow = new Map<string, FlowAssessmentRow[]>();
  for (const fa of flowAssessments ?? []) {
    const list = faByFlow.get(fa.flow_id) ?? [];
    list.push(fa);
    faByFlow.set(fa.flow_id, list);
  }

  const attemptsByFa = new Map<string, AttemptRow[]>();
  for (const att of attemptsRes.data ?? []) {
    const list = attemptsByFa.get(att.flow_assessment_id) ?? [];
    list.push(att);
    attemptsByFa.set(att.flow_assessment_id, list);
  }

  return {
    participant: {
      id: participant.id,
      fullName: participant.full_name,
      age: participant.age,
      gender: participant.gender,
      jobPosition: participant.job_position,
      testDate: participant.test_date,
      createdAt: participant.created_at,
    },
    flows: flows.map((flow) => {
      const fas = faByFlow.get(flow.id) ?? [];
      const detailAttempts: ParticipantDetailAttempt[] = [];

      for (const fa of fas) {
        const version = versionMap.get(fa.assessment_version_id);
        const assessmentId = version?.assessment_id ?? "";
        const assessmentTitle =
          assessmentMap.get(assessmentId) ?? "Assessment";
        const versionQuestions =
          questionsByVersion.get(fa.assessment_version_id) ?? [];
        const faAttempts = attemptsByFa.get(fa.id) ?? [];
        const primaryAttemptId = resolvePrimaryAttemptId(
          faAttempts,
          fa.primary_attempt_id ?? null,
        );
        const hasRetakes = faAttempts.length > 1;

        for (const attempt of faAttempts) {
          detailAttempts.push({
            attemptId: attempt.id,
            flowAssessmentId: fa.id,
            attemptNumber: attempt.attempt_number,
            isPrimary: attempt.id === primaryAttemptId,
            hasRetakes,
            assessmentId,
            assessmentTitle,
            versionNumber: version?.version_number ?? 1,
            status: attempt.status,
            completionReason: attempt.completion_reason,
            startedAt: attempt.started_at,
            deadlineAt: attempt.deadline_at,
            completedAt: attempt.completed_at,
            isImmutable: attempt.status === "completed",
            answers: versionQuestions.map((q) => {
              const ans = answerByAttemptQuestion.get(`${attempt.id}:${q.id}`);
              return {
                questionId: q.id,
                displayOrder: q.display_order,
                questionType: q.question_type,
                questionText: q.question_text,
                options: optionsByQuestion.get(q.id) ?? [],
                selectedOptionId: ans?.selected_option_id ?? null,
                selectedPOptionId: ans?.selected_p_option_id ?? null,
                selectedKOptionId: ans?.selected_k_option_id ?? null,
                answerText: ans?.answer_text ?? null,
                answerValue: ans?.answer_value ?? null,
                updatedAt: ans?.updated_at ?? null,
              };
            }),
          });
        }
      }

      return {
        id: flow.id,
        status: flow.status,
        startedAt: flow.started_at,
        completedAt: flow.completed_at,
        createdAt: flow.created_at,
        attempts: detailAttempts,
      };
    }),
    approvalHistory: approvalsList,
  };
}

export async function listApprovalRequests(params?: {
  participantId?: string;
  requestType?: ApprovalRequestType | "all";
  status?: ApprovalRequestStatus | "all";
}): Promise<ApprovalRequestListItem[]> {
  const supabase = createSupabasePrivilegedClient();

  let query = supabase
    .from("approval_requests")
    .select("*")
    .order("created_at", { ascending: false });

  if (params?.participantId) {
    query = query.eq("participant_id", params.participantId);
  }
  if (params?.requestType && params.requestType !== "all") {
    query = query.eq("request_type", params.requestType);
  }
  if (params?.status && params.status !== "all") {
    query = query.eq("status", params.status);
  }

  const { data: requests, error } = await query;
  if (error || !requests || requests.length === 0) {
    return [];
  }

  const participantIds = [...new Set(requests.map((r) => r.participant_id))];
  const adminIds = [
    ...new Set(
      requests.map((r) => r.reviewed_by).filter((id): id is string => Boolean(id)),
    ),
  ];
  const attemptIds = [
    ...new Set(
      requests
        .map((r) => r.related_attempt_id)
        .filter((id): id is string => Boolean(id)),
    ),
  ];

  const [participantsRes, adminsRes, attemptsRes] = await Promise.all([
    supabase
      .from("participants")
      .select("id, full_name, age, gender, job_position, test_date")
      .in("id", participantIds),
    adminIds.length > 0
      ? supabase.from("admin_profiles").select("id, name").in("id", adminIds)
      : Promise.resolve({ data: [] }),
    attemptIds.length > 0
      ? supabase
          .from("attempts")
          .select("id, flow_assessment_id, attempt_number")
          .in("id", attemptIds)
      : Promise.resolve({ data: [] }),
  ]);

  const assessmentTitleByAttemptId = new Map<string, string>();
  const attemptNumberById = new Map<string, number>();

  const attempts = attemptsRes.data ?? [];
  if (attempts.length > 0) {
    const faIds = [...new Set(attempts.map((a) => a.flow_assessment_id))];
    const { data: faRows } = await supabase
      .from("flow_assessments")
      .select("id, assessment_version_id")
      .in("id", faIds);

    const versionIds = [
      ...new Set((faRows ?? []).map((fa) => fa.assessment_version_id)),
    ];
    const { data: versionRows } =
      versionIds.length > 0
        ? await supabase
            .from("assessment_versions")
            .select("id, assessment_id")
            .in("id", versionIds)
        : { data: [] };

    const assessmentIds = [
      ...new Set((versionRows ?? []).map((v) => v.assessment_id)),
    ];
    const { data: assessmentRows } =
      assessmentIds.length > 0
        ? await supabase
            .from("assessments")
            .select("id, title")
            .in("id", assessmentIds)
        : { data: [] };

    const faMap = new Map((faRows ?? []).map((f) => [f.id, f]));
    const verMap = new Map((versionRows ?? []).map((v) => [v.id, v]));
    const assMap = new Map((assessmentRows ?? []).map((a) => [a.id, a.title]));

    for (const att of attempts) {
      attemptNumberById.set(att.id, att.attempt_number);
      const fa = faMap.get(att.flow_assessment_id);
      const ver = fa ? verMap.get(fa.assessment_version_id) : undefined;
      const title = ver ? assMap.get(ver.assessment_id) : undefined;
      if (title) {
        assessmentTitleByAttemptId.set(att.id, title);
      }
    }
  }

  const participantMap = new Map(
    (participantsRes.data ?? []).map((p) => [p.id, p]),
  );
  const adminMap = new Map((adminsRes.data ?? []).map((a) => [a.id, a.name]));

  return requests.map((req) => {
    const p = participantMap.get(req.participant_id);
    return {
      id: req.id,
      participantId: req.participant_id,
      participantName: p?.full_name ?? "Peserta",
      participantAge: p?.age ?? 0,
      participantGender: p?.gender ?? "Laki-laki",
      participantJobPosition: p?.job_position ?? "-",
      participantTestDate: p?.test_date ?? "-",
      relatedAttemptId: req.related_attempt_id,
      relatedAssessmentTitle: req.related_attempt_id
        ? (assessmentTitleByAttemptId.get(req.related_attempt_id) ?? null)
        : null,
      relatedAttemptNumber: req.related_attempt_id
        ? (attemptNumberById.get(req.related_attempt_id) ?? null)
        : null,
      requestType: req.request_type,
      status: req.status,
      reason: req.reason,
      reviewedByName: req.reviewed_by
        ? (adminMap.get(req.reviewed_by) ?? "Admin")
        : null,
      reviewedAt: req.reviewed_at,
      createdAt: req.created_at,
    };
  });
}

/**
 * Resolves a pending `approval_requests` row (possible_duplicate or retake)
 * directly in Supabase PostgreSQL and writes an audit log & admin notification.
 */
export async function resolveApprovalRequest(params: {
  requestId: string;
  adminId: string;
  decision: "approved" | "rejected";
  reason: string;
}): Promise<{ id: string; status: ApprovalRequestStatus; newAttemptId?: string }> {
  const supabase = createSupabasePrivilegedClient();

  const { data: requestRow, error: fetchError } = await supabase
    .from("approval_requests")
    .select("*")
    .eq("id", params.requestId)
    .maybeSingle();

  if (fetchError || !requestRow) {
    throw new Error("Permintaan persetujuan tidak ditemukan.");
  }

  if (requestRow.status !== "pending") {
    throw new Error("Permintaan ini sudah diputuskan sebelumnya.");
  }

  // Case 1: Retake approved -> execute atomic RPC that keeps prior attempt immutable & creates next attempt
  if (requestRow.request_type === "retake" && params.decision === "approved") {
    const newAttempt = await retakeAuthorizationService.authorizeRetake({
      approvalRequestId: requestRow.id,
      adminId: params.adminId,
      reason: params.reason,
    });

    // Ensure parent flow is reopened even if migration 0007 RPC upgrade is not yet applied
    const { data: faRow } = await supabase
      .from("flow_assessments")
      .select("flow_id")
      .eq("id", newAttempt.flow_assessment_id)
      .maybeSingle();

    if (faRow?.flow_id) {
      await supabase
        .from("assessment_flows")
        .update({ status: "in_progress", completed_at: null })
        .eq("id", faRow.flow_id)
        .eq("status", "completed");
    }

    await broadcastAdminNotification({
      notificationType: "retake_decision",
      title: "Izin Tes Ulang Disetujui",
      message: `Permintaan tes ulang disetujui (Attempt #${newAttempt.attempt_number}). Alasan: ${params.reason}`,
    });

    return {
      id: requestRow.id,
      status: "approved",
      newAttemptId: newAttempt.id,
    };
  }

  // Case 2: Retake rejected
  if (requestRow.request_type === "retake" && params.decision === "rejected") {
    const { data: updated, error } = await supabase
      .from("approval_requests")
      .update({
        status: "rejected",
        reason: params.reason,
        reviewed_by: params.adminId,
        reviewed_at: new Date().toISOString(),
      })
      .eq("id", requestRow.id)
      .eq("status", "pending")
      .select("id, status")
      .single();

    if (error || !updated) {
      throw new Error(
        `Gagal menolak permintaan tes ulang: ${error?.message ?? "Unknown error"}`,
      );
    }

    await auditLogService.record({
      adminId: params.adminId,
      action: "retake.rejected",
      entityType: "approval_request",
      entityId: requestRow.id,
      metadata: { reason: params.reason },
    });

    await broadcastAdminNotification({
      notificationType: "retake_decision",
      title: "Permintaan Tes Ulang Ditolak",
      message: `Permintaan tes ulang ditolak. Alasan: ${params.reason}`,
    });

    return { id: updated.id, status: updated.status };
  }

  // Case 3: Possible duplicate review (never auto-deletes any participant record)
  const resolved = await duplicateReviewService.resolveDuplicateRequest({
    requestId: requestRow.id,
    adminId: params.adminId,
    decision: params.decision,
    reason: params.reason,
  });

  // Update any pending_verification flow for this participant without deleting records
  const nextFlowStatus =
    params.decision === "approved" ? "in_progress" : "rejected";
  await supabase
    .from("assessment_flows")
    .update({ status: nextFlowStatus })
    .eq("participant_id", requestRow.participant_id)
    .eq("status", "pending_verification");

  await auditLogService.record({
    adminId: params.adminId,
    action: `duplicate_review.${params.decision}`,
    entityType: "approval_request",
    entityId: requestRow.id,
    metadata: {
      participant_id: requestRow.participant_id,
      decision: params.decision,
      reason: params.reason,
    },
  });

  return { id: resolved.id, status: resolved.status };
}

async function broadcastAdminNotification(params: {
  notificationType: "possible_duplicate" | "pending_approval" | "retake_decision";
  title: string;
  message: string;
}): Promise<void> {
  const supabase = createSupabasePrivilegedClient();
  const { data: admins } = await supabase.from("admin_profiles").select("id");
  if (!admins || admins.length === 0) return;

  await supabase.from("admin_notifications").insert(
    admins.map((admin) => ({
      admin_id: admin.id,
      notification_type: params.notificationType,
      title: params.title,
      message: params.message,
    })),
  );
}

/**
 * Designates the authoritative primary attempt for a flow_assessment that has retake history
 * without mutating any immutable attempt or answer rows.
 */
export async function setPrimaryAttemptForFlowAssessment(params: {
  participantId: string;
  flowAssessmentId: string;
  attemptId: string;
  adminId: string;
}): Promise<{ flowAssessmentId: string; primaryAttemptId: string }> {
  const supabase = createSupabasePrivilegedClient();

  const { data: fa, error: faErr } = await supabase
    .from("flow_assessments")
    .select("id, flow_id")
    .eq("id", params.flowAssessmentId)
    .maybeSingle();

  if (faErr || !fa) {
    throw new Error("Langkah assessment tidak ditemukan.");
  }

  const { data: flow } = await supabase
    .from("assessment_flows")
    .select("id, participant_id")
    .eq("id", fa.flow_id)
    .maybeSingle();

  if (!flow || flow.participant_id !== params.participantId) {
    throw new Error("Langkah assessment tidak cocok dengan peserta terkait.");
  }

  const { data: attempt } = await supabase
    .from("attempts")
    .select("id, flow_assessment_id, attempt_number")
    .eq("id", params.attemptId)
    .maybeSingle();

  if (!attempt || attempt.flow_assessment_id !== params.flowAssessmentId) {
    throw new Error("Attempt tidak ditemukan pada langkah assessment terkait.");
  }

  const { error: updateErr } = await supabase
    .from("flow_assessments")
    .update({ primary_attempt_id: attempt.id })
    .eq("id", params.flowAssessmentId);

  if (updateErr) {
    if (
      updateErr.code === "42703" ||
      updateErr.code === "PGRST204" ||
      updateErr.message.toLowerCase().includes("primary_attempt_id")
    ) {
      throw new Error(
        "Kolom primary_attempt_id belum tersedia di database. Jalankan migrasi 0007 di Supabase SQL Editor terlebih dahulu.",
      );
    }
    throw new Error(`Gagal menetapkan attempt utama: ${updateErr.message}`);
  }

  await auditLogService.record({
    adminId: params.adminId,
    action: "attempt.primary_selected",
    entityType: "flow_assessment",
    entityId: params.flowAssessmentId,
    metadata: {
      participant_id: params.participantId,
      attempt_id: attempt.id,
      attempt_number: attempt.attempt_number,
    },
  });

  return {
    flowAssessmentId: params.flowAssessmentId,
    primaryAttemptId: attempt.id,
  };
}
