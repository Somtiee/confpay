import type { PaymentStatus } from "@/components/product/payment-status";
import type { PaymentRequestStatus, TransferStatus } from "@/server/supabase/database.types";

export type TransferState = {
  id: string;
  status: TransferStatus;
  hash: string | null;
  encryptedAmount: string | null;
  blockNumber: number | null;
  startedAt: string;
  confirmedAt: string | null;
  /** The payer has decrypted what moved and it was what was owed. */
  checked: boolean;
};
export type PaymentState = { status: PaymentRequestStatus; expiresAt: string };

/** The attempt that counts: a live one if there is one, otherwise the last that reached the chain. */
export function latestTransfer(transfers: readonly TransferState[]): TransferState | null {
  // An extra one never counts by itself: it is kept next to the attempt that does.
  const newest = transfers
    .filter(({ status }) => status !== "released" && status !== "extra")
    .sort((a, b) => b.startedAt.localeCompare(a.startedAt));
  const live = newest.find(({ status }) => status !== "failed" && status !== "short");
  return live ?? newest[0] ?? null;
}

export type Progress = {
  status: PaymentStatus;
  /** Index in PAYMENT_STAGES; one past the end means done. */
  stage: number;
};

/**
 * Where one person's payment stands, from what the database holds and nothing else. "Paid" takes
 * all of it: the server found the transfer on chain, the recipient can open the amount, and the
 * payer decrypted it and found it to be what was owed.
 */
export function progressOf(
  payment: PaymentState,
  transfer: TransferState | null,
  now = new Date(),
): Progress {
  const closed = payment.status === "rejected" || payment.status === "cancelled";
  // An attempt that moved nothing does not matter any more once the payment is called off.
  if (closed && maySend(transfer)) return { status: "closed", stage: 0 };
  if (transfer) {
    switch (transfer.status) {
      case "sending":
        return { status: "sending", stage: 2 };
      case "submitted":
        return { status: "confirming", stage: 4 };
      case "confirmed":
        return transfer.checked ? { status: "paid", stage: 6 } : { status: "unchecked", stage: 4 };
      case "short":
        return { status: "underfunded", stage: 4 };
      case "failed":
        return { status: "failed", stage: 4 };
    }
  }
  if (new Date(payment.expiresAt) <= now) return { status: "expired", stage: 0 };
  switch (payment.status) {
    case "pending":
      return { status: "awaiting-approval", stage: 0 };
    case "approved":
      return { status: "awaiting-signature", stage: 0 };
    case "authorised":
      return { status: "ready", stage: 1 };
    default:
      return { status: "closed", stage: 0 };
  }
}

/** Whether another attempt could follow. Mirrors payment_transfers_live_idx in the database. */
export const maySend = (transfer: TransferState | null) =>
  transfer === null || transfer.status === "failed" || transfer.status === "short";
