"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  Lock,
  Send,
} from "lucide-react";
import { AssessmentShell } from "@/components/participant/assessment-shell";
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from "@/components/shared/state-feedback";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Separator } from "@/components/ui/separator";
import { useParticipantSession } from "@/lib/state/participant-session-context";
import { getAnswerCompletionStats } from "@/lib/validators/participant";

export function ReviewSubmissionView() {
  const router = useRouter();
  const {
    sessionStatus,
    sessionError,
    assessments,
    flow,
    activeAssessment,
    activeAttempt,
    hasNextAssessment,
    allAssessmentsCompleted,
    hasUnsavedChanges,
    setCurrentQuestionIndex,
    submitActiveAttempt,
    advanceToNextAssessment,
    refreshSession,
  } = useParticipantSession();

  const [confirmOpen, setConfirmOpen] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);
  const [submitError, setSubmitError] = React.useState<string | null>(null);

  if (sessionStatus === "loading") {
    return (
      <AssessmentShell currentStep="review">
        <LoadingState title="Menyiapkan ringkasan jawaban..." />
      </AssessmentShell>
    );
  }

  if (sessionStatus === "error") {
    return (
      <AssessmentShell currentStep="review">
        <ErrorState
          title="Gagal memuat ringkasan jawaban"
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
      <AssessmentShell currentStep="review">
        <EmptyState
          title="Belum ada sesi pengerjaan"
          description="Silakan mulai dari halaman data diri peserta."
          action={
            <Button asChild>
              <Link href="/assessment/identity">Mulai Assessment</Link>
            </Button>
          }
        />
      </AssessmentShell>
    );
  }

  const stats = getAnswerCompletionStats(
    activeAssessment.questions,
    activeAttempt.answers,
  );
  const isSubmitted = activeAttempt.status === "submitted";
  const isExpired = activeAttempt.status === "time_expired";
  const isLocked = isSubmitted || isExpired;

  const nextAssessment = hasNextAssessment
    ? assessments[flow.activeAssessmentIndex + 1]
    : null;

  const handleConfirmSubmit = async () => {
    if (!stats.isComplete || submitting) return;
    setSubmitError(null);
    setSubmitting(true);

    try {
      const result = await submitActiveAttempt(activeAssessment.id);
      if (!result.ok) {
        setConfirmOpen(false);
        setSubmitError(result.error ?? "Gagal mengirim jawaban.");
        return;
      }

      setConfirmOpen(false);
      if (result.allFlowCompleted) {
        router.push("/assessment/complete");
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleContinueNextAssessment = () => {
    const moved = advanceToNextAssessment();
    if (moved) {
      router.push("/assessment/instructions");
    } else {
      router.push("/assessment/complete");
    }
  };

  const handleJumpToQuestion = (questionIndex: number) => {
    setCurrentQuestionIndex(activeAssessment.id, questionIndex);
    router.push("/assessment/test");
  };

  if (isLocked) {
    return (
      <AssessmentShell
        currentStep="review"
        assessments={assessments}
        attempts={flow.attempts}
        activeAssessmentId={activeAssessment.id}
        maxWidthClassName="max-w-2xl"
      >
        <Card>
          <CardHeader className="border-b border-border/70 pb-5">
            <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-emerald-50 text-emerald-700">
              {isExpired ? (
                <Clock className="h-5 w-5 text-amber-700" />
              ) : (
                <CheckCircle2 className="h-5 w-5" />
              )}
            </div>
            <CardTitle className="text-xl text-navy-900">
              {isExpired
                ? `Waktu Pengerjaan ${activeAssessment.title} Berakhir`
                : `${activeAssessment.title} Berhasil Dikirim`}
            </CardTitle>
            <CardDescription>
              {isExpired
                ? "Batas waktu server telah berakhir. Jawaban yang sudah diterima server sebelum batas waktu telah dikunci secara otomatis."
                : "Seluruh jawaban Anda untuk bagian ini telah tersimpan dan terkunci secara permanen di server."}
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-4 pt-6">
            <div className="grid grid-cols-3 gap-3 rounded-lg border border-border bg-secondary/40 p-4 text-center">
              <div>
                <p className="text-xs text-muted-foreground">Total Soal</p>
                <p className="mt-1 text-lg font-semibold text-navy-900">
                  {stats.totalQuestions}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Terisi</p>
                <p className="mt-1 text-lg font-semibold text-emerald-700">
                  {stats.answeredCount}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Kosong</p>
                <p className="mt-1 text-lg font-semibold text-muted-foreground">
                  {stats.unansweredCount}
                </p>
              </div>
            </div>

            {nextAssessment && !allAssessmentsCompleted ? (
              <div className="rounded-lg border border-navy-200 bg-navy-50/70 p-4">
                <p className="text-xs font-semibold uppercase tracking-wider text-navy-700">
                  Assessment Berikutnya ({flow.activeAssessmentIndex + 2} dari{" "}
                  {assessments.length})
                </p>
                <p className="mt-1 text-base font-semibold text-navy-900">
                  {nextAssessment.title}
                </p>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                  {nextAssessment.description}
                </p>
              </div>
            ) : null}
          </CardContent>

          <CardFooter className="border-t border-border/70 bg-secondary/30 pt-5">
            {nextAssessment && !allAssessmentsCompleted ? (
              <Button
                type="button"
                size="lg"
                onClick={handleContinueNextAssessment}
                className="w-full sm:w-auto sm:ml-auto"
              >
                Lanjut ke Assessment Berikutnya
                <ArrowRight className="h-4 w-4" />
              </Button>
            ) : (
              <Button
                type="button"
                size="lg"
                onClick={() => router.push("/assessment/complete")}
                className="w-full sm:w-auto sm:ml-auto"
              >
                Lihat Konfirmasi Akhir
                <ArrowRight className="h-4 w-4" />
              </Button>
            )}
          </CardFooter>
        </Card>
      </AssessmentShell>
    );
  }

  return (
    <AssessmentShell
      currentStep="review"
      assessments={assessments}
      attempts={flow.attempts}
      activeAssessmentId={activeAssessment.id}
      maxWidthClassName="max-w-2xl"
    >
      <Card>
        <CardHeader className="border-b border-border/70 pb-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Badge
              variant="secondary"
              className="border-navy-200 bg-navy-50 text-navy-800"
            >
              Tinjauan Sebelum Pengiriman
            </Badge>
            <span className="text-xs text-muted-foreground">
              Assessment {flow.activeAssessmentIndex + 1} dari{" "}
              {assessments.length}
            </span>
          </div>
          <CardTitle className="mt-1 text-xl text-navy-900">
            {activeAssessment.title}
          </CardTitle>
          <CardDescription>
            Periksa kembali kelengkapan jawaban Anda sebelum melakukan
            pengiriman akhir.
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-5 pt-6">
          <div className="grid grid-cols-3 gap-3">
            <div className="rounded-lg border border-border bg-secondary/40 p-4 text-center">
              <p className="text-xs text-muted-foreground">Jumlah Pertanyaan</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums text-navy-900">
                {stats.totalQuestions}
              </p>
            </div>
            <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-4 text-center">
              <p className="text-xs text-emerald-800">Jawaban Terisi</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums text-emerald-800">
                {stats.answeredCount}
              </p>
            </div>
            <div className="rounded-lg border border-border bg-white p-4 text-center">
              <p className="text-xs text-muted-foreground">Jawaban Kosong</p>
              <p
                className={
                  stats.unansweredCount > 0
                    ? "mt-1 text-2xl font-semibold tabular-nums text-amber-700"
                    : "mt-1 text-2xl font-semibold tabular-nums text-muted-foreground"
                }
              >
                {stats.unansweredCount}
              </p>
            </div>
          </div>

          {stats.unansweredCount > 0 ? (
            <div
              role="alert"
              className="space-y-3 rounded-lg border border-amber-200 bg-amber-50/80 p-4"
            >
              <div className="flex items-start gap-2.5 text-sm text-amber-950">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                <div>
                  <p className="font-semibold">
                    Masih terdapat {stats.unansweredCount} pertanyaan wajib yang
                    belum dilengkapi.
                  </p>
                  <p className="mt-0.5 text-xs text-amber-900/90">
                    Pilih nomor di bawah untuk langsung melengkapi jawaban
                    sebelum mengirim.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {stats.unansweredIndices.map((idx) => (
                  <Button
                    key={idx}
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => handleJumpToQuestion(idx)}
                    className="h-8 border-amber-300 bg-white px-2.5 text-xs text-amber-900 hover:bg-amber-100"
                  >
                    Soal #{idx + 1}
                  </Button>
                ))}
              </div>
            </div>
          ) : (
            <div className="flex items-start gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50/70 p-4 text-sm text-emerald-900">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
              <span>
                Seluruh pertanyaan telah terisi lengkap dan memenuhi ketentuan
                validasi.
              </span>
            </div>
          )}

          {submitError ? (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 p-4 text-xs text-red-900"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" />
              <span>{submitError}</span>
            </div>
          ) : null}

          <Separator />

          <div className="flex items-start gap-2.5 rounded-lg border border-border bg-secondary/50 p-4 text-xs leading-relaxed text-foreground">
            <Lock className="mt-0.5 h-4 w-4 shrink-0 text-navy-700" />
            <div>
              <p className="font-semibold text-navy-900">
                Konfirmasi Penguncian Jawaban
              </p>
              <p className="mt-1 text-muted-foreground">
                Setelah Anda menekan tombol kirim, jawaban untuk{" "}
                <strong>{activeAssessment.title}</strong> akan disimpan secara
                permanen, terkunci di server, dan{" "}
                <strong>tidak dapat diubah kembali</strong>.
              </p>
            </div>
          </div>
        </CardContent>

        <CardFooter className="flex flex-col-reverse gap-3 border-t border-border/70 bg-secondary/30 pt-5 sm:flex-row sm:items-center sm:justify-between">
          <Button
            type="button"
            variant="outline"
            disabled={submitting}
            onClick={() => router.push("/assessment/test")}
            className="w-full sm:w-auto"
          >
            <ArrowLeft className="h-4 w-4" />
            Kembali ke Pertanyaan
          </Button>

          <Button
            type="button"
            size="lg"
            disabled={!stats.isComplete || submitting}
            onClick={() => setConfirmOpen(true)}
            className="w-full sm:w-auto sm:min-w-[200px]"
          >
            <Send className="h-4 w-4" />
            {submitting
              ? "Mengirim..."
              : hasUnsavedChanges
                ? "Sinkronkan & Kirim"
                : "Kirim Jawaban"}
          </Button>
        </CardFooter>
      </Card>

      <Dialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title="Konfirmasi Pengiriman Jawaban"
        description={`Apakah Anda yakin ingin mengirim jawaban untuk ${activeAssessment.title}?`}
        footer={
          <>
            <Button
              type="button"
              variant="outline"
              disabled={submitting}
              onClick={() => setConfirmOpen(false)}
            >
              Periksa Kembali
            </Button>
            <Button
              type="button"
              disabled={submitting}
              onClick={() => void handleConfirmSubmit()}
            >
              {submitting ? "Mengirim..." : "Ya, Kirim & Kunci Jawaban"}
            </Button>
          </>
        }
      >
        <div className="space-y-3 text-sm leading-relaxed text-muted-foreground">
          <p>
            Anda telah menjawab{" "}
            <strong className="text-foreground">
              {stats.answeredCount} dari {stats.totalQuestions}
            </strong>{" "}
            pertanyaan pada bagian ini.
          </p>
          <p>
            Setelah dikirim, jawaban akan terkunci secara permanen di database
            dan tidak dapat diedit kembali.
          </p>
        </div>
      </Dialog>
    </AssessmentShell>
  );
}
