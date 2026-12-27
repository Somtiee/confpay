import { describe, expect, it } from "vitest";
import { applyRows, checkRows, mappingProblem, readFile, template, toRows } from "./import";
import type { Candidate } from "./queries";
import { toCsv } from "@/lib/csv";

const TOKEN = { symbol: "cUSDCMock", decimals: 6 };
const wallet = (last: string) => `0x${last.padStart(40, "0")}`;
const person = (id: string, name: string, changes: Partial<Candidate> = {}): Candidate => ({
  id,
  name,
  detail: "Designer",
  classification: "employee",
  payState: "ready",
  staffNumber: `E-${id}`,
  email: `${id}@example.com`,
  wallet: wallet(id),
  ...changes,
});
const people = [
  person("1", "Ada Stone"),
  person("2", "Ben Cole", { payState: "no_wallet" }),
  person("3", "Sam Lee"),
  person("4", "Sam Lee", { classification: "contractor" }),
];

function read(text: string) {
  const result = readFile(text);
  if (!result.ok) throw new Error(result.message);
  const rows = toRows(result.file, result.mapping, people);
  const issues = checkRows(rows, people, TOKEN).map((own) => own.map(({ message }) => message));
  return { ...result, rows, issues };
}

describe("reading a file of amounts", () => {
  it("recognises common titles and leaves the rest unused", () => {
    const { mapping } = read("Employee ID,Net pay,Office,Currency\nE-1,100,Lagos,cUSDCMock");
    expect(mapping).toEqual(["staffNumber", "base", null, "asset"]);
  });

  it("refuses what is not a table", () => {
    expect(readFile("")).toMatchObject({ ok: false });
    expect(readFile("Name,Amount")).toMatchObject({ ok: false });
    expect(readFile('Name,Amount\n"Ada,100')).toMatchObject({ ok: false });
    const long = `Name,Amount\n${"Ada,1\n".repeat(501)}`;
    expect(readFile(long)).toMatchObject({ ok: false, message: expect.stringContaining("501") });
  });

  it("asks for a column that names people and one with amounts", () => {
    expect(mappingProblem(["name", null])).toMatch(/amounts/);
    expect(mappingProblem([null, "base"])).toMatch(/who each row is for/);
    expect(mappingProblem(["name", "base", "base"])).toMatch(/same thing/);
    expect(mappingProblem(["email", "bonus"])).toBeNull();
  });
});

describe("matching rows to people", () => {
  it("finds people by number, email, wallet or name, whatever the case", () => {
    const by = (title: string, value: string) =>
      read(`${title},Amount\n${value},5`).rows[0]!.workerId;
    expect(by("Staff number", "e-1")).toBe("1");
    expect(by("Email", "2@EXAMPLE.com")).toBe("2");
    expect(by("Wallet", wallet("3").toUpperCase().replace("0X", "0x"))).toBe("3");
    expect(by("Name", "ada stone")).toBe("1");
  });

  it("does not choose between two people with one name, or invent one", () => {
    const { rows, issues } = read("Name,Amount\nSam Lee,5\nZed,5\n,5");
    expect(rows.map(({ workerId }) => workerId)).toEqual([null, null, null]);
    expect(issues[0]![0]).toMatch(/more than one person/);
    expect(issues[2]![0]).toMatch(/nobody/i);
  });

  it("prefers a number over a name that would be ambiguous", () => {
    expect(read("Name,Staff number,Amount\nSam Lee,E-4,5").rows[0]!.workerId).toBe("4");
  });
});

describe("checking rows", () => {
  it("finds the same person twice, another wallet, and another asset", () => {
    const { issues } = read(
      `Staff number,Wallet,Amount,Asset\nE-1,,5,cUSDCMock\nE-1,,5,\nE-3,${wallet("9")},5,\nE-4,,5,USDT`,
    );
    expect(issues).toEqual([
      [],
      ["Ada Stone is in row 2 already"],
      [expect.stringContaining("another wallet")],
      ["Asks for USDT, and only cUSDCMock can be paid"],
    ]);
  });

  it("never drops or repairs a bad amount", () => {
    const { issues } = read('Staff number,Amount\nE-1,-5\nE-2,abc\nE-3,\nE-4,"1,5"');
    expect(issues[0]).toEqual(["Has an amount that cannot be paid"]);
    expect(issues[1]).toEqual(["Cannot be paid yet", "Has an amount that cannot be paid"]);
    expect(issues[2]).toEqual(["Needs an amount"]);
    expect(issues[3]).toEqual(["Has an amount that cannot be paid"]);
  });

  it("only warns about someone without a wallet: they may choose one before payday", () => {
    const { file, mapping } = read("Staff number,Amount\nE-2,5");
    expect(checkRows(toRows(file, mapping, people), people, TOKEN)).toEqual([
      [{ code: "cannot_be_paid", level: "warning", message: "Cannot be paid yet" }],
    ]);
  });
});

it("puts amounts into a run, adds who was not in it and leaves the others alone", () => {
  const { rows } = read("Staff number,Amount,Bonus,Reason\nE-1,150,20,Overtime\nE-3,75,,");
  const before = toRows(
    {
      titles: [],
      rows: [
        ["E-1", "100"],
        ["E-2", "90"],
      ],
    },
    ["staffNumber", "base"],
    people,
  );
  const run = applyRows(applyRows([], before, people), rows, people);
  expect(run.map(({ workerId, base, bonus, note }) => [workerId, base, bonus, note])).toEqual([
    ["1", "150", "20", "Overtime"],
    ["2", "90", "", ""],
    ["3", "75", "", ""],
  ]);
});

it("offers a file that it can read back", () => {
  const filled = template(people, TOKEN.symbol).map((row, index) =>
    index === 0 ? row : row.map((cell, column) => (column === 3 ? "10" : cell)),
  );
  const { rows, issues } = read(toCsv(filled));
  expect(rows.map(({ workerId }) => workerId)).toEqual(["1", "2", "3", "4"]);
  expect(issues.flat()).toEqual(["Cannot be paid yet"]);
});
