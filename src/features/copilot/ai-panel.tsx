"use client";

import { Check, X } from "lucide-react";
import { useState, useTransition } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { StatusBadge } from "@/components/ui/status-badge";
import { submitAction } from "@/lib/submit-action";
import { clearConversations, setCopilotAi } from "./actions";

const SENT = [
  "What you type to the copilot",
  "Counts, dates and states, such as “3 people have no pay wallet”",
  "Code names in place of people, runs and schedules",
];
const KEPT = [
  "Names, email addresses and wallet addresses from your records",
  "Salaries, amounts and totals from your records",
  "What is in a file you attach",
];

/** Whether an AI takes part, which one, and exactly what it gets to see. */
export function AiPanel({
  organisationId,
  provider,
  enabled,
  owner,
}: {
  organisationId: string;
  provider: { company: string; product: string } | null;
  enabled: boolean;
  owner: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [cleared, setCleared] = useState(false);
  const [pending, start] = useTransition();
  const on = enabled && provider !== null;
  const change = (next: boolean) => {
    setProblem(null);
    start(async () => {
      const result = await submitAction(setCopilotAi(organisationId, next));
      if (result?.ok) setOpen(false);
      else setProblem(result?.message ?? "That did not work. Try again.");
    });
  };

  return (
    <section aria-labelledby="copilot-ai" className="p-5 text-sm">
      <div className="flex items-center justify-between gap-3">
        <h2 id="copilot-ai" className="font-sans font-semibold">
          AI
        </h2>
        <StatusBadge tone={on ? "success" : "neutral"} {...(on ? {} : { icon: X })}>
          {on ? "On" : provider ? "Off" : "Not connected"}
        </StatusBadge>
      </div>
      <p className="mt-2 text-muted-foreground">
        {!provider
          ? "This site has no AI model yet, so you cannot type requests. Every check on this page works without one."
          : on
            ? `${provider.product} by ${provider.company} understands what you type. It never sees names, wallets or amounts from your records.`
            : owner
              ? "Turn it on to ask in your own words. Every check on this page works without it."
              : "An owner of your organisation can turn it on. Every check on this page works without it."}
      </p>
      {provider ? (
        <Dialog
          open={open}
          onOpenChange={(next) => {
            setOpen(next);
            setProblem(null);
          }}
        >
          <DialogTrigger asChild>
            <Button
              size="sm"
              variant={owner && !on ? "primary" : "outline"}
              className="mt-3.5 w-full"
            >
              {owner && !on ? "Turn on AI" : "What the AI sees"}
            </Button>
          </DialogTrigger>
          <DialogContent
            title={owner && !on ? "Let an AI understand your requests?" : "What the AI sees"}
            description={`Requests you type go to ${provider.company}, which runs ${provider.product}. The checks behind them run here.`}
            className="sm:max-w-lg"
          >
            <div className="grid gap-5 text-sm sm:grid-cols-2">
              <div>
                <h3 className="font-sans font-semibold">Is sent</h3>
                <ul className="mt-2.5 space-y-2">
                  {SENT.map((line) => (
                    <li key={line} className="flex gap-2">
                      <Check aria-hidden className="mt-0.5 size-4 shrink-0 text-accent-text" />
                      {line}
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <h3 className="font-sans font-semibold">Stays here</h3>
                <ul className="mt-2.5 space-y-2">
                  {KEPT.map((line) => (
                    <li key={line} className="flex gap-2">
                      <X aria-hidden className="mt-0.5 size-4 shrink-0 text-success" />
                      {line}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
            <p className="mt-5 text-sm text-muted-foreground">
              If you type a name or an amount yourself, that is sent too. {provider.company} may
              keep requests for up to 30 days. The AI cannot approve, sign or pay anything.
            </p>
            {problem ? (
              <Alert role="alert" variant="danger" className="mt-4">
                {problem}
              </Alert>
            ) : null}
            {owner ? (
              <Button
                variant={on ? "danger" : "accent"}
                disabled={pending}
                onClick={() => change(!on)}
                className="mt-6 w-full"
              >
                {on ? "Turn off AI for everyone" : "Turn on for the organisation"}
              </Button>
            ) : null}
          </DialogContent>
        </Dialog>
      ) : null}
      <p className="mt-3.5 text-xs text-muted-foreground">
        What you ask is kept encrypted for 30 days, for you only.{" "}
        <button
          type="button"
          disabled={pending || cleared}
          onClick={() =>
            start(async () => {
              const result = await submitAction(clearConversations(organisationId));
              if (result?.ok) setCleared(true);
              else setProblem(result?.message ?? "That did not work. Try again.");
            })
          }
          className="font-medium text-foreground underline underline-offset-4 disabled:no-underline"
        >
          {cleared ? "Deleted." : "Delete it now"}
        </button>
      </p>
      {problem && !open ? (
        <p role="alert" className="mt-2 text-xs text-danger">
          {problem}
        </p>
      ) : null}
    </section>
  );
}
