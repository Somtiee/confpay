import { Inbox, KeyRound, WalletMinimal } from "lucide-react";
import type { Metadata } from "next";
import { PageHeading } from "@/components/page-heading";
import { type Notification, NotificationCentre } from "@/components/product/notification-centre";
import { Card } from "@/components/ui/card";
import { employeeModules } from "@/config/modules";
import { getReceivedPayments } from "@/features/payments/queries";
import { getOwnWallets, getPayoutWallet } from "@/features/wallets/queries";
import { formatDateTime } from "@/lib/format-date";
import { requireWorkspace } from "@/server/auth/session";

const { notifications, settings, payments } = employeeModules;

export const metadata: Metadata = { title: notifications.label };

export default async function EmployeeNotificationsPage() {
  const { session, membership } = await requireWorkspace("employee");
  const [wallet, own, received] = await Promise.all([
    getPayoutWallet(session.userId),
    getOwnWallets(session.userId),
    getReceivedPayments(membership.organisationId),
  ]);
  const todo: (Notification | false)[] = [
    wallet === null && {
      id: "pay-wallet",
      icon: WalletMinimal,
      title: "Choose where you are paid",
      body: "You cannot be paid until you do.",
      href: settings.href,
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
          news={received.slice(0, 15).map(({ id, reference, confirmed, at }) => ({
            id,
            icon: Inbox,
            title: confirmed ? `${reference} was paid to you` : `${reference} is on its way`,
            body: formatDateTime(at),
            href: payments.href,
          }))}
          quiet="You will hear here when a payment is on its way."
        />
      </Card>
    </>
  );
}
