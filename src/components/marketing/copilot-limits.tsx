import { Ban, Check } from "lucide-react";
import { Reveal } from "@/components/motion/reveal";
import { CopilotActionCard } from "@/components/product/copilot-action-card";
import { CopilotMark } from "@/components/product/copilot-mark";
import { SampleTag } from "@/components/product/sample-frame";
import { StatusBadge } from "@/components/ui/status-badge";
import { EXAMPLES } from "@/features/copilot/script";
import { cn } from "@/lib/utils";

const CAN = [
  "Turn a sentence into a draft pay run",
  "Compare it with the last cycle",
  "Ask when something is unclear",
];
const CANNOT = ["Approve a payment", "Sign, send or hold a key", "Add a person or a wallet"];

const [example] = EXAMPLES;

/** Where the copilot stops. As prominent as what it does, because it is the point of it. */
export function CopilotLimits() {
  return (
    <div className="grid items-center gap-12 lg:grid-cols-[1fr_1.1fr] lg:gap-20">
      <Reveal>
        <CopilotMark working className="size-14 rounded-md p-3.5" />
        <h2 className="mt-8 text-title">
          It drafts. <span className="text-muted-foreground">You decide.</span>
        </h2>
        <p className="mt-5 max-w-prose text-lead text-muted-foreground">
          The AI Payout Copilot does the reading, matching and comparing. What it suggests and what
          CONFPAY has checked are never dressed the same.
        </p>
        <div className="mt-9 grid gap-8 border-t pt-7 sm:grid-cols-2">
          <Limits title="It can" points={CAN} />
          <Limits title="It cannot" points={CANNOT} refused />
        </div>
      </Reveal>
      <Reveal delay={0.1} className="grid gap-3">
        <p className="mb-2 ml-auto max-w-md rounded-lg rounded-br-xs bg-accent px-4 py-3 text-accent-foreground">
          {example!.prompt}
        </p>
        <CopilotActionCard source="verified" title={example!.comparison!.title}>
          <ul className="divide-y px-4">
            {example!.comparison!.findings.map(({ name, label, detail, tone }) => (
              <li key={name} className="flex items-center justify-between gap-3 py-2.5">
                <span>
                  <span className="block font-medium">{name}</span>
                  <span className="block text-xs text-muted-foreground">{detail}</span>
                </span>
                {tone === "warning" ? (
                  <StatusBadge tone="warning">{label}</StatusBadge>
                ) : (
                  <span className="rounded-full bg-muted px-2.5 py-1 text-xs font-medium text-muted-foreground">
                    {label}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </CopilotActionCard>
        <CopilotActionCard source="suggestion" title="Before you approve" index={1}>
          <p className="px-4 py-3">{example!.recommendation}</p>
        </CopilotActionCard>
        <SampleTag className="mt-2 w-fit">Scripted example with sample people</SampleTag>
      </Reveal>
    </div>
  );
}

function Limits({
  title,
  points,
  refused = false,
}: {
  title: string;
  points: readonly string[];
  refused?: boolean;
}) {
  const Icon = refused ? Ban : Check;
  return (
    <div>
      <h3 className="font-sans font-semibold">{title}</h3>
      <ul className="mt-3 space-y-2.5">
        {points.map((point) => (
          <li key={point} className="flex gap-3 text-muted-foreground">
            <Icon
              aria-hidden
              className={cn("mt-1 size-4 shrink-0", refused ? "text-danger" : "text-success")}
            />
            {point}
          </li>
        ))}
      </ul>
    </div>
  );
}
