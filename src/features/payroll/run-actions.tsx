"use client";

import { PauseCircle, PlayCircle, RotateCcw, Send } from "lucide-react";
import { ActionButton } from "@/components/action-button";
import { cancelRun, holdRun, submitRun, withdrawRun } from "./actions";
import { ReasonDialog } from "./reason-dialog";

/** What can still be done to a run as a whole. The page decides which of these apply. */
export function RunActions({
  organisationId,
  run,
  may,
}: {
  organisationId: string;
  run: { id: string; name: string; version: number };
  may: { withdraw: boolean; hold: boolean; resume: boolean; cancel: boolean; resubmit: boolean };
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {may.resubmit ? (
        <ActionButton
          size="sm"
          variant="accent"
          action={() => submitRun(organisationId, run.id, run.version)}
          pendingLabel="Sending…"
        >
          <Send aria-hidden /> Send the rest for approval
        </ActionButton>
      ) : null}
      {may.resume ? (
        <ActionButton
          size="sm"
          variant="accent"
          action={() => holdRun(run.id, false)}
          pendingLabel="Resuming…"
        >
          <PlayCircle aria-hidden /> Resume
        </ActionButton>
      ) : null}
      {may.withdraw ? (
        <ActionButton
          size="sm"
          variant="outline"
          action={() => withdrawRun(run.id)}
          pendingLabel="Taking it back…"
        >
          <RotateCcw aria-hidden /> Take back to change
        </ActionButton>
      ) : null}
      {may.hold ? (
        <ActionButton
          size="sm"
          variant="outline"
          action={() => holdRun(run.id, true)}
          pendingLabel="Holding…"
        >
          <PauseCircle aria-hidden /> Put on hold
        </ActionButton>
      ) : null}
      {may.cancel ? (
        <ReasonDialog
          trigger="Cancel run"
          title={`Cancel ${run.name}?`}
          description="Nobody is paid from it, and it cannot be opened again. The reason stays on record."
          confirm="Cancel this run"
          placeholder="Such as entered twice"
          action={(reason) => cancelRun(run.id, reason)}
        />
      ) : null}
    </div>
  );
}
