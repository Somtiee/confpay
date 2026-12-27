"use client";

import { ArrowRight } from "lucide-react";
import { useRouter } from "next/navigation";
import { type FormEvent, useState, useTransition } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { ChoiceGroup } from "@/components/ui/choice-group";
import { Field } from "@/components/ui/field";
import { submitAction } from "@/lib/submit-action";
import { createRun } from "./actions";
import { RUN_KINDS } from "./runs";
import type { NewRunInput } from "./schema";

const KINDS = RUN_KINDS.filter(({ value }) => value !== "regular" && value !== "adjustment");

/** Starts a run outside the plans. Who and how much comes next, in the studio. */
export function NewRunForm({
  organisationId,
  today,
  correcting,
}: {
  organisationId: string;
  today: string;
  /** A finished run that this one makes up for. */
  correcting: { id: string; name: string } | null;
}) {
  const router = useRouter();
  const [key] = useState(() => crypto.randomUUID());
  const [kind, setKind] = useState<NewRunInput["kind"]>(correcting ? "adjustment" : "one_time");
  const [name, setName] = useState(correcting ? `Correction of ${correcting.name}` : "");
  const [payDate, setPayDate] = useState(today);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, startTransition] = useTransition();

  const submit = (event: FormEvent) => {
    event.preventDefault();
    startTransition(async () => {
      const result = await submitAction(
        createRun(organisationId, {
          key,
          kind,
          name,
          payDate,
          ...(correcting ? { correctsId: correcting.id } : {}),
        }),
      );
      if (!result) return;
      setProblem(result.ok ? null : result.message);
      if (result.ok) router.push(`/app/employer/payroll/${result.data}`);
    });
  };
  return (
    <form onSubmit={submit} className="space-y-6 p-5 sm:p-7">
      {problem ? (
        <Alert role="alert" variant="danger">
          {problem}
        </Alert>
      ) : null}
      {correcting ? (
        <p className="text-sm text-muted-foreground">
          {correcting.name} is finished and stays as it is. This run pays what it left short, and
          keeps a link to it. To take something back, agree on it with the person: a payment cannot
          be pulled back from someone&apos;s wallet.
        </p>
      ) : (
        <ChoiceGroup
          legend="What kind of run?"
          name="kind"
          options={KINDS}
          selected={kind}
          onChange={(event) => setKind(event.target.value as NewRunInput["kind"])}
          className="sm:grid-cols-2"
        />
      )}
      <Field
        label="What is it for?"
        placeholder="Such as December bonuses"
        hint="People who are paid see this name, so keep amounts and private details out of it."
        required
        maxLength={120}
        value={name}
        onChange={(event) => setName(event.target.value)}
      />
      <Field
        label="Pay date"
        type="date"
        required
        min={today}
        value={payDate}
        onChange={(event) => setPayDate(event.target.value)}
      />
      <Button type="submit" variant="accent" size="lg" className="w-full" disabled={busy}>
        {busy ? "One moment…" : "Choose people"} <ArrowRight aria-hidden />
      </Button>
    </form>
  );
}
