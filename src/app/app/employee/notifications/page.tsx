import { Hourglass, KeyRound, WalletMinimal } from "lucide-react";
import type { Metadata } from "next";
import { PageHeading } from "@/components/page-heading";
import { type Notification, NotificationCentre } from "@/components/product/notification-centre";
import { Card } from "@/components/ui/card";
import { employeeModules } from "@/config/modules";
import { toEntries } from "@/features/notifications/entries";
import { MarkAllRead } from "@/features/notifications/mark-all-read";
import { getNotifications } from "@/features/notifications/queries";
import { getOwnWallets, getPayoutWallet } from "@/features/wallets/queries";
import { getOwnEmployment } from "@/features/workforce/queries";
import { requireWorkspace } from "@/server/auth/session";

const { notifications, settings, employment } = employeeModules;

export const metadata: Metadata = { title: notifications.label };

export default async function EmployeeNotificationsPage() {
  const { session, membership } = await requireWorkspace("employee");
  const [wallet, own, told, record] = await Promise.all([
    getPayoutWallet(session.userId),
    getOwnWallets(session.userId),
    getNotifications(membership.organisationId),
    getOwnEmployment(membership.organisationId),
  ]);
  const todo: (Notification | false)[] = [
    wallet === null && {
      id: "pay-wallet",
      icon: WalletMinimal,
      title: "Choose where you are paid",
      body: "You cannot be paid until you do.",
      href: settings.href,
    },
    wallet !== null &&
      record?.payout_approved === false && {
        id: "approval",
        icon: Hourglass,
        title: "Your pay wallet is waiting for approval",
        body: `${membership.organisationName} checks a new wallet before paying to it.`,
        href: employment.href,
      },
    own.length === 1 && {
      id: "second-wallet",
      icon: KeyRound,
      title: "Add a second wallet to sign in with",
      body: "If you lose your only wallet, nobody can get you back in.",
      href: settings.href,
    },
  ];

  return (
    <>
      <PageHeading title={notifications.label}>Only things that concern you.</PageHeading>
      <Card>
        <NotificationCentre
          todo={todo.filter((entry) => entry !== false)}
          news={toEntries(told, "employee")}
          action={<MarkAllRead ids={told.filter((row) => !row.read_at).map(({ id }) => id)} />}
          quiet="You will hear here when you are paid or something about you changes."
        />
      </Card>
    </>
  );
}
