import { z } from "zod";

export const REPORT_COLUMN_KEYS = [
  "fullName",
  "age",
  "gender",
  "jobPosition",
  "testDate",
  "assessmentTitle",
  "versionNumber",
  "status",
  "totalQuestions",
  "answeredCount",
  "startedAt",
  "completedAt",
  "completionReason",
] as const;

export type ReportColumnKey = (typeof REPORT_COLUMN_KEYS)[number];

export const REPORT_COLUMN_LABELS: Record<ReportColumnKey, string> = {
  fullName: "Nama Lengkap",
  age: "Usia",
  gender: "Jenis Kelamin",
  jobPosition: "Jabatan",
  testDate: "Tanggal Tes",
  assessmentTitle: "Nama Assessment",
  versionNumber: "Versi Assessment",
  status: "Status Pengerjaan",
  totalQuestions: "Jumlah Soal",
  answeredCount: "Jumlah Terjawab",
  startedAt: "Waktu Mulai",
  completedAt: "Waktu Selesai",
  completionReason: "Alasan Finalisasi",
};

export const DEFAULT_REPORT_COLUMNS: ReportColumnKey[] = [...REPORT_COLUMN_KEYS];

const isoDateRegex = /^\d{4}-\d{2}-\d{2}$/;

export const reportExportRequestSchema = z
  .object({
    format: z.enum(["excel", "pdf"]),
    mode: z.enum(["quick", "custom"]).default("quick"),
    scope: z.enum(["recap", "individual"]).default("recap"),
    assessmentId: z
      .union([z.literal("all"), z.string().uuid()])
      .optional()
      .default("all"),
    participantId: z
      .union([z.literal("all"), z.string().uuid()])
      .optional()
      .default("all"),
    jobPosition: z.string().trim().max(120).optional().default("all"),
    search: z.string().trim().max(120).optional().default(""),
    status: z
      .enum([
        "all",
        "submitted",
        "time_expired",
        "in_progress",
        "pending_verification",
        "not_started",
      ])
      .optional()
      .default("all"),
    startDate: z
      .string()
      .trim()
      .refine((v) => v === "" || isoDateRegex.test(v), {
        message: "Format tanggal mulai harus YYYY-MM-DD.",
      })
      .optional()
      .default(""),
    endDate: z
      .string()
      .trim()
      .refine((v) => v === "" || isoDateRegex.test(v), {
        message: "Format tanggal akhir harus YYYY-MM-DD.",
      })
      .optional()
      .default(""),
    detailLevel: z.enum(["summary", "detailed"]).optional().default("detailed"),
    includeRetakeHistory: z.boolean().optional().default(false),
    columns: z
      .array(z.enum(REPORT_COLUMN_KEYS))
      .min(1, "Pilih minimal satu kolom data untuk diekspor.")
      .optional(),
  })
  .superRefine((data, ctx) => {
    if (data.startDate && data.endDate && data.startDate > data.endDate) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["endDate"],
        message: "Tanggal akhir tidak boleh lebih awal dari tanggal mulai.",
      });
    }
    if (data.scope === "individual" && data.participantId === "all") {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["participantId"],
        message: "Laporan individual memerlukan peserta tertentu.",
      });
    }
  });

export type ReportExportRequest = z.infer<typeof reportExportRequestSchema>;

export const primaryAttemptUpdateSchema = z.object({
  flowAssessmentId: z.string().uuid("ID langkah assessment tidak valid."),
  attemptId: z.string().uuid("ID attempt tidak valid."),
});

/**
 * Neutralizes spreadsheet formula injection (CSV/Excel DDE & formula execution)
 * for any user-controlled string without altering stored database values.
 */
export function sanitizeExcelCell(value: string | null | undefined): string {
  if (value === null || value === undefined) return "";
  const str = String(value);
  if (str.length === 0) return "";
  const firstChar = str[0];
  if (
    firstChar === "=" ||
    firstChar === "+" ||
    firstChar === "-" ||
    firstChar === "@" ||
    firstChar === "\t" ||
    firstChar === "\r"
  ) {
    return `'${str}`;
  }
  return str;
}

/**
 * Builds an ASCII-safe download filename for Content-Disposition headers.
 */
export function buildSafeReportFilename(params: {
  scope: "recap" | "individual";
  format: "excel" | "pdf";
  dateStamp: string;
  participantName?: string | null;
  jobPosition?: string | null;
}): string {
  const ext = params.format === "excel" ? "xlsx" : "pdf";
  const cleanDate = params.dateStamp.replace(/[^0-9-]/g, "") || "report";

  const toSlug = (text: string) =>
    text
      .normalize("NFKD")
      .replace(/[^\w\s-]/g, "")
      .trim()
      .toLowerCase()
      .replace(/[\s_-]+/g, "-")
      .slice(0, 40);

  if (params.scope === "individual" && params.participantName) {
    const slug = toSlug(params.participantName);
    return `hasil-assessment-${slug || "peserta"}-${cleanDate}.${ext}`;
  }

  if (
    params.jobPosition &&
    params.jobPosition !== "all" &&
    params.jobPosition.trim()
  ) {
    const jobSlug = toSlug(params.jobPosition);
    if (jobSlug) {
      return `laporan-assessment-${jobSlug}-${cleanDate}.${ext}`;
    }
  }

  return `laporan-assessment-${cleanDate}.${ext}`;
}
