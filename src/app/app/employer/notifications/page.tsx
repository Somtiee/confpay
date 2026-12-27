import {
  Activity,
  CalendarClock,
  Landmark,
  type LucideIcon,
  MailWarning,
  PauseCircle,
  PenLine,
  SearchCheck,
  Send,
  ShieldCheck,
  ShieldQuestion,
  TriangleAlert,
  UserCheck,
  UserPlus,
  WalletMinimal,
} from "lucide-react";
import type { Metadata, Route } from "next";
import { PageHeading } from "@/components/page-heading";
import { type Notification, NotificationCentre } from "@/components/product/notification-centre";
import type { PaymentStatus } from "@/components/product/payment-status";
import { Card } from "@/components/ui/card";
import { employerModules } from "@/config/modules";
import {
  managesOrganisation,
  readsAuditLog,
  runsWorkforce,
  workspaceOf,
} from "@/features/access/roles";
import { describe, getActivity } from "@/features/activity/activity";
import { AnnouncementDialog } from "@/features/announcements/announcement-dialog";
import { AnnouncementManager } from "@/features/announcements/announcement-manager";
import { getAnnouncements } from "@/features/announcements/queries";
import { MarkAllRead } from "@/features/notifications/mark-all-read";
import { toEntries } from "@/features/notifications/entries";
import { getNotifications } from "@/features/notifications/queries";
import { progressOf } from "@/features/payments/progress";
import { getOpenPayments, getPayments } from "@/features/payments/queries";
import { getRuns } from "@/features/payroll/queries";
import { getPayrollReadiness } from "@/features/payroll/readiness";
import { runDisplay, type RunStatus } from "@/features/payroll/runs";
import { getOpenInvitations } from "@/features/people/queries";
import { formatDate, formatDateTime } from "@/lib/format-date";
import { requireWorkspace } from "@/server/auth/session";
import { databaseHas } from "@/server/supabase/upgrade";
import type { PayState } from "@/server/supabase/database.types";

export const metadata: Metadata = { title: employerModules.notifications.label };

/** What each unfinished payment needs from someone. */
const UNFINISHED: Partial<
  Record<PaymentStatus, { icon: LucideIcon; title: string; body: string }>
> = {
  "awaiting-signature": {
    icon: PenLine,
    title: "needs a signature",
    body: "It is approved. Someone appointed has to authorise it.",
  },
  ready: { icon: Send, title: "is ready to send", body: "The treasury wallet can send it." },
  sending: {
    icon: TriangleAlert,
    title: "was not heard of again",
    body: "A wallet was asked to send it. Say whether it did.",
  },
  unchecked: {
    icon: ShieldCheck,
    title: "needs its amount checked",
    body: "It is on the blockchain. The treasury has to open the amount.",
  },
  underfunded: {
    icon: TriangleAlert,
    title: "moved another amount",
    body: "Shield more, then send it again.",
  },
  failed: {
    icon: TriangleAlert,
    title: "was refused by the network",
    body: "Nothing was paid. It can be sent again.",
  },
};

const RUNS_TO_DO: Partial<Record<RunStatus, { icon: LucideIcon; title: string; body: string }>> = {
  review_required: {
    icon: SearchCheck,
    title: "is ready to review",
    body: "Check people and amounts, then send it for approval.",
  },
  rejected: {
    icon: TriangleAlert,
    title: "was rejected",
    body: "Change what was wrong, and send it again.",
  },
  paused: { icon: PauseCircle, title: "is on hold", body: "Resume it, or cancel it." },
};
const RUNS_TO_PAY: readonly RunStatus[] = [
  "approved",
  "execution_queued",
  "processing",
  "partially_completed",
  "failed",
];

export default async function NotificationsPage() {
  const { membership } = await requireWorkspace("employer");
  const { organisationId, role } = membership;
  // The code can be one update ahead of the database.
  const announces = runsWorkforce(role) && (await databaseHas("announcements"));
  const [
    announcements,
    { organisation, workers, frequency },
    open,
    invitations,
    activity,
    payments,
    told,
    runs,
  ] = await Promise.all([
    announces ? getAnnouncements(organisationId) : [],
    getPayrollReadiness(organisationId),
    getOpenPayments(organisationId),
    getOpenInvitations(organisationId),
    readsAuditLog(role) ? getActivity(organisationId, 15) : [],
    getPayments(organisationId, 30),
    getNotifications(organisationId),
    getRuns(organisationId, { limit: 100 }),
  ]);
  const now = new Date();
  const expired = invitations.filter(({ expiresAt }) => new Date(expiresAt) <= now);
  const expiredAt = (workspace: "employer" | "employee") =>
    expired.filter((invitation) => workspaceOf(invitation.role) === workspace).length;
  const inState = (state: PayState) => workers.filter(({ payState }) => payState === state).length;
  const withoutWallet = inState("no_wallet");
  const unapproved = inState("unapproved");
  const manages = managesOrganisation(role);

  const todo: (Notification | false)[] = [
    ...open
      .filter(({ status }) => status === "pending")
      .map(({ id, reference, given, required, href }) => ({
        id,
        icon: UserCheck,
        title: `${reference} is waiting for approval`,
        body: `${given} of ${required} approvals`,
        href,
      })),
    ...runs.flatMap(({ id, name, status, submittedAt }) => {
      const copy = submittedAt === null ? RUNS_TO_DO[status] : undefined;
      return copy
        ? {
            id,
            icon: copy.icon,
            title: `${name} ${copy.title}`,
            body: copy.body,
            href: `${employerModules.payroll.href}/${id}` as Route,
          }
        : [];
    }),
    ...runs
      .filter(({ status }) => RUNS_TO_PAY.includes(status))
      .map((run) => ({
        id: `${run.id}-pay`,
        icon: Send,
        title: `${run.name} is not paid in full`,
        body: `${runDisplay(run).label}. ${run.people} ${run.people === 1 ? "person" : "people"}, for ${formatDate(run.payDate)}.`,
        href: `${employerModules.payroll.href}/${run.id}` as Route,
      })),
    ...payments
      .filter(({ runId }) => runId === null)
      .flatMap((payment) =>
        payment.items.flatMap((item) => {
          const copy = UNFINISHED[progressOf(payment, item.transfer).status];
          return copy
            ? {
                id: item.id,
                icon: copy.icon,
                title: `${payment.reference} to ${item.name} ${copy.title}`,
                body: copy.body,
                href: `${employerModules.payments.href}/${payment.id}` as Route,
              }
            : [];
        }),
      ),
    manages &&
      !organisation.treasury?.verifiedAt && {
        id: "treasury",
        icon: Landmark,
        title: "Register your treasury wallet",
        body: "It has to sign once before it can be used for payroll.",
        href: "/app/employer/settings/payments" as const,
      },
    manages &&
      frequency === null && {
        id: "frequency",
        icon: CalendarClock,
        title: "Choose how often you pay people",
        body: "Pay dates are planned from this.",
        href: "/app/employer/settings" as const,
      },
    unapproved > 0 && {
      id: "unapproved",
      icon: ShieldQuestion,
      title: `${unapproved} pay ${unapproved === 1 ? "wallet needs" : "wallets need"} approval`,
      body: "Nobody can be paid to a wallet before an owner or administrator approves it.",
      href: "/app/employer/workforce?pay=unapproved" as Route,
    },
    withoutWallet > 0 && {
      id: "wallets",
      icon: WalletMinimal,
      title: `${withoutWallet} ${withoutWallet === 1 ? "person has" : "people have"} not chosen a pay wallet`,
      body: "Only they can choose it, in their portal.",
      href: "/app/employer/workforce?pay=no_wallet" as Route,
    },
    expiredAt("employee") > 0 && {
      id: "expired-workforce",
      icon: MailWarning,
      title: `Expired invitations: ${expiredAt("employee")}`,
      body: "Invite these people again.",
      href: "/app/employer/workforce/invitations" as const,
    },
    expiredAt("employer") > 0 && {
      id: "expired-team",
      icon: MailWarning,
      title: `Expired team invitations: ${expiredAt("employer")}`,
      body: "Invite these colleagues again from your settings.",
      href: "/app/employer/settings/team" as const,
    },
  ];

  return (
    <>
      <PageHeading
        title={employerModules.notifications.label}
        action={announces ? <AnnouncementDialog organisationId={organisationId} /> : null}
      >
        What needs someone, then what has changed.
      </PageHeading>
      <Card>
        <NotificationCentre
          todo={todo.filter((entry) => entry !== false)}
          news={toEntries(told, "employer")}
          action={
            <MarkAllRead organisationId={organisationId} shown={told.some((row) => !row.read_at)} />
          }
          log={activity.map((entry) => ({
            id: String(entry.id),
            icon: entry.action.startsWith("invitation") ? UserPlus : Activity,
            title: describe(entry),
            body: formatDateTime(entry.created_at),
          }))}
          quiet="Approvals, missing wallets and expired invitations will show up here."
        />
      </Card>
      {announcements.length > 0 ? <AnnouncementManager announcements={announcements} /> : null}
    </>
  );
}
