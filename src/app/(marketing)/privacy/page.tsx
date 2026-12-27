import type { Metadata } from "next";
import Link from "next/link";
import { PageIntro } from "@/components/marketing/page-intro";

export const metadata: Metadata = {
  title: "Privacy policy",
  description:
    "What CONFPAY keeps about you, what it does with it, and how it uses a Google account.",
};

const UPDATED = "27 December 2026";
const link = "text-foreground underline underline-offset-4";

/** What is true of the code. Change it together with docs/DATA_CLASSIFICATION.md. */
const SECTIONS = [
  {
    title: "Who this is about",
    body: [
      "CONFPAY is a demonstration of confidential payroll on a blockchain test network. This page covers the people who run payroll in it, the people who are paid with it, and the Google accounts that organisations connect.",
    ],
  },
  {
    title: "What we keep",
    body: [
      "Your wallet addresses, the name and country you enter, your organisations and roles, and what you did in CONFPAY.",
      "What your organisation enters about you, such as your job title, agreed pay, pay runs, payslips and documents. Agreed pay and documents are encrypted before they are stored.",
      "Your email address, only if you give one. You never need one.",
    ],
  },
  {
    title: "What we use it for",
    body: [
      "To run the payroll your organisation set up, to show you your own records, and to tell you what changed. We sell nothing, show no advertising and build no profiles.",
    ],
  },
  {
    title: "What everyone can see",
    body: [
      "Wallet addresses and transactions on the blockchain are public and cannot be deleted. Confidential payments hide the amounts, not that a payment took place.",
    ],
  },
];

const GOOGLE = [
  {
    title: "What we ask for",
    body: "An owner or administrator can connect a Gmail account so that their organisation can send from it. Google then asks them to let CONFPAY send email on their behalf (the gmail.send permission) and see the account's email address. We ask for nothing else to send.",
  },
  {
    title: "Confirming your own address",
    body: "Anyone can also use Google to confirm their own email address instead of typing a code. Then we ask Google only who you are, keep the address on your profile and nothing else, and get no access to your mailbox. You keep signing in with your wallet.",
  },
  {
    title: "What we do with it",
    body: "We send that organisation's own emails: invitations, notices about payroll, announcements and checks of an address. Each goes to one person. The account's address is shown to the owners and administrators of that organisation, so they know which one is connected.",
  },
  {
    title: "What we cannot do",
    body: "We cannot read, search, change or delete any email, and we cannot see contacts, files or a calendar.",
  },
  {
    title: "What we store, and how",
    body: "For an account that sends, its address and the keys Google gives us. The keys are encrypted on our server and never reach a browser. For each email we send we keep its kind, a partly hidden address, the time and whether Google accepted it, for up to 90 days. We do not keep a copy of the email. It stays in the account's Sent folder.",
  },
  {
    title: "Who we share it with",
    body: "Nobody. Google account data goes to no one else, to no AI service, and is not used for advertising or to train AI models. No person at CONFPAY reads it, unless you ask us to, the law requires it or security makes it necessary.",
  },
  {
    title: "How to end it",
    body: "Press Disconnect under Settings, Communication. We delete the keys and ask Google to end the access. You can also remove CONFPAY in your Google Account at any time, and sending stops.",
  },
];

export default function PrivacyPolicyPage() {
  return (
    <>
      <PageIntro title="Privacy policy">
        What CONFPAY keeps about you, what it does with it, and how it uses a Google account.
      </PageIntro>
      <section className="container-page pb-section">
        <div className="max-w-3xl divide-y border-y">
          {SECTIONS.map(({ title, body }) => (
            <section key={title} className="py-6">
              <h2 className="text-heading">{title}</h2>
              {body.map((text) => (
                <p key={text} className="mt-2 max-w-prose text-muted-foreground">
                  {text}
                </p>
              ))}
            </section>
          ))}
          <section id="google" className="scroll-mt-24 py-6">
            <h2 className="text-heading">Google accounts</h2>
            <dl className="mt-2">
              {GOOGLE.map(({ title, body }) => (
                <div key={title} className="py-3">
                  <dt className="font-medium">{title}</dt>
                  <dd className="mt-1 max-w-prose text-muted-foreground">{body}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-3 max-w-prose text-muted-foreground">
              CONFPAY&apos;s use and transfer of information received from Google APIs to any other
              app will adhere to the{" "}
              <a
                href="https://developers.google.com/terms/api-services-user-data-policy"
                className={link}
              >
                Google API Services User Data Policy
              </a>
              , including the Limited Use requirements.
            </p>
          </section>
          <section className="py-6">
            <h2 className="text-heading">Who works for us behind the scenes</h2>
            <p className="mt-2 max-w-prose text-muted-foreground">
              Vercel runs the site and Supabase the database. If your organisation switched the
              copilot&apos;s AI on, what someone types to it goes to an AI provider, without names,
              wallets, email addresses or amounts from your records.
            </p>
            <p className="mt-2 max-w-prose text-muted-foreground">
              When you use your wallet here, your browser itself contacts public servers of BNB
              Chain, of Zama, of Amazon, where Zama keeps its public keys, and of an Ethereum test
              network. They can see your internet address and which wallets and encrypted values are
              asked about. They do not see the amounts of payments and balances.
            </p>
          </section>
          <section className="py-6">
            <h2 className="text-heading">Your choices</h2>
            <p className="mt-2 max-w-prose text-muted-foreground">
              In your settings you can remove your email address and choose what you are told. For
              what your organisation keeps about you, ask your organisation. More about what is
              encrypted and what is not is under{" "}
              <Link href="/security" className={link}>
                Security and privacy
              </Link>
              .
            </p>
          </section>
        </div>
        <p className="mt-6 text-sm text-muted-foreground">Last changed on {UPDATED}</p>
      </section>
    </>
  );
}
