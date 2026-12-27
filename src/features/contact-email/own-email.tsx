import { CircleCheck } from "lucide-react";
import { ActionButton } from "@/components/action-button";
import type { AddressPlace } from "@/server/google/places";
import { removeEmail } from "./actions";
import { AddEmail, type Ways } from "./add-email";

/** Someone's address, if they have one, and the ways to add or change it. */
export function OwnEmail({
  email,
  ...rest
}: {
  email: string | null;
  ways: Ways;
  place: AddressPlace;
  outcome?: string | undefined;
}) {
  return (
    <div className="space-y-5">
      {email ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="flex min-w-0 items-center gap-2 text-sm font-medium break-all">
            <CircleCheck aria-hidden className="size-4 shrink-0 text-success" />
            <span>
              {email} <span className="font-normal text-muted-foreground">confirmed</span>
            </span>
          </p>
          <ActionButton variant="ghost" size="sm" action={removeEmail} pendingLabel="Removing…">
            Remove
          </ActionButton>
        </div>
      ) : null}
      {/* Starts afresh once the address has changed. */}
      <AddEmail key={email} changing={email !== null} {...rest} />
    </div>
  );
}
