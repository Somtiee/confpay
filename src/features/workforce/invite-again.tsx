"use client";

import { RotateCcw } from "lucide-react";
import { ActionButton } from "@/components/action-button";
import { useToast } from "@/components/ui/toast";
import { done } from "@/lib/action-result";
import { inviteAgain } from "./actions";

/** Replaces someone's invitation. The link that was sent before stops working. */
export function InviteAgainButton({
  organisationId,
  workerId,
  name,
  onDone,
}: {
  organisationId: string;
  workerId: string;
  /** For a list, where several of these stand under each other. */
  name?: string;
  onDone?: () => void;
}) {
  const toast = useToast();
  return (
    <ActionButton
      variant="ghost"
      size="sm"
      aria-label={name ? `Invite again, ${name}` : undefined}
      action={async () => {
        const result = await inviteAgain(organisationId, workerId);
        return result.ok ? done : result;
      }}
      onDone={() => {
        toast({
          tone: "success",
          title: "New invitation ready",
          description: "It lasts 7 days. The old link no longer works.",
        });
        onDone?.();
      }}
      pendingLabel="Inviting…"
    >
      <RotateCcw aria-hidden /> Invite again
    </ActionButton>
  );
}
