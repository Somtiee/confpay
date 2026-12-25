import Link from "next/link";
import { VisibilityDemo } from "@/components/marketing/visibility-demo";
import { Button } from "@/components/ui/button";

export default function HomePage() {
  return (
    <>
      <section className="grid items-center gap-10 py-10 lg:grid-cols-[1.1fr_1fr] lg:gap-16 lg:py-20">
        <div>
          <h1 className="text-4xl leading-[1.08] sm:text-5xl lg:text-6xl">
            Confidential Payroll. Intelligent Payouts.
          </h1>
          <p className="mt-6 max-w-prose text-lg text-muted-foreground">
            Pay employees and contractors on BNB Chain without publishing what anyone earns. Amounts
            stay encrypted on-chain, and only the people a payment concerns can read them.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Button asChild>
              <Link href="/security">See what stays private</Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/product">How it works</Link>
            </Button>
          </div>
        </div>
        <VisibilityDemo />
      </section>
      <section className="grid gap-8 border-t py-12 sm:grid-cols-2 lg:py-16">
        <div>
          <h2 className="text-xl">For the people who run payroll</h2>
          <p className="mt-3 max-w-prose text-muted-foreground">
            Keep one record of who you pay and how often. Prepare a run by hand, on a schedule or
            with the AI copilot. Nothing is sent until a person approves it.
          </p>
        </div>
        <div>
          <h2 className="text-xl">For the people who get paid</h2>
          <p className="mt-3 max-w-prose text-muted-foreground">
            A portal of your own with past payments, upcoming ones, payslips and receipts. Your
            wallet unlocks your amounts, in your browser.
          </p>
        </div>
      </section>
    </>
  );
}
