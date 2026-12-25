import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Alert } from "@/components/ui/alert";
import { supabaseConfig } from "@/env/client";
import { AuthUnavailable } from "@/features/auth/auth-unavailable";
import { GoogleButton } from "@/features/auth/google-button";
import { SignInForm } from "@/features/auth/sign-in-form";
import { readPendingInvitation } from "@/features/invitations/cookie";
import { previewInvitation } from "@/features/invitations/preview";
import { googleEnabled } from "@/server/auth/providers";
import { getSession } from "@/server/auth/session";

export const metadata: Metadata = { title: "Sign in" };

const NOTICES: Record<string, string> = {
  expired: "Your session has ended. Sign in to continue.",
  link: "That link could not sign you in. If you were confirming your address, try signing in. Otherwise ask for a new link.",
};

export default async function SignInPage({ searchParams }: PageProps<"/sign-in">) {
  const { next, notice } = await searchParams;
  if (await getSession()) redirect("/app");
  const token = await readPendingInvitation();
  const invitation = token ? await previewInvitation(token) : null;
  const message = typeof notice === "string" ? NOTICES[notice] : undefined;

  return (
    <>
      <h1 className="text-title">Sign in</h1>
      <p className="mt-3 text-muted-foreground">
        {invitation?.status === "open"
          ? `Then you can join ${invitation.organisationName}.`
          : "Employers and employees sign in here. You go where your role takes you."}
      </p>
      {message ? (
        <Alert role="status" className="mt-6">
          {message}
        </Alert>
      ) : null}
      <div className="mt-8">
        {supabaseConfig ? (
          <>
            {(await googleEnabled()) ? <GoogleButton /> : null}
            <SignInForm
              email={invitation?.status === "open" ? invitation.email : undefined}
              next={typeof next === "string" ? next : null}
            />
          </>
        ) : (
          <AuthUnavailable />
        )}
      </div>
      <div className="mt-8 space-y-2 text-sm text-muted-foreground">
        <p>
          New here?{" "}
          <Link href="/register" className="text-foreground underline underline-offset-4">
            Create an account
          </Link>
        </p>
        <p>
          Waiting for your confirmation email?{" "}
          <Link href="/confirm-email" className="text-foreground underline underline-offset-4">
            Send it again
          </Link>
        </p>
      </div>
    </>
  );
}
