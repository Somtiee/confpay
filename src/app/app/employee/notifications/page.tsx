import { KeyRound, WalletMinimal } from "lucide-react";
import type { Metadata } from "next";
import { PageHeading } from "@/components/page-heading";
import { type Notification, NotificationCentre } from "@/components/product/notification-centre";
import { Card } from "@/components/ui/card";
import { employeeModules } from "@/config/modules";
import { getOwnWallets, getPayoutWallet } from "@/features/wallets/queries";
import { requireWorkspace } from "@/server/auth/session";

const { notifications, settings } = employeeModules;

export const metadata: Metadata = { title: notifications.label };

export default async function EmployeeNotificationsPage() {
  const { session } = await requireWorkspace("employee");
  const [wallet, own] = await Promise.all([
    getPayoutWallet(session.userId),
    getOwnWallets(session.userId),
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
          news={[]}
          quiet="You will hear here when a payment is on its way."
        />
      </Card>
    </>
  );
}
