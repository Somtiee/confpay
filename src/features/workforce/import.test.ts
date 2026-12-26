import { describe, expect, it } from "vitest";
import { toCsv } from "@/lib/csv";
import { nobody, type PersonToAdd } from "./fields";
import { MAX_ROWS, readPeople, reviewPeople, TEMPLATE } from "./import";

const wallet = (n: number) => `0x${String(n).padStart(40, "0")}`;
const person = (n: number, changes: Partial<PersonToAdd> = {}): PersonToAdd => ({
  ...nobody,
  fullName: `Person ${n}`,
  wallet: wallet(n),
  ...changes,
});
const read = (text: string) => {
  const file = readPeople(text);
  if (!file.ok) throw new Error(file.message);
  return file;
};

describe("reading a file", () => {
  it("understands the titles and words people use", () => {
    const { people, columns } = read(
      `Employee Name;WALLET_ADDRESS;Worker type;Team;Salary;Per;Shoe size\nAda;${wallet(1)};Freelancer;Design;1,200.50;Monthly;38`,
    );
    expect(people).toEqual([
      {
        ...nobody,
        fullName: "Ada",
        wallet: wallet(1),
        classification: "contractor",
        department: "Design",
        payAmount: "1,200.50",
        payUnit: "month",
      },
    ]);
    expect(columns.at(-1)).toEqual({ title: "Shoe size", field: null });
    expect(reviewPeople(people)).toEqual([]);
  });

  it.each([
    ["", /no people/],
    ["Name,Wallet,Type", /no people/],
    ["Name,Type\nAda,Employee", /column for "Wallet"/],
    ["Name,Full name,Wallet,Type\nAda,Ada,x,Employee", /Two columns look like "Name"/],
    ['Name,Wallet,Type\n"Ada,x,Employee', /never closed/],
    [`Name,Wallet,Type\n${"Ada,x,Employee\n".repeat(MAX_ROWS + 1)}`, /at most 500/],
  ])("refuses %j", (text, message) => {
    const file = readPeople(text);
    expect(file.ok).toBe(false);
    expect(file.ok ? "" : file.message).toMatch(message);
  });

  it("reads its own template, whose example cannot be imported by accident", () => {
    const { people, columns } = read(toCsv(TEMPLATE));
    expect(columns.every(({ field }) => field !== null)).toBe(true);
    expect(reviewPeople(people).map(({ field }) => field)).toEqual(["wallet"]);
  });
});

describe("checking people", () => {
  it("says what is wrong with each value, and drops nothing", () => {
    const { people } = read(
      [
        "Name,Wallet,Type,Email,Basis,Start date,Pay amount,Pay per",
        `,0x12,Boss,nope,Sometimes,31/01/2026,-5,Fortnight`,
        `Ben,${wallet(2)},Employee,,,2026-02-31,100,`,
      ].join("\n"),
    );
    const issues = reviewPeople(people);
    expect(
      issues
        .filter(({ row }) => row === 0)
        .map(({ field }) => field)
        .sort(),
    ).toEqual([
      "classification",
      "contactEmail",
      "employmentBasis",
      "fullName",
      "payAmount",
      "payUnit",
      "startDate",
      "wallet",
    ]);
    expect(issues.filter(({ row }) => row === 1).map(({ field }) => field)).toEqual([
      "startDate",
      "payUnit",
    ]);
  });

  it("finds duplicates in the list and with who is already there", () => {
    const checksummed = "0x52908400098527886E0F7030069857D2E4169EE7";
    const issues = reviewPeople(
      [
        person(1, { wallet: checksummed, staffNumber: "E-1" }),
        person(2, { wallet: checksummed.toLowerCase().replace("0X", "0x"), staffNumber: "e-1" }),
        person(3),
        person(4, { staffNumber: "E-9" }),
      ],
      { wallets: new Set([wallet(3)]), staffNumbers: new Set(["e-9"]) },
    );
    expect(issues.map(({ row, field }) => [row, field])).toEqual([
      [1, "wallet"],
      [1, "staffNumber"],
      [2, "wallet"],
      [3, "staffNumber"],
    ]);
  });
});
