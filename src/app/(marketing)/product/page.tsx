import type { Metadata } from "next";

export const metadata: Metadata = { title: "Product" };

const steps = [
  {
    title: "Shield funds",
    body: "The organisation converts a stablecoin into its confidential version. This deposit is public; everything paid out of it is not.",
  },
  {
    title: "Prepare the run",
    body: "Pick people and amounts yourself, let a schedule do it, or describe the payout to the copilot. All three end in the same draft.",
  },
  {
    title: "Approve",
    body: "Someone with the right role checks the draft. The copilot cannot approve, and it never holds a key.",
  },
  {
    title: "Pay",
    body: "Amounts are encrypted in the approver's browser before the wallet signs. The contract moves encrypted balances without learning them.",
  },
  {
    title: "Read your pay",
    body: "The recipient signs a request with their wallet, and the amount is decrypted for them alone.",
  },
];

export default function ProductPage() {
  return (
    <div className="max-w-3xl py-10 lg:py-16">
      <h1 className="text-4xl">How a confidential pay run works</h1>
      <ol className="mt-10 space-y-8">
        {steps.map(({ title, body }, index) => (
          <li key={title} className="grid grid-cols-[2rem_1fr] gap-4">
            <span aria-hidden className="font-mono leading-7 text-muted-foreground">
              {index + 1}
            </span>
            <div>
              <h2 className="text-lg">{title}</h2>
              <p className="mt-1 text-muted-foreground">{body}</p>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
