import {
  Ban,
  CircleCheck,
  CircleDashed,
  CircleX,
  FilePenLine,
  LoaderCircle,
  type LucideIcon,
  PauseCircle,
  PenLine,
  SearchCheck,
  Send,
  TriangleAlert,
  UserCheck,
} from "lucide-react";

/** What a run is for. "regular" ones come from a plan; people start the others. */
export const RUN_KINDS = [
  { value: "regular", label: "Regular pay", summary: "Prepared by a plan." },
  { value: "one_time", label: "One-time payout", summary: "Paid once, to anyone you choose." },
  { value: "contractor", label: "Contractor payout", summary: "For work contractors have done." },
  { value: "bonus", label: "Bonus", summary: "Extra pay, apart from the regular run." },
  { value: "off_cycle", label: "Off-cycle pay", summary: "Regular pay that cannot wait." },
  { value: "adjustment", label: "Correction", summary: "Pays what a finished run left short." },
] as const;
export type RunKind = (typeof RUN_KINDS)[number]["value"];
export const kindLabel = (kind: RunKind) => RUN_KINDS.find(({ value }) => value === kind)!.label;

/** Mirrors the check on payroll_runs. The database decides which may follow which. */
export type RunStatus =
  | "draft"
  | "preparing"
  | "review_required"
  | "approved"
  | "execution_queued"
  | "processing"
  | "completed"
  | "partially_completed"
  | "failed"
  | "rejected"
  | "cancelled"
  | "paused";

export type RunState = { status: RunStatus; submittedAt: string | null };

type Tone = "neutral" | "progress" | "success" | "warning" | "danger";
type Display = { label: string; tone: Tone; icon: LucideIcon };

const DISPLAY: Record<RunStatus, Display> = {
  draft: { label: "Draft", tone: "neutral", icon: FilePenLine },
  preparing: { label: "Being prepared", tone: "progress", icon: LoaderCircle },
  review_required: { label: "To review", tone: "warning", icon: SearchCheck },
  approved: { label: "Awaiting signature", tone: "neutral", icon: PenLine },
  execution_queued: { label: "Ready to send", tone: "neutral", icon: Send },
  processing: { label: "Being paid", tone: "progress", icon: LoaderCircle },
  completed: { label: "Completed", tone: "success", icon: CircleCheck },
  partially_completed: { label: "Partly paid", tone: "warning", icon: TriangleAlert },
  failed: { label: "Nobody paid", tone: "danger", icon: CircleX },
  rejected: { label: "Rejected", tone: "danger", icon: CircleX },
  cancelled: { label: "Cancelled", tone: "neutral", icon: Ban },
  paused: { label: "On hold", tone: "warning", icon: PauseCircle },
};

/** Out for approval is still "review_required" in the database: someone has to review it. */
export const isAwaitingApproval = ({ status, submittedAt }: RunState) =>
  status === "review_required" && submittedAt !== null;

export const runDisplay = (run: RunState): Display =>
  isAwaitingApproval(run)
    ? { label: "Awaiting approval", tone: "neutral", icon: UserCheck }
    : DISPLAY[run.status];

/** Whether people and amounts may still change. Mirrors private.is_editable(). */
export const isEditable = ({ status, submittedAt }: RunState) =>
  submittedAt === null &&
  (status === "draft" || status === "review_required" || status === "rejected");

/** Nothing more will happen to these by themselves. */
export const isOver = ({ status }: RunState) => status === "completed" || status === "cancelled";

/** The steps every run goes through, for the bar at the top of its page. */
/** Holding stops a run that nobody has been paid from yet. The database keeps the same list. */
export const canBeHeld = ({ status }: RunState) =>
  status === "draft" ||
  status === "review_required" ||
  status === "approved" ||
  status === "execution_queued";

export const RUN_STEPS: readonly { label: string; icon: LucideIcon }[] = [
  { label: "Prepare", icon: CircleDashed },
  { label: "Approve", icon: UserCheck },
  { label: "Sign", icon: PenLine },
  { label: "Pay", icon: Send },
  { label: "Done", icon: CircleCheck },
];

/** The step a run is at, an index in RUN_STEPS. One past the end means it is finished. */
export function stepOf(run: RunState): number {
  if (isAwaitingApproval(run)) return 1;
  switch (run.status) {
    case "approved":
      return 2;
    case "execution_queued":
    case "processing":
    case "partially_completed":
    case "failed":
      return 3;
    case "completed":
      return RUN_STEPS.length;
    default:
      return 0;
  }
}
