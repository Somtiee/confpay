import { z } from "zod";

export const emailSchema = z.email("Enter a valid email address").max(254);

const newPassword = z
  .string()
  .min(10, "Use at least 10 characters")
  // Supabase hashes with bcrypt, which ignores everything after 72 bytes.
  .refine((value) => new TextEncoder().encode(value).length <= 72, "Use a shorter password");

const currentPassword = z.string().min(1, "Enter your password");

export const signInSchema = z.object({ email: emailSchema, password: currentPassword });

export const registerSchema = z.object({
  fullName: z.string().trim().min(1, "Enter your name").max(120, "Use 120 characters or fewer"),
  email: emailSchema,
  password: newPassword,
});

export const emailOnlySchema = z.object({ email: emailSchema });

export const resetPasswordSchema = z.object({ password: newPassword });

export const changePasswordSchema = z.object({
  currentPassword,
  password: newPassword,
});

export type SignInInput = z.infer<typeof signInSchema>;
export type RegisterInput = z.infer<typeof registerSchema>;
export type EmailOnlyInput = z.infer<typeof emailOnlySchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
