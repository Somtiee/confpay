import { Building2, MailOpen } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { FocusedLayout } from "@/components/focused-layout";
import { SignedInAs } from "@/components/signed-in-as";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { requireSession } from "@/server/auth/session";

export const metadata: Metadata = { title: "Get started" };

/** For an account with no organisation. An account alone says nothing about what someone does. */
export default async function StartPage() {
  const { email, memberships } = await requireSession();
  if (memberships.length > 0) redirect("/app");

  return (
    <FocusedLayout>
      <h1 className="text-title">How will you use CONFPAY?</h1>
      <Card className="mt-8 p-5">
        <Building2 aria-hidden className="size-5 text-muted-foreground" />
        <h2 className="mt-4 font-medium">I run payroll</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Set up an organisation. You become its owner and can invite your team.
        </p>
        <Button variant="accent" className="mt-5 w-full" asChild>
          <Link href="/onboarding/organisation">Set up an organisation</Link>
        </Button>
      </Card>
      <Card className="mt-4 p-5">
        <MailOpen aria-hidden className="size-5 text-muted-foreground" />
        <h2 className="mt-4 font-medium">I was invited</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Open the link you were sent in this browser. It must have been made for {email}. No link?
          Ask the organisation for one.
        </p>
      </Card>
      <SignedInAs email={email} />
    </FocusedLayout>
  );
}
