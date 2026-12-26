import { Check } from "lucide-react";
import type { ReactNode } from "react";
import { Reveal } from "@/components/motion/reveal";
import { ApprovalPanel } from "@/components/product/approval-panel";
import { ConfidentialAmount } from "@/components/product/confidential-amount";
import { PayCard } from "@/components/product/pay-card";
import { SampleTag } from "@/components/product/sample-frame";
import { SAMPLE_COMPANY, SAMPLE_TOKEN, samplePeople } from "@/components/showcase/sample-data";
import { cn } from "@/lib/utils";

/** The employer workspace and the employee portal, side by side and nothing alike. */
export function TwoSides() {
  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1.25fr_1fr]">
      <Side
        title="For the people who run payroll"
        points={[
          "Everyone you pay in one directory, by invitation",
          "Approval rules your owners set",
          "A record of who changed what",
        ]}
      >
        <div className="overflow-hidden stage">
          <p className="border-b px-5 py-3.5 text-sm font-semibold">Waiting for approval</p>
          <ApprovalPanel
            empty={null}
            approvals={[
              {
                id: "1",
                reference: "January salaries",
                payees: 4,
                given: 1,
                required: 2,
                detail: "prepared by a schedule",
              },
              {
                id: "2",
                reference: "December contractors",
                payees: 3,
                given: 2,
                required: 2,
                detail: "drafted with the copilot",
              },
            ]}
          />
        </div>
      </Side>
      <Side
        delay={0.1}
        title="For the people being paid"
        points={[
          "Your pay, and nobody else's",
          "Amounts open with your own wallet",
          "You choose which wallet is paid",
        ]}
      >
        <PayCard
          label="December 2026"
          amount={
            <ConfidentialAmount
              {...SAMPLE_TOKEN}
              className="text-2xl sm:text-3xl"
              value={{ status: "revealed", amount: samplePeople[0].amount }}
            />
          }
          detail={`From ${SAMPLE_COMPANY.name}. Opened on this device.`}
        />
      </Side>
    </div>
  );
}

function Side({
  title,
  points,
  delay,
  children,
}: {
  title: string;
  points: readonly string[];
  delay?: number;
  children: ReactNode;
}) {
  return (
    <Reveal delay={delay} className="flex">
      <div className={cn("flex w-full flex-col gap-8 panel rounded-xl p-6 sm:p-9")}>
        <div>
          <h3 className="max-w-sm text-page">{title}</h3>
          <ul className="mt-5 space-y-2.5">
            {points.map((point) => (
              <li key={point} className="flex gap-3">
                <Check aria-hidden className="mt-1 size-4 shrink-0 text-accent-text" />
                {point}
              </li>
            ))}
          </ul>
        </div>
        <div className="mt-auto">
          {children}
          <SampleTag className="mt-4">Sample data</SampleTag>
        </div>
      </div>
    </Reveal>
  );
}
