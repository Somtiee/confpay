import { PAY_FREQUENCIES } from "@/features/organisation/schema";
import { parseCsv } from "@/lib/csv";
import {
  CLASSIFICATIONS,
  EMPLOYMENT_BASES,
  FIELD_LABELS,
  nobody,
  PAY_UNITS,
  type PersonField,
  personSchema,
  type PersonToAdd,
} from "./fields";

/*
 * Turns a spreadsheet into people to add. It reads and judges, and never guesses: a value it does
 * not understand is a problem on that row, not something it drops or corrects.
 */

/** Mirrors the limit in invite_workers(). */
export const MAX_ROWS = 500;

/** Column titles people use, besides our own labels. Compared without case, spaces or symbols. */
const ALIASES: Record<PersonField, readonly string[]> = {
  fullName: ["full name", "employee name", "employee", "worker"],
  wallet: ["wallet address", "address", "sign-in wallet", "bnb address"],
  classification: ["classification", "worker type", "employment type"],
  jobTitle: ["title", "role", "position"],
  department: ["team", "dept"],
  staffNumber: ["employee id", "employee number", "staff id", "id"],
  contactEmail: ["email address", "e-mail", "contact email"],
  employmentBasis: ["employment basis", "hours", "contract type"],
  startDate: ["start", "date started", "hire date", "joining date"],
  payFrequency: ["pay frequency", "frequency", "pay schedule"],
  payAmount: ["pay", "amount", "salary", "rate", "compensation"],
  payUnit: ["pay unit", "unit", "per", "pay period"],
};
const FIELDS = Object.keys(FIELD_LABELS) as PersonField[];
const REQUIRED: readonly PersonField[] = ["fullName", "wallet", "classification"];

const plain = (text: string) => text.toLowerCase().replace(/[^a-z0-9]/g, "");
const TITLES = new Map(
  FIELDS.flatMap((field) =>
    [FIELD_LABELS[field], field, ...ALIASES[field]].map((title) => [plain(title), field] as const),
  ),
);

/** Other ways to write the values we store. */
const WORDS: Partial<Record<PersonField, Map<string, string>>> = {
  classification: words(CLASSIFICATIONS, { staff: "employee", freelancer: "contractor" }),
  employmentBasis: words(EMPLOYMENT_BASES, { fixed: "fixed_term", temp: "temporary" }),
  payFrequency: words(PAY_FREQUENCIES, { biweekly: "fortnightly", semimonthly: "twice_monthly" }),
  payUnit: words(PAY_UNITS, {
    monthly: "month",
    yearly: "year",
    annual: "year",
    annually: "year",
    hourly: "hour",
    payrun: "run",
  }),
};
function words(
  options: readonly { value: string; label: string }[],
  others: Record<string, string>,
) {
  return new Map([
    ...options.flatMap(({ value, label }) => [
      [plain(value), value] as const,
      [plain(label), value] as const,
    ]),
    ...Object.entries(others),
  ]);
}

export type ReadFile =
  | {
      ok: true;
      people: PersonToAdd[];
      /** The titles we recognised, and those we leave out. */
      columns: { title: string; field: PersonField | null }[];
    }
  | { ok: false; message: string };

export function readPeople(text: string): ReadFile {
  const rows = parseCsv(text);
  if (!rows) {
    return { ok: false, message: "A quotation mark in this file is never closed." };
  }
  const [header, ...body] = rows;
  if (!header || body.length === 0) {
    return { ok: false, message: "This file has no people in it: only titles, or nothing at all." };
  }
  const columns = header.map((title) => ({ title, field: TITLES.get(plain(title)) ?? null }));
  const found = columns.flatMap(({ field }) => field ?? []);
  const twice = found.find((field, index) => found.indexOf(field) !== index);
  if (twice) {
    return { ok: false, message: `Two columns look like "${FIELD_LABELS[twice]}". Keep one.` };
  }
  const missing = REQUIRED.filter((field) => !found.includes(field));
  if (missing.length > 0) {
    const titles = missing.map((field) => `"${FIELD_LABELS[field]}"`).join(", ");
    return { ok: false, message: `We could not find a column for ${titles}.` };
  }
  if (body.length > MAX_ROWS) {
    return {
      ok: false,
      message: `This file has ${body.length} people. Import at most ${MAX_ROWS} at a time.`,
    };
  }

  const people = body.map((row) => {
    const person: Record<PersonField, string> = { ...nobody, classification: "", payUnit: "" };
    columns.forEach(({ field }, index) => {
      if (!field) return;
      const value = row[index] ?? "";
      person[field] = WORDS[field]?.get(plain(value)) ?? value;
    });
    return person as PersonToAdd;
  });
  return { ok: true, people, columns };
}

export type Issue = { row: number; field: PersonField; message: string };

/** What the organisation already has, in lower case. */
export type Taken = { wallets: ReadonlySet<string>; staffNumbers: ReadonlySet<string> };
export const NOTHING_TAKEN: Taken = { wallets: new Set(), staffNumbers: new Set() };

/** Every problem with every row. One is enough to keep the whole list from being added. */
export function reviewPeople(people: readonly PersonToAdd[], taken = NOTHING_TAKEN): Issue[] {
  const issues: Issue[] = [];
  const seen: Record<"wallet" | "staffNumber", Map<string, number>> = {
    wallet: new Map(),
    staffNumber: new Map(),
  };
  people.forEach((person, row) => {
    const result = personSchema.safeParse(person);
    const bad = new Set<PersonField>();
    for (const { path, message } of result.error?.issues ?? []) {
      const field = path[0] as PersonField;
      if (bad.has(field)) continue;
      bad.add(field);
      issues.push({ row, field, message });
    }
    const unique = (field: "wallet" | "staffNumber", known: ReadonlySet<string>, note: string) => {
      const value = String(person[field]).trim().toLowerCase();
      if (value === "" || bad.has(field)) return;
      const first = seen[field].get(value);
      if (first !== undefined) {
        issues.push({ row, field, message: `The same as person ${first + 1} in this list` });
      } else if (known.has(value)) issues.push({ row, field, message: note });
      else seen[field].set(value, row);
    };
    unique(
      "wallet",
      taken.wallets,
      "Already in your workforce or invited. To send a new invitation, open their record",
    );
    unique("staffNumber", taken.staffNumbers, "Someone here already has this number");
  });
  return issues;
}

/** A file to fill in. The example shows the format, and has a wallet no import accepts. */
export const TEMPLATE: readonly (readonly string[])[] = [
  FIELDS.map((field) => FIELD_LABELS[field]),
  [
    "Example Person",
    "0x (their own wallet address)",
    "Employee",
    "Designer",
    "Product",
    "E-001",
    "person@example.com",
    "Full time",
    "2026-01-31",
    "Monthly",
    "2500",
    "Month",
  ],
];
