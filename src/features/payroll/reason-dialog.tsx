"use client";

import { type ComponentProps, type FormEvent, useState, useTransition } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import type { ActionResult } from "@/lib/action-result";
import { submitAction } from "@/lib/submit-action";

/** Asks why before it does something that cannot be undone. The reason is kept with the run. */
export function ReasonDialog({
  trigger,
  title,
  description,
  confirm,
  placeholder,
  action,
  variant = "ghost",
}: {
  trigger: string;
  title: string;
  description: string;
  confirm: string;
  placeholder?: string;
  action: (reason: string) => Promise<ActionResult>;
  variant?: ComponentProps<typeof Button>["variant"];
}) {
  const [open, setOpen] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, startTransition] = useTransition();
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const reason = String(new FormData(event.currentTarget).get("reason") ?? "");
    startTransition(async () => {
      const result = await submitAction(action(reason));
      if (!result) return;
      setProblem(result.ok ? null : result.message);
      if (result.ok) setOpen(false);
    });
  };
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant={variant} size="sm">
          {trigger}
        </Button>
      </DialogTrigger>
      <DialogContent title={title} description={description}>
        <form onSubmit={submit} className="space-y-4">
          {problem ? (
            <Alert role="alert" variant="danger">
              {problem}
            </Alert>
          ) : null}
          <Field
            label="Reason"
            name="reason"
            required
            maxLength={200}
            autoComplete="off"
            placeholder={placeholder}
          />
          <Button type="submit" variant="danger" className="w-full" disabled={busy}>
            {busy ? "One moment…" : confirm}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
