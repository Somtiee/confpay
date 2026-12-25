import type { Payment } from "@/components/product/payments-table";

/** Invented people and amounts for the previews on public pages. Every preview says so. */
export const SAMPLE_TOKEN = { symbol: "cUSDC", decimals: 6 } as const;

const units = (whole: number) => BigInt(whole) * 1_000_000n;

export const samplePayments: readonly Payment[] = [
  {
    id: "amara",
    name: "Amara Obi",
    role: "Product designer",
    type: "Employee",
    address: "0x7a1c…04e2",
    amount: units(4250),
    status: "paid",
  },
  {
    id: "jonas",
    name: "Jonas Weber",
    role: "Backend engineer",
    type: "Employee",
    address: "0x19fb…c7d0",
    amount: units(6100),
    status: "paid",
  },
  {
    id: "mei",
    name: "Mei Tanaka",
    role: "Illustrator",
    type: "Contractor",
    address: "0xe05d…81a9",
    amount: units(1875),
    status: "confirming",
  },
  {
    id: "tomas",
    name: "Tomás Rivera",
    role: "Support lead",
    type: "Employee",
    address: "0x42be…9f13",
    amount: units(3900),
    status: "encrypting",
  },
];

export const sampleTotal = samplePayments.reduce((sum, { amount }) => sum + amount, 0n);

/** Monthly payroll cost: employees, then contractors. */
export const samplePayrollHistory = {
  series: ["Employees", "Contractors"],
  data: [
    { label: "Jul", values: [11800, 2400] },
    { label: "Aug", values: [11800, 1650] },
    { label: "Sep", values: [13100, 2900] },
    { label: "Oct", values: [13100, 1200] },
    { label: "Nov", values: [14250, 2350] },
    { label: "Dec", values: [14250, 1875] },
  ],
} as const;
