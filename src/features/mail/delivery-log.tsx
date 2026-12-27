import { Mails } from "lucide-react";
import { ActionButton } from "@/components/action-button";
import { EmptyState } from "@/components/ui/empty-state";
import { StatusBadge } from "@/components/ui/status-badge";
import { formatDateTime } from "@/lib/format-date";
import { retryMail } from "./actions";
import type { Delivery } from "./queries";
import { kindName, reasonOf, STATES } from "./words";

/** What was sent, to whom and how it went. Never what was in it. */
export function DeliveryLog({ deliveries }: { deliveries: readonly Delivery[] }) {
  if (deliveries.length === 0) {
    return (
      <EmptyState compact icon={Mails} title="No emails yet">
        <p>Each email shows up here, with whether Google took it.</p>
      </EmptyState>
    );
  }
  // Rendered per request, so "now" is the time of the visit.
  const now = new Date();
  return (
    <ul className="divide-y">
      {deliveries.map(({ id, recipient, kind, status, attempts, error_code, ...row }) => {
        const { label, tone } = STATES[status];
        const reason = reasonOf(status, error_code);
        const next = new Date(row.next_try_at);
        const recent = now.getTime() - Date.parse(row.created_at) < 20 * 3_600_000;
        return (
          <li key={id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3.5 text-sm">
            <div className="min-w-0 flex-1 basis-56">
              <p className="font-medium">
                {kindName(kind)}{" "}
                <span className="font-normal break-all text-muted-foreground">to {recipient}</span>
              </p>
              <p className="text-xs text-muted-foreground">
                {formatDateTime(row.created_at)}
                {attempts > 1 ? `, tried ${attempts} times` : ""}
              </p>
              {reason ? (
                <p className="mt-1 text-xs text-muted-foreground">
                  {reason}
                  {status === "waiting" && next > now
                    ? ` Next try ${formatDateTime(row.next_try_at)}.`
                    : ""}
                </p>
              ) : null}
            </div>
            <StatusBadge tone={tone}>{label}</StatusBadge>
            {status === "failed" && recent ? (
              <ActionButton
                variant="outline"
                size="sm"
                action={retryMail.bind(null, id)}
                pendingLabel="Trying…"
                aria-label={`Try again: ${kindName(kind)} to ${recipient}`}
              >
                Try again
              </ActionButton>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
