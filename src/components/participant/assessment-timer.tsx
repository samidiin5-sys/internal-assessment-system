"use client";

import * as React from "react";
import { AlertTriangle, Clock } from "lucide-react";
import { cn } from "@/lib/utils";

interface AssessmentTimerProps {
  enabled: boolean;
  remainingSeconds: number | null;
  totalSeconds: number | null;
  className?: string;
}

export function formatSecondsToHMS(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;

  return [hours, minutes, seconds]
    .map((unit) => String(unit).padStart(2, "0"))
    .join(":");
}

export function AssessmentTimer({
  enabled,
  remainingSeconds,
  totalSeconds,
  className,
}: AssessmentTimerProps) {
  // Per Section 9: if assessment has no timer, do not render a countdown.
  if (!enabled || remainingSeconds === null) {
    return null;
  }

  const warningThreshold = totalSeconds
    ? Math.min(300, Math.max(60, Math.floor(totalSeconds * 0.2)))
    : 300;
  const isCritical = remainingSeconds <= 60;
  const isWarning = !isCritical && remainingSeconds <= warningThreshold;

  return (
    <div
      role="timer"
      aria-live={isCritical ? "assertive" : "off"}
      aria-label={`Sisa waktu pengerjaan ${formatSecondsToHMS(remainingSeconds)}`}
      title="Sisa waktu dihitung berdasarkan deadline server."
      className={cn(
        "inline-flex items-center gap-2 rounded-md border px-3 py-1.5 text-xs font-semibold tabular-nums transition-colors sm:text-sm",
        isCritical
          ? "border-red-300 bg-red-50 text-red-800"
          : isWarning
            ? "border-amber-300 bg-amber-50 text-amber-900"
            : "border-navy-200 bg-navy-50 text-navy-900",
        className,
      )}
    >
      {isCritical || isWarning ? (
        <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      ) : (
        <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      )}
      <span>{formatSecondsToHMS(remainingSeconds)}</span>
      {isWarning || isCritical ? (
        <span className="hidden text-[11px] font-medium sm:inline">
          {isCritical ? "Segera berakhir" : "Waktu menipis"}
        </span>
      ) : null}
    </div>
  );
}
