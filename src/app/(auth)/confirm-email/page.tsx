import type { Metadata } from "next";
import Link from "next/link";
import { supabaseConfig } from "@/env/client";
import { AuthUnavailable } from "@/features/auth/auth-unavailable";
import { EmailRequestForm } from "@/features/auth/email-request-form";

export const metadata: Metadata = { title: "Confirm your email" };

export default function ConfirmEmailPage() {
  return (
    <>
      <h1 className="text-title">Confirm your email</h1>
      <p className="mt-3 text-muted-foreground">We will send the confirmation link again.</p>
      <div className="mt-8">
        {supabaseConfig ? <EmailRequestForm purpose="confirm" /> : <AuthUnavailable />}
      </div>
      <p className="mt-8 text-sm text-muted-foreground">
        <Link href="/sign-in" className="text-foreground underline underline-offset-4">
          Back to sign in
        </Link>
      </p>
    </>
  );
}
