"use client";

import { useState } from "react";
import { fieldError, ServerForm } from "@/components/server-form";
import { Alert } from "@/components/ui/alert";
import { Field } from "@/components/ui/field";
import { registerAccount } from "./actions";
import { ResendConfirmation } from "./resend-confirmation";
import { registerSchema } from "./schema";

/** `email` is fixed when someone registers for an invitation: only that address can accept it. */
export function RegisterForm({ email }: { email?: string }) {
  const [sentTo, setSentTo] = useState<string | null>(null);

  if (sentTo) {
    return (
      <div className="space-y-4">
        <Alert role="status" variant="success">
          Check your inbox at {sentTo}. Open the link in our email to continue.
        </Alert>
        <ResendConfirmation email={sentTo} />
      </div>
    );
  }

  return (
    <ServerForm
      schema={registerSchema}
      defaultValues={{ fullName: "", email: email ?? "", password: "" }}
      action={registerAccount}
      onSuccess={(_, form) => setSentTo(form.getValues("email"))}
      submitLabel="Create account"
      pendingLabel="Creating account…"
    >
      {(form) => (
        <>
          <Field
            label="Your name"
            autoComplete="name"
            error={fieldError(form, "fullName")}
            {...form.register("fullName")}
          />
          <Field
            label="Email"
            type="email"
            autoComplete="email"
            readOnly={email !== undefined}
            hint={email === undefined ? undefined : "The address your invitation was sent to"}
            error={fieldError(form, "email")}
            {...form.register("email")}
          />
          <Field
            label="Password"
            type="password"
            autoComplete="new-password"
            hint="At least 10 characters"
            error={fieldError(form, "password")}
            {...form.register("password")}
          />
        </>
      )}
    </ServerForm>
  );
}
