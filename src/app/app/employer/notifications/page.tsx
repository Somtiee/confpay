import {
  Activity,
  CalendarClock,
  Landmark,
  MailWarning,
  UserCheck,
  UserPlus,
  WalletMinimal,
} from "lucide-react";
import type { Metadata } from "next";
import { PageHeading } from "@/components/page-heading";
import { type Notification, NotificationCentre } from "@/components/product/notification-centre";
import { Card } from "@/components/ui/card";
import { employerModules } from "@/config/modules";
import { managesOrganisation, readsAuditLog, workspaceOf } from "@/features/access/roles";
import { describe, getActivity } from "@/features/activity/activity";
import { getOpenPayments } from "@/features/payments/queries";
import { getPayrollReadiness } from "@/features/payroll/readiness";
import { getOpenInvitations } from "@/features/people/queries";
import { formatDateTime } from "@/lib/format-date";
import { requireWorkspace } from "@/server/auth/session";

export const metadata: Metadata = { title: employerModules.notifications.label };

export default async function NotificationsPage() {
  const { membership } = await requireWorkspace("employer");
  const { organisationId, role } = membership;
  const [{ organisation, payees, frequency }, open, invitations, activity] = await Promise.all([
    getPayrollReadiness(organisationId),
    getOpenPayments(organisationId),
    getOpenInvitations(organisationId),
    readsAuditLog(role) ? getActivity(organisationId, 15) : [],
  ]);
  const now = new Date();
  const expired = invitations.filter(({ expiresAt }) => new Date(expiresAt) <= now);
  const expiredAt = (workspace: "employer" | "employee") =>
    expired.filter((invitation) => workspaceOf(invitation.role) === workspace).length;
  const withoutWallet = payees.filter(({ hasWallet }) => !hasWallet).length;
  const manages = managesOrganisation(role);

  const todo: (Notification | false)[] = [
    ...open
      .filter(({ status }) => status === "pending")
      .map(({ id, reference, given, required }) => ({
        id,
        icon: UserCheck,
        title: `${reference} is waiting for approval`,
        body: `${given} of ${required} approvals`,
        href: employerModules.payments.href,
      })),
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
    withoutWallet > 0 && {
      id: "wallets",
      icon: WalletMinimal,
      title: `${withoutWallet} ${withoutWallet === 1 ? "person has" : "people have"} not chosen a pay wallet`,
      body: "Only they can choose it, in their portal.",
      href: employerModules.workforce.href,
    },
    expiredAt("employee") > 0 && {
      id: "expired-workforce",
      icon: MailWarning,
      title: `Expired invitations: ${expiredAt("employee")}`,
      body: "Invite these people again from the workforce page.",
      href: employerModules.workforce.href,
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
      <PageHeading title={employerModules.notifications.label}>
        What needs someone, then what has changed.
      </PageHeading>
      <Card>
        <NotificationCentre
          todo={todo.filter((entry) => entry !== false)}
          news={activity.map((entry) => ({
            id: String(entry.id),
            icon: entry.action.startsWith("invitation") ? UserPlus : Activity,
            title: describe(entry),
            body: formatDateTime(entry.created_at),
          }))}
          quiet="Approvals, missing wallets and expired invitations will show up here."
        />
      </Card>
    </>
  );
}
