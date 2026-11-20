import { z } from "zod";

export const assessmentMutationSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(2, "Judul assessment minimal 2 karakter.")
      .max(160, "Judul assessment maksimal 160 karakter."),
    description: z
      .string()
      .trim()
      .max(1000, "Deskripsi maksimal 1000 karakter.")
      .default(""),
    is_active: z.boolean().default(false),
    display_order: z
      .number({ invalid_type_error: "Urutan harus berupa angka." })
      .int("Urutan harus bilangan bulat.")
      .min(1, "Urutan minimal 1.")
      .max(999, "Urutan maksimal 999."),
    timer_enabled: z.boolean().default(false),
    duration_hours: z
      .number({ invalid_type_error: "Jam durasi harus berupa angka." })
      .int("Jam durasi harus bilangan bulat.")
      .min(0, "Jam durasi tidak boleh negatif.")
      .max(24, "Jam durasi maksimal 24 jam.")
      .default(0),
    duration_minutes: z
      .number({ invalid_type_error: "Menit durasi harus berupa angka." })
      .int("Menit durasi harus bilangan bulat.")
      .min(0, "Menit durasi tidak boleh negatif.")
      .max(59, "Menit durasi harus antara 0 dan 59.")
      .default(0),
    scoring_mode: z.enum(["automatic", "manual", "none"]),
  })
  .superRefine((data, ctx) => {
    const totalMinutes = data.duration_hours * 60 + data.duration_minutes;
    if (data.timer_enabled) {
      if (totalMinutes <= 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["duration_minutes"],
          message:
            "Durasi total harus lebih dari 0 menit ketika timer diaktifkan.",
        });
      }
      if (totalMinutes > 1440) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["duration_hours"],
          message: "Durasi total maksimal 24 jam (1440 menit).",
        });
      }
    }
  });

export type AssessmentMutationInput = z.infer<typeof assessmentMutationSchema>;

export const questionOptionInputSchema = z.object({
  id: z.string().uuid().optional(),
  option_text: z
    .string()
    .trim()
    .min(1, "Teks pilihan tidak boleh kosong.")
    .max(500, "Teks pilihan maksimal 500 karakter."),
  display_order: z.number().int().min(1),
  scoring_config: z
    .object({
      is_correct: z.boolean().optional(),
      score: z.number().finite().optional(),
    })
    .optional()
    .default({}),
});

export const questionMutationSchema = z
  .object({
    question_type: z.enum([
      "disc_pk",
      "single_choice",
      "rating_scale",
      "text",
    ]),
    question_text: z
      .string()
      .trim()
      .min(1, "Teks pertanyaan wajib diisi.")
      .max(2000, "Teks pertanyaan maksimal 2000 karakter."),
    is_required: z.boolean().default(true),
    config: z
      .object({
        min: z.number().int().min(0).max(10).optional(),
        max: z.number().int().min(1).max(10).optional(),
        min_label: z.string().trim().max(80).optional(),
        max_label: z.string().trim().max(80).optional(),
        weight: z.number().finite().optional(),
        text_variant: z.enum(["short_text", "long_text"]).optional(),
        placeholder: z.string().trim().max(200).optional(),
        max_length: z.number().int().min(10).max(5000).optional(),
        guidance: z.string().trim().max(500).optional(),
      })
      .optional()
      .default({}),
    options: z.array(questionOptionInputSchema).default([]),
  })
  .superRefine((data, ctx) => {
    if (data.question_type === "disc_pk") {
      if (data.options.length !== 4) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["options"],
          message: "Setiap kelompok DISC P/K wajib memiliki tepat 4 pernyataan.",
        });
      }
    }

    if (data.question_type === "single_choice") {
      if (data.options.length < 2) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["options"],
          message: "Soal pilihan ganda minimal memiliki 2 pilihan jawaban.",
        });
      }
    }

    if (data.question_type === "rating_scale") {
      const min = data.config?.min ?? 1;
      const max = data.config?.max ?? 5;
      if (min >= max) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["config"],
          message: "Nilai minimum skala harus lebih kecil dari nilai maksimum.",
        });
      }
    }
  });

export type QuestionMutationInput = z.infer<typeof questionMutationSchema>;

export const reorderQuestionsSchema = z.object({
  orderedQuestionIds: z.array(z.string().uuid()).min(1),
});

export const versionInstructionsSchema = z.object({
  type: z.enum(["disc", "general"]).default("general"),
  summary: z.string().trim().max(2000).default(""),
  bulletPoints: z.array(z.string().trim().min(1).max(400)).max(12).default([]),
  guidanceNote: z.string().trim().max(600).default(""),
});

export type VersionInstructionsInput = z.infer<
  typeof versionInstructionsSchema
>;

export const approvalDecisionSchema = z.object({
  decision: z.enum(["approved", "rejected"]),
  reason: z
    .string()
    .trim()
    .min(3, "Alasan keputusan wajib diisi (minimal 3 karakter).")
    .max(500, "Alasan keputusan maksimal 500 karakter."),
});

export type ApprovalDecisionInput = z.infer<typeof approvalDecisionSchema>;

export const platformSettingsSchema = z.object({
  platform_name: z
    .string()
    .trim()
    .min(2, "Nama platform minimal 2 karakter.")
    .max(120, "Nama platform maksimal 120 karakter."),
});

export type PlatformSettingsInput = z.infer<typeof platformSettingsSchema>;
