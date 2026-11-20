"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Eye,
  RotateCcw,
} from "lucide-react";
import { AssessmentTimer } from "@/components/participant/assessment-timer";
import { InstructionsView } from "@/components/participant/instructions-view";
import { QuestionRenderer } from "@/components/participant/question-renderer";
import { EmptyState } from "@/components/shared/state-feedback";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog } from "@/components/ui/dialog";
import { Progress } from "@/components/ui/progress";
import {
  getAnswerCompletionStats,
  isQuestionAnswerValid,
} from "@/lib/validators/participant";
import type { AnswerValue, AssessmentDefinition } from "@/types/assessment";

interface AssessmentPreviewRunnerProps {
  assessmentId: string;
  versionId: string;
  previewDefinition: AssessmentDefinition;
}

/**
 * Interactive Admin Preview reusing the exact Phase 2 participant UI components.
 * Runs strictly in ephemeral component memory: creates NO participant, NO attempt,
 * NO answer rows, and does NOT affect dashboard statistics.
 */
export function AssessmentPreviewRunner({
  assessmentId,
  versionId,
  previewDefinition,
}: AssessmentPreviewRunnerProps) {
  const [stage, setStage] = React.useState<"instructions" | "test" | "summary">(
    "instructions",
  );
  const [acknowledged, setAcknowledged] = React.useState(false);
  const [questionIndex, setQuestionIndex] = React.useState(0);
  const [answers, setAnswers] = React.useState<Record<string, AnswerValue>>({});
  const [guideOpen, setGuideOpen] = React.useState(false);

  const totalTimerSeconds = previewDefinition.timer.enabled
    ? previewDefinition.timer.hours * 3600 +
      previewDefinition.timer.minutes * 60
    : null;

  const [remainingSeconds, setRemainingSeconds] = React.useState<number | null>(
    totalTimerSeconds,
  );

  React.useEffect(() => {
    if (stage !== "test" || !previewDefinition.timer.enabled) return;
    const interval = window.setInterval(() => {
      setRemainingSeconds((prev) =>
        prev !== null && prev > 0 ? prev - 1 : prev,
      );
    }, 1000);
    return () => window.clearInterval(interval);
  }, [stage, previewDefinition.timer.enabled]);

  const handleReset = () => {
    setStage("instructions");
    setAcknowledged(false);
    setQuestionIndex(0);
    setAnswers({});
    setRemainingSeconds(totalTimerSeconds);
  };

  const questions = previewDefinition.questions;
  const currentQuestion = questions[questionIndex];
  const stats = getAnswerCompletionStats(questions, answers);

  return (
    <div className="space-y-5">
      {/* Preview Banner */}
      <div className="flex flex-col gap-3 rounded-xl border border-amber-200 bg-amber-50/90 p-4 text-amber-950 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-2.5">
          <Eye className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
          <div>
            <p className="text-sm font-semibold">
              Mode Preview Administrator (Simulasi Memori Lokal)
            </p>
            <p className="mt-0.5 text-xs text-amber-900/90">
              Preview ini menggunakan komponen peserta asli tanpa membuat data
              peserta, attempt, jawaban produksi, ataupun mengubah statistik.
            </p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Button type="button" variant="outline" size="sm" onClick={handleReset}>
            <RotateCcw className="h-3.5 w-3.5" />
            Ulangi Preview
          </Button>
          <Button asChild size="sm">
            <Link
              href={`/admin/assessments/${assessmentId}/edit?versionId=${versionId}`}
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Kembali ke Editor
            </Link>
          </Button>
        </div>
      </div>

      {questions.length === 0 ? (
        <EmptyState
          title="Belum ada pertanyaan untuk dipratinjau"
          description="Tambahkan minimal satu pertanyaan pada editor bank soal terlebih dahulu."
          action={
            <Button asChild>
              <Link
                href={`/admin/assessments/${assessmentId}/edit?versionId=${versionId}`}
              >
                Kembali ke Editor
              </Link>
            </Button>
          }
        />
      ) : stage === "instructions" ? (
        <Card className="mx-auto max-w-3xl">
          <CardHeader className="border-b border-border/70 pb-4">
            <CardTitle className="text-xl text-navy-900">
              {previewDefinition.title}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-5 pt-6">
            <InstructionsView assessment={previewDefinition} />
            <label
              htmlFor="preview-ack"
              className="flex cursor-pointer items-start gap-3 rounded-lg border border-border bg-secondary/40 p-4"
            >
              <Checkbox
                id="preview-ack"
                checked={acknowledged}
                onCheckedChange={setAcknowledged}
                className="mt-0.5"
              />
              <span className="text-sm font-medium text-foreground">
                Saya telah membaca dan memahami panduan pengerjaan.
              </span>
            </label>
          </CardContent>
          <CardFooter className="justify-end border-t border-border/70 bg-secondary/30 pt-4">
            <Button
              type="button"
              disabled={!acknowledged}
              onClick={() => setStage("test")}
            >
              Mulai Preview Soal
              <ArrowRight className="h-4 w-4" />
            </Button>
          </CardFooter>
        </Card>
      ) : stage === "test" && currentQuestion ? (
        <div className="mx-auto max-w-3xl space-y-4">
          <div className="rounded-xl border border-border bg-white p-4 shadow-subtle">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h2 className="text-base font-semibold text-navy-900">
                  {previewDefinition.title}
                </h2>
                <Badge variant="warning">PREVIEW</Badge>
              </div>
              <div className="flex items-center gap-2">
                <AssessmentTimer
                  enabled={previewDefinition.timer.enabled}
                  remainingSeconds={remainingSeconds}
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
            <div className="mt-3 space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span>
                  Terjawab: {stats.answeredCount} / {stats.totalQuestions}
                </span>
                <span className="font-semibold">
                  {Math.round(
                    (stats.answeredCount / Math.max(stats.totalQuestions, 1)) *
                      100,
                  )}
                  %
                </span>
              </div>
              <Progress value={stats.answeredCount} max={stats.totalQuestions} />
            </div>
          </div>

          <Card>
            <CardHeader className="border-b border-border/70 pb-4">
              <Badge
                variant="secondary"
                className="w-fit border-navy-200 bg-navy-50 text-navy-800"
              >
                Pertanyaan {questionIndex + 1} dari {questions.length}
              </Badge>
              <h3 className="pt-2 text-base font-semibold text-navy-900">
                {currentQuestion.prompt}
              </h3>
            </CardHeader>
            <CardContent className="pt-5">
              <QuestionRenderer
                question={currentQuestion}
                answer={answers[currentQuestion.id]}
                onAnswerChange={(val) =>
                  setAnswers((prev) => ({
                    ...prev,
                    [currentQuestion.id]: val,
                  }))
                }
              />
            </CardContent>
            <CardFooter className="flex flex-col gap-3 border-t border-border/70 bg-secondary/30 pt-4 sm:flex-row sm:justify-between">
              <Button
                type="button"
                variant="outline"
                disabled={questionIndex === 0}
                onClick={() => setQuestionIndex((i) => Math.max(0, i - 1))}
              >
                <ArrowLeft className="h-4 w-4" />
                Sebelumnya
              </Button>
              <Button
                type="button"
                disabled={
                  !isQuestionAnswerValid(
                    currentQuestion,
                    answers[currentQuestion.id],
                  )
                }
                onClick={() => {
                  if (questionIndex === questions.length - 1) {
                    setStage("summary");
                  } else {
                    setQuestionIndex((i) => i + 1);
                  }
                }}
              >
                {questionIndex === questions.length - 1
                  ? "Selesai Preview"
                  : "Selanjutnya"}
                <ArrowRight className="h-4 w-4" />
              </Button>
            </CardFooter>
          </Card>

          <Dialog
            open={guideOpen}
            onOpenChange={setGuideOpen}
            title={`Panduan — ${previewDefinition.title}`}
            maxWidthClassName="max-w-2xl"
            footer={
              <Button type="button" onClick={() => setGuideOpen(false)}>
                Tutup
              </Button>
            }
          >
            <InstructionsView assessment={previewDefinition} compact />
          </Dialog>
        </div>
      ) : (
        <Card className="mx-auto max-w-xl">
          <CardContent className="flex flex-col items-center px-6 py-10 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <h2 className="mt-4 text-lg font-semibold text-navy-900">
              Preview Selesai
            </h2>
            <p className="mt-1.5 text-sm text-muted-foreground">
              Anda telah meninjau {stats.answeredCount} dari{" "}
              {stats.totalQuestions} pertanyaan. Tidak ada data yang disimpan ke
              database.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-2">
              <Button type="button" variant="outline" onClick={handleReset}>
                Ulangi Preview
              </Button>
              <Button asChild>
                <Link
                  href={`/admin/assessments/${assessmentId}/edit?versionId=${versionId}`}
                >
                  Kembali ke Editor untuk Publish
                </Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
