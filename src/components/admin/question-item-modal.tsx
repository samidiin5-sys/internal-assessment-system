"use client";

import * as React from "react";
import { AlertCircle, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { EditorQuestionItem } from "@/lib/services/admin-assessments";
import type { DbQuestionType, ScoringMode } from "@/types/database";

interface QuestionItemModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  assessmentId: string;
  versionId: string;
  scoringMode: ScoringMode;
  editingQuestion: EditorQuestionItem | null;
  defaultQuestionType: DbQuestionType;
  nextQuestionNumber: number;
  onSaved: () => void;
}

interface OptionDraft {
  option_text: string;
  is_correct: boolean;
  score: string;
}

function getConfigObject(
  raw: EditorQuestionItem["config"] | undefined,
): Record<string, unknown> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  return raw as Record<string, unknown>;
}

export function QuestionItemModal({
  open,
  onOpenChange,
  assessmentId,
  versionId,
  scoringMode,
  editingQuestion,
  defaultQuestionType,
  nextQuestionNumber,
  onSaved,
}: QuestionItemModalProps) {
  const [questionType, setQuestionType] =
    React.useState<DbQuestionType>(defaultQuestionType);
  const [questionText, setQuestionText] = React.useState("");
  const [isRequired, setIsRequired] = React.useState(true);
  const [options, setOptions] = React.useState<OptionDraft[]>([]);

  // Rating scale config
  const [scaleMin, setScaleMin] = React.useState(1);
  const [scaleMax, setScaleMax] = React.useState(5);
  const [minLabel, setMinLabel] = React.useState("Sangat Tidak Sesuai");
  const [maxLabel, setMaxLabel] = React.useState("Sangat Sesuai");
  const [scaleWeight, setScaleWeight] = React.useState("");

  // Text response config
  const [textVariant, setTextVariant] = React.useState<
    "short_text" | "long_text"
  >("long_text");
  const [placeholder, setPlaceholder] = React.useState(
    "Tuliskan jawaban Anda di sini...",
  );
  const [maxLength, setMaxLength] = React.useState(1000);

  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!open) return;
    setError(null);

    if (editingQuestion) {
      setQuestionType(editingQuestion.question_type);
      setQuestionText(editingQuestion.question_text);
      setIsRequired(editingQuestion.is_required);

      const cfg = getConfigObject(editingQuestion.config);
      setScaleMin(typeof cfg.min === "number" ? cfg.min : 1);
      setScaleMax(typeof cfg.max === "number" ? cfg.max : 5);
      setMinLabel(
        typeof cfg.min_label === "string"
          ? cfg.min_label
          : "Sangat Tidak Sesuai",
      );
      setMaxLabel(
        typeof cfg.max_label === "string" ? cfg.max_label : "Sangat Sesuai",
      );
      setScaleWeight(typeof cfg.weight === "number" ? String(cfg.weight) : "");
      setTextVariant(
        cfg.text_variant === "short_text" ? "short_text" : "long_text",
      );
      setPlaceholder(
        typeof cfg.placeholder === "string"
          ? cfg.placeholder
          : "Tuliskan jawaban Anda di sini...",
      );
      setMaxLength(typeof cfg.max_length === "number" ? cfg.max_length : 1000);

      if (editingQuestion.question_type === "disc_pk") {
        const padded = [0, 1, 2, 3].map((i) => ({
          option_text: editingQuestion.options[i]?.option_text ?? "",
          is_correct: false,
          score: "",
        }));
        setOptions(padded);
      } else {
        setOptions(
          editingQuestion.options.map((opt) => {
            const sc =
              opt.scoring_config &&
              typeof opt.scoring_config === "object" &&
              !Array.isArray(opt.scoring_config)
                ? (opt.scoring_config as Record<string, unknown>)
                : {};
            return {
              option_text: opt.option_text,
              is_correct: sc.is_correct === true,
              score: typeof sc.score === "number" ? String(sc.score) : "",
            };
          }),
        );
      }
      return;
    }

    setQuestionType(defaultQuestionType);
    setQuestionText(
      defaultQuestionType === "disc_pk"
        ? `Kelompok Pernyataan ${nextQuestionNumber}`
        : "",
    );
    setIsRequired(true);
    setScaleMin(1);
    setScaleMax(5);
    setMinLabel("Sangat Tidak Sesuai");
    setMaxLabel("Sangat Sesuai");
    setScaleWeight("");
    setTextVariant("long_text");
    setPlaceholder("Tuliskan jawaban Anda di sini...");
    setMaxLength(1000);

    if (defaultQuestionType === "disc_pk") {
      setOptions([
        { option_text: "", is_correct: false, score: "" },
        { option_text: "", is_correct: false, score: "" },
        { option_text: "", is_correct: false, score: "" },
        { option_text: "", is_correct: false, score: "" },
      ]);
    } else if (defaultQuestionType === "single_choice") {
      setOptions([
        { option_text: "", is_correct: false, score: "" },
        { option_text: "", is_correct: false, score: "" },
        { option_text: "", is_correct: false, score: "" },
        { option_text: "", is_correct: false, score: "" },
      ]);
    } else {
      setOptions([]);
    }
  }, [open, editingQuestion, defaultQuestionType, nextQuestionNumber]);

  const handleTypeChange = (nextType: DbQuestionType) => {
    setQuestionType(nextType);
    if (nextType === "disc_pk") {
      if (!questionText.trim()) {
        setQuestionText(`Kelompok Pernyataan ${nextQuestionNumber}`);
      }
      setOptions((prev) =>
        [0, 1, 2, 3].map((i) => prev[i] ?? {
          option_text: "",
          is_correct: false,
          score: "",
        }),
      );
    } else if (nextType === "single_choice") {
      setOptions((prev) =>
        prev.length >= 2
          ? prev
          : [
              { option_text: "", is_correct: false, score: "" },
              { option_text: "", is_correct: false, score: "" },
            ],
      );
    } else {
      setOptions([]);
    }
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setSaving(true);

    try {
      const config =
        questionType === "rating_scale"
          ? {
              min: Number(scaleMin),
              max: Number(scaleMax),
              min_label: minLabel.trim(),
              max_label: maxLabel.trim(),
              ...(scaleWeight.trim() !== ""
                ? { weight: Number(scaleWeight) }
                : {}),
            }
          : questionType === "text"
            ? {
                text_variant: textVariant,
                placeholder: placeholder.trim(),
                max_length: Number(maxLength),
              }
            : {};

      const payloadOptions =
        questionType === "disc_pk" || questionType === "single_choice"
          ? options.map((opt, idx) => ({
              option_text: opt.option_text.trim(),
              display_order: idx + 1,
              scoring_config:
                questionType === "single_choice" && scoringMode === "automatic"
                  ? {
                      ...(opt.is_correct ? { is_correct: true } : {}),
                      ...(opt.score.trim() !== ""
                        ? { score: Number(opt.score) }
                        : {}),
                    }
                  : {},
            }))
          : [];

      const url = editingQuestion
        ? `/api/admin/assessments/${assessmentId}/versions/${versionId}/questions/${editingQuestion.id}`
        : `/api/admin/assessments/${assessmentId}/versions/${versionId}/questions`;

      const res = await fetch(url, {
        method: editingQuestion ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question_type: questionType,
          question_text: questionText,
          is_required: isRequired,
          config,
          options: payloadOptions,
        }),
      });

      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Gagal menyimpan pertanyaan.");
        return;
      }

      onOpenChange(false);
      onSaved();
    } catch {
      setError("Gangguan jaringan saat menyimpan pertanyaan.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={editingQuestion ? "Edit Pertanyaan Draft" : "Tambah Pertanyaan Baru"}
      description="Susun pertanyaan secara manual. Untuk DISC P/K, isi tepat empat pernyataan yang berbeda."
      maxWidthClassName="max-w-2xl"
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="q-type">Jenis Pertanyaan</Label>
            <select
              id="q-type"
              value={questionType}
              onChange={(e) =>
                handleTypeChange(e.target.value as DbQuestionType)
              }
              className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <option value="disc_pk">DISC P/K (4 Pernyataan)</option>
              <option value="single_choice">Single Choice (Pilihan Ganda)</option>
              <option value="rating_scale">Rating Scale (Skala Penilaian)</option>
              <option value="text">Text Response (Isian Singkat / Uraian)</option>
            </select>
          </div>

          <div className="flex items-end pb-2">
            <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-foreground">
              <input
                type="checkbox"
                checked={isRequired}
                onChange={(e) => setIsRequired(e.target.checked)}
                className="h-4 w-4 rounded border-input accent-primary"
              />
              Pertanyaan wajib dijawab
            </label>
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="q-text">
            {questionType === "disc_pk"
              ? "Judul Kelompok Pernyataan"
              : "Teks Pertanyaan"}{" "}
            <span className="text-destructive">*</span>
          </Label>
          {questionType === "disc_pk" ? (
            <Input
              id="q-text"
              required
              placeholder="Contoh: Kelompok Pernyataan 1"
              value={questionText}
              onChange={(e) => setQuestionText(e.target.value)}
            />
          ) : (
            <Textarea
              id="q-text"
              required
              rows={3}
              placeholder="Tuliskan teks pertanyaan secara jelas..."
              value={questionText}
              onChange={(e) => setQuestionText(e.target.value)}
            />
          )}
        </div>

        {/* DISC P/K — Table Format (No. | P | K | Gambaran Diri) */}
        {questionType === "disc_pk" ? (
          <div className="space-y-3 rounded-lg border border-border bg-secondary/40 p-4">
            <div>
              <p className="text-sm font-semibold text-navy-900">
                Format Tabel DISC (No. | P | K | Gambaran Diri)
              </p>
              <p className="text-xs text-muted-foreground">
                Isi 4 pernyataan Gambaran Diri untuk kelompok ini. Saat tes,
                peserta akan memilih 1 kotak di kolom{" "}
                <strong className="text-foreground">P</strong> (Paling
                Menggambarkan) dan 1 kotak berbeda di kolom{" "}
                <strong className="text-foreground">K</strong> (Paling Tidak
                Menggambarkan). Tidak ada skor otomatis untuk DISC.
              </p>
            </div>

            <div className="overflow-hidden rounded-lg border border-border bg-white">
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="border-b border-border bg-navy-900 text-xs font-semibold text-white">
                    <th className="w-12 border-r border-navy-700 px-2 py-2 text-center">
                      No.
                    </th>
                    <th
                      className="w-11 border-r border-navy-700 bg-amber-100 px-2 py-2 text-center text-amber-950"
                      title="Paling Menggambarkan Diri"
                    >
                      P
                    </th>
                    <th
                      className="w-11 border-r border-navy-700 bg-emerald-100 px-2 py-2 text-center text-emerald-950"
                      title="Paling Tidak Menggambarkan Diri"
                    >
                      K
                    </th>
                    <th className="px-3 py-2 text-left">Gambaran Diri</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/80">
                  {[
                    "Baris 1 — contoh: Gampangan, Mudah setuju",
                    "Baris 2 — contoh: Percaya, Mudah percaya pada orang",
                    "Baris 3 — contoh: Petualang, Mengambil resiko",
                    "Baris 4 — contoh: Toleran, Menghormati",
                  ].map((examplePlaceholder, idx) => (
                    <tr key={idx}>
                      {idx === 0 ? (
                        <td
                          rowSpan={4}
                          className="border-r border-border bg-secondary/50 text-center align-middle text-sm font-bold tabular-nums text-navy-900"
                        >
                          {editingQuestion?.display_order ?? nextQuestionNumber}
                        </td>
                      ) : null}
                      <td className="border-r border-border bg-amber-50/50 text-center align-middle">
                        <span
                          aria-hidden="true"
                          className="inline-flex h-6 w-6 items-center justify-center rounded border border-dashed border-amber-300 bg-white/80 text-[10px] font-semibold text-amber-800/70"
                        >
                          P
                        </span>
                      </td>
                      <td className="border-r border-border bg-emerald-50/50 text-center align-middle">
                        <span
                          aria-hidden="true"
                          className="inline-flex h-6 w-6 items-center justify-center rounded border border-dashed border-emerald-300 bg-white/80 text-[10px] font-semibold text-emerald-800/70"
                        >
                          K
                        </span>
                      </td>
                      <td className="p-2">
                        <Input
                          required
                          aria-label={`Gambaran Diri baris ${idx + 1}`}
                          placeholder={examplePlaceholder}
                          value={options[idx]?.option_text ?? ""}
                          onChange={(e) =>
                            setOptions((prev) =>
                              [0, 1, 2, 3].map((i) =>
                                i === idx
                                  ? {
                                      option_text: e.target.value,
                                      is_correct: false,
                                      score: "",
                                    }
                                  : (prev[i] ?? {
                                      option_text: "",
                                      is_correct: false,
                                      score: "",
                                    }),
                              ),
                            )
                          }
                          className="h-9"
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : null}

        {/* Single Choice Options */}
        {questionType === "single_choice" ? (
          <div className="space-y-3 rounded-lg border border-border bg-secondary/40 p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-semibold text-navy-900">
                  Pilihan Jawaban
                </p>
                <p className="text-xs text-muted-foreground">
                  {scoringMode === "automatic"
                    ? "Mode Automatic aktif: tentukan minimal satu kunci jawaban atau bobot skor."
                    : "Tambahkan minimal dua pilihan jawaban."}
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  setOptions((prev) => [
                    ...prev,
                    { option_text: "", is_correct: false, score: "" },
                  ])
                }
              >
                <Plus className="h-3.5 w-3.5" />
                Tambah Opsi
              </Button>
            </div>

            <div className="space-y-2.5">
              {options.map((opt, idx) => (
                <div
                  key={idx}
                  className="flex flex-col gap-2 rounded-md border border-border bg-white p-2.5 sm:flex-row sm:items-center"
                >
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded bg-secondary text-xs font-semibold text-navy-900">
                    {String.fromCharCode(65 + idx)}
                  </span>
                  <Input
                    required
                    placeholder={`Pilihan ${String.fromCharCode(65 + idx)}...`}
                    value={opt.option_text}
                    onChange={(e) =>
                      setOptions((prev) =>
                        prev.map((item, i) =>
                          i === idx
                            ? { ...item, option_text: e.target.value }
                            : item,
                        ),
                      )
                    }
                    className="flex-1"
                  />

                  {scoringMode === "automatic" ? (
                    <div className="flex items-center gap-2">
                      <label className="inline-flex items-center gap-1.5 whitespace-nowrap text-xs text-foreground">
                        <input
                          type="checkbox"
                          checked={opt.is_correct}
                          onChange={(e) =>
                            setOptions((prev) =>
                              prev.map((item, i) =>
                                i === idx
                                  ? { ...item, is_correct: e.target.checked }
                                  : item,
                              ),
                            )
                          }
                          className="h-3.5 w-3.5 accent-primary"
                        />
                        Kunci
                      </label>
                      <Input
                        type="number"
                        placeholder="Skor"
                        value={opt.score}
                        onChange={(e) =>
                          setOptions((prev) =>
                            prev.map((item, i) =>
                              i === idx
                                ? { ...item, score: e.target.value }
                                : item,
                            ),
                          )
                        }
                        className="h-8 w-20 text-xs"
                      />
                    </div>
                  ) : null}

                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    disabled={options.length <= 2}
                    onClick={() =>
                      setOptions((prev) => prev.filter((_, i) => i !== idx))
                    }
                    aria-label="Hapus pilihan"
                    className="h-8 w-8 shrink-0 text-muted-foreground hover:text-destructive"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              ))}
            </div>
          </div>
        ) : null}

        {/* Rating Scale Config */}
        {questionType === "rating_scale" ? (
          <div className="grid gap-3 rounded-lg border border-border bg-secondary/40 p-4 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="scale-min" className="text-xs">
                Nilai Minimum
              </Label>
              <Input
                id="scale-min"
                type="number"
                min={0}
                max={9}
                value={scaleMin}
                onChange={(e) => setScaleMin(Number(e.target.value))}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="scale-max" className="text-xs">
                Nilai Maksimum
              </Label>
              <Input
                id="scale-max"
                type="number"
                min={1}
                max={10}
                value={scaleMax}
                onChange={(e) => setScaleMax(Number(e.target.value))}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="scale-min-label" className="text-xs">
                Label Minimum
              </Label>
              <Input
                id="scale-min-label"
                value={minLabel}
                onChange={(e) => setMinLabel(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="scale-max-label" className="text-xs">
                Label Maksimum
              </Label>
              <Input
                id="scale-max-label"
                value={maxLabel}
                onChange={(e) => setMaxLabel(e.target.value)}
              />
            </div>
            {scoringMode === "automatic" ? (
              <div className="space-y-1 sm:col-span-2">
                <Label htmlFor="scale-weight" className="text-xs">
                  Bobot Skor (Opsional)
                </Label>
                <Input
                  id="scale-weight"
                  type="number"
                  step="0.5"
                  placeholder="Contoh: 1"
                  value={scaleWeight}
                  onChange={(e) => setScaleWeight(e.target.value)}
                />
              </div>
            ) : null}
          </div>
        ) : null}

        {/* Text Response Config */}
        {questionType === "text" ? (
          <div className="grid gap-3 rounded-lg border border-border bg-secondary/40 p-4 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="text-variant" className="text-xs">
                Jenis Isian
              </Label>
              <select
                id="text-variant"
                value={textVariant}
                onChange={(e) =>
                  setTextVariant(
                    e.target.value as "short_text" | "long_text",
                  )
                }
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              >
                <option value="short_text">Jawaban Singkat (Short Text)</option>
                <option value="long_text">Uraian Panjang (Long Text)</option>
              </select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="text-max" className="text-xs">
                Maksimal Karakter
              </Label>
              <Input
                id="text-max"
                type="number"
                min={20}
                max={5000}
                value={maxLength}
                onChange={(e) => setMaxLength(Number(e.target.value) || 500)}
              />
            </div>
            <div className="space-y-1 sm:col-span-2">
              <Label htmlFor="text-placeholder" className="text-xs">
                Placeholder / Petunjuk Pengisian
              </Label>
              <Input
                id="text-placeholder"
                value={placeholder}
                onChange={(e) => setPlaceholder(e.target.value)}
              />
            </div>
          </div>
        ) : null}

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
            onClick={() => onOpenChange(false)}
          >
            Batal
          </Button>
          <Button type="submit" disabled={saving}>
            {saving
              ? "Menyimpan..."
              : editingQuestion
                ? "Simpan Perubahan"
                : "Tambahkan Pertanyaan"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
