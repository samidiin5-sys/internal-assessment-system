import "server-only";

import { getAppTimezone } from "@/lib/config/env";
import { getCurrentBusinessDate } from "@/lib/security/timezone";
import { getPlatformBranding } from "@/lib/services/platform-settings";
import { PLATFORM_LOGO_BUCKET } from "@/lib/storage/logo";
import { createSupabasePrivilegedClient } from "@/lib/supabase/admin";
import type {
  ReportColumnKey,
  ReportExportRequest,
} from "@/lib/validators/reports";
import { DEFAULT_REPORT_COLUMNS } from "@/lib/validators/reports";
import type {
  Database,
  DbQuestionType,
  ParticipantGender,
  ScoringMode,
} from "@/types/database";

type AssessmentRow = Database["public"]["Tables"]["assessments"]["Row"];
type QuestionRow = Database["public"]["Tables"]["questions"]["Row"];
type OptionRow = Database["public"]["Tables"]["question_options"]["Row"];
type AnswerRow = Database["public"]["Tables"]["answers"]["Row"];
type AttemptRow = Database["public"]["Tables"]["attempts"]["Row"];

export type ReportRowStatus =
  | "submitted"
  | "time_expired"
  | "in_progress"
  | "pending_verification"
  | "not_started";

export interface ReportDiscStatementItem {
  optionId: string;
  displayOrder: number;
  text: string;
  isP: boolean;
  isK: boolean;
}

export interface ReportDiscQuestionDetail {
  questionId: string;
  questionNumber: number;
  questionText: string;
  statements: ReportDiscStatementItem[];
  selectedPText: string | null;
  selectedKText: string | null;
  answerStatus: "Terjawab Lengkap" | "Terjawab Sebagian" | "Belum Dijawab";
}

export interface ReportOtherQuestionDetail {
  questionId: string;
  questionNumber: number;
  questionType: Exclude<DbQuestionType, "disc_pk">;
  questionText: string;
  answerDisplay: string;
  isAnswered: boolean;
  scoreDisplay: string | null;
}

export interface ReportAttemptRow {
  rowKey: string;
  participantId: string;
  fullName: string;
  age: number;
  gender: ParticipantGender;
  jobPosition: string;
  testDate: string;
  flowId: string;
  flowAssessmentId: string | null;
  assessmentId: string | null;
  assessmentTitle: string;
  scoringMode: ScoringMode;
  versionId: string | null;
  versionNumber: number | null;
  attemptId: string | null;
  attemptNumber: number | null;
  isPrimary: boolean;
  hasRetakes: boolean;
  status: ReportRowStatus;
  statusLabel: string;
  completionReason: "submitted" | "time_expired" | null;
  completionReasonLabel: string;
  totalQuestions: number;
  answeredCount: number;
  startedAtIso: string | null;
  completedAtIso: string | null;
  startedAtWib: string;
  completedAtWib: string;
  /** Valid objective score ONLY for non-DISC assessments with scoring_mode = automatic */
  scoreSummaryLabel: string | null;
  isDiscAssessment: boolean;
  discQuestions: ReportDiscQuestionDetail[];
  otherQuestions: ReportOtherQuestionDetail[];
}

export interface ReportDiscFlatRow {
  participantName: string;
  jobPosition: string;
  testDate: string;
  assessmentTitle: string;
  versionNumber: number;
  attemptNumber: number;
  isPrimary: boolean;
  questionNumber: number;
  statement1: string;
  statement2: string;
  statement3: string;
  statement4: string;
  selectedPText: string;
  selectedKText: string;
  answerStatus: "Terjawab Lengkap" | "Terjawab Sebagian" | "Belum Dijawab";
}

export interface ReportOtherFlatRow {
  participantName: string;
  jobPosition: string;
  testDate: string;
  assessmentTitle: string;
  versionNumber: number;
  attemptNumber: number;
  isPrimary: boolean;
  questionNumber: number;
  questionTypeLabel: string;
  questionText: string;
  answerDisplay: string;
  statusLabel: string;
  scoreDisplay: string | null;
}

export interface ReportOtherAssessmentSheet {
  assessmentId: string;
  assessmentTitle: string;
  scoringMode: ScoringMode;
  includeScoreColumn: boolean;
  rows: ReportOtherFlatRow[];
}

export interface ReportParticipantBundle {
  participantId: string;
  fullName: string;
  age: number;
  gender: ParticipantGender;
  jobPosition: string;
  testDate: string;
  attempts: ReportAttemptRow[];
}

export interface ReportSummaryMetrics {
  uniqueParticipants: number;
  totalAttempts: number;
  completedParticipants: number;
  submittedAttempts: number;
  inProgressAttempts: number;
  timeExpiredAttempts: number;
  pendingVerifications: number;
}

export interface ReportDataset {
  branding: {
    platformName: string;
    logoBuffer: Buffer | null;
  };
  generatedAtIso: string;
  generatedAtWib: string;
  businessDate: string;
  request: ReportExportRequest;
  selectedColumns: ReportColumnKey[];
  filterSummary: {
    assessmentLabel: string;
    participantLabel: string;
    jobPositionLabel: string;
    statusLabel: string;
    dateRangeLabel: string;
    detailLevelLabel: string;
    retakeScopeLabel: string;
  };
  summary: ReportSummaryMetrics;
  rows: ReportAttemptRow[];
  discRows: ReportDiscFlatRow[];
  otherSheets: ReportOtherAssessmentSheet[];
  participantBundles: ReportParticipantBundle[];
  truncated: boolean;
  maxLimitApplied: number | null;
}

export const MAX_EXCEL_ROWS = 2500;
export const MAX_PDF_RECAP_ROWS = 800;
export const MAX_PDF_DETAILED_ATTEMPTS = 120;

export function formatWibTimestamp(iso: string | null | undefined): string {
  if (!iso) return "—";
  try {
    return `${new Intl.DateTimeFormat("id-ID", {
      timeZone: getAppTimezone(),
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(new Date(iso))} WIB`;
  } catch {
    return iso;
  }
}

export function formatIndonesianDate(isoDate: string): string {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return isoDate || "—";
  try {
    const [year, month, day] = isoDate.split("-").map(Number);
    const utcDate = new Date(Date.UTC(year!, month! - 1, day!, 5, 0, 0));
    return new Intl.DateTimeFormat("id-ID", {
      timeZone: getAppTimezone(),
      day: "2-digit",
      month: "short",
      year: "numeric",
    }).format(utcDate);
  } catch {
    return isoDate;
  }
}

function statusToLabel(status: ReportRowStatus): string {
  switch (status) {
    case "submitted":
      return "Selesai";
    case "time_expired":
      return "Waktu Habis";
    case "in_progress":
      return "Sedang Mengerjakan";
    case "pending_verification":
      return "Menunggu Verifikasi";
    case "not_started":
      return "Belum Mulai";
  }
}

function completionReasonToLabel(
  reason: "submitted" | "time_expired" | null,
  status: ReportRowStatus,
): string {
  if (reason === "submitted") return "Dikirim Peserta";
  if (reason === "time_expired") return "Batas Waktu Habis";
  if (status === "in_progress") return "Masih Berlangsung";
  if (status === "pending_verification") return "Menunggu Verifikasi Admin";
  return "Belum Dimulai";
}

function questionTypeToIndonesian(
  type: Exclude<DbQuestionType, "disc_pk">,
): string {
  switch (type) {
    case "single_choice":
      return "Pilihan Ganda";
    case "rating_scale":
      return "Skala Penilaian";
    case "text":
      return "Isian / Uraian";
  }
}

function isSupportedPdfImage(bytes: Uint8Array): boolean {
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  ) {
    return true;
  }
  // JPEG: FF D8 FF
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return true;
  }
  return false;
}

async function fetchPlatformLogoBuffer(logoPath: string | null): Promise<Buffer | null> {
  if (!logoPath) return null;
  try {
    const supabase = createSupabasePrivilegedClient();
    const { data, error } = await supabase.storage
      .from(PLATFORM_LOGO_BUCKET)
      .download(logoPath);
    if (error || !data) return null;
    const arrayBuffer = await data.arrayBuffer();
    const bytes = new Uint8Array(arrayBuffer);
    if (!isSupportedPdfImage(bytes)) {
      return null;
    }
    return Buffer.from(bytes);
  } catch {
    return null;
  }
}

/**
 * Resolves which attempt is primary for a flow_assessment:
 * 1. Explicit admin selection (`primary_attempt_id`) when valid.
 * 2. Otherwise latest completed attempt (`attempt_number` desc).
 * 3. Otherwise latest attempt overall.
 */
export function resolvePrimaryAttemptId(
  attempts: AttemptRow[],
  explicitPrimaryAttemptId?: string | null,
): string | null {
  if (attempts.length === 0) return null;

  if (
    explicitPrimaryAttemptId &&
    attempts.some((a) => a.id === explicitPrimaryAttemptId)
  ) {
    return explicitPrimaryAttemptId;
  }

  const sortedDesc = [...attempts].sort(
    (a, b) => b.attempt_number - a.attempt_number,
  );
  const latestCompleted = sortedDesc.find((a) => a.status === "completed");
  return (latestCompleted ?? sortedDesc[0])?.id ?? null;
}

function chunkArray<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

/**
 * Single source of truth for both Excel and PDF report exports.
 * Queries live Supabase PostgreSQL tables in batches, applies validated server-side
 * filters, preserves exact versioned question snapshots, separates unique participant
 * counts from attempt counts, respects primary vs retake rules, and never generates
 * automated DISC scores or personality interpretations.
 */
export async function buildReportDataset(
  request: ReportExportRequest,
): Promise<ReportDataset> {
  const supabase = createSupabasePrivilegedClient();
  const now = new Date();
  const generatedAtIso = now.toISOString();
  const generatedAtWib = formatWibTimestamp(generatedAtIso);
  const businessDate = getCurrentBusinessDate(now);

  const branding = await getPlatformBranding();
  const logoBuffer =
    request.format === "pdf"
      ? await fetchPlatformLogoBuffer(branding.logoPath)
      : null;

  const selectedColumns: ReportColumnKey[] =
    request.columns && request.columns.length > 0
      ? request.columns
      : DEFAULT_REPORT_COLUMNS;

  // 1. Load assessments + pending approval count + participants matching participantId & date range
  const [assessmentsRes, pendingApprovalsRes, participantsRes] =
    await Promise.all([
      supabase
        .from("assessments")
        .select("*")
        .order("display_order", { ascending: true }),
      supabase
        .from("approval_requests")
        .select("id", { count: "exact", head: true })
        .eq("status", "pending"),
      (() => {
        let query = supabase
          .from("participants")
          .select("*")
          .order("test_date", { ascending: false })
          .order("created_at", { ascending: false });

        if (request.participantId && request.participantId !== "all") {
          query = query.eq("id", request.participantId);
        }
        const trimmedJob = request.jobPosition?.trim();
        if (trimmedJob && trimmedJob !== "all") {
          query = query.ilike("job_position", `%${trimmedJob}%`);
        }
        const trimmedSearch = request.search?.trim();
        if (trimmedSearch) {
          query = query.ilike("full_name", `%${trimmedSearch}%`);
        }
        if (request.startDate) {
          query = query.gte("test_date", request.startDate);
        }
        if (request.endDate) {
          query = query.lte("test_date", request.endDate);
        }
        return query;
      })(),
    ]);

  const assessments = (assessmentsRes.data ?? []) as AssessmentRow[];
  const assessmentById = new Map(assessments.map((a) => [a.id, a]));
  const participants = participantsRes.data ?? [];

  const assessmentLabel =
    request.assessmentId === "all"
      ? "Semua Assessment"
      : (assessmentById.get(request.assessmentId)?.title ?? "Assessment Dipilih");

  const participantLabel =
    request.participantId === "all"
      ? request.search?.trim()
        ? `Pencarian: "${request.search.trim()}"`
        : "Semua Peserta"
      : (participants[0]?.full_name ?? "Peserta Dipilih");

  const jobPositionLabel =
    request.jobPosition &&
    request.jobPosition !== "all" &&
    request.jobPosition.trim()
      ? request.jobPosition.trim()
      : "Semua Jabatan";

  const statusLabel =
    request.status === "all"
      ? "Semua Status"
      : statusToLabel(request.status);

  const dateRangeLabel =
    request.startDate && request.endDate
      ? `${formatIndonesianDate(request.startDate)} – ${formatIndonesianDate(request.endDate)}`
      : request.startDate
        ? `Mulai ${formatIndonesianDate(request.startDate)}`
        : request.endDate
          ? `Sampai ${formatIndonesianDate(request.endDate)}`
          : "Semua Tanggal Tes";

  const filterSummary = {
    assessmentLabel,
    participantLabel,
    jobPositionLabel,
    statusLabel,
    dateRangeLabel,
    detailLevelLabel:
      request.detailLevel === "detailed"
        ? "Lengkap (Ringkasan + Detail Jawaban)"
        : "Ringkasan Saja",
    retakeScopeLabel: request.includeRetakeHistory
      ? "Historis (Semua Attempt & Retake)"
      : "Standar (Attempt Utama / Valid)",
  };

  if (participants.length === 0) {
    return {
      branding: {
        platformName: branding.platformName,
        logoBuffer,
      },
      generatedAtIso,
      generatedAtWib,
      businessDate,
      request,
      selectedColumns,
      filterSummary,
      summary: {
        uniqueParticipants: 0,
        totalAttempts: 0,
        completedParticipants: 0,
        submittedAttempts: 0,
        inProgressAttempts: 0,
        timeExpiredAttempts: 0,
        pendingVerifications: pendingApprovalsRes.count ?? 0,
      },
      rows: [],
      discRows: [],
      otherSheets: [],
      participantBundles: [],
      truncated: false,
      maxLimitApplied: null,
    };
  }

  // 2. Load assessment_flows in chunks (exclude rejected flows unless explicitly inspected)
  const participantIds = participants.map((p) => p.id);
  const allFlows: Database["public"]["Tables"]["assessment_flows"]["Row"][] = [];
  for (const idChunk of chunkArray(participantIds, 200)) {
    const { data } = await supabase
      .from("assessment_flows")
      .select("*")
      .in("participant_id", idChunk)
      .neq("status", "rejected")
      .order("created_at", { ascending: false });
    if (data) allFlows.push(...data);
  }

  const flowIds = allFlows.map((f) => f.id);

  // 3. Load flow_assessments (supports both with & without migration 0007 primary_attempt_id)
  interface NormalizedFlowAssessment {
    id: string;
    flow_id: string;
    assessment_version_id: string;
    display_order: number;
    primary_attempt_id: string | null;
  }

  const allFlowAssessments: NormalizedFlowAssessment[] = [];
  if (flowIds.length > 0) {
    let hasPrimaryColumn = true;
    for (const flowChunk of chunkArray(flowIds, 200)) {
      if (hasPrimaryColumn) {
        const res = await supabase
          .from("flow_assessments")
          .select("id, flow_id, assessment_version_id, display_order, primary_attempt_id")
          .in("flow_id", flowChunk)
          .order("display_order", { ascending: true });

        if (
          res.error &&
          (res.error.code === "42703" ||
            res.error.code === "PGRST204" ||
            res.error.message.toLowerCase().includes("primary_attempt_id"))
        ) {
          hasPrimaryColumn = false;
        } else if (res.data) {
          for (const row of res.data) {
            allFlowAssessments.push({
              id: row.id,
              flow_id: row.flow_id,
              assessment_version_id: row.assessment_version_id,
              display_order: row.display_order,
              primary_attempt_id: row.primary_attempt_id ?? null,
            });
          }
          continue;
        }
      }

      const fallback = await supabase
        .from("flow_assessments")
        .select("id, flow_id, assessment_version_id, display_order")
        .in("flow_id", flowChunk)
        .order("display_order", { ascending: true });

      if (fallback.data) {
        for (const row of fallback.data) {
          allFlowAssessments.push({
            id: row.id,
            flow_id: row.flow_id,
            assessment_version_id: row.assessment_version_id,
            display_order: row.display_order,
            primary_attempt_id: null,
          });
        }
      }
    }
  }

  const faIds = allFlowAssessments.map((fa) => fa.id);
  const versionIds = [
    ...new Set(allFlowAssessments.map((fa) => fa.assessment_version_id)),
  ];

  // 4. Batch-load attempts, versions, questions
  const allAttempts: AttemptRow[] = [];
  for (const faChunk of chunkArray(faIds, 200)) {
    const { data } = await supabase
      .from("attempts")
      .select("*")
      .in("flow_assessment_id", faChunk)
      .order("attempt_number", { ascending: true });
    if (data) allAttempts.push(...data);
  }

  const allVersions: Array<{
    id: string;
    assessment_id: string;
    version_number: number;
  }> = [];
  for (const vChunk of chunkArray(versionIds, 200)) {
    const { data } = await supabase
      .from("assessment_versions")
      .select("id, assessment_id, version_number")
      .in("id", vChunk);
    if (data) allVersions.push(...data);
  }

  const allQuestions: QuestionRow[] = [];
  for (const vChunk of chunkArray(versionIds, 100)) {
    const { data } = await supabase
      .from("questions")
      .select("*")
      .in("assessment_version_id", vChunk)
      .order("display_order", { ascending: true });
    if (data) allQuestions.push(...data);
  }

  const questionIds = allQuestions.map((q) => q.id);
  const allOptions: OptionRow[] = [];
  for (const qChunk of chunkArray(questionIds, 250)) {
    const { data } = await supabase
      .from("question_options")
      .select("*")
      .in("question_id", qChunk)
      .order("display_order", { ascending: true });
    if (data) allOptions.push(...data);
  }

  const attemptIds = allAttempts.map((a) => a.id);
  const allAnswers: AnswerRow[] = [];
  for (const aChunk of chunkArray(attemptIds, 200)) {
    const { data } = await supabase
      .from("answers")
      .select("*")
      .in("attempt_id", aChunk);
    if (data) allAnswers.push(...data);
  }

  // Build O(1) lookup maps
  const versionById = new Map(allVersions.map((v) => [v.id, v]));
  const flowsByParticipant = new Map<
    string,
    Database["public"]["Tables"]["assessment_flows"]["Row"][]
  >();
  for (const flow of allFlows) {
    const list = flowsByParticipant.get(flow.participant_id) ?? [];
    list.push(flow);
    flowsByParticipant.set(flow.participant_id, list);
  }

  const fasByFlow = new Map<string, NormalizedFlowAssessment[]>();
  for (const fa of allFlowAssessments) {
    const list = fasByFlow.get(fa.flow_id) ?? [];
    list.push(fa);
    fasByFlow.set(fa.flow_id, list);
  }

  const attemptsByFa = new Map<string, AttemptRow[]>();
  for (const att of allAttempts) {
    const list = attemptsByFa.get(att.flow_assessment_id) ?? [];
    list.push(att);
    attemptsByFa.set(att.flow_assessment_id, list);
  }

  const questionsByVersion = new Map<string, QuestionRow[]>();
  for (const q of allQuestions) {
    const list = questionsByVersion.get(q.assessment_version_id) ?? [];
    list.push(q);
    questionsByVersion.set(q.assessment_version_id, list);
  }

  const optionsByQuestion = new Map<string, OptionRow[]>();
  for (const opt of allOptions) {
    const list = optionsByQuestion.get(opt.question_id) ?? [];
    list.push(opt);
    optionsByQuestion.set(opt.question_id, list);
  }

  const answersByAttempt = new Map<string, Map<string, AnswerRow>>();
  for (const ans of allAnswers) {
    let qMap = answersByAttempt.get(ans.attempt_id);
    if (!qMap) {
      qMap = new Map();
      answersByAttempt.set(ans.attempt_id, qMap);
    }
    qMap.set(ans.question_id, ans);
  }

  // 5. Build normalized rows with Primary vs Retake History handling
  const candidateRows: ReportAttemptRow[] = [];

  for (const participant of participants) {
    const pFlows = flowsByParticipant.get(participant.id) ?? [];
    if (pFlows.length === 0) continue;

    for (const flow of pFlows) {
      const fas = fasByFlow.get(flow.id) ?? [];

      if (flow.status === "pending_verification") {
        // Include pending_verification row if filter allows it
        if (
          request.status === "all" ||
          request.status === "pending_verification"
        ) {
          if (request.assessmentId === "all") {
            candidateRows.push({
              rowKey: `${participant.id}-${flow.id}-pending`,
              participantId: participant.id,
              fullName: participant.full_name,
              age: participant.age,
              gender: participant.gender,
              jobPosition: participant.job_position,
              testDate: participant.test_date,
              flowId: flow.id,
              flowAssessmentId: null,
              assessmentId: null,
              assessmentTitle: "Menunggu Verifikasi Duplikat",
              scoringMode: "none",
              versionId: null,
              versionNumber: null,
              attemptId: null,
              attemptNumber: null,
              isPrimary: true,
              hasRetakes: false,
              status: "pending_verification",
              statusLabel: statusToLabel("pending_verification"),
              completionReason: null,
              completionReasonLabel: completionReasonToLabel(
                null,
                "pending_verification",
              ),
              totalQuestions: 0,
              answeredCount: 0,
              startedAtIso: null,
              completedAtIso: null,
              startedAtWib: "—",
              completedAtWib: "—",
              scoreSummaryLabel: null,
              isDiscAssessment: false,
              discQuestions: [],
              otherQuestions: [],
            });
          }
        }
        continue;
      }

      for (const fa of fas) {
        const version = versionById.get(fa.assessment_version_id);
        const assessment = version
          ? assessmentById.get(version.assessment_id)
          : undefined;
        if (!version || !assessment) continue;

        // Filter by assessmentId
        if (
          request.assessmentId !== "all" &&
          assessment.id !== request.assessmentId
        ) {
          continue;
        }

        const faAttempts = attemptsByFa.get(fa.id) ?? [];
        const primaryAttemptId = resolvePrimaryAttemptId(
          faAttempts,
          fa.primary_attempt_id,
        );
        const hasRetakes = faAttempts.length > 1;

        const targetAttempts =
          faAttempts.length === 0
            ? [null]
            : request.includeRetakeHistory
              ? faAttempts
              : faAttempts.filter((a) => a.id === primaryAttemptId);

        const versionQuestions = questionsByVersion.get(version.id) ?? [];
        const hasDiscQuestions = versionQuestions.some(
          (q) => q.question_type === "disc_pk",
        );

        for (const attempt of targetAttempts) {
          const rowStatus: ReportRowStatus = !attempt
            ? "not_started"
            : attempt.status === "completed"
              ? attempt.completion_reason === "time_expired"
                ? "time_expired"
                : "submitted"
              : attempt.status === "in_progress"
                ? "in_progress"
                : "not_started";

          if (request.status !== "all" && rowStatus !== request.status) {
            continue;
          }

          const ansMap = attempt
            ? (answersByAttempt.get(attempt.id) ?? new Map<string, AnswerRow>())
            : new Map<string, AnswerRow>();

          const discQuestions: ReportDiscQuestionDetail[] = [];
          const otherQuestions: ReportOtherQuestionDetail[] = [];

          let computedAnsweredCount = 0;
          let autoScoreSum = 0;
          let autoScoreMax = 0;
          let hasAutoScoreConfig = false;

          for (const q of versionQuestions) {
            const ans = ansMap.get(q.id);
            const opts = optionsByQuestion.get(q.id) ?? [];

            if (q.question_type === "disc_pk") {
              const pId = ans?.selected_p_option_id ?? null;
              const kId = ans?.selected_k_option_id ?? null;
              const isComplete = Boolean(pId && kId && pId !== kId);
              const isPartial = Boolean((pId || kId) && !isComplete);
              if (isComplete) computedAnsweredCount += 1;

              const statements: ReportDiscStatementItem[] = opts.map((opt) => ({
                optionId: opt.id,
                displayOrder: opt.display_order,
                text: opt.option_text,
                isP: pId === opt.id,
                isK: kId === opt.id,
              }));

              const selectedPText =
                opts.find((o) => o.id === pId)?.option_text ?? null;
              const selectedKText =
                opts.find((o) => o.id === kId)?.option_text ?? null;

              discQuestions.push({
                questionId: q.id,
                questionNumber: q.display_order,
                questionText: q.question_text,
                statements,
                selectedPText,
                selectedKText,
                answerStatus: isComplete
                  ? "Terjawab Lengkap"
                  : isPartial
                    ? "Terjawab Sebagian"
                    : "Belum Dijawab",
              });
            } else if (q.question_type === "single_choice") {
              const selectedOpt = ans?.selected_option_id
                ? opts.find((o) => o.id === ans.selected_option_id)
                : undefined;
              const isAnswered = Boolean(selectedOpt);
              if (isAnswered) computedAnsweredCount += 1;

              let scoreDisplay: string | null = null;
              if (assessment.scoring_mode === "automatic") {
                const maxOptScore = opts.reduce((max, o) => {
                  const sc =
                    o.scoring_config &&
                    typeof o.scoring_config === "object" &&
                    !Array.isArray(o.scoring_config)
                      ? (o.scoring_config as Record<string, unknown>)
                      : {};
                  const val =
                    typeof sc.score === "number"
                      ? sc.score
                      : sc.is_correct === true
                        ? 1
                        : 0;
                  return Math.max(max, val);
                }, 0);

                if (maxOptScore > 0) {
                  hasAutoScoreConfig = true;
                  autoScoreMax += maxOptScore;
                  const selSc =
                    selectedOpt?.scoring_config &&
                    typeof selectedOpt.scoring_config === "object" &&
                    !Array.isArray(selectedOpt.scoring_config)
                      ? (selectedOpt.scoring_config as Record<string, unknown>)
                      : {};
                  const earned = !selectedOpt
                    ? 0
                    : typeof selSc.score === "number"
                      ? selSc.score
                      : selSc.is_correct === true
                        ? 1
                        : 0;
                  autoScoreSum += earned;
                  scoreDisplay = `${earned} / ${maxOptScore}`;
                }
              }

              otherQuestions.push({
                questionId: q.id,
                questionNumber: q.display_order,
                questionType: "single_choice",
                questionText: q.question_text,
                answerDisplay: selectedOpt?.option_text ?? "Belum Dijawab",
                isAnswered,
                scoreDisplay,
              });
            } else if (q.question_type === "rating_scale") {
              const isAnswered =
                ans?.answer_value !== null && ans?.answer_value !== undefined;
              if (isAnswered) computedAnsweredCount += 1;

              const cfg =
                q.config &&
                typeof q.config === "object" &&
                !Array.isArray(q.config)
                  ? (q.config as Record<string, unknown>)
                  : {};
              const scaleMax = typeof cfg.max === "number" ? cfg.max : 5;
              const weight =
                typeof cfg.weight === "number" && cfg.weight > 0
                  ? cfg.weight
                  : null;

              let scoreDisplay: string | null = null;
              if (assessment.scoring_mode === "automatic" && weight !== null) {
                hasAutoScoreConfig = true;
                const maxPoints = scaleMax * weight;
                autoScoreMax += maxPoints;
                const earned = isAnswered
                  ? Number(ans!.answer_value) * weight
                  : 0;
                autoScoreSum += earned;
                scoreDisplay = `${earned} / ${maxPoints}`;
              }

              otherQuestions.push({
                questionId: q.id,
                questionNumber: q.display_order,
                questionType: "rating_scale",
                questionText: q.question_text,
                answerDisplay: isAnswered
                  ? `${ans!.answer_value} / ${scaleMax}`
                  : "Belum Dijawab",
                isAnswered,
                scoreDisplay,
              });
            } else {
              const trimmed = ans?.answer_text?.trim() ?? "";
              const isAnswered = trimmed.length > 0;
              if (isAnswered) computedAnsweredCount += 1;

              otherQuestions.push({
                questionId: q.id,
                questionNumber: q.display_order,
                questionType: "text",
                questionText: q.question_text,
                answerDisplay: isAnswered ? trimmed : "Belum Dijawab",
                isAnswered,
                scoreDisplay: null,
              });
            }
          }

          // Strict business rule: NEVER produce an automatic score for DISC or scoring_mode === "none"
          const scoreSummaryLabel =
            !hasDiscQuestions &&
            assessment.scoring_mode === "automatic" &&
            hasAutoScoreConfig
              ? `${autoScoreSum} / ${autoScoreMax}`
              : !hasDiscQuestions && assessment.scoring_mode === "manual"
                ? "Penilaian Manual HRD"
                : null;

          candidateRows.push({
            rowKey: attempt ? attempt.id : `${fa.id}-not-started`,
            participantId: participant.id,
            fullName: participant.full_name,
            age: participant.age,
            gender: participant.gender,
            jobPosition: participant.job_position,
            testDate: participant.test_date,
            flowId: flow.id,
            flowAssessmentId: fa.id,
            assessmentId: assessment.id,
            assessmentTitle: assessment.title,
            scoringMode: assessment.scoring_mode,
            versionId: version.id,
            versionNumber: version.version_number,
            attemptId: attempt?.id ?? null,
            attemptNumber: attempt?.attempt_number ?? null,
            isPrimary: attempt ? attempt.id === primaryAttemptId : true,
            hasRetakes,
            status: rowStatus,
            statusLabel: statusToLabel(rowStatus),
            completionReason: attempt?.completion_reason ?? null,
            completionReasonLabel: completionReasonToLabel(
              attempt?.completion_reason ?? null,
              rowStatus,
            ),
            totalQuestions: versionQuestions.length,
            answeredCount: computedAnsweredCount,
            startedAtIso: attempt?.started_at ?? null,
            completedAtIso: attempt?.completed_at ?? null,
            startedAtWib: formatWibTimestamp(attempt?.started_at),
            completedAtWib: formatWibTimestamp(attempt?.completed_at),
            scoreSummaryLabel,
            isDiscAssessment: hasDiscQuestions,
            discQuestions,
            otherQuestions,
          });
        }
      }
    }
  }

  // Enforce safe memory/timeout cap for very large exports
  const maxLimit =
    request.format === "excel"
      ? MAX_EXCEL_ROWS
      : request.scope === "recap" && request.detailLevel === "summary"
        ? MAX_PDF_RECAP_ROWS
        : MAX_PDF_DETAILED_ATTEMPTS;

  const truncated = candidateRows.length > maxLimit;
  const rows = truncated ? candidateRows.slice(0, maxLimit) : candidateRows;

  // 6. Compute consistent, non-conflated summary metrics from `rows`
  const uniqueParticipantSet = new Set<string>();
  const participantAttemptStatuses = new Map<string, ReportRowStatus[]>();
  let totalAttempts = 0;
  let submittedAttempts = 0;
  let inProgressAttempts = 0;
  let timeExpiredAttempts = 0;
  let pendingVerificationRows = 0;

  for (const row of rows) {
    uniqueParticipantSet.add(row.participantId);
    const list = participantAttemptStatuses.get(row.participantId) ?? [];
    list.push(row.status);
    participantAttemptStatuses.set(row.participantId, list);

    if (row.status === "pending_verification") {
      pendingVerificationRows += 1;
    } else {
      totalAttempts += 1;
      if (row.status === "submitted") submittedAttempts += 1;
      if (row.status === "in_progress") inProgressAttempts += 1;
      if (row.status === "time_expired") timeExpiredAttempts += 1;
    }
  }

  let completedParticipants = 0;
  for (const statuses of participantAttemptStatuses.values()) {
    const attemptStatuses = statuses.filter(
      (s) => s !== "pending_verification",
    );
    if (
      attemptStatuses.length > 0 &&
      attemptStatuses.every((s) => s === "submitted" || s === "time_expired")
    ) {
      completedParticipants += 1;
    }
  }

  const pendingVerifications =
    request.participantId === "all" &&
    request.assessmentId === "all" &&
    (!request.jobPosition || request.jobPosition === "all") &&
    !request.search &&
    request.status === "all" &&
    !request.startDate &&
    !request.endDate
      ? Math.max(pendingApprovalsRes.count ?? 0, pendingVerificationRows)
      : pendingVerificationRows;

  // 7. Build flat DISC rows & Other Assessment sheets (only when detailLevel === "detailed")
  const discRows: ReportDiscFlatRow[] = [];
  const otherSheetMap = new Map<string, ReportOtherAssessmentSheet>();

  if (request.detailLevel === "detailed") {
    for (const row of rows) {
      if (row.discQuestions.length > 0) {
        for (const dq of row.discQuestions) {
          discRows.push({
            participantName: row.fullName,
            jobPosition: row.jobPosition,
            testDate: row.testDate,
            assessmentTitle: row.assessmentTitle,
            versionNumber: row.versionNumber ?? 1,
            attemptNumber: row.attemptNumber ?? 1,
            isPrimary: row.isPrimary,
            questionNumber: dq.questionNumber,
            statement1: dq.statements[0]?.text ?? "",
            statement2: dq.statements[1]?.text ?? "",
            statement3: dq.statements[2]?.text ?? "",
            statement4: dq.statements[3]?.text ?? "",
            selectedPText: dq.selectedPText ?? "Belum Dijawab",
            selectedKText: dq.selectedKText ?? "Belum Dijawab",
            answerStatus: dq.answerStatus,
          });
        }
      }

      if (row.otherQuestions.length > 0 && row.assessmentId) {
        let sheet = otherSheetMap.get(row.assessmentId);
        if (!sheet) {
          sheet = {
            assessmentId: row.assessmentId,
            assessmentTitle: row.assessmentTitle,
            scoringMode: row.scoringMode,
            includeScoreColumn: row.scoringMode === "automatic",
            rows: [],
          };
          otherSheetMap.set(row.assessmentId, sheet);
        }

        for (const oq of row.otherQuestions) {
          if (oq.scoreDisplay !== null) {
            sheet.includeScoreColumn = true;
          }
          sheet.rows.push({
            participantName: row.fullName,
            jobPosition: row.jobPosition,
            testDate: row.testDate,
            assessmentTitle: row.assessmentTitle,
            versionNumber: row.versionNumber ?? 1,
            attemptNumber: row.attemptNumber ?? 1,
            isPrimary: row.isPrimary,
            questionNumber: oq.questionNumber,
            questionTypeLabel: questionTypeToIndonesian(oq.questionType),
            questionText: oq.questionText,
            answerDisplay: oq.answerDisplay,
            statusLabel: oq.isAnswered ? "Terjawab" : "Belum Dijawab",
            scoreDisplay: oq.scoreDisplay,
          });
        }
      }
    }
  }

  // 8. Group attempts by participant for Individual / Detailed PDF views
  const bundleMap = new Map<string, ReportParticipantBundle>();
  for (const row of rows) {
    let bundle = bundleMap.get(row.participantId);
    if (!bundle) {
      bundle = {
        participantId: row.participantId,
        fullName: row.fullName,
        age: row.age,
        gender: row.gender,
        jobPosition: row.jobPosition,
        testDate: row.testDate,
        attempts: [],
      };
      bundleMap.set(row.participantId, bundle);
    }
    bundle.attempts.push(row);
  }

  return {
    branding: {
      platformName: branding.platformName,
      logoBuffer,
    },
    generatedAtIso,
    generatedAtWib,
    businessDate,
    request,
    selectedColumns,
    filterSummary,
    summary: {
      uniqueParticipants: uniqueParticipantSet.size,
      totalAttempts,
      completedParticipants,
      submittedAttempts,
      inProgressAttempts,
      timeExpiredAttempts,
      pendingVerifications,
    },
    rows,
    discRows,
    otherSheets: [...otherSheetMap.values()],
    participantBundles: [...bundleMap.values()],
    truncated,
    maxLimitApplied: truncated ? maxLimit : null,
  };
}
