import type { Metadata } from "next";
import { PageIntro } from "@/components/marketing/page-intro";
import { TERMS_VERSION } from "@/config/terms";

export const metadata: Metadata = {
  title: "Testnet terms",
  description: "What you agree to when you create an organisation on CONFPAY.",
};

const terms = [
  {
    title: "This is a demonstration",
    body: "CONFPAY runs on BNB Smart Chain testnet. It is not audited and not a payroll, payment or tax service. Do not use it to pay real people real money.",
  },
  {
    title: "Test tokens have no value",
    body: "Nothing you receive or send here can be exchanged for money, and nobody owes you anything because of a balance shown in CONFPAY.",
  },
  {
    title: "Your wallet is your account",
    body: "Whoever controls your wallet controls your account. CONFPAY never has your keys and cannot recover them. Add a second wallet if you cannot afford to lose access.",
  },
  {
    title: "Only enter what you may share",
    body: "Do not enter real salaries, documents or personal details of real people. The database is closed to other organisations, but whoever operates this deployment could read it.",
  },
  {
    title: "Some things are public for good",
    body: "Wallet addresses and transactions on the blockchain are visible to everyone and cannot be deleted. Confidential payments hide amounts, not that a payment took place.",
  },
  {
    title: "It may change or stop",
    body: "Features, data and the service itself can change or disappear at any time, without notice and without any warranty.",
  },
];

export default function TermsPage() {
  return (
    <>
      <PageIntro title="Testnet terms">
        What you agree to when you create an organisation on CONFPAY.
      </PageIntro>
      <section className="container-page pb-section">
        <dl className="max-w-3xl divide-y border-y">
          {terms.map(({ title, body }) => (
            <div key={title} className="py-6">
              <dt className="font-medium">{title}</dt>
              <dd className="mt-1.5 max-w-prose text-muted-foreground">{body}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-6 text-sm text-muted-foreground">Version {TERMS_VERSION}</p>
      </section>
    </>
  );
}
