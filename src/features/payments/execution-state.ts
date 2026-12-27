import type {
  Seen,
  TransferEnd,
  TransferEventKind,
  TransferStatus,
} from "@/server/supabase/database.types";
import type { PaymentState } from "./progress";

/* The names for where a payment is, worked out from what the database holds and nothing else. */

export type AttemptEvent = {
  id: number;
  kind: TransferEventKind;
  at: string;
  /** Null when the server found it on chain by itself. */
  actor: string | null;
  hash: string | null;
  reason: string | null;
};

/** One try at paying one person. */
export type Attempt = {
  id: string;
  number: number;
  status: TransferStatus;
  step: "encrypting" | "signing" | null;
  hash: string | null;
  startedAt: string;
  startedBy: string | null;
  submittedAt: string | null;
  confirmedAt: string | null;
  checkedAt: string | null;
  endedAt: string | null;
  because: TransferEnd | null;
  /** A code for what went wrong in the browser. */
  problem: string | null;
  sentBy: string | null;
  /** In wei. */
  fee: bigint | null;
  lastSeen: Seen | null;
  confirmations: number | null;
  lookedAt: string | null;
  events: AttemptEvent[];
};

export type ExecutionState =
  | "AWAITING_APPROVAL"
  | "APPROVED"
  | "AWAITING_WALLET"
  | "WALLET_CONNECTED"
  | "AUTHORIZATION_VALIDATED"
  | "PREPARING_ENCRYPTED_INPUT"
  | "AWAITING_SIGNATURE"
  | "TRANSACTION_SUBMITTED"
  | "CONFIRMING"
  | "COMPLETED"
  | "REJECTED"
  | "SIGNATURE_CANCELLED"
  | "FAILED"
  | "PARTIALLY_COMPLETED"
  | "TRANSACTION_REPLACED"
  | "PENDING_RECONCILIATION"
  | "CANCELLED_BEFORE_SUBMISSION";

type Meaning = {
  label: string;
  tone: "neutral" | "progress" | "success" | "warning" | "danger";
  meaning: string;
};

export const EXECUTION_STATES: Record<ExecutionState, Meaning> = {
  AWAITING_APPROVAL: {
    label: "Needs approval",
    tone: "neutral",
    meaning: "It still needs an approval or a signature before anything can be sent.",
  },
  APPROVED: {
    label: "Approved",
    tone: "neutral",
    meaning: "Approved and signed for. Nothing has been sent.",
  },
  AWAITING_WALLET: {
    label: "Connect the treasury",
    tone: "neutral",
    meaning: "The treasury wallet has to be connected on this device.",
  },
  WALLET_CONNECTED: {
    label: "Ready to pay",
    tone: "neutral",
    meaning: "The treasury wallet is connected. Nothing has been sent.",
  },
  AUTHORIZATION_VALIDATED: {
    label: "Approval checked",
    tone: "progress",
    meaning: "The server checked the approval, the people and the token, and let it start.",
  },
  PREPARING_ENCRYPTED_INPUT: {
    label: "Encrypting",
    tone: "progress",
    meaning: "The amount is being encrypted on the payer's device.",
  },
  AWAITING_SIGNATURE: {
    label: "Waiting for the wallet",
    tone: "progress",
    meaning: "The treasury wallet has been asked to confirm.",
  },
  TRANSACTION_SUBMITTED: {
    label: "Sent",
    tone: "progress",
    meaning: "The wallet sent the transaction. The network has not recorded it yet.",
  },
  CONFIRMING: {
    label: "Confirming",
    tone: "progress",
    meaning: "It is on the blockchain. It counts once it is final and the amount has been checked.",
  },
  COMPLETED: {
    label: "Paid",
    tone: "success",
    meaning: "It is final on the blockchain, and the treasury found the full amount moved.",
  },
  REJECTED: { label: "Rejected", tone: "neutral", meaning: "An approver turned it down." },
  SIGNATURE_CANCELLED: {
    label: "Declined in the wallet",
    tone: "warning",
    meaning: "The request was declined in the wallet. Nothing was sent.",
  },
  FAILED: { label: "Not paid", tone: "danger", meaning: "This person has not been paid." },
  PARTIALLY_COMPLETED: {
    label: "Partly paid",
    tone: "warning",
    meaning: "Some people have been paid, others have not. Nobody who was paid is asked again.",
  },
  TRANSACTION_REPLACED: {
    label: "Replaced",
    tone: "warning",
    meaning: "Another transaction took its place in the wallet, so this one can never arrive.",
  },
  PENDING_RECONCILIATION: {
    label: "Being looked for",
    tone: "warning",
    meaning: "We asked the wallet and lost track of the answer. The blockchain decides.",
  },
  CANCELLED_BEFORE_SUBMISSION: {
    label: "Cancelled",
    tone: "neutral",
    meaning: "It was cancelled before anything was sent.",
  },
};

/** After this long without a transaction, a wallet is no longer just taking its time. */
const LOST_MS = 2 * 60_000;
export const isLost = ({ status, startedAt }: Attempt, now = new Date()) =>
  status === "sending" && now.getTime() - Date.parse(startedAt) > LOST_MS;

/** The attempt that counts: one under way or done, otherwise the newest. */
export function currentAttempt(attempts: readonly Attempt[]): Attempt | null {
  const newest = attempts
    .filter(({ status }) => status !== "extra")
    .sort((a, b) => b.number - a.number);
  return (
    newest.find(({ status }) => ["sending", "submitted", "confirmed"].includes(status)) ??
    newest[0] ??
    null
  );
}

/** Where one person's payment is. */
export function executionState(
  payment: PaymentState,
  attempts: readonly Attempt[],
  now = new Date(),
): ExecutionState {
  const attempt = currentAttempt(attempts);
  switch (attempt?.status) {
    case "sending":
      if (isLost(attempt, now)) return "PENDING_RECONCILIATION";
      return attempt.step === "signing"
        ? "AWAITING_SIGNATURE"
        : attempt.step === "encrypting"
          ? "PREPARING_ENCRYPTED_INPUT"
          : "AUTHORIZATION_VALIDATED";
    case "submitted":
      if (attempt.lastSeen === "missing") return "PENDING_RECONCILIATION";
      return attempt.lastSeen === "mined" ? "CONFIRMING" : "TRANSACTION_SUBMITTED";
    case "confirmed":
      return attempt.checkedAt ? "COMPLETED" : "CONFIRMING";
  }
  if (payment.status === "rejected") return "REJECTED";
  if (payment.status === "cancelled") return "CANCELLED_BEFORE_SUBMISSION";
  if (attempt?.status === "failed" || attempt?.status === "short") return "FAILED";
  if (attempt?.status === "released") {
    switch (attempt.because) {
      case "declined":
        return "SIGNATURE_CANCELLED";
      case "replaced":
        return "TRANSACTION_REPLACED";
      case "not_asked":
        return "FAILED";
    }
  }
  return payment.status === "authorised" ? "APPROVED" : "AWAITING_APPROVAL";
}

const UNDER_WAY: readonly ExecutionState[] = [
  "AUTHORIZATION_VALIDATED",
  "PREPARING_ENCRYPTED_INPUT",
  "AWAITING_SIGNATURE",
  "TRANSACTION_SUBMITTED",
  "CONFIRMING",
];
const STOPPED: readonly ExecutionState[] = [
  "FAILED",
  "SIGNATURE_CANCELLED",
  "TRANSACTION_REPLACED",
];

export type Tally = { paid: number; moving: number; unsure: number; stopped: number; left: number };

/** How many people are where. Each person counts once. */
export function tallyOf(states: readonly ExecutionState[]): Tally {
  const count = (among: readonly ExecutionState[]) =>
    states.filter((state) => among.includes(state)).length;
  const paid = count(["COMPLETED"]);
  const moving = count(UNDER_WAY);
  const unsure = count(["PENDING_RECONCILIATION"]);
  const stopped = count(STOPPED);
  return { paid, moving, unsure, stopped, left: states.length - paid - moving - unsure - stopped };
}

/** One name for everyone together. What takes someone's attention comes first. */
export function batchState(states: readonly ExecutionState[]): ExecutionState {
  const first = states[0];
  if (!first) return "AWAITING_APPROVAL";
  if (states.every((state) => state === first)) return first;
  const { paid, moving, unsure } = tallyOf(states);
  if (unsure > 0) return "PENDING_RECONCILIATION";
  if (moving > 0) return states.find((state) => UNDER_WAY.includes(state))!;
  if (paid > 0) return "PARTIALLY_COMPLETED";
  return states.find((state) => STOPPED.includes(state)) ?? first;
}

/** Codes that a browser may leave behind, in words. */
const PROBLEMS: Record<string, string> = {
  no_gas: "There was not enough test BNB for the network fee. Add some to the treasury wallet.",
  insufficient_confidential_balance:
    "The confidential balance was too low. Shield more test USDC first.",
  encryption_failed: "Zama's service could not encrypt the amount. Try again in a moment.",
  relayer_request_failed: "Zama's service did not answer. Try again in a moment.",
  chain_mismatch: "The wallet was on another network. Switch it to BNB Smart Chain testnet.",
  wallet_account_changed: "The wallet switched to another account. Switch back to the treasury.",
  acl_paused: "Zama has paused its testnet. Try again later.",
  rpc_rate_limited: "The network was busy. Wait a few seconds.",
  payment_changed: "The page was out of date. Reload it and check the payment again.",
};

/** What happened and what to do about it, for a payment that needs someone. Null when none does. */
export function recoveryFor(state: ExecutionState, attempt: Attempt | null): string | null {
  switch (state) {
    case "SIGNATURE_CANCELLED":
      return "Nothing was sent. Pay this person again when you are ready.";
    case "TRANSACTION_REPLACED":
      return "The transaction was cancelled or replaced in the wallet, and the blockchain shows this person was not paid. You can pay them again.";
    case "PENDING_RECONCILIATION":
      return attempt?.hash
        ? "The network does not know this transaction at the moment. We keep looking. Do not pay this person another way yet."
        : "We asked the wallet and did not hear back. We keep reading the blockchain. If the request is still open in your wallet, decline it there.";
    case "CONFIRMING":
      return attempt?.status === "confirmed"
        ? "It arrived on the blockchain. The treasury has to open the amount once before it counts as paid."
        : null;
    case "FAILED":
      if (attempt?.status === "short") {
        return "The transaction went through but moved another amount than was owed, usually nothing, because the confidential balance was too low. Shield more, then pay this person again.";
      }
      if (attempt?.status === "failed") {
        return "The network refused the transaction. No tokens moved, though the fee was used. You can pay this person again.";
      }
      return `Nothing was sent. ${PROBLEMS[attempt?.problem ?? ""] ?? "It stopped before the wallet was asked. You can try again."}`;
    default:
      return null;
  }
}

const EVENTS: Record<TransferEventKind, string> = {
  started: "The server checked the approval and let it start",
  encrypting: "Encrypting the amount on the payer's device",
  signing: "The wallet was asked to confirm",
  submitted: "The wallet sent the transaction",
  replaced: "The wallet replaced it with another transaction",
  mined: "Recorded in a block, waiting for it to be final",
  missing: "The network no longer knew the transaction",
  confirmed: "Final on the blockchain",
  checked: "The treasury opened the amount: it was what was owed",
  short: "The treasury opened the amount: it was not what was owed",
  failed: "The network refused the transaction",
  released: "Given up without paying",
  found: "The transaction turned up on the blockchain after all",
  extra: "A second transaction for this payment turned up",
};
const ENDINGS: Record<TransferEnd, string> = {
  declined: "Declined in the wallet. Nothing was sent",
  not_asked: "Stopped before anything was sent",
  replaced: "Another transaction took its place",
  given_up: "Given up: the blockchain showed that nothing was sent",
};
/** A code for what went wrong is only kept when the wallet was never asked. */
export const describeEvent = ({ kind, reason }: AttemptEvent) =>
  kind === "released" && reason
    ? // Zama's own code for a decline is kept as the reason when there is one.
      reason === "signing_rejected"
      ? ENDINGS.declined
      : (ENDINGS[reason as TransferEnd] ?? ENDINGS.not_asked)
    : EVENTS[kind];
