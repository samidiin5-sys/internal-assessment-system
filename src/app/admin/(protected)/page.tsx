import type { Metadata } from "next";
import Link from "next/link";
import {
  Activity,
  ArrowRight,
  CheckCircle2,
  ClipboardList,
  Clock,
  Hourglass,
  ShieldAlert,
  TimerOff,
  Users,
} from "lucide-react";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { getAdminDashboardOverview } from "@/lib/services/admin-dashboard";

export const metadata: Metadata = {
  title: "Dashboard Admin",
};

export const dynamic = "force-dynamic";

function formatWib(iso: string): string {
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

function formatDurationMinutes(
  enabled: boolean,
  minutes: number | null,
): string {
  if (!enabled || !minutes) return "Tanpa timer";
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  const parts: string[] = [];
  if (h > 0) parts.push(`${h}j`);
  if (m > 0) parts.push(`${m}m`);
  return parts.join(" ");
}

export default async function AdminDashboardPage() {
  const overview = await getAdminDashboardOverview();
  const { metrics, recentActivities, recentCompletions, activeAssessments } =
    overview;

  const statCards = [
    {
      label: "Total Peserta",
      value: metrics.totalParticipants,
      sourceNote: "Peserta unik terdaftar",
      icon: Users,
      tone: "text-navy-800 bg-navy-50",
    },
    {
      label: "Sedang Mengerjakan",
      value: metrics.inProgressAttempts,
      sourceNote: "Attempt berstatus in_progress",
      icon: Hourglass,
      tone: "text-navy-700 bg-navy-50",
    },
    {
      label: "Selesai",
      value: metrics.completedSubmittedAttempts,
      sourceNote: "Attempt terkirim (submitted)",
      icon: CheckCircle2,
      tone: "text-emerald-700 bg-emerald-50",
    },
    {
      label: "Waktu Habis",
      value: metrics.timeExpiredAttempts,
      sourceNote: "Attempt selesai (time_expired)",
      icon: TimerOff,
      tone: "text-red-700 bg-red-50",
    },
    {
      label: "Menunggu Verifikasi",
      value: metrics.pendingVerifications,
      sourceNote: "Antrean duplikat & izin retake",
      icon: ShieldAlert,
      tone: "text-amber-700 bg-amber-50",
    },
  ] as const;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-navy-900">
            Dashboard Overview
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Ringkasan operasional asesmen psikotes internal secara langsung dari
            database Supabase.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline" size="sm">
            <Link href="/admin/participants">Lihat Peserta</Link>
          </Button>
          <Button asChild size="sm">
            <Link href="/admin/assessments">
              Kelola Assessment
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </Button>
        </div>
      </div>

      {/* 5 Metric Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {statCards.map((card) => {
          const Icon = card.icon;
          return (
            <Card key={card.label}>
              <CardContent className="p-5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-muted-foreground">
                    {card.label}
                  </span>
                  <div
                    className={`flex h-8 w-8 items-center justify-center rounded-lg ${card.tone}`}
                  >
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </div>
                </div>
                <p className="mt-3 text-2xl font-semibold tabular-nums text-navy-900">
                  {card.value}
                </p>
                <p className="mt-1 text-[11px] text-muted-foreground">
                  {card.sourceNote}
                </p>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Active Assessments Summary */}
      <Card>
        <CardHeader className="border-b border-border/70 pb-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2 text-base text-navy-900">
                <ClipboardList className="h-4 w-4 text-navy-700" />
                Ringkasan Assessment Aktif ({activeAssessments.length})
              </CardTitle>
              <CardDescription>
                Urutan dan versi assessment terpublikasi yang sedang aktif untuk
                peserta.
              </CardDescription>
            </div>
            <Button asChild variant="outline" size="sm">
              <Link href="/admin/assessments">Atur Assessment</Link>
            </Button>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {activeAssessments.length === 0 ? (
            <div className="p-6">
              <EmptyState
                title="Belum ada assessment yang diaktifkan"
                description="Buat assessment, susun soal pada versi Draft, lalu lakukan Preview dan Publish sebelum mengaktifkannya untuk peserta."
                action={
                  <Button asChild size="sm">
                    <Link href="/admin/assessments">
                      Buka Assessment &amp; Bank Soal
                    </Link>
                  </Button>
                }
              />
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-20">Urutan</TableHead>
                  <TableHead>Judul Assessment</TableHead>
                  <TableHead>Versi Published</TableHead>
                  <TableHead>Jumlah Soal</TableHead>
                  <TableHead>Timer</TableHead>
                  <TableHead>Scoring Mode</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {activeAssessments.map((ass) => (
                  <TableRow key={ass.id}>
                    <TableCell className="font-semibold tabular-nums text-navy-900">
                      #{ass.displayOrder}
                    </TableCell>
                    <TableCell className="font-medium text-navy-900">
                      <Link
                        href={`/admin/assessments/${ass.id}/edit`}
                        className="hover:underline"
                      >
                        {ass.title}
                      </Link>
                    </TableCell>
                    <TableCell>
                      {ass.publishedVersionNumber ? (
                        <Badge variant="success">
                          v{ass.publishedVersionNumber}
                        </Badge>
                      ) : (
                        <Badge variant="warning">Belum publish</Badge>
                      )}
                    </TableCell>
                    <TableCell className="tabular-nums text-xs">
                      {ass.publishedQuestionCount} soal
                    </TableCell>
                    <TableCell className="text-xs">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5 text-muted-foreground" />
                        {formatDurationMinutes(
                          ass.timerEnabled,
                          ass.durationMinutes,
                        )}
                      </span>
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline" className="text-xs uppercase">
                        {ass.scoringMode}
                      </Badge>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* Recent Completions & Recent Activities */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="border-b border-border/70 pb-4">
            <CardTitle className="flex items-center gap-2 text-base text-navy-900">
              <CheckCircle2 className="h-4 w-4 text-emerald-700" />
              Peserta Baru Menyelesaikan Assessment
            </CardTitle>
            <CardDescription>
              Attempt terakhir yang telah selesai (submitted atau time_expired).
            </CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            {recentCompletions.length === 0 ? (
              <div className="p-6">
                <EmptyState
                  title="Belum ada pengerjaan yang selesai"
                  description="Daftar peserta yang menyelesaikan assessment akan tampil secara otomatis di sini."
                />
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Peserta</TableHead>
                    <TableHead>Assessment</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Selesai</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {recentCompletions.map((item) => (
                    <TableRow key={item.attemptId}>
                      <TableCell>
                        <Link
                          href={`/admin/participants/${item.participantId}`}
                          className="font-medium text-navy-900 hover:underline"
                        >
                          {item.participantName}
                        </Link>
                        <p className="text-xs text-muted-foreground">
                          {item.jobPosition}
                        </p>
                      </TableCell>
                      <TableCell className="text-xs font-medium">
                        {item.assessmentTitle}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={
                            item.completionReason === "time_expired"
                              ? "destructive"
                              : "success"
                          }
                        >
                          {item.completionReason === "time_expired"
                            ? "Waktu habis"
                            : "Selesai"}
                        </Badge>
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                        {formatWib(item.completedAt)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="border-b border-border/70 pb-4">
            <CardTitle className="flex items-center gap-2 text-base text-navy-900">
              <Activity className="h-4 w-4 text-navy-700" />
              Aktivitas Terbaru (Audit Log)
            </CardTitle>
            <CardDescription>
              Catatan tindakan administratif dan perubahan konfigurasi sistem.
            </CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            {recentActivities.length === 0 ? (
              <div className="p-6">
                <EmptyState
                  title="Belum ada catatan aktivitas"
                  description="Aktivitas seperti pembuatan assessment, publikasi versi, perubahan pengaturan, dan persetujuan akan tercatat di sini."
                />
              </div>
            ) : (
              <div className="divide-y divide-border/80">
                {recentActivities.map((act) => (
                  <div
                    key={act.id}
                    className="flex items-start justify-between gap-3 px-5 py-3.5"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-navy-900">
                        {act.action}
                      </p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {act.adminName ?? "Sistem"} • {act.entityType}
                      </p>
                    </div>
                    <span className="shrink-0 whitespace-nowrap text-[11px] text-muted-foreground">
                      {formatWib(act.createdAt)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
