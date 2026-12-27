import type { MailBreak, MailState } from "@/server/supabase/database.types";

/** What the database says no with, for a person. */
export const REFUSALS: Record<string, string> = {
  not_allowed: "Your role does not allow this.",
  mail_not_allowed: "Your role cannot send email for this organisation. An owner decides who can.",
  no_mailbox: "No working mailbox is connected. An owner or administrator can connect one.",
  switched_off: "Invitations by email are switched off under Settings, Communication.",
  no_address: "There is no email address for this person. Enter one.",
  bad_address: "That is not a complete email address.",
  invitation_closed: "This invitation was used, cancelled or has expired. Make a new one.",
  just_emailed: "It was emailed a few minutes ago. Give it a moment to arrive.",
  too_many_emails: "That is enough emails for now. Try again later.",
  too_many_attempts: "That was tried many times already. Wait an hour.",
  already_reminded: "These people were reminded already.",
  run_not_upcoming: "This pay run is not waiting for its pay date any more.",
  too_late: "This is too old to send again.",
};

export const BROKEN: Record<MailBreak, { title: string; body: string }> = {
  revoked: {
    title: "Google ended the access",
    body: "Someone removed CONFPAY in the Google account, its password was changed, or the permission ran out. Connect it again to go on.",
  },
  permission: {
    title: "The permission to send is missing",
    body: "Google says this account did not allow sending. Connect it again, and leave the box for sending email ticked.",
  },
  blocked: {
    title: "The Google administrator does not allow it",
    body: "Whoever manages this Google Workspace has blocked CONFPAY. Ask them to allow it, or connect another account.",
  },
};

export const KINDS: Record<string, string> = {
  invitation: "Invitation",
  "address.check": "Address check",
  test: "Test email",
  "announcement.posted": "Announcement",
  "payday.soon": "Payday reminder",
  "payday.approved": "Pay approved",
  "payslip.ready": "Payslip ready",
  "payroll.prepared": "Pay run to review",
  "payroll.due": "Pay run due",
  "payroll.completed": "Pay run paid",
  "payroll.partially_completed": "Pay run paid in part",
  "payroll.failed": "Pay run not paid",
  "payment.requested": "Approval needed",
  "payment.approved": "Payment approved",
  "payment.rejected": "Payment rejected",
  "payment.unsigned": "Signature needed",
  "payment.sending": "Payment on its way",
  "payment.received": "Payment received",
  "payment.failed": "Payment failed",
  "payment.extra": "Possible double payment",
};
export const kindName = (kind: string) =>
  KINDS[kind] ??
  (kind.startsWith("document.") ? "Document" : kind.startsWith("people.") ? "People" : "Notice");

export const STATES: Record<
  MailState,
  { label: string; tone: "neutral" | "progress" | "success" | "warning" | "danger" }
> = {
  waiting: { label: "Waiting", tone: "neutral" },
  sending: { label: "Sending", tone: "progress" },
  sent: { label: "Sent", tone: "success" },
  failed: { label: "Not sent", tone: "danger" },
  cancelled: { label: "Not needed", tone: "neutral" },
  unclear: { label: "Not certain", tone: "warning" },
};

const REASONS: Record<string, string> = {
  outdated: "It was no longer true or needed when its turn came.",
  switched_off: "Someone switched this kind of email off.",
  too_late: "It waited for more than a day, so it was dropped.",
  disconnected: "The mailbox was disconnected.",
  no_address: "There was no confirmed address any more.",
  no_answer: "Google did not answer. It may have arrived, so it is not sent twice.",
  unwritten: "The email could not be put together.",
};

/** Why an email is where it is. Google's own reasons stay as they are, for whoever looks them up. */
export function reasonOf(status: MailState, error: string | null): string | null {
  if (!error) return null;
  if (REASONS[error]) return REASONS[error];
  return status === "waiting"
    ? `Google asked to try later (${error}).`
    : `Google refused it (${error}).`;
}

/** What the address says after coming back from Google. */
export const OUTCOMES: Record<string, { ok: boolean; text: string }> = {
  connected: { ok: true, text: "Your Gmail account is connected. Send yourself a test email." },
  declined: { ok: false, text: "You did not allow it at Google, so nothing was connected." },
  not_allowed: {
    ok: false,
    text: "Google did not get your permission to send, so nothing was connected. Press Connect Gmail again, and on Google's page tick the empty box next to “Send email on your behalf” before you continue.",
  },
  invalid: {
    ok: false,
    text: "That answer from Google could not be used. It may have taken longer than ten minutes. Start again here.",
  },
  unavailable: {
    ok: false,
    text: "Google could not complete this. Try again in a moment. If it stays, whoever runs this site has to check its Google settings.",
  },
  unsaved: {
    ok: false,
    text: "It could not be saved. You may no longer be allowed to do this here. The access was handed back to Google.",
  },
};
