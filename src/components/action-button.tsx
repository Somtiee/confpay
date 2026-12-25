"use client";

import { type ComponentProps, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import type { ActionResult } from "@/lib/action-result";
import { submitAction } from "@/lib/submit-action";

/** Runs a server action that needs no input. Failures become a toast. */
export function ActionButton({
  action,
  pendingLabel,
  onDone,
  disabled = false,
  children,
  ...props
}: Omit<ComponentProps<typeof Button>, "onClick" | "action"> & {
  action: () => Promise<ActionResult>;
  pendingLabel: string;
  onDone?: () => void;
}) {
  const [pending, startTransition] = useTransition();
  const toast = useToast();
  return (
    <Button
      type="button"
      disabled={pending || disabled}
      onClick={() =>
        startTransition(async () => {
          const result = await submitAction(action());
          if (!result) return;
          if (result.ok) onDone?.();
          else toast({ tone: "danger", title: result.message });
        })
      }
      {...props}
    >
      {pending ? pendingLabel : children}
    </Button>
  );
}
