import type { ComponentProps } from "react";
import { StatusBadge } from "@/components/ui/status-badge";

export type PaymentStatus =
  | "awaiting-approval"
  | "encrypting"
  | "confirming"
  | "paid"
  /** The transaction went through but moved nothing, which is what an underfunded one does. */
  | "underfunded"
  | "failed";

const STATUS: Record<
  PaymentStatus,
  { tone: ComponentProps<typeof StatusBadge>["tone"]; label: string }
> = {
  "awaiting-approval": { tone: "neutral", label: "Awaiting approval" },
  encrypting: { tone: "progress", label: "Encrypting" },
  confirming: { tone: "progress", label: "Confirming" },
  paid: { tone: "success", label: "Paid" },
  underfunded: { tone: "warning", label: "Not funded" },
  failed: { tone: "danger", label: "Failed" },
};

export function PaymentStatusBadge({ status }: { status: PaymentStatus }) {
  return <StatusBadge tone={STATUS[status].tone}>{STATUS[status].label}</StatusBadge>;
}
