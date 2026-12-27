import { ArrowRight, ArrowUpRight, BellRing, ShieldCheck, Wallet } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { chain, payrollToken } from "@/blockchain/network";
import { AnimatedCard } from "@/components/motion/animated-card";
import { ConfidentialAmount } from "@/components/product/confidential-amount";
import { PayCard } from "@/components/product/pay-card";
import { firstPaymentSteps, PayTimeline } from "@/components/product/pay-timeline";
import { Button } from "@/components/ui/button";
import { CardHeader } from "@/components/ui/card";
import { type AppModule, employeeModules } from "@/config/modules";
import { ROLE_DETAILS } from "@/features/access/roles";
import { getReceivedPayments } from "@/features/payments/queries";
import { PaydayList, splitPaydays } from "@/features/payroll/paydays";
import { getPaydays } from "@/features/payroll/queries";
import { getPayoutWallet } from "@/features/wallets/queries";
import { shortAddress } from "@/lib/address";
import { formatDate } from "@/lib/format-date";
import { requireWorkspace } from "@/server/auth/session";

export const metadata: Metadata = { title: employeeModules.overview.label };

const { settings, payments, payslips, documents, employment } = employeeModules;

const places: { module: AppModule; empty: string }[] = [
  { module: payments, empty: "Every payment, and your balance" },
  { module: payslips, empty: "The ones shared with you" },
  { module: documents, empty: "Your contract and other papers" },
  { module: employment, empty: "What is on record about you" },
];

export default async function EmployeeOverviewPage() {
  const { session, membership } = await requireWorkspace("employee");
  const [wallet, received, paydays] = await Promise.all([
    getPayoutWallet(session.userId),
    getReceivedPayments(membership.organisationId),
    getPaydays(membership.organisationId),
  ]);
  const { ahead } = splitPaydays(paydays);
  const next = ahead[0];
  const latest = received[0];
  const { preferredName, fullName } = session.profile;
  const employer = membership.organisationName;

  return (
    <>
      <header className="mb-7 animate-enter">
        <h1 className="text-title break-words">Hello, {preferredName || fullName}</h1>
        <p className="mt-2 text-lead text-muted-foreground">
          {ROLE_DETAILS[membership.role].label} at {employer}
        </p>
      </header>

      <PayCard
        className="animate-enter [animation-delay:70ms]"
        label={latest ? "Your latest payment" : "Your next payment"}
        amount={
          latest ? (
            <h2>
              <ConfidentialAmount
                value={{ status: "sealed" }}
                symbol={payrollToken.symbol}
                decimals={payrollToken.decimals}
              />
            </h2>
          ) : (
            <h2>{next ? formatDate(next.payDate) : "Nothing scheduled yet"}</h2>
          )
        }
        detail={
          latest ? (
            <>
              {latest.reference}, {latest.confirmed ? "recorded" : "sent"} {formatDate(latest.at)}.{" "}
              <Link href={payments.href} className="font-semibold underline underline-offset-4">
                Open the amount
              </Link>
            </>
          ) : next ? (
            `${next.name}, from ${employer}. The amount stays sealed until you open it.`
          ) : (
            `When ${employer} pays you, it appears here. The amount stays sealed until you open it.`
          )
        }
        footer={
          <>
            <span className="min-w-0">
              <span className="block text-sm font-semibold">
                {wallet ? "Your pay goes to" : "Choose where you are paid"}
              </span>
              <span className="block text-sm break-all text-white/85">
                {wallet ? (
                  <span className="font-mono text-xs">{wallet}</span>
                ) : (
                  "You need a wallet here before your first payment."
                )}
              </span>
            </span>
            <Link
              href={settings.href}
              className="flex h-11 items-center gap-2 rounded-md bg-white px-5 text-sm font-semibold text-[#0f3dba] transition-transform duration-200 hover:-translate-y-px active:scale-[0.97]"
            >
              {wallet ? "Change wallet" : "Choose a wallet"}{" "}
              <ArrowRight aria-hidden className="size-4" />
            </Link>
          </>
        }
      />

      <ul className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {places.map(({ module: { href, icon: Icon, label }, empty }, index) => (
          <li key={href} className="flex">
            <AnimatedCard
              index={index}
              className="w-full transition-[border-color,box-shadow] duration-300 hover:border-input/50 hover:shadow-raised"
            >
              <Link
                href={href}
                className="group flex h-full items-center gap-4 rounded-lg p-5 sm:flex-col sm:items-start sm:gap-5"
              >
                <span className="flex size-11 items-center justify-center rounded-full bg-accent-soft text-accent-text">
                  <Icon aria-hidden className="size-5" />
                </span>
                <span className="flex-1">
                  <span className="block font-semibold">{label}</span>
                  <span className="block text-sm text-muted-foreground">{empty}</span>
                </span>
              </Link>
            </AnimatedCard>
          </li>
        ))}
      </ul>

      <div className="mt-4 grid items-start gap-4 lg:grid-cols-[1.35fr_1fr]">
        {ahead.length > 0 ? (
          <AnimatedCard index={0}>
            <CardHeader
              title="Your next paydays"
              action={
                <Link
                  href={employeeModules.upcoming.href}
                  className="-mr-3 flex h-10 items-center rounded-sm px-3 text-sm text-muted-foreground transition-colors hover:text-foreground"
                >
                  See all
                </Link>
              }
            />
            <PaydayList paydays={ahead.slice(0, 5)} />
          </AnimatedCard>
        ) : (
          <AnimatedCard index={0}>
            <CardHeader title="Your road to payday" />
            <PayTimeline
              steps={firstPaymentSteps(
                employer,
                wallet !== null,
                received.some(({ confirmed }) => confirmed),
              )}
            />
          </AnimatedCard>
        )}
        <div className="grid gap-4">
          <AnimatedCard index={1}>
            <CardHeader title="Your wallet" />
            <div className="px-5 pt-2 pb-5 text-sm">
              <p className="flex items-center gap-3">
                <Wallet aria-hidden className="size-4 shrink-0 text-muted-foreground" />
                <span>
                  Signed in with{" "}
                  <a
                    href={`${chain.blockExplorers.default.url}/address/${session.wallet}`}
                    target="_blank"
                    rel="noreferrer"
                    className="font-mono text-xs underline underline-offset-4"
                  >
                    {shortAddress(session.wallet)}
                    <ArrowUpRight aria-hidden className="ml-0.5 inline size-3.5" />
                    <span className="sr-only"> on the block explorer, opens in a new tab</span>
                  </a>
                </span>
              </p>
              <Button asChild variant="outline" className="mt-5 w-full">
                <Link href={settings.href}>Profile and wallets</Link>
              </Button>
            </div>
          </AnimatedCard>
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
            <Link
              href={employeeModules.notifications.href}
              className="mt-4 flex min-h-11 items-center gap-3 border-t pt-3 text-muted-foreground transition-colors hover:text-foreground"
            >
              <BellRing aria-hidden className="size-4" /> See your notifications
            </Link>
          </AnimatedCard>
        </div>
      </div>
    </>
  );
}
