import {
  ArrowRight,
  CalendarDays,
  ChevronRight,
  Files,
  Hourglass,
  Inbox,
  Repeat,
  ScrollText,
  ShieldCheck,
  WalletMinimal,
} from "lucide-react";
import type { Metadata, Route } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { AnimatedCard } from "@/components/motion/animated-card";
import { PayCard } from "@/components/product/pay-card";
import { firstPaymentSteps, PayTimeline } from "@/components/product/pay-timeline";
import { Avatar } from "@/components/product/person";
import { CardHeader } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/status-badge";
import { employeeModules } from "@/config/modules";
import { ROLE_DETAILS } from "@/features/access/roles";
import { BalanceCard } from "@/features/money/balance-card";
import { InvitationBanner } from "@/features/invitations/invitation-banner";
import { toEntries } from "@/features/notifications/entries";
import { getNotifications } from "@/features/notifications/queries";
import { getReceivedPayments } from "@/features/payments/queries";
import { isReceived, RECEIVED } from "@/features/payments/received";
import { frequencyLabel } from "@/features/payslips/cycle";
import { getPayslips } from "@/features/payslips/queries";
import { ApprovedAmount } from "@/features/payroll/approved-amount";
import { hasApprovedAmount, splitPaydays, STAGES, untilPayday } from "@/features/payroll/paydays";
import { getPaydays } from "@/features/payroll/queries";
import { getPayoutWallet } from "@/features/wallets/queries";
import { getOwnEmployment } from "@/features/workforce/queries";
import { shortAddress } from "@/lib/address";
import { formatDate } from "@/lib/format-date";
import { requireWorkspace } from "@/server/auth/session";

const {
  overview,
  payments,
  upcoming,
  payslips,
  notifications,
  wallet: walletPage,
} = employeeModules;

export const metadata: Metadata = { title: overview.label };

const seeAll =
  "-mr-3 flex h-10 items-center rounded-sm px-3 text-sm text-muted-foreground transition-colors hover:text-foreground";

export default async function EmployeeOverviewPage() {
  const { session, membership } = await requireWorkspace("employee");
  const { organisationId, organisationName: employer, role } = membership;
  const [wallet, received, paydays, slips, told, record] = await Promise.all([
    getPayoutWallet(session.userId),
    getReceivedPayments(organisationId),
    getPaydays(organisationId),
    getPayslips(organisationId),
    getNotifications(organisationId, { size: 6 }),
    getOwnEmployment(organisationId),
  ]);
  const { ahead } = splitPaydays(paydays);
  const next = ahead[0];
  const arrived = received.filter(isReceived);
  const [latest, previous] = received;
  const { preferredName, fullName } = session.profile;
  const approved = record?.payout_approved !== false;

  return (
    <>
      <header className="mb-7 animate-enter">
        <h1 className="text-title break-words">Hello, {preferredName || fullName}</h1>
        <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2">
          <Avatar name={employer} />
          <p className="text-lead">
            {ROLE_DETAILS[record?.classification ?? role].label} at {employer}
          </p>
          <StatusBadge tone="success" icon={ShieldCheck}>
            Signed in with {shortAddress(session.wallet)}
          </StatusBadge>
        </div>
      </header>

      <InvitationBanner />
      {wallet === null || !approved ? (
        <Link
          href={walletPage.href}
          className="group mb-4 flex animate-enter items-center gap-4 rounded-lg bg-warning-soft p-5 text-sm"
        >
          {wallet === null ? (
            <WalletMinimal aria-hidden className="size-5 shrink-0 text-warning" />
          ) : (
            <Hourglass aria-hidden className="size-5 shrink-0 text-warning" />
          )}
          <span className="min-w-0 flex-1">
            <span className="block font-semibold">
              {wallet === null
                ? "Choose where you are paid"
                : `${employer} still has to approve your wallet`}
            </span>
            <span className="block">
              {wallet === null
                ? "You cannot be paid until you do."
                : "They check a new wallet with you before paying to it."}
            </span>
          </span>
          <ChevronRight
            aria-hidden
            className="size-4 shrink-0 transition-transform group-hover:translate-x-0.5"
          />
        </Link>
      ) : null}

      <div className="grid gap-4 *:min-w-0 lg:grid-cols-[1.35fr_1fr]">
        <PayCard
          className="animate-enter [animation-delay:70ms]"
          label={next ? `Your next payday, ${untilPayday(next)}` : "Your next payday"}
          aside={
            next ? (
              <span className="rounded-full bg-white/18 px-3 py-1 text-xs font-semibold">
                {STAGES[next.stage].label}
              </span>
            ) : null
          }
          amount={<h2>{next ? formatDate(next.payDate) : "Nothing scheduled yet"}</h2>}
          detail={
            next ? (
              <>
                {next.name}, in {next.asset}. {STAGES[next.stage].detail}.
              </>
            ) : (
              `When ${employer} plans to pay you, the date is here.`
            )
          }
          footer={
            <>
              <span className="min-w-0 text-sm">
                <span className="block font-semibold">
                  {next?.frequency ? frequencyLabel(next.frequency) : "No schedule"}
                </span>
                <span className="block text-white/85">
                  {next ? `Dates in ${next.timeZone.replaceAll("_", " ")} time` : "For now"}
                </span>
              </span>
              <Link
                href={upcoming.href}
                className="flex h-11 items-center gap-2 rounded-md bg-white px-5 text-sm font-semibold text-[#0f3dba] transition-transform duration-200 hover:-translate-y-px active:scale-[0.97]"
              >
                See the calendar <ArrowRight aria-hidden className="size-4" />
              </Link>
            </>
          }
        />
        <BalanceCard address={wallet} className="animate-enter [animation-delay:140ms]" />
      </div>
      {next && hasApprovedAmount(next) ? (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-4 panel p-5 text-sm">
          <p className="min-w-0 flex-1 basis-60">
            <span className="block font-semibold">What was approved for you</span>
            <span className="block text-muted-foreground">
              For {formatDate(next.payDate)}, from {employer}&apos;s payroll record.
            </span>
          </p>
          <ApprovedAmount itemId={next.itemId!} />
        </div>
      ) : null}

      <ul className="mt-4 grid gap-4 *:min-w-0 sm:grid-cols-2 lg:grid-cols-4">
        <Figure
          index={0}
          icon={Inbox}
          term="Latest payment"
          href={latest ? `${payments.href}/${latest.id}` : payments.href}
          note={latest ? RECEIVED[latest.state].label : "It appears here once you are paid"}
        >
          {latest ? formatDate(latest.at) : "None yet"}
        </Figure>
        <Figure
          index={1}
          icon={Repeat}
          term="The one before"
          href={previous ? `${payments.href}/${previous.id}` : payments.href}
          note={previous ? RECEIVED[previous.state].label : "Nothing to compare with yet"}
        >
          {previous ? formatDate(previous.at) : "None"}
        </Figure>
        <Figure
          index={2}
          icon={CalendarDays}
          term="Payments received"
          href={payments.href}
          note={`From ${employer}`}
        >
          {arrived.length}
        </Figure>
        <Figure
          index={3}
          icon={ScrollText}
          term="Payslips"
          href={payslips.href}
          note={slips[0] ? `Latest: ${formatDate(slips[0].payDate)}` : "One for every pay run"}
        >
          {slips.length}
        </Figure>
      </ul>

      <div className="mt-4 grid items-start gap-4 *:min-w-0 lg:grid-cols-[1.35fr_1fr]">
        {told.rows.length > 0 ? (
          <AnimatedCard index={0}>
            <CardHeader
              title="What happened"
              action={
                <Link href={notifications.href} className={seeAll}>
                  See all
                </Link>
              }
            />
            <ul className="divide-y pb-1">
              {toEntries(told.rows, "employee").map(({ id, icon: Icon, title, body, href }) => (
                <li key={id}>
                  <Link
                    href={href ?? notifications.href}
                    className="flex items-start gap-3.5 px-5 py-3 text-sm transition-colors hover:bg-muted/60"
                  >
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-sm bg-muted">
                      <Icon aria-hidden className="size-4" />
                    </span>
                    <span className="min-w-0">
                      <span className="block font-medium break-words">{title}</span>
                      <span className="block text-muted-foreground">{body}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </AnimatedCard>
        ) : null}
        <div className="grid gap-4 *:min-w-0">
          {arrived.length === 0 ? (
            <AnimatedCard index={1}>
              <CardHeader title="Your road to payday" />
              <PayTimeline steps={firstPaymentSteps(employer, wallet !== null, false)} />
            </AnimatedCard>
          ) : null}
          {slips.length > 0 ? (
            <AnimatedCard index={1}>
              <CardHeader
                title="Your payslips"
                action={
                  <Link href={payslips.href} className={seeAll}>
                    See all
                  </Link>
                }
              />
              <ul className="divide-y pb-1">
                {slips.slice(0, 3).map(({ id, name, payDate }) => (
                  <li key={id}>
                    <Link
                      href={`${payslips.href}/${id}`}
                      className="flex items-center gap-3 px-5 py-3 text-sm transition-colors hover:bg-muted/60"
                    >
                      <Files aria-hidden className="size-4 shrink-0 text-muted-foreground" />
                      <span className="min-w-0 flex-1 truncate">{name}</span>
                      <span className="shrink-0 text-muted-foreground">{formatDate(payDate)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </AnimatedCard>
          ) : null}
          <AnimatedCard index={2} className="p-5 text-sm">
            <p className="flex gap-3">
              <ShieldCheck aria-hidden className="mt-0.5 size-4 shrink-0 text-success" />
              <span>
                <span className="block font-semibold">Who sees your pay</span>
                <span className="mt-1 block text-muted-foreground">
                  You, the payroll team at {employer} and whoever runs this CONFPAY site. Not your
                  colleagues. Others can see that your wallet was paid, not how much.
                </span>
              </span>
            </p>
          </AnimatedCard>
        </div>
      </div>
    </>
  );
}

/** One fact about someone's pay that leads to the rest of it. */
function Figure({
  index,
  icon: Icon,
  term,
  href,
  note,
  children,
}: {
  index: number;
  icon: typeof Inbox;
  term: string;
  href: string;
  note: string;
  children: ReactNode;
}) {
  return (
    <li className="flex">
      <AnimatedCard
        index={index}
        className="w-full transition-[border-color,box-shadow] duration-300 hover:border-input/50 hover:shadow-raised"
      >
        <Link
          href={href as Route}
          className="flex h-full items-center gap-4 rounded-lg p-5 sm:block"
        >
          <Icon aria-hidden className="size-5 shrink-0 text-accent-text" />
          <span className="min-w-0 flex-1">
            <span className="block text-sm text-muted-foreground sm:mt-4">{term}</span>
            <span className="block font-display text-xl font-semibold tabular-nums">
              {children}
            </span>
            <span className="block text-sm text-muted-foreground">{note}</span>
          </span>
        </Link>
      </AnimatedCard>
    </li>
  );
}
