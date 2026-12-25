import type { Metadata } from "next";
import Link from "next/link";
import { supabaseConfig } from "@/env/client";
import { AuthUnavailable } from "@/features/auth/auth-unavailable";
import { EmailRequestForm } from "@/features/auth/email-request-form";

export const metadata: Metadata = { title: "Choose a new password" };

export default function ForgotPasswordPage() {
  return (
    <>
      <h1 className="text-title">Choose a new password</h1>
      <p className="mt-3 text-muted-foreground">
        We will email you a link. It works once and expires in an hour.
      </p>
      <div className="mt-8">
        {supabaseConfig ? <EmailRequestForm purpose="reset" /> : <AuthUnavailable />}
      </div>
      <p className="mt-8 text-sm text-muted-foreground">
        <Link href="/sign-in" className="text-foreground underline underline-offset-4">
          Back to sign in
        </Link>
      </p>
    </>
  );
}
