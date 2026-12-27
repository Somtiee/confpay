"use client";

import { CircleCheck } from "lucide-react";
import { useState } from "react";
import { ActionButton } from "@/components/action-button";
import { Button } from "@/components/ui/button";
import type { AddressPlace } from "@/server/google/places";
import { removeEmail } from "./actions";
import { AddEmail, type Ways } from "./add-email";
import { ADDRESS_OUTCOMES } from "./schema";

type Props = {
  email: string | null;
  ways: Ways;
  place: AddressPlace;
  /** What the address of the page says after coming back from Google. */
  outcome?: string | undefined;
};

/** Someone's address, or the ways to add one. Starts afresh once the address has changed. */
export const OwnEmail = (props: Props) =>
  props.email ? (
    <ConfirmedEmail key={props.email} {...props} email={props.email} />
  ) : (
    <AddEmail ways={props.ways} place={props.place} outcome={props.outcome} />
  );

/** Only the address: the ways to confirm one come back when someone wants to change it. */
function ConfirmedEmail({ email, outcome, ...rest }: Props & { email: string }) {
  // Someone who tried to change it at Google, and could not, sees why.
  const [changing, setChanging] = useState(Boolean(outcome && ADDRESS_OUTCOMES[outcome]));
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <div className="flex min-w-0 items-start gap-2.5 text-sm">
          <CircleCheck aria-hidden className="mt-0.5 size-4 shrink-0 text-success" />
          <div className="min-w-0">
            <p className="font-medium break-all">{email}</p>
            <p className="text-muted-foreground">Your email is confirmed</p>
          </div>
        </div>
        <div className="flex gap-1">
          <Button
            variant="ghost"
            size="sm"
            aria-expanded={changing}
            onClick={() => setChanging(!changing)}
          >
            {changing ? "Keep this one" : "Change"}
          </Button>
          <ActionButton variant="ghost" size="sm" action={removeEmail} pendingLabel="Removing…">
            Remove
          </ActionButton>
        </div>
      </div>
      {changing ? (
        <div className="border-t pt-5">
          <AddEmail changing outcome={outcome} {...rest} />
        </div>
      ) : null}
    </div>
  );
}
