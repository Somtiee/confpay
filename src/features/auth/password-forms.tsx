"use client";

import { fieldError, ServerForm } from "@/components/server-form";
import { Field } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import { changePassword, resetPassword } from "./actions";
import { changePasswordSchema, resetPasswordSchema } from "./schema";

export function ResetPasswordForm() {
  return (
    <ServerForm
      schema={resetPasswordSchema}
      defaultValues={{ password: "" }}
      action={resetPassword}
      submitLabel="Save password"
      pendingLabel="Saving…"
    >
      {(form) => (
        <Field
          label="New password"
          type="password"
          autoComplete="new-password"
          hint="At least 10 characters"
          error={fieldError(form, "password")}
          {...form.register("password")}
        />
      )}
    </ServerForm>
  );
}

export function ChangePasswordForm() {
  const toast = useToast();
  return (
    <ServerForm
      schema={changePasswordSchema}
      defaultValues={{ currentPassword: "", password: "" }}
      action={changePassword}
      onSuccess={(_, form) => {
        form.reset();
        toast({
          tone: "success",
          title: "Password changed",
          description: "Your other devices have been signed out.",
        });
      }}
      submitLabel="Change password"
      pendingLabel="Saving…"
      compact
    >
      {(form) => (
        <>
          <Field
            label="Current password"
            type="password"
            autoComplete="current-password"
            error={fieldError(form, "currentPassword")}
            {...form.register("currentPassword")}
          />
          <Field
            label="New password"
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
