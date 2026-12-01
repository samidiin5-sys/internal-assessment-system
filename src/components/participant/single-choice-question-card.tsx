"use client";

import * as React from "react";
import { Check } from "lucide-react";
import { cn } from "@/lib/utils";
import type {
  SingleChoiceAnswerValue,
  SingleChoiceQuestion,
} from "@/types/assessment";

interface SingleChoiceQuestionCardProps {
  question: SingleChoiceQuestion;
  value: SingleChoiceAnswerValue | undefined;
  onChange: (nextValue: SingleChoiceAnswerValue) => void;
  disabled?: boolean;
}

export function SingleChoiceQuestionCard({
  question,
  value,
  onChange,
  disabled = false,
}: SingleChoiceQuestionCardProps) {
  const selectedId = value?.selectedOptionId ?? null;

  return (
    <div
      role="radiogroup"
      aria-label={question.prompt}
      className="space-y-2.5"
    >
      {question.options.map((option, index) => {
        const isSelected = selectedId === option.id;
        const letter = String.fromCharCode(65 + index);

        return (
          <button
            key={option.id}
            type="button"
            role="radio"
            aria-checked={isSelected}
            disabled={disabled}
            onClick={() =>
              onChange({
                type: "single_choice",
                selectedOptionId: option.id,
              })
            }
            className={cn(
              "group flex w-full items-center gap-3.5 rounded-xl border px-4 py-3.5 text-left transition-all duration-200 active:scale-[0.995] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-60",
              isSelected
                ? "border-primary bg-navy-50/85 shadow-card ring-1 ring-primary/15"
                : "border-border/90 bg-white hover:-translate-y-[1px] hover:border-navy-300 hover:bg-navy-50/35 hover:shadow-subtle",
            )}
          >
            <span
              className={cn(
                "flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border text-xs font-semibold transition-all duration-200",
                isSelected
                  ? "border-primary bg-gradient-to-b from-navy-700 to-navy-900 text-primary-foreground shadow-subtle"
                  : "border-input bg-secondary/70 text-muted-foreground group-hover:border-navy-300 group-hover:bg-white group-hover:text-navy-800",
              )}
            >
              {isSelected ? <Check className="h-3.5 w-3.5 stroke-[2.75]" /> : letter}
            </span>
            <span
              className={cn(
                "flex-1 text-sm leading-relaxed transition-colors",
                isSelected ? "font-medium text-navy-950" : "text-foreground",
              )}
            >
              {option.label}
            </span>
          </button>
        );
      })}
    </div>
  );
}
