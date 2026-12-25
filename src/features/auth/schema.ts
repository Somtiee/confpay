import { z } from "zod";

const email = z.email("Enter a valid email address");

export const signInSchema = z.object({
  email,
  password: z.string().min(1, "Enter your password"),
});

export const registerSchema = z.object({
  fullName: z.string().trim().min(1, "Enter your name").max(120, "Use 120 characters or fewer"),
  email,
  password: z
    .string()
    .min(10, "Use at least 10 characters")
    // Supabase hashes with bcrypt, which ignores everything after 72 bytes.
    .refine((value) => new TextEncoder().encode(value).length <= 72, "Use a shorter password"),
});

/** Matches the check constraint on organisations.name. */
export const organisationSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Use at least 2 characters")
    .max(120, "Use 120 characters or fewer"),
});

export type SignInInput = z.infer<typeof signInSchema>;
export type RegisterInput = z.infer<typeof registerSchema>;
export type OrganisationInput = z.infer<typeof organisationSchema>;
