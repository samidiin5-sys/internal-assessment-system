import { z } from "zod";

export const publicRegisterSchema = z.object({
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
  }),
  jobPosition: z
    .string()
    .trim()
    .min(2, "Jabatan wajib diisi (minimal 2 karakter).")
    .max(120, "Jabatan maksimal 120 karakter."),
  idempotencyKey: z
    .string()
    .trim()
    .min(8, "Idempotency key tidak valid.")
    .max(128, "Idempotency key terlalu panjang.")
    .regex(/^[A-Za-z0-9_-]+$/, "Format idempotency key tidak valid.")
    .optional(),
});

export type PublicRegisterInput = z.infer<typeof publicRegisterSchema>;

export const publicAutosaveAnswerSchema = z
  .object({
    questionId: z.string().uuid("ID pertanyaan tidak valid."),
    clientRevision: z
      .number()
      .int()
      .min(0)
      .max(Number.MAX_SAFE_INTEGER)
      .default(0),
    answer: z.discriminatedUnion("type", [
      z.object({
        type: z.literal("disc"),
        mostOptionId: z.string().uuid().nullable(),
        leastOptionId: z.string().uuid().nullable(),
      }),
      z.object({
        type: z.literal("single_choice"),
        selectedOptionId: z.string().uuid("Pilihan jawaban tidak valid."),
      }),
      z.object({
        type: z.literal("rating_scale"),
        rating: z.number().int().min(0).max(10),
      }),
      z.object({
        type: z.literal("text"),
        text: z.string().max(5000, "Jawaban terlalu panjang."),
      }),
    ]),
  })
  .superRefine((data, ctx) => {
    if (
      data.answer.type === "disc" &&
      data.answer.mostOptionId &&
      data.answer.leastOptionId &&
      data.answer.mostOptionId === data.answer.leastOptionId
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["answer"],
        message:
          "Pilihan P dan K tidak boleh berada pada pernyataan yang sama.",
      });
    }
  });

export type PublicAutosaveAnswerInput = z.infer<
  typeof publicAutosaveAnswerSchema
>;
