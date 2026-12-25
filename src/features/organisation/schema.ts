import { z } from "zod";
import { COUNTRY_CODES } from "@/lib/countries";

export const TEAM_SIZES = ["1-10", "11-50", "51-200", "201-1000", "1000+"] as const;

export const PAY_FREQUENCIES = [
  { value: "weekly", label: "Weekly" },
  { value: "fortnightly", label: "Every two weeks" },
  { value: "twice_monthly", label: "Twice a month" },
  { value: "monthly", label: "Monthly" },
] as const;

const optionalText = (max: number) => z.string().trim().max(max, `Use ${max} characters or fewer`);

export const organisationSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Enter your organisation's name")
    .max(120, "Use 120 characters or fewer"),
  legalName: optionalText(200),
  teamSize: z.enum(TEAM_SIZES, "Choose a size"),
});

/** Creating one takes the terms as well; editing it does not ask again. */
export const newOrganisationSchema = organisationSchema.extend({
  acceptsTerms: z.boolean().refine((accepted) => accepted, "Accept the terms to continue"),
});

export const profileSchema = z.object({
  country: z.string().refine((code) => COUNTRY_CODES.includes(code), "Choose a country"),
  industry: optionalText(80),
  website: z.union([
    z.literal(""),
    z
      .url({ protocol: /^https?$/, message: "Enter a full address, starting with https://" })
      .max(200),
  ]),
});

export const payrollSchema = z.object({
  payFrequency: z.enum(
    PAY_FREQUENCIES.map(({ value }) => value),
    "Choose how often you pay people",
  ),
});

export type OrganisationInput = z.infer<typeof organisationSchema>;
export type NewOrganisationInput = z.infer<typeof newOrganisationSchema>;
export type ProfileInput = z.infer<typeof profileSchema>;
export type PayrollInput = z.infer<typeof payrollSchema>;
