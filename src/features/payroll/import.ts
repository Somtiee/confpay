import { shortAddress, sameAddress } from "@/lib/address";
import { parseCsv } from "@/lib/csv";
import { type Line, readAllocation } from "./allocation";
import type { Candidate } from "./queries";

/*
 * Turns a spreadsheet of amounts into lines of a run. It never guesses: a row it cannot match to one
 * person, or an amount it cannot read, is a problem to settle before anything is used.
 */

export const MAX_ROWS = 500;

export const IMPORT_FIELDS = [
  { value: "staffNumber", label: "Staff number" },
  { value: "email", label: "Email" },
  { value: "wallet", label: "Wallet" },
  { value: "name", label: "Name" },
  { value: "base", label: "Amount" },
  { value: "bonus", label: "Bonus" },
  { value: "adjustment", label: "Adjustment" },
  { value: "note", label: "Reason" },
  { value: "asset", label: "Asset" },
] as const;
export type ImportField = (typeof IMPORT_FIELDS)[number]["value"];
/** What each column holds, in the order of the file. Null for a column that is not used. */
export type Mapping = readonly (ImportField | null)[];

const ALIASES: Record<ImportField, readonly string[]> = {
  staffNumber: ["staffnumber", "employeeid", "employeenumber", "staffid", "id"],
  email: ["email", "emailaddress", "contactemail"],
  wallet: ["wallet", "walletaddress", "address", "bnbaddress"],
  name: ["name", "fullname", "employee", "employeename", "person", "worker"],
  base: ["amount", "pay", "salary", "regularpay", "netpay", "net", "total"],
  bonus: ["bonus"],
  adjustment: ["adjustment", "correction", "deduction"],
  note: ["reason", "note", "notes", "memo", "description"],
  asset: ["asset", "currency", "token", "coin"],
};
const plain = (text: string) => text.toLowerCase().replace(/[^a-z0-9]/g, "");
/** What people are found by. The first three name one person; a name might not. */
const IDENTITY = ["staffNumber", "email", "wallet", "name"] as const;

export type AmountsFile = { titles: string[]; rows: string[][] };

export function readFile(
  text: string,
): { ok: true; file: AmountsFile; mapping: Mapping } | { ok: false; message: string } {
  const [titles, ...rows] = parseCsv(text) ?? [];
  if (!titles) return { ok: false, message: "This is not a CSV file we can read." };
  if (rows.length === 0) return { ok: false, message: "This file has titles but no rows." };
  if (rows.length > MAX_ROWS) {
    return { ok: false, message: `This file has ${rows.length} rows. Use at most ${MAX_ROWS}.` };
  }
  const taken = new Set<ImportField>();
  const mapping = titles.map((title) => {
    const field = IMPORT_FIELDS.find(({ value }) => ALIASES[value].includes(plain(title)))?.value;
    if (!field || taken.has(field)) return null;
    taken.add(field);
    return field;
  });
  return { ok: true, file: { titles, rows }, mapping };
}

/** What the columns still lack, or null when there is enough to go on. */
export function mappingProblem(mapping: Mapping): string | null {
  const used = mapping.filter((field) => field !== null);
  if (new Set(used).size !== used.length) return "Two columns hold the same thing. Keep one.";
  if (!IDENTITY.some((field) => used.includes(field))) {
    return "Choose the column that says who each row is for.";
  }
  if (!["base", "bonus", "adjustment"].some((field) => used.includes(field as ImportField))) {
    return "Choose the column with the amounts.";
  }
  return null;
}

/** One row, with corrections made on this page. */
export type ImportRow = {
  /** Where it is in the file, counting the titles as the first row. */
  number: number;
  /** The person it is for, once that is clear. */
  workerId: string | null;
  /** What the file calls them. */
  who: string;
  base: string;
  bonus: string;
  adjustment: string;
  note: string;
  asset: string;
  /** The wallet in the file, to compare with their record. */
  wallet: string;
};

export function toRows(
  { rows }: AmountsFile,
  mapping: Mapping,
  people: readonly Candidate[],
): ImportRow[] {
  return rows.map((cells, index) => {
    const value = (field: ImportField) => {
      const column = mapping.indexOf(field);
      return column < 0 ? "" : (cells[column] ?? "").trim();
    };
    // A name is only used when nothing better is there: two people can share one.
    const by = IDENTITY.find((field) => value(field) !== "");
    const wanted = by ? value(by).toLowerCase() : "";
    const matches = by ? people.filter((person) => person[by]?.toLowerCase() === wanted) : [];
    return {
      number: index + 2,
      workerId: matches.length === 1 ? matches[0]!.id : null,
      who: value("name") || (by ? value(by) : ""),
      base: value("base"),
      bonus: value("bonus"),
      adjustment: value("adjustment"),
      note: value("note"),
      asset: value("asset"),
      wallet: value("wallet"),
    };
  });
}

export type RowIssue = {
  code: "nobody" | "twice" | "other_wallet" | "cannot_be_paid" | "asset" | "amount";
  level: "problem" | "warning";
  message: string;
};

/** What is wrong with each row. One problem keeps the whole file from being used. */
export function checkRows(
  rows: readonly ImportRow[],
  people: readonly Candidate[],
  { symbol, decimals }: { symbol: string; decimals: number },
): RowIssue[][] {
  const byId = new Map(people.map((person) => [person.id, person]));
  const first = new Map<string, number>();
  return rows.map((row) => {
    const issues: RowIssue[] = [];
    const add = (code: RowIssue["code"], message: string, level: RowIssue["level"] = "problem") =>
      issues.push({ code, level, message });
    const person = row.workerId ? byId.get(row.workerId) : undefined;
    if (!person) {
      add(
        "nobody",
        row.who === ""
          ? "Says nobody's name, number, email or wallet"
          : "Nobody, or more than one person, matches this",
      );
    } else {
      const earlier = first.get(person.id);
      if (earlier !== undefined) add("twice", `${person.name} is in row ${earlier} already`);
      else first.set(person.id, row.number);
      if (row.wallet && person.wallet && !sameAddress(row.wallet, person.wallet)) {
        add(
          "other_wallet",
          `Has another wallet than the one on record, ${shortAddress(person.wallet)}`,
        );
      }
      if (person.payState !== "ready") add("cannot_be_paid", "Cannot be paid yet", "warning");
    }
    if (row.asset && plain(row.asset) !== plain(symbol)) {
      add("asset", `Asks for ${row.asset}, and only ${symbol} can be paid`);
    }
    const read = readAllocation(row, decimals);
    if (!read.ok) add("amount", read.problem[0]!.toUpperCase() + read.problem.slice(1));
    return issues;
  });
}

/** Puts a checked file into a run. People who are not in the file keep what they had. */
export function applyRows(
  lines: readonly Line[],
  rows: readonly ImportRow[],
  people: readonly Candidate[],
): Line[] {
  const byWorker = new Map(rows.map((row) => [row.workerId, row]));
  const fromRow = ({ base, bonus, adjustment, note }: ImportRow) => ({
    ...{ base, bonus, adjustment, note },
    excluded: null,
    imported: true,
  });
  const known = new Set(lines.map(({ workerId }) => workerId));
  return [
    ...lines.map((line) => {
      const row = byWorker.get(line.workerId);
      return row ? { ...line, ...fromRow(row) } : line;
    }),
    ...people.flatMap(({ id, name, detail, classification, payState }) => {
      const row = byWorker.get(id);
      return row && !known.has(id)
        ? [{ workerId: id, name, detail, classification, payState, ...fromRow(row) }]
        : [];
    }),
  ];
}

/** A file to fill in, with the people it is for. */
export const template = (people: readonly Candidate[], symbol: string): string[][] => [
  ["Name", "Staff number", "Wallet", "Amount", "Bonus", "Adjustment", "Reason", "Asset"],
  ...people.map(({ name, staffNumber, wallet }) => [
    name,
    staffNumber ?? "",
    wallet ?? "",
    ...["", "", "", "", symbol],
  ]),
];
