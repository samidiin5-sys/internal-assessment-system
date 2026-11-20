"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Clock,
  HelpCircle,
  Loader2,
  Lock,
  RotateCcw,
  ShieldCheck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { useParticipantSession } from "@/lib/state/participant-session-context";

type AutoResumeUiState =
  | "checking"
  | "redirecting"
  | "no_session"
  | "locked_or_completed"
  | "pending_verification"
  | "error";

interface ServerResumeResponse {
  status:
    | "resumable"
    | "pending_verification"
    | "locked_or_completed"
    | "invalid_or_revoked"
    | "no_credential"
    | "backend_unconfigured"
    | "error";
  targetPath?: "/assessment/instructions" | "/assessment/test" | null;
}

/**
 * Real server-backed Auto Resume (without manual recovery codes).
 * Validates ONLY via the server-managed HttpOnly recovery cookie against
 * `recovery_tokens` in Supabase and hydrates full state via /api/public/session.
 */
export function AutoResumeView() {
  const router = useRouter();
  const { refreshSession } = useParticipantSession();
  const [uiState, setUiState] = React.useState<AutoResumeUiState>("checking");

  const runAutoResumeCheck = React.useCallback(async () => {
    setUiState("checking");

    try {
      const response = await fetch("/api/public/resume", {
        method: "GET",
        credentials: "same-origin",
        cache: "no-store",
      });

      const payload = (await response.json()) as ServerResumeResponse;

      if (payload.status === "resumable" && payload.targetPath) {
        setUiState("redirecting");
        await refreshSession();
        router.replace(payload.targetPath);
        return;
      }

      if (payload.status === "pending_verification") {
        setUiState("pending_verification");
        return;
      }

      if (payload.status === "locked_or_completed") {
        setUiState("locked_or_completed");
        return;
      }

      setUiState("no_session");
    } catch {
      setUiState("error");
    }
  }, [refreshSession, router]);

  React.useEffect(() => {
    void runAutoResumeCheck();
  }, [runAutoResumeCheck]);

  if (uiState === "checking" || uiState === "redirecting") {
    return (
      <div className="min-h-[calc(100vh-8rem)] bg-secondary/60 py-12 sm:py-20">
        <div className="container max-w-lg">
          <Card>
            <CardContent className="flex flex-col items-center px-6 py-12 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-navy-50 text-navy-800">
                <Loader2 className="h-6 w-6 animate-spin" aria-hidden="true" />
              </div>
              <h1 className="mt-4 text-lg font-semibold text-navy-900">
                {uiState === "redirecting"
                  ? "Melanjutkan Assessment Anda..."
                  : "Memeriksa Sesi Pengerjaan Sebelumnya"}
              </h1>
              <p className="mt-2 max-w-sm text-sm leading-relaxed text-muted-foreground">
                {uiState === "redirecting"
                  ? "Sesi pengerjaan yang belum selesai ditemukan. Memulihkan jawaban tersimpan dan mengarahkan Anda kembali."
                  : "Sistem sedang memvalidasi kredensial pemulihan otomatis di server."}
              </p>
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[calc(100vh-8rem)] bg-secondary/60 py-10 sm:py-16">
      <div className="container max-w-xl">
        <Card>
          <CardHeader className="border-b border-border/70 pb-5">
            <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-lg bg-navy-50 text-navy-800">
              {uiState === "locked_or_completed" ? (
                <Lock className="h-5 w-5" />
              ) : uiState === "pending_verification" ? (
                <Clock className="h-5 w-5" />
              ) : (
                <RotateCcw className="h-5 w-5" />
              )}
            </div>

            <CardTitle className="text-xl text-navy-900">
              {uiState === "locked_or_completed"
                ? "Pengerjaan Sudah Selesai dan Terkunci"
                : uiState === "pending_verification"
                  ? "Menunggu Verifikasi Administrator"
                  : uiState === "error"
                    ? "Gagal Memeriksa Sesi Pengerjaan"
                    : "Tidak Ada Pengerjaan yang Dapat Dipulihkan"}
            </CardTitle>

            <CardDescription className="leading-relaxed">
              {uiState === "locked_or_completed"
                ? "Rangkaian assessment yang terhubung dengan browser ini telah selesai, melewati batas waktu, atau aksesnya telah dicabut. Jawaban sudah terkunci dan tidak dapat diubah kembali."
                : uiState === "pending_verification"
                  ? "Pendaftaran Anda sedang dalam proses verifikasi oleh administrator perusahaan. Silakan tunggu konfirmasi dari tim HRD."
                  : uiState === "error"
                    ? "Terjadi gangguan sementara saat menghubungi server. Silakan coba lagi beberapa saat."
                    : "Sistem tidak menemukan sesi pengerjaan aktif yang dapat dipulihkan pada browser ini."}
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-4 pt-6">
            <div className="space-y-3 rounded-lg border border-border bg-secondary/50 p-4 text-xs leading-relaxed text-muted-foreground">
              <div className="flex items-start gap-2.5">
                <ShieldCheck
                  className="mt-0.5 h-4 w-4 shrink-0 text-navy-700"
                  aria-hidden="true"
                />
                <span>
                  <strong className="text-foreground">
                    Pemulihan Otomatis Berbasis Browser:
                  </strong>{" "}
                  Demi keamanan dan kerahasiaan data, sesi hanya dapat
                  dipulihkan secara otomatis melalui browser yang sama saat tes
                  dimulai. Sistem tidak memulihkan pengerjaan hanya berdasarkan
                  nama, usia, atau jabatan.
                </span>
              </div>

              <div className="flex items-start gap-2.5">
                <HelpCircle
                  className="mt-0.5 h-4 w-4 shrink-0 text-navy-700"
                  aria-hidden="true"
                />
                <span>
                  <strong className="text-foreground">
                    Berganti Perangkat atau Butuh Bantuan?
                  </strong>{" "}
                  Jika Anda sebelumnya mengerjakan di browser/perangkat lain,
                  menghapus cookie, atau membutuhkan izin pengulangan tes,
                  silakan{" "}
                  <strong className="text-foreground">
                    hubungi administrator / tim HRD
                  </strong>{" "}
                  perusahaan Anda.
                </span>
              </div>
            </div>

            <Separator />
          </CardContent>

          <CardFooter className="flex flex-col-reverse gap-3 bg-secondary/20 pt-4 sm:flex-row sm:items-center sm:justify-between">
            <Button asChild variant="outline" className="w-full sm:w-auto">
              <Link href="/">
                <ArrowLeft className="h-4 w-4" />
                Kembali ke Halaman Utama
              </Link>
            </Button>

            {uiState === "error" ? (
              <Button
                type="button"
                onClick={() => void runAutoResumeCheck()}
                className="w-full sm:w-auto"
              >
                <RotateCcw className="h-4 w-4" />
                Coba Periksa Lagi
              </Button>
            ) : uiState === "pending_verification" ? (
              <Button asChild className="w-full sm:w-auto">
                <Link href="/assessment/pending">
                  Lihat Status Verifikasi
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
            ) : uiState === "no_session" ? (
              <Button asChild className="w-full sm:w-auto">
                <Link href="/assessment/identity">
                  Mulai Assessment Baru
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
            ) : null}
          </CardFooter>
        </Card>
      </div>
    </div>
  );
}
