"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, ArrowRight, Lock } from "lucide-react";
import { AssessmentShell } from "@/components/participant/assessment-shell";
import { InstructionsView } from "@/components/participant/instructions-view";
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from "@/components/shared/state-feedback";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Separator } from "@/components/ui/separator";
import { useParticipantSession } from "@/lib/state/participant-session-context";

export function InstructionsStep() {
  const router = useRouter();
  const {
    sessionStatus,
    sessionError,
    flowStatus,
    assessments,
    flow,
    activeAssessment,
    activeAttempt,
    allAssessmentsCompleted,
    startActiveAttempt,
    refreshSession,
  } = useParticipantSession();

  const [acknowledged, setAcknowledged] = React.useState(false);
  const [starting, setStarting] = React.useState(false);
  const [startError, setStartError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (activeAttempt?.status === "in_progress") {
      setAcknowledged(true);
    } else {
      setAcknowledged(false);
    }
  }, [activeAssessment?.id, activeAttempt?.status]);

  React.useEffect(() => {
    if (sessionStatus === "ready" && flowStatus === "pending_verification") {
      router.replace("/assessment/pending");
    }
  }, [sessionStatus, flowStatus, router]);

  if (sessionStatus === "loading") {
    return (
      <AssessmentShell currentStep="instructions">
        <LoadingState title="Memuat panduan pengerjaan dari server..." />
      </AssessmentShell>
    );
  }

  if (sessionStatus === "error") {
    return (
      <AssessmentShell currentStep="instructions">
        <ErrorState
          title="Gagal memuat sesi pengerjaan"
          description={sessionError ?? "Periksa koneksi internet Anda."}
          action={
            <Button type="button" onClick={() => void refreshSession()}>
              Coba Lagi
            </Button>
          }
        />
      </AssessmentShell>
    );
  }

  if (sessionStatus === "unauthenticated" || !flow.identity || !activeAssessment || !activeAttempt) {
    return (
      <AssessmentShell currentStep="instructions">
        <EmptyState
          title="Sesi pengerjaan belum dimulai"
          description="Silakan lengkapi formulir data diri terlebih dahulu sebelum membaca panduan dan memulai assessment."
          action={
            <Button asChild>
              <Link href="/assessment/identity">Isi Data Diri</Link>
            </Button>
          }
        />
      </AssessmentShell>
    );
  }

  if (allAssessmentsCompleted) {
    return (
      <AssessmentShell
        currentStep="instructions"
        assessments={assessments}
        attempts={flow.attempts}
      >
        <EmptyState
          title="Seluruh rangkaian assessment sudah selesai"
          description="Semua assessment pada sesi ini telah dikirim dan terkunci secara permanen."
          action={
            <Button asChild>
              <Link href="/assessment/complete">Lihat Halaman Konfirmasi</Link>
            </Button>
          }
        />
      </AssessmentShell>
    );
  }

  const isLocked =
    activeAttempt.status === "submitted" ||
    activeAttempt.status === "time_expired";

  const handleStart = async () => {
    if (!acknowledged || isLocked || starting) return;
    setStartError(null);
    setStarting(true);

    try {
      if (activeAttempt.status === "in_progress") {
        router.push("/assessment/test");
        return;
      }

      const result = await startActiveAttempt(activeAssessment.id);
      if (!result.ok) {
        setStartError(result.error ?? "Gagal memulai assessment.");
        return;
      }

      router.push("/assessment/test");
    } finally {
      setStarting(false);
    }
  };

  return (
    <AssessmentShell
      currentStep="instructions"
      assessments={assessments}
      attempts={flow.attempts}
      activeAssessmentId={activeAssessment.id}
    >
      <Card>
        <CardHeader className="border-b border-border/70 pb-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-navy-700">
              Panduan Assessment {flow.activeAssessmentIndex + 1} dari{" "}
              {assessments.length}
            </span>
          </div>
          <CardTitle className="mt-1 text-xl text-navy-900 sm:text-2xl">
            {activeAssessment.title}
          </CardTitle>
          <CardDescription>{activeAssessment.description}</CardDescription>
        </CardHeader>

        <CardContent className="space-y-6 pt-6">
          <InstructionsView assessment={activeAssessment} />

          <Separator />

          {isLocked ? (
            <div className="flex items-center gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
              <Lock className="h-4 w-4 shrink-0" />
              <span>
                Assessment ini telah selesai dan terkunci. Silakan lanjutkan ke
                tahap berikutnya.
              </span>
            </div>
          ) : (
            <label
              htmlFor="acknowledge-instructions"
              className="flex cursor-pointer items-start gap-3 rounded-lg border border-border bg-secondary/40 p-4 transition-colors hover:bg-secondary/70"
            >
              <Checkbox
                id="acknowledge-instructions"
                checked={acknowledged}
                onCheckedChange={setAcknowledged}
                className="mt-0.5"
              />
              <span className="text-sm font-medium leading-relaxed text-foreground select-none">
                Saya telah membaca dan memahami panduan pengerjaan.
              </span>
            </label>
          )}

          {startError ? (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-900"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" />
              <span>{startError}</span>
            </div>
          ) : null}
        </CardContent>

        <CardFooter className="flex flex-col-reverse gap-3 border-t border-border/70 bg-secondary/30 pt-5 sm:flex-row sm:items-center sm:justify-between">
          <span className="text-xs text-muted-foreground">
            {activeAssessment.timer.enabled
              ? "Timer server akan dimulai saat Anda menekan Mulai Psikotes."
              : "Pastikan koneksi internet stabil selama pengerjaan."}
          </span>

          {isLocked ? (
            <Button
              type="button"
              size="lg"
              onClick={() => router.push("/assessment/review")}
              className="w-full sm:w-auto"
            >
              Lihat Status Penyelesaian
              <ArrowRight className="h-4 w-4" />
            </Button>
          ) : (
            <Button
              type="button"
              size="lg"
              disabled={!acknowledged || starting}
              onClick={() => void handleStart()}
              className="w-full sm:w-auto sm:min-w-[200px]"
            >
              {starting
                ? "Memulai..."
                : activeAttempt.status === "in_progress"
                  ? "Lanjutkan Psikotes"
                  : "Mulai Psikotes"}
              <ArrowRight className="h-4 w-4" />
            </Button>
          )}
        </CardFooter>
      </Card>
    </AssessmentShell>
  );
}
