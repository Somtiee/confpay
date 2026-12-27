"use client";

import { useState, useTransition } from "react";
import { useHideWhenAway } from "@/features/money/use-hide-when-away";
import { submitAction } from "@/lib/submit-action";
import type { PayRecord } from "@/server/pay-record";
import { type RecordTarget, showPayRecord } from "./own-record";

/** Asks the server for one's own payroll record, on a click, and forgets it when it is hidden. */
export function usePayRecord(target: RecordTarget) {
  const [record, setRecord] = useState<PayRecord | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [loading, startTransition] = useTransition();
  const hide = () => setRecord(null);
  useHideWhenAway(record !== null, hide);
  const toggle = () => {
    setProblem(null);
    if (record) return hide();
    startTransition(async () => {
      const result = await submitAction(showPayRecord(target));
      if (!result) return;
      if (result.ok) setRecord(result.data);
      else setProblem(result.message);
    });
  };
  return { record, problem, loading, toggle };
}
