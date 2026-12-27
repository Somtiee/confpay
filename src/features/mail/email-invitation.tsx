"use client";

import { Mail } from "lucide-react";
import { useState } from "react";
import { fieldError, ServerForm } from "@/components/server-form";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import { emailInvitation } from "./actions";
import { invitationAddressSchema } from "./schema";

/** Sends an invitation that is still open to an address someone can check first. */
export function EmailInvitationButton({
  invitationId,
  who,
  address,
}: {
  invitationId: string;
  who: string;
  /** The one on record, if there is one. */
  address: string | null;
}) {
  const [open, setOpen] = useState(false);
  const toast = useToast();
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="ghost" size="sm" aria-label={`Email it: invitation for ${who}`}>
          <Mail aria-hidden /> Email it
        </Button>
      </DialogTrigger>
      <DialogContent
        title={`Email the invitation for ${who}`}
        description="It holds the link and names the invited wallet. Only that wallet can accept, whoever reads the email."
      >
        <ServerForm
          schema={invitationAddressSchema}
          defaultValues={{ address: address ?? "" }}
          action={(values) => emailInvitation(invitationId, values)}
          onSuccess={() => {
            setOpen(false);
            toast({ tone: "success", title: "The invitation is on its way" });
          }}
          submitLabel="Send"
          pendingLabel="Sending…"
        >
          {(form) => (
            <Field
              label="Their email address"
              type="email"
              autoComplete="off"
              error={fieldError(form, "address")}
              {...form.register("address")}
            />
          )}
        </ServerForm>
      </DialogContent>
    </Dialog>
  );
}
