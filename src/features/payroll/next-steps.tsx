import { ArrowRight, CalendarClock, ClipboardCheck, Send } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

/** What a saved schedule leads to, and what is left for people to do. */
export function NextSteps({
  prepared,
  waiting,
}: {
  /** When the next run is prepared, already written out. */
  prepared: string;
  /** The run of this schedule that someone still has to finish, if there is one. */
  waiting: { id: string } | null;
}) {
  const steps = [
    {
      icon: CalendarClock,
      title: "The run is prepared",
      text: `By itself, ${prepared}. Or prepare it now with the button above.`,
    },
    {
      icon: ClipboardCheck,
      title: "Check and approve it",
      text: "You get a notification. Open the run under Payroll, look it over and send it for approval.",
    },
    {
      icon: Send,
      title: "Sign and pay",
      text: "An appointed wallet signs, then the treasury wallet pays. Money moves here and not before.",
    },
  ];
  return (
    <Card className="mb-4 p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-sans text-sm font-semibold">What happens next</h2>
        {waiting ? (
          <Button asChild size="sm" variant="accent">
            <Link href={`/app/employer/payroll/${waiting.id}` as Route}>
              Open the waiting run <ArrowRight aria-hidden />
            </Link>
          </Button>
        ) : null}
      </div>
      <ol className="mt-4 grid gap-5 md:grid-cols-3 md:gap-6">
        {steps.map(({ icon: Icon, title, text }) => (
          <li key={title} className="flex gap-3.5">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-accent-soft text-accent-text">
              <Icon aria-hidden className="size-4" />
            </span>
            <span className="text-sm">
              <span className="block font-medium">{title}</span>
              <span className="mt-0.5 block text-muted-foreground">{text}</span>
            </span>
          </li>
        ))}
      </ol>
    </Card>
  );
}
