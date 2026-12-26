"use client";

import { Settings2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { type ReactNode, useState, useTransition } from "react";
import { ActionButton } from "@/components/action-button";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/components/ui/toast";
import { changeRole, removeMember } from "@/features/people/actions";
import { submitAction } from "@/lib/submit-action";
import type { WorkerStatus } from "@/server/supabase/database.types";
import { deleteWorker, setEligible, setWorkerStatus } from "./actions";
import type { Classification } from "./fields";

/** Leaves someone out of payroll, or takes them back in, without touching anything else. */
export function EligibilitySwitch({ workerId, eligible }: { workerId: string; eligible: boolean }) {
  const [shown, setShown] = useState(eligible);
  const [, startTransition] = useTransition();
  const toast = useToast();
  return (
    <Switch
      label="Part of payroll"
      hint={shown ? "Pay runs can include them." : "They cannot be paid until this is back on."}
      checked={shown}
      onCheckedChange={(next) => {
        setShown(next);
        startTransition(async () => {
          const result = await submitAction(setEligible(workerId, next));
          if (result?.ok) return;
          setShown(!next);
          if (result) toast({ tone: "danger", title: result.message });
        });
      }}
    />
  );
}

/** Suspending, leaving and coming back, each with what it does to pay and to access. */
export function WorkerStatusDialog({
  worker,
  organisationId,
}: {
  worker: {
    id: string;
    userId: string | null;
    name: string;
    status: WorkerStatus;
    classification: Classification;
  };
  organisationId: string;
}) {
  const [open, setOpen] = useState(false);
  const [removing, setRemoving] = useState(false);
  const router = useRouter();
  const { id, userId, name, status, classification } = worker;
  const close = () => setOpen(false);
  const other = classification === "employee" ? "contractor" : "employee";
  const set = (next: "active" | "suspended" | "ended") => ({
    action: () => setWorkerStatus(id, next),
    onDone: close,
    pendingLabel: "Saving…",
  });

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        setRemoving(false);
      }}
    >
      <DialogTrigger asChild>
        <Button variant="outline">
          <Settings2 aria-hidden /> Manage
        </Button>
      </DialogTrigger>
      <DialogContent title={name} description="Changes apply at once and are recorded.">
        <div className="-my-4 divide-y">
          {userId === null ? (
            <Choice
              title="Delete this record"
              text="They have not joined. The invitation stops working and everything here is deleted."
            >
              <ActionButton
                variant="danger"
                size="sm"
                action={() => deleteWorker(id)}
                onDone={() => router.replace("/app/employer/workforce")}
                pendingLabel="Deleting…"
              >
                Delete
              </ActionButton>
            </Choice>
          ) : (
            <>
              {status === "active" ? (
                <Choice
                  title="Suspend"
                  text="Stops their pay. They keep reading their own records."
                >
                  <ActionButton variant="outline" size="sm" {...set("suspended")}>
                    Suspend
                  </ActionButton>
                </Choice>
              ) : (
                <Choice
                  title={status === "suspended" ? "End the suspension" : "Take back the end date"}
                  text="They can be paid again."
                >
                  <ActionButton variant="outline" size="sm" {...set("active")}>
                    Make active
                  </ActionButton>
                </Choice>
              )}
              {status === "ended" ? null : (
                <>
                  <Choice
                    title={`Change to ${other}`}
                    text={`They are ${classification === "employee" ? "an employee" : "a contractor"} now.`}
                  >
                    <ActionButton
                      variant="outline"
                      size="sm"
                      action={() => changeRole(organisationId, userId, other)}
                      onDone={close}
                      pendingLabel="Saving…"
                    >
                      Change
                    </ActionButton>
                  </Choice>
                  <Choice
                    title="End employment"
                    text="Records today as their last day and stops their pay. They can still open their payslips."
                  >
                    <ActionButton variant="outline" size="sm" {...set("ended")}>
                      End
                    </ActionButton>
                  </Choice>
                </>
              )}
              <Choice
                title="Remove access"
                text="Closes their portal for this organisation as well. The record stays with you. To come back they need a new invitation."
              >
                {removing ? (
                  <ActionButton
                    variant="danger"
                    size="sm"
                    action={() => removeMember(organisationId, userId, "employee")}
                    onDone={close}
                    pendingLabel="Removing…"
                  >
                    Yes, remove
                  </ActionButton>
                ) : (
                  <Button variant="danger" size="sm" onClick={() => setRemoving(true)}>
                    Remove
                  </Button>
                )}
              </Choice>
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function Choice({ title, text, children }: { title: string; text: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 py-4 text-sm">
      <div>
        <p className="font-medium">{title}</p>
        <p className="text-muted-foreground">{text}</p>
      </div>
      {children}
    </div>
  );
}
