import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Check, Lock, ShieldCheck, Star } from "lucide-react";
import { z } from "zod";
import {
  ParticipantDetailActions,
  PrimaryAttemptButton,
} from "@/components/admin/participant-detail-actions";
import { EmptyState } from "@/components/shared/state-feedback";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { getParticipantDetailById } from "@/lib/services/admin-participants";

export const metadata: Metadata = {
  title: "Detail Peserta",
};

export const dynamic = "force-dynamic";

function formatWib(iso: string | null): string {
  if (!iso) return "—";
  try {
    return new Intl.DateTimeFormat("id-ID", {
      timeZone: "Asia/Jakarta",
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export default async function AdminParticipantDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) {
    notFound();
  }

  const detail = await getParticipantDetailById(id);
  if (!detail) {
    notFound();
  }

  const { participant, flows, approvalHistory } = detail;
  const hasAnyRetakes = flows.some((f) => f.attempts.some((a) => a.hasRetakes));

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <Link
            href="/admin/participants"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-navy-900"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Kembali ke Daftar Peserta
          </Link>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-navy-900">
            {participant.fullName}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Detail lima data diri peserta, riwayat attempt, dan jawaban mentah
            (read-only / immutable setelah finalisasi).
          </p>
        </div>

        <ParticipantDetailActions
          participantId={participant.id}
          hasAnyRetakes={hasAnyRetakes}
        />
      </div>

      {/* 5 Personal Identity Fields */}
      <Card>
        <CardHeader className="border-b border-border/70 pb-4">
          <CardTitle className="text-base text-navy-900">
            Data Diri Peserta
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 pt-5 sm:grid-cols-2 lg:grid-cols-5">
          <div>
            <p className="text-xs text-muted-foreground">Nama Lengkap</p>
            <p className="mt-1 text-sm font-semibold text-navy-900">
              {participant.fullName}
            </p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Usia</p>
            <p className="mt-1 text-sm font-semibold text-navy-900">
              {participant.age} tahun
            </p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Jenis Kelamin</p>
            <p className="mt-1 text-sm font-semibold text-navy-900">
              {participant.gender}
            </p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Jabatan</p>
            <p className="mt-1 text-sm font-semibold text-navy-900">
              {participant.jobPosition}
            </p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">
              Tanggal Tes (Asia/Jakarta)
            </p>
            <p className="mt-1 text-sm font-semibold tabular-nums text-navy-900">
              {participant.testDate}
            </p>
          </div>
        </CardContent>
      </Card>

      {/* Attempts & Raw Answers */}
      {flows.length === 0 || flows.every((f) => f.attempts.length === 0) ? (
        <EmptyState
          title="Belum ada jawaban atau attempt tercatat"
          description="Peserta ini belum memiliki data attempt atau jawaban tersimpan di database Supabase."
        />
      ) : (
        flows.map((flow) => (
          <div key={flow.id} className="space-y-4">
            {flow.attempts.map((attempt) => {
              const hasAnyAnswer = attempt.answers.some(
                (a) =>
                  a.selectedOptionId !== null ||
                  a.selectedPOptionId !== null ||
                  a.selectedKOptionId !== null ||
                  a.answerText !== null ||
                  a.answerValue !== null,
              );

              return (
                <Card key={attempt.attemptId}>
                  <CardHeader className="border-b border-border/70 pb-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <CardTitle className="text-base text-navy-900">
                          {attempt.assessmentTitle}
                        </CardTitle>
                        <Badge variant="outline">
                          Versi v{attempt.versionNumber}
                        </Badge>
                        <Badge variant="secondary">
                          Attempt #{attempt.attemptNumber}
                        </Badge>
                        {attempt.hasRetakes ? (
                          attempt.isPrimary ? (
                            <Badge variant="default" className="gap-1">
                              <Star className="h-3 w-3" />
                              Attempt Utama
                            </Badge>
                          ) : (
                            <Badge variant="outline">Riwayat Retake</Badge>
                          )
                        ) : null}
                        {attempt.isImmutable ? (
                          <Badge variant="success" className="gap-1">
                            <Lock className="h-3 w-3" />
                            Terkunci (Immutable)
                          </Badge>
                        ) : null}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {attempt.hasRetakes && !attempt.isPrimary ? (
                          <PrimaryAttemptButton
                            participantId={participant.id}
                            flowAssessmentId={attempt.flowAssessmentId}
                            attemptId={attempt.attemptId}
                          />
                        ) : null}
                        <Badge
                          variant={
                            attempt.completionReason === "time_expired"
                              ? "destructive"
                              : attempt.status === "completed"
                                ? "success"
                                : "warning"
                          }
                        >
                          {attempt.completionReason === "time_expired"
                            ? "Waktu Habis"
                            : attempt.status === "completed"
                              ? "Selesai"
                              : attempt.status === "in_progress"
                                ? "Sedang Mengerjakan"
                                : "Belum Mulai"}
                        </Badge>
                      </div>
                    </div>
                    <CardDescription className="pt-1 text-xs">
                      Mulai: {formatWib(attempt.startedAt)} • Selesai:{" "}
                      {formatWib(attempt.completedAt)}
                    </CardDescription>
                  </CardHeader>

                  <CardContent className="pt-5">
                    {!hasAnyAnswer ? (
                      <EmptyState
                        title="Belum ada jawaban tersimpan pada attempt ini"
                        description="Jawaban peserta akan ditampilkan secara read-only di sini berdasarkan versi soal asli yang dikerjakan."
                      />
                    ) : (
                      <div className="space-y-4">
                        {attempt.answers.map((ans) => (
                          <div
                            key={ans.questionId}
                            className="rounded-lg border border-border/80 bg-white p-4"
                          >
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="inline-flex h-6 min-w-6 items-center justify-center rounded bg-navy-900 px-1.5 text-xs font-semibold text-white">
                                {ans.displayOrder}
                              </span>
                              <p className="text-sm font-semibold text-navy-900">
                                {ans.questionText}
                              </p>
                            </div>

                            {/* DISC Raw P & K Answers — No Automated Scoring */}
                            {ans.questionType === "disc_pk" ? (
                              <div className="mt-3 overflow-hidden rounded-md border border-border bg-white">
                                <table className="w-full border-collapse text-xs">
                                  <thead>
                                    <tr className="border-b border-border bg-navy-900 text-[11px] font-semibold uppercase text-white">
                                      <th className="w-10 border-r border-navy-700 px-2 py-1.5 text-center">
                                        No.
                                      </th>
                                      <th className="w-12 border-r border-navy-700 bg-amber-100 px-2 py-1.5 text-center text-amber-950">
                                        P
                                      </th>
                                      <th className="w-12 border-r border-navy-700 bg-emerald-100 px-2 py-1.5 text-center text-emerald-950">
                                        K
                                      </th>
                                      <th className="px-3 py-1.5 text-left">
                                        Gambaran Diri
                                      </th>
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-border/70">
                                    {ans.options.map((opt, optIdx) => {
                                      const isP = ans.selectedPOptionId === opt.id;
                                      const isK = ans.selectedKOptionId === opt.id;
                                      return (
                                        <tr key={opt.id}>
                                          {optIdx === 0 ? (
                                            <td
                                              rowSpan={ans.options.length}
                                              className="border-r border-border bg-secondary/50 text-center align-middle font-bold tabular-nums text-navy-900"
                                            >
                                              {ans.displayOrder}
                                            </td>
                                          ) : null}
                                          <td className="border-r border-border bg-amber-50/40 px-2 py-2 text-center align-middle">
                                            <div className="flex justify-center">
                                              {isP ? (
                                                <span className="inline-flex h-6 w-6 items-center justify-center rounded bg-primary text-primary-foreground">
                                                  <Check className="h-3.5 w-3.5" />
                                                </span>
                                              ) : (
                                                <span className="text-muted-foreground/40">
                                                  —
                                                </span>
                                              )}
                                            </div>
                                          </td>
                                          <td className="border-r border-border bg-emerald-50/40 px-2 py-2 text-center align-middle">
                                            <div className="flex justify-center">
                                              {isK ? (
                                                <span className="inline-flex h-6 w-6 items-center justify-center rounded bg-navy-700 text-white">
                                                  <Check className="h-3.5 w-3.5" />
                                                </span>
                                              ) : (
                                                <span className="text-muted-foreground/40">
                                                  —
                                                </span>
                                              )}
                                            </div>
                                          </td>
                                          <td className="px-3 py-2 text-foreground">
                                            {opt.optionText}
                                          </td>
                                        </tr>
                                      );
                                    })}
                                  </tbody>
                                </table>
                              </div>
                            ) : ans.questionType === "single_choice" ? (
                              <p className="mt-2.5 text-sm text-foreground">
                                <span className="text-xs text-muted-foreground">
                                  Jawaban dipilih:{" "}
                                </span>
                                <strong>
                                  {ans.options.find(
                                    (o) => o.id === ans.selectedOptionId,
                                  )?.optionText ?? "Belum dijawab"}
                                </strong>
                              </p>
                            ) : ans.questionType === "rating_scale" ? (
                              <p className="mt-2.5 text-sm text-foreground">
                                <span className="text-xs text-muted-foreground">
                                  Skala dipilih:{" "}
                                </span>
                                <strong>
                                  {ans.answerValue !== null
                                    ? ans.answerValue
                                    : "Belum dijawab"}
                                </strong>
                              </p>
                            ) : (
                              <div className="mt-2.5 rounded-md border border-border/70 bg-secondary/40 p-3 text-sm text-foreground whitespace-pre-wrap">
                                {ans.answerText ?? "Belum dijawab"}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>
              );
            })}
          </div>
        ))
      )}

      {/* Approval / Retake History for this Participant */}
      {approvalHistory.length > 0 ? (
        <Card>
          <CardHeader className="border-b border-border/70 pb-4">
            <CardTitle className="flex items-center gap-2 text-base text-navy-900">
              <ShieldCheck className="h-4 w-4 text-navy-700" />
              Riwayat Verifikasi Duplikat &amp; Retake
            </CardTitle>
          </CardHeader>
          <CardContent className="divide-y divide-border/70 p-0">
            {approvalHistory.map((item) => (
              <div
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 text-xs"
              >
                <div>
                  <p className="font-semibold text-navy-900">
                    {item.requestType === "retake"
                      ? "Permintaan Tes Ulang (Retake)"
                      : "Verifikasi Potensi Duplikat"}
                  </p>
                  <p className="mt-0.5 text-muted-foreground">
                    {item.reason || "Tanpa catatan"}
                  </p>
                </div>
                <Badge
                  variant={
                    item.status === "approved"
                      ? "success"
                      : item.status === "rejected"
                        ? "destructive"
                        : "warning"
                  }
                >
                  {item.status}
                </Badge>
              </div>
            ))}
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
