import type { ComponentProps } from "react";
import { StatusBadge } from "@/components/ui/status-badge";

export type PaymentStatus =
  | "awaiting-approval"
  /** Approved, and waiting for someone appointed to sign for it. */
  | "awaiting-signature"
  | "ready"
  /** A wallet has been asked, and has not given a transaction yet. */
  | "sending"
  | "encrypting"
  | "confirming"
  /** On chain, but the payer has not compared the amount yet. */
  | "unchecked"
  | "paid"
  /** The transaction went through but moved nothing, which is what an underfunded one does. */
  | "underfunded"
  | "failed"
  | "expired"
  /** Rejected or cancelled by people. */
  | "closed";

const STATUS: Record<
  PaymentStatus,
  { tone: ComponentProps<typeof StatusBadge>["tone"]; label: string }
> = {
  "awaiting-approval": { tone: "neutral", label: "Awaiting approval" },
  "awaiting-signature": { tone: "neutral", label: "Needs a signature" },
  ready: { tone: "neutral", label: "Ready to send" },
  sending: { tone: "progress", label: "Being sent" },
  encrypting: { tone: "progress", label: "Encrypting" },
  confirming: { tone: "progress", label: "Confirming" },
  unchecked: { tone: "warning", label: "Check the amount" },
  paid: { tone: "success", label: "Paid" },
  underfunded: { tone: "warning", label: "Not funded" },
  failed: { tone: "danger", label: "Failed" },
  expired: { tone: "neutral", label: "Expired" },
  closed: { tone: "neutral", label: "Not going ahead" },
};

export function PaymentStatusBadge({ status }: { status: PaymentStatus }) {
  return <StatusBadge tone={STATUS[status].tone}>{STATUS[status].label}</StatusBadge>;
}
