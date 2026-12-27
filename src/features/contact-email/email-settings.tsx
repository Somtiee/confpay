"use client";

import { useState } from "react";
import { ActionButton } from "@/components/action-button";
import { fieldError, ServerForm } from "@/components/server-form";
import { SettingsSection } from "@/components/settings-section";
import { Alert } from "@/components/ui/alert";
import { Field } from "@/components/ui/field";
import { removeEmail, saveEmail } from "./actions";
import { emailSchema } from "./schema";

export function EmailSettings({
  email,
  mailbox,
}: {
  email: string | null;
  /** The organisation whose mailbox sends the confirmation, if there is one. */
  mailbox: string | null;
}) {
  const [sent, setSent] = useState(false);
  return (
    <SettingsSection
      title="Email (optional)"
      description="A way to reach you. It cannot sign you in, and CONFPAY works without it. Your employer can see it once confirmed."
    >
      <div className="space-y-5">
        {email ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="min-w-0 text-sm font-medium break-all">{email}</p>
            <ActionButton variant="ghost" size="sm" action={removeEmail} pendingLabel="Removing…">
              Remove
            </ActionButton>
          </div>
        ) : null}
        {sent ? (
          <Alert role="status">
            Open the link we sent to confirm the address
            {mailbox ? `. It comes from ${mailbox}, through CONFPAY` : ""}. Until then, nothing
            changes.
          </Alert>
        ) : null}
        <ServerForm
          schema={emailSchema}
          defaultValues={{ email: "" }}
          action={saveEmail}
          onSuccess={(_, form) => {
            form.reset();
            setSent(true);
          }}
          submitLabel={email ? "Change address" : "Add email"}
          pendingLabel="Sending…"
          compact
        >
          {(form) => (
            <Field
              label={email ? "New address" : "Email address"}
              type="email"
              autoComplete="email"
              error={fieldError(form, "email")}
              {...form.register("email")}
            />
          )}
        </ServerForm>
      </div>
    </SettingsSection>
  );
}
