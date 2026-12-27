import { type Progress, progressOf } from "@/features/payments/progress";
import type { Payment, PaymentItem } from "@/features/payments/queries";
import type { PayRun } from "./queries";

export type Carried = { payment: Payment; item: PaymentItem; progress: Progress };

/** The payment that counts for each person in a run, by run item, however often it was sent on. */
export function carriedPayments(
  run: Pick<PayRun, "items" | "batches">,
  payments: readonly Payment[],
): Map<string, Carried> {
  const carried = new Map<string, Carried>();
  // Newest batch first, so whoever was sent on twice shows where they are now.
  for (const batch of run.batches) {
    const payment = payments.find(({ id }) => id === batch.requestId);
    for (const { runItemId, paymentItemId } of batch.payees) {
      const item = payment?.items.find(({ id }) => id === paymentItemId);
      if (!payment || !item || !run.items.some(({ id }) => id === runItemId)) continue;
      const progress = progressOf(payment, item.transfer);
      // An earlier batch still counts for the people it did pay.
      if (carried.has(runItemId) && progress.status !== "paid") continue;
      carried.set(runItemId, { payment, item, progress });
    }
  }
  return carried;
}
