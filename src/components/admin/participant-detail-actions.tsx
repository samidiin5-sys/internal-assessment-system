"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  FileSpreadsheet,
  FileText,
  Loader2,
  Star,
} from "lucide-react";
import { triggerReportDownload } from "@/components/admin/report-export-helper";
import { Button } from "@/components/ui/button";
import { DEFAULT_REPORT_COLUMNS } from "@/lib/validators/reports";

interface ParticipantDetailActionsProps {
  participantId: string;
  hasAnyRetakes: boolean;
}

export function ParticipantDetailActions({
  participantId,
  hasAnyRetakes,
}: ParticipantDetailActionsProps) {
  const [busyFormat, setBusyFormat] = React.useState<"excel" | "pdf" | null>(
    null,
  );
  const [includeRetakes, setIncludeRetakes] = React.useState(false);
  const [feedback, setFeedback] = React.useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const handleDownload = async (format: "excel" | "pdf") => {
    setFeedback(null);
    setBusyFormat(format);

    const result = await triggerReportDownload({
      format,
      mode: "quick",
      scope: "individual",
      assessmentId: "all",
      participantId,
      jobPosition: "all",
      search: "",
      status: "all",
      startDate: "",
      endDate: "",
      detailLevel: "detailed",
      includeRetakeHistory: includeRetakes,
      columns: DEFAULT_REPORT_COLUMNS,
    });

    setBusyFormat(null);

    if (!result.ok) {
      setFeedback({
        type: "error",
        message: result.error ?? "Gagal mengunduh laporan peserta.",
      });
      return;
    }

    setFeedback({
      type: "success",
      message: `Berhasil mengunduh ${result.filename}.`,
    });
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={busyFormat !== null}
          onClick={() => void handleDownload("excel")}
        >
          {busyFormat === "excel" ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <FileSpreadsheet className="h-4 w-4 text-emerald-700" />
          )}
          {busyFormat === "excel" ? "Membuat Excel..." : "Download Excel"}
        </Button>

        <Button
          type="button"
          size="sm"
          disabled={busyFormat !== null}
          onClick={() => void handleDownload("pdf")}
        >
          {busyFormat === "pdf" ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <FileText className="h-4 w-4" />
          )}
          {busyFormat === "pdf"
            ? "Membuat PDF..."
            : "Download PDF Hasil Peserta"}
        </Button>
      </div>

      {hasAnyRetakes ? (
        <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-muted-foreground">
          <input
            type="checkbox"
            checked={includeRetakes}
            onChange={(e) => setIncludeRetakes(e.target.checked)}
            className="h-3.5 w-3.5 rounded border-input accent-primary"
          />
          Sertakan seluruh riwayat retake dalam file unduhan
        </label>
      ) : null}

      {feedback ? (
        <div
          role={feedback.type === "error" ? "alert" : "status"}
          className={
            feedback.type === "error"
              ? "flex items-center gap-1.5 text-xs text-red-700"
              : "flex items-center gap-1.5 text-xs text-emerald-700"
          }
        >
          {feedback.type === "error" ? (
            <AlertCircle className="h-3.5 w-3.5 shrink-0" />
          ) : (
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
          )}
          <span>{feedback.message}</span>
        </div>
      ) : null}
    </div>
  );
}

interface PrimaryAttemptButtonProps {
  participantId: string;
  flowAssessmentId: string;
  attemptId: string;
}

export function PrimaryAttemptButton({
  participantId,
  flowAssessmentId,
  attemptId,
}: PrimaryAttemptButtonProps) {
  const router = useRouter();
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const handleSetPrimary = async () => {
    setError(null);
    setBusy(true);
    try {
      const res = await fetch(
        `/api/admin/participants/${participantId}/primary-attempt`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ flowAssessmentId, attemptId }),
        },
      );
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Gagal menetapkan attempt utama.");
        return;
      }
      router.refresh();
    } catch {
      setError("Gangguan jaringan saat menyimpan pilihan attempt utama.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="inline-flex flex-col items-end gap-1">
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={busy}
        onClick={() => void handleSetPrimary()}
        className="h-7 px-2.5 text-xs"
      >
        {busy ? (
          <Loader2 className="h-3 w-3 animate-spin" />
        ) : (
          <Star className="h-3 w-3 text-amber-600" />
        )}
        Jadikan Attempt Utama
      </Button>
      {error ? (
        <span role="alert" className="text-[11px] text-red-700">
          {error}
        </span>
      ) : null}
    </div>
  );
}
