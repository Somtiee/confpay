import { Building2, MailOpen } from "lucide-react";
import type { Metadata, Route } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { FocusedLayout } from "@/components/focused-layout";
import { SignedInAs } from "@/components/signed-in-as";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ROLE_DETAILS } from "@/features/access/roles";
import { getMyInvitations } from "@/features/invitations/preview";
import { requireSession } from "@/server/auth/session";

export const metadata: Metadata = { title: "Get started" };

/** For an account with no organisation. A wallet alone says nothing about what someone does. */
export default async function StartPage() {
  const session = await requireSession();
  if (session.memberships.length > 0) redirect("/app");
  const invitations = await getMyInvitations();

  const invited = (
    <Card className="mt-4 p-5" key="invited">
      <MailOpen aria-hidden className="size-5 text-muted-foreground" />
      <h2 className="mt-4 font-medium">
        {invitations.length > 0 ? "You have been invited" : "I am being paid"}
      </h2>
      {invitations.length > 0 ? (
        <ul className="mt-3 space-y-3">
          {invitations.map(({ id, organisationName, role }) => (
            <li key={id}>
              <Button variant="accent" className="h-auto min-h-11 w-full py-2" asChild>
                <Link href={`/invite/${id}` as Route}>
                  <span className="min-w-0 break-words whitespace-normal">
                    {organisationName}, as {ROLE_DETAILS[role].label.toLowerCase()}
                  </span>
                </Link>
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <>
          <p className="mt-1 text-sm text-muted-foreground">
            Give your employer this wallet address. Once they invite it, the invitation appears
            here.
          </p>
          <p className="mt-3 rounded-md bg-muted px-4 py-3 font-mono text-xs break-all select-all">
            {session.wallet}
          </p>
        </>
      )}
    </Card>
  );
  const create = (
    <Card className="mt-4 p-5" key="create">
      <Building2 aria-hidden className="size-5 text-muted-foreground" />
      <h2 className="mt-4 font-medium">I run payroll</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Your wallet becomes the owner of a new organisation. You can invite your team next.
      </p>
      <Button
        variant={invitations.length > 0 ? "outline" : "accent"}
        className="mt-5 w-full"
        asChild
      >
        <Link href="/onboarding/organisation">Create organisation</Link>
      </Button>
    </Card>
  );

  return (
    <FocusedLayout>
      <h1 className="mb-4 text-title">How will you use CONFPAY?</h1>
      {invitations.length > 0 ? [invited, create] : [create, invited]}
      <SignedInAs session={session} />
    </FocusedLayout>
  );
}
