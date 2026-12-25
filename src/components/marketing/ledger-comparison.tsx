import type { ReactNode } from "react";
import { ConfidentialAmount } from "@/components/product/confidential-amount";
import { cn } from "@/lib/utils";
import { PreviewFrame } from "./preview-frame";
import { SAMPLE_TOKEN, samplePayments } from "./sample-data";

const { address, amount } = samplePayments[0]!;

/** The same salary as a block explorer would list it, paid the ordinary way and confidentially. */
export function LedgerComparison() {
  return (
    <PreviewFrame
      note="Simplified explorer entries with sample data"
      className="grid sm:grid-cols-2"
    >
      <Entry title="Ordinary token transfer" className="border-b sm:border-r sm:border-b-0">
        <ConfidentialAmount symbol="USDC" decimals={6} value={{ status: "revealed", amount }} />
      </Entry>
      <Entry title="CONFPAY transfer">
        <ConfidentialAmount {...SAMPLE_TOKEN} value={{ status: "sealed" }} />
      </Entry>
    </PreviewFrame>
  );
}

function Entry({
  title,
  children,
  className,
}: {
  title: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("p-5 sm:p-7", className)}>
      <h3 className="font-medium">{title}</h3>
      <dl className="mt-5 space-y-3 text-sm">
        <Row term="From">0xc4d8…5b70</Row>
        <Row term="To">{address}</Row>
        <Row term="Time">31 Dec 2026, 09:00</Row>
      </dl>
      <p className="mt-6 text-sm text-muted-foreground">Amount</p>
      <p className="mt-1 font-display text-3xl font-semibold tracking-tight">{children}</p>
    </div>
  );
}

function Row({ term, children }: { term: string; children: ReactNode }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="text-muted-foreground">{term}</dt>
      <dd className="font-mono text-[0.8125rem]">{children}</dd>
    </div>
  );
}
