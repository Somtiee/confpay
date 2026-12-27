import Link from "next/link";
import { Accordion } from "@/components/ui/accordion";

const QUESTIONS = [
  {
    question: "Can anyone on the blockchain see what I earn?",
    answer:
      "Not the amount: it is encrypted. They can see that your wallet was paid, by which wallet, when and in which token. If people know a wallet is yours, they know you were paid, but not how much.",
  },
  {
    question: "Who can read a salary?",
    answer: (
      <>
        On the blockchain, the payer and the person paid. In CONFPAY, your organisation&apos;s
        payroll team also sees the figures it enters to prepare payroll, and those are stored in
        CONFPAY&apos;s database.{" "}
        <Link href="/security" className="text-foreground underline underline-offset-4">
          See who can read what
        </Link>
        .
      </>
    ),
  },
  {
    question: "Can the AI copilot pay someone by itself?",
    answer:
      "No. It writes drafts and points things out. It cannot approve a run, sign a transaction, add a wallet address or hold a key. A person does each of those.",
  },
  {
    question: "Do I need an email address or a password?",
    answer:
      "No. Your wallet is your account, for employers and employees alike. You sign a message that costs nothing and moves nothing. An email address is optional.",
  },
  {
    question: "What works today?",
    answer:
      "You can sign in, set up an organisation, invite people, let schedules prepare your pay runs, and pay them with encrypted test money. Each person is paid in their own transaction. The copilot checks your records and drafts pay runs; to ask it in your own words, an owner turns on an AI model first. The payments shown on these public pages are simulations.",
  },
  {
    question: "Can I pay real salaries with it?",
    answer:
      "No. CONFPAY runs on BNB Smart Chain testnet, where tokens have no value, and it has not been audited.",
  },
];

export function Faq() {
  return <Accordion items={QUESTIONS} />;
}
