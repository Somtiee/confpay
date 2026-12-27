"use client";

import { LockKeyhole, Unlock } from "lucide-react";
import type { Address } from "viem";
import { payrollToken } from "@/blockchain/network";
import { useHoldings } from "@/blockchain/use-confidential-money";
import { ConfidentialAmount } from "@/components/product/confidential-amount";
import { Button } from "@/components/ui/button";
import { useReveal } from "@/features/money/use-reveal";
import { WalletRequired } from "@/features/money/wallet-required";
import { formatTokenAmount } from "@/lib/token-amount";

/**
 * What the treasury holds next to what a run needs. The balance is encrypted for the treasury
 * wallet, so only that wallet can open it, here in the browser. CONFPAY's server never can.
 */
export function TreasuryBalance({ address, needed }: { address: string; needed: bigint }) {
  return (
    <div className="space-y-3 text-sm">
      <h2 className="font-sans font-semibold">Does the treasury hold enough?</h2>
      <WalletRequired address={address} name="the treasury wallet" reason="see its balance">
        <Balance address={address as Address} needed={needed} />
      </WalletRequired>
    </div>
  );
}

function Balance({ address, needed }: { address: Address; needed: bigint }) {
  const { open, asking, problem, reveal, hide } = useReveal();
  const { balance, hasConfidential } = useHoldings(address, open);
  const { decimals, symbol } = payrollToken;
  const held = hasConfidential === false ? 0n : open ? balance.data : undefined;
  return (
    <div className="space-y-3">
      <ConfidentialAmount
        symbol={symbol}
        decimals={decimals}
        value={
          held !== undefined
            ? { status: "revealed", amount: held }
            : asking || (open && balance.isFetching)
              ? { status: "decrypting" }
              : { status: "sealed" }
        }
        className="text-lg font-semibold"
      />
      {held !== undefined ? (
        <p role="status" className={held >= needed ? "text-success" : "text-warning"}>
          {held >= needed
            ? `Enough for this run, with ${formatTokenAmount(held - needed, decimals)} left.`
            : `${formatTokenAmount(needed - held, decimals)} short. Shield more before you pay.`}
        </p>
      ) : (
        <p className="text-xs text-muted-foreground">
          {problem
            ? `${problem.title}. ${problem.description}`
            : open && balance.isError
              ? "The balance could not be opened. Try again in a moment."
              : "Encrypted. Opening it takes a free signature from the treasury wallet, and it stays on this device."}
        </p>
      )}
      {hasConfidential === false ? null : (
        <Button
          variant="outline"
          size="sm"
          disabled={asking}
          onClick={() => (open ? hide() : void reveal())}
        >
          {open ? <LockKeyhole aria-hidden /> : <Unlock aria-hidden />}
          {asking ? "Sign in your wallet…" : open ? "Hide balance" : "Open balance"}
        </Button>
      )}
    </div>
  );
}
