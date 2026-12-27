"use client";

import { CircleCheck, CircleSlash } from "lucide-react";
import { useState, useTransition } from "react";
import { CopilotActionCard } from "@/components/product/copilot-action-card";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { submitAction } from "@/lib/submit-action";
import { cn } from "@/lib/utils";
import { confirmMessage, discardProposal } from "./actions";
import type { Card } from "./cards";

/** A message that nobody has seen yet. A person reads it, and decides whether it goes anywhere. */
export function MessageView({
  card,
  organisationId,
}: {
  card: Extract<Card, { kind: "message" }>;
  organisationId: string;
}) {
  const { id, use, title, body, audience, reach, facts } = card;
  const [byEmail, setByEmail] = useState(card.byEmail);
  const [decided, setDecided] = useState<"used" | "discarded" | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const announcing = use === "announcement";
  const decide = (choice: "used" | "discarded") =>
    start(async () => {
      setProblem(null);
      const result = await submitAction(
        choice === "used"
          ? confirmMessage(organisationId, id, announcing && byEmail)
          : discardProposal(organisationId, id),
      );
      if (result?.ok) setDecided(choice);
      else setProblem(result?.message ?? "That did not work. Try again.");
    });

  return (
    <CopilotActionCard
      source={decided === "used" ? "verified" : "proposal"}
      title={announcing ? "Announcement" : "Note in every invitation"}
      label={
        decided === "used"
          ? announcing
            ? "Posted"
            : "Saved"
          : decided === "discarded"
            ? "Discarded"
            : announcing
              ? "Draft, not posted"
              : "Draft, not saved"
      }
      className={cn("transition-opacity", decided === "discarded" && "opacity-65")}
      footer={
        <div className="p-1">
          {problem ? (
            <Alert role="alert" variant="danger" className="mb-3">
              {problem}
            </Alert>
          ) : null}
          {decided ? (
            <p role="status" className="flex items-center gap-2 py-1.5">
              {decided === "used" ? (
                <CircleCheck aria-hidden className="size-4 text-success" />
              ) : (
                <CircleSlash aria-hidden className="size-4 text-muted-foreground" />
              )}
              {decided === "discarded"
                ? "Discarded. Nobody saw it."
                : !announcing
                  ? "Saved. It is in every invitation you email from now on."
                  : byEmail
                    ? "Posted in CONFPAY, and the emails are on their way."
                    : "Posted in CONFPAY."}
            </p>
          ) : (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
              <div className="flex flex-wrap gap-2 max-sm:w-full">
                <Button
                  variant="accent"
                  disabled={pending}
                  onClick={() => decide("used")}
                  className="max-sm:flex-1"
                >
                  {announcing ? (byEmail ? "Post and send" : "Post it") : "Use this note"}
                </Button>
                <Button variant="ghost" disabled={pending} onClick={() => decide("discarded")}>
                  Discard
                </Button>
              </div>
              <p className="min-w-0 flex-1 basis-52 text-xs text-muted-foreground">
                The copilot wrote this. Read it before you use it. It goes out in your
                organisation&apos;s name, and it approves and pays nothing.
              </p>
            </div>
          )}
        </div>
      }
    >
      <div className="space-y-3 px-4 py-4">
        {announcing ? <h4 className="text-base font-semibold break-words">{title}</h4> : null}
        <p className="break-words whitespace-pre-line">{body}</p>
      </div>
      <div className="space-y-3 border-t bg-subtle px-4 py-3">
        <ul className="space-y-0.5 text-muted-foreground">
          <li>
            For: {audience}
            {reach
              ? `, ${reach.people} ${reach.people === 1 ? "person" : "people"}. ${reach.byEmail} can get an email.`
              : ""}
          </li>
          {facts.map((fact) => (
            <li key={fact}>{fact}</li>
          ))}
        </ul>
        {announcing && decided === null ? (
          <Switch
            label="Send it by email as well"
            hint="Each person gets an email of their own"
            checked={byEmail}
            onCheckedChange={setByEmail}
          />
        ) : null}
      </div>
    </CopilotActionCard>
  );
}
