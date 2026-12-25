import type { Metadata } from "next";
import { ClosingCall } from "@/components/marketing/closing-call";
import { CopilotDemo } from "@/components/marketing/copilot-demo";
import { PageIntro } from "@/components/marketing/page-intro";
import { PayRunDemo } from "@/components/marketing/pay-run-demo";
import { PayslipDemo } from "@/components/marketing/payslip-demo";
import { ShieldPreview } from "@/components/marketing/shield-preview";
import { Story } from "@/components/marketing/story";
import { TransactionDemo } from "@/components/marketing/transaction-demo";

export const metadata: Metadata = {
  title: "How it works",
  description: "A confidential pay run in five steps, from funding to payslip.",
};

const steps = [
  {
    title: "1. Fund",
    body: "The organisation converts a stablecoin into its confidential form. This deposit is public. What is paid out of it is not.",
    preview: <ShieldPreview />,
  },
  {
    title: "2. Prepare",
    body: "Choose people and amounts yourself, let a schedule do it, or describe the payout to the copilot. All three end in the same draft.",
    preview: <CopilotDemo />,
  },
  {
    title: "3. Approve",
    body: "Someone with the right role checks the draft and approves it. The copilot cannot, and it never holds a key.",
    preview: <PayRunDemo />,
  },
  {
    title: "4. Pay",
    body: "Amounts are encrypted in the approver's browser before the wallet signs. The contract moves encrypted balances without learning them.",
    preview: <TransactionDemo />,
  },
  {
    title: "5. Read your pay",
    body: "The recipient signs a request with their wallet, and the amount is decrypted in their browser.",
    preview: <PayslipDemo />,
  },
];

export default function HowItWorksPage() {
  return (
    <>
      <PageIntro title="A pay run, from funding to payslip">
        Five steps, each shown with the interface being built for it. Pay runs are not open yet.
      </PageIntro>
      <div className="container-page space-y-section">
        {steps.map(({ title, body, preview }) => (
          <Story key={title} title={title} preview={preview} className="border-t pt-10 lg:pt-12">
            <p>{body}</p>
          </Story>
        ))}
      </div>
      <ClosingCall title="Start with an organisation">
        Create one now. You will need a browser wallet later, when pay runs open.
      </ClosingCall>
    </>
  );
}
