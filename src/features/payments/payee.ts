import { type Attempt, type ExecutionState, executionState } from "./execution-state";
import { type PaymentState, type Progress, progressOf, type TransferState } from "./progress";
import type { Sendable } from "./use-payment-sender";

/** Someone to be paid, with everything that has happened to it. */
export type Payee = {
  /** In a pay run the run's own item, otherwise the payment's. */
  key: string;
  detail?: string;
  item: Sendable;
  requestId: string;
  attempts: Attempt[];
  state: ExecutionState;
  progress: Progress;
};

/** What is known of an attempt before the database keeps its details. */
const bare = (transfer: TransferState): Attempt => ({
  id: transfer.id,
  number: 1,
  status: transfer.status,
  step: null,
  hash: transfer.hash,
  startedAt: transfer.startedAt,
  startedBy: null,
  submittedAt: null,
  confirmedAt: transfer.confirmedAt,
  checkedAt: transfer.checked ? transfer.confirmedAt : null,
  endedAt: null,
  because: null,
  problem: null,
  sentBy: null,
  fee: null,
  lastSeen: null,
  confirmations: null,
  lookedAt: null,
  events: [],
});

export function toPayee(
  payment: PaymentState & { id: string },
  item: Sendable,
  attempts: Record<string, Attempt[]> | null,
  row: { key: string; detail?: string },
): Payee {
  const known = attempts?.[item.id] ?? (item.transfer ? [bare(item.transfer)] : []);
  return {
    ...row,
    item: {
      id: item.id,
      name: item.name,
      address: item.address,
      amount: item.amount,
      transfer: item.transfer,
    },
    requestId: payment.id,
    attempts: known,
    state: executionState(payment, known),
    progress: progressOf(payment, item.transfer),
  };
}
