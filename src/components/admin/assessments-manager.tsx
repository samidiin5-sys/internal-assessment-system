"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Clock,
  Edit3,
  Eye,
  FileText,
  Minus,
  Plus,
  Power,
} from "lucide-react";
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
import { Textarea } from "@/components/ui/textarea";
import type { AssessmentListItem } from "@/lib/services/admin-assessments";
import type { ScoringMode } from "@/types/database";

interface AssessmentsManagerProps {
  initialAssessments: AssessmentListItem[];
}

interface FormState {
  id: string | null;
  title: string;
  description: string;
  is_active: boolean;
  display_order: string;
  timer_enabled: boolean;
  duration_hours: string;
  duration_minutes: string;
  scoring_mode: ScoringMode;
  hasPublishedVersion: boolean;
}

interface NumericStepperInputProps {
  id: string;
  value: string;
  onChange: (nextValue: string) => void;
  min: number;
  max: number;
  placeholder?: string;
  decrementLabel: string;
  incrementLabel: string;
  required?: boolean;
}

function sanitizeDigits(raw: string, max: number): string {
  const digits = raw.replace(/\D/g, "");
  if (digits === "") return "";
  const normalized = digits.replace(/^0+(?=\d)/, "");
  const parsed = Number.parseInt(normalized, 10);
  if (Number.isNaN(parsed)) return "";
  if (parsed > max) return String(max);
  return String(parsed);
}

function parseOptionalInt(value: string, fallback = 0): number {
  const trimmed = value.trim();
  if (trimmed === "") return fallback;
  const parsed = Number.parseInt(trimmed, 10);
  return Number.isNaN(parsed) ? fallback : parsed;
}

function NumericStepperInput({
  id,
  value,
  onChange,
  min,
  max,
  placeholder,
  decrementLabel,
  incrementLabel,
  required,
}: NumericStepperInputProps) {
  const isEmpty = value.trim() === "";
  const currentNum = isEmpty ? null : Number.parseInt(value, 10);
  const canDecrement = currentNum !== null && currentNum > min;
  const canIncrement = currentNum === null ? max >= min : currentNum < max;

  const handleDecrement = () => {
    if (currentNum === null) return;
    onChange(String(Math.max(min, currentNum - 1)));
  };

  const handleIncrement = () => {
    if (currentNum === null) {
      const initialStep = min === 0 ? Math.min(max, 1) : min;
      onChange(String(initialStep));
      return;
    }
    onChange(String(Math.min(max, currentNum + 1)));
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowUp") {
      event.preventDefault();
      if (canIncrement) handleIncrement();
    } else if (event.key === "ArrowDown") {
      event.preventDefault();
      if (canDecrement) handleDecrement();
    }
  };

  return (
    <div className="flex h-10 w-full items-center overflow-hidden rounded-md border border-input bg-background shadow-subtle transition-colors focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-1">
      <button
        type="button"
        onClick={handleDecrement}
        disabled={!canDecrement}
        aria-label={decrementLabel}
        className="flex h-full w-9 shrink-0 items-center justify-center border-r border-input bg-secondary/40 text-foreground transition-colors hover:bg-secondary disabled:cursor-not-allowed disabled:opacity-40"
      >
        <Minus className="h-3.5 w-3.5" />
      </button>
      <input
        id={id}
        type="text"
        inputMode="numeric"
        pattern="[0-9]*"
        required={required}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(sanitizeDigits(e.target.value, max))}
        onKeyDown={handleKeyDown}
        className="h-full w-full min-w-0 bg-transparent px-3 text-center text-sm font-medium tabular-nums text-foreground placeholder:text-muted-foreground focus:outline-none"
      />
      <button
        type="button"
        onClick={handleIncrement}
        disabled={!canIncrement}
        aria-label={incrementLabel}
        className="flex h-full w-9 shrink-0 items-center justify-center border-l border-input bg-secondary/40 text-foreground transition-colors hover:bg-secondary disabled:cursor-not-allowed disabled:opacity-40"
      >
        <Plus className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

function formatDuration(timerEnabled: boolean, minutes: number | null): string {
  if (!timerEnabled || !minutes) return "Tanpa batas waktu";
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  const parts: string[] = [];
  if (h > 0) parts.push(`${h} jam`);
  if (m > 0) parts.push(`${m} menit`);
  return parts.join(" ");
}

function scoringModeLabel(mode: ScoringMode): string {
  switch (mode) {
    case "automatic":
      return "Automatic";
    case "manual":
      return "Manual";
    case "none":
      return "None (Tanpa Skor)";
  }
}

export function AssessmentsManager({
  initialAssessments,
}: AssessmentsManagerProps) {
  const router = useRouter();
  const [items, setItems] = React.useState<AssessmentListItem[]>(
    initialAssessments,
  );
  const [modalOpen, setModalOpen] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [formError, setFormError] = React.useState<string | null>(null);
  const [inlineError, setInlineError] = React.useState<string | null>(null);

  const nextOrder =
    items.reduce((max, item) => Math.max(max, item.display_order), 0) + 1;

  const [form, setForm] = React.useState<FormState>({
    id: null,
    title: "",
    description: "",
    is_active: false,
    display_order: String(nextOrder),
    timer_enabled: false,
    duration_hours: "0",
    duration_minutes: "25",
    scoring_mode: "none",
    hasPublishedVersion: false,
  });

  React.useEffect(() => {
    setItems(initialAssessments);
  }, [initialAssessments]);

  const openCreateModal = () => {
    setFormError(null);
    const computedNextOrder =
      items.reduce((max, item) => Math.max(max, item.display_order), 0) + 1;
    setForm({
      id: null,
      title: "",
      description: "",
      is_active: false,
      display_order: String(computedNextOrder),
      timer_enabled: true,
      duration_hours: "0",
      duration_minutes: "25",
      scoring_mode: "none",
      hasPublishedVersion: false,
    });
    setModalOpen(true);
  };

  const openEditModal = (item: AssessmentListItem) => {
    const hours = item.duration_minutes
      ? Math.floor(item.duration_minutes / 60)
      : 0;
    const mins = item.duration_minutes ? item.duration_minutes % 60 : 0;

    setFormError(null);
    setForm({
      id: item.id,
      title: item.title,
      description: item.description,
      is_active: item.is_active,
      display_order: String(item.display_order),
      timer_enabled: item.timer_enabled,
      duration_hours: String(hours),
      duration_minutes: String(mins),
      scoring_mode: item.scoring_mode,
      hasPublishedVersion: Boolean(item.publishedVersion),
    });
    setModalOpen(true);
  };

  const parsedDurationHours = parseOptionalInt(form.duration_hours, 0);
  const parsedDurationMinutes = parseOptionalInt(form.duration_minutes, 0);
  const totalDurationMinutes =
    parsedDurationHours * 60 + parsedDurationMinutes;

  const handleSave = async (event: React.FormEvent) => {
    event.preventDefault();
    setFormError(null);

    const parsedOrder = parseOptionalInt(form.display_order, 0);
    if (parsedOrder < 1 || parsedOrder > 999) {
      setFormError("Urutan tampil harus diisi angka antara 1 sampai 999.");
      return;
    }

    const hours = form.timer_enabled
      ? parseOptionalInt(form.duration_hours, 0)
      : 0;
    const minutes = form.timer_enabled
      ? parseOptionalInt(form.duration_minutes, 0)
      : 0;
    const totalMinutes = hours * 60 + minutes;

    if (form.timer_enabled && totalMinutes <= 0) {
      setFormError(
        "Durasi total harus minimal 1 menit ketika batas waktu (timer) diaktifkan.",
      );
      return;
    }

    if (form.timer_enabled && totalMinutes > 1440) {
      setFormError("Durasi total maksimal 24 jam (1440 menit).");
      return;
    }

    setSaving(true);

    try {
      const payload = {
        title: form.title,
        description: form.description,
        is_active: form.id ? form.is_active : false,
        display_order: parsedOrder,
        timer_enabled: form.timer_enabled,
        duration_hours: hours,
        duration_minutes: minutes,
        scoring_mode: form.scoring_mode,
      };

      const url = form.id
        ? `/api/admin/assessments/${form.id}`
        : "/api/admin/assessments";
      const method = form.id ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = (await res.json()) as {
        error?: string;
        assessment?: { id: string };
      };

      if (!res.ok) {
        setFormError(data.error ?? "Gagal menyimpan assessment.");
        return;
      }

      setModalOpen(false);
      if (!form.id && data.assessment?.id) {
        router.push(`/admin/assessments/${data.assessment.id}/edit`);
        router.refresh();
      } else {
        router.refresh();
      }
    } catch {
      setFormError("Terjadi gangguan jaringan saat menyimpan assessment.");
    } finally {
      setSaving(false);
    }
  };

  const handleQuickToggleActive = async (item: AssessmentListItem) => {
    setInlineError(null);
    const hours = item.duration_minutes
      ? Math.floor(item.duration_minutes / 60)
      : 0;
    const mins = item.duration_minutes ? item.duration_minutes % 60 : 0;

    try {
      const res = await fetch(`/api/admin/assessments/${item.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: item.title,
          description: item.description,
          is_active: !item.is_active,
          display_order: item.display_order,
          timer_enabled: item.timer_enabled,
          duration_hours: hours,
          duration_minutes: mins,
          scoring_mode: item.scoring_mode,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setInlineError(data.error ?? "Gagal mengubah status aktif assessment.");
        return;
      }
      router.refresh();
    } catch {
      setInlineError("Gangguan jaringan saat memperbarui status assessment.");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-navy-900">
            Assessment &amp; Bank Soal
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Kelola rangkaian assessment aktif, urutan tampil, durasi timer
            kustom, metode penilaian, dan bank soal manual (Draft → Preview →
            Publish).
          </p>
        </div>
        <Button type="button" onClick={openCreateModal} className="sm:shrink-0">
          <Plus className="h-4 w-4" />
          Buat Assessment Baru
        </Button>
      </div>

      {inlineError ? (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" />
          <span>{inlineError}</span>
        </div>
      ) : null}

      <Card className="overflow-hidden">
        <CardHeader className="border-b border-border/70 bg-gradient-to-r from-white to-secondary/40 pb-4">
          <CardTitle className="flex items-center gap-2 text-base text-navy-900">
            Daftar Assessment
            <Badge
              variant="secondary"
              className="ml-0.5 border-navy-200/80 bg-navy-50 text-xs font-semibold tabular-nums text-navy-800"
            >
              {items.length}
            </Badge>
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {items.length === 0 ? (
            <div className="p-6">
              <EmptyState
                title="Belum ada assessment"
                description="Mulai dengan membuat assessment pertama (misalnya DISC Assessment) lalu susun soal secara manual melalui editor bank soal."
                action={
                  <Button type="button" onClick={openCreateModal}>
                    <Plus className="h-4 w-4" />
                    Buat Assessment Pertama
                  </Button>
                }
              />
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="w-16">Urutan</TableHead>
                  <TableHead>Assessment</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Timer</TableHead>
                  <TableHead>Scoring</TableHead>
                  <TableHead>Versi &amp; Soal</TableHead>
                  <TableHead className="text-right">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((item) => {
                  const previewVersionId =
                    item.draftVersion?.id ?? item.publishedVersion?.id;
                  return (
                    <TableRow key={item.id}>
                      <TableCell>
                        <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-navy-100 bg-navy-50 text-xs font-bold tabular-nums text-navy-800">
                          {item.display_order}
                        </span>
                      </TableCell>
                      <TableCell>
                        <div className="max-w-xs">
                          <Link
                            href={`/admin/assessments/${item.id}/edit`}
                            className="font-semibold text-navy-900 hover:underline"
                          >
                            {item.title}
                          </Link>
                          {item.description ? (
                            <p className="mt-0.5 line-clamp-1 text-xs text-muted-foreground">
                              {item.description}
                            </p>
                          ) : null}
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={item.is_active ? "success" : "secondary"}
                        >
                          {item.is_active ? "Aktif" : "Nonaktif"}
                        </Badge>
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-xs">
                        <span className="inline-flex items-center gap-1.5 text-foreground">
                          <Clock className="h-3.5 w-3.5 text-muted-foreground" />
                          {formatDuration(
                            item.timer_enabled,
                            item.duration_minutes,
                          )}
                        </span>
                      </TableCell>
                      <TableCell className="whitespace-nowrap">
                        <Badge variant="outline" className="text-xs">
                          {scoringModeLabel(item.scoring_mode)}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-wrap gap-1.5">
                          {item.publishedVersion ? (
                            <Badge variant="success" className="text-[11px]">
                              Published v{item.publishedVersion.version_number} (
                              {item.publishedVersion.question_count} soal)
                            </Badge>
                          ) : (
                            <Badge variant="warning" className="text-[11px]">
                              Belum Publish
                            </Badge>
                          )}
                          {item.draftVersion ? (
                            <Badge variant="secondary" className="text-[11px]">
                              Draft v{item.draftVersion.version_number} (
                              {item.draftVersion.question_count} soal)
                            </Badge>
                          ) : null}
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-wrap items-center justify-end gap-1.5">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => openEditModal(item)}
                            title="Edit info & timer"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                            Edit
                          </Button>
                          <Button
                            asChild
                            variant="default"
                            size="sm"
                            title="Kelola Bank Soal"
                          >
                            <Link href={`/admin/assessments/${item.id}/edit`}>
                              <FileText className="h-3.5 w-3.5" />
                              Bank Soal
                            </Link>
                          </Button>
                          {previewVersionId ? (
                            <Button
                              asChild
                              variant="outline"
                              size="sm"
                              title="Preview pengalaman peserta"
                            >
                              <Link
                                href={`/admin/assessments/${item.id}/preview?versionId=${previewVersionId}`}
                              >
                                <Eye className="h-3.5 w-3.5" />
                                Preview
                              </Link>
                            </Button>
                          ) : null}
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => void handleQuickToggleActive(item)}
                            title={
                              item.is_active
                                ? "Nonaktifkan assessment"
                                : "Aktifkan assessment"
                            }
                          >
                            <Power className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* Modal Create / Edit Assessment */}
      <Dialog
        open={modalOpen}
        onOpenChange={setModalOpen}
        title={form.id ? "Edit Assessment" : "Buat Assessment Baru"}
        description="Atur judul, deskripsi, urutan tampil, durasi timer bebas (jam & menit), dan metode penilaian."
        maxWidthClassName="max-w-xl"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="ass-title">
              Judul Assessment <span className="text-destructive">*</span>
            </Label>
            <Input
              id="ass-title"
              required
              placeholder="Contoh: DISC Assessment"
              value={form.title}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, title: e.target.value }))
              }
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="ass-desc">Deskripsi</Label>
            <Textarea
              id="ass-desc"
              rows={3}
              placeholder="Deskripsi singkat mengenai tujuan atau cakupan assessment ini..."
              value={form.description}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, description: e.target.value }))
              }
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="ass-order">
                Urutan Tampil <span className="text-destructive">*</span>
              </Label>
              <NumericStepperInput
                id="ass-order"
                min={1}
                max={999}
                required
                placeholder="1"
                decrementLabel="Kurangi urutan tampil"
                incrementLabel="Tambah urutan tampil"
                value={form.display_order}
                onChange={(nextValue) =>
                  setForm((prev) => ({
                    ...prev,
                    display_order: nextValue,
                  }))
                }
              />
              <p className="text-[11px] leading-relaxed text-muted-foreground">
                Menentukan urutan pengerjaan peserta jika ada lebih dari 1
                assessment aktif (1 = dikerjakan pertama, 2 = kedua, dst.).
              </p>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="ass-scoring">Metode Penilaian</Label>
              <select
                id="ass-scoring"
                value={form.scoring_mode}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    scoring_mode: e.target.value as ScoringMode,
                  }))
                }
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <option value="none">None — Tanpa Skor Otomatis (Wajib untuk DISC)</option>
                <option value="manual">Manual — Ditinjau HRD/Admin</option>
                <option value="automatic">Automatic — Kunci Jawaban / Skor</option>
              </select>
            </div>
          </div>

          {/* Timer Configuration (Free Hours & Minutes) */}
          <div className="space-y-3 rounded-lg border border-border bg-secondary/40 p-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-medium text-navy-900">
                  Aktifkan Batas Waktu (Timer)
                </p>
                <p className="text-xs text-muted-foreground">
                  Masukkan durasi bebas dalam jam dan menit (disimpan dalam
                  menit di database).
                </p>
              </div>
              <input
                type="checkbox"
                aria-label="Aktifkan timer assessment"
                checked={form.timer_enabled}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    timer_enabled: e.target.checked,
                  }))
                }
                className="h-4 w-4 rounded border-input accent-primary"
              />
            </div>

            {form.timer_enabled ? (
              <div className="grid grid-cols-2 gap-3 pt-1">
                <div className="space-y-1">
                  <Label htmlFor="ass-hours" className="text-xs">
                    Durasi (Jam)
                  </Label>
                  <NumericStepperInput
                    id="ass-hours"
                    min={0}
                    max={24}
                    placeholder="0"
                    decrementLabel="Kurangi durasi jam"
                    incrementLabel="Tambah durasi jam"
                    value={form.duration_hours}
                    onChange={(nextValue) =>
                      setForm((prev) => ({
                        ...prev,
                        duration_hours: nextValue,
                        duration_minutes:
                          nextValue === "24" ? "0" : prev.duration_minutes,
                      }))
                    }
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="ass-minutes" className="text-xs">
                    Durasi (Menit)
                  </Label>
                  <NumericStepperInput
                    id="ass-minutes"
                    min={0}
                    max={parsedDurationHours >= 24 ? 0 : 59}
                    placeholder="0"
                    decrementLabel="Kurangi durasi menit"
                    incrementLabel="Tambah durasi menit"
                    value={form.duration_minutes}
                    onChange={(nextValue) =>
                      setForm((prev) => ({
                        ...prev,
                        duration_minutes: nextValue,
                      }))
                    }
                  />
                </div>
                <p className="col-span-2 text-xs text-muted-foreground">
                  Total tersimpan:{" "}
                  <strong className="text-foreground">
                    {totalDurationMinutes} menit
                  </strong>{" "}
                  (contoh: 25 menit, 1 jam 15 menit, atau 2 jam 30 menit).
                </p>
              </div>
            ) : null}
          </div>

          {form.id ? (
            <div className="flex items-center justify-between gap-3 rounded-lg border border-border bg-white p-3.5">
              <div>
                <p className="text-sm font-medium text-navy-900">
                  Status Aktif untuk Peserta
                </p>
                <p className="text-xs text-muted-foreground">
                  {form.hasPublishedVersion
                    ? "Assessment aktif akan tampil dalam rangkaian tes peserta sesuai urutannya."
                    : "Publikasikan minimal 1 versi terlebih dahulu sebelum mengaktifkan."}
                </p>
              </div>
              <input
                type="checkbox"
                aria-label="Status aktif assessment"
                disabled={!form.hasPublishedVersion}
                checked={form.is_active}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, is_active: e.target.checked }))
                }
                className="h-4 w-4 rounded border-input accent-primary disabled:opacity-40"
              />
            </div>
          ) : null}

          {formError ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-900"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" />
              <span>{formError}</span>
            </div>
          ) : null}

          <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="outline"
              onClick={() => setModalOpen(false)}
            >
              Batal
            </Button>
            <Button type="submit" disabled={saving}>
              {saving
                ? "Menyimpan..."
                : form.id
                  ? "Simpan Perubahan"
                  : "Buat & Lanjut ke Bank Soal"}
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
