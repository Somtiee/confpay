import { type RunKind, RUN_KINDS } from "@/features/payroll/runs";
import type { ReceivedState } from "@/server/supabase/database.types";
import type { ReceivedPayment } from "./queries";

type Tone = "neutral" | "progress" | "success" | "warning" | "danger";

/** How a payment to someone went, in words for that person. */
export const RECEIVED: Record<ReceivedState, { label: string; tone: Tone; detail: string }> = {
  confirming: {
    label: "Processing",
    tone: "progress",
    detail: "It was sent, and waits for the network to record it.",
  },
  arrived: {
    label: "Arrived",
    tone: "success",
    detail: "It is on the blockchain. Your employer has not compared the amount yet.",
  },
  paid: {
    label: "Completed",
    tone: "success",
    detail: "It is on the blockchain, and your employer checked that it arrived in full.",
  },
  short: {
    label: "Not in full",
    tone: "warning",
    detail:
      "The transaction went through without moving what you are owed. Your employer has to send it again.",
  },
  failed: {
    label: "Failed",
    tone: "danger",
    detail: "The network refused it, so nothing reached you. Your employer can send it again.",
  },
  extra: {
    label: "Second transaction",
    tone: "warning",
    detail:
      "A second transaction for a payment you already have. Ask your employer about it before you spend it.",
  },
};

export const paymentKindLabel = (kind: RunKind | "single") =>
  RUN_KINDS.find(({ value }) => value === kind)?.label ?? "Single payment";

/** On the blockchain, whatever it moved. */
export const isRecorded = ({ state }: { state: ReceivedState }) =>
  state !== "confirming" && state !== "failed";
/** Counts as having been paid. */
export const isReceived = ({ state }: { state: ReceivedState }) =>
  state === "arrived" || state === "paid" || state === "extra";

export const SORTS = [
  { value: "newest", label: "Newest first" },
  { value: "oldest", label: "Oldest first" },
  { value: "name", label: "Name, A to Z" },
] as const;

export type PaymentFilter = {
  /** Empty for every employer. */
  organisation: string;
  state: string;
  kind: string;
  /** yyyy-mm-dd, both ends included. */
  from: string;
  to: string;
  sort: (typeof SORTS)[number]["value"];
};

const day = ({ at }: ReceivedPayment) => at.slice(0, 10);

/**
 * What is left after filtering, in order. With more than one employer in it, each employer's
 * payments stay together, so that two histories never run through each other.
 */
export function filterPayments(
  payments: readonly ReceivedPayment[],
  { organisation, state, kind, from, to, sort }: PaymentFilter,
): ReceivedPayment[] {
  const employers = [...new Set(payments.map(({ organisationId }) => organisationId))];
  return payments
    .filter(
      (payment) =>
        (!organisation || payment.organisationId === organisation) &&
        (!state || payment.state === state) &&
        (!kind || payment.kind === kind) &&
        (!from || day(payment) >= from) &&
        (!to || day(payment) <= to),
    )
    .sort(
      (a, b) =>
        employers.indexOf(a.organisationId) - employers.indexOf(b.organisationId) ||
        (sort === "name" ? a.reference.localeCompare(b.reference) : 0) ||
        (sort === "oldest" ? 1 : -1) * a.at.localeCompare(b.at),
    );
}
