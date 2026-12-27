import { KeyRound, MonitorSmartphone, PenLine, SearchCheck } from "lucide-react";
import type { Metadata } from "next";
import { ClosingCall } from "@/components/marketing/closing-call";
import { PageIntro } from "@/components/marketing/page-intro";
import { PrivacyLab } from "@/components/marketing/privacy-lab";
import { SectionHeading } from "@/components/marketing/section-heading";
import { VisibilityTable } from "@/components/marketing/visibility-table";
import { AnimatedCard } from "@/components/motion/animated-card";

export const metadata: Metadata = {
  title: "Security and privacy",
  description: "What CONFPAY encrypts, what stays public, and who can read each piece.",
};

const commitments = [
  {
    icon: KeyRound,
    title: "Your keys stay yours",
    body: "CONFPAY never asks for a private key or recovery phrase. You sign in, authorise payments and open amounts with your own wallet.",
  },
  {
    icon: MonitorSmartphone,
    title: "Amounts are opened in your browser",
    body: "On-chain amounts are decrypted on the device of someone allowed to read them. The result is not sent to our server.",
  },
  {
    icon: PenLine,
    title: "The copilot drafts, a person signs",
    body: "It prepares a draft from your records and what you tell it. It cannot make up an amount, supply a wallet address, approve a run, sign or start a payment.",
  },
  {
    icon: SearchCheck,
    title: "Arrived means checked",
    body: "A confidential transfer without enough funds succeeds on-chain but moves nothing. CONFPAY has the payer's wallet open what really moved, and compares it, before it calls a payment paid.",
  },
];

const limits = [
  {
    title: "The salaries you enter are in our database",
    body: "Preparing payroll needs the figures. They are kept off the blockchain and closed to other organisations and colleagues, but whoever operates CONFPAY's database could read them.",
  },
  {
    title: "Timing can say a lot",
    body: "If you deposit exactly one month's payroll the day before you pay it, the deposit gives away the total. Fund early, and in round amounts.",
  },
  {
    title: "Privacy rests on the Zama Protocol",
    body: "Encryption, access rules and decryption depend on its contracts, its key holders and its relayer working as documented.",
  },
  {
    title: "The test token has an owner",
    body: "Zama runs it. As its owner, Zama can replace the token's code, block an address or let someone read every amount in it. We check that nobody has been given that view.",
  },
  {
    title: "Testnet, and not audited",
    body: "This is a demonstration. Do not use it to pay real salaries.",
  },
];

export default function SecurityPage() {
  return (
    <>
      <PageIntro title="What stays private, and what does not">
        The Zama Protocol lets a contract add and subtract encrypted numbers without decrypting
        them. That hides amounts. It does not hide that a payment took place.
      </PageIntro>

      <section className="container-page pb-section" aria-label="Try it with an amount">
        <PrivacyLab />
      </section>

      <section className="border-y bg-subtle">
        <div className="container-page py-section">
          <SectionHeading lead="Who can read what," title="line by line" className="mb-12" />
          <VisibilityTable />
        </div>
      </section>

      <section className="container-page py-section">
        <SectionHeading lead="How CONFPAY is built" title="to protect pay" />
        <dl className="mt-12 grid gap-4 md:grid-cols-2">
          {commitments.map(({ title, body, icon: Icon }, index) => (
            <AnimatedCard key={title} index={index % 2} className="p-6 sm:p-8">
              <dt>
                <span className="flex size-11 items-center justify-center rounded-md bg-accent-soft text-accent-text">
                  <Icon aria-hidden className="size-5" />
                </span>
                <span className="mt-6 block font-display text-heading font-semibold">{title}</span>
              </dt>
              <dd className="mt-2 max-w-prose text-muted-foreground">{body}</dd>
            </AnimatedCard>
          ))}
        </dl>
      </section>

      <section
        data-theme="dark"
        className="relative isolate overflow-hidden bg-background text-foreground"
      >
        <span
          aria-hidden
          className="absolute inset-0 -z-1 bg-[radial-gradient(46rem_22rem_at_8%_0%,var(--glow),transparent)]"
        />
        <div className="container-page grid gap-x-20 gap-y-10 py-section lg:grid-cols-12">
          <h2 className="text-title lg:col-span-5">What to know before you rely on it</h2>
          <dl className="divide-y border-y lg:col-span-7">
            {limits.map(({ title, body }) => (
              <div key={title} className="py-6">
                <dt className="font-semibold">{title}</dt>
                <dd className="mt-1.5 max-w-prose text-muted-foreground">{body}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <ClosingCall title="Look around for yourself">
        Create an organisation on testnet. A wallet is all you need: no email and no password.
      </ClosingCall>
    </>
  );
}
