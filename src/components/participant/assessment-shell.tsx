"use client";

import * as React from "react";
import { Check, Lock } from "lucide-react";
import { cn } from "@/lib/utils";
import type {
  AssessmentAttemptState,
  AssessmentDefinition,
} from "@/types/assessment";

export type JourneyStepKey =
  | "identity"
  | "instructions"
  | "test"
  | "review"
  | "complete";

const STEPS: { key: JourneyStepKey; label: string }[] = [
  { key: "identity", label: "Data Diri" },
  { key: "instructions", label: "Panduan" },
  { key: "test", label: "Pengerjaan" },
  { key: "review", label: "Tinjauan" },
  { key: "complete", label: "Selesai" },
];

interface AssessmentShellProps {
  currentStep: JourneyStepKey;
  assessments?: AssessmentDefinition[];
  attempts?: Record<string, AssessmentAttemptState>;
  activeAssessmentId?: string;
  children: React.ReactNode;
  maxWidthClassName?: string;
}

export function AssessmentShell({
  currentStep,
  assessments,
  attempts,
  activeAssessmentId,
  children,
  maxWidthClassName = "max-w-3xl",
}: AssessmentShellProps) {
  const currentIndex = STEPS.findIndex((s) => s.key === currentStep);

  return (
    <div className="min-h-[calc(100vh-8rem)] bg-secondary/50 bg-hero-mesh py-6 sm:py-10">
      <div className={cn("container", maxWidthClassName)}>
        {/* Stepper Tahapan */}
        <nav
          aria-label="Tahapan assessment"
          className="mb-6 rounded-xl border border-border/75 bg-white/85 px-4 py-3.5 shadow-subtle backdrop-blur-sm sm:px-5"
        >
          <ol className="flex items-center justify-between gap-1.5 sm:gap-2">
            {STEPS.map((step, index) => {
              const isCompleted = index < currentIndex;
              const isActive = index === currentIndex;

              return (
                <li key={step.key} className="flex flex-1 items-center gap-1.5">
                  <div className="flex flex-1 flex-col items-center gap-1.5">
                    <div className="flex w-full items-center gap-1.5">
                      <span
                        className={cn(
                          "flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold transition-all duration-300",
                          isCompleted
                            ? "bg-primary text-primary-foreground shadow-subtle"
                            : isActive
                              ? "border-2 border-primary bg-white text-primary ring-4 ring-navy-500/15"
                              : "border border-border bg-secondary/70 text-muted-foreground",
                        )}
                      >
                        {isCompleted ? (
                          <Check className="h-3.5 w-3.5 stroke-[2.5]" />
                        ) : (
                          index + 1
                        )}
                      </span>
                      {index < STEPS.length - 1 ? (
                        <div
                          aria-hidden="true"
                          className={cn(
                            "h-[2px] flex-1 rounded-full transition-colors duration-300",
                            isCompleted ? "bg-primary" : "bg-border/90",
                          )}
                        />
                      ) : null}
                    </div>
                    <span
                      className={cn(
                        "self-start text-[11px] font-medium transition-colors sm:text-xs",
                        isActive
                          ? "font-semibold text-navy-900"
                          : isCompleted
                            ? "text-navy-700"
                            : "text-muted-foreground",
                      )}
                    >
                      {step.label}
                    </span>
                  </div>
                </li>
              );
            })}
          </ol>
        </nav>

        {/* Multi-Assessment Sequence Bar */}
        {assessments && assessments.length > 1 && attempts ? (
          <div className="mb-5 flex flex-wrap items-center gap-2 rounded-xl border border-border/80 bg-white/90 px-4 py-2.5 shadow-subtle backdrop-blur-sm">
            <span className="mr-1 text-xs font-semibold text-muted-foreground">
              Rangkaian Tes:
            </span>
            {assessments.map((item, idx) => {
              const status = attempts[item.id]?.status ?? "not_started";
              const isLocked =
                status === "submitted" || status === "time_expired";
              const isCurrent = item.id === activeAssessmentId;

              return (
                <div
                  key={item.id}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-all",
                    isLocked
                      ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                      : isCurrent
                        ? "border-navy-300 bg-navy-800 text-white shadow-subtle"
                        : "border-border bg-secondary/60 text-muted-foreground",
                  )}
                >
                  {isLocked ? (
                    <Lock className="h-3 w-3" aria-hidden="true" />
                  ) : (
                    <span className="font-semibold">{idx + 1}.</span>
                  )}
                  <span>{item.title}</span>
                  {isLocked ? (
                    <span className="text-[10px] font-semibold uppercase tracking-wide">
                      Terkunci
                    </span>
                  ) : null}
                </div>
              );
            })}
          </div>
        ) : null}

        <div className="animate-fade-up">{children}</div>
      </div>
    </div>
  );
}
