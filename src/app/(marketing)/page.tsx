import { ArrowRight, Eye, LockKeyhole } from "lucide-react";
import Link from "next/link";
import { ClosingCall } from "@/components/marketing/closing-call";
import { CopilotLimits } from "@/components/marketing/copilot-limits";
import { Faq } from "@/components/marketing/faq";
import { HeroStage } from "@/components/marketing/hero-stage";
import { PrivacyLab } from "@/components/marketing/privacy-lab";
import { SectionHeading } from "@/components/marketing/section-heading";
import { Steps } from "@/components/marketing/steps";
import { TwoSides } from "@/components/marketing/two-sides";
import { VisibilitySplit } from "@/components/marketing/visibility-split";
import { WalletConnectionButton } from "@/components/marketing/wallet-connection-button";
import { Reveal } from "@/components/motion/reveal";
import { ProductShowcase } from "@/components/showcase/product-showcase";
import { Button } from "@/components/ui/button";

export default function HomePage() {
  return (
    <>
      <section className="relative isolate overflow-hidden">
        <span
          aria-hidden
          className="absolute inset-x-0 bottom-0 -z-1 h-[46rem] bg-[radial-gradient(64rem_26rem_at_50%_68%,color-mix(in_oklab,var(--accent),transparent_66%),transparent_72%)]"
        />
        <span aria-hidden className="absolute inset-0 -z-1 ledger-lines opacity-70" />
        <div className="container-page pt-8 pb-section text-center sm:pt-12">
          <h1 className="animate-enter text-hero">
            Confidential Payroll. <br />
            <span className="text-accent-text">Intelligent Payouts.</span>
          </h1>
          <p className="mx-auto mt-5 max-w-3xl animate-enter text-lead text-muted-foreground [animation-delay:80ms]">
            Pay employees and contractors on BNB Chain without publishing what anyone earns.
          </p>
          <div className="mt-7 flex animate-enter flex-wrap justify-center gap-3 [animation-delay:150ms]">
            <WalletConnectionButton />
            <Button asChild variant="outline" size="lg" className="group">
              <Link href="#product">
                Explore the product
                <ArrowRight aria-hidden className="rotate-90 group-hover:translate-y-0.5" />
              </Link>
            </Button>
          </div>
          <p className="mx-auto mt-5 flex animate-enter flex-wrap justify-center gap-x-6 gap-y-1.5 text-sm text-muted-foreground [animation-delay:200ms]">
            <span className="flex items-center gap-2">
              <LockKeyhole aria-hidden className="size-4 text-success" /> Amounts are encrypted
            </span>
            <span className="flex items-center gap-2">
              <Eye aria-hidden className="size-4 text-warning" /> Wallet addresses and timing stay
              public
            </span>
          </p>
          <div className="mt-10 animate-enter text-left [animation-delay:260ms] lg:mt-14">
            <HeroStage />
          </div>
        </div>
      </section>

      <section className="border-t bg-subtle">
        <div className="container-page py-section">
          <SectionHeading
            lead="On a public blockchain, everyone can read your salary."
            title="Not here."
          >
            Follow one amount through an ordinary transfer and a confidential one.
          </SectionHeading>
          <Reveal className="mt-12 lg:mt-14">
            <PrivacyLab />
          </Reveal>
        </div>
      </section>

      <section id="product" className="container-page py-section">
        <SectionHeading centred title="Have a look around">
          Every screen, running on an invented company. Nothing to connect, nothing to break.
        </SectionHeading>
        <Reveal className="mt-12 lg:mt-14">
          <ProductShowcase />
        </Reveal>
      </section>

      <section className="border-y bg-subtle">
        <div className="container-page py-section">
          <SectionHeading lead="From funding to payslip" title="in five steps" className="mb-14">
            Paying one person works today, with test money. This is how a whole run will go.
          </SectionHeading>
          <Steps />
        </div>
      </section>

      <section className="container-page py-section">
        <SectionHeading lead="One payment system." title="Two very different places to stand.">
          The payroll team gets a control room. Everyone else gets their own pay, and nothing more.
        </SectionHeading>
        <div className="mt-12 lg:mt-14">
          <TwoSides />
        </div>
      </section>

      <section
        data-theme="dark"
        className="relative isolate overflow-hidden bg-background text-foreground"
      >
        <span
          aria-hidden
          className="absolute inset-0 -z-1 bg-[radial-gradient(50rem_24rem_at_90%_0%,var(--glow),transparent)]"
        />
        <div className="container-page py-section">
          <CopilotLimits />
        </div>
      </section>

      <section className="container-page py-section">
        <SectionHeading lead="Encryption hides amounts." title="It does not hide everything.">
          CONFPAY is built on the Zama Protocol, whose contracts work on encrypted numbers. Here is
          what that covers, and what it leaves in the open.
        </SectionHeading>
        <div className="mt-12">
          <VisibilitySplit />
        </div>
        <Button asChild variant="outline" className="mt-8">
          <Link href="/security">Read about security and privacy</Link>
        </Button>
      </section>

      <section className="border-t bg-subtle">
        <div className="container-page grid gap-10 py-section lg:grid-cols-[1fr_1.6fr] lg:gap-20">
          <h2 className="text-title">Questions people ask first</h2>
          <Faq />
        </div>
      </section>

      <ClosingCall title="See it from the inside">
        Sign in with a wallet and set up an organisation on testnet. It is free, and signing in
        never moves funds.
      </ClosingCall>
    </>
  );
}
