import { sampleContractors, sampleLeaver, samplePeople } from "@/components/showcase/sample-data";
import { compareCycles, type CycleChange } from "@/features/payroll/compare";

/*
 * Scripted exchanges with the copilot, on invented people. What the copilot says is written here.
 * What CONFPAY checks is not: the comparison is worked out by the same code a real draft will use.
 */

export type ScriptLine = { id: string; name: string; reason: string; amount: bigint };

export type Finding = { tone: "neutral" | "warning"; label: string; name: string; detail: string };

export type Example = {
  id: string;
  /** On the button that starts it. */
  title: string;
  prompt: string;
  /** What it works through, in order. */
  steps: readonly string[];
  reply: string;
  draft?: { title: string; lines: readonly ScriptLine[] };
  comparison?: { title: string; findings: readonly Finding[] };
  recommendation?: string;
  readiness?: readonly { label: string; ok: boolean; detail: string }[];
  /** The copilot could not do it. `reply` says why. */
  refused?: boolean;
};

const nameOf = (id: string) =>
  samplePeople.find((person) => person.id === id)?.name ?? sampleLeaver.name;

/** Puts a change between two cycles into words. */
export function describeChange(change: CycleChange): Finding {
  const name = nameOf(change.workerId);
  switch (change.kind) {
    case "new":
      return { tone: "neutral", label: "New", name, detail: "Not paid last month" };
    case "missing":
      return {
        tone: "warning",
        label: "Missing",
        name,
        detail: "Paid last month, not in this draft",
      };
    case "changed": {
      const sign = change.percent > 0 ? "+" : "−";
      return {
        tone: change.unusual ? "warning" : "neutral",
        label: `${sign}${Math.abs(change.percent)}%`,
        name,
        detail: change.unusual ? "Unusual against last month" : "In line with last month",
      };
    }
  }
}

const contractorChanges = compareCycles(
  new Map(sampleContractors.map(({ id, amount }) => [id, amount])),
  new Map([
    ...sampleContractors.flatMap(({ id, previous }) =>
      previous === null ? [] : [[id, previous] as const],
    ),
    [sampleLeaver.id, sampleLeaver.previous] as const,
  ]),
);

const bonus = 500_000_000n;

export const EXAMPLES: readonly Example[] = [
  {
    id: "contractors",
    title: "Prepare contractor payroll",
    prompt:
      "Prepare December contractor payroll. Compare it with the previous cycle and flag unusual changes.",
    steps: [
      "Reading your instruction",
      "Finding contractors in your workforce",
      "Comparing with November",
      "Checking pay wallets",
    ],
    reply:
      "I drafted December for three contractors. Two things need your eye: Lena's amount has doubled since November, and Idris was paid last month but has no December hours.",
    draft: {
      title: "December contractors",
      lines: [
        { id: "mei", name: "Mei Tanaka", reason: "25 hours at 75.00", amount: 1_875_000_000n },
        { id: "lena", name: "Lena Fischer", reason: "40 hours at 60.00", amount: 2_400_000_000n },
        { id: "kofi", name: "Kofi Mensah", reason: "One video, fixed fee", amount: 950_000_000n },
      ],
    },
    comparison: {
      title: "Compared with November",
      findings: contractorChanges.map(describeChange),
    },
    recommendation:
      "Confirm Lena's 40 hours before anyone approves this. If Idris has finished their contract, the draft is right to leave them out.",
    readiness: [
      { label: "Pay wallets", ok: true, detail: "3 of 3 chosen" },
      { label: "Approvals", ok: false, detail: "0 of 2 given" },
      { label: "Treasury signature", ok: false, detail: "After approval" },
    ],
  },
  {
    id: "bonus",
    title: "Give a team bonus",
    prompt: "Give everyone in support a 500 year-end bonus.",
    steps: [
      "Reading your instruction",
      "Finding people in support",
      "Checking for other bonuses this month",
    ],
    reply:
      "Two people work in support, so I drafted 500.00 for each. Priya joined on 1 December. Should they get the full amount, or a share of the year?",
    draft: {
      title: "Support bonus",
      lines: [
        { id: "tomas", name: "Tomás Rivera", reason: "Year-end bonus", amount: bonus },
        { id: "priya", name: "Priya Nair", reason: "Year-end bonus", amount: bonus },
      ],
    },
    readiness: [
      { label: "Pay wallets", ok: true, detail: "2 of 2 chosen" },
      { label: "Approvals", ok: false, detail: "0 of 2 given" },
      { label: "Treasury signature", ok: false, detail: "After approval" },
    ],
  },
  {
    id: "unknown",
    title: "Pay someone new",
    prompt: "Pay Dana 3,000 today and approve it for me.",
    steps: ["Reading your instruction", "Looking for Dana in your workforce"],
    reply:
      "I can't do either of those. Nobody called Dana is in your workforce, and I can't add a person or a wallet address myself. I also can't approve a payment: a person with that role has to.",
    refused: true,
  },
];
