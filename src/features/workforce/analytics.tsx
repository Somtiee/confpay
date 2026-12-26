import { CircleAlert, Mail, UserRoundCheck, Users } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { AnimatedCard } from "@/components/motion/animated-card";
import { FinancialMetricCard } from "@/components/product/financial-metric-card";
import { CardHeader } from "@/components/ui/card";
import { type Filters, NO_FILTERS, toQuery } from "./filters";
import type { WorkforceSummary } from "./queries";

const SHOWN = 6;
const WORKFORCE = "/app/employer/workforce";
const people = (count: number) => `${count} ${count === 1 ? "person" : "people"}`;

/** Who works here, in figures. Counts only: what anyone earns is not part of it. */
export function WorkforceAnalytics({ summary }: { summary: WorkforceSummary }) {
  const to = (filters: Partial<Filters>) =>
    `${WORKFORCE}${toQuery({ ...NO_FILTERS, ...filters })}` as Route;
  const waiting = summary.withoutWallet + summary.unapproved;
  const largest = Math.max(
    1,
    ...summary.departments.map(({ employees, contractors }) => employees + contractors),
  );
  const shown = summary.departments.slice(0, SHOWN);
  const rest = summary.departments.length - shown.length;

  return (
    <div className="mb-4 grid gap-3 sm:gap-4 xl:grid-cols-[1.4fr_1fr]">
      <div className="grid grid-cols-2 gap-3 sm:gap-4">
        <FinancialMetricCard
          index={0}
          icon={Users}
          label="People"
          value={summary.active + summary.suspended}
          note={summary.suspended > 0 ? `${summary.suspended} suspended` : "Everyone is active"}
          href={to({})}
        />
        <FinancialMetricCard
          index={1}
          icon={UserRoundCheck}
          label="Ready to pay"
          value={summary.ready}
          note={`of ${people(summary.active)} active`}
          share={summary.active === 0 ? 0 : summary.ready / summary.active}
          href={to({ pay: "ready" })}
        />
        <FinancialMetricCard
          index={2}
          icon={CircleAlert}
          label="Need a wallet"
          value={waiting}
          note={
            summary.unapproved > 0
              ? `${summary.unapproved} waiting for your approval`
              : waiting > 0
                ? "They choose it in their portal"
                : "Nobody is waiting"
          }
          attention={summary.unapproved > 0}
          href={to({ pay: summary.unapproved > 0 ? "unapproved" : "no_wallet" })}
        />
        <FinancialMetricCard
          index={3}
          icon={Mail}
          label="Invited"
          value={summary.invited}
          note={summary.invited > 0 ? "Not here yet" : "No open invitations"}
          href={to({ status: "invited" })}
        />
      </div>
      <AnimatedCard index={2} className="flex flex-col pb-4">
        <CardHeader title="Departments" hint="Invited people included" />
        <ul className="mt-1 px-3">
          {shown.map(({ name, employees, contractors }) => {
            const count = employees + contractors;
            const row = (
              <>
                <span className="flex items-baseline justify-between gap-3">
                  <span className="truncate font-medium">{name ?? "No department"}</span>
                  <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                    {people(count)}
                    {contractors > 0 ? `, ${contractors} contracted` : ""}
                  </span>
                </span>
                <span aria-hidden className="mt-1.5 block h-1.5 rounded-full bg-muted">
                  <span
                    className="block h-full rounded-full bg-accent"
                    style={{ width: `${Math.max((count / largest) * 100, 2)}%` }}
                  />
                </span>
              </>
            );
            const styles = "block rounded-sm px-2 py-2 text-sm";
            return (
              <li key={name ?? ""}>
                {name ? (
                  <Link
                    href={to({ department: name })}
                    className={`${styles} transition-colors hover:bg-muted/60`}
                  >
                    {row}
                  </Link>
                ) : (
                  <span className={styles}>{row}</span>
                )}
              </li>
            );
          })}
        </ul>
        {rest > 0 ? (
          <p className="px-5 pt-1 text-xs text-muted-foreground">
            And {rest} more. Choose one under Department below.
          </p>
        ) : null}
      </AnimatedCard>
    </div>
  );
}
