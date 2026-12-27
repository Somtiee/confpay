import type { CopilotOutcome } from "@/server/supabase/database.types";

/* What the copilot did, in one line each. The database keeps counts, so there is nothing else here. */

const DID: Record<string, string> = {
  get_payroll_summary: "Looked at where payroll stands",
  get_upcoming_payroll: "Read the next pay dates",
  get_payroll_history: "Looked through pay runs",
  get_workforce_summary: "Counted the workforce",
  find_people: "Looked people up",
  get_payroll_changes: "Looked for recent changes",
  validate_payroll_records: "Checked records",
  compare_payroll_cycles: "Compared two cycles",
  check_recipient_eligibility: "Checked who can be paid",
  check_wallet_destinations: "Checked pay wallets",
  get_payroll_draft: "Opened a draft",
  get_schedule_details: "Read the schedules",
  get_payment_status: "Followed payments",
  generate_payroll_report: "Added up what was paid",
  check_import: "Checked a file",
};
const DRAFT: Partial<Record<CopilotOutcome, string>> = {
  proposed: "Proposed a draft, not confirmed yet",
  confirming: "A draft is being saved",
  confirmed: "Saved a draft that was confirmed",
  discarded: "Proposed a draft that was discarded",
  expired: "Proposed a draft that nobody confirmed",
  done: "Asked what a draft should hold",
};
const COUNTS: Record<string, [one: string, many: string]> = {
  people: ["person", "people"],
  problems: ["confirmed problem", "confirmed problems"],
  unusual: ["thing worth a look", "things worth a look"],
  rows: ["row", "rows"],
  payments: ["payment", "payments"],
  left_out: ["left out", "left out"],
  changes: ["change", "changes"],
};

export function describeAction({
  tool,
  outcome,
  details,
}: {
  tool: string;
  outcome: CopilotOutcome;
  details: Record<string, string | number>;
}): string {
  const drafting = tool === "create_payroll_draft";
  const did =
    (drafting ? DRAFT[outcome] : DID[tool]) ?? (drafting ? "Prepared a draft" : "Used a tool");
  const counts = Object.entries(COUNTS).flatMap(([key, [one, many]]) => {
    const n = Number(details[key]);
    return n > 0 ? [`${n} ${n === 1 ? one : many}`] : [];
  });
  const ending =
    outcome === "refused"
      ? "not allowed"
      : outcome === "failed"
        ? "did not work"
        : counts.join(", ");
  return ending ? `${did}: ${ending}` : did;
}
