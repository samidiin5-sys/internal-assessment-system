"use client";

import type { ReportExportRequest } from "@/lib/validators/reports";

export interface ReportDownloadResult {
  ok: boolean;
  filename?: string;
  error?: string;
}

function parseFilenameFromHeader(
  headerValue: string | null,
  fallbackFormat: "excel" | "pdf",
): string {
  if (headerValue) {
    const match = headerValue.match(/filename="?([^"]+)"?/i);
    if (match?.[1]) {
      return match[1];
    }
  }
  return fallbackFormat === "excel"
    ? "laporan-assessment.xlsx"
    : "laporan-assessment.pdf";
}

export async function triggerReportDownload(
  payload: ReportExportRequest,
): Promise<ReportDownloadResult> {
  try {
    const response = await fetch("/api/admin/reports/export", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      let message = "Gagal membuat file laporan.";
      try {
        const json = (await response.json()) as { error?: string };
        if (json.error) message = json.error;
      } catch {
        // Response wasn't JSON
      }
      return { ok: false, error: message };
    }

    const blob = await response.blob();
    if (blob.size === 0) {
      return {
        ok: false,
        error: "File laporan yang dihasilkan kosong. Silakan coba lagi.",
      };
    }

    const filename = parseFilenameFromHeader(
      response.headers.get("Content-Disposition"),
      payload.format,
    );

    const objectUrl = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = objectUrl;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();

    window.setTimeout(() => {
      URL.revokeObjectURL(objectUrl);
    }, 1000);

    return { ok: true, filename };
  } catch {
    return {
      ok: false,
      error: "Terjadi gangguan jaringan saat mengunduh laporan.",
    };
  }
}
