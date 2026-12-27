"use client";

import { LoaderCircle, PenLine } from "lucide-react";
import { useState, useTransition } from "react";
import { useSignTypedData } from "wagmi";
import { walletError } from "@/blockchain/wallet-error";
import { ActionButton } from "@/components/action-button";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { WalletRequired } from "@/features/money/wallet-required";
import { submitAction } from "@/lib/submit-action";
import { authorisePayment, cancelPayment, decidePayment, prepareAuthorisation } from "./actions";

export function DecisionButtons({
  id,
  mayDecide,
  mayCancel,
}: {
  id: string;
  mayDecide: boolean;
  mayCancel: boolean;
}) {
  const [cancelling, setCancelling] = useState(false);
  if (cancelling) {
    return (
      <div className="space-y-3">
        <p className="text-sm text-muted-foreground">
          Cancel this payment? It can never be sent after that. To pay them later, prepare a new
          one.
        </p>
        <div className="flex flex-wrap gap-2">
          <ActionButton
            variant="danger"
            action={() => cancelPayment(id)}
            onDone={() => setCancelling(false)}
            pendingLabel="Cancelling…"
          >
            Yes, cancel it
          </ActionButton>
          <Button type="button" variant="ghost" autoFocus onClick={() => setCancelling(false)}>
            Keep it
          </Button>
        </div>
      </div>
    );
  }
  return (
    <div className="flex flex-wrap gap-2">
      {mayDecide ? (
        <>
          <ActionButton
            variant="accent"
            action={() => decidePayment(id, true)}
            pendingLabel="Approving…"
          >
            Approve
          </ActionButton>
          <ActionButton
            variant="outline"
            action={() => decidePayment(id, false)}
            pendingLabel="Rejecting…"
          >
            Reject
          </ActionButton>
        </>
      ) : null}
      {mayCancel ? (
        <Button type="button" variant="ghost" onClick={() => setCancelling(true)}>
          Cancel payment
        </Button>
      ) : null}
    </div>
  );
}

/** The appointed person's signature for one approved payment. It moves nothing and costs nothing. */
export function AuthorisePayment({ id, wallet }: { id: string; wallet: string }) {
  const sign = useSignTypedData();
  const [step, setStep] = useState<"idle" | "signing" | "verifying">("idle");
  const [problem, setProblem] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  const stop = (message: string | null) => {
    setProblem(message);
    setStep("idle");
  };
  const run = async () => {
    setProblem(null);
    setStep("signing");
    const prepared = await submitAction(prepareAuthorisation(id));
    if (!prepared?.ok) return stop(prepared?.message ?? null);
    let signature: string;
    try {
      signature = await sign.mutateAsync(prepared.data);
    } catch (error) {
      const { title, description } = walletError(error);
      return stop(`${title}. ${description}`);
    }
    setStep("verifying");
    startTransition(async () => {
      const result = await submitAction(authorisePayment(id, signature));
      stop(!result || result.ok ? null : result.message);
    });
  };

  return (
    <WalletRequired address={wallet} name="the wallet you signed in with" reason="authorise this">
      <div className="space-y-4">
        {problem ? (
          <Alert role="alert" variant="danger">
            {problem}
          </Alert>
        ) : null}
        <Button variant="accent" disabled={step !== "idle"} onClick={run}>
          {step === "idle" ? (
            <PenLine aria-hidden />
          ) : (
            <LoaderCircle aria-hidden className="animate-spin" />
          )}
          <span aria-live="polite">
            {
              {
                idle: "Authorise payment",
                signing: "Sign in your wallet…",
                verifying: "Verifying…",
              }[step]
            }
          </span>
        </Button>
      </div>
    </WalletRequired>
  );
}
