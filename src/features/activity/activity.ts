import "server-only";
import { type MemberRole, ROLE_DETAILS } from "@/features/access/roles";
import { shortAddress } from "@/lib/address";
import { type Page, readPage } from "@/lib/pages";
import { requireSupabase } from "@/server/supabase/client";
import type { Database } from "@/server/supabase/database.types";

export type Entry = Database["public"]["Tables"]["audit_log"]["Row"];

export async function getActivity(organisationId: string, limit: number): Promise<Entry[]> {
  const { data, error } = await (
    await requireSupabase()
  )
    .from("audit_log")
    .select()
    .eq("organisation_id", organisationId)
    .order("id", { ascending: false })
    .limit(limit);
  if (error) throw new Error("Could not load the activity", { cause: error });
  return data;
}

/** One page of everything that was done, or of what happened to one person. */
export async function getActivityPage(
  organisationId: string,
  { page, size, subjectId }: { page: number; size: number; subjectId?: string },
): Promise<Page<Entry>> {
  const supabase = await requireSupabase();
  return readPage(
    page,
    size,
    (from, to) => {
      const query = supabase
        .from("audit_log")
        .select("*", { count: "exact" })
        .eq("organisation_id", organisationId);
      return (subjectId ? query.eq("subject_id", subjectId) : query)
        .order("id", { ascending: false })
        .range(from, to);
    },
    "Could not load the activity",
  );
}

const roleName = (role: string | undefined) =>
  (role && ROLE_DETAILS[role as MemberRole]?.label.toLowerCase()) ?? "member";

const WORKER_FIELDS: Record<string, string> = {
  full_name: "name",
  contact_email: "contact email",
  staff_number: "staff number",
  job_title: "job title",
  department: "department",
  employment_basis: "employment basis",
  start_date: "start date",
  pay_frequency: "pay cycle",
};
const SETTINGS: Record<string, string> = {
  admins_read_pay: "administrators read pay",
  auditors_read_pay: "auditors read pay",
  approve_payout_wallets: "approve pay wallets first",
  notify_approvers: "alerts about approvals",
  notify_wallet_changes: "alerts about pay wallets",
  email_invitations: "invitations by email",
  email_reminders: "payday reminders by email",
  email_approvals: "approvals by email",
  email_payments: "payment updates by email",
  email_payslips: "payslip notices by email",
  email_documents: "document notices by email",
  email_people: "notices about people by email",
  email_announcements: "announcements by email",
};

/** One sentence per entry, without the date. */
export function describe({ action, actor_id, subject_id, details, ...entry }: Entry): string {
  // Entries from before wallets carry an email instead of a label.
  const actor = entry.actor_label ?? entry.actor_email ?? "Someone";
  const subject = entry.subject_label ?? entry.subject_email ?? "someone";
  const invited = details.wallet ? shortAddress(details.wallet) : details.email;
  switch (action) {
    case "role.granted":
      return `${subject} joined as ${roleName(details.to)}`;
    case "role.changed":
      return `${actor} changed ${subject} from ${roleName(details.from)} to ${roleName(details.to)}`;
    case "role.removed":
      return `${actor} removed ${subject}, who was ${roleName(details.from)}`;
    case "invitation.created":
      return `${actor} invited ${invited} as ${roleName(details.role)}`;
    case "invitation.accepted":
      return `${invited} accepted an invitation`;
    case "invitation.revoked":
      return `${actor} cancelled the invitation for ${invited}`;
    case "organisation_wallet.changed":
      return `${actor} ${details.from ? "changed" : "added"} the treasury wallet`;
    case "personal_wallet.changed":
      return `${actor_id === subject_id ? subject : actor} ${details.from ? "changed" : "chose"} where they are paid`;
    case "sign_in_wallet.added":
      return `${actor} added a wallet they sign in with`;
    case "sign_in_wallet.removed":
      return `${actor} removed a wallet they sign in with`;
    case "payment_policy.changed":
      return `${actor} set the approval policy to ${details.approvals} per payment, ${
        details.requester_approves === "true" ? "own payments included" : "never one's own"
      }`;
    case "payment_executor.granted":
      return `${actor} appointed ${subject} to authorise payments`;
    case "payment_executor.removed":
      return `${actor} stopped ${subject} authorising payments`;
    case "announcement.posted":
      return `${actor} announced “${details.title}”${
        details.audience === "employee" || details.audience === "contractor"
          ? ` to all ${details.audience}s`
          : ""
      }${details.email ? ", also by email" : ""}`;
    case "announcement.removed":
      return `${actor} took back the announcement “${details.title}”`;
    case "payment.requested":
      return `${actor} asked for approval of ${details.reference}`;
    case "payment.sent":
      return `${actor} sent ${details.reference} to ${subject}`;
    case "payment.confirmed":
      return `The network recorded ${details.reference} to ${subject}`;
    case "payment.checked":
      return `${actor} checked ${details.reference} to ${subject}: paid in full`;
    case "payment.replaced":
      return `The wallet replaced the transaction for ${details.reference} to ${subject} with another`;
    case "payment.released":
      return actor_id
        ? `${actor} stopped sending ${details.reference} to ${subject}. Nothing was paid`
        : `${details.reference} to ${subject} was given up: another transaction took its place`;
    case "payment.found":
      return `A transaction for ${details.reference} to ${subject} turned up after it was given up`;
    case "payment.extra":
      return `A second transaction for ${details.reference} to ${subject} turned up. They may have been paid twice`;
    case "payment.short":
      return `${details.reference} to ${subject} moved another amount than was owed`;
    case "payment.failed":
      return `The network refused ${details.reference} to ${subject}`;
    case "payment.approved":
    case "payment.rejected":
    case "payment.cancelled":
    case "payment.authorised":
      return `${actor} ${action.slice("payment.".length)} ${details.reference}`;
    case "plan.created":
      return `${actor} set up the schedule “${details.plan}”`;
    case "plan.changed":
    case "plan.paused":
    case "plan.resumed":
    case "plan.archived":
      return `${actor} ${action.slice("plan.".length)} the schedule “${details.plan}”`;
    case "payroll_calendar.changed":
      return `${actor} changed the pay calendar`;
    case "payroll.prepared":
      return actor_id
        ? `${actor} prepared the run ${details.run}`
        : `The schedule prepared the run ${details.run}`;
    case "payroll.imported":
      return `${actor} imported amounts into ${details.run} from ${details.file}`;
    case "payroll.submitted":
      return `${actor} sent the run ${details.run} for approval`;
    case "payroll.withdrawn":
      return `${actor} took back the run ${details.run} to change it`;
    case "payroll.created":
      return `${actor} started the run ${details.run}`;
    case "payroll.cancelled":
      return `${actor} cancelled the run ${details.run}: ${details.reason}`;
    case "payroll.held":
      return `${actor} put the run ${details.run} on hold`;
    case "payroll.resumed":
      return `${actor} resumed the run ${details.run}`;
    case "payroll.left_out":
      return `${actor} left ${details.person} out of the run ${details.run}`;
    case "payroll.completed":
      return `Everyone in the run ${details.run} has been paid`;
    case "payroll.partially_completed":
      return `The run ${details.run} was paid in part`;
    case "payroll.failed":
      return `Nobody in the run ${details.run} was paid`;
    case "worker.updated":
      return `${actor} edited ${details.person}: ${details.fields
        ?.split(/,\s*/)
        .map((field) => WORKER_FIELDS[field] ?? field)
        .join(", ")}`;
    case "worker.payroll_on":
      return `${actor} took ${details.person} into payroll`;
    case "worker.payroll_off":
      return `${actor} left ${details.person} out of payroll`;
    case "worker.imported":
      return `${actor} imported ${details.count} people`;
    case "worker.active":
      return `${actor} made ${details.person} active again`;
    case "worker.suspended":
      return `${actor} suspended ${details.person}`;
    case "worker.ended":
      return `${actor} ended the employment of ${details.person}`;
    case "worker.deleted":
      return `${actor} deleted the record of ${details.person}, who had not joined`;
    case "pay.changed":
      return `${actor} recorded the agreed pay of ${details.person}`;
    case "pay.opened":
      return `${actor} opened the agreed pay of ${details.person}`;
    case "payout_wallet.approved":
      return `${actor} approved the pay wallet of ${details.person}`;
    case "setting.changed":
      return `${actor} turned ${details.to} “${SETTINGS[details.setting ?? ""] ?? details.setting}”`;
    case "mail.connected":
      return `${actor} connected ${details.address ?? "a Gmail account"} to send email from`;
    case "mail.disconnected":
      return `${actor} disconnected ${details.address ?? "the Gmail account"}`;
    case "mail.broken":
      return `Google ended the access to ${details.address ?? "the Gmail account"}`;
    case "mail.invitation":
      return `${actor} emailed the invitation for ${invited} to ${details.to}`;
    case "mail.reminded":
      return `${actor} reminded everyone in ${details.run} of their payday`;
    case "mail.senders":
      return `${actor} let ${
        details.to === "payroll" ? "payroll managers" : "only owners and administrators"
      } send email`;
    case "mail.reminder_days":
      return `${actor} set payday reminders to ${details.to} ${details.to === "1" ? "day" : "days"} before`;
    case "mail.note":
      return `${actor} changed the note in invitations by email`;
    case "copilot.message_used":
      return `${actor} confirmed “${details.title}”, which the copilot drafted`;
    case "copilot.ai_changed":
      return `${actor} switched the AI of the copilot ${details.to}`;
    case "copilot.draft_saved":
      return `${actor} confirmed the draft ${details.run}, which the copilot proposed`;
    case "document.unshared":
      return `${actor} stopped sharing the document “${details.title}”`;
    case "document.added":
    case "document.replaced":
    case "document.opened":
    case "document.shared":
    case "document.deleted":
      return `${actor} ${action.slice("document.".length)} the document “${details.title}”`;
    default:
      return action;
  }
}
