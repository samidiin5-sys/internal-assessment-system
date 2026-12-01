"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  FileSpreadsheet,
  FileText,
  Loader2,
  Search,
  ShieldAlert,
  Users,
} from "lucide-react";
import { ApprovalsPanel } from "@/components/admin/approvals-panel";
import { triggerReportDownload } from "@/components/admin/report-export-helper";
import { EmptyState } from "@/components/shared/state-feedback";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type {
  ApprovalRequestListItem,
  ParticipantListResult,
  ParticipantRowStatus,
} from "@/lib/services/admin-participants";
import { cn } from "@/lib/utils";
import {
  DEFAULT_REPORT_COLUMNS,
  type ReportExportRequest,
} from "@/lib/validators/reports";

const COMMON_JOB_CATEGORIES = ["Staff", "Manager", "Supervisor", "Leader"] as const;

const VALID_EXPORT_STATUSES = new Set<string>([
  "all",
  "submitted",
  "time_expired",
  "in_progress",
  "pending_verification",
  "not_started",
]);

function normalizeExportStatus(raw: string): ReportExportRequest["status"] {
  return (VALID_EXPORT_STATUSES.has(raw) ? raw : "all") as ReportExportRequest["status"];
}

interface ParticipantsManagerProps {
  data: ParticipantListResult;
  approvals: ApprovalRequestListItem[];
  initialTab: "list" | "approvals";
  initialFilters: {
    search: string;
    jobPosition: string;
    assessmentId: string;
    status: string;
  };
}

function statusBadge(status: ParticipantRowStatus) {
  switch (status) {
    case "submitted":
      return <Badge variant="success">Selesai</Badge>;
    case "in_progress":
      return (
        <Badge
          variant="secondary"
          className="border-navy-200 bg-navy-50 text-navy-800"
        >
          Sedang mengerjakan
        </Badge>
      );
    case "time_expired":
      return <Badge variant="destructive">Waktu habis</Badge>;
    case "pending_verification":
      return <Badge variant="warning">Menunggu verifikasi</Badge>;
    case "not_started":
      return <Badge variant="outline">Belum mulai</Badge>;
  }
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const first = parts[0];
  if (!first) return "?";
  const last = parts[parts.length - 1];
  if (parts.length === 1 || !last) return first.slice(0, 2).toUpperCase();
  return `${first.charAt(0)}${last.charAt(0)}`.toUpperCase();
}

function formatWib(iso: string | null): string {
  if (!iso) return "—";
  try {
    return new Intl.DateTimeFormat("id-ID", {
      timeZone: "Asia/Jakarta",
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function ParticipantsManager({
  data,
  approvals,
  initialTab,
  initialFilters,
}: ParticipantsManagerProps) {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [tab, setTab] = React.useState<"list" | "approvals">(initialTab);
  const [search, setSearch] = React.useState(initialFilters.search);
  const [jobPosition, setJobPosition] = React.useState(
    initialFilters.jobPosition,
  );
  const [assessmentId, setAssessmentId] = React.useState(
    initialFilters.assessmentId,
  );
  const [status, setStatus] = React.useState(initialFilters.status);

  // Quick Export dropdown directly on Participants page (follows active filters including Jabatan)
  const [exportMenuOpen, setExportMenuOpen] = React.useState(false);
  const exportMenuRef = React.useRef<HTMLDivElement | null>(null);
  const [exportBusyFormat, setExportBusyFormat] = React.useState<
    "excel" | "pdf" | null
  >(null);
  const [exportFeedback, setExportFeedback] = React.useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  React.useEffect(() => {
    if (!exportMenuOpen) return;
    const handleOutside = (event: MouseEvent) => {
      if (
        exportMenuRef.current &&
        !exportMenuRef.current.contains(event.target as Node)
      ) {
        setExportMenuOpen(false);
      }
    };
    const handleEsc = (event: KeyboardEvent) => {
      if (event.key === "Escape") setExportMenuOpen(false);
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEsc);
    };
  }, [exportMenuOpen]);

  const specificJobPositions = React.useMemo(() => {
    const commonLower = new Set(
      COMMON_JOB_CATEGORIES.map((c) => c.toLowerCase()),
    );
    return data.jobPositionFilterOptions.filter(
      (pos) => !commonLower.has(pos.toLowerCase()),
    );
  }, [data.jobPositionFilterOptions]);

  const activeFilterScopeLabel = React.useMemo(() => {
    const parts: string[] = [];
    if (initialFilters.jobPosition && initialFilters.jobPosition !== "all") {
      parts.push(`Jabatan: ${initialFilters.jobPosition}`);
    } else {
      parts.push("Semua Jabatan");
    }
    if (initialFilters.assessmentId && initialFilters.assessmentId !== "all") {
      const found = data.assessmentsFilterOptions.find(
        (a) => a.id === initialFilters.assessmentId,
      );
      parts.push(found ? found.title : "Assessment Dipilih");
    }
    if (initialFilters.status && initialFilters.status !== "all") {
      const statusLabels: Record<string, string> = {
        submitted: "Selesai",
        in_progress: "Sedang mengerjakan",
        time_expired: "Waktu habis",
        pending_verification: "Menunggu verifikasi",
      };
      parts.push(statusLabels[initialFilters.status] ?? initialFilters.status);
    }
    if (initialFilters.search.trim()) {
      parts.push(`Nama: "${initialFilters.search.trim()}"`);
    }
    return parts.join(" • ");
  }, [initialFilters, data.assessmentsFilterOptions]);

  const handleFilteredExport = async (format: "excel" | "pdf") => {
    setExportMenuOpen(false);
    setExportFeedback(null);
    setExportBusyFormat(format);

    const result = await triggerReportDownload({
      format,
      mode: "quick",
      scope: "recap",
      assessmentId:
        initialFilters.assessmentId && initialFilters.assessmentId !== "all"
          ? initialFilters.assessmentId
          : "all",
      participantId: "all",
      jobPosition: initialFilters.jobPosition || "all",
      search: initialFilters.search.trim(),
      status: normalizeExportStatus(initialFilters.status),
      startDate: "",
      endDate: "",
      detailLevel: format === "excel" ? "detailed" : "summary",
      includeRetakeHistory: false,
      columns: DEFAULT_REPORT_COLUMNS,
    });

    setExportBusyFormat(null);

    if (!result.ok) {
      setExportFeedback({
        type: "error",
        message: result.error ?? "Gagal mengunduh laporan hasil filter.",
      });
      return;
    }

    setExportFeedback({
      type: "success",
      message: `Laporan ${format === "excel" ? "Excel" : "PDF"} berhasil diunduh (${result.filename}).`,
    });
  };

  const pendingApprovalsCount = approvals.filter(
    (a) => a.status === "pending",
  ).length;

  const totalPages = Math.max(1, Math.ceil(data.totalCount / data.pageSize));

  const pushQuery = (overrides?: {
    tab?: "list" | "approvals";
    search?: string;
    jobPosition?: string;
    assessmentId?: string;
    status?: string;
    page?: number;
  }) => {
    const params = new URLSearchParams(searchParams.toString());
    const nextTab = overrides?.tab ?? tab;
    const nextSearch = overrides?.search ?? search;
    const nextJob = overrides?.jobPosition ?? jobPosition;
    const nextAssessment = overrides?.assessmentId ?? assessmentId;
    const nextStatus = overrides?.status ?? status;
    const nextPage = overrides?.page ?? 1;

    params.set("tab", nextTab);
    if (nextSearch.trim()) params.set("search", nextSearch.trim());
    else params.delete("search");

    if (nextJob && nextJob !== "all") {
      params.set("jobPosition", nextJob);
    } else {
      params.delete("jobPosition");
    }

    if (nextAssessment && nextAssessment !== "all") {
      params.set("assessmentId", nextAssessment);
    } else {
      params.delete("assessmentId");
    }

    if (nextStatus && nextStatus !== "all") {
      params.set("status", nextStatus);
    } else {
      params.delete("status");
    }

    if (nextPage > 1) params.set("page", String(nextPage));
    else params.delete("page");

    router.push(`/admin/participants?${params.toString()}`);
  };

  const handleFilterSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    pushQuery({ page: 1 });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-navy-900">
            Peserta
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Pantau identitas peserta, filter berdasarkan jabatan atau status,
            export hasil sesuai filter, serta kelola verifikasi duplikat dan
            izin tes ulang.
          </p>
        </div>

        {tab === "list" ? (
          <div className="relative shrink-0" ref={exportMenuRef}>
            <Button
              type="button"
              onClick={() => setExportMenuOpen((prev) => !prev)}
              disabled={exportBusyFormat !== null}
              aria-expanded={exportMenuOpen}
              aria-haspopup="menu"
            >
              {exportBusyFormat ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Download className="h-4 w-4" />
              )}
              {exportBusyFormat === "excel"
                ? "Membuat Excel..."
                : exportBusyFormat === "pdf"
                  ? "Membuat PDF..."
                  : "Export Hasil Filter"}
              <ChevronDown className="h-3.5 w-3.5 opacity-80" />
            </Button>

            {exportMenuOpen ? (
              <div
                role="menu"
                className="animate-scale-in absolute right-0 z-30 mt-2 w-72 rounded-xl border border-border bg-white p-2 shadow-elevated"
              >
                <div className="mb-1.5 rounded-md bg-secondary/70 px-2.5 py-2">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-navy-800">
                    Cakupan Filter Aktif
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {activeFilterScopeLabel}
                  </p>
                </div>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => void handleFilteredExport("excel")}
                  className="flex w-full items-start gap-2.5 rounded-md px-2.5 py-2 text-left text-sm transition-colors hover:bg-secondary/70"
                >
                  <FileSpreadsheet className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                  <div>
                    <p className="font-medium text-navy-900">
                      Download Excel (.xlsx)
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Ekspor peserta sesuai filter jabatan &amp; status saat ini
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => void handleFilteredExport("pdf")}
                  className="mt-1 flex w-full items-start gap-2.5 rounded-md px-2.5 py-2 text-left text-sm transition-colors hover:bg-secondary/70"
                >
                  <FileText className="mt-0.5 h-4 w-4 shrink-0 text-navy-700" />
                  <div>
                    <p className="font-medium text-navy-900">
                      Download PDF (.pdf)
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Laporan rekap A4 sesuai filter aktif siap cetak
                    </p>
                  </div>
                </button>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>

      {exportFeedback ? (
        <div
          role={exportFeedback.type === "error" ? "alert" : "status"}
          className={
            exportFeedback.type === "error"
              ? "flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900"
              : "flex items-start gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-950"
          }
        >
          {exportFeedback.type === "error" ? (
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" />
          ) : (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
          )}
          <span>{exportFeedback.message}</span>
        </div>
      ) : null}

      {/* Internal Tabs inside Participants Menu */}
      <div className="flex flex-wrap gap-2 border-b border-border pb-3">
        <button
          type="button"
          onClick={() => {
            setTab("list");
            pushQuery({ tab: "list" });
          }}
          className={cn(
            "inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition-colors",
            tab === "list"
              ? "bg-primary text-primary-foreground shadow-subtle"
              : "bg-white text-foreground border border-border hover:bg-secondary",
          )}
        >
          <Users className="h-4 w-4" />
          Daftar Peserta &amp; Pengerjaan
        </button>

        <button
          type="button"
          onClick={() => {
            setTab("approvals");
            pushQuery({ tab: "approvals" });
          }}
          className={cn(
            "inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition-colors",
            tab === "approvals"
              ? "bg-primary text-primary-foreground shadow-subtle"
              : "bg-white text-foreground border border-border hover:bg-secondary",
          )}
        >
          <ShieldAlert className="h-4 w-4" />
          Verifikasi Duplikat &amp; Izin Tes Ulang
          {pendingApprovalsCount > 0 ? (
            <Badge
              variant={tab === "approvals" ? "secondary" : "warning"}
              className="ml-0.5 px-1.5 py-0 text-[11px]"
            >
              {pendingApprovalsCount}
            </Badge>
          ) : null}
        </button>
      </div>

      {tab === "approvals" ? (
        <ApprovalsPanel requests={approvals} />
      ) : (
        <div className="space-y-4">
          {/* Filter Bar */}
          <Card>
            <CardContent className="pt-5">
              <form
                onSubmit={handleFilterSubmit}
                className="grid gap-3 md:grid-cols-12"
              >
                <div className="relative md:col-span-4">
                  <Search
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                    aria-hidden="true"
                  />
                  <Input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Cari berdasarkan nama lengkap peserta..."
                    className="pl-9"
                  />
                </div>

                <select
                  aria-label="Filter jabatan peserta"
                  value={jobPosition}
                  onChange={(e) => {
                    setJobPosition(e.target.value);
                    pushQuery({ jobPosition: e.target.value, page: 1 });
                  }}
                  className="h-10 rounded-lg border border-input bg-white px-3 text-sm text-foreground shadow-subtle transition-colors hover:border-navy-300 focus-visible:border-navy-500 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-navy-500/12 md:col-span-3"
                >
                  <option value="all">Semua Jabatan</option>
                  <optgroup label="Kategori Jabatan">
                    <option value="Staff">Semua Staff</option>
                    <option value="Manager">Semua Manager</option>
                    <option value="Supervisor">Semua Supervisor</option>
                    <option value="Leader">Semua Leader</option>
                  </optgroup>
                  {specificJobPositions.length > 0 ? (
                    <optgroup label="Jabatan Spesifik di Data">
                      {specificJobPositions.map((pos) => (
                        <option key={pos} value={pos}>
                          {pos}
                        </option>
                      ))}
                    </optgroup>
                  ) : null}
                </select>

                <select
                  aria-label="Filter assessment"
                  value={assessmentId}
                  onChange={(e) => {
                    setAssessmentId(e.target.value);
                    pushQuery({ assessmentId: e.target.value, page: 1 });
                  }}
                  className="h-10 rounded-lg border border-input bg-white px-3 text-sm text-foreground shadow-subtle transition-colors hover:border-navy-300 focus-visible:border-navy-500 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-navy-500/12 md:col-span-2"
                >
                  <option value="all">Semua Assessment</option>
                  {data.assessmentsFilterOptions.map((ass) => (
                    <option key={ass.id} value={ass.id}>
                      {ass.title}
                    </option>
                  ))}
                </select>

                <div className="flex gap-2 md:col-span-3">
                  <select
                    aria-label="Filter status pengerjaan"
                    value={status}
                    onChange={(e) => {
                      setStatus(e.target.value);
                      pushQuery({ status: e.target.value, page: 1 });
                    }}
                    className="h-10 flex-1 rounded-lg border border-input bg-white px-3 text-sm text-foreground shadow-subtle transition-colors hover:border-navy-300 focus-visible:border-navy-500 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-navy-500/12"
                  >
                    <option value="all">Semua Status</option>
                    <option value="in_progress">Sedang mengerjakan</option>
                    <option value="submitted">Selesai</option>
                    <option value="time_expired">Waktu habis</option>
                    <option value="pending_verification">
                      Menunggu verifikasi
                    </option>
                  </select>
                  <Button type="submit" variant="outline">
                    Cari
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>

          {/* Participants Table */}
          <Card className="overflow-hidden">
            <CardHeader className="flex flex-col gap-1 border-b border-border/70 bg-gradient-to-r from-white to-secondary/40 pb-4 sm:flex-row sm:items-center sm:justify-between">
              <CardTitle className="flex items-center gap-2 text-base text-navy-900">
                <Users className="h-4 w-4 text-navy-700" />
                Data Pengerjaan Peserta
                <Badge
                  variant="secondary"
                  className="ml-0.5 border-navy-200/80 bg-navy-50 text-xs font-semibold tabular-nums text-navy-800"
                >
                  {data.totalCount} baris
                </Badge>
              </CardTitle>
              <p className="text-xs text-muted-foreground">
                Filter aktif: {activeFilterScopeLabel}
              </p>
            </CardHeader>
            <CardContent className="p-0">
              {data.items.length === 0 ? (
                <div className="p-6">
                  <EmptyState
                    title="Belum ada data peserta"
                    description="Belum ada peserta yang tercatat di database Supabase atau sesuai kriteria pencarian Anda."
                  />
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow className="hover:bg-transparent">
                      <TableHead>Peserta</TableHead>
                      <TableHead>Jabatan</TableHead>
                      <TableHead>Assessment &amp; Tanggal</TableHead>
                      <TableHead>Progres</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Waktu Pengerjaan</TableHead>
                      <TableHead className="text-right">Aksi</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.items.map((row) => {
                      const pct =
                        row.totalQuestions > 0
                          ? Math.min(
                              100,
                              Math.round(
                                (row.answeredCount / row.totalQuestions) * 100,
                              ),
                            )
                          : 0;
                      const isDone =
                        row.totalQuestions > 0 &&
                        row.answeredCount >= row.totalQuestions;

                      return (
                        <TableRow key={row.rowKey} className="group">
                          <TableCell>
                            <div className="flex items-center gap-3">
                              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-navy-200/80 bg-gradient-to-br from-navy-50 to-navy-100/80 text-xs font-bold text-navy-800 shadow-subtle">
                                {getInitials(row.fullName)}
                              </div>
                              <div className="min-w-0">
                                <Link
                                  href={`/admin/participants/${row.participantId}`}
                                  className="block truncate font-semibold text-navy-900 transition-colors hover:text-primary hover:underline"
                                >
                                  {row.fullName}
                                </Link>
                                <p className="mt-0.5 text-xs text-muted-foreground">
                                  <span className="tabular-nums">
                                    {row.age} thn
                                  </span>{" "}
                                  • {row.gender}
                                </p>
                              </div>
                            </div>
                          </TableCell>

                          <TableCell>
                            <span className="inline-flex items-center rounded-full border border-navy-100 bg-navy-50/75 px-2.5 py-1 text-xs font-medium text-navy-800 whitespace-nowrap">
                              {row.jobPosition}
                            </span>
                          </TableCell>

                          <TableCell>
                            <div className="space-y-0.5">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-medium text-navy-900 whitespace-nowrap">
                                  {row.assessmentTitle}
                                </span>
                                {row.attemptNumber && row.attemptNumber > 1 ? (
                                  <Badge
                                    variant="outline"
                                    className="px-1.5 py-0 text-[10px]"
                                  >
                                    Retake #{row.attemptNumber}
                                  </Badge>
                                ) : null}
                              </div>
                              <p className="text-xs tabular-nums text-muted-foreground">
                                Tanggal tes: {row.testDate}
                              </p>
                            </div>
                          </TableCell>

                          <TableCell>
                            {row.totalQuestions > 0 ? (
                              <div className="w-28 space-y-1.5">
                                <div className="flex items-center justify-between text-xs tabular-nums">
                                  <span className="font-semibold text-navy-900">
                                    {row.answeredCount}/{row.totalQuestions}
                                  </span>
                                  <span className="text-[11px] text-muted-foreground">
                                    {pct}%
                                  </span>
                                </div>
                                <div className="h-1.5 w-full overflow-hidden rounded-full bg-navy-100/80">
                                  <div
                                    className={cn(
                                      "h-full rounded-full transition-all duration-300",
                                      isDone
                                        ? "bg-emerald-500"
                                        : "bg-navy-700",
                                    )}
                                    style={{ width: `${pct}%` }}
                                  />
                                </div>
                              </div>
                            ) : (
                              <span className="text-xs text-muted-foreground">
                                —
                              </span>
                            )}
                          </TableCell>

                          <TableCell className="whitespace-nowrap">
                            {statusBadge(row.status)}
                          </TableCell>

                          <TableCell className="whitespace-nowrap text-xs">
                            <div className="space-y-0.5 tabular-nums">
                              <p className="text-muted-foreground">
                                <span className="font-medium text-foreground/75">
                                  Mulai:
                                </span>{" "}
                                {formatWib(row.startedAt)}
                              </p>
                              <p className="text-muted-foreground">
                                <span className="font-medium text-foreground/75">
                                  Selesai:
                                </span>{" "}
                                {formatWib(row.completedAt)}
                              </p>
                            </div>
                          </TableCell>

                          <TableCell className="text-right">
                            <Button
                              asChild
                              variant="outline"
                              size="sm"
                              className="whitespace-nowrap"
                            >
                              <Link
                                href={`/admin/participants/${row.participantId}`}
                              >
                                <Eye className="h-3.5 w-3.5" />
                                Detail
                              </Link>
                            </Button>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>

          {/* Pagination */}
          {data.totalCount > data.pageSize ? (
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>
                Halaman {data.page} dari {totalPages} ({data.totalCount} total
                baris)
              </span>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={data.page <= 1}
                  onClick={() => pushQuery({ page: data.page - 1 })}
                >
                  <ChevronLeft className="h-4 w-4" />
                  Sebelumnya
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={data.page >= totalPages}
                  onClick={() => pushQuery({ page: data.page + 1 })}
                >
                  Selanjutnya
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}
