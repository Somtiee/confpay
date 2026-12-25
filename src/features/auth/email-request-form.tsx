"use client";

import { useState } from "react";
import { fieldError, ServerForm } from "@/components/server-form";
import { Alert } from "@/components/ui/alert";
import { Field } from "@/components/ui/field";
import { requestPasswordReset, resendConfirmation } from "./actions";
import { emailOnlySchema } from "./schema";

const PURPOSES = {
  reset: {
    action: requestPasswordReset,
    submitLabel: "Send reset link",
    sent: (email: string) =>
      `If ${email} has an account, a link to choose a new password is on its way.`,
  },
  confirm: {
    action: resendConfirmation,
    submitLabel: "Send confirmation link",
    sent: (email: string) => `If ${email} is waiting to be confirmed, a new link is on its way.`,
  },
};

/** Asks for an address and sends it a link. Never says whether the address has an account. */
export function EmailRequestForm({ purpose }: { purpose: keyof typeof PURPOSES }) {
  const [sentTo, setSentTo] = useState<string | null>(null);
  const { action, submitLabel, sent } = PURPOSES[purpose];

  if (sentTo) {
    return (
      <Alert role="status" variant="success">
        {sent(sentTo)}
      </Alert>
    );
  }
  return (
    <ServerForm
      schema={emailOnlySchema}
      defaultValues={{ email: "" }}
      action={action}
      onSuccess={(_, form) => setSentTo(form.getValues("email"))}
      submitLabel={submitLabel}
      pendingLabel="Sending…"
    >
      {(form) => (
        <Field
          label="Email"
          type="email"
          autoComplete="email"
          error={fieldError(form, "email")}
          {...form.register("email")}
        />
      )}
    </ServerForm>
  );
}
