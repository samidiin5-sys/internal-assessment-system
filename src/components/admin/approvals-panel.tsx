"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  Info,
  RefreshCw,
  ShieldAlert,
  XCircle,
} from "lucide-react";
import { EmptyState } from "@/components/shared/state-feedback";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import type { ApprovalRequestListItem } from "@/lib/services/admin-participants";

interface ApprovalsPanelProps {
  requests: ApprovalRequestListItem[];
}

function formatDateTimeWib(iso: string | null): string {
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

export function ApprovalsPanel({ requests }: ApprovalsPanelProps) {
  const router = useRouter();
  const [typeFilter, setTypeFilter] = React.useState<
    "all" | "possible_duplicate" | "retake"
  >("all");
  const [statusFilter, setStatusFilter] = React.useState<
    "all" | "pending" | "approved" | "rejected"
  >("all");

  const [selected, setSelected] =
    React.useState<ApprovalRequestListItem | null>(null);
  const [reason, setReason] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const filtered = requests.filter((req) => {
    if (typeFilter !== "all" && req.requestType !== typeFilter) return false;
    if (statusFilter !== "all" && req.status !== statusFilter) return false;
    return true;
  });

  const openDetail = (item: ApprovalRequestListItem) => {
    setSelected(item);
    setReason(item.status === "pending" ? "" : item.reason);
    setError(null);
  };

  const handleDecision = async (decision: "approved" | "rejected") => {
    if (!selected) return;
    setError(null);
    setSubmitting(true);

    try {
      const res = await fetch(`/api/admin/approvals/${selected.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          decision,
          reason,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Gagal menyimpan keputusan.");
        return;
      }

      setSelected(null);
      router.refresh();
    } catch {
      setError("Gangguan jaringan saat menyimpan keputusan.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-start gap-2.5 rounded-lg border border-navy-200/80 bg-navy-50/60 p-3.5 text-xs leading-relaxed text-navy-900">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-navy-700" />
        <span>
          Deteksi duplikat bersifat heuristik dan tidak membuktikan kesamaan
          identitas hanya dari nama. Sistem tidak pernah menghapus data peserta
          secara otomatis. Persetujuan tes ulang (retake) membuat attempt baru
          yang terpisah sambil mempertahankan hasil asli tetap immutable.
        </span>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <select
          aria-label="Filter jenis permintaan"
          value={typeFilter}
          onChange={(e) =>
            setTypeFilter(
              e.target.value as "all" | "possible_duplicate" | "retake",
            )
          }
          className="h-9 rounded-md border border-input bg-white px-3 text-xs font-medium text-foreground"
        >
          <option value="all">Semua Jenis Permintaan</option>
          <option value="possible_duplicate">Verifikasi Duplikat</option>
          <option value="retake">Izin Tes Ulang (Retake)</option>
        </select>

        <select
          aria-label="Filter status permintaan"
          value={statusFilter}
          onChange={(e) =>
            setStatusFilter(
              e.target.value as "all" | "pending" | "approved" | "rejected",
            )
          }
          className="h-9 rounded-md border border-input bg-white px-3 text-xs font-medium text-foreground"
        >
          <option value="all">Semua Status</option>
          <option value="pending">Menunggu</option>
          <option value="approved">Disetujui</option>
          <option value="rejected">Ditolak</option>
        </select>
      </div>

      <Card className="overflow-hidden">
        <CardHeader className="border-b border-border/70 bg-gradient-to-r from-white to-secondary/40 pb-4">
          <CardTitle className="flex items-center gap-2 text-base text-navy-900">
            <ShieldAlert className="h-4 w-4 text-navy-700" />
            Permintaan Verifikasi &amp; Persetujuan
            <Badge
              variant="secondary"
              className="ml-0.5 border-navy-200/80 bg-navy-50 text-xs font-semibold tabular-nums text-navy-800"
            >
              {filtered.length}
            </Badge>
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {filtered.length === 0 ? (
            <div className="p-6">
              <EmptyState
                title="Tidak ada permintaan persetujuan"
                description="Permintaan verifikasi duplikat atau izin tes ulang yang masuk dari alur peserta akan muncul di sini."
              />
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>Jenis</TableHead>
                  <TableHead>Peserta</TableHead>
                  <TableHead>Assessment / Attempt</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Waktu Masuk</TableHead>
                  <TableHead>Peninjau</TableHead>
                  <TableHead className="text-right">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((item) => {
                  const initials = item.participantName
                    .trim()
                    .split(/\s+/)
                    .filter(Boolean)
                    .map((p) => p[0])
                    .slice(0, 2)
                    .join("")
                    .toUpperCase();

                  return (
                    <TableRow key={item.id}>
                      <TableCell>
                        <Badge
                          variant={
                            item.requestType === "possible_duplicate"
                              ? "warning"
                              : "secondary"
                          }
                          className="gap-1 whitespace-nowrap"
                        >
                          {item.requestType === "possible_duplicate" ? (
                            <>
                              <ShieldAlert className="h-3 w-3" />
                              Duplikat
                            </>
                          ) : (
                            <>
                              <RefreshCw className="h-3 w-3" />
                              Tes Ulang
                            </>
                          )}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-3">
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-navy-200/80 bg-gradient-to-br from-navy-50 to-navy-100/80 text-[11px] font-bold text-navy-800 shadow-subtle">
                            {initials || "?"}
                          </div>
                          <div>
                            <Link
                              href={`/admin/participants/${item.participantId}`}
                              className="font-semibold text-navy-900 transition-colors hover:text-primary hover:underline"
                            >
                              {item.participantName}
                            </Link>
                            <p className="mt-0.5 text-xs text-muted-foreground">
                              {item.participantJobPosition} •{" "}
                              {item.participantAge} thn
                            </p>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="text-xs">
                        {item.relatedAssessmentTitle ? (
                          <span className="font-medium text-navy-900">
                            {item.relatedAssessmentTitle} (Attempt #
                            {item.relatedAttemptNumber ?? 1})
                          </span>
                        ) : (
                          <span className="text-muted-foreground">
                            Registrasi baru
                          </span>
                        )}
                      </TableCell>
                      <TableCell className="whitespace-nowrap">
                        <Badge
                          variant={
                            item.status === "approved"
                              ? "success"
                              : item.status === "rejected"
                                ? "destructive"
                                : "warning"
                          }
                        >
                          {item.status === "pending"
                            ? "Menunggu"
                            : item.status === "approved"
                              ? "Disetujui"
                              : "Ditolak"}
                        </Badge>
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-xs tabular-nums text-muted-foreground">
                        {formatDateTimeWib(item.createdAt)}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {item.reviewedByName ? (
                          <div>
                            <p className="font-medium text-foreground">
                              {item.reviewedByName}
                            </p>
                            <p className="text-[11px] tabular-nums">
                              {formatDateTimeWib(item.reviewedAt)}
                            </p>
                          </div>
                        ) : (
                          "—"
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          type="button"
                          variant={
                            item.status === "pending" ? "default" : "outline"
                          }
                          size="sm"
                          onClick={() => openDetail(item)}
                        >
                          <Eye className="h-3.5 w-3.5" />
                          {item.status === "pending" ? "Tinjau" : "Detail"}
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

      {/* Detail & Decision Modal */}
      <Dialog
        open={Boolean(selected)}
        onOpenChange={(open) => {
          if (!open) setSelected(null);
        }}
        title={
          selected?.requestType === "retake"
            ? "Detail Permintaan Tes Ulang (Retake)"
            : "Detail Verifikasi Potensi Duplikat"
        }
        description="Periksa informasi peserta dengan cermat sebelum mencatat keputusan. Keputusan akan direkam dalam audit log."
        maxWidthClassName="max-w-xl"
      >
        {selected ? (
          <div className="space-y-4">
            <div className="grid gap-3 rounded-lg border border-border bg-secondary/40 p-4 text-xs sm:grid-cols-2">
              <div>
                <p className="text-muted-foreground">Nama Lengkap</p>
                <p className="mt-0.5 font-semibold text-navy-900">
                  {selected.participantName}
                </p>
              </div>
              <div>
                <p className="text-muted-foreground">Jabatan</p>
                <p className="mt-0.5 font-semibold text-navy-900">
                  {selected.participantJobPosition}
                </p>
              </div>
              <div>
                <p className="text-muted-foreground">Usia / Jenis Kelamin</p>
                <p className="mt-0.5 font-medium text-foreground">
                  {selected.participantAge} tahun • {selected.participantGender}
                </p>
              </div>
              <div>
                <p className="text-muted-foreground">Tanggal Tes</p>
                <p className="mt-0.5 font-medium text-foreground">
                  {selected.participantTestDate}
                </p>
              </div>
              {selected.relatedAssessmentTitle ? (
                <div className="sm:col-span-2">
                  <p className="text-muted-foreground">Assessment Terkait</p>
                  <p className="mt-0.5 font-medium text-foreground">
                    {selected.relatedAssessmentTitle} — Attempt #
                    {selected.relatedAttemptNumber ?? 1}
                  </p>
                </div>
              ) : null}
              {selected.reason ? (
                <div className="sm:col-span-2">
                  <p className="text-muted-foreground">Catatan Sistem / Alasan</p>
                  <p className="mt-0.5 text-foreground">{selected.reason}</p>
                </div>
              ) : null}
            </div>

            {selected.status === "pending" ? (
              <>
                <div className="space-y-1.5">
                  <Label htmlFor="decision-reason">
                    Alasan Keputusan <span className="text-destructive">*</span>
                  </Label>
                  <Textarea
                    id="decision-reason"
                    rows={3}
                    placeholder={
                      selected.requestType === "retake"
                        ? "Contoh: Kendala jaringan saat attempt pertama telah terverifikasi oleh HRD."
                        : "Contoh: Terverifikasi sebagai karyawan berbeda di outlet lain / duplikasi registrasi."
                    }
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                  />
                </div>

                {error ? (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-900"
                  >
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" />
                    <span>{error}</span>
                  </div>
                ) : null}

                <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
                  <Button
                    type="button"
                    variant="outline"
                    disabled={submitting}
                    onClick={() => void handleDecision("rejected")}
                    className="border-red-200 text-red-700 hover:bg-red-50 hover:text-red-800"
                  >
                    <XCircle className="h-4 w-4" />
                    Tolak
                  </Button>
                  <Button
                    type="button"
                    disabled={submitting}
                    onClick={() => void handleDecision("approved")}
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    {selected.requestType === "retake"
                      ? "Setujui & Buat Attempt Baru"
                      : "Setujui Peserta"}
                  </Button>
                </div>
              </>
            ) : (
              <div className="rounded-lg border border-border bg-white p-3.5 text-xs">
                <p className="font-semibold text-navy-900">
                  Keputusan Tercatat:{" "}
                  {selected.status === "approved" ? "Disetujui" : "Ditolak"}
                </p>
                <p className="mt-1 text-muted-foreground">
                  Ditinjau oleh {selected.reviewedByName ?? "Admin"} pada{" "}
                  {formatDateTimeWib(selected.reviewedAt)} WIB.
                </p>
              </div>
            )}
          </div>
        ) : null}
      </Dialog>
    </div>
  );
}
