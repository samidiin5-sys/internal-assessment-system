import "server-only";

import { auditLogService } from "@/lib/services/foundation";
import { createSupabasePrivilegedClient } from "@/lib/supabase/admin";
import type {
  AssessmentMutationInput,
  QuestionMutationInput,
  VersionInstructionsInput,
} from "@/lib/validators/admin";
import type {
  AssessmentDefinition,
  AssessmentQuestion,
} from "@/types/assessment";
import type {
  AssessmentVersionStatus,
  Database,
  Json,
  ScoringMode,
} from "@/types/database";

type AssessmentRow = Database["public"]["Tables"]["assessments"]["Row"];
type VersionRow = Database["public"]["Tables"]["assessment_versions"]["Row"];
type QuestionRow = Database["public"]["Tables"]["questions"]["Row"];
type OptionRow = Database["public"]["Tables"]["question_options"]["Row"];

export interface AssessmentListItem {
  id: string;
  title: string;
  description: string;
  is_active: boolean;
  display_order: number;
  timer_enabled: boolean;
  duration_minutes: number | null;
  scoring_mode: ScoringMode;
  created_at: string;
  updated_at: string;
  publishedVersion: {
    id: string;
    version_number: number;
    question_count: number;
    published_at: string | null;
  } | null;
  draftVersion: {
    id: string;
    version_number: number;
    question_count: number;
  } | null;
  totalVersions: number;
}

export interface EditorQuestionItem extends QuestionRow {
  options: OptionRow[];
}

export interface AssessmentEditorPayload {
  assessment: AssessmentRow;
  versions: Array<{
    id: string;
    version_number: number;
    status: AssessmentVersionStatus;
    published_at: string | null;
    created_at: string;
    question_count: number;
  }>;
  selectedVersion: VersionRow;
  questions: EditorQuestionItem[];
}

export function splitMinutesToHoursAndMinutes(totalMinutes: number | null): {
  hours: number;
  minutes: number;
} {
  if (!totalMinutes || totalMinutes <= 0) {
    return { hours: 0, minutes: 0 };
  }
  return {
    hours: Math.floor(totalMinutes / 60),
    minutes: totalMinutes % 60,
  };
}

export function parseVersionInstructions(
  raw: Json,
): VersionInstructionsInput {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return {
      type: "general",
      summary: "",
      bulletPoints: [],
      guidanceNote: "",
    };
  }

  const obj = raw as Record<string, unknown>;
  const type = obj.type === "disc" ? "disc" : "general";
  const summary = typeof obj.summary === "string" ? obj.summary : "";
  const guidanceNote =
    typeof obj.guidanceNote === "string" ? obj.guidanceNote : "";
  const bulletPoints = Array.isArray(obj.bulletPoints)
    ? obj.bulletPoints.filter(
        (item): item is string =>
          typeof item === "string" && item.trim().length > 0,
      )
    : [];

  return { type, summary, bulletPoints, guidanceNote };
}

export async function listAssessmentsWithVersions(): Promise<
  AssessmentListItem[]
> {
  const supabase = createSupabasePrivilegedClient();

  const { data: assessments, error: aError } = await supabase
    .from("assessments")
    .select("*")
    .order("display_order", { ascending: true })
    .order("created_at", { ascending: true });

  if (aError) {
    throw new Error(`Gagal memuat daftar assessment: ${aError.message}`);
  }

  if (!assessments || assessments.length === 0) {
    return [];
  }

  const assessmentIds = assessments.map((a) => a.id);
  const { data: versions, error: vError } = await supabase
    .from("assessment_versions")
    .select("*")
    .in("assessment_id", assessmentIds)
    .order("version_number", { ascending: false });

  if (vError) {
    throw new Error(`Gagal memuat versi assessment: ${vError.message}`);
  }

  const versionIds = (versions ?? []).map((v) => v.id);
  const { data: questions } =
    versionIds.length > 0
      ? await supabase
          .from("questions")
          .select("id, assessment_version_id")
          .in("assessment_version_id", versionIds)
      : { data: [] };

  const countByVersion = new Map<string, number>();
  for (const q of questions ?? []) {
    countByVersion.set(
      q.assessment_version_id,
      (countByVersion.get(q.assessment_version_id) ?? 0) + 1,
    );
  }

  const versionsByAssessment = new Map<string, VersionRow[]>();
  for (const v of versions ?? []) {
    const list = versionsByAssessment.get(v.assessment_id) ?? [];
    list.push(v);
    versionsByAssessment.set(v.assessment_id, list);
  }

  return assessments.map((assessment) => {
    const list = versionsByAssessment.get(assessment.id) ?? [];
    const pub = list.find((v) => v.status === "published") ?? null;
    const draft = list.find((v) => v.status === "draft") ?? null;

    return {
      ...assessment,
      publishedVersion: pub
        ? {
            id: pub.id,
            version_number: pub.version_number,
            question_count: countByVersion.get(pub.id) ?? 0,
            published_at: pub.published_at,
          }
        : null,
      draftVersion: draft
        ? {
            id: draft.id,
            version_number: draft.version_number,
            question_count: countByVersion.get(draft.id) ?? 0,
          }
        : null,
      totalVersions: list.length,
    };
  });
}

export async function createAssessmentWithInitialDraft(params: {
  input: AssessmentMutationInput;
  adminId: string;
}): Promise<{ assessment: AssessmentRow; draftVersion: VersionRow }> {
  const supabase = createSupabasePrivilegedClient();
  const totalMinutes = params.input.timer_enabled
    ? params.input.duration_hours * 60 + params.input.duration_minutes
    : null;

  // Newly created assessment starts with is_active = false until it has a published version.
  const { data: assessment, error: createError } = await supabase
    .from("assessments")
    .insert({
      title: params.input.title,
      description: params.input.description,
      is_active: false,
      display_order: params.input.display_order,
      timer_enabled: params.input.timer_enabled,
      duration_minutes: totalMinutes,
      scoring_mode: params.input.scoring_mode,
    })
    .select("*")
    .single();

  if (createError || !assessment) {
    throw new Error(
      `Gagal membuat assessment: ${createError?.message ?? "Unknown error"}`,
    );
  }

  const isLikelyDisc = assessment.title.toLowerCase().includes("disc");
  const defaultInstructions: VersionInstructionsInput = isLikelyDisc
    ? {
        type: "disc",
        summary:
          "Pada setiap kelompok terdapat empat pernyataan. Pilih satu pernyataan yang PALING menggambarkan diri Anda (P) dan satu pernyataan yang PALING TIDAK menggambarkan diri Anda (K).",
        bulletPoints: [
          "P = Paling Menggambarkan Diri",
          "K = Paling Tidak Menggambarkan Diri",
          "Setiap kelompok terdiri dari empat pernyataan.",
          "P dan K tidak boleh dipilih pada pernyataan yang sama.",
        ],
        guidanceNote:
          "Jawablah berdasarkan kondisi dan kebiasaan diri Anda, bukan berdasarkan jawaban yang dianggap paling baik.",
      }
    : {
        type: "general",
        summary:
          "Bacalah setiap pertanyaan dengan saksama dan pilih atau tuliskan jawaban yang paling sesuai dengan kondisi Anda.",
        bulletPoints: [
          "Pastikan setiap pertanyaan wajib terisi sebelum mengirim.",
          "Jawaban yang sudah dikirim akan terkunci dan tidak dapat diubah.",
        ],
        guidanceNote:
          "Jawablah secara jujur berdasarkan pengalaman dan kebiasaan kerja Anda sehari-hari.",
      };

  const { data: draftVersion, error: versionError } = await supabase
    .from("assessment_versions")
    .insert({
      assessment_id: assessment.id,
      version_number: 1,
      status: "draft",
      instructions: defaultInstructions as unknown as Json,
    })
    .select("*")
    .single();

  if (versionError || !draftVersion) {
    await supabase.from("assessments").delete().eq("id", assessment.id);
    throw new Error(
      `Gagal membuat versi draft awal: ${versionError?.message ?? "Unknown error"}`,
    );
  }

  await auditLogService.record({
    adminId: params.adminId,
    action: "assessment.created",
    entityType: "assessment",
    entityId: assessment.id,
    metadata: {
      title: assessment.title,
      scoring_mode: assessment.scoring_mode,
      timer_enabled: assessment.timer_enabled,
      duration_minutes: assessment.duration_minutes,
    },
  });

  return { assessment, draftVersion };
}

export async function updateAssessmentMetadata(params: {
  assessmentId: string;
  input: AssessmentMutationInput;
  adminId: string;
}): Promise<AssessmentRow> {
  const supabase = createSupabasePrivilegedClient();

  if (params.input.is_active) {
    // Ensure assessment has a published version before activating for participants.
    const { data: publishedVersion } = await supabase
      .from("assessment_versions")
      .select("id")
      .eq("assessment_id", params.assessmentId)
      .eq("status", "published")
      .maybeSingle();

    if (!publishedVersion) {
      throw new Error(
        "Assessment belum dapat diaktifkan sebelum memiliki minimal satu versi berstatus Published.",
      );
    }
  }

  const totalMinutes = params.input.timer_enabled
    ? params.input.duration_hours * 60 + params.input.duration_minutes
    : null;

  const { data: updated, error } = await supabase
    .from("assessments")
    .update({
      title: params.input.title,
      description: params.input.description,
      is_active: params.input.is_active,
      display_order: params.input.display_order,
      timer_enabled: params.input.timer_enabled,
      duration_minutes: totalMinutes,
      scoring_mode: params.input.scoring_mode,
    })
    .eq("id", params.assessmentId)
    .select("*")
    .single();

  if (error || !updated) {
    if (error?.code === "23505") {
      throw new Error(
        `Urutan tampil #${params.input.display_order} sudah digunakan oleh assessment aktif lain. Gunakan nomor urutan berbeda.`,
      );
    }
    throw new Error(
      `Gagal memperbarui assessment: ${error?.message ?? "Unknown error"}`,
    );
  }

  await auditLogService.record({
    adminId: params.adminId,
    action: "assessment.updated",
    entityType: "assessment",
    entityId: updated.id,
    metadata: {
      title: updated.title,
      is_active: updated.is_active,
      display_order: updated.display_order,
      timer_enabled: updated.timer_enabled,
      duration_minutes: updated.duration_minutes,
      scoring_mode: updated.scoring_mode,
    },
  });

  return updated;
}

export async function getAssessmentEditorPayload(
  assessmentId: string,
  requestedVersionId?: string,
): Promise<AssessmentEditorPayload | null> {
  const supabase = createSupabasePrivilegedClient();

  const { data: assessment, error: aError } = await supabase
    .from("assessments")
    .select("*")
    .eq("id", assessmentId)
    .maybeSingle();

  if (aError || !assessment) {
    return null;
  }

  const { data: versions, error: vError } = await supabase
    .from("assessment_versions")
    .select("*")
    .eq("assessment_id", assessmentId)
    .order("version_number", { ascending: false });

  if (vError || !versions || versions.length === 0) {
    return null;
  }

  const versionIds = versions.map((v) => v.id);
  const { data: allQuestions } = await supabase
    .from("questions")
    .select("id, assessment_version_id")
    .in("assessment_version_id", versionIds);

  const countByVersion = new Map<string, number>();
  for (const q of allQuestions ?? []) {
    countByVersion.set(
      q.assessment_version_id,
      (countByVersion.get(q.assessment_version_id) ?? 0) + 1,
    );
  }

  const selectedVersion =
    (requestedVersionId
      ? versions.find((v) => v.id === requestedVersionId)
      : undefined) ??
    versions.find((v) => v.status === "draft") ??
    versions.find((v) => v.status === "published") ??
    versions[0]!;

  const { data: questionRows, error: qError } = await supabase
    .from("questions")
    .select("*")
    .eq("assessment_version_id", selectedVersion.id)
    .order("display_order", { ascending: true });

  if (qError) {
    throw new Error(`Gagal memuat pertanyaan: ${qError.message}`);
  }

  const questionIds = (questionRows ?? []).map((q) => q.id);
  const { data: optionRows } =
    questionIds.length > 0
      ? await supabase
          .from("question_options")
          .select("*")
          .in("question_id", questionIds)
          .order("display_order", { ascending: true })
      : { data: [] };

  const optionsByQuestion = new Map<string, OptionRow[]>();
  for (const opt of optionRows ?? []) {
    const list = optionsByQuestion.get(opt.question_id) ?? [];
    list.push(opt);
    optionsByQuestion.set(opt.question_id, list);
  }

  const questions: EditorQuestionItem[] = (questionRows ?? []).map((q) => ({
    ...q,
    options: optionsByQuestion.get(q.id) ?? [],
  }));

  return {
    assessment,
    versions: versions.map((v) => ({
      id: v.id,
      version_number: v.version_number,
      status: v.status,
      published_at: v.published_at,
      created_at: v.created_at,
      question_count: countByVersion.get(v.id) ?? 0,
    })),
    selectedVersion,
    questions,
  };
}

/**
 * Creates a new draft version (cloning instructions, questions, and options from the
 * latest published/previous version) so published versions remain strictly immutable.
 */
export async function createNewDraftVersionFromLatest(params: {
  assessmentId: string;
  adminId: string;
}): Promise<VersionRow> {
  const supabase = createSupabasePrivilegedClient();

  const { data: versions, error: vError } = await supabase
    .from("assessment_versions")
    .select("*")
    .eq("assessment_id", params.assessmentId)
    .order("version_number", { ascending: false });

  if (vError || !versions || versions.length === 0) {
    throw new Error("Versi assessment tidak ditemukan.");
  }

  const existingDraft = versions.find((v) => v.status === "draft");
  if (existingDraft) {
    return existingDraft;
  }

  const sourceVersion =
    versions.find((v) => v.status === "published") ?? versions[0]!;
  const nextVersionNumber = (versions[0]?.version_number ?? 0) + 1;

  const { data: newDraft, error: insertVersionError } = await supabase
    .from("assessment_versions")
    .insert({
      assessment_id: params.assessmentId,
      version_number: nextVersionNumber,
      status: "draft",
      instructions: sourceVersion.instructions,
    })
    .select("*")
    .single();

  if (insertVersionError || !newDraft) {
    throw new Error(
      `Gagal membuat versi draft baru: ${insertVersionError?.message ?? "Unknown error"}`,
    );
  }

  // Clone source questions & options
  const { data: sourceQuestions } = await supabase
    .from("questions")
    .select("*")
    .eq("assessment_version_id", sourceVersion.id)
    .order("display_order", { ascending: true });

  if (sourceQuestions && sourceQuestions.length > 0) {
    const sourceQuestionIds = sourceQuestions.map((q) => q.id);
    const { data: sourceOptions } = await supabase
      .from("question_options")
      .select("*")
      .in("question_id", sourceQuestionIds)
      .order("display_order", { ascending: true });

    const optionsByQuestion = new Map<string, OptionRow[]>();
    for (const opt of sourceOptions ?? []) {
      const list = optionsByQuestion.get(opt.question_id) ?? [];
      list.push(opt);
      optionsByQuestion.set(opt.question_id, list);
    }

    for (const q of sourceQuestions) {
      const { data: clonedQuestion, error: cqError } = await supabase
        .from("questions")
        .insert({
          assessment_version_id: newDraft.id,
          question_type: q.question_type,
          question_text: q.question_text,
          display_order: q.display_order,
          is_required: q.is_required,
          config: q.config,
        })
        .select("id")
        .single();

      if (cqError || !clonedQuestion) {
        throw new Error(
          `Gagal menyalin soal ke draft baru: ${cqError?.message ?? "Unknown error"}`,
        );
      }

      const opts = optionsByQuestion.get(q.id) ?? [];
      if (opts.length > 0) {
        const { error: coError } = await supabase
          .from("question_options")
          .insert(
            opts.map((opt) => ({
              question_id: clonedQuestion.id,
              option_text: opt.option_text,
              display_order: opt.display_order,
              scoring_config: opt.scoring_config,
            })),
          );

        if (coError) {
          throw new Error(
            `Gagal menyalin pilihan jawaban ke draft baru: ${coError.message}`,
          );
        }
      }
    }
  }

  await auditLogService.record({
    adminId: params.adminId,
    action: "assessment_version.draft_created",
    entityType: "assessment_version",
    entityId: newDraft.id,
    metadata: {
      assessment_id: params.assessmentId,
      version_number: newDraft.version_number,
      cloned_from_version_id: sourceVersion.id,
    },
  });

  return newDraft;
}

export async function updateDraftInstructions(params: {
  versionId: string;
  instructions: VersionInstructionsInput;
  adminId: string;
}): Promise<VersionRow> {
  const supabase = createSupabasePrivilegedClient();

  const { data: version, error: fetchError } = await supabase
    .from("assessment_versions")
    .select("id, status")
    .eq("id", params.versionId)
    .maybeSingle();

  if (fetchError || !version) {
    throw new Error("Versi assessment tidak ditemukan.");
  }

  if (version.status !== "draft") {
    throw new Error(
      "Instruksi hanya dapat diubah pada versi berstatus Draft.",
    );
  }

  const { data: updated, error } = await supabase
    .from("assessment_versions")
    .update({
      instructions: params.instructions as unknown as Json,
    })
    .eq("id", params.versionId)
    .select("*")
    .single();

  if (error || !updated) {
    throw new Error(
      `Gagal menyimpan instruksi draft: ${error?.message ?? "Unknown error"}`,
    );
  }

  await auditLogService.record({
    adminId: params.adminId,
    action: "assessment_version.instructions_updated",
    entityType: "assessment_version",
    entityId: updated.id,
  });

  return updated;
}

export async function createDraftQuestion(params: {
  versionId: string;
  input: QuestionMutationInput;
  adminId: string;
}): Promise<EditorQuestionItem> {
  const supabase = createSupabasePrivilegedClient();

  const { data: version } = await supabase
    .from("assessment_versions")
    .select("id, status")
    .eq("id", params.versionId)
    .maybeSingle();

  if (!version || version.status !== "draft") {
    throw new Error("Soal hanya dapat ditambahkan pada versi berstatus Draft.");
  }

  const { data: existingQuestions } = await supabase
    .from("questions")
    .select("display_order")
    .eq("assessment_version_id", params.versionId)
    .order("display_order", { ascending: false })
    .limit(1);

  const nextOrder = (existingQuestions?.[0]?.display_order ?? 0) + 1;

  const { data: question, error: qError } = await supabase
    .from("questions")
    .insert({
      assessment_version_id: params.versionId,
      question_type: params.input.question_type,
      question_text: params.input.question_text,
      display_order: nextOrder,
      is_required: params.input.is_required,
      config: (params.input.config ?? {}) as unknown as Json,
    })
    .select("*")
    .single();

  if (qError || !question) {
    throw new Error(
      `Gagal menambah pertanyaan: ${qError?.message ?? "Unknown error"}`,
    );
  }

  let createdOptions: OptionRow[] = [];
  if (
    params.input.question_type === "disc_pk" ||
    params.input.question_type === "single_choice"
  ) {
    const { data: optRows, error: optError } = await supabase
      .from("question_options")
      .insert(
        params.input.options.map((opt, idx) => ({
          question_id: question.id,
          option_text: opt.option_text,
          display_order: idx + 1,
          scoring_config:
            params.input.question_type === "disc_pk"
              ? ({} as Json)
              : ((opt.scoring_config ?? {}) as unknown as Json),
        })),
      )
      .select("*")
      .order("display_order", { ascending: true });

    if (optError) {
      await supabase.from("questions").delete().eq("id", question.id);
      throw new Error(`Gagal menyimpan pilihan jawaban: ${optError.message}`);
    }
    createdOptions = optRows ?? [];
  }

  await auditLogService.record({
    adminId: params.adminId,
    action: "question.created",
    entityType: "question",
    entityId: question.id,
    metadata: {
      assessment_version_id: params.versionId,
      question_type: question.question_type,
    },
  });

  return { ...question, options: createdOptions };
}

export async function updateDraftQuestion(params: {
  versionId: string;
  questionId: string;
  input: QuestionMutationInput;
  adminId: string;
}): Promise<EditorQuestionItem> {
  const supabase = createSupabasePrivilegedClient();

  const { data: version } = await supabase
    .from("assessment_versions")
    .select("id, status")
    .eq("id", params.versionId)
    .maybeSingle();

  if (!version || version.status !== "draft") {
    throw new Error("Soal hanya dapat diubah pada versi berstatus Draft.");
  }

  const { data: question, error: qError } = await supabase
    .from("questions")
    .update({
      question_type: params.input.question_type,
      question_text: params.input.question_text,
      is_required: params.input.is_required,
      config: (params.input.config ?? {}) as unknown as Json,
    })
    .eq("id", params.questionId)
    .eq("assessment_version_id", params.versionId)
    .select("*")
    .single();

  if (qError || !question) {
    throw new Error(
      `Gagal memperbarui pertanyaan: ${qError?.message ?? "Unknown error"}`,
    );
  }

  // Replace options cleanly for draft question
  const { error: delError } = await supabase
    .from("question_options")
    .delete()
    .eq("question_id", question.id);

  if (delError) {
    throw new Error(`Gagal memperbarui opsi jawaban: ${delError.message}`);
  }

  let updatedOptions: OptionRow[] = [];
  if (
    params.input.question_type === "disc_pk" ||
    params.input.question_type === "single_choice"
  ) {
    const { data: optRows, error: optError } = await supabase
      .from("question_options")
      .insert(
        params.input.options.map((opt, idx) => ({
          question_id: question.id,
          option_text: opt.option_text,
          display_order: idx + 1,
          scoring_config:
            params.input.question_type === "disc_pk"
              ? ({} as Json)
              : ((opt.scoring_config ?? {}) as unknown as Json),
        })),
      )
      .select("*")
      .order("display_order", { ascending: true });

    if (optError) {
      throw new Error(`Gagal menyimpan pilihan jawaban: ${optError.message}`);
    }
    updatedOptions = optRows ?? [];
  }

  await auditLogService.record({
    adminId: params.adminId,
    action: "question.updated",
    entityType: "question",
    entityId: question.id,
    metadata: {
      assessment_version_id: params.versionId,
      question_type: question.question_type,
    },
  });

  return { ...question, options: updatedOptions };
}

export async function deleteDraftQuestion(params: {
  versionId: string;
  questionId: string;
  adminId: string;
}): Promise<void> {
  const supabase = createSupabasePrivilegedClient();

  const { data: version } = await supabase
    .from("assessment_versions")
    .select("id, status")
    .eq("id", params.versionId)
    .maybeSingle();

  if (!version || version.status !== "draft") {
    throw new Error("Pertanyaan hanya dapat dihapus pada versi Draft.");
  }

  const { error } = await supabase
    .from("questions")
    .delete()
    .eq("id", params.questionId)
    .eq("assessment_version_id", params.versionId);

  if (error) {
    throw new Error(`Gagal menghapus pertanyaan: ${error.message}`);
  }

  // Re-pack remaining display_order sequentially without gaps
  const { data: remaining } = await supabase
    .from("questions")
    .select("id")
    .eq("assessment_version_id", params.versionId)
    .order("display_order", { ascending: true });

  if (remaining && remaining.length > 0) {
    await reorderDraftQuestions({
      versionId: params.versionId,
      orderedQuestionIds: remaining.map((r) => r.id),
      adminId: params.adminId,
      skipAudit: true,
    });
  }

  await auditLogService.record({
    adminId: params.adminId,
    action: "question.deleted",
    entityType: "question",
    entityId: params.questionId,
    metadata: { assessment_version_id: params.versionId },
  });
}

/**
 * Reorders draft questions safely using a temporary high offset so the
 * UNIQUE (assessment_version_id, display_order) constraint is never violated mid-update.
 */
export async function reorderDraftQuestions(params: {
  versionId: string;
  orderedQuestionIds: string[];
  adminId: string;
  skipAudit?: boolean;
}): Promise<void> {
  const supabase = createSupabasePrivilegedClient();

  const { data: version } = await supabase
    .from("assessment_versions")
    .select("id, status")
    .eq("id", params.versionId)
    .maybeSingle();

  if (!version || version.status !== "draft") {
    throw new Error("Urutan soal hanya dapat diubah pada versi Draft.");
  }

  const OFFSET = 10000;
  for (let i = 0; i < params.orderedQuestionIds.length; i += 1) {
    const qId = params.orderedQuestionIds[i]!;
    const { error } = await supabase
      .from("questions")
      .update({ display_order: OFFSET + i + 1 })
      .eq("id", qId)
      .eq("assessment_version_id", params.versionId);
    if (error) {
      throw new Error(`Gagal menyiapkan urutan soal: ${error.message}`);
    }
  }

  for (let i = 0; i < params.orderedQuestionIds.length; i += 1) {
    const qId = params.orderedQuestionIds[i]!;
    const { error } = await supabase
      .from("questions")
      .update({ display_order: i + 1 })
      .eq("id", qId)
      .eq("assessment_version_id", params.versionId);
    if (error) {
      throw new Error(`Gagal menyimpan urutan soal: ${error.message}`);
    }
  }

  if (!params.skipAudit) {
    await auditLogService.record({
      adminId: params.adminId,
      action: "question.reordered",
      entityType: "assessment_version",
      entityId: params.versionId,
      metadata: { question_count: params.orderedQuestionIds.length },
    });
  }
}

/**
 * Validates every question, option, and scoring configuration before calling
 * the atomic PostgreSQL RPC `publish_assessment_version`.
 */
export async function validateAndPublishDraftVersion(params: {
  assessmentId: string;
  versionId: string;
  adminId: string;
}): Promise<VersionRow> {
  const payload = await getAssessmentEditorPayload(
    params.assessmentId,
    params.versionId,
  );

  if (!payload || payload.selectedVersion.id !== params.versionId) {
    throw new Error("Versi assessment tidak ditemukan.");
  }

  if (payload.selectedVersion.status !== "draft") {
    throw new Error("Hanya versi berstatus Draft yang dapat dipublikasikan.");
  }

  if (payload.questions.length === 0) {
    throw new Error(
      "Tidak dapat mempublikasikan assessment tanpa pertanyaan. Tambahkan minimal 1 pertanyaan.",
    );
  }

  const hasDiscQuestions = payload.questions.some(
    (q) => q.question_type === "disc_pk",
  );
  if (hasDiscQuestions && payload.assessment.scoring_mode === "automatic") {
    throw new Error(
      "Assessment dengan soal DISC P/K tidak boleh menggunakan scoring mode Automatic. Ubah ke None (tanpa skor otomatis).",
    );
  }

  const errors: string[] = [];

  for (const q of payload.questions) {
    if (q.question_type === "disc_pk") {
      if (q.options.length !== 4) {
        errors.push(
          `Soal #${q.display_order} (DISC P/K) wajib memiliki tepat 4 pernyataan (saat ini ${q.options.length}).`,
        );
      }
    } else if (q.question_type === "single_choice") {
      if (q.options.length < 2) {
        errors.push(
          `Soal #${q.display_order} (Single Choice) minimal memiliki 2 pilihan jawaban.`,
        );
      }
      if (payload.assessment.scoring_mode === "automatic") {
        const hasKeyOrScore = q.options.some((opt) => {
          const cfg =
            opt.scoring_config &&
            typeof opt.scoring_config === "object" &&
            !Array.isArray(opt.scoring_config)
              ? (opt.scoring_config as Record<string, unknown>)
              : {};
          return cfg.is_correct === true || typeof cfg.score === "number";
        });
        if (!hasKeyOrScore) {
          errors.push(
            `Soal #${q.display_order} (Single Choice) memerlukan kunci jawaban atau skor karena scoring mode Automatic aktif.`,
          );
        }
      }
    } else if (q.question_type === "rating_scale") {
      const cfg =
        q.config && typeof q.config === "object" && !Array.isArray(q.config)
          ? (q.config as Record<string, unknown>)
          : {};
      const min = typeof cfg.min === "number" ? cfg.min : 1;
      const max = typeof cfg.max === "number" ? cfg.max : 5;
      if (min >= max) {
        errors.push(
          `Soal #${q.display_order} (Rating Scale) memiliki rentang skala tidak valid (${min}–${max}).`,
        );
      }
    } else if (q.question_type === "text") {
      if (payload.assessment.scoring_mode === "automatic") {
        errors.push(
          `Soal #${q.display_order} (Text Response) tidak mendukung scoring Automatic; gunakan Manual atau None.`,
        );
      }
    }
  }

  if (errors.length > 0) {
    throw new Error(errors.join(" "));
  }

  const supabase = createSupabasePrivilegedClient();
  const { data: published, error: rpcError } = await supabase.rpc(
    "publish_assessment_version",
    {
      p_version_id: params.versionId,
      p_admin_id: params.adminId,
    },
  );

  if (rpcError || !published) {
    throw new Error(
      `Gagal mempublikasikan versi: ${rpcError?.message ?? "Unknown error"}`,
    );
  }

  return published;
}

/**
 * Maps a database assessment version into the Phase 2 `AssessmentDefinition`
 * contract so Admin Preview reuses the exact participant UI components
 * without touching production participant/attempt tables.
 */
export function mapDbVersionToPreviewDefinition(
  payload: AssessmentEditorPayload,
): AssessmentDefinition {
  const { assessment, selectedVersion, questions } = payload;
  const parsedInstructions = parseVersionInstructions(
    selectedVersion.instructions,
  );
  const { hours, minutes } = splitMinutesToHoursAndMinutes(
    assessment.duration_minutes,
  );

  const hasDisc = questions.some((q) => q.question_type === "disc_pk");
  const mappedQuestions: AssessmentQuestion[] = questions.map((q) => {
    const cfg =
      q.config && typeof q.config === "object" && !Array.isArray(q.config)
        ? (q.config as Record<string, unknown>)
        : {};

    if (q.question_type === "disc_pk") {
      const padded = [0, 1, 2, 3].map((idx) => {
        const opt = q.options[idx];
        return {
          id: opt?.id ?? `${q.id}-placeholder-${idx}`,
          label: opt?.option_text ?? `(Pernyataan ${idx + 1} belum diisi)`,
        };
      }) as [
        { id: string; label: string },
        { id: string; label: string },
        { id: string; label: string },
        { id: string; label: string },
      ];

      return {
        id: q.id,
        order: q.display_order,
        format: "disc",
        prompt: q.question_text,
        required: q.is_required,
        statements: padded,
      };
    }

    if (q.question_type === "single_choice") {
      return {
        id: q.id,
        order: q.display_order,
        format: "single_choice",
        prompt: q.question_text,
        required: q.is_required,
        options: q.options.map((opt) => ({
          id: opt.id,
          label: opt.option_text,
        })),
      };
    }

    if (q.question_type === "rating_scale") {
      return {
        id: q.id,
        order: q.display_order,
        format: "rating_scale",
        prompt: q.question_text,
        required: q.is_required,
        min: typeof cfg.min === "number" ? cfg.min : 1,
        max: typeof cfg.max === "number" ? cfg.max : 5,
        minLabel:
          typeof cfg.min_label === "string" && cfg.min_label
            ? cfg.min_label
            : "Sangat Rendah",
        maxLabel:
          typeof cfg.max_label === "string" && cfg.max_label
            ? cfg.max_label
            : "Sangat Tinggi",
      };
    }

    const variant =
      cfg.text_variant === "short_text" ? "short_text" : "long_text";
    return {
      id: q.id,
      order: q.display_order,
      format: variant,
      prompt: q.question_text,
      required: q.is_required,
      placeholder:
        typeof cfg.placeholder === "string" && cfg.placeholder
          ? cfg.placeholder
          : "Tuliskan jawaban Anda di sini...",
      maxLength:
        typeof cfg.max_length === "number"
          ? cfg.max_length
          : variant === "short_text"
            ? 250
            : 1500,
    };
  });

  const isDiscInstructions = parsedInstructions.type === "disc" || hasDisc;

  return {
    id: selectedVersion.id,
    slug: assessment.id,
    order: assessment.display_order,
    title: assessment.title,
    categoryLabel: `Versi ${selectedVersion.version_number} (${selectedVersion.status.toUpperCase()})`,
    description: assessment.description,
    timer: {
      enabled: assessment.timer_enabled,
      hours,
      minutes,
    },
    instructions: {
      type: isDiscInstructions ? "disc" : "general",
      summary:
        parsedInstructions.summary ||
        (isDiscInstructions
          ? "Pilih satu pernyataan P (Paling Menggambarkan Diri) dan satu pernyataan K (Paling Tidak Menggambarkan Diri) yang berbeda pada setiap kelompok."
          : "Bacalah setiap pertanyaan dengan cermat dan jawab sesuai kondisi Anda."),
      bulletPoints:
        parsedInstructions.bulletPoints.length > 0
          ? parsedInstructions.bulletPoints
          : isDiscInstructions
            ? [
                "P = Paling Menggambarkan Diri",
                "K = Paling Tidak Menggambarkan Diri",
                "Satu kelompok terdiri dari empat pernyataan.",
                "P dan K tidak boleh berada pada pernyataan yang sama.",
              ]
            : ["Lengkapi setiap pertanyaan wajib sebelum mengirim jawaban."],
      guidanceNote:
        parsedInstructions.guidanceNote ||
        "Jawablah berdasarkan kondisi dan kebiasaan diri Anda, bukan berdasarkan jawaban yang dianggap paling baik.",
      ...(isDiscInstructions
        ? {
            discExample: {
              statements: [
                {
                  label: "Berinisiatif memimpin diskusi saat tim butuh arahan",
                  isMost: true,
                },
                {
                  label: "Mudah membangun obrolan hangat dengan orang baru",
                },
                {
                  label: "Menyukai alur kerja yang tenang dan teratur",
                  isLeast: true,
                },
                {
                  label: "Memeriksa kembali detail laporan sebelum dikirim",
                },
              ],
              explanation:
                "Contoh: satu pernyataan dipilih sebagai P dan pernyataan berbeda dipilih sebagai K.",
            },
          }
        : {}),
    },
    questions: mappedQuestions,
  };
}
