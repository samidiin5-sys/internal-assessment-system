"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ChevronLeft,
  ChevronRight,
  Eye,
  Search,
  ShieldAlert,
  Users,
} from "lucide-react";
import { ApprovalsPanel } from "@/components/admin/approvals-panel";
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

interface ParticipantsManagerProps {
  data: ParticipantListResult;
  approvals: ApprovalRequestListItem[];
  initialTab: "list" | "approvals";
  initialFilters: {
    search: string;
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
  const [assessmentId, setAssessmentId] = React.useState(
    initialFilters.assessmentId,
  );
  const [status, setStatus] = React.useState(initialFilters.status);

  const pendingApprovalsCount = approvals.filter(
    (a) => a.status === "pending",
  ).length;

  const totalPages = Math.max(1, Math.ceil(data.totalCount / data.pageSize));

  const pushQuery = (overrides?: {
    tab?: "list" | "approvals";
    search?: string;
    assessmentId?: string;
    status?: string;
    page?: number;
  }) => {
    const params = new URLSearchParams(searchParams.toString());
    const nextTab = overrides?.tab ?? tab;
    const nextSearch = overrides?.search ?? search;
    const nextAssessment = overrides?.assessmentId ?? assessmentId;
    const nextStatus = overrides?.status ?? status;
    const nextPage = overrides?.page ?? 1;

    params.set("tab", nextTab);
    if (nextSearch.trim()) params.set("search", nextSearch.trim());
    else params.delete("search");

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
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-navy-900">
          Peserta
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Pantau identitas peserta, progres pengerjaan per assessment &amp;
          attempt, tinjau jawaban mentah, serta kelola verifikasi duplikat dan
          izin tes ulang.
        </p>
      </div>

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
                className="grid gap-3 md:grid-cols-4"
              >
                <div className="relative md:col-span-2">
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
                  aria-label="Filter assessment"
                  value={assessmentId}
                  onChange={(e) => {
                    setAssessmentId(e.target.value);
                    pushQuery({ assessmentId: e.target.value, page: 1 });
                  }}
                  className="h-10 rounded-md border border-input bg-white px-3 text-sm text-foreground"
                >
                  <option value="all">Semua Assessment</option>
                  {data.assessmentsFilterOptions.map((ass) => (
                    <option key={ass.id} value={ass.id}>
                      {ass.title}
                    </option>
                  ))}
                </select>

                <div className="flex gap-2">
                  <select
                    aria-label="Filter status pengerjaan"
                    value={status}
                    onChange={(e) => {
                      setStatus(e.target.value);
                      pushQuery({ status: e.target.value, page: 1 });
                    }}
                    className="h-10 flex-1 rounded-md border border-input bg-white px-3 text-sm text-foreground"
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
          <Card>
            <CardHeader className="border-b border-border/70 pb-4">
              <CardTitle className="text-base text-navy-900">
                Data Pengerjaan Peserta ({data.totalCount} baris)
              </CardTitle>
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
                    <TableRow>
                      <TableHead>Nama Lengkap</TableHead>
                      <TableHead>Usia</TableHead>
                      <TableHead>Jenis Kelamin</TableHead>
                      <TableHead>Jabatan</TableHead>
                      <TableHead>Tanggal Tes</TableHead>
                      <TableHead>Assessment</TableHead>
                      <TableHead>Progres</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Mulai</TableHead>
                      <TableHead>Selesai</TableHead>
                      <TableHead className="text-right">Detail</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.items.map((row) => (
                      <TableRow key={row.rowKey}>
                        <TableCell className="font-semibold text-navy-900 whitespace-nowrap">
                          {row.fullName}
                        </TableCell>
                        <TableCell className="tabular-nums">
                          {row.age}
                        </TableCell>
                        <TableCell className="whitespace-nowrap">
                          {row.gender}
                        </TableCell>
                        <TableCell className="whitespace-nowrap">
                          {row.jobPosition}
                        </TableCell>
                        <TableCell className="whitespace-nowrap tabular-nums text-xs">
                          {row.testDate}
                        </TableCell>
                        <TableCell className="whitespace-nowrap">
                          <span className="font-medium">
                            {row.assessmentTitle}
                          </span>
                          {row.attemptNumber && row.attemptNumber > 1 ? (
                            <Badge
                              variant="outline"
                              className="ml-1.5 text-[10px]"
                            >
                              Retake #{row.attemptNumber}
                            </Badge>
                          ) : null}
                        </TableCell>
                        <TableCell className="whitespace-nowrap tabular-nums text-xs">
                          {row.totalQuestions > 0
                            ? `${row.answeredCount} / ${row.totalQuestions}`
                            : "—"}
                        </TableCell>
                        <TableCell className="whitespace-nowrap">
                          {statusBadge(row.status)}
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                          {formatWib(row.startedAt)}
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                          {formatWib(row.completedAt)}
                        </TableCell>
                        <TableCell className="text-right">
                          <Button asChild variant="outline" size="sm">
                            <Link href={`/admin/participants/${row.participantId}`}>
                              <Eye className="h-3.5 w-3.5" />
                              Detail
                            </Link>
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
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
