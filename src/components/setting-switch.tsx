"use client";

import { useState, useTransition } from "react";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/components/ui/toast";
import type { ActionResult } from "@/lib/action-result";
import { submitAction } from "@/lib/submit-action";

/** A switch that saves itself, and goes back when saving fails. */
export function SettingSwitch({
  label,
  hint,
  checked,
  action,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  /** A server action. */
  action: (checked: boolean) => Promise<ActionResult>;
}) {
  const [shown, setShown] = useState(checked);
  const [, startTransition] = useTransition();
  const toast = useToast();
  return (
    <Switch
      label={label}
      hint={hint}
      checked={shown}
      onCheckedChange={(next) => {
        setShown(next);
        startTransition(async () => {
          const result = await submitAction(action(next));
          if (!result || result.ok) return;
          setShown(!next);
          toast({ tone: "danger", title: result.message });
        });
      }}
    />
  );
}
