import { CalendarClock } from "lucide-react";
import { ActionButton } from "@/components/action-button";
import { EmptyState } from "@/components/ui/empty-state";
import { PagedList } from "@/components/ui/paged-list";
import { StatusBadge } from "@/components/ui/status-badge";
import { formatDate } from "@/lib/format-date";
import { remindNow } from "./actions";
import type { Reminder } from "./queries";

/** The paydays ahead, and when their people hear of them. */
export function ReminderList({
  reminders,
  maySend,
}: {
  reminders: readonly Reminder[];
  maySend: boolean;
}) {
  if (reminders.length === 0) {
    return (
      <EmptyState compact icon={CalendarClock} title="No payday ahead">
        <p>Pay runs that are ready or approved show up here before their pay date.</p>
      </EmptyState>
    );
  }
  return (
    <PagedList className="divide-y" size={5} label="Pages of paydays">
      {reminders.map(({ id, name, payDate, remindedAt, goesOut, people, byEmail }) => (
        <li key={id} className="flex flex-wrap items-center gap-x-4 gap-y-3 px-5 py-3.5 text-sm">
          <div className="min-w-0 flex-1 basis-56">
            <p className="font-medium break-words">{name}</p>
            <p className="text-muted-foreground">
              Pay date {formatDate(payDate)}. {people} {people === 1 ? "person" : "people"},{" "}
              {byEmail} by email.
            </p>
          </div>
          {remindedAt ? (
            <StatusBadge tone="success">Reminded {formatDate(remindedAt)}</StatusBadge>
          ) : (
            <>
              <span className="text-xs text-muted-foreground">
                Goes out{" "}
                {goesOut <= new Date().toISOString().slice(0, 10)
                  ? "today"
                  : `on ${formatDate(goesOut)}`}
              </span>
              {maySend ? (
                <ActionButton
                  variant="outline"
                  size="sm"
                  action={remindNow.bind(null, id)}
                  pendingLabel="Reminding…"
                  aria-label={`Remind now: ${name}`}
                >
                  Remind now
                </ActionButton>
              ) : null}
            </>
          )}
        </li>
      ))}
    </PagedList>
  );
}
