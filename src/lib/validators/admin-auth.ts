import { z } from "zod";

export const adminLoginSchema = z.object({
  email: z
    .string()
    .trim()
    .email("Format email administrator tidak valid.")
    .max(255, "Email terlalu panjang."),
  password: z
    .string()
    .min(6, "Kata sandi minimal 6 karakter.")
    .max(128, "Kata sandi terlalu panjang."),
});

export type AdminLoginValues = z.infer<typeof adminLoginSchema>;
