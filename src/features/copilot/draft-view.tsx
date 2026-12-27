"use client";

import {
  ArrowRight,
  CalendarDays,
  CircleCheck,
  CircleSlash,
  LoaderCircle,
  Users,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import type { Route } from "next";
import Link from "next/link";
import { useState, useTransition } from "react";
import { settle } from "@/components/motion/transitions";
import { CopilotActionCard } from "@/components/product/copilot-action-card";
import { Person } from "@/components/product/person";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { formatDate } from "@/lib/format-date";
import { submitAction } from "@/lib/submit-action";
import { cn } from "@/lib/utils";
import { confirmProposal, discardProposal } from "./actions";
import { FindingsBody, Some } from "./card-view";
import type { Card } from "./cards";

/** A pay run that does not exist yet. A person looks at it and says yes or no. */
export function DraftView({
  card,
  organisationId,
}: {
  card: Extract<Card, { kind: "draft" }>;
  organisationId: string;
}) {
  const { id, name, payDate, reading, lines, total, included, findings, schedule } = card;
  const [decided, setDecided] = useState<{ runId: string } | "discarded" | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [wish, setWish] = useState<"save" | "discard" | null>(null);
  const [pending, start] = useTransition();
  const errors = findings.filter(({ level }) => level === "error").length;
  const saved = decided !== null && decided !== "discarded";

  const save = () => {
    setWish("save");
    setProblem(null);
    start(async () => {
      const result = await submitAction(confirmProposal(organisationId, id));
      if (result?.ok) setDecided(result.data);
      else setProblem(result?.message ?? "The draft was not saved. Try again.");
    });
  };
  const discard = () => {
    setWish("discard");
    setProblem(null);
    start(async () => {
      const result = await submitAction(discardProposal(organisationId, id));
      if (result?.ok) setDecided("discarded");
      else setProblem(result?.message ?? "That did not work. Try again.");
    });
  };

  return (
    <CopilotActionCard
      source={saved ? "verified" : "proposal"}
      title={name}
      {...(saved
        ? { label: "Saved as a draft" }
        : decided === "discarded"
          ? { label: "Discarded, not saved" }
          : {})}
      className={cn("transition-opacity", decided === "discarded" && "opacity-65")}
      footer={
        <div className="p-1">
          {problem ? (
            <Alert role="alert" variant="danger" className="mb-3">
              {problem}
            </Alert>
          ) : null}
          <AnimatePresence mode="wait" initial={false}>
            {decided === null ? (
              <motion.div
                key="ask"
                exit={{ opacity: 0 }}
                className="flex flex-wrap items-center gap-x-4 gap-y-3"
              >
                <div className="flex flex-wrap gap-2 max-sm:w-full">
                  <Button
                    variant="accent"
                    disabled={pending}
                    onClick={save}
                    className="max-sm:flex-1"
                  >
                    {pending && wish === "save" ? (
                      <LoaderCircle aria-hidden className="motion-safe:animate-spin" />
                    ) : null}
                    Save as draft
                  </Button>
                  <Button variant="ghost" disabled={pending} onClick={discard}>
                    Discard
                  </Button>
                </div>
                <p className="min-w-0 flex-1 basis-52 text-xs text-muted-foreground">
                  This saves a pay run for people to check. It approves nothing and pays nobody.
                </p>
              </motion.div>
            ) : (
              <motion.div
                key="decided"
                role="status"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={settle}
                className="flex flex-wrap items-center gap-x-4 gap-y-3"
              >
                {decided === "discarded" ? (
                  <p className="flex items-center gap-2 py-1.5">
                    <CircleSlash aria-hidden className="size-4 text-muted-foreground" />
                    Discarded. Nothing was saved.
                  </p>
                ) : (
                  <>
                    <p className="flex min-w-0 flex-1 basis-60 items-start gap-2">
                      <CircleCheck aria-hidden className="mt-0.5 size-4 shrink-0 text-success" />
                      <span>
                        <span className="block font-medium">Saved as a draft</span>
                        <span className="text-muted-foreground">
                          Next, a person checks it and sends it for approval.
                        </span>
                      </span>
                    </p>
                    <Button asChild variant="primary" className="max-sm:w-full">
                      <Link href={`/app/employer/payroll/${decided.runId}` as Route}>
                        Open the pay run <ArrowRight aria-hidden />
                      </Link>
                    </Button>
                  </>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      }
    >
      <div className="grid gap-4 px-4 py-4 sm:grid-cols-[1fr_auto] sm:items-end">
        <div>
          <p className="text-xs text-muted-foreground">Total to pay</p>
          <p className="mt-0.5 font-display text-3xl font-semibold tracking-tight break-words tabular-nums">
            {total}
          </p>
        </div>
        <ul className="flex flex-wrap gap-x-5 gap-y-1.5 text-muted-foreground">
          <li className="flex items-center gap-1.5">
            <CalendarDays aria-hidden className="size-4" /> {formatDate(payDate)}
          </li>
          <li className="flex items-center gap-1.5">
            <Users aria-hidden className="size-4" /> {included} of {lines.length}{" "}
            {lines.length === 1 ? "person" : "people"}
          </li>
        </ul>
      </div>
      <section aria-label="How I read your request" className="border-y bg-subtle px-4 py-3">
        <h4 className="font-sans text-xs font-semibold">How this was put together</h4>
        <ul className="mt-1 space-y-0.5 text-muted-foreground">
          {[...reading, ...(schedule ? [schedule] : [])].map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </section>
      <Some rows={lines} what="people">
        {({ id: person, name: who, detail, amount, note, excluded }) => (
          <li
            key={person}
            className={cn(
              "flex items-center justify-between gap-3 px-4 py-2.5",
              excluded && "bg-subtle/60",
            )}
          >
            <Person name={who} detail={excluded ?? (note || detail)} />
            {excluded ? (
              <span className="shrink-0 text-xs font-medium text-muted-foreground">Left out</span>
            ) : (
              <span
                className={cn(
                  "shrink-0 text-right font-medium tabular-nums",
                  amount === null && "text-danger",
                )}
              >
                {amount ?? "No amount"}
              </span>
            )}
          </li>
        )}
      </Some>
      <div className="border-t">
        {errors > 0 ? (
          <p className="px-4 pt-3.5 text-muted-foreground">
            You can save this now.{" "}
            {errors === 1 ? "The confirmed problem has" : "Confirmed problems have"} to be solved
            before it can go for approval.
          </p>
        ) : null}
        <FindingsBody
          findings={findings}
          clear="The payroll checks have nothing to say about it."
        />
      </div>
    </CopilotActionCard>
  );
}
