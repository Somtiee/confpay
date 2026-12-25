import type { Metadata } from "next";
import { Alert } from "@/components/ui/alert";

export const metadata: Metadata = {
  title: "Accept your invitation",
  // The address holds a one-time token, so it must not be indexed or sent on as a referrer.
  robots: { index: false },
  referrer: "no-referrer",
};

const steps = [
  {
    title: "Create your account",
    body: "With the email address your employer invited.",
  },
  {
    title: "Add your wallet",
    body: "It receives your pay. You approve the connection yourself, and nobody asks for your recovery phrase.",
  },
  {
    title: "Get paid privately",
    body: "Your amounts open in your browser, for you.",
  },
];

export default function InvitePage() {
  return (
    <>
      <h1 className="text-title">Accept your invitation</h1>
      <p className="mt-3 text-muted-foreground">
        Your employer wants to pay you privately with CONFPAY.
      </p>
      <Alert className="mt-6">
        Invitations cannot be accepted yet. Keep your link and ask your employer when to try again.
      </Alert>
      <h2 className="mt-10 text-heading">What will happen</h2>
      <ol className="mt-5 space-y-5">
        {steps.map(({ title, body }, index) => (
          <li key={title} className="flex gap-4">
            <span
              aria-hidden
              className="flex size-8 shrink-0 items-center justify-center rounded-full border text-sm font-medium"
            >
              {index + 1}
            </span>
            <div className="pt-1">
              <p className="font-medium">{title}</p>
              <p className="text-sm text-muted-foreground">{body}</p>
            </div>
          </li>
        ))}
      </ol>
    </>
  );
}
