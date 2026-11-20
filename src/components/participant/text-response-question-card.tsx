"use client";

import * as React from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { TextAnswerValue, TextQuestion } from "@/types/assessment";

interface TextResponseQuestionCardProps {
  question: TextQuestion;
  value: TextAnswerValue | undefined;
  onChange: (nextValue: TextAnswerValue) => void;
  disabled?: boolean;
}

export function TextResponseQuestionCard({
  question,
  value,
  onChange,
  disabled = false,
}: TextResponseQuestionCardProps) {
  const inputId = React.useId();
  const text = value?.text ?? "";

  const handleChange = (nextText: string) => {
    onChange({
      type: "text",
      text: nextText.slice(0, question.maxLength),
    });
  };

  return (
    <div className="space-y-2">
      <Label htmlFor={inputId} className="sr-only">
        Jawaban untuk pertanyaan {question.order}
      </Label>

      {question.format === "short_text" ? (
        <Input
          id={inputId}
          value={text}
          disabled={disabled}
          maxLength={question.maxLength}
          placeholder={question.placeholder}
          onChange={(event) => handleChange(event.target.value)}
          className="h-11"
        />
      ) : (
        <Textarea
          id={inputId}
          value={text}
          disabled={disabled}
          rows={5}
          maxLength={question.maxLength}
          placeholder={question.placeholder}
          onChange={(event) => handleChange(event.target.value)}
        />
      )}

      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>
          {question.required ? "Wajib diisi" : "Opsional"}
        </span>
        <span className="tabular-nums">
          {text.length} / {question.maxLength} karakter
        </span>
      </div>
    </div>
  );
}
