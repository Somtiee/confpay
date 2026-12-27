import "server-only";
import type { TaskId } from "@/features/copilot/tasks";
import { countRuns } from "@/features/payroll/queries";
import type { Records } from "./records";

const shortDate = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});

export type Signal = {
  id: string;
  label: string;
  value: string;
  note: string;
  attention: boolean;
  /** What a click has it look into. */
  action: string;
  task: TaskId;
  subject: { kind: "run" | "schedule"; id: string } | null;
};

/** Where payroll stands now, from the records, and what could be asked about each part of it. */
export async function getBriefing(
  organisationId: string,
  records: Records,
  prepares: boolean,
): Promise<Signal[]> {
  const [staff, upcoming, schedules, runs, counts] = await Promise.all([
    records.staff(),
    records.upcoming(),
    records.schedules(),
    records.runs(),
    countRuns(organisationId),
  ]);
  const people = staff.filter(({ payState }) => payState !== "excluded");
  const ready = people.filter(({ payState }) => payState === "ready").length;
  const next = [...upcoming].sort((a, b) => a.payDate.localeCompare(b.payDate))[0];
  const plan = next && schedules.find(({ id }) => id === next.planId);
  const toReview = runs.find((run) => run.status === "review_required" && !run.submittedAt);
  const unpaid = runs.find(({ status }) => ["partially_completed", "failed"].includes(status));

  return [
    next && plan
      ? {
          id: "next",
          label: "Next cycle",
          value: shortDate.format(new Date(next.payDate)),
          note: `${plan.name}. Prepares itself on ${shortDate.format(new Date(next.cutoffDate))}`,
          attention: false,
          ...(prepares
            ? { action: "Prepare it now", task: "prepare" as const }
            : { action: "Check its people", task: "check" as const }),
          subject: { kind: "schedule" as const, id: plan.id },
        }
      : {
          id: "next",
          label: "Next cycle",
          value: "None",
          note: "No schedule is active",
          attention: false,
          action: "Check your records",
          task: "check" as const,
          subject: null,
        },
    {
      id: "people",
      label: "Can be paid",
      value: `${ready} of ${people.length}`,
      note:
        people.length === 0
          ? "Nobody has joined yet"
          : ready === people.length
            ? "Everyone has a pay wallet"
            : "The others are not ready yet",
      attention: ready < people.length,
      action: ready < people.length ? "See what is missing" : "Check pay wallets",
      task: "wallets",
      subject: null,
    },
    {
      id: "review",
      label: "Runs to review",
      value: String(counts.toReview),
      note: toReview?.name ?? "Nothing is waiting for you",
      attention: counts.toReview > 0,
      action: toReview ? "Compare with last time" : "Look for unusual changes",
      task: "changes",
      subject: toReview ? { kind: "run", id: toReview.id } : null,
    },
    {
      id: "payments",
      label: "Approved, not paid",
      value: String(counts.payment),
      note: unpaid?.name ?? (counts.payment > 0 ? "Waiting for signatures" : "Nothing is open"),
      attention: counts.payment > 0,
      action: unpaid ? "Explain why" : "Follow payments",
      task: "payment",
      subject: unpaid ? { kind: "run", id: unpaid.id } : null,
    },
  ];
}
