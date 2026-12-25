"use client";

import { useReducedMotion } from "motion/react";
import { type ReactNode, useEffect, useState } from "react";
import { ConfidentialAmount } from "@/components/product/confidential-amount";
import { PaymentsTable } from "@/components/product/payments-table";
import { AnimatedNumber } from "@/components/ui/animated-number";
import { TabsContent, Tabs } from "@/components/ui/tabs";
import { employerModules, modulesByWorkspace } from "@/config/modules";
import { cn } from "@/lib/utils";
import { PayrollChart } from "./payroll-chart";
import { PreviewFrame } from "./preview-frame";
import { SAMPLE_TOKEN, samplePayments, sampleTotal } from "./sample-data";

const AUDIENCES = [
  { value: "public", label: "Everyone else" },
  { value: "organisation", label: "Your organisation" },
] as const;
type Audience = (typeof AUDIENCES)[number]["value"];

const CAPTIONS: Record<Audience, string> = {
  public: "The blockchain shows which wallets were paid. It does not show names or amounts.",
  organisation: "The people who run payroll see names, roles and every amount.",
};

/** The employer workspace as two audiences see it. It opens sealed, then unseals itself once. */
export function WorkspacePreview() {
  const [audience, setAudience] = useState<Audience>("public");
  const [touched, setTouched] = useState(false);
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    if (touched || reducedMotion) return;
    const timer = setTimeout(() => setAudience("organisation"), 1800);
    return () => clearTimeout(timer);
  }, [touched, reducedMotion]);

  return (
    <Tabs
      label="Who is looking"
      tabs={AUDIENCES}
      value={audience}
      onValueChange={(next) => {
        setTouched(true);
        setAudience(next);
      }}
      listClassName="flex w-full sm:inline-flex sm:w-auto"
    >
      <p className="mt-3 mb-5 min-h-12 max-w-3xl text-muted-foreground lg:min-h-6">
        {CAPTIONS[audience]}
      </p>
      {/* One panel whose contents change, so the amounts can animate between the two views. */}
      <TabsContent value={audience} forceMount key="panel">
        <PreviewFrame className="flex shadow-overlay">
          <ul
            aria-hidden
            className="hidden w-56 shrink-0 space-y-0.5 border-r bg-subtle p-3 text-sm text-muted-foreground lg:block"
          >
            <li className="px-3 pt-2 pb-4 font-medium text-foreground">Sample Studio</li>
            {modulesByWorkspace.employer.main.map(({ label, icon: Icon, href }) => (
              <li
                key={href}
                className={cn(
                  "flex h-9 items-center gap-3 rounded-sm px-3",
                  href === employerModules.overview.href &&
                    "bg-surface font-medium text-foreground shadow-card",
                )}
              >
                <Icon className="size-4" />
                {label}
              </li>
            ))}
          </ul>
          <div className="flex min-w-0 flex-1 flex-col">
            <dl className="grid grid-cols-2 border-b sm:grid-cols-3">
              <Figure
                term="December payroll"
                className="col-span-2 border-b sm:col-span-1 sm:border-b-0"
              >
                <ConfidentialAmount
                  {...SAMPLE_TOKEN}
                  value={
                    audience === "organisation"
                      ? { status: "revealed", amount: sampleTotal }
                      : { status: "sealed" }
                  }
                />
              </Figure>
              <Figure term="Payments in this run" className="border-r sm:border-l">
                <AnimatedNumber value={samplePayments.length} />
              </Figure>
              <Figure term="Next run">
                {audience === "organisation" ? "31 January" : "Not on-chain"}
              </Figure>
            </dl>
            <div className="grid flex-1 xl:grid-cols-[1.55fr_1fr]">
              <div className="min-w-0 xl:border-r">
                <PaymentsTable
                  caption="December pay run"
                  payments={samplePayments}
                  audience={audience}
                  {...SAMPLE_TOKEN}
                />
              </div>
              <div className="border-t p-4 sm:p-5 xl:border-t-0">
                <PayrollChart sealed={audience === "public"} />
              </div>
            </div>
          </div>
        </PreviewFrame>
      </TabsContent>
    </Tabs>
  );
}

function Figure({
  term,
  children,
  className,
}: {
  term: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("p-4 sm:p-5", className)}>
      <dt className="text-sm text-muted-foreground">{term}</dt>
      <dd className="mt-1.5 font-display text-xl font-semibold tracking-tight sm:text-2xl">
        {children}
      </dd>
    </div>
  );
}
