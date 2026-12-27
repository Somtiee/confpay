"use client";

import { useState } from "react";
import { fieldError, ServerForm } from "@/components/server-form";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { ChoiceGroup } from "@/components/ui/choice-group";
import { Field } from "@/components/ui/field";
import { type MemberRole, ROLE_DETAILS } from "@/features/access/roles";
import { type Invited, invitePerson } from "./actions";
import { CopyLink } from "./copy-link";
import { invitationSchema } from "./schema";

/** Invites a wallet. Whoever can sign with it can accept, and nobody else. */
export function InviteForm({
  organisationId,
  organisationName,
  roles,
  emails,
}: {
  organisationId: string;
  organisationName: string;
  /** The roles this person may grant. The database checks again. */
  roles: readonly MemberRole[];
  /** Whether this person can have it emailed as well. */
  emails: boolean;
}) {
  const [invited, setInvited] = useState<Invited | null>(null);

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
      defaultValues={{ wallet: "", role: roles[0], email: "" }}
      action={(values) => invitePerson(organisationId, values)}
      onSuccess={setInvited}
      submitLabel="Create invitation"
      pendingLabel="Creating…"
    >
      {(form) => (
        <>
          <Field
            label="Their wallet address"
            hint="Ask them for it. It starts with 0x."
            placeholder="0x…"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            className="font-mono text-sm"
            error={fieldError(form, "wallet")}
            {...form.register("wallet")}
          />
          <ChoiceGroup
            legend="Role"
            options={roles.map((value) => ({ value, ...ROLE_DETAILS[value] }))}
            error={fieldError(form, "role")}
            {...form.register("role")}
          />
          {emails ? (
            <Field
              label="Email it to (optional)"
              hint="Only their wallet can accept it, whoever reads the email."
              type="email"
              autoComplete="off"
              error={fieldError(form, "email")}
              {...form.register("email")}
            />
          ) : null}
        </>
      )}
    </ServerForm>
  );
}

export function InvitationLink({
  wallet,
  link,
  email,
  organisationName,
  onAnother,
}: Pick<Invited, "wallet" | "link" | "email"> & {
  organisationName: string;
  onAnother: () => void;
}) {
  return (
    <div className="space-y-4">
      <div role="status">
        <p className="font-medium">Invitation ready</p>
        <p className="mt-1 font-mono text-xs break-all">{wallet}</p>
        <p className="mt-2 text-sm text-muted-foreground">
          {email && !email.problem ? "You can also send them" : "Send them"} this link. Only this
          wallet can accept, once, within 7 days. They will also see the invitation from{" "}
          {organisationName} when they sign in with it.
        </p>
      </div>
      {email ? (
        <Alert variant={email.problem ? "danger" : "success"}>
          {email.problem
            ? `The invitation was not emailed. ${email.problem}`
            : `On its way by email to ${email.to}.`}
        </Alert>
      ) : null}
      <p className="rounded-md bg-muted px-4 py-3 font-mono text-xs break-all select-all">{link}</p>
      <div className="flex flex-wrap gap-3">
        <CopyLink link={link} />
        <Button variant="ghost" onClick={onAnother}>
          Invite someone else
        </Button>
      </div>
    </div>
  );
}
