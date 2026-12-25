import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Button } from "@/components/ui/button";
import { supabaseConfig } from "@/env/client";
import { AuthUnavailable } from "@/features/auth/auth-unavailable";
import { GoogleButton } from "@/features/auth/google-button";
import { RegisterForm } from "@/features/auth/register-form";
import { dismissInvitation } from "@/features/invitations/actions";
import { readPendingInvitation } from "@/features/invitations/cookie";
import { previewInvitation } from "@/features/invitations/preview";
import { googleEnabled } from "@/server/auth/providers";
import { getSession } from "@/server/auth/session";

export const metadata: Metadata = { title: "Create your account" };

export default async function RegisterPage() {
  if (await getSession()) redirect("/app");
  const token = await readPendingInvitation();
  const preview = token ? await previewInvitation(token) : null;
  const invitation = preview?.status === "open" ? preview : null;

  return (
    <>
      <h1 className="text-title">Create your account</h1>
      <p className="mt-3 text-muted-foreground">
        {invitation
          ? `Then you can join ${invitation.organisationName}.`
          : "Setting up your organisation comes next. Testnet only, and free."}
      </p>
      <div className="mt-8">
        {supabaseConfig ? (
          <>
            {(await googleEnabled()) ? <GoogleButton /> : null}
            <RegisterForm email={invitation?.email} />
          </>
        ) : (
          <AuthUnavailable />
        )}
      </div>
      <div className="mt-8 space-y-2 text-sm text-muted-foreground">
        <p>
          Already have an account?{" "}
          <Link href="/sign-in" className="text-foreground underline underline-offset-4">
            Sign in
          </Link>
        </p>
        {invitation ? (
          <form action={dismissInvitation}>
            <Button variant="ghost" size="sm" className="-ml-3.5">
              I am not here for this invitation
            </Button>
          </form>
        ) : (
          <p>Joining your employer? Open the link in your invitation first.</p>
        )}
      </div>
    </>
  );
}
