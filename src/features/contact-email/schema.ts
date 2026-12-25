import { z } from "zod";

export const emailSchema = z.object({
  email: z.email("Enter a valid email address").max(254),
});
export type EmailInput = z.infer<typeof emailSchema>;
