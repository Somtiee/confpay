import { z } from "zod";

/*
 * What the workforce list shows, kept in the address so it survives a reload and can be shared with
 * a colleague. Anything unknown falls back to showing everyone.
 */

export const PAGE_SIZE = 24;

export const STATUS_FILTERS = [
  { value: "current", label: "Everyone here" },
  { value: "active", label: "Active" },
  { value: "invited", label: "Invited" },
  { value: "suspended", label: "Suspended" },
  { value: "ended", label: "Left" },
] as const;
export const TYPE_FILTERS = [
  { value: "all", label: "All types" },
  { value: "employee", label: "Employees" },
  { value: "contractor", label: "Contractors" },
] as const;
export const PAY_FILTERS = [
  { value: "all", label: "Any" },
  { value: "ready", label: "Ready to pay" },
  { value: "no_wallet", label: "No pay wallet" },
  { value: "unapproved", label: "Wallet to approve" },
  { value: "excluded", label: "Left out of payroll" },
] as const;
export const SORTS = [
  { value: "name", label: "Name" },
  { value: "newest", label: "Newest first" },
  { value: "started", label: "Start date" },
  { value: "department", label: "Department" },
] as const;

const one = <const T extends readonly { value: string }[]>(options: T) => {
  const values = options.map(({ value }) => value) as [T[number]["value"], ...T[number]["value"][]];
  return z.enum(values).catch(values[0]);
};
/** An address can hold the same name twice; the first one counts. */
const first = (value: unknown) => (Array.isArray(value) ? value[0] : value);
const text = (max: number) =>
  z.preprocess(first, z.string().trim().catch("")).transform((value) => value.slice(0, max));

export const filterSchema = z.object({
  q: text(80),
  status: z.preprocess(first, one(STATUS_FILTERS)),
  type: z.preprocess(first, one(TYPE_FILTERS)),
  department: text(80),
  pay: z.preprocess(first, one(PAY_FILTERS)),
  sort: z.preprocess(first, one(SORTS)),
  page: z.preprocess(first, z.coerce.number().int().min(1).max(10_000).catch(1)),
});
export type Filters = z.infer<typeof filterSchema>;
export const NO_FILTERS: Filters = filterSchema.parse({});

/** Only what differs from the default goes in the address. */
export function toQuery(filters: Filters): string {
  const query = new URLSearchParams();
  for (const [name, value] of Object.entries(filters)) {
    if (value !== NO_FILTERS[name as keyof Filters]) query.set(name, String(value));
  }
  return query.size > 0 ? `?${query}` : "";
}

/** Whether someone may be hidden because of what was chosen. */
export const isNarrowed = (filters: Filters) =>
  toQuery({ ...filters, sort: NO_FILTERS.sort, page: NO_FILTERS.page }) !== "";
