import { Hourglass, KeyRound, WalletMinimal } from "lucide-react";
import type { Metadata, Route } from "next";
import Link from "next/link";
import { PageHeading } from "@/components/page-heading";
import { type Notification, NotificationCentre } from "@/components/product/notification-centre";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { employeeModules } from "@/config/modules";
import { AnnouncementList } from "@/features/announcements/announcement-list";
import { getAnnouncements } from "@/features/announcements/queries";
import { toEntries } from "@/features/notifications/entries";
import { MarkAllRead } from "@/features/notifications/mark-all-read";
import { countUnread, getNotifications } from "@/features/notifications/queries";
import { getOwnWallets, getPayoutWallet } from "@/features/wallets/queries";
import { getOwnEmployment } from "@/features/workforce/queries";
import { cn } from "@/lib/utils";
import { requireWorkspace } from "@/server/auth/session";

const { notifications, settings, wallet: walletPage } = employeeModules;
const PAGE = 20;

export const metadata: Metadata = { title: notifications.label };

export default async function EmployeeNotificationsPage({
  searchParams,
}: {
  searchParams: Promise<{ show?: string; before?: string }>;
}) {
  const { session, membership } = await requireWorkspace("employee");
  const { organisationId, organisationName } = membership;
  const { show, before } = await searchParams;
  const unread = show === "unread";
  const from = Number(before);
  const older = Number.isSafeInteger(from) && from > 0;
  const [wallet, own, found, waiting, record, announcements] = await Promise.all([
    getPayoutWallet(session.userId),
    getOwnWallets(session.userId),
    // One more than fits, to know whether there are older ones.
    getNotifications(organisationId, {
      limit: PAGE + 1,
      unread,
      ...(older ? { before: from } : {}),
    }),
    countUnread(organisationId),
    getOwnEmployment(organisationId),
    getAnnouncements(organisationId, 5),
  ]);
  const told = found.slice(0, PAGE);
  const last = told.at(-1);
  const at = (query: Record<string, string>) =>
    `${notifications.href}?${new URLSearchParams(query)}` as Route;
  const todo: (Notification | false)[] = [
    wallet === null && {
      id: "pay-wallet",
      icon: WalletMinimal,
      title: "Choose where you are paid",
      body: "You cannot be paid until you do.",
      href: walletPage.href,
    },
    wallet !== null &&
      record?.payout_approved === false && {
        id: "approval",
        icon: Hourglass,
        title: "Your pay wallet is waiting for approval",
        body: `${organisationName} checks a new wallet before paying to it.`,
        href: walletPage.href,
      },
    own.length === 1 && {
      id: "second-wallet",
      icon: KeyRound,
      title: "Add a second wallet to sign in with",
      body: "If you lose your only wallet, nobody can get you back in.",
      href: walletPage.href,
    },
  ];

  return (
    <>
      <PageHeading title={notifications.label}>
        From {organisationName} and about your account. Amounts are never in them.
      </PageHeading>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <nav aria-label="Show" className="flex rounded-md border bg-subtle p-1 text-sm">
          {[
            { label: "All", href: notifications.href, chosen: !unread },
            {
              label: waiting > 0 ? `Unread (${waiting})` : "Unread",
              href: at({ show: "unread" }),
              chosen: unread,
            },
          ].map(({ label, href, chosen }) => (
            <Link
              key={label}
              href={href}
              aria-current={chosen ? "page" : undefined}
              className={cn(
                "flex h-9.5 items-center rounded-sm px-4 font-medium text-muted-foreground transition-colors hover:text-foreground",
                chosen && "bg-raised text-foreground shadow-card",
              )}
            >
              {label}
            </Link>
          ))}
        </nav>
        <Button asChild variant="ghost" size="sm">
          <Link href={`${settings.href}#notifications` as Route}>What you are told about</Link>
        </Button>
      </div>
      <Card>
        <NotificationCentre
          todo={unread || older ? [] : todo.filter((entry) => entry !== false)}
          news={toEntries(told, "employee")}
          action={<MarkAllRead organisationId={organisationId} shown={waiting > 0} />}
          quiet={
            unread
              ? "You have read everything."
              : "You will hear here when you are paid or something about you changes."
          }
        />
        {older || found.length > PAGE ? (
          <div className="flex justify-between gap-3 border-t p-3">
            {older ? (
              <Button asChild variant="ghost" size="sm">
                <Link href={unread ? at({ show: "unread" }) : notifications.href}>
                  Back to the newest
                </Link>
              </Button>
            ) : (
              <span />
            )}
            {found.length > PAGE && last ? (
              <Button asChild variant="outline" size="sm">
                <Link href={at({ ...(unread ? { show: "unread" } : {}), before: String(last.id) })}>
                  Older
                </Link>
              </Button>
            ) : null}
          </div>
        ) : null}
      </Card>
      {announcements.length > 0 ? (
        <Card className="mt-4">
          <CardHeader title={`Announcements from ${organisationName}`} hint="Everyone gets these" />
          <AnnouncementList announcements={announcements} />
        </Card>
      ) : null}
    </>
  );
}
