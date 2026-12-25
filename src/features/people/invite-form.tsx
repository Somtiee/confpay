"use client";

import { Check, Copy, Mail } from "lucide-react";
import { useState } from "react";
import { fieldError, ServerForm } from "@/components/server-form";
import { Button } from "@/components/ui/button";
import { ChoiceGroup } from "@/components/ui/choice-group";
import { Field } from "@/components/ui/field";
import { type MemberRole, ROLE_DETAILS } from "@/features/access/roles";
import { invitePerson } from "./actions";
import { invitationSchema } from "./schema";

/** Creates an invitation and hands over its link. CONFPAY does not send the email itself. */
export function InviteForm({
  organisationId,
  organisationName,
  roles,
}: {
  organisationId: string;
  organisationName: string;
  /** The roles this person may grant. The database checks again. */
  roles: readonly MemberRole[];
}) {
  const [invited, setInvited] = useState<{ email: string; link: string } | null>(null);

  if (invited) {
    return (
      <InvitationLink
        {...invited}
        organisationName={organisationName}
        onAnother={() => setInvited(null)}
      />
    );
  }
  return (
    <ServerForm
      schema={invitationSchema}
      defaultValues={{ email: "", role: roles[0] }}
      action={(values) => invitePerson(organisationId, values)}
      onSuccess={setInvited}
      submitLabel="Create invitation"
      pendingLabel="Creating…"
    >
      {(form) => (
        <>
          <Field
            label="Their email"
            type="email"
            autoComplete="off"
            error={fieldError(form, "email")}
            {...form.register("email")}
          />
          <ChoiceGroup
            legend="Role"
            options={roles.map((value) => ({ value, ...ROLE_DETAILS[value] }))}
            error={fieldError(form, "role")}
            {...form.register("role")}
          />
        </>
      )}
    </ServerForm>
  );
}

function InvitationLink({
  email,
  link,
  organisationName,
  onAnother,
}: {
  email: string;
  link: string;
  organisationName: string;
  onAnother: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const mail = `mailto:${email}?subject=${encodeURIComponent(
    `Your invitation to ${organisationName} on CONFPAY`,
  )}&body=${encodeURIComponent(
    `You are invited to join ${organisationName} on CONFPAY.\n\nOpen this link to accept. It works once, for this email address, and expires in 7 days:\n${link}`,
  )}`;

  return (
    <div className="space-y-4">
      <div role="status">
        <p className="font-medium">Invitation ready for {email}</p>
        <p className="mt-1 text-sm text-muted-foreground">
          Send them this link. It works once, only for that address, and expires in 7 days. We
          cannot show it again.
        </p>
      </div>
      <p className="rounded-md bg-muted px-4 py-3 font-mono text-xs break-all select-all">{link}</p>
      <div className="flex flex-wrap gap-3">
        <Button
          onClick={async () => {
            await navigator.clipboard.writeText(link);
            setCopied(true);
          }}
        >
          {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
          {copied ? "Copied" : "Copy link"}
        </Button>
        <Button variant="outline" asChild>
          <a href={mail}>
            <Mail aria-hidden /> Write an email
          </a>
        </Button>
        <Button variant="ghost" onClick={onAnother}>
          Invite someone else
        </Button>
      </div>
    </div>
  );
}
