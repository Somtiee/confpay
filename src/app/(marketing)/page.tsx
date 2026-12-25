import Link from "next/link";
import { ClosingCall } from "@/components/marketing/closing-call";
import { CopilotDemo } from "@/components/marketing/copilot-demo";
import { LedgerComparison } from "@/components/marketing/ledger-comparison";
import { PayRunDemo } from "@/components/marketing/pay-run-demo";
import { PayslipDemo } from "@/components/marketing/payslip-demo";
import { Story } from "@/components/marketing/story";
import { TransactionDemo } from "@/components/marketing/transaction-demo";
import { WorkspacePreview } from "@/components/marketing/workspace-preview";
import { Reveal } from "@/components/motion/reveal";
import { Button } from "@/components/ui/button";

export default function HomePage() {
  return (
    <>
      <section className="container-page pt-10 pb-section sm:pt-16 lg:pt-20">
        <h1 className="text-hero">
          Confidential Payroll. <br />
          Intelligent Payouts.
        </h1>
        <div className="mt-8 flex flex-col gap-8 lg:flex-row lg:items-end lg:justify-between">
          <p className="max-w-xl text-lead text-muted-foreground">
            Pay employees and contractors on BNB Chain without publishing what anyone earns. Every
            payment amount is encrypted, and only the people it concerns can read it.
          </p>
          <div className="flex flex-wrap gap-3">
            <Button asChild variant="accent" size="lg">
              <Link href="/register">Register your organisation</Link>
            </Button>
            <Button asChild variant="outline" size="lg">
              <Link href="/how-it-works">How it works</Link>
            </Button>
          </div>
        </div>
        <div className="mt-14 animate-enter [animation-delay:120ms] lg:mt-20">
          <WorkspacePreview />
        </div>
      </section>

      <section className="border-y bg-subtle">
        <div className="container-page py-section">
          <div className="grid gap-6 lg:grid-cols-2 lg:gap-16">
            <h2 className="text-title">
              Pay a salary on a public blockchain and everyone can read it
            </h2>
            <p className="max-w-prose text-lead text-muted-foreground lg:pt-2">
              Colleagues, competitors and strangers can all look up what a wallet received, for as
              long as the chain exists. CONFPAY makes the same transfer with the amount encrypted.
            </p>
          </div>
          <Reveal className="mt-12 lg:mt-16">
            <LedgerComparison />
          </Reveal>
        </div>
      </section>

      <div className="container-page space-y-section py-section">
        <Story title="Encrypted before it leaves the browser" preview={<TransactionDemo />}>
          <p>
            CONFPAY is built on the Zama Protocol, whose contracts add and subtract encrypted
            numbers without decrypting them.
          </p>
          <p>The chain can check that a payment is valid. It never learns how much was paid.</p>
        </Story>
        <Story flip title="Payroll you can follow to the last payment" preview={<PayRunDemo />}>
          <p>
            Keep employees and contractors in one place, prepare a run or let a schedule prepare it,
            and watch each payment until it has arrived.
          </p>
          <p>Nothing is sent until someone with the right role approves it.</p>
        </Story>
      </div>

      <section data-theme="dark" className="bg-background text-foreground">
        <div className="container-page py-section">
          <Story
            title="Say who to pay. Check the draft. Approve it yourself."
            preview={<CopilotDemo />}
          >
            <p>
              The AI Payout Copilot turns a sentence into a draft pay run, shows its working and
              asks when something is unclear.
            </p>
            <p>
              It cannot approve a payment, change a wallet address or hold a key. A person always
              signs.
            </p>
          </Story>
        </div>
      </section>

      <div className="container-page pt-section">
        <Story flip title="Your pay, opened with your own wallet" preview={<PayslipDemo />}>
          <p>
            Employees and contractors get a portal of their own, with payments, payslips and
            receipts.
          </p>
          <p>Amounts are decrypted in their browser. Colleagues cannot open them.</p>
        </Story>
      </div>

      <section className="container-page pt-section">
        <div className="grid gap-x-16 gap-y-10 border-t pt-12 lg:grid-cols-12">
          <h2 className="text-title lg:col-span-5">What encryption does not hide</h2>
          <div className="max-w-prose space-y-6 text-lead text-muted-foreground lg:col-span-7">
            <p>
              Wallet addresses, payment times and the token used are public on any blockchain, and
              so is the amount you deposit to fund payroll.
            </p>
            <Button asChild variant="outline">
              <Link href="/security">See exactly who can read what</Link>
            </Button>
          </div>
        </div>
      </section>

      <ClosingCall title="Try it on testnet">
        CONFPAY is in development. You can create an account and an organisation today; pay runs
        open as each part is finished.
      </ClosingCall>
    </>
  );
}
