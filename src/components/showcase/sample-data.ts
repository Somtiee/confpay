import type { TransactionRecord } from "@/components/product/transaction-centre";

/**
 * One invented company, used by every demonstration. Nothing here is a real person, wallet or
 * payment, and everything that shows it sits in a SampleFrame or carries a SampleTag.
 */
export const SAMPLE_TOKEN = { symbol: "cUSDC", decimals: 6 } as const;
export const SAMPLE_COMPANY = { name: "Sample Studio", address: "0xc4d8…5b70" } as const;

const units = (whole: number) => BigInt(whole) * 1_000_000n;

export type SamplePerson = {
  id: string;
  name: string;
  detail: string;
  kind: "employee" | "contractor";
  address: string;
  /** This month, in base units. */
  amount: bigint;
  /** Last month, or null for someone new. */
  previous: bigint | null;
};

const person = (
  id: string,
  name: string,
  detail: string,
  kind: SamplePerson["kind"],
  address: string,
  amount: number,
  previous: number | null,
): SamplePerson => ({
  id,
  name,
  detail,
  kind,
  address,
  amount: units(amount),
  previous: previous === null ? null : units(previous),
});

export const samplePeople = [
  person("amara", "Amara Obi", "Product designer", "employee", "0x7a1c…04e2", 4250, 4250),
  person("jonas", "Jonas Weber", "Backend engineer", "employee", "0x19fb…c7d0", 6100, 6100),
  person("tomas", "Tomás Rivera", "Support lead", "employee", "0x42be…9f13", 3900, 3900),
  person("priya", "Priya Nair", "Support specialist", "employee", "0x5d07…b26a", 3400, 3400),
  person("mei", "Mei Tanaka", "Illustrator", "contractor", "0xe05d…81a9", 1875, 1800),
  person("lena", "Lena Fischer", "Brand designer", "contractor", "0x8c33…2f5e", 2400, 1200),
  person("kofi", "Kofi Mensah", "Video editor", "contractor", "0xb91a…6d04", 950, null),
] as const satisfies readonly SamplePerson[];

/** Paid in November, and not in December's plan. */
export const sampleLeaver = { id: "idris", name: "Idris Bello", previous: units(1100) } as const;

export const sampleContractors = samplePeople.filter(({ kind }) => kind === "contractor");
export const sampleTotal = samplePeople.reduce((sum, { amount }) => sum + amount, 0n);

export const samplePayment = {
  payer: SAMPLE_COMPANY,
  recipient: samplePeople[0],
  amount: samplePeople[0].amount,
  ...SAMPLE_TOKEN,
};

/** Monthly payroll cost: employees, then contractors. */
export const samplePayrollHistory = {
  series: ["Employees", "Contractors"],
  data: [
    { label: "Jul", values: [14250, 2900] },
    { label: "Aug", values: [14250, 3350] },
    { label: "Sep", values: [17650, 2400] },
    { label: "Oct", values: [17650, 3800] },
    { label: "Nov", values: [17650, 4100] },
    { label: "Dec", values: [17650, 5225] },
  ],
} as const;

const payee = (index: number) => {
  const { name, detail, address, amount } = samplePeople[index]!;
  return { payee: { name, detail, address }, amount };
};

/** One of each thing that can happen to a payment. No hashes: none of these took place. */
export const sampleTransactions: readonly TransactionRecord[] = [
  {
    id: "t1",
    ...payee(4),
    run: "December contractors",
    status: "confirming",
    stage: 4,
    at: "Just now",
    hash: null,
  },
  {
    id: "t2",
    ...payee(5),
    run: "December contractors",
    status: "underfunded",
    stage: 4,
    at: "2 min ago",
    hash: null,
    failure: {
      title: "The transfer went through but moved nothing",
      detail:
        "The treasury's confidential balance was lower than the amount. The token contract does not refuse such a transfer, it moves zero, so CONFPAY checks what arrived.",
      next: "Add funds to the treasury, then try this payment again. It has not been paid.",
      retry: true,
    },
  },
  {
    id: "t3",
    ...payee(6),
    run: "December contractors",
    status: "awaiting-approval",
    stage: 0,
    at: "12 min ago",
    hash: null,
  },
  {
    id: "t4",
    ...payee(3),
    run: "December salaries",
    status: "failed",
    stage: 2,
    at: "1 h ago",
    hash: null,
    failure: {
      title: "The request was declined in the wallet",
      detail: "The payer closed the signature request, so nothing was sent to the network.",
      next: "Start this payment again when you are ready to sign.",
      retry: true,
    },
  },
  {
    id: "t5",
    ...payee(0),
    run: "December salaries",
    status: "paid",
    stage: 6,
    at: "1 h ago",
    hash: null,
  },
  {
    id: "t6",
    ...payee(1),
    run: "December salaries",
    status: "paid",
    stage: 6,
    at: "1 h ago",
    hash: null,
  },
  {
    id: "t7",
    ...payee(2),
    run: "December salaries",
    status: "paid",
    stage: 6,
    at: "1 h ago",
    hash: null,
  },
];
