"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  Download,
  FileSpreadsheet,
  FileText,
  Filter,
  Loader2,
  SlidersHorizontal,
} from "lucide-react";
import { triggerReportDownload } from "@/components/admin/report-export-helper";
import { EmptyState } from "@/components/shared/state-feedback";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { ReportsFoundationData } from "@/lib/services/admin-reports";
import {
  DEFAULT_REPORT_COLUMNS,
  REPORT_COLUMN_KEYS,
  REPORT_COLUMN_LABELS,
  type ReportColumnKey,
  type ReportExportRequest,
} from "@/lib/validators/reports";

const COMMON_JOB_CATEGORIES = ["Staff", "Manager", "Supervisor", "Leader"] as const;

interface ReportsFoundationViewProps {
  data: ReportsFoundationData;
  initialFilters: {
    assessmentId: string;
    jobPosition: string;
    status: string;
    startDate: string;
    endDate: string;
  };
}

type ExportStatusOption = ReportExportRequest["status"];

const VALID_STATUS_SET = new Set<string>([
  "all",
  "submitted",
  "time_expired",
  "in_progress",
  "pending_verification",
  "not_started",
]);

function normalizeStatusFilter(raw: string): ExportStatusOption {
  return (VALID_STATUS_SET.has(raw) ? raw : "all") as ExportStatusOption;
}

export function ReportsFoundationView({
  data,
  initialFilters,
}: ReportsFoundationViewProps) {
  const router = useRouter();
  const [assessmentId, setAssessmentId] = React.useState(
    initialFilters.assessmentId,
  );
  const [jobPosition, setJobPosition] = React.useState(
    initialFilters.jobPosition,
  );
  const [status, setStatus] = React.useState(initialFilters.status);
  const [startDate, setStartDate] = React.useState(initialFilters.startDate);
  const [endDate, setEndDate] = React.useState(initialFilters.endDate);

  const specificJobPositions = React.useMemo(() => {
    const commonLower = new Set(
      COMMON_JOB_CATEGORIES.map((c) => c.toLowerCase()),
    );
    return data.jobPositions.filter(
      (pos) => !commonLower.has(pos.toLowerCase()),
    );
  }, [data.jobPositions]);

  // Quick export dropdown state
  const [quickMenuOpen, setQuickMenuOpen] = React.useState(false);
  const quickMenuRef = React.useRef<HTMLDivElement | null>(null);
  const [quickBusyFormat, setQuickBusyFormat] = React.useState<
    "excel" | "pdf" | null
  >(null);

  // Feedback state
  const [feedback, setFeedback] = React.useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  // Custom export modal state
  const [customModalOpen, setCustomModalOpen] = React.useState(false);
  const [customFormat, setCustomFormat] = React.useState<"excel" | "pdf">(
    "excel",
  );
  const [customAssessmentId, setCustomAssessmentId] = React.useState(
    initialFilters.assessmentId,
  );
  const [customJobPosition, setCustomJobPosition] = React.useState(
    initialFilters.jobPosition,
  );
  const [customParticipantId, setCustomParticipantId] = React.useState("all");
  const [customStatus, setCustomStatus] = React.useState<ExportStatusOption>(
    normalizeStatusFilter(initialFilters.status),
  );
  const [customStartDate, setCustomStartDate] = React.useState(
    initialFilters.startDate,
  );
  const [customEndDate, setCustomEndDate] = React.useState(
    initialFilters.endDate,
  );
  const [customDetailLevel, setCustomDetailLevel] = React.useState<
    "summary" | "detailed"
  >("detailed");
  const [customIncludeRetakes, setCustomIncludeRetakes] = React.useState(false);
  const [customColumns, setCustomColumns] = React.useState<ReportColumnKey[]>([
    ...DEFAULT_REPORT_COLUMNS,
  ]);
  const [customBusy, setCustomBusy] = React.useState(false);
  const [customError, setCustomError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!quickMenuOpen) return;
    const handleOutsideClick = (event: MouseEvent) => {
      if (
        quickMenuRef.current &&
        !quickMenuRef.current.contains(event.target as Node)
      ) {
        setQuickMenuOpen(false);
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setQuickMenuOpen(false);
    };
    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [quickMenuOpen]);

  const activeScopeLabel = React.useMemo(() => {
    const parts: string[] = [];
    if (initialFilters.assessmentId && initialFilters.assessmentId !== "all") {
      const found = data.assessments.find(
        (a) => a.id === initialFilters.assessmentId,
      );
      parts.push(found ? found.title : "Assessment Dipilih");
    } else {
      parts.push("Semua Assessment");
    }

    if (initialFilters.jobPosition && initialFilters.jobPosition !== "all") {
      parts.push(`Jabatan: ${initialFilters.jobPosition}`);
    } else {
      parts.push("Semua Jabatan");
    }

    if (initialFilters.status && initialFilters.status !== "all") {
      const statusMap: Record<string, string> = {
        submitted: "Selesai",
        time_expired: "Waktu Habis",
        in_progress: "Sedang Mengerjakan",
        pending_verification: "Menunggu Verifikasi",
        not_started: "Belum Mulai",
      };
      parts.push(statusMap[initialFilters.status] ?? initialFilters.status);
    } else {
      parts.push("Semua Status");
    }

    if (initialFilters.startDate || initialFilters.endDate) {
      parts.push(
        `${initialFilters.startDate || "Awal"} s.d. ${initialFilters.endDate || "Sekarang"}`,
      );
    } else {
      parts.push("Semua Tanggal");
    }

    return parts.join(" • ");
  }, [initialFilters, data.assessments]);

  const handleApplyFilters = (event: React.FormEvent) => {
    event.preventDefault();
    const params = new URLSearchParams();
    if (assessmentId && assessmentId !== "all") {
      params.set("assessmentId", assessmentId);
    }
    if (jobPosition && jobPosition !== "all") {
      params.set("jobPosition", jobPosition);
    }
    if (status && status !== "all") params.set("status", status);
    if (startDate) params.set("startDate", startDate);
    if (endDate) params.set("endDate", endDate);
    const qs = params.toString();
    router.push(qs ? `/admin/reports?${qs}` : "/admin/reports");
  };

  const handleQuickExport = async (format: "excel" | "pdf") => {
    setQuickMenuOpen(false);
    setFeedback(null);
    setQuickBusyFormat(format);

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
      search: "",
      status: normalizeStatusFilter(initialFilters.status),
      startDate: initialFilters.startDate,
      endDate: initialFilters.endDate,
      detailLevel: format === "excel" ? "detailed" : "summary",
      includeRetakeHistory: false,
      columns: DEFAULT_REPORT_COLUMNS,
    });

    setQuickBusyFormat(null);

    if (!result.ok) {
      setFeedback({
        type: "error",
        message: result.error ?? "Gagal mengunduh laporan.",
      });
      return;
    }

    setFeedback({
      type: "success",
      message: `Laporan ${format === "excel" ? "Excel" : "PDF"} berhasil diunduh (${result.filename}).`,
    });
  };

  const openCustomModal = () => {
    setCustomError(null);
    setCustomAssessmentId(initialFilters.assessmentId || "all");
    setCustomJobPosition(initialFilters.jobPosition || "all");
    setCustomParticipantId("all");
    setCustomStatus(normalizeStatusFilter(initialFilters.status));
    setCustomStartDate(initialFilters.startDate);
    setCustomEndDate(initialFilters.endDate);
    setCustomModalOpen(true);
  };

  const toggleColumn = (col: ReportColumnKey) => {
    setCustomColumns((prev) => {
      if (prev.includes(col)) {
        if (prev.length === 1) return prev; // Keep at least 1 column
        return prev.filter((item) => item !== col);
      }
      return REPORT_COLUMN_KEYS.filter(
        (key) => key === col || prev.includes(key),
      );
    });
  };

  const handleCustomExport = async (event: React.FormEvent) => {
    event.preventDefault();
    setCustomError(null);
    setFeedback(null);

    if (customStartDate && customEndDate && customStartDate > customEndDate) {
      setCustomError("Tanggal akhir tidak boleh lebih awal dari tanggal mulai.");
      return;
    }

    if (customColumns.length === 0) {
      setCustomError("Pilih minimal satu kolom data untuk disertakan.");
      return;
    }

    setCustomBusy(true);
    const scope = customParticipantId !== "all" ? "individual" : "recap";

    const result = await triggerReportDownload({
      format: customFormat,
      mode: "custom",
      scope,
      assessmentId: customAssessmentId || "all",
      participantId: customParticipantId || "all",
      jobPosition: customJobPosition || "all",
      search: "",
      status: customStatus,
      startDate: customStartDate,
      endDate: customEndDate,
      detailLevel: customDetailLevel,
      includeRetakeHistory: customIncludeRetakes,
      columns: customColumns,
    });

    setCustomBusy(false);

    if (!result.ok) {
      setCustomError(result.error ?? "Gagal membuat file laporan kustom.");
      return;
    }

    setCustomModalOpen(false);
    setFeedback({
      type: "success",
      message: `Laporan kustom ${customFormat === "excel" ? "Excel" : "PDF"} berhasil diunduh (${result.filename}).`,
    });
  };

  return (
    <div className="space-y-6">
      {/* Header & Export Actions */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-navy-900">
            Laporan
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Rekap hasil assessment dari database Supabase dan unduh laporan
            resmi dalam format Excel (.xlsx) atau PDF (.pdf).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={openCustomModal}
            disabled={quickBusyFormat !== null}
          >
            <SlidersHorizontal className="h-4 w-4" />
            Export Kustom
          </Button>

          {/* Export Cepat Dropdown */}
          <div className="relative" ref={quickMenuRef}>
            <Button
              type="button"
              onClick={() => setQuickMenuOpen((prev) => !prev)}
              disabled={quickBusyFormat !== null}
              aria-expanded={quickMenuOpen}
              aria-haspopup="menu"
            >
              {quickBusyFormat ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Download className="h-4 w-4" />
              )}
              {quickBusyFormat === "excel"
                ? "Membuat Excel..."
                : quickBusyFormat === "pdf"
                  ? "Membuat PDF..."
                  : "Export Cepat"}
              <ChevronDown className="h-3.5 w-3.5 opacity-80" />
            </Button>

            {quickMenuOpen ? (
              <div
                role="menu"
                className="absolute right-0 z-30 mt-2 w-72 rounded-lg border border-border bg-white p-2 shadow-elevated"
              >
                <div className="mb-1.5 rounded-md bg-secondary/70 px-2.5 py-2">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-navy-800">
                    Cakupan Data Aktif
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {activeScopeLabel}
                  </p>
                </div>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => void handleQuickExport("excel")}
                  className="flex w-full items-start gap-2.5 rounded-md px-2.5 py-2 text-left text-sm transition-colors hover:bg-secondary/70"
                >
                  <FileSpreadsheet className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                  <div>
                    <p className="font-medium text-navy-900">
                      Download Excel (.xlsx)
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Ringkasan, Daftar Peserta, Jawaban DISC &amp; Assessment
                      Lain
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => void handleQuickExport("pdf")}
                  className="mt-1 flex w-full items-start gap-2.5 rounded-md px-2.5 py-2 text-left text-sm transition-colors hover:bg-secondary/70"
                >
                  <FileText className="mt-0.5 h-4 w-4 shrink-0 text-navy-700" />
                  <div>
                    <p className="font-medium text-navy-900">
                      Download PDF (.pdf)
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Laporan Rekap A4 Landscape siap cetak &amp; evaluasi
                    </p>
                  </div>
                </button>
              </div>
            ) : null}
          </div>
        </div>
      </div>

      {/* Export Feedback Alert */}
      {feedback ? (
        <div
          role={feedback.type === "error" ? "alert" : "status"}
          className={
            feedback.type === "error"
              ? "flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900"
              : "flex items-start gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-950"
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

      {/* Summary Cards (Unique Participants separated from Attempt Counts) */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="p-5">
            <p className="text-xs font-medium text-muted-foreground">
              Peserta Unik (Filter Aktif)
            </p>
            <p className="mt-2 text-2xl font-semibold tabular-nums text-navy-900">
              {data.summary.uniqueParticipants}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5">
            <p className="text-xs font-medium text-muted-foreground">
              Total Pengerjaan (Attempt)
            </p>
            <p className="mt-2 text-2xl font-semibold tabular-nums text-navy-900">
              {data.summary.totalAttempts}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5">
            <p className="text-xs font-medium text-muted-foreground">
              Selesai (Normal)
            </p>
            <p className="mt-2 text-2xl font-semibold tabular-nums text-emerald-700">
              {data.summary.submittedCount}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5">
            <p className="text-xs font-medium text-muted-foreground">
              Waktu Habis
            </p>
            <p className="mt-2 text-2xl font-semibold tabular-nums text-red-700">
              {data.summary.timeExpiredCount}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="pt-5">
          <form
            onSubmit={handleApplyFilters}
            className="grid gap-3 md:grid-cols-6"
          >
            <div className="space-y-1">
              <Label htmlFor="rep-ass" className="text-xs">
                Assessment
              </Label>
              <select
                id="rep-ass"
                value={assessmentId}
                onChange={(e) => setAssessmentId(e.target.value)}
                className="h-10 w-full rounded-md border border-input bg-white px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <option value="all">Semua Assessment</option>
                {data.assessments.map((ass) => (
                  <option key={ass.id} value={ass.id}>
                    {ass.title}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <Label htmlFor="rep-job" className="text-xs">
                Jabatan
              </Label>
              <select
                id="rep-job"
                value={jobPosition}
                onChange={(e) => setJobPosition(e.target.value)}
                className="h-10 w-full rounded-md border border-input bg-white px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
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
            </div>

            <div className="space-y-1">
              <Label htmlFor="rep-status" className="text-xs">
                Status Pengerjaan
              </Label>
              <select
                id="rep-status"
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className="h-10 w-full rounded-md border border-input bg-white px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <option value="all">Semua Status</option>
                <option value="submitted">Selesai</option>
                <option value="time_expired">Waktu habis</option>
                <option value="in_progress">Sedang mengerjakan</option>
                <option value="pending_verification">Menunggu verifikasi</option>
              </select>
            </div>

            <div className="space-y-1">
              <Label htmlFor="rep-start" className="text-xs">
                Tanggal Mulai
              </Label>
              <Input
                id="rep-start"
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor="rep-end" className="text-xs">
                Tanggal Akhir
              </Label>
              <Input
                id="rep-end"
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
              />
            </div>

            <div className="flex items-end">
              <Button type="submit" variant="outline" className="w-full">
                <Filter className="h-4 w-4" />
                Terapkan Filter
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Recap Table */}
      <Card className="overflow-hidden">
        <CardHeader className="border-b border-border/70 bg-gradient-to-r from-white to-secondary/40 pb-4">
          <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
            <CardTitle className="flex items-center gap-2 text-base text-navy-900">
              <FileSpreadsheet className="h-4 w-4 text-navy-700" />
              Rekap Jawaban Assessment
              <Badge
                variant="secondary"
                className="ml-0.5 border-navy-200/80 bg-navy-50 text-xs font-semibold tabular-nums text-navy-800"
              >
                {data.items.length} baris
              </Badge>
            </CardTitle>
            <p className="text-xs text-muted-foreground">
              Cakupan aktif: {activeScopeLabel}
            </p>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {data.items.length === 0 ? (
            <div className="p-6">
              <EmptyState
                title="Belum ada data laporan"
                description="Data rekap akan muncul secara otomatis setelah peserta mulai mengerjakan dan mengirimkan assessment."
              />
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>Peserta</TableHead>
                  <TableHead>Jabatan</TableHead>
                  <TableHead>Assessment &amp; Tanggal</TableHead>
                  <TableHead>Jawaban Terisi</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Inspeksi</TableHead>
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
                  const initials = row.fullName
                    .trim()
                    .split(/\s+/)
                    .filter(Boolean)
                    .map((p) => p[0])
                    .slice(0, 2)
                    .join("")
                    .toUpperCase();

                  return (
                    <TableRow key={row.rowKey}>
                      <TableCell>
                        <div className="flex items-center gap-3">
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-navy-200/80 bg-gradient-to-br from-navy-50 to-navy-100/80 text-[11px] font-bold text-navy-800 shadow-subtle">
                            {initials || "?"}
                          </div>
                          <Link
                            href={`/admin/participants/${row.participantId}`}
                            className="font-semibold text-navy-900 transition-colors hover:text-primary hover:underline"
                          >
                            {row.fullName}
                          </Link>
                        </div>
                      </TableCell>
                      <TableCell>
                        <span className="inline-flex items-center rounded-full border border-navy-100 bg-navy-50/75 px-2.5 py-1 text-xs font-medium text-navy-800 whitespace-nowrap">
                          {row.jobPosition}
                        </span>
                      </TableCell>
                      <TableCell>
                        <p className="text-sm font-medium text-navy-900">
                          {row.assessmentTitle}
                        </p>
                        <p className="mt-0.5 text-xs tabular-nums text-muted-foreground">
                          Tanggal tes: {row.testDate}
                        </p>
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
                                className={`h-full rounded-full ${isDone ? "bg-emerald-500" : "bg-navy-700"
                                  }`}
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
                        <Badge
                          variant={
                            row.status === "submitted"
                              ? "success"
                              : row.status === "time_expired"
                                ? "destructive"
                                : row.status === "pending_verification"
                                  ? "warning"
                                  : "secondary"
                          }
                        >
                          {row.status === "submitted"
                            ? "Selesai"
                            : row.status === "time_expired"
                              ? "Waktu habis"
                              : row.status === "pending_verification"
                                ? "Menunggu verifikasi"
                                : row.status === "in_progress"
                                  ? "Sedang mengerjakan"
                                  : "Belum mulai"}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          asChild
                          variant="outline"
                          size="sm"
                          className="whitespace-nowrap"
                        >
                          <Link href={`/admin/participants/${row.participantId}`}>
                            Detail &amp; Unduh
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

      {/* Export Kustom Modal */}
      <Dialog
        open={customModalOpen}
        onOpenChange={setCustomModalOpen}
        title="Export Laporan Kustom"
        description="Konfigurasikan format file, cakupan filter, tingkat detail, dan kolom data yang ingin disertakan."
        maxWidthClassName="max-w-2xl"
      >
        <form onSubmit={handleCustomExport} className="space-y-4">
          {/* Format File */}
          <div className="space-y-1.5">
            <Label className="text-xs font-semibold uppercase tracking-wide text-navy-800">
              Format File
            </Label>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setCustomFormat("excel")}
                className={`flex items-center gap-2.5 rounded-lg border px-3.5 py-2.5 text-left transition-colors ${customFormat === "excel"
                    ? "border-primary bg-navy-50 text-navy-900 shadow-subtle"
                    : "border-input bg-white text-foreground hover:bg-secondary/50"
                  }`}
              >
                <FileSpreadsheet className="h-4 w-4 shrink-0 text-emerald-700" />
                <div>
                  <p className="text-sm font-semibold">Microsoft Excel (.xlsx)</p>
                  <p className="text-[11px] text-muted-foreground">
                    Multi-sheet siap olah HRD
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setCustomFormat("pdf")}
                className={`flex items-center gap-2.5 rounded-lg border px-3.5 py-2.5 text-left transition-colors ${customFormat === "pdf"
                    ? "border-primary bg-navy-50 text-navy-900 shadow-subtle"
                    : "border-input bg-white text-foreground hover:bg-secondary/50"
                  }`}
              >
                <FileText className="h-4 w-4 shrink-0 text-navy-700" />
                <div>
                  <p className="text-sm font-semibold">PDF (.pdf)</p>
                  <p className="text-[11px] text-muted-foreground">
                    Dokumen resmi A4 siap cetak
                  </p>
                </div>
              </button>
            </div>
          </div>

          {/* Assessment, Jabatan & Peserta */}
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1">
              <Label htmlFor="cex-ass" className="text-xs">
                Jenis Assessment
              </Label>
              <select
                id="cex-ass"
                value={customAssessmentId}
                onChange={(e) => setCustomAssessmentId(e.target.value)}
                className="h-10 w-full rounded-md border border-input bg-white px-3 text-sm"
              >
                <option value="all">Semua Assessment</option>
                {data.assessments.map((ass) => (
                  <option key={ass.id} value={ass.id}>
                    {ass.title}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <Label htmlFor="cex-job" className="text-xs">
                Filter Jabatan
              </Label>
              <select
                id="cex-job"
                value={customJobPosition}
                onChange={(e) => setCustomJobPosition(e.target.value)}
                className="h-10 w-full rounded-md border border-input bg-white px-3 text-sm"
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
            </div>

            <div className="space-y-1">
              <Label htmlFor="cex-participant" className="text-xs">
                Peserta
              </Label>
              <select
                id="cex-participant"
                value={customParticipantId}
                onChange={(e) => setCustomParticipantId(e.target.value)}
                className="h-10 w-full rounded-md border border-input bg-white px-3 text-sm"
              >
                <option value="all">Semua Peserta</option>
                {data.participants.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.fullName} — {p.jobPosition} ({p.testDate})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Status & Rentang Tanggal */}
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1">
              <Label htmlFor="cex-status" className="text-xs">
                Status Pengerjaan
              </Label>
              <select
                id="cex-status"
                value={customStatus}
                onChange={(e) =>
                  setCustomStatus(e.target.value as ExportStatusOption)
                }
                className="h-10 w-full rounded-md border border-input bg-white px-3 text-sm"
              >
                <option value="all">Semua Status</option>
                <option value="submitted">Selesai</option>
                <option value="time_expired">Waktu habis</option>
                <option value="in_progress">Sedang mengerjakan</option>
                <option value="pending_verification">Menunggu verifikasi</option>
                <option value="not_started">Belum mulai</option>
              </select>
            </div>

            <div className="space-y-1">
              <Label htmlFor="cex-start" className="text-xs">
                Tanggal Tes Mulai
              </Label>
              <Input
                id="cex-start"
                type="date"
                value={customStartDate}
                onChange={(e) => setCustomStartDate(e.target.value)}
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor="cex-end" className="text-xs">
                Tanggal Tes Akhir
              </Label>
              <Input
                id="cex-end"
                type="date"
                value={customEndDate}
                onChange={(e) => setCustomEndDate(e.target.value)}
              />
            </div>
          </div>

          {/* Tingkat Detail & Cakupan Retake */}
          <div className="grid gap-3 rounded-lg border border-border bg-secondary/40 p-3.5 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="cex-detail" className="text-xs">
                Jenis Isi Laporan
              </Label>
              <select
                id="cex-detail"
                value={customDetailLevel}
                onChange={(e) =>
                  setCustomDetailLevel(
                    e.target.value as "summary" | "detailed",
                  )
                }
                className="h-9 w-full rounded-md border border-input bg-white px-3 text-sm"
              >
                <option value="detailed">
                  Ringkasan + Jawaban Lengkap (termasuk DISC P/K)
                </option>
                <option value="summary">Ringkasan &amp; Rekap Peserta Saja</option>
              </select>
            </div>

            <div className="flex items-end pb-1">
              <label className="inline-flex cursor-pointer items-start gap-2 text-xs text-foreground">
                <input
                  type="checkbox"
                  checked={customIncludeRetakes}
                  onChange={(e) => setCustomIncludeRetakes(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-input accent-primary"
                />
                <span>
                  <strong className="font-medium text-navy-900">
                    Laporan Historis (Sertakan Semua Retake)
                  </strong>
                  <span className="block text-[11px] text-muted-foreground">
                    Jika tidak dicentang, hanya attempt utama yang valid yang
                    disertakan.
                  </span>
                </span>
              </label>
            </div>
          </div>

          {/* Pilihan Kolom (untuk Daftar Peserta) */}
          <div className="space-y-2 rounded-lg border border-border bg-white p-3.5">
            <div className="flex items-center justify-between">
              <Label className="text-xs font-semibold text-navy-900">
                Kolom Data Daftar Peserta ({customColumns.length}/
                {REPORT_COLUMN_KEYS.length})
              </Label>
              <button
                type="button"
                onClick={() => setCustomColumns([...DEFAULT_REPORT_COLUMNS])}
                className="text-xs font-medium text-navy-700 hover:underline"
              >
                Pilih Semua
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {REPORT_COLUMN_KEYS.map((colKey) => {
                const checked = customColumns.includes(colKey);
                return (
                  <label
                    key={colKey}
                    className="inline-flex cursor-pointer items-center gap-2 rounded border border-border/70 bg-secondary/30 px-2.5 py-1.5 text-xs text-foreground hover:bg-secondary/60"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleColumn(colKey)}
                      className="h-3.5 w-3.5 rounded border-input accent-primary"
                    />
                    <span className="truncate">
                      {REPORT_COLUMN_LABELS[colKey]}
                    </span>
                  </label>
                );
              })}
            </div>
          </div>

          {customError ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-900"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" />
              <span>{customError}</span>
            </div>
          ) : null}

          <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="outline"
              onClick={() => setCustomModalOpen(false)}
              disabled={customBusy}
            >
              Batal
            </Button>
            <Button type="submit" disabled={customBusy}>
              {customBusy ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Membuat Laporan...
                </>
              ) : (
                <>
                  <Download className="h-4 w-4" />
                  Download Laporan
                </>
              )}
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
