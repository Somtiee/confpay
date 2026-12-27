import type { Metadata } from "next";
import Link from "next/link";
import { PageHeading } from "@/components/page-heading";
import { PayCard } from "@/components/product/pay-card";
import { firstPaymentSteps, PayTimeline } from "@/components/product/pay-timeline";
import { Card, CardHeader } from "@/components/ui/card";
import { employeeModules } from "@/config/modules";
import { getReceivedPayments } from "@/features/payments/queries";
import { isReceived } from "@/features/payments/received";
import { PaydayCalendar } from "@/features/payroll/payday-calendar";
import { PaydayList, splitPaydays, STAGES, untilPayday } from "@/features/payroll/paydays";
import { getPaydays } from "@/features/payroll/queries";
import { FREQUENCIES } from "@/features/payroll/recurrence";
import { getPayoutWallet } from "@/features/wallets/queries";
import { formatDate } from "@/lib/format-date";
import { requireWorkspace } from "@/server/auth/session";

const { upcoming, payments } = employeeModules;

export const metadata: Metadata = { title: upcoming.label };

/** As many as fit beside the calendar. */
const SOON = 6;
/** The road every payday takes, in the words the list uses. */
const ROAD = ["planned", "preparing", "approval", "approved", "sending", "paid"] as const;

export default async function UpcomingPage() {
  const { session, membership } = await requireWorkspace("employee");
  const [wallet, received, paydays] = await Promise.all([
    getPayoutWallet(session.userId),
    getReceivedPayments(membership.organisationId),
    getPaydays(membership.organisationId),
  ]);
  const employer = membership.organisationName;
  const { ahead, paid } = splitPaydays(paydays);
  const next = ahead[0];
  const { timeZone, today } = paydays[0] ?? {};
  const cycles = [...new Set(ahead.map(({ frequency }) => frequency))].flatMap(
    (value) => FREQUENCIES.find((frequency) => frequency.value === value)?.label ?? [],
  );

  return (
    <>
      <PageHeading title={upcoming.label}>
        When {employer} plans to pay you, and how far each payday is.
      </PageHeading>
      <PayCard
        label={next ? `Next payday, ${untilPayday(next)}` : "Your next payday"}
        amount={<h2>{next ? formatDate(next.payDate) : "No date yet"}</h2>}
        detail={
          next
            ? `${next.name}, from ${employer}, in ${next.asset}. ${STAGES[next.stage].label}: ${lower(STAGES[next.stage].detail)}.`
            : `${employer} has no payday planned for you. It appears here as soon as there is one.`
        }
      />
      <div className="mt-4 grid items-start gap-4 *:min-w-0 lg:grid-cols-2">
        {ahead.length > 0 ? (
          <Card>
            <CardHeader
              title="Coming up"
              hint={cycles.length > 0 ? `You are paid: ${lower(cycles.join(", "))}` : undefined}
            />
            <div className="mt-2">
              <PaydayList paydays={ahead.slice(0, SOON)} amounts />
              {ahead.length > SOON ? (
                <details className="group border-t">
                  <summary className="flex min-h-11 cursor-pointer items-center px-5 text-sm font-medium">
                    <span className="group-open:hidden">
                      Show {ahead.length - SOON} later dates
                    </span>
                    <span className="hidden group-open:inline">Hide the later dates</span>
                  </summary>
                  <PaydayList paydays={ahead.slice(SOON)} amounts />
                </details>
              ) : null}
            </div>
            <p className="border-t px-5 py-4 text-sm text-muted-foreground">
              Scheduled dates can still move. An amount is there once it is approved. Only{" "}
              {employer} can change the schedule.
            </p>
          </Card>
        ) : (
          <Card>
            <CardHeader title="What happens next" />
            <PayTimeline
              steps={firstPaymentSteps(employer, wallet !== null, received.some(isReceived))}
            />
          </Card>
        )}
        <div className="grid gap-4 *:min-w-0">
          {paydays.length > 0 && today && timeZone ? (
            <Card className="p-5">
              <PaydayCalendar
                today={today}
                start={next?.payDate ?? today}
                paydays={paydays.map(({ payDate, name, stage }) => ({
                  date: payDate,
                  name,
                  label: STAGES[stage].label,
                }))}
              />
              <p className="mt-4 text-xs text-muted-foreground">
                Dates are in {employer}&apos;s time zone, {timeZone.replaceAll("_", " ")}. Today it
                is {formatDate(today)} there.
              </p>
            </Card>
          ) : null}
          {next ? (
            <Card>
              <CardHeader title="The road of a payday" hint="Your next one is at the blue number" />
              <PayTimeline
                steps={ROAD.map((stage) => ({
                  title: STAGES[stage].label,
                  detail: `${STAGES[stage].detail}.`,
                  done: ROAD.indexOf(stage) < roadIndex(next.stage),
                }))}
              />
            </Card>
          ) : null}
          {paid.length > 0 ? (
            <Card>
              <CardHeader title="Lately" />
              <div className="mt-2">
                <PaydayList paydays={paid.slice(0, 6)} />
              </div>
              <p className="border-t px-5 py-4 text-sm">
                <Link
                  href={payments.href}
                  className="text-accent-text underline underline-offset-4"
                >
                  Open your amounts
                </Link>
              </p>
            </Card>
          ) : null}
        </div>
      </div>
    </>
  );
}

const lower = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);
/** One that failed or is late was approved, and waits to be sent again. */
const roadIndex = (stage: keyof typeof STAGES) =>
  ROAD.indexOf(stage === "failed" || stage === "delayed" ? "approved" : stage);
