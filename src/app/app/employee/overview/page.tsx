import { ArrowRight, CalendarDays } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { PageHeading } from "@/components/page-heading";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { type AppModule, employeeModules } from "@/config/modules";
import { ROLE_DETAILS } from "@/features/access/roles";
import { getPayoutWallet } from "@/features/wallets/queries";
import { requireWorkspace } from "@/server/auth/session";

export const metadata: Metadata = { title: employeeModules.overview.label };

const sections: { module: AppModule; title: string; empty: string }[] = [
  {
    module: employeeModules.payments,
    title: "Payment history",
    empty: "No payments yet. Amounts will be encrypted on the blockchain.",
  },
  {
    module: employeeModules.receipts,
    title: "Receipts",
    empty: "No receipts yet. Each payment will leave one.",
  },
  {
    module: employeeModules.notifications,
    title: "Notifications",
    empty: "Nothing new. Payment updates will appear here.",
  },
];

export default async function EmployeeOverviewPage() {
  const { session, membership } = await requireWorkspace("employee");
  const wallet = await getPayoutWallet(session.userId);
  const { preferredName, fullName } = session.profile;

  return (
    <>
      <PageHeading title={`Hello, ${preferredName || fullName}`}>
        {ROLE_DETAILS[membership.role].label} at {membership.organisationName}
      </PageHeading>

      <Card className="p-6 sm:p-8">
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <CalendarDays aria-hidden className="size-4" /> Your next payment
        </p>
        <h2 className="mt-4 font-display text-title font-semibold">Nothing scheduled yet</h2>
        <p className="mt-2 max-w-lg text-muted-foreground">
          The date and amount will appear here when {membership.organisationName} schedules a
          payment.
        </p>
        <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t pt-5">
          <div className="min-w-0">
            <p className="text-sm font-medium">
              {wallet ? "Your pay goes to" : "Choose where you are paid"}
            </p>
            <p className="text-sm break-all text-muted-foreground">
              {wallet ? (
                <span className="font-mono text-xs">{wallet}</span>
              ) : (
                "You need one before your first payment."
              )}
            </p>
          </div>
          <Button variant={wallet ? "outline" : "accent"} size="sm" asChild>
            <Link href="/app/employee/settings">
              {wallet ? "Change wallet" : "Choose a wallet"}
            </Link>
          </Button>
        </div>
      </Card>

      <Card className="mt-6">
        <ul className="divide-y">
          {sections.map(({ module: { href, icon: Icon }, title, empty }) => (
            <li key={href}>
              <Link
                href={href}
                className="group flex items-center gap-4 px-5 py-5 transition-colors hover:bg-muted/50 sm:px-8"
              >
                <Icon aria-hidden className="size-5 shrink-0 text-muted-foreground" />
                <span className="min-w-0 flex-1">
                  <span className="block font-medium">{title}</span>
                  <span className="block text-sm text-muted-foreground">{empty}</span>
                </span>
                <ArrowRight
                  aria-hidden
                  className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5"
                />
              </Link>
            </li>
          ))}
        </ul>
      </Card>
    </>
  );
}
