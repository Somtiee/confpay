"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { Address, Hex } from "viem";
import { payrollToken } from "@/blockchain/network";
import {
  moneyProblem,
  type Problem,
  problemCode,
  wasCancelled,
  wasDeclined,
  wasNotSent,
} from "@/blockchain/payment-problem";
import { useConfidentialWallet } from "@/blockchain/use-confidential-money";
import { sameAddress } from "@/lib/address";
import { submitAction } from "@/lib/submit-action";
import { formatTokenAmount } from "@/lib/token-amount";
import {
  checkTransfer,
  markTransfer,
  recordTransfer,
  releaseTransfer,
  settleTransfer,
  startTransfer,
} from "./actions";
import type { ExecutionState } from "./execution-state";
import type { TransferState } from "./progress";

/** What this tab is doing right now. Everything else on a page comes from the database. */
export type Live =
  "unlocking" | "funding" | "starting" | "encrypting" | "signing" | "confirming" | "checking";

export const LIVE: Record<Live, { stage: number; state: ExecutionState; label: string }> = {
  unlocking: {
    stage: 0,
    state: "WALLET_CONNECTED",
    label: "Sign in your wallet to open the treasury balance",
  },
  funding: {
    stage: 0,
    state: "WALLET_CONNECTED",
    label: "Checking that the treasury holds enough",
  },
  starting: {
    stage: 0,
    state: "WALLET_CONNECTED",
    label: "Checking the approval and the recipient's wallet",
  },
  encrypting: {
    stage: 1,
    state: "PREPARING_ENCRYPTED_INPUT",
    label: "Encrypting the amount on this device",
  },
  signing: { stage: 2, state: "AWAITING_SIGNATURE", label: "Confirm the payment in your wallet" },
  confirming: {
    stage: 4,
    state: "CONFIRMING",
    label: "Sent. Waiting for the network to record it for good",
  },
  checking: {
    stage: 4,
    state: "CONFIRMING",
    label: "Decrypting what arrived, to compare it with what is owed",
  },
};
const PAUSE_MS = 2_000;
const PATIENCE = 30;
const pause = (ms = PAUSE_MS) => new Promise((resolve) => setTimeout(resolve, ms));

export type Sendable = {
  id: string;
  name: string;
  address: string;
  amount: bigint;
  transfer: TransferState | null;
};

/** The server also finds a transaction it was never told about, but this is how it knows at once. */
async function report(id: string, hash: Hex) {
  for (let attempt = 0; attempt < 5; attempt++) {
    const result = await submitAction(recordTransfer(id, hash)).catch(() => null);
    if (result?.ok) return;
    await pause(500 * 2 ** attempt);
  }
}

/**
 * Sends authorised payments from the treasury's wallet, one at a time. A single payment and a whole
 * pay run both go through here. The token has no transfer to several people, so each person takes a
 * transaction, and a confirmation in the wallet, of their own.
 */
export function usePaymentSender(treasury: string) {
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
      const state = result?.data.state;
      if (state === "confirmed" || state === "reverted" || state === "replaced") return state;
      await pause();
    }
    say(
      "Still waiting",
      "The network has not recorded it yet. We keep looking, even if you close this page.",
    );
    return null;
  };

  /** Compares what moved with what was owed: a transfer the balance cannot cover moves zero. */
  const compare = async (item: Sendable, id: string, encryptedAmount: Hex) => {
    setLive({ item: item.id, step: "checking" });
    const right = (await wallet.transferredAmount(encryptedAmount)) === item.amount;
    const checked = await submitAction(checkTransfer(id, right));
    if (checked && !checked.ok) say("We could not save the check", checked.message);
    else if (!right) {
      setProblem({
        title: "Another amount moved",
        description: `${item.name} was not paid what is owed. The confidential balance was probably too low.`,
        needsShielding: true,
      });
    }
    return right && checked?.ok === true;
  };

  const unlock = async (item: string) => {
    if (await wallet.isUnlocked()) return;
    setLive({ item, step: "unlocking" });
    await wallet.unlock();
  };

  /** Runs one task and cleans up after it. True only when it ended well. */
  const attempt = async (task: () => Promise<boolean>) => {
    setProblem(null);
    let good = false;
    try {
      good = await task();
    } catch (error) {
      setProblem(moneyProblem(error));
    }
    router.refresh();
    setLive(null);
    return good;
  };

  /** Pays one person. The caller has shown who and how much, and been told to go ahead. */
  const send = (item: Sendable) =>
    attempt(async () => {
      await unlock(item.id);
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
        await submitAction(
          releaseTransfer(id, { because: "not_asked", problem: "payment_changed" }),
        );
        say("This payment changed", "Reload the page and check it again.");
        return false;
      }

      let asked = false;
      let hash: Hex | undefined;
      let reported: Promise<void> | undefined;
      try {
        const sent = await wallet.pay({ from, to, amount }, (at) => {
          setLive({ item: item.id, step: at.step });
          if (at.step === "confirming") {
            hash = at.hash;
            reported = report(id, at.hash);
            return;
          }
          if (at.step === "signing") asked = true;
          // Only for people to read. Paying does not wait for it.
          submitAction(markTransfer(id, at.step)).catch(() => {});
        });
        await reported;
        if ((await settle(id, sent.hash)) !== "confirmed") return false;
        return await compare(item, id, sent.encryptedAmount);
      } catch (error) {
        const problem = problemCode(error);
        const stop = (because: "declined" | "not_asked" | "replaced") =>
          submitAction(releaseTransfer(id, { because, ...(problem && { problem }) }));
        if (wasCancelled(error)) {
          await reported;
          await stop("replaced");
        } else if (hash) {
          await reported;
          await settle(id, hash);
        } else if (wasDeclined(error)) await stop("declined");
        else if (!asked || wasNotSent(error)) await stop("not_asked");
        // Anything else: the wallet was asked, and only the blockchain can tell what it did.
        throw error;
      }
    });

  return {
    live,
    problem,
    send,
    /**
     * Whether the treasury can cover everything that is about to be sent. Without this, the first
     * payment it cannot cover would go through on chain, cost a fee and move nothing.
     */
    fund: (first: Sendable, needed: bigint) =>
      attempt(async () => {
        await unlock(first.id);
        setLive({ item: first.id, step: "funding" });
        const held = await wallet.balance(treasury as Address);
        if (held >= needed) return true;
        const short = formatTokenAmount(needed - held, payrollToken.decimals);
        setProblem({
          title: "The treasury does not hold enough",
          description: `It is ${short} ${payrollToken.symbol} short for this. Nothing was sent. Shield more${needed > first.amount ? ", or pay people one at a time" : " first"}.`,
          needsShielding: true,
        });
        return false;
      }),
    /** For a transfer that arrived while nobody was there to open the amount. */
    check: (item: Sendable) =>
      attempt(async () => {
        await unlock(item.id);
        return compare(item, item.transfer!.id, item.transfer!.encryptedAmount as Hex);
      }),
    /** For a transaction this page lost sight of, once someone has found its hash. */
    lookUp: async (item: Sendable, attemptId: string, hash: string) => {
      setProblem(null);
      setLive({ item: item.id, step: "confirming" });
      await settle(attemptId, hash);
      router.refresh();
      setLive(null);
    },
    /** Gives an attempt up. The server refuses while it could still arrive. */
    release: async (attemptId: string) => {
      setProblem(null);
      const result = await submitAction(releaseTransfer(attemptId, null));
      if (result && !result.ok) say("Not yet", result.message);
      router.refresh();
    },
  };
}

/** The server finds it on chain by itself; this makes it look now. True when something changed. */
export async function lookForTransfer(id: string): Promise<boolean> {
  const result = await settleTransfer(id);
  return result.ok && result.data.state !== "waiting";
}
