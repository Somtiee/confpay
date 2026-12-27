"use client";

import { ArrowRight, Eye, WalletMinimal } from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { type ReactNode, useState } from "react";
import { payrollToken } from "@/blockchain/network";
import {
  ConfidentialAmount,
  type ConfidentialValue,
} from "@/components/product/confidential-amount";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { shortAddress } from "@/lib/address";
import { type Access, AccessState } from "./access-state";
import { WalletRequired } from "./wallet-required";

/** What the balance looks like in each state. It holds nothing itself. */
export function BalanceFace({
  value,
  state,
  children,
}: {
  value: ConfidentialValue | "nothing";
  state: Access;
  children?: ReactNode;
}) {
  return (
    <>
      <div className="mt-5 font-display text-2xl font-semibold tracking-tight sm:text-3xl">
        {value === "nothing" ? (
          <span className="text-muted-foreground">Nothing yet</span>
        ) : (
          <ConfidentialAmount
            value={value}
            symbol={payrollToken.symbol}
            decimals={payrollToken.decimals}
            // A long number drops its symbol to the next line before it leaves a small screen.
            className="whitespace-normal"
          />
        )}
      </div>
      <div className="mt-2">
        {value === "nothing" ? (
          <p className="text-sm text-muted-foreground">This wallet never held any.</p>
        ) : (
          <AccessState state={state} subject="Balance" />
        )}
      </div>
      {children ? <div className="mt-5">{children}</div> : null}
    </>
  );
}

const Waiting = () => (
  <BalanceFace value={{ status: "sealed" }} state="asking">
    <Button disabled>Opening…</Button>
  </BalanceFace>
);
// The code that decrypts is large. It is fetched when someone asks for their balance, not before.
const OpenBalance = dynamic(() => import("./open-balance"), { ssr: false, loading: Waiting });

/**
 * Someone's confidential balance: sealed until they ask, and opened in this browser by the wallet
 * that holds it. Neither CONFPAY nor their employer is given the figure.
 */
export function BalanceCard({
  address,
  className,
}: {
  /** The wallet they are paid to. */
  address: string | null;
  className?: string;
}) {
  const [asked, setAsked] = useState(false);
  return (
    <Card className={className}>
      <div className="flex h-full flex-col p-5 sm:p-6">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-sans text-sm font-semibold">Your confidential balance</h2>
          {address ? (
            <span className="font-mono text-xs text-muted-foreground" title={address}>
              {shortAddress(address)}
            </span>
          ) : null}
        </div>
        {address ? (
          <WalletRequired
            address={address}
            name="the wallet you are paid to"
            reason="open your balance"
            before={<BalanceFace value={{ status: "sealed" }} state="encrypted" />}
          >
            {asked ? (
              <OpenBalance address={address} />
            ) : (
              <BalanceFace value={{ status: "sealed" }} state="encrypted">
                <Button variant="accent" onClick={() => setAsked(true)}>
                  <Eye aria-hidden /> Open balance
                </Button>
              </BalanceFace>
            )}
          </WalletRequired>
        ) : (
          <div className="mt-5 text-sm">
            <p className="flex gap-3 text-muted-foreground">
              <WalletMinimal aria-hidden className="mt-0.5 size-4 shrink-0" />
              You have a balance here once you choose the wallet you are paid to.
            </p>
            <Button asChild variant="accent" className="mt-5">
              <Link href="/app/employee/wallet">
                Choose a wallet <ArrowRight aria-hidden />
              </Link>
            </Button>
          </div>
        )}
        <div className="mt-auto pt-6">
          <p className="border-t pt-4 text-xs text-muted-foreground">
            Test tokens on BNB testnet, with no monetary value.
          </p>
        </div>
      </div>
    </Card>
  );
}
