"use client";

import { Sparkles } from "lucide-react";
import { motion } from "motion/react";
import { useEffect, useState } from "react";
import { ConfidentialAmount } from "@/components/product/confidential-amount";
import { Person } from "@/components/product/person";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusBadge } from "@/components/ui/status-badge";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { PreviewFrame } from "./preview-frame";
import { SAMPLE_TOKEN } from "./sample-data";

type Example = {
  value: string;
  label: string;
  instruction: string;
  lines: readonly { name: string; reason: string; amount: bigint }[];
  question: string;
};

const EXAMPLES: readonly Example[] = [
  {
    value: "contractors",
    label: "Contractors",
    instruction: "Pay the design contractors for December. Mei did 25 hours, Lena did 40.",
    lines: [
      { name: "Mei Tanaka", reason: "25 hours at 75.00", amount: 1_875_000_000n },
      { name: "Lena Fischer", reason: "40 hours at 60.00", amount: 2_400_000_000n },
    ],
    question: "Lena's rate ends on 31 December. Is it the same for January?",
  },
  {
    value: "bonus",
    label: "Team bonus",
    instruction: "Give everyone in support a 500 year-end bonus.",
    lines: [
      { name: "Tomás Rivera", reason: "Year-end bonus", amount: 500_000_000n },
      { name: "Priya Nair", reason: "Year-end bonus", amount: 500_000_000n },
    ],
    question: "Priya joined on 1 December. Should they get the full amount?",
  },
];

/** Two scripted exchanges with the copilot, up to the point where a person takes over. */
export function CopilotDemo() {
  const [selected, setSelected] = useState(EXAMPLES[0]!.value);

  return (
    <Tabs
      label="Example instruction"
      tabs={EXAMPLES}
      value={selected}
      onValueChange={setSelected}
      listClassName="mb-4"
    >
      {EXAMPLES.map((example) => (
        <TabsContent key={example.value} value={example.value}>
          <Exchange example={example} />
        </TabsContent>
      ))}
    </Tabs>
  );
}

function Exchange({ example: { instruction, lines, question } }: { example: Example }) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setReady(true), 1100);
    return () => clearTimeout(timer);
  }, []);
  const total = lines.reduce((sum, { amount }) => sum + amount, 0n);

  return (
    <PreviewFrame note="Scripted example with sample data" className="p-4 sm:p-6">
      <p className="ml-auto w-fit max-w-[85%] rounded-md rounded-br-xs bg-muted px-4 py-3">
        {instruction}
      </p>
      <div className="mt-5 flex min-h-9 items-center gap-2.5">
        <Sparkles aria-hidden className="size-4 text-accent-text" />
        <p className="mr-auto text-sm font-medium">Payout Copilot</p>
        <StatusBadge tone={ready ? "neutral" : "progress"}>
          {ready ? "Draft, awaiting review" : "Drafting"}
        </StatusBadge>
      </div>
      <div className="mt-2 min-h-62">
        {ready ? (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
          >
            <ul className="divide-y rounded-md border px-4 text-sm">
              {lines.map(({ name, reason, amount }) => (
                <li key={name} className="flex items-center justify-between gap-3 py-3">
                  <Person name={name} detail={reason} />
                  <ConfidentialAmount
                    {...SAMPLE_TOKEN}
                    value={{ status: "revealed", amount }}
                    className="font-medium"
                  />
                </li>
              ))}
              <li className="flex justify-between gap-3 py-3 font-medium">
                Total
                <ConfidentialAmount
                  {...SAMPLE_TOKEN}
                  value={{ status: "revealed", amount: total }}
                />
              </li>
            </ul>
            <p className="mt-4 rounded-md bg-accent-soft px-4 py-3 text-sm text-accent-text">
              {question}
            </p>
          </motion.div>
        ) : (
          <Skeleton className="h-44" />
        )}
      </div>
    </PreviewFrame>
  );
}
