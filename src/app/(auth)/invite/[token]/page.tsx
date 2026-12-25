import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { ROLE_DETAILS } from "@/features/access/roles";
import { AcceptInvitation } from "@/features/invitations/accept-button";
import { continueInvitation, dismissInvitation } from "@/features/invitations/actions";
import { previewInvitation } from "@/features/invitations/preview";
import { getSession } from "@/server/auth/session";

export const metadata: Metadata = {
  title: "Your invitation",
  // The address holds a one-time token, so it must not be indexed or sent on as a referrer.
  robots: { index: false },
  referrer: "no-referrer",
};

const PROBLEMS = {
  expired: {
    title: "This invitation has expired",
    body: "Invitations last 7 days. Ask whoever invited you for a new link.",
  },
  used: {
    title: "This invitation has been used",
    body: "Each link works once. If you accepted it, sign in to continue.",
  },
  invalid: {
    title: "This invitation is not valid",
    body: "It may have been cancelled or replaced, or part of the address is missing. Ask for a new link.",
  },
};

export default async function InvitePage({ params }: PageProps<"/invite/[token]">) {
  const { token } = await params;
  const [invitation, session] = await Promise.all([previewInvitation(token), getSession()]);

  if (invitation.status !== "open") {
    const { title, body } = PROBLEMS[invitation.status];
    return (
      <>
        <h1 className="text-title">{title}</h1>
        <p className="mt-3 text-muted-foreground">{body}</p>
        <form action={dismissInvitation} className="mt-8">
          <Button variant="accent">{session ? "Continue to CONFPAY" : "Go to sign in"}</Button>
        </form>
      </>
    );
  }

  const { organisationName, role, email } = invitation;
  const { label, summary } = ROLE_DETAILS[role];
  return (
    <>
      <h1 className="text-title">Join {organisationName}</h1>
      <p className="mt-3 text-muted-foreground">You have been invited to CONFPAY.</p>
      <dl className="mt-8 divide-y rounded-lg border bg-surface text-sm">
        <div className="px-4 py-3">
          <dt className="text-muted-foreground">Your role</dt>
          <dd className="mt-0.5 font-medium">{label}</dd>
          <dd className="text-muted-foreground">{summary}</dd>
        </div>
        <div className="px-4 py-3">
          <dt className="text-muted-foreground">Invited address</dt>
          <dd className="mt-0.5 font-medium break-all">{email}</dd>
        </div>
      </dl>
      <div className="mt-8">
        {!session ? (
          <div className="space-y-3">
            <form action={continueInvitation.bind(null, token, "register")}>
              <Button variant="accent" className="w-full">
                Create your account
              </Button>
            </form>
            <form action={continueInvitation.bind(null, token, "sign-in")}>
              <Button variant="outline" className="w-full">
                I already have an account
              </Button>
            </form>
          </div>
        ) : session.email.toLowerCase() === email ? (
          <div className="space-y-3">
            <AcceptInvitation token={token} label={`Join ${organisationName}`} />
            <form action={dismissInvitation}>
              <Button variant="ghost" className="w-full">
                Not now
              </Button>
            </form>
          </div>
        ) : (
          <div className="space-y-4">
            <p className="text-sm">
              You are signed in as <span className="font-medium break-all">{session.email}</span>.
              Only the invited address can accept this.
            </p>
            <form action={continueInvitation.bind(null, token, "switch-account")}>
              <Button variant="accent" className="w-full">
                Use another account
              </Button>
            </form>
            <Button variant="ghost" className="w-full" asChild>
              <Link href="/app">Stay signed in</Link>
            </Button>
          </div>
        )}
      </div>
    </>
  );
}
