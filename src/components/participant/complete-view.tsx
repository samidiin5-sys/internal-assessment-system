"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  CheckCircle2,
  Home,
  Lock,
  ShieldCheck,
} from "lucide-react";
import { AssessmentShell } from "@/components/participant/assessment-shell";
import { EmptyState, LoadingState } from "@/components/shared/state-feedback";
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
import { useParticipantSession } from "@/lib/state/participant-session-context";

export function CompleteView() {
  const router = useRouter();
  const {
    sessionStatus,
    assessments,
    flow,
    allAssessmentsCompleted,
    completedSummary,
    clearClientSessionState,
  } = useParticipantSession();

  if (sessionStatus === "loading" && !completedSummary) {
    return (
      <AssessmentShell currentStep="complete" maxWidthClassName="max-w-2xl">
        <LoadingState title="Memuat status penyelesaian..." />
      </AssessmentShell>
    );
  }

  const summaryItems =
    completedSummary?.assessments ??
    assessments.map((a) => ({
      id: a.id,
      title: a.title,
      status:
        flow.attempts[a.id]?.status === "time_expired"
          ? ("time_expired" as const)
          : ("submitted" as const),
    }));

  const participantName =
    completedSummary?.participantName ?? flow.identity?.fullName ?? null;

  if (!allAssessmentsCompleted && !completedSummary) {
    return (
      <AssessmentShell
        currentStep="complete"
        assessments={assessments}
        attempts={flow.attempts}
        maxWidthClassName="max-w-2xl"
      >
        <EmptyState
          title="Rangkaian assessment belum selesai sepenuhnya"
          description="Halaman konfirmasi akhir hanya ditampilkan setelah seluruh assessment dalam rangkaian selesai dan dikirim."
          action={
            <div className="flex flex-wrap justify-center gap-2">
              {flow.identity ? (
                <Button asChild>
                  <Link href="/assessment/instructions">
                    Lanjutkan Assessment
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </Button>
              ) : (
                <Button asChild>
                  <Link href="/">Kembali ke Halaman Utama</Link>
                </Button>
              )}
            </div>
          }
        />
      </AssessmentShell>
    );
  }

  const handleReturnHome = async () => {
    try {
      await fetch("/api/public/resume", {
        method: "DELETE",
        credentials: "same-origin",
      });
    } catch {
      // Ignore transient cleanup error
    }
    clearClientSessionState();
    router.push("/");
  };

  return (
    <AssessmentShell
      currentStep="complete"
      assessments={assessments}
      attempts={flow.attempts}
      maxWidthClassName="max-w-2xl"
    >
      <Card className="overflow-hidden">
        <CardHeader className="items-center border-b border-border/70 bg-secondary/40 px-6 py-8 text-center">
          <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
            <CheckCircle2 className="h-8 w-8" />
          </div>
          <CardTitle className="text-2xl text-navy-900">
            Assessment Berhasil Diselesaikan
          </CardTitle>
          <CardDescription className="mt-2 max-w-md text-sm">
            Terima kasih{participantName ? `, ${participantName}` : ""}, telah
            meluangkan waktu untuk menyelesaikan seluruh rangkaian assessment
            internal perusahaan.
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-5 pt-6">
          {/* Status terkunci tanpa skor DISC, grafik, atau kategori kepribadian */}
          {summaryItems.length > 0 ? (
            <div className="space-y-2.5">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Ringkasan Rangkaian Assessment
              </h3>
              <div className="divide-y divide-border/80 rounded-lg border border-border">
                {summaryItems.map((item, idx) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-3 px-4 py-3 text-sm"
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-navy-50 text-xs font-semibold text-navy-800">
                        {idx + 1}
                      </span>
                      <span className="font-medium text-foreground">
                        {item.title}
                      </span>
                    </div>
                    <Badge
                      variant={
                        item.status === "time_expired" ? "warning" : "success"
                      }
                      className="gap-1"
                    >
                      <Lock className="h-3 w-3" />
                      {item.status === "time_expired"
                        ? "Waktu Berakhir"
                        : "Terkirim & Terkunci"}
                    </Badge>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          <div className="flex items-start gap-3 rounded-lg border border-navy-200/80 bg-navy-50/60 p-4 text-sm text-navy-900">
            <ShieldCheck
              className="mt-0.5 h-5 w-5 shrink-0 text-navy-700"
              aria-hidden="true"
            />
            <div className="space-y-1">
              <p className="font-medium">
                Jawaban Anda akan ditinjau oleh pihak perusahaan.
              </p>
              <p className="text-xs leading-relaxed text-muted-foreground">
                Sesuai kebijakan kerahasiaan internal, hasil assessment tidak
                ditampilkan pada halaman peserta dan hanya dapat diakses oleh
                tim HRD atau administrator berwenang.
              </p>
            </div>
          </div>
        </CardContent>

        <CardFooter className="justify-center border-t border-border/70 bg-secondary/30 py-5">
          <Button
            type="button"
            size="lg"
            onClick={() => void handleReturnHome()}
            className="w-full sm:w-auto sm:min-w-[220px]"
          >
            <Home className="h-4 w-4" />
            Kembali ke Halaman Utama
          </Button>
        </CardFooter>
      </Card>
    </AssessmentShell>
  );
}
