"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { submitAction } from "@/lib/submit-action";
import { resendConfirmation } from "./actions";

export function ResendConfirmation({ email }: { email: string }) {
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  return (
    <div className="text-sm text-muted-foreground">
      <p>Nothing there? Look in your spam folder, or send it again.</p>
      <Button
        variant="outline"
        size="sm"
        className="mt-3"
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            const result = await submitAction(resendConfirmation({ email }));
            setMessage(
              result?.ok ? "Sent. It can take a minute to arrive." : (result?.message ?? null),
            );
          })
        }
      >
        {pending ? "Sending…" : "Send again"}
      </Button>
      <p role="status" className="mt-2 min-h-5">
        {message}
      </p>
    </div>
  );
}
