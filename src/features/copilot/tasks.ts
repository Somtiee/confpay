/*
 * Checks that can be started with one click. They run CONFPAY's own tools directly, so they work the
 * same with an AI model, without one, and for organisations that do not want one.
 */

type Kind = "run" | "schedule";
type TaskDetails = {
  title: string;
  hint: string;
  tool: string;
  /** Whether it can be about one run or schedule, and what the tool calls it. */
  subject?: Partial<Record<Kind, string>>;
  input?: Record<string, unknown>;
  needs?: "prepare" | "file";
};

export const TASKS = {
  prepare: {
    title: "Prepare the upcoming payroll",
    hint: "A draft from your schedule, for you to confirm",
    tool: "create_payroll_draft",
    subject: { schedule: "schedule" },
    input: { from: "schedule" },
    needs: "prepare",
  },
  prepare_after: {
    title: "Prepare the cycle after it",
    hint: "The one after the run that is waiting",
    tool: "create_payroll_draft",
    subject: { schedule: "schedule" },
    input: { from: "schedule", after_prepared: true },
    needs: "prepare",
  },
  changes: {
    title: "Review unusual payroll changes",
    hint: "Compares with the previous cycle",
    tool: "compare_payroll_cycles",
    subject: { run: "run", schedule: "schedule" },
  },
  check: {
    title: "Check for problems",
    hint: "Everything the payroll checks can find",
    tool: "validate_payroll_records",
    subject: { run: "run", schedule: "schedule" },
  },
  profiles: {
    title: "Check incomplete employee profiles",
    hint: "Missing jobs, departments, numbers or pay",
    tool: "validate_payroll_records",
    input: { about: "incomplete" },
  },
  duplicates: {
    title: "Find duplicate records",
    hint: "One person twice, or one wallet for two",
    tool: "validate_payroll_records",
    input: { about: "duplicates" },
  },
  wallets: {
    title: "Find missing pay wallets",
    hint: "Who cannot be paid yet, and why",
    tool: "check_wallet_destinations",
  },
  recent: {
    title: "See what changed lately",
    hint: "Agreed pay and pay wallets, last 30 days",
    tool: "get_payroll_changes",
  },
  payment: {
    title: "Explain a failed payment",
    hint: "What happened, and what to do now",
    tool: "get_payment_status",
    subject: { run: "run" },
  },
  report: {
    title: "Generate a payroll summary",
    hint: "What was paid in the last six months",
    tool: "generate_payroll_report",
  },
  file: {
    title: "Check the attached file",
    hint: "Compares it with your records",
    tool: "check_import",
    needs: "file",
  },
} as const satisfies Record<string, TaskDetails>;

export type TaskId = keyof typeof TASKS;
export const isTaskId = (value: unknown): value is TaskId =>
  typeof value === "string" && Object.hasOwn(TASKS, value);
export const taskDetails = (id: TaskId): TaskDetails => TASKS[id];

/** Where a link to the copilot leads: a check that starts by itself, about one thing or in general. */
export const copilotLink = (task: TaskId, subject?: { kind: Kind; id: string }) => ({
  pathname: "/app/employer/copilot" as const,
  query: { task, ...(subject ? { [subject.kind]: subject.id } : {}) },
});

/** Things to say to it, when a model is there to understand them. */
export const PROMPTS = [
  "Prepare the next monthly contractor payroll.",
  "Compare the upcoming payroll with the previous cycle.",
  "Which recipients have no pay wallet yet?",
  "Explain why the last payroll was only partly paid.",
  "Draft an announcement about the next payday.",
] as const;
