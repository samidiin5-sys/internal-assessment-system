"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  ClipboardCheck,
  Lock,
} from "lucide-react";
import { AssessmentShell } from "@/components/participant/assessment-shell";
import { AssessmentTimer } from "@/components/participant/assessment-timer";
import { AutosaveIndicator } from "@/components/participant/autosave-indicator";
import { InstructionsView } from "@/components/participant/instructions-view";
import { QuestionRenderer } from "@/components/participant/question-renderer";
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from "@/components/shared/state-feedback";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter, CardHeader } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Progress } from "@/components/ui/progress";
import { useParticipantSession } from "@/lib/state/participant-session-context";
import {
  getAnswerCompletionStats,
  isQuestionAnswerValid,
} from "@/lib/validators/participant";
import { cn } from "@/lib/utils";

export function TestWorkspace() {
  const router = useRouter();
  const {
    sessionStatus,
    sessionError,
    flowStatus,
    assessments,
    flow,
    activeAssessment,
    activeAttempt,
    autosaveStatus,
    autosaveError,
    setCurrentQuestionIndex,
    saveAnswer,
    retryFailedAutosaves,
    tickTimer,
    refreshSession,
  } = useParticipantSession();

  const [guideOpen, setGuideOpen] = React.useState(false);

  const isLocked =
    activeAttempt?.status === "submitted" ||
    activeAttempt?.status === "time_expired";

  // Server-deadline synchronized countdown (does not reset on refresh/resume)
  React.useEffect(() => {
    if (sessionStatus !== "ready" || !activeAssessment || !activeAttempt) return;
    if (!activeAssessment.timer.enabled || !activeAttempt.deadlineAt) return;
    if (activeAttempt.status !== "in_progress") return;

    const intervalId = window.setInterval(() => {
      tickTimer(activeAssessment.id);
    }, 1000);

    return () => window.clearInterval(intervalId);
  }, [
    sessionStatus,
    activeAssessment,
    activeAttempt,
    tickTimer,
  ]);

  // Periodically reconcile with server when tab regains visibility (handles two-tab / offline expiration)
  React.useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState === "visible" && sessionStatus === "ready") {
        void refreshSession();
      }
    };
    document.addEventListener("visibilitychange", handleVisibility);
    return () =>
      document.removeEventListener("visibilitychange", handleVisibility);
  }, [refreshSession, sessionStatus]);

  React.useEffect(() => {
    if (sessionStatus !== "ready") return;
    if (flowStatus === "pending_verification") {
      router.replace("/assessment/pending");
      return;
    }
    if (activeAttempt?.status === "time_expired") {
      router.replace("/assessment/review");
    }
  }, [sessionStatus, flowStatus, activeAttempt?.status, router]);

  if (sessionStatus === "loading") {
    return (
      <AssessmentShell currentStep="test">
        <LoadingState title="Memuat soal dan jawaban tersimpan dari server..." />
      </AssessmentShell>
    );
  }

  if (sessionStatus === "error") {
    return (
      <AssessmentShell currentStep="test">
        <ErrorState
          title="Gagal memuat ruang pengerjaan"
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

  if (
    sessionStatus === "unauthenticated" ||
    !flow.identity ||
    !activeAssessment ||
    !activeAttempt
  ) {
    return (
      <AssessmentShell currentStep="test">
        <EmptyState
          title="Sesi pengerjaan tidak ditemukan"
          description="Silakan mulai assessment baru dari halaman data diri atau lanjutkan sesi sebelumnya."
          action={
            <Button asChild>
              <Link href="/assessment/identity">Mulai Assessment</Link>
            </Button>
          }
        />
      </AssessmentShell>
    );
  }

  if (activeAttempt.status === "not_started") {
    return (
      <AssessmentShell
        currentStep="test"
        assessments={assessments}
        attempts={flow.attempts}
        activeAssessmentId={activeAssessment.id}
      >
        <EmptyState
          title="Assessment belum dimulai"
          description="Silakan baca dan setujui panduan pengerjaan terlebih dahulu sebelum mengakses pertanyaan."
          action={
            <Button asChild>
              <Link href="/assessment/instructions">Buka Panduan</Link>
            </Button>
          }
        />
      </AssessmentShell>
    );
  }

  const questions = activeAssessment.questions;
  const safeIndex = Math.min(
    Math.max(activeAttempt.currentQuestionIndex, 0),
    Math.max(questions.length - 1, 0),
  );
  const currentQuestion = questions[safeIndex];

  if (!currentQuestion) {
    return (
      <AssessmentShell currentStep="test">
        <EmptyState
          title="Pertanyaan tidak tersedia"
          description="Versi assessment ini belum memiliki daftar pertanyaan."
        />
      </AssessmentShell>
    );
  }

  const currentAnswer = activeAttempt.answers[currentQuestion.id];
  const isCurrentValid = isQuestionAnswerValid(currentQuestion, currentAnswer);
  const stats = getAnswerCompletionStats(questions, activeAttempt.answers);
  const isFirstQuestion = safeIndex === 0;
  const isLastQuestion = safeIndex === questions.length - 1;

  const totalTimerSeconds = activeAssessment.timer.enabled
    ? activeAssessment.timer.hours * 3600 + activeAssessment.timer.minutes * 60
    : null;

  const handlePrevious = () => {
    if (isFirstQuestion) return;
    setCurrentQuestionIndex(activeAssessment.id, safeIndex - 1);
  };

  const handleNext = () => {
    if (!isCurrentValid && !isLocked) return;
    if (isLastQuestion) {
      router.push("/assessment/review");
      return;
    }
    setCurrentQuestionIndex(activeAssessment.id, safeIndex + 1);
  };

  const progressPercentage = Math.round(
    (stats.answeredCount / Math.max(stats.totalQuestions, 1)) * 100,
  );

  return (
    <AssessmentShell
      currentStep="test"
      assessments={assessments}
      attempts={flow.attempts}
      activeAssessmentId={activeAssessment.id}
    >
      {/* Top Assessment Info Bar */}
      <div className="mb-4 rounded-xl border border-border/90 bg-white p-4 shadow-subtle sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-base font-semibold tracking-tight text-navy-900 sm:text-lg">
                {activeAssessment.title}
              </h1>
              <Badge variant="secondary" className="text-[11px]">
                {flow.activeAssessmentIndex + 1} / {assessments.length}
              </Badge>
            </div>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Peserta:{" "}
              <span className="font-medium text-foreground">
                {flow.identity.fullName}
              </span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <AssessmentTimer
              enabled={activeAssessment.timer.enabled}
              remainingSeconds={activeAttempt.remainingSeconds}
              totalSeconds={totalTimerSeconds}
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setGuideOpen(true)}
            >
              <BookOpen className="h-3.5 w-3.5" />
              Lihat Panduan
            </Button>
          </div>
        </div>

        {/* Progress Bar */}
        <div className="mt-4 space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-foreground">
              Progres: {stats.answeredCount} dari {stats.totalQuestions} terjawab
            </span>
            <span className="font-semibold tabular-nums text-navy-800">
              {progressPercentage}%
            </span>
          </div>
          <Progress
            value={stats.answeredCount}
            max={stats.totalQuestions}
            label={`Progres pengerjaan ${activeAssessment.title}`}
          />
        </div>
      </div>

      {/* Autosave network failure alert */}
      {autosaveStatus === "error" && autosaveError ? (
        <div
          role="alert"
          className="mb-4 flex flex-col gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-900 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-2">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" />
            <span>{autosaveError}</span>
          </div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => void retryFailedAutosaves()}
            className="shrink-0 border-red-200 bg-white text-red-800 hover:bg-red-100"
          >
            Coba Simpan Ulang
          </Button>
        </div>
      ) : null}

      {/* Locked Banner */}
      {isLocked ? (
        <div className="mb-4 flex flex-col gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2.5">
            <Lock className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              Assessment ini sudah dikirim dan terkunci secara permanen. Jawaban
              tidak dapat diubah kembali.
            </span>
          </div>
          <Button
            type="button"
            size="sm"
            onClick={() => router.push("/assessment/review")}
            className="shrink-0"
          >
            Lanjutkan
          </Button>
        </div>
      ) : null}

      {/* Main Single-Question Card */}
      <Card
        key={currentQuestion.id}
        className="overflow-hidden border-border/80 shadow-card animate-fade-up"
      >
        <CardHeader className="border-b border-border/70 bg-gradient-to-b from-secondary/45 to-white pb-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Badge
              variant="secondary"
              className="border-navy-200 bg-navy-50 text-navy-800 shadow-subtle"
            >
              Pertanyaan {safeIndex + 1} dari {questions.length}
            </Badge>
            <AutosaveIndicator
              status={autosaveStatus}
              errorMessage={autosaveError}
              onRetry={() => void retryFailedAutosaves()}
            />
          </div>

          <h2 className="pt-2 text-base font-semibold leading-snug text-navy-900 sm:text-lg">
            {currentQuestion.prompt}
          </h2>
        </CardHeader>

        <CardContent className="pt-5">
          <QuestionRenderer
            question={currentQuestion}
            answer={currentAnswer}
            onAnswerChange={(nextAnswer) =>
              saveAnswer(activeAssessment.id, currentQuestion.id, nextAnswer)
            }
            disabled={isLocked}
          />
        </CardContent>

        <CardFooter className="flex flex-col gap-3 border-t border-border/70 bg-secondary/35 pt-4 sm:flex-row sm:items-center sm:justify-between">
          <Button
            type="button"
            variant="outline"
            onClick={handlePrevious}
            disabled={isFirstQuestion}
            className="w-full sm:w-auto sm:min-w-[140px]"
          >
            <ArrowLeft className="h-4 w-4" />
            Sebelumnya
          </Button>

          <div className="flex w-full flex-col items-stretch gap-2 sm:w-auto sm:flex-row sm:items-center">
            {!isCurrentValid && !isLocked ? (
              <span className="text-center text-xs text-muted-foreground sm:text-right">
                {currentQuestion.format === "disc"
                  ? "Pilih P dan K pada pernyataan berbeda untuk lanjut"
                  : "Lengkapi jawaban terlebih dahulu"}
              </span>
            ) : null}

            <Button
              type="button"
              onClick={handleNext}
              disabled={!isCurrentValid && !isLocked}
              className="group w-full sm:w-auto sm:min-w-[170px]"
            >
              {isLastQuestion ? (
                <>
                  <ClipboardCheck className="h-4 w-4" />
                  Tinjau &amp; Kirim
                </>
              ) : (
                <>
                  Selanjutnya
                  <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" />
                </>
              )}
            </Button>
          </div>
        </CardFooter>
      </Card>

      {/* Ringkasan Nomor Soal */}
      <div className="mt-4 rounded-xl border border-border/80 bg-white/95 p-4 shadow-subtle">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Navigasi Nomor Soal
          </span>
          <div className="flex items-center gap-3 text-[11px] text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-primary" />
              Aktif
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm border border-navy-200 bg-navy-50" />
              Terjawab
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm border border-border bg-white" />
              Kosong
            </span>
          </div>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {questions.map((q, idx) => {
            const answered = isQuestionAnswerValid(
              q,
              activeAttempt.answers[q.id],
            );
            const isCurrent = idx === safeIndex;

            return (
              <button
                key={q.id}
                type="button"
                aria-label={`Buka pertanyaan ${idx + 1}${answered ? " (sudah dijawab)" : " (belum dijawab)"}`}
                aria-current={isCurrent ? "step" : undefined}
                onClick={() =>
                  setCurrentQuestionIndex(activeAssessment.id, idx)
                }
                className={cn(
                  "flex h-8 w-8 items-center justify-center rounded-lg border text-xs font-semibold tabular-nums transition-all duration-150 hover:scale-105 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  isCurrent
                    ? "border-primary bg-primary text-primary-foreground shadow-subtle ring-2 ring-navy-500/20"
                    : answered
                      ? "border-navy-200 bg-navy-50 text-navy-900 hover:border-navy-300 hover:bg-navy-100"
                      : "border-border bg-white text-muted-foreground hover:border-navy-200 hover:bg-secondary/80 hover:text-foreground",
                )}
              >
                {idx + 1}
              </button>
            );
          })}
        </div>
      </div>

      {/* Modal Lihat Panduan */}
      <Dialog
        open={guideOpen}
        onOpenChange={setGuideOpen}
        title={`Panduan — ${activeAssessment.title}`}
        description="Membuka panduan tidak akan menghapus jawaban atau mengatur ulang timer Anda."
        maxWidthClassName="max-w-2xl"
        footer={
          <Button type="button" onClick={() => setGuideOpen(false)}>
            Tutup Panduan
          </Button>
        }
      >
        <InstructionsView assessment={activeAssessment} compact />
      </Dialog>
    </AssessmentShell>
  );
}
