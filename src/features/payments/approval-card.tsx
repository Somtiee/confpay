import { Check, X } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { chain } from "@/blockchain/network";
import { Alert } from "@/components/ui/alert";
import { Card, CardHeader } from "@/components/ui/card";
import { type MemberRole, managesOrganisation } from "@/features/access/roles";
import { formatDateTime } from "@/lib/format-date";
import { AuthorisePayment, DecisionButtons } from "./payment-decision";
import { maySend } from "./progress";
import type { getPaymentControls, Payment } from "./queries";

/**
 * Who has agreed to a payment and who still has to: approval by people first, then the signature of
 * someone an owner appointed. Two different things, by design. The database holds both to it.
 */
export function ApprovalCard({
  payment,
  viewer: { userId, wallet, role },
  controls: { executors, policy },
  mayCancel = false,
  held = false,
  children,
}: {
  payment: Payment;
  viewer: { userId: string; wallet: string; role: MemberRole };
  controls: Awaited<ReturnType<typeof getPaymentControls>>;
  mayCancel?: boolean;
  /** Its pay run is on hold, so nobody can sign for it. */
  held?: boolean;
  children?: ReactNode;
}) {
  const { status, approvals, required, items } = payment;
  const expired = new Date(payment.expiresAt) <= new Date();
  const unsent = items.some(({ transfer }) => maySend(transfer));
  const manages = managesOrganisation(role);
  const mine =
    payment.requestedBy === userId &&
    (payment.separateApprover || policy.requesterMayApprove === "no");
  const mayDecide =
    status === "pending" && !expired && manages && !payment.decidedBy.includes(userId) && !mine;

  return (
    <Card>
      <CardHeader title="Who has agreed" />
      <ul className="space-y-3 px-5 pt-2 pb-5 text-sm">
        <Gate
          passed={approvals >= required && status !== "rejected"}
          refused={status === "rejected"}
        >
          {status === "rejected"
            ? "Rejected"
            : `${approvals} of ${required} ${required === 1 ? "approval" : "approvals"}`}
        </Gate>
        <Gate passed={status === "authorised"}>
          {status === "authorised"
            ? "Authorised by an appointed wallet"
            : "A signature from someone an owner appointed"}
        </Gate>
      </ul>
      <div className="space-y-4 border-t p-5 empty:hidden">
        {status === "cancelled" ? <Alert>This payment was cancelled.</Alert> : null}
        {expired && unsent && status !== "cancelled" && status !== "rejected" ? (
          <Alert>
            This request expired {formatDateTime(payment.expiresAt)}. Prepare it again to send
            anything more.
          </Alert>
        ) : null}
        {status === "pending" && !expired && !mayDecide ? (
          <p className="text-sm text-muted-foreground">
            {payment.decidedBy.includes(userId)
              ? "You have approved this. It is waiting for someone else."
              : mine && manages
                ? "Someone else has to approve what you prepared."
                : "Waiting for an owner or administrator to approve it."}
          </p>
        ) : null}
        {status === "approved" && !expired && !held ? (
          executors.has(userId) ? (
            <AuthorisePayment id={payment.id} wallet={wallet} />
          ) : (
            <p className="text-sm text-muted-foreground">
              Waiting for someone appointed in{" "}
              <Link href="/app/employer/settings/payments" className="underline">
                payment settings
              </Link>{" "}
              to authorise it.
            </p>
          )
        ) : null}
        {status === "authorised" && !expired && unsent ? (
          <p className="text-sm text-muted-foreground">
            Can be sent until {formatDateTime(payment.expiresAt)}. The treasury wallet asks you once
            more before anything leaves it, on {chain.name}.
          </p>
        ) : null}
        {mayDecide || mayCancel ? (
          <DecisionButtons id={payment.id} mayDecide={mayDecide} mayCancel={mayCancel} />
        ) : null}
        {children}
      </div>
    </Card>
  );
}

function Gate({
  passed,
  refused = false,
  children,
}: {
  passed: boolean;
  refused?: boolean;
  children: ReactNode;
}) {
  return (
    <li className="flex items-center gap-3">
      <span
        aria-hidden
        className={
          passed
            ? "flex size-6 shrink-0 items-center justify-center rounded-full bg-success-soft text-success"
            : refused
              ? "flex size-6 shrink-0 items-center justify-center rounded-full bg-danger-soft text-danger"
              : "size-6 shrink-0 rounded-full border border-dashed border-input"
        }
      >
        {passed ? (
          <Check className="size-3.5" strokeWidth={2.5} />
        ) : refused ? (
          <X className="size-3.5" strokeWidth={2.5} />
        ) : null}
      </span>
      <span className={passed ? "font-medium" : "text-muted-foreground"}>{children}</span>
    </li>
  );
}
