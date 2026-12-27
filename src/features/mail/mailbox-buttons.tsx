"use client";

import { RefreshCw, Send, Unplug } from "lucide-react";
import { useState, useTransition } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { useToast } from "@/components/ui/toast";
import type { ActionResult } from "@/lib/action-result";
import { submitAction } from "@/lib/submit-action";
import { checkMailbox, disconnectMailbox, sendTestMail } from "./actions";

type Of = { organisationId: string };

function useAction() {
  const [pending, start] = useTransition();
  const toast = useToast();
  const run = <Data,>(action: () => Promise<ActionResult<Data>>, told: (data: Data) => void) =>
    start(async () => {
      const result = await submitAction(action());
      if (!result) return;
      if (result.ok) told(result.data);
      else toast({ tone: "danger", title: result.message });
    });
  return { pending, run, toast };
}

export function TestButton({ organisationId }: Of) {
  const { pending, run, toast } = useAction();
  return (
    <Button
      disabled={pending}
      onClick={() =>
        run(
          () => sendTestMail(organisationId),
          (state) =>
            toast(
              state === "sent"
                ? {
                    tone: "success",
                    title: "Test email sent",
                    description: "Look in the inbox of the connected account.",
                  }
                : {
                    title: "The test is waiting",
                    description: "It goes out as soon as Google takes it. See the list below.",
                  },
            ),
        )
      }
    >
      <Send aria-hidden /> {pending ? "Sending…" : "Send a test"}
    </Button>
  );
}

export function CheckButton({ organisationId }: Of) {
  const { pending, run, toast } = useAction();
  return (
    <Button
      variant="outline"
      disabled={pending}
      onClick={() =>
        run(
          () => checkMailbox(organisationId),
          (state) =>
            toast(
              state === "works"
                ? { tone: "success", title: "Google says the access still works" }
                : state === "lost"
                  ? { tone: "danger", title: "The access has ended. Connect it again." }
                  : { title: "Google did not answer. Try again in a moment." },
            ),
        )
      }
    >
      <RefreshCw aria-hidden /> {pending ? "Checking…" : "Check now"}
    </Button>
  );
}

export function DisconnectButton({ organisationId }: Of) {
  const [open, setOpen] = useState(false);
  const { pending, run, toast } = useAction();
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="ghost">
          <Unplug aria-hidden /> Disconnect
        </Button>
      </DialogTrigger>
      <DialogContent
        title="Disconnect this account?"
        description="Sending stops at once and waiting emails are dropped. Notices in CONFPAY go on as before."
      >
        <Alert>CONFPAY deletes its key and asks Google to end the access.</Alert>
        <div className="mt-5 flex flex-wrap gap-2">
          <Button
            variant="accent"
            disabled={pending}
            onClick={() =>
              run(
                () => disconnectMailbox(organisationId),
                ({ endedAtGoogle }) => {
                  setOpen(false);
                  toast(
                    endedAtGoogle
                      ? { tone: "success", title: "Disconnected" }
                      : {
                          title: "Disconnected here",
                          description:
                            "Google did not confirm it. Remove CONFPAY in the Google Account too, under Security.",
                        },
                  );
                },
              )
            }
          >
            {pending ? "Disconnecting…" : "Disconnect"}
          </Button>
          <Button variant="ghost" onClick={() => setOpen(false)}>
            Keep it
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
