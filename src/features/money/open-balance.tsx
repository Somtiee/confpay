"use client";

import { Eye, EyeOff, RotateCw } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { Address } from "viem";
import { moneyProblem } from "@/blockchain/payment-problem";
import { ConfidentialProvider } from "@/blockchain/providers";
import { useHoldings } from "@/blockchain/use-confidential-money";
import type { ConfidentialValue } from "@/components/product/confidential-amount";
import { Button } from "@/components/ui/button";
import type { Access } from "./access-state";
import { BalanceFace } from "./balance-card";
import { useHideWhenAway } from "./use-hide-when-away";
import { useReveal } from "./use-reveal";

/** Opens the balance as soon as it is there: whoever put it there had just asked for that. */
export default function OpenBalance({ address }: { address: string }) {
  return (
    <ConfidentialProvider>
      <Balance owner={address as Address} />
    </ConfidentialProvider>
  );
}

function Balance({ owner }: { owner: Address }) {
  const { open, asking, problem: refused, reveal, hide } = useReveal();
  const { hasConfidential, balance, unreachable, refresh } = useHoldings(owner, open);
  const asked = useRef(false);
  useEffect(() => {
    if (asked.current || hasConfidential !== true) return;
    asked.current = true;
    void reveal();
  }, [hasConfidential, reveal]);
  const [covered, setCovered] = useState(false);
  const cover = () => {
    hide();
    setCovered(true);
  };
  const uncover = async () => {
    setCovered(false);
    return reveal();
  };
  useHideWhenAway(open, cover);

  if (hasConfidential === false) {
    return <BalanceFace value="nothing" state="encrypted" />;
  }
  const problem =
    refused ??
    (open && balance.error ? moneyProblem(balance.error) : null) ??
    (unreachable && hasConfidential === undefined
      ? { title: "We could not reach BNB testnet", description: "Try again in a moment." }
      : null);
  const shown = open && balance.data !== undefined && !balance.isError;
  const state: Access = problem
    ? "unavailable"
    : shown
      ? "available"
      : open
        ? "decrypting"
        : asking || !covered
          ? "asking"
          : "encrypted";
  const value: ConfidentialValue = shown
    ? { status: "revealed", amount: balance.data }
    : { status: state === "decrypting" ? "decrypting" : "sealed" };

  const retry = async () => {
    await refresh();
    if (await uncover()) await balance.refetch();
  };
  return (
    <BalanceFace value={value} state={state}>
      {problem ? (
        <div role="alert" className="mb-4 text-sm">
          <p className="font-medium">{problem.title}</p>
          <p className="text-muted-foreground">{problem.description}</p>
        </div>
      ) : null}
      {problem ? (
        <Button variant="outline" onClick={retry}>
          <RotateCw aria-hidden /> Try again
        </Button>
      ) : shown ? (
        <Button variant="outline" onClick={cover}>
          <EyeOff aria-hidden /> Hide balance
        </Button>
      ) : state === "encrypted" ? (
        <Button variant="accent" onClick={uncover}>
          <Eye aria-hidden /> Open balance
        </Button>
      ) : (
        <Button disabled>{state === "asking" ? "Sign in your wallet…" : "Decrypting…"}</Button>
      )}
    </BalanceFace>
  );
}
