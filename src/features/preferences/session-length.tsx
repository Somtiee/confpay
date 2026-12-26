"use client";

import { useState, useTransition } from "react";
import { ChoiceGroup } from "@/components/ui/choice-group";
import { useToast } from "@/components/ui/toast";
import { submitAction } from "@/lib/submit-action";
import type { UserSettings } from "@/server/supabase/database.types";
import { saveSetting } from "./actions";

type Hours = UserSettings["session_hours"];

/** Shorter is safer on a computer other people use. */
export function SessionLength({ hours }: { hours: Hours }) {
  const [chosen, setChosen] = useState(hours);
  const [, startTransition] = useTransition();
  const toast = useToast();
  return (
    <ChoiceGroup
      legend="Sign me out after"
      name="session-length"
      className="grid-cols-3"
      options={[
        { value: "1", label: "1 hour" },
        { value: "8", label: "8 hours" },
        { value: "24", label: "1 day" },
      ]}
      selected={String(chosen)}
      onChange={(event) => {
        const next = Number(event.target.value) as Hours;
        setChosen(next);
        startTransition(async () => {
          const result = await submitAction(saveSetting({ session_hours: next }));
          if (!result) return;
          if (!result.ok) setChosen(chosen);
          toast(
            result.ok
              ? { tone: "success", title: "Saved. It counts from your next sign-in." }
              : { tone: "danger", title: result.message },
          );
        });
      }}
    />
  );
}
