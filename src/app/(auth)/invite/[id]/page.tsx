import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { ROLE_DETAILS } from "@/features/access/roles";
import { signOutTo } from "@/features/auth/actions";
import { SignInSection } from "@/features/auth/sign-in-section";
import { AcceptInvitation } from "@/features/invitations/accept-button";
import { previewInvitation } from "@/features/invitations/preview";
import { getOwnWallets } from "@/features/wallets/queries";
import { sameAddress } from "@/lib/address";
import { getSession } from "@/server/auth/session";

export const metadata: Metadata = {
  title: "Your invitation",
  robots: { index: false },
};

const PROBLEMS = {
  expired: {
    title: "This invitation has expired",
    body: "Invitations last 7 days. Ask whoever invited you for a new one.",
  },
  used: {
    title: "This invitation has been used",
    body: "Each one works once. If you accepted it, sign in to continue.",
  },
  invalid: {
    title: "This invitation is not valid",
    body: "It may have been cancelled or replaced, or part of the address is missing. Ask for a new one.",
  },
};

export default async function InvitePage({ params }: PageProps<"/invite/[id]">) {
  const { id } = await params;
  const [invitation, session] = await Promise.all([previewInvitation(id), getSession()]);

  if (invitation.status !== "open") {
    const { title, body } = PROBLEMS[invitation.status];
    return (
      <>
        <h1 className="text-title">{title}</h1>
        <p className="mt-3 text-muted-foreground">{body}</p>
        <Button variant="accent" className="mt-8" asChild>
          <Link href="/app">{session ? "Continue to CONFPAY" : "Go to sign in"}</Link>
        </Button>
      </>
    );
  }

  const { organisationName, role, wallet } = invitation;
  const { label, summary } = ROLE_DETAILS[role];
  const wallets = session ? await getOwnWallets(session.userId) : [];
  const here = `/invite/${id}`;

  return (
    <>
      <h1 className="text-title break-words">Join {organisationName}</h1>
      <p className="mt-3 text-muted-foreground">You have been invited to CONFPAY.</p>
      <dl className="mt-8 divide-y rounded-lg border bg-surface text-sm">
        <div className="px-4 py-3">
          <dt className="text-muted-foreground">Your role</dt>
          <dd className="mt-0.5 font-medium">{label}</dd>
          <dd className="text-muted-foreground">{summary}</dd>
        </div>
        <div className="px-4 py-3">
          <dt className="text-muted-foreground">Invited wallet</dt>
          <dd className="mt-0.5 font-mono text-xs break-all">{wallet}</dd>
        </div>
      </dl>
      <div className="mt-8">
        {!session ? (
          <>
            <p className="mb-4 text-sm">Connect the invited wallet to accept.</p>
            <SignInSection next={here} label="Sign in to accept" />
          </>
        ) : wallets.some(({ address }) => sameAddress(address, wallet)) ? (
          <div className="space-y-3">
            <AcceptInvitation id={id} label={`Join ${organisationName}`} />
            <Button variant="ghost" className="w-full" asChild>
              <Link href="/app">Not now</Link>
            </Button>
          </div>
        ) : (
          <div className="space-y-4">
            <p className="text-sm">
              You are signed in with{" "}
              <span className="font-mono text-xs break-all">{session.wallet}</span>. Only the
              invited wallet can accept this.
            </p>
            <form action={signOutTo.bind(null, here)}>
              <Button type="submit" variant="accent" className="w-full">
                Sign in with the invited wallet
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
