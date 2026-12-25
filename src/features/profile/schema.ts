import { z } from "zod";
import { COUNTRY_CODES } from "@/lib/countries";

export const personSchema = z.object({
  fullName: z.string().trim().min(1, "Enter your name").max(120, "Use 120 characters or fewer"),
  preferredName: z.string().trim().max(80, "Use 80 characters or fewer"),
  country: z.string().refine((code) => COUNTRY_CODES.includes(code), "Choose a country"),
});
export type PersonInput = z.infer<typeof personSchema>;
