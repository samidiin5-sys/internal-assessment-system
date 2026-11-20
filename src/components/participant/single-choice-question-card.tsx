"use client";

import * as React from "react";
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
              "flex w-full items-start gap-3 rounded-lg border px-4 py-3.5 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-60",
              isSelected
                ? "border-primary bg-navy-50/70 shadow-subtle"
                : "border-border bg-white hover:border-navy-300 hover:bg-secondary/50",
            )}
          >
            <span
              className={cn(
                "mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-xs font-semibold transition-colors",
                isSelected
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-input bg-secondary/60 text-muted-foreground",
              )}
            >
              {letter}
            </span>
            <span className="text-sm leading-relaxed text-foreground">
              {option.label}
            </span>
          </button>
        );
      })}
    </div>
  );
}
