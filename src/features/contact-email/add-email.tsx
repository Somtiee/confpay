"use client";

import { useState, useTransition } from "react";
import { fieldError, ServerForm } from "@/components/server-form";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { submitAction } from "@/lib/submit-action";
import type { AddressPlace } from "@/server/google/places";
import { confirmCode, confirmWithGoogle, saveEmail } from "./actions";
import { ADDRESS_OUTCOMES, codeSchema, emailSchema } from "./schema";

/** What someone can do to add their address here. See waysToConfirm. */
export type Ways = {
  google: boolean;
  /** The organisation whose mailbox sends the code, if there is one. */
  mailbox: string | null;
};

/** Google says whose address it is, or a code sent to it does. The address signs nobody in. */
export function AddEmail({
  ways: { google, mailbox },
  place,
  changing = false,
  outcome,
}: {
  ways: Ways;
  /** The page this is on, to come back to from Google. */
  place: AddressPlace;
  /** Whether there is an address already. */
  changing?: boolean;
  /** What the address of the page says after coming back from Google. */
  outcome?: string | undefined;
}) {
  const [sent, setSent] = useState<{ to: string; as: "code" | "link" } | null>(null);
  const [problem, setProblem] = useState(outcome ? ADDRESS_OUTCOMES[outcome] : undefined);
  const [leaving, setLeaving] = useState(false);
  const [pending, start] = useTransition();
  const askGoogle = () =>
    start(async () => {
      const result = await submitAction(confirmWithGoogle(place));
      if (!result) return;
      setProblem(result.ok ? undefined : result.message);
      if (!result.ok) return;
      setLeaving(true);
      window.location.assign(result.data);
    });

  if (sent?.as === "code") {
    return (
      <div className="space-y-4">
        <Alert role="status">
          We sent a code to <strong className="font-medium break-all">{sent.to}</strong>. It comes
          from {mailbox ?? "your organisation"}, through CONFPAY. Look in spam too.
        </Alert>
        <ServerForm
          key={sent.to}
          schema={codeSchema}
          defaultValues={{ code: "" }}
          action={confirmCode}
          onSuccess={() => {
            setProblem(undefined);
            setSent(null);
          }}
          submitLabel="Confirm code"
          pendingLabel="Checking…"
          compact
        >
          {(form) => (
            <Field
              label="Code from the email"
              placeholder="ABCD-2345"
              autoComplete="one-time-code"
              autoCapitalize="characters"
              spellCheck={false}
              maxLength={12}
              className="font-mono tracking-widest uppercase"
              error={fieldError(form, "code")}
              {...form.register("code")}
            />
          )}
        </ServerForm>
        <Button variant="ghost" size="sm" onClick={() => setSent(null)}>
          Another address or a new code
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {problem ? (
        <Alert role="alert" variant="danger">
          {problem}
        </Alert>
      ) : null}
      {sent ? (
        <Alert role="status">
          Open the link we sent to confirm the address. Until then, nothing changes.
        </Alert>
      ) : null}
      {google ? (
        <div className="space-y-2">
          <Button variant="outline" disabled={pending || leaving} onClick={askGoogle}>
            {pending || leaving ? "Opening Google…" : "Confirm with Google"}
          </Button>
          <p className="text-sm text-muted-foreground">
            Google tells CONFPAY your address and nothing about your mail.
          </p>
        </div>
      ) : null}
      {google && !mailbox ? (
        <p className="text-sm text-muted-foreground">
          You can also type an address and get a code, once your organisation has connected a Gmail
          account to send it from.
        </p>
      ) : (
        <>
          {google ? (
            <p className="flex items-center gap-3 text-sm text-muted-foreground before:h-px before:flex-1 before:bg-border after:h-px after:flex-1 after:bg-border">
              or
            </p>
          ) : null}
          <ServerForm
            schema={emailSchema}
            defaultValues={{ email: "" }}
            action={saveEmail}
            onSuccess={(as, form) => {
              setProblem(undefined);
              setSent({ to: form.getValues("email"), as });
            }}
            submitLabel={mailbox ? "Email me a code" : changing ? "Change address" : "Add email"}
            pendingLabel="Sending…"
            compact
          >
            {(form) => (
              <Field
                label={changing ? "New address" : "Email address"}
                type="email"
                autoComplete="email"
                error={fieldError(form, "email")}
                {...form.register("email")}
              />
            )}
          </ServerForm>
        </>
      )}
    </div>
  );
}
