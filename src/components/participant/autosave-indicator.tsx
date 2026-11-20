"use client";

import * as React from "react";
import { AlertCircle, CheckCircle2, Cloud, Loader2, RefreshCw } from "lucide-react";
import { cn } from "@/lib/utils";
import type { AutosaveStatus } from "@/types/assessment";

interface AutosaveIndicatorProps {
  status: AutosaveStatus;
  errorMessage?: string | null;
  onRetry?: () => void;
  className?: string;
}

export function AutosaveIndicator({
  status,
  errorMessage,
  onRetry,
  className,
}: AutosaveIndicatorProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      title={
        errorMessage ??
        "Jawaban disimpan otomatis ke server setiap kali Anda memilih atau mengubah jawaban."
      }
      className={cn("inline-flex items-center gap-1.5 text-xs", className)}
    >
      {status === "idle" ? (
        <>
          <Cloud className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
          <span className="text-muted-foreground">Belum ada perubahan</span>
        </>
      ) : null}

      {status === "saving" ? (
        <>
          <Loader2
            className="h-3.5 w-3.5 animate-spin text-navy-600"
            aria-hidden="true"
          />
          <span className="font-medium text-navy-700">Menyimpan...</span>
        </>
      ) : null}

      {status === "saved" ? (
        <>
          <CheckCircle2
            className="h-3.5 w-3.5 text-emerald-600"
            aria-hidden="true"
          />
          <span className="font-medium text-emerald-700">Tersimpan</span>
        </>
      ) : null}

      {status === "error" ? (
        <div className="inline-flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 font-medium text-red-700">
            <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
            Gagal menyimpan
          </span>
          {onRetry ? (
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex items-center gap-1 rounded border border-red-200 bg-red-50 px-2 py-0.5 text-[11px] font-medium text-red-800 transition-colors hover:bg-red-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <RefreshCw className="h-3 w-3" />
              Coba Lagi
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
