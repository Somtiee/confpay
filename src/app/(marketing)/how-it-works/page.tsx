import type { Metadata } from "next";
import { ClosingCall } from "@/components/marketing/closing-call";
import { PageIntro } from "@/components/marketing/page-intro";
import { SectionHeading } from "@/components/marketing/section-heading";
import { Steps } from "@/components/marketing/steps";
import { Reveal } from "@/components/motion/reveal";
import { PaymentLifecycle } from "@/components/product/payment-lifecycle";
import { SampleFrame } from "@/components/product/sample-frame";
import { samplePayment } from "@/components/showcase/sample-data";
import { TransactionsScene } from "@/components/showcase/scenes";

export const metadata: Metadata = {
  title: "How it works",
  description: "A confidential pay run in five steps, and one payment through all six stages.",
};

export default function HowItWorksPage() {
  return (
    <>
      <PageIntro title="A pay run, from funding to payslip">
        It works today, with test money. The copilot is a preview, and payslips are files you share.
        Here is each step.
      </PageIntro>

      <div className="container-page pb-section">
        <h2 className="sr-only">The five steps</h2>
        <Steps />
      </div>

      <section className="border-y bg-subtle">
        <div className="container-page py-section">
          <SectionHeading lead="Follow one payment" title="through every stage">
            Pick a stage to see where the amount is, who holds it and who can read it.
          </SectionHeading>
          <Reveal className="mt-12">
            <PaymentLifecycle sample={samplePayment} />
          </Reveal>
        </div>
      </section>

      <section className="container-page pt-section">
        <SectionHeading lead="Sometimes a payment stops." title="You should know why.">
          A confidential transfer from an underfunded treasury goes through on-chain and moves
          nothing. CONFPAY checks what arrived before it calls anyone paid.
        </SectionHeading>
        <Reveal className="mt-12">
          <SampleFrame title="December payments" note="Simulated with sample data">
            <TransactionsScene />
          </SampleFrame>
        </Reveal>
      </section>

      <ClosingCall title="Start with an organisation">
        All you need is a browser wallet. Invite your team, set the approval rules, and prepare your
        first run.
      </ClosingCall>
    </>
  );
}
