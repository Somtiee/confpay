import type { Metadata } from "next";
import { ClosingCall } from "@/components/marketing/closing-call";
import { PageIntro } from "@/components/marketing/page-intro";
import { VisibilityTable } from "@/components/marketing/visibility-table";
import { Reveal } from "@/components/motion/reveal";

export const metadata: Metadata = {
  title: "Security and privacy",
  description: "What CONFPAY encrypts, what stays public, and who can read each piece.",
};

const commitments = [
  {
    title: "Your keys stay yours",
    body: "CONFPAY never asks for a private key or recovery phrase. You sign in, authorise payments and open amounts with your own wallet.",
  },
  {
    title: "Amounts are opened in your browser",
    body: "On-chain amounts are decrypted on the device of someone allowed to read them. The result is not sent to our server.",
  },
  {
    title: "The copilot drafts, a person signs",
    body: "It can suggest people and amounts. It cannot supply a wallet address, approve a run, sign or start a payment.",
  },
  {
    title: "Arrived means checked",
    body: "A confidential transfer without enough funds succeeds on-chain but moves nothing. CONFPAY is designed to check the amount before it marks a payment as paid.",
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

      <section className="container-page pb-section" aria-label="Who can read what">
        <VisibilityTable />
      </section>

      <section className="border-y bg-subtle">
        <div className="container-page py-section">
          <h2 className="max-w-2xl text-title">How CONFPAY is built to protect pay</h2>
          <dl className="mt-12 grid gap-x-16 gap-y-10 md:grid-cols-2">
            {commitments.map(({ title, body }, index) => (
              <Reveal key={title} delay={(index % 2) * 0.08}>
                <dt className="font-display text-heading font-semibold">{title}</dt>
                <dd className="mt-2 max-w-prose text-muted-foreground">{body}</dd>
              </Reveal>
            ))}
          </dl>
        </div>
      </section>

      <section className="container-page pt-section">
        <div className="grid gap-x-16 gap-y-10 lg:grid-cols-12">
          <h2 className="text-title lg:col-span-5">What to know before you rely on it</h2>
          <dl className="divide-y border-y lg:col-span-7">
            {limits.map(({ title, body }) => (
              <div key={title} className="py-6">
                <dt className="font-medium">{title}</dt>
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
