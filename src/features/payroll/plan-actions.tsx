"use client";

import { Archive, CalendarPlus, PauseCircle, PlayCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ActionButton } from "@/components/action-button";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import type { PlanStatus } from "@/server/supabase/database.types";
import { prepareNextCycle, setPlanStatus } from "./actions";

export function PlanActions({
  plan,
  mayPrepare,
}: {
  plan: { id: string; name: string; status: PlanStatus; nextPayDate: string | null };
  /** Preparing a run means seeing pay, which not everyone who runs the workforce may. */
  mayPrepare: boolean;
}) {
  const router = useRouter();
  const [archiving, setArchiving] = useState(false);
  if (plan.status === "archived") return null;
  return (
    <div className="flex flex-wrap gap-2">
      {plan.status === "active" && plan.nextPayDate && mayPrepare ? (
        <ActionButton
          variant="outline"
          size="sm"
          pendingLabel="Preparing…"
          action={async () => {
            const result = await prepareNextCycle(plan.id);
            if (!result.ok) return result;
            router.push(`/app/employer/payroll/${result.data}`);
            return { ok: true, data: undefined };
          }}
        >
          <CalendarPlus aria-hidden /> Prepare the next run now
        </ActionButton>
      ) : null}
      {plan.status === "active" ? (
        <ActionButton
          variant="outline"
          size="sm"
          pendingLabel="Pausing…"
          action={() => setPlanStatus(plan.id, "paused")}
        >
          <PauseCircle aria-hidden /> Pause
        </ActionButton>
      ) : (
        <ActionButton
          variant="accent"
          size="sm"
          pendingLabel="Resuming…"
          action={() => setPlanStatus(plan.id, "active")}
        >
          <PlayCircle aria-hidden /> Resume
        </ActionButton>
      )}
      <Button variant="ghost" size="sm" onClick={() => setArchiving(true)}>
        <Archive aria-hidden /> Archive
      </Button>
      <Dialog open={archiving} onOpenChange={setArchiving}>
        <DialogContent
          title={`Archive ${plan.name}?`}
          description="It prepares no more runs, and it cannot be started again. Its earlier runs stay where they are."
        >
          <ActionButton
            variant="danger"
            className="w-full"
            pendingLabel="Archiving…"
            action={() => setPlanStatus(plan.id, "archived")}
            onDone={() => setArchiving(false)}
          >
            Archive this schedule
          </ActionButton>
        </DialogContent>
      </Dialog>
    </div>
  );
}
