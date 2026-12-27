import { ShieldCheck, ShieldQuestion, WalletMinimal } from "lucide-react";
import { ActionButton } from "@/components/action-button";
import { CardHeader } from "@/components/ui/card";
import { PagedList } from "@/components/ui/paged-list";
import { StatusBadge } from "@/components/ui/status-badge";
import { shortAddress } from "@/lib/address";
import { formatDate } from "@/lib/format-date";
import { approvePayout } from "./actions";
import type { Worker } from "./queries";

/** Where someone's pay goes. They choose it; the organisation may ask to approve it. */
export function PayoutCard({
  worker: { id, payout, payState, payoutHistory, approvedAt },
  approvalRequired,
  mayApprove,
}: {
  worker: Worker;
  approvalRequired: boolean;
  mayApprove: boolean;
}) {
  const earlier = payoutHistory.filter(({ until }) => until !== null);
  return (
    <>
      <CardHeader title="Pay wallet" hint="Only they can choose or change it" />
      <div className="px-5 pt-3 pb-5 text-sm">
        {payout ? (
          <>
            <p className="font-mono text-xs break-all">{payout}</p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <StatusBadge tone="success" icon={ShieldCheck}>
                Proved with a signature
              </StatusBadge>
              {approvalRequired ? (
                payState === "unapproved" ? (
                  <StatusBadge tone="warning" icon={ShieldQuestion}>
                    Not approved
                  </StatusBadge>
                ) : approvedAt ? (
                  <StatusBadge tone="success">Approved {formatDate(approvedAt)}</StatusBadge>
                ) : null
              ) : null}
            </div>
            {payState === "unapproved" ? (
              <div className="mt-4 rounded-md bg-warning-soft p-4">
                <p>
                  Check with them, in person or by phone, that this is their wallet. Payments go
                  there and cannot be called back.
                </p>
                {mayApprove ? (
                  <ActionButton
                    className="mt-3"
                    size="sm"
                    action={approvePayout.bind(null, id, payout)}
                    pendingLabel="Approving…"
                  >
                    Approve this wallet
                  </ActionButton>
                ) : (
                  <p className="mt-2 font-medium">An owner or administrator has to approve it.</p>
                )}
              </div>
            ) : null}
          </>
        ) : (
          <p className="flex items-start gap-3 text-muted-foreground">
            <WalletMinimal aria-hidden className="mt-0.5 size-4 shrink-0" />
            Not chosen yet. They set it in their own portal.
          </p>
        )}
        {earlier.length > 0 ? (
          <details className="mt-4 border-t pt-3">
            <summary className="cursor-pointer text-muted-foreground">
              Earlier wallets ({earlier.length})
            </summary>
            <PagedList
              size={5}
              barClassName="mt-2 border-t-0 px-0 sm:px-0"
              className="mt-2 space-y-1.5"
            >
              {earlier.map(({ id: entry, address, from, until }) => (
                <li key={entry} className="flex flex-wrap justify-between gap-x-3">
                  <span className="font-mono text-xs" title={address}>
                    {shortAddress(address)}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {formatDate(from)} to {formatDate(until!)}
                  </span>
                </li>
              ))}
            </PagedList>
          </details>
        ) : null}
      </div>
    </>
  );
}
