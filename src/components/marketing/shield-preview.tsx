import { ArrowDown } from "lucide-react";
import { ConfidentialAmount } from "@/components/product/confidential-amount";
import { PreviewFrame } from "./preview-frame";
import { SAMPLE_TOKEN } from "./sample-data";

/** Moving a public stablecoin into its confidential form: the deposit shows, the balance does not. */
export function ShieldPreview() {
  return (
    <PreviewFrame className="p-5 sm:p-7">
      <p className="text-sm text-muted-foreground">You deposit, in public</p>
      <ConfidentialAmount
        symbol="USDC"
        decimals={6}
        value={{ status: "revealed", amount: 50_000_000_000n }}
        className="mt-1 font-display text-3xl font-semibold tracking-tight"
      />
      <div className="my-6 flex items-center gap-4" aria-hidden>
        <span className="h-px flex-1 bg-border" />
        <span className="flex size-10 items-center justify-center rounded-full bg-accent-soft text-accent-text">
          <ArrowDown className="size-4" />
        </span>
        <span className="h-px flex-1 bg-border" />
      </div>
      <p className="text-sm text-muted-foreground">Your confidential balance, as others see it</p>
      <ConfidentialAmount
        {...SAMPLE_TOKEN}
        value={{ status: "sealed" }}
        className="mt-1 font-display text-3xl font-semibold tracking-tight"
      />
    </PreviewFrame>
  );
}
