"use client";

import * as React from "react";
import { AlertCircle, Check, Clock, Info, ListChecks } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { AssessmentDefinition } from "@/types/assessment";

interface InstructionsViewProps {
  assessment: AssessmentDefinition;
  compact?: boolean;
}

function formatDurationLabel(hours: number, minutes: number): string {
  const parts: string[] = [];
  if (hours > 0) parts.push(`${hours} jam`);
  if (minutes > 0) parts.push(`${minutes} menit`);
  return parts.join(" ") || "Tanpa batas waktu";
}

/**
 * Reusable assessment instructions component supporting DISC (with illustrative P/K example)
 * as well as other assessment formats. Used both on /assessment/instructions and inside
 * the "Lihat Panduan" modal during active test taking.
 */
export function InstructionsView({
  assessment,
  compact = false,
}: InstructionsViewProps) {
  const { instructions, timer, questions } = assessment;

  return (
    <div className="space-y-5">
      {/* Meta Summary */}
      <div className="flex flex-wrap items-center gap-2">
        <Badge
          variant="secondary"
          className="border-navy-200 bg-navy-50 text-navy-800"
        >
          {assessment.categoryLabel}
        </Badge>
        <Badge variant="outline" className="gap-1.5">
          <ListChecks className="h-3.5 w-3.5 text-navy-700" />
          {questions.length} Pertanyaan
        </Badge>
        <Badge variant="outline" className="gap-1.5">
          <Clock className="h-3.5 w-3.5 text-navy-700" />
          {timer.enabled
            ? `Durasi: ${formatDurationLabel(timer.hours, timer.minutes)}`
            : "Tanpa Batas Waktu"}
        </Badge>
      </div>

      {/* Ringkasan */}
      <p className="text-sm leading-relaxed text-foreground">
        {instructions.summary}
      </p>

      {/* Poin Panduan */}
      <div className="rounded-lg border border-border/80 bg-secondary/50 p-4">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-navy-800">
          Ketentuan Pengerjaan
        </h3>
        <ul className="mt-2.5 space-y-2 text-sm text-foreground">
          {instructions.bulletPoints.map((point) => (
            <li key={point} className="flex items-start gap-2.5">
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />
              <span className="leading-relaxed">{point}</span>
            </li>
          ))}
        </ul>
      </div>

      {/* Peringatan Aturan P/K Khusus DISC */}
      {instructions.type === "disc" ? (
        <div className="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-3 text-xs leading-relaxed text-amber-950 sm:text-sm">
          <AlertCircle
            className="mt-0.5 h-4 w-4 shrink-0 text-amber-700"
            aria-hidden="true"
          />
          <p>
            <strong className="font-semibold">PERHATIKAN:</strong> Setiap nomor
            memuat 4 kalimat, namun{" "}
            <strong>hanya boleh ada 1 tanda di kolom P</strong> dan{" "}
            <strong>1 tanda di kolom K</strong> pada kalimat yang berbeda.{" "}
            <strong>2 kalimat lainnya dibiarkan kosong.</strong>
          </p>
        </div>
      ) : null}

      {/* Contoh Ilustratif DISC */}
      {instructions.type === "disc" && instructions.discExample ? (
        <div className="space-y-3">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-navy-800">
            Contoh Cara Menjawab DISC
          </h3>

          <div className="overflow-hidden rounded-lg border border-border bg-white">
            <table className="w-full border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-border bg-navy-900 text-xs font-semibold text-white">
                  <th className="w-10 border-r border-navy-700 px-2 py-2 text-center">
                    No.
                  </th>
                  <th className="w-12 border-r border-navy-700 bg-amber-100 px-2 py-2 text-center text-amber-950 sm:w-14">
                    P
                  </th>
                  <th className="w-12 border-r border-navy-700 bg-emerald-100 px-2 py-2 text-center text-emerald-950 sm:w-14">
                    K
                  </th>
                  <th className="px-3.5 py-2 text-left sm:px-4">
                    Gambaran Diri (Contoh)
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/70">
                {instructions.discExample.statements.map((item, idx) => (
                  <tr key={item.label}>
                    {idx === 0 ? (
                      <td
                        rowSpan={instructions.discExample?.statements.length ?? 4}
                        className="border-r border-border bg-secondary/50 text-center align-middle font-bold tabular-nums text-navy-900"
                      >
                        1
                      </td>
                    ) : null}
                    <td className="border-r border-border bg-amber-50/40 px-2 py-2 text-center align-middle">
                      <div className="flex justify-center">
                        <span
                          className={
                            item.isMost
                              ? "flex h-7 w-7 items-center justify-center rounded-md bg-primary text-primary-foreground"
                              : "flex h-7 w-7 items-center justify-center rounded-md border border-border bg-white text-[11px] text-muted-foreground"
                          }
                          aria-label={
                            item.isMost ? "Dipilih sebagai P" : "Tidak dipilih P"
                          }
                        >
                          {item.isMost ? <Check className="h-3.5 w-3.5" /> : "P"}
                        </span>
                      </div>
                    </td>
                    <td className="border-r border-border bg-emerald-50/40 px-2 py-2 text-center align-middle">
                      <div className="flex justify-center">
                        <span
                          className={
                            item.isLeast
                              ? "flex h-7 w-7 items-center justify-center rounded-md bg-navy-700 text-white"
                              : "flex h-7 w-7 items-center justify-center rounded-md border border-border bg-white text-[11px] text-muted-foreground"
                          }
                          aria-label={
                            item.isLeast
                              ? "Dipilih sebagai K"
                              : "Tidak dipilih K"
                          }
                        >
                          {item.isLeast ? (
                            <Check className="h-3.5 w-3.5" />
                          ) : (
                            "K"
                          )}
                        </span>
                      </div>
                    </td>
                    <td className="px-3.5 py-2.5 text-foreground sm:px-4">
                      {item.label}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {!compact ? (
            <p className="text-xs leading-relaxed text-muted-foreground">
              {instructions.discExample.explanation}
            </p>
          ) : null}
        </div>
      ) : null}

      {/* Catatan Sikap Pengerjaan */}
      <div className="flex items-start gap-2.5 rounded-lg border border-navy-200/80 bg-navy-50/70 p-3.5 text-sm text-navy-900">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-navy-700" aria-hidden="true" />
        <p className="leading-relaxed font-medium">
          &ldquo;{instructions.guidanceNote}&rdquo;
        </p>
      </div>
    </div>
  );
}
