"use client";

import * as React from "react";
import { DiscQuestionCard } from "@/components/participant/disc-question-card";
import { RatingScaleQuestionCard } from "@/components/participant/rating-scale-question-card";
import { SingleChoiceQuestionCard } from "@/components/participant/single-choice-question-card";
import { TextResponseQuestionCard } from "@/components/participant/text-response-question-card";
import type { AnswerValue, AssessmentQuestion } from "@/types/assessment";

interface QuestionRendererProps {
  question: AssessmentQuestion;
  answer: AnswerValue | undefined;
  onAnswerChange: (value: AnswerValue) => void;
  disabled?: boolean;
}

export function QuestionRenderer({
  question,
  answer,
  onAnswerChange,
  disabled = false,
}: QuestionRendererProps) {
  switch (question.format) {
    case "disc":
      return (
        <DiscQuestionCard
          question={question}
          value={answer?.type === "disc" ? answer : undefined}
          onChange={onAnswerChange}
          disabled={disabled}
        />
      );
    case "single_choice":
      return (
        <SingleChoiceQuestionCard
          question={question}
          value={answer?.type === "single_choice" ? answer : undefined}
          onChange={onAnswerChange}
          disabled={disabled}
        />
      );
    case "rating_scale":
      return (
        <RatingScaleQuestionCard
          question={question}
          value={answer?.type === "rating_scale" ? answer : undefined}
          onChange={onAnswerChange}
          disabled={disabled}
        />
      );
    case "short_text":
    case "long_text":
      return (
        <TextResponseQuestionCard
          question={question}
          value={answer?.type === "text" ? answer : undefined}
          onChange={onAnswerChange}
          disabled={disabled}
        />
      );
  }
}
