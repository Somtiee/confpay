"use client";

import { useEffect, useState } from "react";
import type { ConfidentialValue } from "@/components/product/confidential-amount";
import { Payslip } from "@/components/product/payslip";
import { Button } from "@/components/ui/button";
import { PreviewFrame } from "./preview-frame";
import { SAMPLE_TOKEN, samplePayments } from "./sample-data";

const { amount } = samplePayments[0]!;

const ACTIONS: Record<ConfidentialValue["status"], string> = {
  sealed: "Decrypt with wallet",
  decrypting: "Decrypting…",
  denied: "Decrypt with wallet",
  revealed: "Hide amount",
};

/** A payslip that opens the way a real one will, with the wallet and relayer simulated. */
export function PayslipDemo() {
  const [status, setStatus] = useState<"sealed" | "decrypting" | "revealed">("sealed");

  useEffect(() => {
    if (status !== "decrypting") return;
    const timer = setTimeout(() => setStatus("revealed"), 1300);
    return () => clearTimeout(timer);
  }, [status]);

  return (
    <PreviewFrame note="Try it: sample data, no wallet needed" className="p-5 sm:p-7">
      <Payslip
        period="December 2026"
        from="Sample Studio"
        paidOn="31 December 2026"
        reference="0x9c3e…f1a4"
        value={status === "revealed" ? { status, amount } : { status }}
        {...SAMPLE_TOKEN}
      />
      <Button
        variant={status === "revealed" ? "outline" : "accent"}
        className="mt-6 w-full"
        aria-disabled={status === "decrypting"}
        onClick={() =>
          setStatus((current) =>
            current === "sealed" ? "decrypting" : current === "revealed" ? "sealed" : current,
          )
        }
      >
        {ACTIONS[status]}
      </Button>
    </PreviewFrame>
  );
}
