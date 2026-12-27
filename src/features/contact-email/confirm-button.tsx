"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import type { ActionResult } from "@/lib/action-result";
import { submitAction } from "@/lib/submit-action";
import { confirmAddress, confirmEmail } from "./actions";

export function ConfirmEmailButton({
  token,
  own = false,
}: {
  token: string;
  /** Whether CONFPAY sent the link itself, and not Supabase. */
  own?: boolean;
}) {
  const [result, setResult] = useState<ActionResult | null>(null);
  const [pending, startTransition] = useTransition();

  if (result?.ok) {
    return (
      <div className="space-y-4">
        <Alert role="status" variant="success">
          Your email address is confirmed.
        </Alert>
        <Button variant="accent" className="w-full" asChild>
          <Link href="/app">Continue to CONFPAY</Link>
        </Button>
      </div>
    );
  }
  return (
    <div className="space-y-4">
      {result ? (
        <Alert role="alert" variant="danger">
          {result.message}
        </Alert>
      ) : null}
      <Button
        variant="accent"
        className="w-full"
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            const answer = await submitAction(own ? confirmAddress(token) : confirmEmail(token));
            if (answer) setResult(answer);
          })
        }
      >
        {pending ? "Confirming…" : "Confirm my email"}
      </Button>
    </div>
  );
}
