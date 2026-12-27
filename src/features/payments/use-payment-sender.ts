"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { Hex } from "viem";
import { moneyProblem, type Problem, wasCancelled, wasNotSent } from "@/blockchain/payment-problem";
import { useConfidentialWallet } from "@/blockchain/use-confidential-money";
import type { PaymentStatus } from "@/components/product/payment-status";
import { sameAddress } from "@/lib/address";
import { submitAction } from "@/lib/submit-action";
import {
  checkTransfer,
  recordTransfer,
  releaseTransfer,
  settleTransfer,
  startTransfer,
} from "./actions";
import type { TransferState } from "./progress";

/** What this tab is doing right now. Everything else on a page comes from the database. */
export type Live = "unlocking" | "starting" | "encrypting" | "signing" | "confirming" | "checking";

export const LIVE: Record<Live, { stage: number; status?: PaymentStatus; label: string }> = {
  unlocking: { stage: 0, label: "Sign in your wallet to open the treasury balance" },
  starting: { stage: 0, label: "Checking the approval and the recipient's wallet" },
  encrypting: { stage: 1, status: "encrypting", label: "Encrypting the amount on this device" },
  signing: { stage: 2, status: "sending", label: "Confirm the payment in your wallet" },
  confirming: { stage: 4, status: "confirming", label: "Waiting for the network to record it" },
  checking: {
    stage: 4,
    status: "confirming",
    label: "Decrypting what arrived, to compare it with what is owed",
  },
};
const PAUSE_MS = 2_000;
const PATIENCE = 30;
const pause = () => new Promise((resolve) => setTimeout(resolve, PAUSE_MS));

export type Sendable = {
  id: string;
  name: string;
  address: string;
  amount: bigint;
  transfer: TransferState | null;
};

/**
 * Sends authorised payments from the treasury's wallet, one at a time. A single payment and a whole
 * pay run both go through here. The token has no transfer to several people, so each person takes a
 * transaction, and a confirmation in the wallet, of their own.
 */
export function usePaymentSender() {
  const wallet = useConfidentialWallet();
  const router = useRouter();
  const [live, setLive] = useState<{ item: string; step: Live } | null>(null);
  const [problem, setProblem] = useState<Problem | null>(null);

  useEffect(() => {
    if (!live) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [live]);

  const say = (title: string, description: string) => setProblem({ title, description });

  /** Asks the server until it has found the transaction on chain. It decides, not this browser. */
  const settle = async (id: string, hash?: string) => {
    for (let attempt = 0; attempt < PATIENCE; attempt++) {
      const result = await submitAction(settleTransfer(id, hash));
      if (result && !result.ok) {
        say("We could not check the transaction", result.message);
        return null;
      }
      if (result?.data === "confirmed" || result?.data === "reverted") return result.data;
      await pause();
    }
    say("Still waiting", "The network has not recorded it yet. This page keeps looking.");
    return null;
  };

  /** Compares what moved with what was owed: a transfer the balance cannot cover moves zero. */
  const compare = async (item: Sendable, id: string, encryptedAmount: Hex) => {
    setLive({ item: item.id, step: "checking" });
    const right = (await wallet.transferredAmount(encryptedAmount)) === item.amount;
    const checked = await submitAction(checkTransfer(id, right));
    if (checked && !checked.ok) say("We could not save the check", checked.message);
    return right && checked?.ok === true;
  };

  /** Runs one task with the wallet open. True only when it ended with the person paid. */
  const attempt = async (item: Sendable, task: () => Promise<boolean>) => {
    setProblem(null);
    let paid = false;
    try {
      if (!(await wallet.isUnlocked())) {
        setLive({ item: item.id, step: "unlocking" });
        await wallet.unlock();
      }
      paid = await task();
    } catch (error) {
      setProblem(moneyProblem(error));
    }
    router.refresh();
    setLive(null);
    return paid;
  };

  const send = (item: Sendable) =>
    attempt(item, async () => {
      setLive({ item: item.id, step: "starting" });
      const started = await submitAction(startTransfer(item.id));
      if (!started) return false;
      if (!started.ok) {
        say("This payment cannot be sent", started.message);
        return false;
      }
      const { id, from, to } = started.data;
      const amount = BigInt(started.data.amount);
      // The server says what to send, and the person agreed to what is on this page.
      if (amount !== item.amount || !sameAddress(to, item.address)) {
        await submitAction(releaseTransfer(id, true));
        say("This payment changed", "Reload the page and check it again.");
        return false;
      }

      let asked = false;
      let hash: Hex | undefined;
      try {
        const sent = await wallet.pay({ from, to, amount }, (at) => {
          setLive({ item: item.id, step: at.step });
          if (at.step === "signing") asked = true;
          if (at.step === "confirming") {
            hash = at.hash;
            void submitAction(recordTransfer(id, at.hash));
          }
        });
        if ((await settle(id, sent.hash)) !== "confirmed") return false;
        return await compare(item, id, sent.encryptedAmount);
      } catch (error) {
        const nothingSent = !hash && (!asked || wasNotSent(error));
        if (nothingSent || wasCancelled(error)) await submitAction(releaseTransfer(id, true));
        else if (hash) await settle(id, hash);
        throw error;
      }
    });

  return {
    live,
    problem,
    send,
    /** For a transfer that arrived while nobody was there to open the amount. */
    check: (item: Sendable) =>
      attempt(item, () => compare(item, item.transfer!.id, item.transfer!.encryptedAmount as Hex)),
    /** For a transaction this page lost sight of, once someone has found its hash. */
    lookUp: async (item: Sendable, hash: string) => {
      setProblem(null);
      setLive({ item: item.id, step: "confirming" });
      await settle(item.transfer!.id, hash);
      router.refresh();
      setLive(null);
    },
    /** Gives an attempt up. The server refuses while it could still arrive. */
    release: async (item: Sendable) => {
      setProblem(null);
      const result = await submitAction(releaseTransfer(item.transfer!.id, false));
      if (result && !result.ok) say("Not yet", result.message);
      router.refresh();
    },
  };
}

/** The server finds it on chain by itself; this makes it look. */
export async function lookForTransfer(id: string, onSettled: () => void) {
  const result = await settleTransfer(id);
  if (result.ok && result.data !== "waiting") onSettled();
  return result.ok ? result.data : "waiting";
}
