"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import type {
  RatingScaleAnswerValue,
  RatingScaleQuestion,
} from "@/types/assessment";

interface RatingScaleQuestionCardProps {
  question: RatingScaleQuestion;
  value: RatingScaleAnswerValue | undefined;
  onChange: (nextValue: RatingScaleAnswerValue) => void;
  disabled?: boolean;
}

export function RatingScaleQuestionCard({
  question,
  value,
  onChange,
  disabled = false,
}: RatingScaleQuestionCardProps) {
  const ratings = React.useMemo(() => {
    const items: number[] = [];
    for (let i = question.min; i <= question.max; i += 1) {
      items.push(i);
    }
    return items;
  }, [question.min, question.max]);

  const selected = value?.rating ?? null;

  return (
    <div className="space-y-4">
      <div
        role="radiogroup"
        aria-label={question.prompt}
        className="grid grid-cols-5 gap-2 sm:gap-3"
      >
        {ratings.map((score) => {
          const isSelected = selected === score;
          return (
            <button
              key={score}
              type="button"
              role="radio"
              aria-checked={isSelected}
              aria-label={`Nilai ${score} dari ${question.max}`}
              disabled={disabled}
              onClick={() =>
                onChange({
                  type: "rating_scale",
                  rating: score,
                })
              }
              className={cn(
                "flex h-12 flex-col items-center justify-center rounded-xl border text-sm font-semibold transition-all duration-200 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-60 sm:h-14 sm:text-base",
                isSelected
                  ? "-translate-y-0.5 border-primary bg-gradient-to-b from-navy-700 to-navy-900 text-primary-foreground shadow-glow-navy ring-2 ring-navy-500/20"
                  : "border-border/90 bg-white text-foreground shadow-subtle hover:-translate-y-0.5 hover:border-navy-300 hover:bg-navy-50/60 hover:text-navy-900 hover:shadow-card",
              )}
            >
              {score}
            </button>
          );
        })}
      </div>

      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>
          {question.min} — {question.minLabel}
        </span>
        <span className="text-right">
          {question.max} — {question.maxLabel}
        </span>
      </div>
    </div>
  );
}
