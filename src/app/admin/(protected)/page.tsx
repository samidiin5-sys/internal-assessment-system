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
      href: "/admin/participants",
      icon: Users,
      tone: "text-navy-800 bg-navy-50 ring-navy-100",
      accent: "from-navy-800 to-navy-600",
    },
    {
      label: "Sedang Mengerjakan",
      value: metrics.inProgressAttempts,
      sourceNote: "Attempt berstatus in_progress",
      href: "/admin/participants?status=in_progress",
      icon: Hourglass,
      tone: "text-sky-700 bg-sky-50 ring-sky-100",
      accent: "from-sky-600 to-navy-600",
    },
    {
      label: "Selesai",
      value: metrics.completedSubmittedAttempts,
      sourceNote: "Attempt terkirim (submitted)",
      href: "/admin/participants?status=submitted",
      icon: CheckCircle2,
      tone: "text-emerald-700 bg-emerald-50 ring-emerald-100",
      accent: "from-emerald-600 to-emerald-500",
    },
    {
      label: "Waktu Habis",
      value: metrics.timeExpiredAttempts,
      sourceNote: "Attempt selesai (time_expired)",
      href: "/admin/participants?status=time_expired",
      icon: TimerOff,
      tone: "text-red-700 bg-red-50 ring-red-100",
      accent: "from-red-600 to-rose-500",
    },
    {
      label: "Menunggu Verifikasi",
      value: metrics.pendingVerifications,
      sourceNote: "Antrean duplikat & izin retake",
      href: "/admin/participants?tab=approvals",
      icon: ShieldAlert,
      tone: "text-amber-700 bg-amber-50 ring-amber-100",
      accent: "from-amber-500 to-amber-400",
    },
  ] as const;

  return (
    <div className="space-y-6">
      {/* Executive Welcome Overview Banner */}
      <div className="animate-fade-up relative overflow-hidden rounded-2xl border border-navy-800 bg-gradient-to-br from-navy-900 via-navy-800 to-navy-950 p-6 text-white shadow-elevated sm:p-7">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-dot-pattern-dark opacity-45"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-navy-500/20 blur-3xl"
        />
        <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[11px] font-medium text-navy-100 backdrop-blur-sm">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              Live Database Overview
            </span>
            <h1 className="mt-2.5 text-2xl font-bold tracking-tight text-white sm:text-[1.7rem]">
              Dashboard Overview
            </h1>
            <p className="mt-1 max-w-2xl text-sm text-navy-100/80">
              Pantau progres pengerjaan, kelola verifikasi peserta, serta ekspor
              laporan asesmen psikotes internal secara real-time.
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <Button
              asChild
              variant="outline"
              size="sm"
              className="border-white/20 bg-white/10 text-white backdrop-blur-sm hover:border-white/35 hover:bg-white/20 hover:text-white"
            >
              <Link href="/admin/participants">Lihat Peserta</Link>
            </Button>
            <Button
              asChild
              size="sm"
              className="group bg-white bg-none text-navy-950 hover:bg-navy-50 hover:text-navy-950"
            >
              <Link href="/admin/assessments">
                Kelola Assessment
                <ArrowRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5" />
              </Link>
            </Button>
          </div>
        </div>
      </div>

      {/* 5 Interactive Metric Cards */}
      <div className="animate-fade-up-delay-1 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {statCards.map((card) => {
          const Icon = card.icon;
          return (
            <Link
              key={card.label}
              href={card.href}
              className="group block rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            >
              <Card className="h-full overflow-hidden border-border/80 bg-white transition-all duration-200 group-hover:-translate-y-1 group-hover:border-navy-200 group-hover:shadow-elevated">
                <div
                  aria-hidden="true"
                  className={`h-1 w-full bg-gradient-to-r ${card.accent}`}
                />
                <CardContent className="p-5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-muted-foreground transition-colors group-hover:text-navy-900">
                      {card.label}
                    </span>
                    <div
                      className={`flex h-9 w-9 items-center justify-center rounded-xl ring-1 transition-transform duration-200 group-hover:scale-110 ${card.tone}`}
                    >
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </div>
                  </div>
                  <div className="mt-3 flex items-baseline justify-between">
                    <p className="text-3xl font-bold tracking-tight tabular-nums text-navy-900">
                      {card.value}
                    </p>
                    <ArrowRight
                      className="h-4 w-4 text-muted-foreground/40 transition-all duration-200 group-hover:translate-x-0.5 group-hover:text-navy-700"
                      aria-hidden="true"
                    />
                  </div>
                  <p className="mt-1.5 text-[11px] text-muted-foreground">
                    {card.sourceNote}
                  </p>
                </CardContent>
              </Card>
            </Link>
          );
        })}
      </div>

      {/* Active Assessments Summary */}
      <Card className="animate-fade-up-delay-2 overflow-hidden">
        <CardHeader className="border-b border-border/70 bg-gradient-to-r from-white to-secondary/40 pb-4">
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
      <div className="animate-fade-up-delay-3 grid gap-6 lg:grid-cols-2">
        <Card className="overflow-hidden">
          <CardHeader className="border-b border-border/70 bg-gradient-to-r from-white to-secondary/40 pb-4">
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
