import type { Metadata } from "next";
import Link from "next/link";
import { ActionButton } from "@/components/action-button";
import { StepHeading } from "@/components/step-heading";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ProgressBar } from "@/components/ui/progress-bar";
import { OwnEmail } from "@/features/contact-email/own-email";
import { getEmailReach } from "@/features/preferences/queries";
import { completeWelcome } from "@/features/profile/actions";
import { requireSession } from "@/server/auth/session";

export const metadata: Metadata = { title: "Your email" };

export default async function WelcomeEmailPage({ searchParams }: PageProps<"/welcome/email">) {
  const { email } = await requireSession();
  const [{ email: outcome }, { ways }] = await Promise.all([searchParams, getEmailReach()]);
  return (
    <>
      <ProgressBar label="Step 3 of 3" value={3} max={3} className="mb-8" />
      <StepHeading title={email ? "Your email is set up" : "Want notices by email too?"}>
        {email
          ? "Emails never show an amount, and you keep signing in with your wallet."
          : "Optional. Paydays and payslips are always in your portal. Emails never show an amount, and you keep signing in with your wallet."}
      </StepHeading>
      <Card className="p-5">
        <OwnEmail
          email={email}
          ways={ways}
          place="welcome"
          outcome={typeof outcome === "string" ? outcome : undefined}
        />
      </Card>
      <div className="mt-8 flex gap-3">
        <ActionButton
          variant={email ? "accent" : "primary"}
          action={completeWelcome}
          pendingLabel="Opening…"
        >
          {email ? "Go to my portal" : "Skip for now"}
        </ActionButton>
        <Button variant="ghost" asChild>
          <Link href="/welcome/wallet">Back</Link>
        </Button>
      </div>
    </>
  );
}
