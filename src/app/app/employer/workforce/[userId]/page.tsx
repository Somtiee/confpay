import { ArrowLeft, ArrowUpRight, ReceiptText, WalletCards, WalletMinimal } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ViewTransition } from "react";
import { chain } from "@/blockchain/network";
import { AnimatedCard } from "@/components/motion/animated-card";
import { Avatar } from "@/components/product/person";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { StatusBadge } from "@/components/ui/status-badge";
import { employerModules } from "@/config/modules";
import { assignableRoles, readsAuditLog, ROLE_DETAILS, workspaceOf } from "@/features/access/roles";
import { getActivity } from "@/features/activity/activity";
import { ActivityList } from "@/features/activity/activity-list";
import { MemberActions } from "@/features/people/member-actions";
import { getMembers, memberName } from "@/features/people/queries";
import { formatDate } from "@/lib/format-date";
import { requireWorkspace } from "@/server/auth/session";

const { workforce } = employerModules;

export const metadata: Metadata = { title: "Person" };

export default async function WorkforceMemberPage({
  params,
}: {
  params: Promise<{ userId: string }>;
}) {
  const { membership } = await requireWorkspace("employer");
  const { organisationId, role } = membership;
  const { userId } = await params;
  const member = (await getMembers(organisationId, "employee")).find(
    (candidate) => candidate.userId === userId,
  );
  // Also where someone lands after removing the person they were looking at.
  if (!member) redirect(workforce.href);

  const activity = readsAuditLog(role) ? await getActivity(organisationId, 8, userId) : null;
  const grantable = assignableRoles(role).filter((option) => workspaceOf(option) === "employee");
  const name = memberName(member);

  return (
    <>
      <Button asChild variant="ghost" size="sm" className="mb-4 -ml-3">
        <Link href={workforce.href}>
          <ArrowLeft aria-hidden /> {workforce.label}
        </Link>
      </Button>
      <header className="flex flex-wrap items-center gap-5 stage p-5 sm:p-7">
        <ViewTransition name={`person-${userId}`} share="morph" default="none">
          <Avatar name={name} size="lg" />
        </ViewTransition>
        <div className="min-w-0 flex-1 basis-56">
          <h1 className="text-page break-words">{name}</h1>
          <div className="mt-2.5 flex flex-wrap gap-2">
            <Badge>{ROLE_DETAILS[member.role].label}</Badge>
            <StatusBadge
              tone={member.hasWallet ? "success" : "warning"}
              icon={member.hasWallet ? WalletCards : WalletMinimal}
            >
              {member.hasWallet ? "Ready to pay" : "No pay wallet"}
            </StatusBadge>
          </div>
        </div>
        {grantable.includes(member.role) ? (
          <MemberActions
            member={member}
            name={name}
            organisationId={organisationId}
            workspace="employee"
            choices={grantable}
          />
        ) : null}
      </header>

      <div className="mt-4 grid items-start gap-4 lg:grid-cols-[1fr_1.4fr]">
        <AnimatedCard index={0}>
          <CardHeader title="Details" />
          <dl className="mt-2 divide-y border-t text-sm">
            <Detail term="Signs in with">
              {member.wallet ? (
                <a
                  href={`${chain.blockExplorers.default.url}/address/${member.wallet}`}
                  target="_blank"
                  rel="noreferrer"
                  className="group font-mono text-xs break-all underline underline-offset-4"
                >
                  {member.wallet}
                  <ArrowUpRight aria-hidden className="ml-1 inline size-3.5" />
                  <span className="sr-only"> on the block explorer, opens in a new tab</span>
                </a>
              ) : (
                "Joined before wallets"
              )}
            </Detail>
            <Detail term="Is paid to">
              {member.hasWallet
                ? "A wallet they chose themselves"
                : "Not chosen yet. Only they can set this, in their portal."}
            </Detail>
            <Detail term="Email">{member.email ?? "Not given"}</Detail>
            <Detail term="Joined">{formatDate(member.joinedAt)}</Detail>
          </dl>
        </AnimatedCard>
        <div className="grid gap-4">
          <AnimatedCard index={1}>
            <CardHeader title="Payments" />
            <EmptyState compact icon={ReceiptText} title="Not paid through CONFPAY yet">
              <p>Their payments will be listed here, with amounts your payroll team can open.</p>
            </EmptyState>
          </AnimatedCard>
          {activity && activity.length > 0 ? (
            <AnimatedCard index={2}>
              <CardHeader title="History" className="pb-2" />
              <ActivityList entries={activity} />
            </AnimatedCard>
          ) : null}
        </div>
      </div>
    </>
  );
}

function Detail({ term, children }: { term: string; children: React.ReactNode }) {
  return (
    <div className="px-5 py-3.5">
      <dt className="text-xs text-muted-foreground">{term}</dt>
      <dd className="mt-1">{children}</dd>
    </div>
  );
}
