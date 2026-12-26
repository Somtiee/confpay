"use client";

import { Check } from "lucide-react";
import { useEffect, useState } from "react";
import { ConfidentialAmount } from "@/components/product/confidential-amount";
import { PayCard } from "@/components/product/pay-card";
import { SampleTag } from "@/components/product/sample-frame";
import { SAMPLE_COMPANY, SAMPLE_TOKEN, samplePeople } from "@/components/showcase/sample-data";

const POINTS = [
  "Signing in is a message, not a transaction. It costs nothing.",
  "CONFPAY never asks for a private key or recovery phrase.",
  "Your wallet says who you are. Your employer decides what you can open.",
];

/** Beside the sign-in form on wide screens: what a wallet opens here, and what it does not risk. */
export function AuthAside() {
  const [opened, setOpened] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setOpened(true), 1400);
    return () => clearTimeout(timer);
  }, []);
  return (
    <div className="mx-auto w-full max-w-md">
      <p className="font-display text-title font-semibold text-balance">
        Your pay, sealed until you open it.
      </p>
      <PayCard
        className="mt-10"
        label="December 2026"
        amount={
          <ConfidentialAmount
            {...SAMPLE_TOKEN}
            value={
              opened ? { status: "revealed", amount: samplePeople[0].amount } : { status: "sealed" }
            }
          />
        }
        detail={`From ${SAMPLE_COMPANY.name}`}
      />
      <SampleTag className="mt-4">Sample data</SampleTag>
      <ul className="mt-10 space-y-3 text-sm">
        {POINTS.map((point) => (
          <li key={point} className="flex gap-3">
            <Check aria-hidden className="mt-0.5 size-4 shrink-0 text-accent-text" />
            {point}
          </li>
        ))}
      </ul>
    </div>
  );
}
