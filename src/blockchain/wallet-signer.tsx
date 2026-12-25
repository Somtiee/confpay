"use client";

import { LoaderCircle } from "lucide-react";
import { type ReactNode, useState, useSyncExternalStore, useTransition } from "react";
import { useConnection, useDisconnect, useSignMessage } from "wagmi";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import type { ActionResult } from "@/lib/action-result";
import { sameAddress } from "@/lib/address";
import { submitAction } from "@/lib/submit-action";
import { ConnectWallet } from "./connect-wallet";
import { NetworkStatus } from "./network-status";
import { walletError } from "./wallet-error";

const subscribe = () => () => {};
/** False on the server and in the first render, which must not depend on the browser's wallets. */
const useHydrated = () =>
  useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );

type Step = "idle" | "preparing" | "signing" | "verifying";
const PROGRESS: Record<Exclude<Step, "idle">, string> = {
  preparing: "Preparing…",
  signing: "Sign in your wallet…",
  verifying: "Verifying…",
};

/**
 * Connects a wallet and has it sign one message from the server: to sign in, to add a wallet or to
 * register a treasury. The server writes the message and checks the signature.
 */
export function WalletSigner({
  label,
  prepare,
  submit,
  onDone,
  known = [],
  knownNote,
}: {
  label: string;
  prepare: (address: string) => Promise<ActionResult<{ message: string }>>;
  submit: (signed: { message: string; signature: string }) => Promise<ActionResult>;
  /** Not called when the action redirects. */
  onDone?: () => void;
  /** Addresses there is no point in signing with again. */
  known?: readonly string[];
  knownNote?: ReactNode;
}) {
  const hydrated = useHydrated();
  const { address, connector, status } = useConnection();
  const disconnect = useDisconnect();
  const sign = useSignMessage();
  const [step, setStep] = useState<Step>("idle");
  const [problem, setProblem] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  if (!hydrated || status === "reconnecting") {
    return (
      <div role="status">
        <span className="sr-only">Looking for wallets…</span>
        <Skeleton className="h-15 w-full" />
        <Skeleton className="mt-2 h-15 w-full" />
      </div>
    );
  }
  if (!address) return <ConnectWallet />;

  const stop = (message: string | null) => {
    setProblem(message);
    setStep("idle");
  };
  const run = async () => {
    setProblem(null);
    setStep("preparing");
    const prepared = await submitAction(prepare(address));
    if (!prepared?.ok) return stop(prepared?.message ?? null);

    setStep("signing");
    const { message } = prepared.data;
    let signature: string;
    try {
      signature = await sign.mutateAsync({ message, account: address });
    } catch (error) {
      const { title, description } = walletError(error);
      return stop(`${title}. ${description}`);
    }

    setStep("verifying");
    // Only this part is a transition: React would hold back the steps above until the end of one.
    startTransition(async () => {
      const result = await submitAction(submit({ message, signature }));
      // Nothing comes back when the action redirects: keep the progress until the page changes.
      if (!result) return;
      stop(result.ok ? null : result.message);
      if (result.ok) onDone?.();
    });
  };

  const isKnown = known.some((other) => sameAddress(other, address));
  const busy = step !== "idle";
  return (
    <div className="animate-fade-in space-y-4">
      <div className="rounded-md border bg-surface p-4">
        <p className="text-sm text-muted-foreground">
          Connected{connector ? ` with ${connector.name}` : ""}
        </p>
        <p className="mt-1 font-mono text-xs break-all">{address}</p>
        <div className="mt-3 border-t pt-3">
          <NetworkStatus />
        </div>
      </div>
      {problem ? (
        <Alert role="alert" variant="danger">
          {problem}
        </Alert>
      ) : null}
      {isKnown && knownNote ? (
        <Alert role="status">{knownNote}</Alert>
      ) : (
        <Button variant="accent" className="w-full" disabled={busy} onClick={run}>
          {busy ? <LoaderCircle aria-hidden className="animate-spin" /> : null}
          <span aria-live="polite">{step === "idle" ? label : PROGRESS[step]}</span>
        </Button>
      )}
      <Button
        variant="ghost"
        className="w-full"
        disabled={busy}
        onClick={() => {
          setProblem(null);
          disconnect.mutate({});
        }}
      >
        Use another wallet
      </Button>
    </div>
  );
}
