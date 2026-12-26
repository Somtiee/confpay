"use client";

import { LockKeyhole, Unlock } from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";
import type { ConfidentialValue } from "@/components/product/confidential-amount";
import { PaymentReceipt } from "@/components/product/payment-receipt";
import { Payslip } from "@/components/product/payslip";
import { SampleFrame } from "@/components/product/sample-frame";
import { Button } from "@/components/ui/button";
import { SAMPLE_COMPANY, SAMPLE_TOKEN, samplePeople } from "./sample-data";

const { address, amount } = samplePeople[0];

/** An invented document whose amount can be opened. No wallet is asked: it is a demonstration. */
function Openable({
  title,
  children,
}: {
  title: string;
  children: (value: ConfidentialValue) => ReactNode;
}) {
  const [status, setStatus] = useState<"sealed" | "decrypting" | "revealed">("sealed");
  useEffect(() => {
    if (status !== "decrypting") return;
    const timer = setTimeout(() => setStatus("revealed"), 1200);
    return () => clearTimeout(timer);
  }, [status]);
  const open = status === "revealed";

  return (
    <SampleFrame
      title={title}
      note="An example, not your pay"
      action={
        <Button
          size="sm"
          variant="outline"
          aria-disabled={status === "decrypting"}
          onClick={() => setStatus(open ? "sealed" : "decrypting")}
        >
          {open ? <LockKeyhole aria-hidden /> : <Unlock aria-hidden />}
          {open ? "Hide amount" : status === "decrypting" ? "Opening…" : "Open amount"}
        </Button>
      }
      className="bg-[radial-gradient(34rem_18rem_at_50%_110%,var(--glow),transparent)] p-5 sm:p-10"
    >
      {children(open ? { status, amount } : { status })}
    </SampleFrame>
  );
}

export function SamplePayslip() {
  return (
    <Openable title="Sample payslip">
      {(value) => (
        <div className="mx-auto max-w-md rounded-lg border bg-raised p-6 shadow-raised">
          <Payslip
            period="December 2026"
            from={SAMPLE_COMPANY.name}
            paidOn="31 December 2026"
            reference="None, it is an example"
            value={value}
            {...SAMPLE_TOKEN}
          />
        </div>
      )}
    </Openable>
  );
}

export function SampleReceipt() {
  return (
    <Openable title="Sample receipt">
      {(value) => (
        <PaymentReceipt
          value={value}
          {...SAMPLE_TOKEN}
          facts={[
            { term: "From", detail: SAMPLE_COMPANY.address, mono: true },
            { term: "To", detail: address, mono: true },
            { term: "Network", detail: "BNB Smart Chain testnet" },
            { term: "Transaction", detail: "None, it is an example" },
          ]}
        />
      )}
    </Openable>
  );
}
