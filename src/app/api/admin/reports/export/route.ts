import { NextResponse } from "next/server";
import { requireAdminApiAuth } from "@/lib/auth/admin";
import { renderExcelReportBuffer } from "@/lib/excel/report-excel-renderer";
import { renderPdfReportBuffer } from "@/lib/pdf/report-pdf-renderer";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { auditLogService } from "@/lib/services/foundation";
import { buildReportDataset } from "@/lib/services/report-dataset";
import {
  buildSafeReportFilename,
  reportExportRequestSchema,
} from "@/lib/validators/reports";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: Request) {
  const auth = await requireAdminApiAuth();
  if (!auth.ok) return auth.response;

  const rate = checkRateLimit({
    key: `admin:report-export:${auth.admin.id}`,
    limit: 15,
    windowMs: 60 * 1000,
  });

  if (!rate.allowed) {
    return NextResponse.json(
      {
        error:
          "Permintaan export terlalu sering. Silakan tunggu sebentar sebelum mengunduh laporan berikutnya.",
      },
      {
        status: 429,
        headers: {
          "Retry-After": String(rate.retryAfterSeconds),
          "Cache-Control": "no-store, private",
        },
      },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Format permintaan export tidak valid." },
      { status: 400, headers: { "Cache-Control": "no-store, private" } },
    );
  }

  const parsed = reportExportRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error:
          parsed.error.issues[0]?.message ?? "Parameter filter export tidak valid.",
      },
      { status: 400, headers: { "Cache-Control": "no-store, private" } },
    );
  }

  try {
    const dataset = await buildReportDataset(parsed.data);

    const fileBuffer =
      parsed.data.format === "excel"
        ? await renderExcelReportBuffer(dataset)
        : await renderPdfReportBuffer(dataset);

    const participantName =
      parsed.data.scope === "individual"
        ? (dataset.participantBundles[0]?.fullName ?? null)
        : null;

    const filename = buildSafeReportFilename({
      scope: parsed.data.scope,
      format: parsed.data.format,
      dateStamp: dataset.businessDate,
      participantName,
      jobPosition: parsed.data.jobPosition,
    });

    // Audit export activity (never logs participant answer contents)
    await auditLogService.record({
      adminId: auth.admin.id,
      action: "report.exported",
      entityType: "report",
      entityId:
        parsed.data.scope === "individual" &&
        parsed.data.participantId !== "all"
          ? parsed.data.participantId
          : null,
      metadata: {
        format: parsed.data.format,
        mode: parsed.data.mode,
        scope: parsed.data.scope,
        assessment_id: parsed.data.assessmentId,
        participant_id: parsed.data.participantId,
        job_position: parsed.data.jobPosition || "all",
        status: parsed.data.status,
        start_date: parsed.data.startDate || null,
        end_date: parsed.data.endDate || null,
        detail_level: parsed.data.detailLevel,
        include_retake_history: parsed.data.includeRetakeHistory,
        unique_participants: dataset.summary.uniqueParticipants,
        total_attempts: dataset.summary.totalAttempts,
        truncated: dataset.truncated,
      },
    });

    const contentType =
      parsed.data.format === "excel"
        ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        : "application/pdf";

    return new NextResponse(new Uint8Array(fileBuffer), {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Content-Length": String(fileBuffer.byteLength),
        "Cache-Control": "no-store, private, max-age=0",
        Pragma: "no-cache",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    console.error(
      "[POST /api/admin/reports/export]",
      error instanceof Error ? error.message : "Unknown export error",
    );
    return NextResponse.json(
      {
        error:
          "Gagal membuat file laporan. Silakan periksa filter dan coba kembali.",
      },
      { status: 500, headers: { "Cache-Control": "no-store, private" } },
    );
  }
}
