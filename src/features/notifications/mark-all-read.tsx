"use client";

import { CheckCheck } from "lucide-react";
import { ActionButton } from "@/components/action-button";
import { markRead } from "./actions";

export function MarkAllRead({ ids }: { ids: number[] }) {
  if (ids.length === 0) return null;
  return (
    <ActionButton
      variant="ghost"
      size="sm"
      className="-mr-3"
      action={markRead.bind(null, ids)}
      pendingLabel="Marking…"
    >
      <CheckCheck aria-hidden /> Mark all as read
    </ActionButton>
  );
}
