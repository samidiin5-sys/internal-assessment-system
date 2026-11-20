"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  CheckCircle2,
  CopyPlus,
  Edit3,
  Eye,
  Lock,
  Plus,
  Rocket,
  Save,
  Trash2,
} from "lucide-react";
import { QuestionItemModal } from "@/components/admin/question-item-modal";
import { EmptyState } from "@/components/shared/state-feedback";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type {
  AssessmentEditorPayload,
  EditorQuestionItem,
} from "@/lib/services/admin-assessments";
import type { VersionInstructionsInput } from "@/lib/validators/admin";
import type { DbQuestionType } from "@/types/database";

interface QuestionBankEditorProps {
  payload: AssessmentEditorPayload;
  initialInstructions: VersionInstructionsInput;
}

function questionTypeLabel(type: DbQuestionType): string {
  switch (type) {
    case "disc_pk":
      return "DISC P/K";
    case "single_choice":
      return "Single Choice";
    case "rating_scale":
      return "Rating Scale";
    case "text":
      return "Text Response";
  }
}

export function QuestionBankEditor({
  payload,
  initialInstructions,
}: QuestionBankEditorProps) {
  const router = useRouter();
  const { assessment, versions, selectedVersion, questions } = payload;

  const isDraft = selectedVersion.status === "draft";
  const hasAnyDraft = versions.some((v) => v.status === "draft");

  const [questionModalOpen, setQuestionModalOpen] = React.useState(false);
  const [editingQuestion, setEditingQuestion] =
    React.useState<EditorQuestionItem | null>(null);
  const [publishDialogOpen, setPublishDialogOpen] = React.useState(false);

  const [instructions, setInstructions] =
    React.useState<VersionInstructionsInput>(initialInstructions);
  const [bulletsText, setBulletsText] = React.useState(
    initialInstructions.bulletPoints.join("\n"),
  );

  const [busyAction, setBusyAction] = React.useState<string | null>(null);
  const [feedback, setFeedback] = React.useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  React.useEffect(() => {
    setInstructions(initialInstructions);
    setBulletsText(initialInstructions.bulletPoints.join("\n"));
  }, [initialInstructions, selectedVersion.id]);

  const defaultQuestionType: DbQuestionType =
    questions[0]?.question_type ??
    (assessment.title.toLowerCase().includes("disc")
      ? "disc_pk"
      : "single_choice");

  const handleSaveInstructions = async () => {
    if (!isDraft) return;
    setBusyAction("instructions");
    setFeedback(null);
    try {
      const bulletPoints = bulletsText
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean);

      const res = await fetch(
        `/api/admin/assessments/${assessment.id}/versions/${selectedVersion.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...instructions,
            bulletPoints,
          }),
        },
      );
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setFeedback({
          type: "error",
          message: data.error ?? "Gagal menyimpan panduan draft.",
        });
        return;
      }

      setFeedback({
        type: "success",
        message: "Panduan pengerjaan draft berhasil disimpan.",
      });
      router.refresh();
    } catch {
      setFeedback({
        type: "error",
        message: "Gangguan jaringan saat menyimpan panduan.",
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleCreateDraftVersion = async () => {
    setBusyAction("clone");
    setFeedback(null);
    try {
      const res = await fetch(`/api/admin/assessments/${assessment.id}/versions`, {
        method: "POST",
      });
      const data = (await res.json()) as {
        error?: string;
        version?: { id: string; version_number: number };
      };
      if (!res.ok || !data.version) {
        setFeedback({
          type: "error",
          message: data.error ?? "Gagal membuat versi draft baru.",
        });
        return;
      }
      router.push(
        `/admin/assessments/${assessment.id}/edit?versionId=${data.version.id}`,
      );
      router.refresh();
    } catch {
      setFeedback({
        type: "error",
        message: "Gangguan jaringan saat membuat versi draft baru.",
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleDeleteQuestion = async (questionId: string) => {
    if (!isDraft) return;
    setBusyAction(`delete-${questionId}`);
    setFeedback(null);
    try {
      const res = await fetch(
        `/api/admin/assessments/${assessment.id}/versions/${selectedVersion.id}/questions/${questionId}`,
        { method: "DELETE" },
      );
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setFeedback({
          type: "error",
          message: data.error ?? "Gagal menghapus pertanyaan.",
        });
        return;
      }
      router.refresh();
    } catch {
      setFeedback({
        type: "error",
        message: "Gangguan jaringan saat menghapus pertanyaan.",
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleMoveQuestion = async (index: number, direction: -1 | 1) => {
    if (!isDraft) return;
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= questions.length) return;

    const reordered = [...questions];
    const [moved] = reordered.splice(index, 1);
    if (!moved) return;
    reordered.splice(targetIndex, 0, moved);

    setBusyAction("reorder");
    setFeedback(null);
    try {
      const res = await fetch(
        `/api/admin/assessments/${assessment.id}/versions/${selectedVersion.id}/questions`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            orderedQuestionIds: reordered.map((q) => q.id),
          }),
        },
      );
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setFeedback({
          type: "error",
          message: data.error ?? "Gagal mengubah urutan pertanyaan.",
        });
        return;
      }
      router.refresh();
    } catch {
      setFeedback({
        type: "error",
        message: "Gangguan jaringan saat mengubah urutan soal.",
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handlePublish = async () => {
    setBusyAction("publish");
    setFeedback(null);
    try {
      const res = await fetch(
        `/api/admin/assessments/${assessment.id}/versions/${selectedVersion.id}/publish`,
        { method: "POST" },
      );
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setPublishDialogOpen(false);
        setFeedback({
          type: "error",
          message: data.error ?? "Gagal mempublikasikan versi assessment.",
        });
        return;
      }

      setPublishDialogOpen(false);
      setFeedback({
        type: "success",
        message: `Versi v${selectedVersion.version_number} berhasil dipublikasikan dan kini terkunci (immutable).`,
      });
      router.refresh();
    } catch {
      setFeedback({
        type: "error",
        message: "Gangguan jaringan saat mempublikasikan assessment.",
      });
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Actions */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <Link
            href="/admin/assessments"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-navy-900"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Kembali ke Daftar Assessment
          </Link>
          <div className="mt-2 flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-tight text-navy-900">
              {assessment.title}
            </h1>
            <Badge
              variant={
                selectedVersion.status === "published"
                  ? "success"
                  : selectedVersion.status === "draft"
                    ? "warning"
                    : "secondary"
              }
            >
              Versi {selectedVersion.version_number} —{" "}
              {selectedVersion.status.toUpperCase()}
            </Badge>
            <Badge variant="outline">
              Scoring: {assessment.scoring_mode.toUpperCase()}
            </Badge>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            Alur manajemen bank soal: <strong>Draft</strong> →{" "}
            <strong>Preview</strong> → <strong>Publish</strong> (versi
            terpublikasi bersifat immutable).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button asChild variant="outline">
            <Link
              href={`/admin/assessments/${assessment.id}/preview?versionId=${selectedVersion.id}`}
            >
              <Eye className="h-4 w-4" />
              Preview Peserta
            </Link>
          </Button>

          {isDraft ? (
            <Button
              type="button"
              disabled={questions.length === 0 || busyAction === "publish"}
              onClick={() => setPublishDialogOpen(true)}
            >
              <Rocket className="h-4 w-4" />
              Publish Versi v{selectedVersion.version_number}
            </Button>
          ) : !hasAnyDraft ? (
            <Button
              type="button"
              onClick={() => void handleCreateDraftVersion()}
              disabled={busyAction === "clone"}
            >
              <CopyPlus className="h-4 w-4" />
              {busyAction === "clone"
                ? "Menyiapkan Draft..."
                : "Buat Versi Draft Baru"}
            </Button>
          ) : null}
        </div>
      </div>

      {/* Version Switcher Bar */}
      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-white px-4 py-3 shadow-subtle">
        <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mr-1">
          Riwayat Versi:
        </span>
        {versions.map((ver) => {
          const active = ver.id === selectedVersion.id;
          return (
            <Link
              key={ver.id}
              href={`/admin/assessments/${assessment.id}/edit?versionId=${ver.id}`}
              className={
                active
                  ? "inline-flex items-center gap-1.5 rounded-full border border-primary bg-primary px-3 py-1 text-xs font-medium text-primary-foreground"
                  : "inline-flex items-center gap-1.5 rounded-full border border-border bg-secondary/50 px-3 py-1 text-xs font-medium text-foreground hover:bg-secondary"
              }
            >
              <span>v{ver.version_number}</span>
              <span className="opacity-80">({ver.status})</span>
              <span className="opacity-80">• {ver.question_count} soal</span>
            </Link>
          );
        })}
      </div>

      {/* Immutability Notice */}
      {!isDraft ? (
        <div className="flex flex-col gap-3 rounded-lg border border-navy-200 bg-navy-50/70 p-4 text-sm text-navy-900 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2.5">
            <Lock className="mt-0.5 h-4 w-4 shrink-0 text-navy-700" />
            <div>
              <p className="font-semibold">
                Versi {selectedVersion.version_number} bersifat Immutable
                (Terkunci)
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Versi yang sudah dipublikasikan atau diarsipkan tidak dapat
                diubah agar riwayat jawaban peserta tetap terjaga. Untuk
                melakukan revisi, buat versi Draft baru.
              </p>
            </div>
          </div>
          {!hasAnyDraft ? (
            <Button
              type="button"
              size="sm"
              onClick={() => void handleCreateDraftVersion()}
              disabled={busyAction === "clone"}
              className="shrink-0"
            >
              <CopyPlus className="h-4 w-4" />
              Buat Versi Draft Baru
            </Button>
          ) : null}
        </div>
      ) : null}

      {feedback ? (
        <div
          role={feedback.type === "error" ? "alert" : "status"}
          className={
            feedback.type === "error"
              ? "flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900"
              : "flex items-start gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900"
          }
        >
          {feedback.type === "error" ? (
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" />
          ) : (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
          )}
          <span>{feedback.message}</span>
        </div>
      ) : null}

      {/* Panduan Pengerjaan Section */}
      <Card>
        <CardHeader className="border-b border-border/70 pb-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="text-base text-navy-900">
                Panduan Pengerjaan Peserta
              </CardTitle>
              <CardDescription>
                Ditampilkan kepada peserta sebelum memulai assessment ini dan
                dapat dibuka kembali selama pengerjaan.
              </CardDescription>
            </div>
            {isDraft ? (
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={busyAction === "instructions"}
                onClick={() => void handleSaveInstructions()}
              >
                <Save className="h-3.5 w-3.5" />
                {busyAction === "instructions"
                  ? "Menyimpan..."
                  : "Simpan Panduan"}
              </Button>
            ) : null}
          </div>
        </CardHeader>
        <CardContent className="grid gap-4 pt-5 lg:grid-cols-2">
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="inst-type" className="text-xs">
                Format Template Panduan
              </Label>
              <select
                id="inst-type"
                disabled={!isDraft}
                value={instructions.type}
                onChange={(e) =>
                  setInstructions((prev) => ({
                    ...prev,
                    type: e.target.value as "disc" | "general",
                  }))
                }
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm disabled:opacity-60"
              >
                <option value="disc">
                  DISC (Termasuk contoh tabel P/K ilustratif)
                </option>
                <option value="general">Umum (Assessment non-DISC)</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="inst-summary" className="text-xs">
                Ringkasan Panduan
              </Label>
              <Textarea
                id="inst-summary"
                rows={3}
                disabled={!isDraft}
                value={instructions.summary}
                onChange={(e) =>
                  setInstructions((prev) => ({
                    ...prev,
                    summary: e.target.value,
                  }))
                }
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="inst-note" className="text-xs">
                Catatan Sikap Pengerjaan
              </Label>
              <Input
                id="inst-note"
                disabled={!isDraft}
                value={instructions.guidanceNote}
                onChange={(e) =>
                  setInstructions((prev) => ({
                    ...prev,
                    guidanceNote: e.target.value,
                  }))
                }
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="inst-bullets" className="text-xs">
              Poin Ketentuan (satu poin per baris)
            </Label>
            <Textarea
              id="inst-bullets"
              rows={8}
              disabled={!isDraft}
              value={bulletsText}
              onChange={(e) => setBulletsText(e.target.value)}
              placeholder={"P = Paling Menggambarkan Diri\nK = Paling Tidak Menggambarkan Diri"}
            />
          </div>
        </CardContent>
      </Card>

      {/* Questions Bank Section */}
      <Card>
        <CardHeader className="border-b border-border/70 pb-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="text-base text-navy-900">
                Bank Pertanyaan ({questions.length} Soal)
              </CardTitle>
              <CardDescription>
                Tambahkan, edit, hapus, dan atur urutan pertanyaan secara manual
                melalui dashboard.
              </CardDescription>
            </div>
            {isDraft ? (
              <Button
                type="button"
                onClick={() => {
                  setEditingQuestion(null);
                  setQuestionModalOpen(true);
                }}
              >
                <Plus className="h-4 w-4" />
                Tambah Pertanyaan
              </Button>
            ) : null}
          </div>
        </CardHeader>

        <CardContent className="pt-5">
          {questions.length === 0 ? (
            <EmptyState
              title="Belum ada pertanyaan pada versi ini"
              description={
                isDraft
                  ? "Tambahkan pertanyaan secara manual (DISC P/K, Single Choice, Rating Scale, atau Text Response) sebelum melakukan Preview dan Publish."
                  : "Versi ini tidak memiliki pertanyaan."
              }
              action={
                isDraft ? (
                  <Button
                    type="button"
                    onClick={() => {
                      setEditingQuestion(null);
                      setQuestionModalOpen(true);
                    }}
                  >
                    <Plus className="h-4 w-4" />
                    Tambah Pertanyaan Pertama
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <div className="space-y-3">
              {questions.map((question, index) => (
                <div
                  key={question.id}
                  className="rounded-lg border border-border bg-white p-4 shadow-subtle"
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0 flex-1 space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex h-6 min-w-6 items-center justify-center rounded bg-navy-900 px-1.5 text-xs font-semibold text-white">
                          {question.display_order}
                        </span>
                        <Badge variant="secondary" className="text-[11px]">
                          {questionTypeLabel(question.question_type)}
                        </Badge>
                        {question.is_required ? (
                          <Badge variant="outline" className="text-[11px]">
                            Wajib
                          </Badge>
                        ) : (
                          <Badge variant="outline" className="text-[11px]">
                            Opsional
                          </Badge>
                        )}
                      </div>

                      <p className="text-sm font-semibold text-navy-900">
                        {question.question_text}
                      </p>

                      {question.options.length > 0 ? (
                        question.question_type === "disc_pk" ? (
                          <div className="mt-1.5 overflow-hidden rounded-md border border-border bg-white">
                            <table className="w-full border-collapse text-xs">
                              <thead>
                                <tr className="border-b border-border bg-navy-900 text-[11px] font-semibold text-white">
                                  <th className="w-10 border-r border-navy-700 px-2 py-1.5 text-center">
                                    No.
                                  </th>
                                  <th className="w-9 border-r border-navy-700 bg-amber-100 px-1.5 py-1.5 text-center text-amber-950">
                                    P
                                  </th>
                                  <th className="w-9 border-r border-navy-700 bg-emerald-100 px-1.5 py-1.5 text-center text-emerald-950">
                                    K
                                  </th>
                                  <th className="px-3 py-1.5 text-left">
                                    Gambaran Diri
                                  </th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-border/70">
                                {question.options.map((opt, optIdx) => (
                                  <tr key={opt.id}>
                                    {optIdx === 0 ? (
                                      <td
                                        rowSpan={question.options.length}
                                        className="border-r border-border bg-secondary/50 text-center align-middle font-bold tabular-nums text-navy-900"
                                      >
                                        {question.display_order}
                                      </td>
                                    ) : null}
                                    <td className="border-r border-border bg-amber-50/40" />
                                    <td className="border-r border-border bg-emerald-50/40" />
                                    <td className="px-3 py-1.5 text-foreground">
                                      {opt.option_text}
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        ) : (
                          <div className="grid gap-1.5 pt-1 sm:grid-cols-2">
                            {question.options.map((opt, optIdx) => {
                              const sc =
                                opt.scoring_config &&
                                typeof opt.scoring_config === "object" &&
                                !Array.isArray(opt.scoring_config)
                                  ? (opt.scoring_config as Record<
                                      string,
                                      unknown
                                    >)
                                  : {};
                              return (
                                <div
                                  key={opt.id}
                                  className="flex items-start gap-2 rounded-md border border-border/70 bg-secondary/40 px-2.5 py-1.5 text-xs"
                                >
                                  <span className="font-semibold text-navy-800">
                                    {String.fromCharCode(65 + optIdx)}.
                                  </span>
                                  <span className="flex-1 text-foreground">
                                    {opt.option_text}
                                  </span>
                                  {sc.is_correct === true ? (
                                    <Badge
                                      variant="success"
                                      className="px-1.5 py-0 text-[10px]"
                                    >
                                      Kunci
                                    </Badge>
                                  ) : null}
                                  {typeof sc.score === "number" ? (
                                    <Badge
                                      variant="outline"
                                      className="px-1.5 py-0 text-[10px]"
                                    >
                                      +{sc.score}
                                    </Badge>
                                  ) : null}
                                </div>
                              );
                            })}
                          </div>
                        )
                      ) : null}
                    </div>

                    {isDraft ? (
                      <div className="flex shrink-0 items-center gap-1">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          disabled={index === 0 || busyAction === "reorder"}
                          onClick={() => void handleMoveQuestion(index, -1)}
                          aria-label="Geser ke atas"
                          className="h-8 w-8"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          disabled={
                            index === questions.length - 1 ||
                            busyAction === "reorder"
                          }
                          onClick={() => void handleMoveQuestion(index, 1)}
                          aria-label="Geser ke bawah"
                          className="h-8 w-8"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setEditingQuestion(question);
                            setQuestionModalOpen(true);
                          }}
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                          Edit
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          disabled={busyAction === `delete-${question.id}`}
                          onClick={() => void handleDeleteQuestion(question.id)}
                          aria-label="Hapus pertanyaan"
                          className="h-8 w-8 text-muted-foreground hover:text-destructive"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Question Add/Edit Modal */}
      <QuestionItemModal
        open={questionModalOpen}
        onOpenChange={setQuestionModalOpen}
        assessmentId={assessment.id}
        versionId={selectedVersion.id}
        scoringMode={assessment.scoring_mode}
        editingQuestion={editingQuestion}
        defaultQuestionType={defaultQuestionType}
        nextQuestionNumber={questions.length + 1}
        onSaved={() => router.refresh()}
      />

      {/* Publish Confirmation Dialog */}
      <Dialog
        open={publishDialogOpen}
        onOpenChange={setPublishDialogOpen}
        title={`Publish Versi v${selectedVersion.version_number}?`}
        description="Setelah dipublikasikan, versi ini menjadi immutable (tidak dapat diedit atau dihapus) dan versi terpublikasi sebelumnya akan diarsipkan."
        footer={
          <>
            <Button
              type="button"
              variant="outline"
              onClick={() => setPublishDialogOpen(false)}
            >
              Batal
            </Button>
            <Button
              type="button"
              disabled={busyAction === "publish"}
              onClick={() => void handlePublish()}
            >
              {busyAction === "publish"
                ? "Mempublikasikan..."
                : "Ya, Publish Sekarang"}
            </Button>
          </>
        }
      >
        <div className="space-y-2 text-sm text-muted-foreground">
          <p>
            Jumlah pertanyaan pada versi ini:{" "}
            <strong className="text-foreground">{questions.length} soal</strong>
            .
          </p>
          <p>
            Server akan memvalidasi seluruh pertanyaan, pilihan jawaban (4
            pernyataan untuk setiap DISC P/K), dan konfigurasi scoring sebelum
            mengunci versi ini.
          </p>
        </div>
      </Dialog>
    </div>
  );
}
