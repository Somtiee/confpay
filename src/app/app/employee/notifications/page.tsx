import { Hourglass, KeyRound, MailOpen, WalletMinimal } from "lucide-react";
import type { Metadata, Route } from "next";
import Link from "next/link";
import { PageHeading } from "@/components/page-heading";
import { type Notification, NotificationCentre } from "@/components/product/notification-centre";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { pageHref, PageLinks } from "@/components/ui/page-bar";
import { employeeModules } from "@/config/modules";
import { ROLE_DETAILS } from "@/features/access/roles";
import { AnnouncementList } from "@/features/announcements/announcement-list";
import { getAnnouncements } from "@/features/announcements/queries";
import { getWaitingInvitations } from "@/features/invitations/preview";
import { toEntries } from "@/features/notifications/entries";
import { MarkAllRead } from "@/features/notifications/mark-all-read";
import { countUnread, getNotifications } from "@/features/notifications/queries";
import { getOwnWallets, getPayoutWallet } from "@/features/wallets/queries";
import { getOwnEmployment } from "@/features/workforce/queries";
import { pageFrom } from "@/lib/pages";
import { cn } from "@/lib/utils";
import { requireWorkspace } from "@/server/auth/session";

const { notifications, settings, wallet: walletPage } = employeeModules;
const SIZE = 15;
const ANNOUNCED = 5;

export const metadata: Metadata = { title: notifications.label };

export default async function EmployeeNotificationsPage({
  searchParams,
}: PageProps<"/app/employee/notifications">) {
  const { session, membership } = await requireWorkspace("employee");
  const { organisationId, organisationName } = membership;
  const { show, page, said } = await searchParams;
  const unread = show === "unread";
  const [wallet, own, told, waiting, record, announcements, invited] = await Promise.all([
    getPayoutWallet(session.userId),
    getOwnWallets(session.userId),
    getNotifications(organisationId, { page: pageFrom(page), size: SIZE, unread }),
    countUnread(organisationId),
    getOwnEmployment(organisationId),
    getAnnouncements(organisationId, pageFrom(said), ANNOUNCED),
    getWaitingInvitations(),
  ]);
  const todo: (Notification | false)[] = [
    ...invited.map(({ id, organisationName: from, role: as }) => ({
      id,
      icon: MailOpen,
      title: `${from} has invited you`,
      body: `Your role there: ${ROLE_DETAILS[as].label.toLowerCase()}. You keep this account.`,
      href: `/invite/${id}` as Route,
    })),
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
              href: `${notifications.href}?show=unread` as Route,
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
          todo={unread || told.page > 1 ? [] : todo.filter((entry) => entry !== false)}
          news={toEntries(told.rows, "employee")}
          newsTotal={told.total}
          newsPages={
            <PageLinks
              {...told}
              size={SIZE}
              label="Pages of notifications"
              href={(to) =>
                pageHref(notifications.href, "news", to, {
                  keep: { show: unread ? "unread" : undefined, said: said?.toString() },
                })
              }
            />
          }
          action={<MarkAllRead organisationId={organisationId} shown={waiting > 0} />}
          quiet={
            unread
              ? "You have read everything."
              : "You will hear here when you are paid or something about you changes."
          }
        />
      </Card>
      {announcements.total > 0 ? (
        <Card id="announcements" className="mt-4">
          <CardHeader title={`Announcements from ${organisationName}`} hint="Everyone gets these" />
          <AnnouncementList announcements={announcements.rows} />
          <PageLinks
            {...announcements}
            size={ANNOUNCED}
            label="Pages of announcements"
            href={(to) =>
              pageHref(notifications.href, "announcements", to, {
                name: "said",
                keep: { show: unread ? "unread" : undefined, page: page?.toString() },
              })
            }
          />
        </Card>
      ) : null}
    </>
  );
}
