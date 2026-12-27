"use client";

import {
  ArrowDownToLine,
  ArrowUpFromLine,
  Eye,
  EyeOff,
  FlaskConical,
  RotateCw,
} from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { type ReactNode, useState } from "react";
import { type Address, formatEther } from "viem";
import { useConnection } from "wagmi";
import { chain, payrollToken } from "@/blockchain/network";
import { NetworkIndicator } from "@/blockchain/network-status";
import { moneyProblem, type Problem } from "@/blockchain/payment-problem";
import { useConfidentialWallet, useHoldings } from "@/blockchain/use-confidential-money";
import {
  ConfidentialAmount,
  type ConfidentialValue,
} from "@/components/product/confidential-amount";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useToast } from "@/components/ui/toast";
import { sameAddress } from "@/lib/address";
import { formatTokenAmount } from "@/lib/token-amount";
import { type Direction, MoveMoneyDialog } from "./move-money-dialog";
import { PrivacyFacts } from "./privacy-facts";
import { useReveal } from "./use-reveal";
import { WalletRequired } from "./wallet-required";

const { symbol, decimals } = payrollToken;
const TEST_MONEY = 1_000_000_000n;
/** Roughly what a handful of confidential transfers cost on the testnet. */
const LOW_GAS = 200_000_000_000_000n;

/**
 * What one wallet holds, sealed until its owner opens it, and the ways money moves in and out of the
 * confidential balance. Used for the treasury and for the wallet someone is paid to.
 */
export function HoldingsPanel({
  address,
  name,
  title,
  mayShield,
}: {
  address: string;
  name: string;
  title: string;
  /** The treasury fills its confidential balance. People who are paid only ever empty theirs. */
  mayShield: boolean;
}) {
  const owner = address as Address;
  const [asked, setAsked] = useState(false);
  const connected = useConnection().address;
  // What the owner opened is sealed again as soon as their wallet is gone.
  const reveal = asked && sameAddress(connected, address);
  const holdings = useHoldings(owner, reveal);
  const { gas, publicBalance, hasConfidential, balance } = holdings;

  const lowOnGas = gas !== undefined && gas < LOW_GAS;
  const value: ConfidentialValue =
    reveal && balance.data !== undefined
      ? { status: "revealed", amount: balance.data }
      : reveal && balance.isFetching
        ? { status: "decrypting" }
        : { status: "sealed" };

  return (
    <Card className="overflow-hidden">
      <div className="grid *:min-w-0 lg:grid-cols-[1.25fr_1fr]">
        <div className="p-5 sm:p-7">
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
            <h2 className="font-sans text-sm font-semibold">{title}</h2>
            <a
              href={`${chain.blockExplorers.default.url}/address/${address}`}
              target="_blank"
              rel="noreferrer"
              className="font-mono text-xs break-all text-muted-foreground underline underline-offset-4"
            >
              {address}
              <span className="sr-only"> on the block explorer, opens in a new tab</span>
            </a>
          </div>
          <p className="mt-6 text-sm text-muted-foreground">Confidential balance</p>
          <div className="mt-1 font-display text-2xl font-semibold tracking-tight sm:text-4xl">
            {hasConfidential === false ? (
              <span className="tabular-nums">
                0.00 <span className="text-[0.8em] text-muted-foreground">{symbol}</span>
              </span>
            ) : (
              <ConfidentialAmount
                value={value}
                symbol={symbol}
                decimals={decimals}
                className="whitespace-normal"
              />
            )}
          </div>
          <p className="mt-2 text-sm text-muted-foreground">
            {hasConfidential === false
              ? "Nothing has been shielded or received here yet."
              : "Encrypted on the blockchain. Only this wallet can open it."}
          </p>
          <div className="mt-6">
            <WalletRequired
              address={address}
              name={name}
              reason={mayShield ? "open its balance and move money" : "open its balance"}
            >
              <Controls
                owner={owner}
                mayShield={mayShield}
                revealed={reveal}
                setRevealed={setAsked}
                holdings={holdings}
              />
            </WalletRequired>
          </div>
        </div>
        <dl className="divide-y border-t bg-subtle/60 text-sm lg:border-t-0 lg:border-l">
          <Fact term="Public test USDC" note="Anyone can read this">
            {publicBalance === undefined ? "…" : formatTokenAmount(publicBalance, decimals)}
          </Fact>
          <Fact
            term="Test BNB for network fees"
            note={
              !mayShield
                ? "Only needed to unshield. Being paid is free"
                : lowOnGas
                  ? "Running low. Each transaction needs a little"
                  : "Anyone can read this"
            }
            warn={mayShield && lowOnGas}
          >
            {gas === undefined ? "…" : Number(formatEther(gas)).toFixed(4)}
          </Fact>
          <div className="px-5 py-3 sm:px-7">
            <dt className="text-xs text-muted-foreground">Your wallet</dt>
            <dd>
              <NetworkIndicator className="mt-1.5 text-sm" />
            </dd>
          </div>
          {holdings.unreachable ? (
            <div className="px-5 py-4 sm:px-7">
              <Alert role="alert" variant="danger">
                We could not reach BNB testnet.{" "}
                <button
                  type="button"
                  className="font-medium underline underline-offset-4"
                  onClick={holdings.refresh}
                >
                  Try again
                </button>
              </Alert>
            </div>
          ) : null}
        </dl>
      </div>
      <PrivacyFacts className="border-t px-5 py-4 sm:px-7" />
    </Card>
  );
}

function Fact({
  term,
  note,
  warn = false,
  children,
}: {
  term: string;
  note: string;
  warn?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-4 px-5 py-4 sm:px-7">
      <dt>
        <span className="block font-medium">{term}</span>
        <span className={warn ? "text-xs text-warning" : "text-xs text-muted-foreground"}>
          {note}
        </span>
      </dt>
      <dd className="font-medium tabular-nums">{children}</dd>
    </div>
  );
}

/** Only rendered while the owner's wallet is connected. */
function Controls({
  owner,
  mayShield,
  revealed,
  setRevealed,
  holdings: { publicBalance, hasConfidential, balance, refresh },
}: {
  owner: Address;
  mayShield: boolean;
  revealed: boolean;
  setRevealed: (revealed: boolean) => void;
  holdings: ReturnType<typeof useHoldings>;
}) {
  const wallet = useConfidentialWallet();
  const access = useReveal();
  const toast = useToast();
  const [moving, setMoving] = useState<Direction | null>(null);
  const [busy, setBusy] = useState<"minting" | "resuming" | null>(null);
  const [failure, setFailure] = useState<Problem | null>(null);
  const pending = useQuery({
    queryKey: ["holdings", owner, "unfinished"],
    queryFn: () => wallet.pendingUnshield(),
  });
  const problem =
    failure ?? access.problem ?? (revealed && balance.error ? moneyProblem(balance.error) : null);

  const attempt = async (what: "minting" | "resuming", task: () => Promise<string>) => {
    setBusy(what);
    setFailure(null);
    try {
      toast({ tone: "success", title: await task() });
    } catch (error) {
      setFailure(moneyProblem(error));
    }
    await refresh();
    setBusy(null);
  };
  const mint = () =>
    attempt("minting", async () => {
      await wallet.mintTestMoney(owner, TEST_MONEY);
      return "1,000 test USDC added";
    });
  const resume = (hash: `0x${string}`) =>
    attempt("resuming", async () => {
      await wallet.resumeUnshield(hash);
      return "Unshield finished";
    });

  return (
    <div className="space-y-4">
      {problem ? (
        <Alert role="alert" variant="danger">
          <p className="font-medium">{problem.title}</p>
          <p>{problem.description}</p>
        </Alert>
      ) : null}
      {pending.data ? (
        <Alert role="status">
          <p className="font-medium">An unshield stopped halfway</p>
          <p>The money has left the confidential balance and is waiting for its second step.</p>
          <Button
            size="sm"
            variant="outline"
            className="mt-3"
            disabled={busy !== null}
            onClick={() => resume(pending.data!)}
          >
            {busy === "resuming" ? "Finishing…" : "Finish it"}
          </Button>
        </Alert>
      ) : null}
      <div className="flex flex-wrap gap-2">
        {hasConfidential ? (
          <Button
            variant={mayShield ? "outline" : "accent"}
            disabled={access.asking || (revealed && balance.isFetching)}
            onClick={async () => {
              if (revealed && !balance.isError) return setRevealed(false);
              if (await access.reveal()) {
                setRevealed(true);
                if (balance.isError) await balance.refetch();
              }
            }}
          >
            {revealed && !balance.isError ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
            {access.asking
              ? "Sign in your wallet…"
              : revealed && balance.isFetching
                ? "Decrypting…"
                : revealed && !balance.isError
                  ? "Hide balance"
                  : "Open balance"}
          </Button>
        ) : null}
        {mayShield ? (
          <Button variant="accent" disabled={!publicBalance} onClick={() => setMoving("shield")}>
            <ArrowDownToLine aria-hidden /> Shield
          </Button>
        ) : null}
        {hasConfidential ? (
          <Button variant="outline" onClick={() => setMoving("unshield")}>
            <ArrowUpFromLine aria-hidden /> Unshield
          </Button>
        ) : null}
        {mayShield ? (
          <Button variant="outline" disabled={busy !== null} onClick={mint}>
            {busy === "minting" ? (
              <RotateCw aria-hidden className="animate-spin" />
            ) : (
              <FlaskConical aria-hidden />
            )}
            {busy === "minting" ? "Confirm in your wallet…" : "Get test USDC"}
          </Button>
        ) : null}
      </div>
      {moving ? (
        <MoveMoneyDialog
          direction={moving}
          available={
            moving === "shield" ? publicBalance : revealed ? (balance.data ?? undefined) : undefined
          }
          onClose={() => setMoving(null)}
          onMoved={async () => {
            await refresh();
            await pending.refetch();
          }}
        />
      ) : null}
    </div>
  );
}
