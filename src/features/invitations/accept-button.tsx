"use client";

import { useState, useTransition } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { submitAction } from "@/lib/submit-action";
import { acceptInvitation } from "./actions";

export function AcceptInvitation({ token, label }: { token: string; label: string }) {
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  return (
    <div className="space-y-4">
      {message ? (
        <Alert role="alert" variant="danger">
          {message}
        </Alert>
      ) : null}
      <Button
        variant="accent"
        className="w-full"
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            const result = await submitAction(acceptInvitation(token));
            if (result && !result.ok) setMessage(result.message);
          })
        }
      >
        {pending ? "Joining…" : label}
      </Button>
    </div>
  );
}
