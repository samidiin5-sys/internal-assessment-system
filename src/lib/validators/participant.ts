import { z } from "zod";
import type { AnswerValue, AssessmentQuestion } from "@/types/assessment";

export const participantIdentitySchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, "Nama lengkap minimal 2 karakter.")
    .max(120, "Nama lengkap maksimal 120 karakter."),
  age: z
    .number({
      required_error: "Usia wajib diisi.",
      invalid_type_error: "Usia harus berupa angka yang valid.",
    })
    .int("Usia harus berupa bilangan bulat.")
    .min(17, "Usia minimal 17 tahun.")
    .max(75, "Usia maksimal 75 tahun."),
  gender: z.enum(["Laki-laki", "Perempuan"], {
    required_error: "Silakan pilih jenis kelamin.",
    invalid_type_error: "Silakan pilih jenis kelamin yang tersedia.",
  }),
  jobPosition: z
    .string()
    .trim()
    .min(2, "Jabatan wajib diisi (minimal 2 karakter).")
    .max(120, "Jabatan maksimal 120 karakter."),
  testDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Format tanggal tes tidak valid."),
});

export type ParticipantIdentityFormValues = z.infer<
  typeof participantIdentitySchema
>;

/**
 * Validates whether a given answer satisfies the question's structural rules.
 * For DISC, both P (most) and K (least) must be selected and MUST refer to different statements.
 */
export function isQuestionAnswerValid(
  question: AssessmentQuestion,
  answer: AnswerValue | undefined,
): boolean {
  if (!answer) {
    return !question.required;
  }

  switch (question.format) {
    case "disc": {
      if (answer.type !== "disc") return false;
      const validIds = new Set(question.statements.map((s) => s.id));
      const hasMost = Boolean(
        answer.mostOptionId && validIds.has(answer.mostOptionId),
      );
      const hasLeast = Boolean(
        answer.leastOptionId && validIds.has(answer.leastOptionId),
      );
      if (!hasMost || !hasLeast) return false;
      return answer.mostOptionId !== answer.leastOptionId;
    }
    case "single_choice": {
      if (answer.type !== "single_choice") return false;
      return question.options.some((opt) => opt.id === answer.selectedOptionId);
    }
    case "rating_scale": {
      if (answer.type !== "rating_scale") return false;
      return (
        Number.isInteger(answer.rating) &&
        answer.rating >= question.min &&
        answer.rating <= question.max
      );
    }
    case "short_text":
    case "long_text": {
      if (answer.type !== "text") return false;
      const trimmed = answer.text.trim();
      if (question.required && trimmed.length === 0) return false;
      return trimmed.length <= question.maxLength;
    }
  }
}

export function getAnswerCompletionStats(
  questions: AssessmentQuestion[],
  answers: Record<string, AnswerValue>,
) {
  let answeredCount = 0;
  const unansweredIndices: number[] = [];

  questions.forEach((question, index) => {
    const valid = isQuestionAnswerValid(question, answers[question.id]);
    if (valid) {
      answeredCount += 1;
    } else {
      unansweredIndices.push(index);
    }
  });

  return {
    totalQuestions: questions.length,
    answeredCount,
    unansweredCount: unansweredIndices.length,
    unansweredIndices,
    isComplete: unansweredIndices.length === 0,
  };
}
