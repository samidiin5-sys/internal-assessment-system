"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Clock, RefreshCw, ShieldAlert } from "lucide-react";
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

/**
 * Generic pending-verification page displayed when duplicate detection holds
 * a new registration. Never exposes any prior participant information.
 */
export function PendingVerificationView() {
  const router = useRouter();
  const { refreshSession } = useParticipantSession();
  const [checking, setChecking] = React.useState(false);
  const [statusMessage, setStatusMessage] = React.useState<string | null>(null);

  const handleCheckStatus = async () => {
    setChecking(true);
    setStatusMessage(null);
    try {
      const session = await refreshSession();
      if (!session) {
        setStatusMessage(
          "Sesi verifikasi tidak ditemukan pada browser ini. Silakan hubungi administrator.",
        );
        return;
      }

      if (session.flowStatus === "in_progress") {
        router.replace("/assessment/instructions");
        return;
      }

      if (session.flowStatus === "rejected") {
        setStatusMessage(
          "Permintaan akses tidak disetujui oleh administrator. Silakan hubungi tim HRD untuk arahan lebih lanjut.",
        );
        return;
      }

      if (session.flowStatus === "completed") {
        router.replace("/assessment/complete");
        return;
      }

      setStatusMessage(
        "Status pendaftaran Anda masih dalam antrean verifikasi administrator. Silakan cek kembali beberapa saat lagi.",
      );
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="min-h-[calc(100vh-8rem)] bg-secondary/60 py-12 sm:py-20">
      <div className="container max-w-xl">
        <Card>
          <CardHeader className="border-b border-border/70 pb-5">
            <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-lg bg-amber-50 text-amber-700">
              <Clock className="h-5 w-5" />
            </div>
            <CardTitle className="text-xl text-navy-900">
              Pendaftaran Menunggu Verifikasi
            </CardTitle>
            <CardDescription className="leading-relaxed">
              Permintaan akses assessment Anda saat ini ditahan sementara untuk
              verifikasi oleh administrator perusahaan.
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-4 pt-6">
            <div className="flex items-start gap-2.5 rounded-lg border border-border bg-secondary/50 p-4 text-xs leading-relaxed text-muted-foreground">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-navy-700" />
              <span>
                Demi menjaga integritas data dan kerahasiaan peserta, sistem
                memerlukan konfirmasi administrator sebelum pengerjaan dapat
                dimulai. Silakan hubungi tim HRD atau administrator Anda, lalu
                tekan tombol <strong>Periksa Status</strong> setelah disetujui.
              </span>
            </div>

            {statusMessage ? (
              <p
                role="status"
                className="rounded-lg border border-navy-200 bg-navy-50/70 px-3.5 py-2.5 text-xs font-medium text-navy-900"
              >
                {statusMessage}
              </p>
            ) : null}
          </CardContent>

          <CardFooter className="flex flex-col-reverse gap-3 border-t border-border/70 bg-secondary/20 pt-4 sm:flex-row sm:items-center sm:justify-between">
            <Button asChild variant="outline" className="w-full sm:w-auto">
              <Link href="/">
                <ArrowLeft className="h-4 w-4" />
                Kembali ke Halaman Utama
              </Link>
            </Button>
            <Button
              type="button"
              disabled={checking}
              onClick={() => void handleCheckStatus()}
              className="w-full sm:w-auto"
            >
              <RefreshCw
                className={checking ? "h-4 w-4 animate-spin" : "h-4 w-4"}
              />
              {checking ? "Memeriksa..." : "Periksa Status Verifikasi"}
            </Button>
          </CardFooter>
        </Card>
      </div>
    </div>
  );
}
