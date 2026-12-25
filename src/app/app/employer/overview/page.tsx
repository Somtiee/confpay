import { ArrowRight, Check, WalletCards } from "lucide-react";
import type { Metadata, Route } from "next";
import Link from "next/link";
import { PageHeading } from "@/components/page-heading";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { employerModules } from "@/config/modules";
import {
  managesOrganisation,
  readsAuditLog,
  ROLE_DETAILS,
  workspaceOf,
} from "@/features/access/roles";
import { getActivity } from "@/features/activity/activity";
import { ActivityList } from "@/features/activity/activity-list";
import { getOrganisation } from "@/features/organisation/queries";
import { PAY_FREQUENCIES } from "@/features/organisation/schema";
import { getMembers, getOpenInvitations } from "@/features/people/queries";
import { requireWorkspace } from "@/server/auth/session";

export const metadata: Metadata = { title: employerModules.overview.label };

export default async function EmployerOverviewPage() {
  const { membership } = await requireWorkspace("employer");
  const { organisationId, organisationName, role } = membership;
  const [organisation, team, workforce, invitations, activity] = await Promise.all([
    getOrganisation(organisationId),
    getMembers(organisationId, "employer"),
    getMembers(organisationId, "employee"),
    getOpenInvitations(organisationId),
    readsAuditLog(role) ? getActivity(organisationId, 5) : null,
  ]);
  const invitedToWork = invitations.some(
    ({ role: invited }) => workspaceOf(invited) === "employee",
  );
  const count = (wanted: string) => workforce.filter((member) => member.role === wanted).length;
  const frequency = PAY_FREQUENCIES.find(({ value }) => value === organisation.payFrequency)?.label;

  const figures: { label: string; value: number; note: string; href: Route }[] = [
    {
      label: "Employees",
      value: count("employee"),
      note: "On your payroll",
      href: "/app/employer/workforce",
    },
    {
      label: "Contractors",
      value: count("contractor"),
      note: "Paid per agreement",
      href: "/app/employer/workforce",
    },
    {
      label: "Ready to pay",
      value: workforce.filter((member) => member.hasWallet).length,
      note: "Have chosen a wallet",
      href: "/app/employer/workforce",
    },
    {
      label: "Payroll team",
      value: team.length,
      note: "Can open this workspace",
      href: "/app/employer/settings/team",
    },
  ];
  const tasks: { label: string; done: boolean; href: Route }[] = [
    {
      label: "Choose how often you pay people",
      done: organisation.payFrequency !== null,
      href: "/app/employer/settings",
    },
    {
      label: "Register your treasury wallet",
      done: Boolean(organisation.treasury?.verifiedAt),
      href: "/app/employer/settings/payments",
    },
    {
      label: "Invite the people you pay",
      done: workforce.length > 0 || invitedToWork,
      href: "/app/employer/workforce",
    },
  ];
  const remaining = tasks.filter(({ done }) => !done);

  return (
    <>
      <PageHeading title={organisationName}>
        {ROLE_DETAILS[role].label}
        {frequency ? `. People are paid ${frequency.toLowerCase()}.` : ""}
      </PageHeading>

      <ul className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border bg-border shadow-card lg:grid-cols-4">
        {figures.map(({ label, value, note, href }) => (
          <li key={label} className="bg-surface">
            <Link href={href} className="block h-full p-5 transition-colors hover:bg-muted/50">
              <span className="block text-sm text-muted-foreground">{label}</span>
              <span className="mt-2 block font-display text-3xl font-semibold tabular-nums">
                {value}
              </span>
              <span className="mt-1 block text-xs text-muted-foreground">{note}</span>
            </Link>
          </li>
        ))}
      </ul>

      <div className="mt-6 grid items-start gap-6 lg:grid-cols-[1.6fr_1fr]">
        <Card>
          <EmptyState icon={WalletCards} title="No pay runs yet">
            <p>
              Totals, trends and approvals will appear here once payroll opens. Until then you can
              get your organisation ready.
            </p>
          </EmptyState>
        </Card>
        {managesOrganisation(role) && remaining.length > 0 ? (
          <Card className="max-lg:order-first">
            <h2 className="border-b px-5 py-4 text-sm font-medium">Get ready to pay</h2>
            <ul className="divide-y text-sm">
              {tasks.map(({ label, done, href }) => (
                <li key={label}>
                  {done ? (
                    <p className="flex min-h-13 items-center gap-3 px-5 text-muted-foreground">
                      <Check aria-hidden className="size-4 shrink-0 text-success" />
                      {label}
                      <span className="sr-only">, done</span>
                    </p>
                  ) : (
                    <Link
                      href={href}
                      className="flex min-h-13 items-center gap-3 px-5 font-medium transition-colors hover:bg-muted/50"
                    >
                      <ArrowRight aria-hidden className="size-4 shrink-0 text-accent-text" />
                      {label}
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          </Card>
        ) : null}
      </div>

      {activity && activity.length > 0 ? (
        <Card className="mt-6">
          <div className="flex items-center justify-between border-b py-2 pr-2 pl-5">
            <h2 className="text-sm font-medium">Recent changes</h2>
            <Link
              href="/app/employer/settings/activity"
              className="flex h-10 items-center rounded-sm px-3 text-sm text-muted-foreground hover:text-foreground"
            >
              See all
            </Link>
          </div>
          <ActivityList entries={activity} />
        </Card>
      ) : null}
    </>
  );
}
