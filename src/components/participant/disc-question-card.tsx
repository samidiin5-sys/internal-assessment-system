"use client";

import * as React from "react";
import { AlertCircle, Check } from "lucide-react";
import { cn } from "@/lib/utils";
import type { DiscAnswerValue, DiscQuestion } from "@/types/assessment";

interface DiscQuestionCardProps {
  question: DiscQuestion;
  value: DiscAnswerValue | undefined;
  onChange: (nextValue: DiscAnswerValue) => void;
  disabled?: boolean;
}

export function DiscQuestionCard({
  question,
  value,
  onChange,
  disabled = false,
}: DiscQuestionCardProps) {
  const [conflictMessage, setConflictMessage] = React.useState<string | null>(
    null,
  );

  const mostOptionId = value?.mostOptionId ?? null;
  const leastOptionId = value?.leastOptionId ?? null;

  // Reset conflict warning when switching to a different question
  React.useEffect(() => {
    setConflictMessage(null);
  }, [question.id]);

  const handleSelectMost = (optionId: string) => {
    if (disabled) return;
    if (leastOptionId === optionId) {
      setConflictMessage(
        "Pernyataan yang sama tidak dapat dipilih untuk P dan K sekaligus. Pilih pernyataan lain.",
      );
      return;
    }

    setConflictMessage(null);
    onChange({
      type: "disc",
      mostOptionId: optionId,
      leastOptionId,
    });
  };

  const handleSelectLeast = (optionId: string) => {
    if (disabled) return;
    if (mostOptionId === optionId) {
      setConflictMessage(
        "Pernyataan yang sama tidak dapat dipilih untuk P dan K sekaligus. Pilih pernyataan lain.",
      );
      return;
    }

    setConflictMessage(null);
    onChange({
      type: "disc",
      mostOptionId,
      leastOptionId: optionId,
    });
  };

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <p className="text-sm text-muted-foreground">
          Pilih satu pernyataan{" "}
          <span className="font-semibold text-navy-900">P</span> (Paling
          Menggambarkan) dan satu{" "}
          <span className="font-semibold text-navy-900">K</span> (Paling Tidak
          Menggambarkan).
        </p>
        <div className="flex items-start gap-2 rounded-lg border border-amber-200/90 bg-amber-50/70 px-3 py-2 text-xs leading-relaxed text-amber-950">
          <AlertCircle
            className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700"
            aria-hidden="true"
          />
          <p>
            <strong className="font-semibold">Perhatikan:</strong> Setiap nomor
            hanya dipilih <strong>1 tanda di kolom P</strong> dan{" "}
            <strong>1 tanda di kolom K</strong> pada baris berbeda (2 pernyataan
            lainnya dibiarkan kosong).
          </p>
        </div>
      </div>

      {/* Tabel DISC: No. | P | K | Gambaran Diri */}
      <div className="overflow-x-auto rounded-xl border border-border/90 bg-white shadow-card">
        <table className="w-full border-collapse">
          <thead>
            <tr className="border-b border-border bg-gradient-to-r from-navy-900 to-navy-800 text-xs font-semibold uppercase tracking-wider text-white">
              <th className="w-12 border-r border-navy-700/80 px-2 py-3 text-center sm:w-14">
                No.
              </th>
              <th
                className="w-14 border-r border-navy-700/80 bg-amber-100 px-2 py-3 text-center text-amber-950 sm:w-16"
                title="Paling Menggambarkan Diri"
              >
                P
              </th>
              <th
                className="w-14 border-r border-navy-700/80 bg-emerald-100 px-2 py-3 text-center text-emerald-950 sm:w-16"
                title="Paling Tidak Menggambarkan Diri"
              >
                K
              </th>
              <th className="px-3.5 py-3 text-left sm:px-5">
                Gambaran Diri
              </th>
            </tr>
          </thead>

          <tbody className="divide-y divide-border/80">
            {question.statements.map((statement, index) => {
              const isMost = mostOptionId === statement.id;
              const isLeast = leastOptionId === statement.id;

              return (
                <tr
                  key={statement.id}
                  className={cn(
                    "transition-colors duration-150",
                    isMost
                      ? "bg-amber-50/55"
                      : isLeast
                        ? "bg-emerald-50/55"
                        : "hover:bg-navy-50/40",
                  )}
                >
                  {index === 0 ? (
                    <td
                      rowSpan={question.statements.length}
                      className="border-r border-border bg-secondary/50 text-center align-middle text-base font-bold tabular-nums text-navy-900"
                    >
                      {question.order}
                    </td>
                  ) : null}

                  {/* Kolom P */}
                  <td className="border-r border-border bg-amber-50/35 px-2 py-3 text-center align-middle sm:py-3.5">
                    <div className="flex justify-center">
                      <button
                        type="button"
                        role="radio"
                        aria-checked={isMost}
                        aria-label={`Pilih P (Paling Menggambarkan) untuk: ${statement.label}`}
                        disabled={disabled}
                        onClick={() => handleSelectMost(statement.id)}
                        className={cn(
                          "flex h-9 w-9 items-center justify-center rounded-lg border text-xs font-semibold transition-all duration-200 hover:scale-105 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:scale-100 sm:h-10 sm:w-10",
                          isMost
                            ? "border-primary bg-gradient-to-b from-navy-700 to-navy-900 text-primary-foreground shadow-glow-navy ring-2 ring-navy-500/20"
                            : isLeast
                              ? "border-dashed border-border bg-white/60 text-muted-foreground/45 hover:border-amber-400 hover:scale-100"
                              : "border-amber-300/90 bg-white text-navy-900 shadow-subtle hover:border-primary hover:bg-navy-50/80 hover:shadow-card",
                        )}
                      >
                        {isMost ? (
                          <Check className="h-4 w-4 stroke-[2.75]" />
                        ) : (
                          "P"
                        )}
                      </button>
                    </div>
                  </td>

                  {/* Kolom K */}
                  <td className="border-r border-border bg-emerald-50/35 px-2 py-3 text-center align-middle sm:py-3.5">
                    <div className="flex justify-center">
                      <button
                        type="button"
                        role="radio"
                        aria-checked={isLeast}
                        aria-label={`Pilih K (Paling Tidak Menggambarkan) untuk: ${statement.label}`}
                        disabled={disabled}
                        onClick={() => handleSelectLeast(statement.id)}
                        className={cn(
                          "flex h-9 w-9 items-center justify-center rounded-lg border text-xs font-semibold transition-all duration-200 hover:scale-105 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:scale-100 sm:h-10 sm:w-10",
                          isLeast
                            ? "border-navy-700 bg-gradient-to-b from-navy-600 to-navy-800 text-white shadow-glow-navy ring-2 ring-navy-500/20"
                            : isMost
                              ? "border-dashed border-border bg-white/60 text-muted-foreground/45 hover:border-emerald-400 hover:scale-100"
                              : "border-emerald-300/90 bg-white text-navy-900 shadow-subtle hover:border-navy-700 hover:bg-navy-50/80 hover:shadow-card",
                        )}
                      >
                        {isLeast ? (
                          <Check className="h-4 w-4 stroke-[2.75]" />
                        ) : (
                          "K"
                        )}
                      </button>
                    </div>
                  </td>

                  {/* Kolom Gambaran Diri */}
                  <td className="px-3.5 py-3 align-middle sm:px-5 sm:py-3.5">
                    <span
                      className={cn(
                        "text-sm leading-snug transition-colors sm:text-[15px]",
                        isMost || isLeast
                          ? "font-medium text-navy-950"
                          : "text-foreground",
                      )}
                    >
                      {statement.label}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Ringkasan Pilihan Saat Ini & Pesan Konflik */}
      {conflictMessage ? (
        <div
          role="alert"
          className="animate-scale-in flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs leading-relaxed text-amber-900 shadow-subtle"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
          <span>{conflictMessage}</span>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-medium transition-colors",
              mostOptionId
                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                : "border-border bg-secondary/60 text-muted-foreground",
            )}
          >
            <span
              className={cn(
                "h-1.5 w-1.5 rounded-full",
                mostOptionId ? "bg-emerald-600" : "bg-muted-foreground/40",
              )}
            />
            P: {mostOptionId ? "Sudah dipilih" : "Belum dipilih"}
          </span>
          <span
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-medium transition-colors",
              leastOptionId
                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                : "border-border bg-secondary/60 text-muted-foreground",
            )}
          >
            <span
              className={cn(
                "h-1.5 w-1.5 rounded-full",
                leastOptionId ? "bg-emerald-600" : "bg-muted-foreground/40",
              )}
            />
            K: {leastOptionId ? "Sudah dipilih" : "Belum dipilih"}
          </span>
        </div>
      )}
    </div>
  );
}
