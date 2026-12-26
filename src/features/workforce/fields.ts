import { z } from "zod";
import { payrollToken } from "@/blockchain/network";
import { PAY_FREQUENCIES } from "@/features/organisation/schema";
import { walletSchema } from "@/features/people/schema";
import { parseTokenAmount } from "@/lib/token-amount";

/*
 * What an employer records about someone, and the rules each value has to meet. The invitation form,
 * the editor, the import and the server actions all use these. The database checks once more.
 */

export const CLASSIFICATIONS = [
  { value: "employee", label: "Employee" },
  { value: "contractor", label: "Contractor" },
] as const;
export type Classification = (typeof CLASSIFICATIONS)[number]["value"];

export const EMPLOYMENT_BASES = [
  { value: "full_time", label: "Full time" },
  { value: "part_time", label: "Part time" },
  { value: "fixed_term", label: "Fixed term" },
  { value: "temporary", label: "Temporary" },
] as const;
export type EmploymentBasis = (typeof EMPLOYMENT_BASES)[number]["value"];

export const PAY_UNITS = [
  { value: "month", label: "A month" },
  { value: "year", label: "A year" },
  { value: "hour", label: "An hour" },
  { value: "run", label: "Each pay run" },
] as const;
export type PayUnit = (typeof PAY_UNITS)[number]["value"];

/** Mirrors the check on payment_items: more than anyone is paid, and exact as a number. */
export const MAX_PAY = 1_000_000_000_000_000n;

type Options = readonly { value: string; label: string }[];
/** The word for a stored value, or null when there is none. */
export const labelOf = (options: Options, value: string | null) =>
  options.find((option) => option.value === value)?.label ?? null;

const oneOf = <const T extends Options>(options: T, message: string) =>
  z.enum(options.map(({ value }) => value) as [T[number]["value"]], message);
const maybeOneOf = <const T extends Options>(options: T, message: string) =>
  oneOf(options, message).or(z.literal(""));
const text = (max: number) => z.string().trim().max(max, `Use ${max} characters or fewer`);

const isRealDate = (value: string) => {
  const date = new Date(`${value}T00:00:00Z`);
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    !Number.isNaN(date.getTime()) &&
    // 31 February would otherwise turn into a day in March.
    date.toISOString().startsWith(value) &&
    value >= "1950-01-01" &&
    value <= "2100-12-31"
  );
};
export const dateSchema = z
  .string()
  .refine((value) => value === "" || isRealDate(value), "Write the date as 2026-01-31");

const isPay = (value: string) => {
  const amount = parseTokenAmount(value, payrollToken.decimals);
  return amount !== null && amount <= MAX_PAY;
};
const PAY_MESSAGE = "Enter an amount above zero, with up to 6 decimals";

/** Empty text means "not recorded" throughout: it is what an untouched field holds. */
const details = {
  fullName: text(120).min(1, "Enter their name"),
  contactEmail: z.email("Enter a complete email address").max(254).or(z.literal("")),
  staffNumber: text(40),
  jobTitle: text(120),
  department: text(80),
  employmentBasis: maybeOneOf(EMPLOYMENT_BASES, "Choose one of the options"),
  startDate: dateSchema,
  payFrequency: maybeOneOf(PAY_FREQUENCIES, "Choose one of the options"),
};
export const detailsSchema = z.object(details);
export type WorkerDetails = z.infer<typeof detailsSchema>;

export const personSchema = z
  .object({
    wallet: walletSchema,
    classification: oneOf(CLASSIFICATIONS, "Choose employee or contractor"),
    ...details,
    payAmount: z
      .string()
      .trim()
      .refine((value) => value === "" || isPay(value), PAY_MESSAGE),
    payUnit: maybeOneOf(PAY_UNITS, "Choose what the amount is for"),
  })
  .refine(({ payAmount, payUnit }) => payAmount === "" || payUnit !== "", {
    path: ["payUnit"],
    message: "Say what the amount is for",
  });
export type PersonToAdd = z.infer<typeof personSchema>;
export type PersonField = keyof PersonToAdd;

export const paySchema = z.object({
  amount: z.string().trim().refine(isPay, PAY_MESSAGE),
  unit: oneOf(PAY_UNITS, "Choose what the amount is for"),
  effectiveFrom: dateSchema,
});
export type PayInput = z.infer<typeof paySchema>;

export const FIELD_LABELS: Record<PersonField, string> = {
  fullName: "Name",
  wallet: "Wallet",
  classification: "Type",
  jobTitle: "Job title",
  department: "Department",
  staffNumber: "Staff number",
  contactEmail: "Email",
  employmentBasis: "Basis",
  startDate: "Start date",
  payFrequency: "Pay cycle",
  payAmount: "Pay amount",
  payUnit: "Pay per",
};

export const nobody: PersonToAdd = {
  wallet: "",
  classification: "employee",
  fullName: "",
  contactEmail: "",
  staffNumber: "",
  jobTitle: "",
  department: "",
  employmentBasis: "",
  startDate: "",
  payFrequency: "",
  payAmount: "",
  payUnit: "month",
};
