import type { Route } from "next";
import { type MemberRole, ROLE_DETAILS, type Workspace } from "@/features/access/roles";
import { shortAddress } from "@/lib/address";
import { formatDate } from "@/lib/format-date";

export type Told = { title: string; body?: string; href?: Route };

/** What a stored notification says, in words, and where it leads. Amounts are never part of it. */
export function tell(kind: string, details: Record<string, string>, workspace: Workspace): Told {
  const { reference = "A payment", person = "Someone", title = "a document", to } = details;
  const at = `/app/${workspace}`;
  const payment = { href: `${at}/payments/${details.payment}` as Route };
  const own = {
    href: `${at}/payments${details.transfer ? `/${details.transfer}` : ""}` as Route,
  };
  const worker = {
    href: `${at}/workforce${details.worker ? `/${details.worker}` : ""}` as Route,
  };
  const { run = "A pay run" } = details;
  const payroll = { href: `${at}/payroll/${details.id}` as Route };
  const wallet = details.wallet ? shortAddress(details.wallet) : "A wallet";
  switch (kind) {
    case "payment.requested":
      return { title: `${reference} was put up for approval`, ...payment };
    case "payment.approved":
      return { title: `${reference} was approved`, ...payment };
    case "payment.rejected":
      return { title: `${reference} was rejected`, body: "Nothing is paid.", ...payment };
    case "payment.unsigned":
      return { title: `${reference} waits for your signature`, ...payment };
    case "payment.extra":
      return {
        title: `${reference}: someone may have been paid twice`,
        body: "A second transaction for the same payment turned up on the blockchain.",
        ...payment,
      };
    case "payment.sending":
      return {
        title: `${reference} is on its way to you`,
        body: "The network still has to record it.",
        ...own,
      };
    case "payment.received":
      return {
        title: `${reference} was paid to you`,
        body: "Open it with your wallet to read the amount.",
        ...own,
      };
    case "payment.failed":
      return {
        title: `${reference} did not reach you`,
        body: "The payroll team can see it too, and can send it again.",
        ...own,
      };
    case "payday.soon":
      return {
        title: `Payday is near: ${run}`,
        body: details.date ? `It is planned for ${formatDate(details.date)}.` : undefined,
        href: `${at}/upcoming` as Route,
      };
    case "payday.approved":
      return {
        title: `${run} was approved, and you are in it`,
        body: "It still has to be signed and sent.",
        href: `${at}/upcoming` as Route,
      };
    case "payslip.ready":
      return {
        title: `Your payslip for ${reference} is ready`,
        body: "Only you can open it.",
        href: `${at}/payslips${details.payslip ? `/${details.payslip}` : ""}` as Route,
      };
    case "announcement.posted":
      return {
        title,
        body:
          details.audience === "employee" || details.audience === "contractor"
            ? `An announcement to all ${details.audience}s.`
            : "An announcement to everyone.",
        href: `${at}/notifications` as Route,
      };
    case "people.welcome":
      return {
        title: `Welcome to ${details.organisation ?? "your portal"}`,
        body: "Check your wallet and your details, and you are ready to be paid.",
        href: `${at}/wallet` as Route,
      };
    case "security.payout_wallet":
      return {
        title: details.first ? `You are paid to ${wallet}` : `You are now paid to ${wallet}`,
        body: "If this was not you, change it back, sign out everywhere and tell your employer.",
        href: (workspace === "employer" ? `${at}/account` : `${at}/wallet`) as Route,
      };
    case "payroll.prepared":
      return {
        title: `${run} is ready for you to review`,
        body: details.late
          ? "It was prepared after its cut-off, so check the pay date."
          : "Its schedule prepared it. Nobody is paid until it is approved and signed.",
        ...payroll,
      };
    case "payroll.due":
      return {
        title: `${run} is due and not finished`,
        body: "People expect to be paid today.",
        ...payroll,
      };
    case "payroll.completed":
      return { title: `Everyone in ${run} has been paid`, ...payroll };
    case "payroll.partially_completed":
      return {
        title: `${run} was paid in part`,
        body: "Open it to see who is still to be paid. Nobody is paid twice.",
        ...payroll,
      };
    case "payroll.failed":
      return { title: `Nobody in ${run} was paid`, body: "Open it to see why.", ...payroll };
    case "people.joined":
      return { title: `${person} accepted your invitation`, ...(details.worker ? worker : {}) };
    case "people.payout_wallet":
      return {
        title: `${person} ${details.first ? "chose" : "changed"} where they are paid`,
        body: details.first ? undefined : "Ask them, in person or by phone, whether it was them.",
        ...worker,
      };
    case "people.payout_approved":
      return {
        title: "Your pay wallet was approved",
        body: "You can be paid to it now.",
        href: `${at}/wallet` as Route,
      };
    case "people.status":
      return {
        title:
          to === "active"
            ? "You are active again"
            : to === "suspended"
              ? "Your pay is suspended"
              : "Your employment has ended",
        body:
          to === "active"
            ? "You can be paid again."
            : "Ask your employer if you did not expect this. Your records stay open to you.",
        href: `${at}/employment` as Route,
      };
    case "people.role":
      return { title: `You are now ${ROLE_DETAILS[to as MemberRole]?.label ?? "a member"}` };
    case "document.shared":
      return { title: `${title} was shared with you`, href: `${at}/documents` as Route };
    case "document.received":
      return { title: `${person} sent you ${title}`, ...worker };
    case "security.wallet_added":
      return {
        title: `${wallet} can now sign in to your account`,
        body: "If this was not you, remove it and sign out everywhere.",
        href: (workspace === "employer" ? `${at}/account` : `${at}/wallet`) as Route,
      };
    case "security.wallet_removed":
      return {
        title: `${wallet} can no longer sign in to your account`,
        href: (workspace === "employer" ? `${at}/account` : `${at}/wallet`) as Route,
      };
    case "people.invitation_unsent":
      return {
        title: "An invitation could not be emailed",
        body: `It was meant for ${to ?? "someone"}. Pass on the link yourself, or check the address.`,
        href: `${at}/settings/communication` as Route,
      };
    case "security.mail_connected":
      return {
        title: `${details.address ?? "A Gmail account"} now sends email for your organisation`,
        body: "If nobody on your team meant to do this, disconnect it.",
        href: `${at}/settings/communication` as Route,
      };
    case "security.mail_disconnected":
      return {
        title: `${details.address ?? "The Gmail account"} was disconnected`,
        body: "Nothing goes out by email any more. Notices in CONFPAY go on as before.",
        href: `${at}/settings/communication` as Route,
      };
    case "security.mail_broken":
      return {
        title: "Your organisation's emails have stopped",
        body: "Google no longer lets CONFPAY send from the connected account. Connect it again.",
        href: `${at}/settings/communication` as Route,
      };
    default:
      return { title: "Something changed in your account" };
  }
}
