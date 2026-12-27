"use client";

import { CheckCheck } from "lucide-react";
import { ActionButton } from "@/components/action-button";
import { markAllRead } from "./actions";

export function MarkAllRead({
  organisationId,
  shown,
}: {
  organisationId: string;
  /** Whether there is anything unread. */
  shown: boolean;
}) {
  if (!shown) return null;
  return (
    <ActionButton
      variant="ghost"
      size="sm"
      className="-mr-3"
      action={markAllRead.bind(null, organisationId)}
      pendingLabel="Marking…"
    >
      <CheckCheck aria-hidden /> Mark all as read
    </ActionButton>
  );
}
