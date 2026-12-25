import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthUnavailable } from "@/features/auth/auth-unavailable";
import { RegisterForm } from "@/features/auth/register-form";
import { supabaseConfig } from "@/env/client";
import { getSession } from "@/server/auth/session";

export const metadata: Metadata = { title: "Register your organisation" };

export default async function RegisterPage() {
  if (await getSession()) redirect("/workspace");

  return (
    <>
      <h1 className="text-title">Register your organisation</h1>
      <p className="mt-3 text-muted-foreground">
        First your own account, then the organisation&rsquo;s name. Testnet only, and free.
      </p>
      <div className="mt-8">{supabaseConfig ? <RegisterForm /> : <AuthUnavailable />}</div>
      <div className="mt-8 space-y-2 text-sm text-muted-foreground">
        <p>
          Already registered?{" "}
          <Link href="/sign-in" className="text-foreground underline underline-offset-4">
            Sign in
          </Link>
        </p>
        <p>Joining your employer? Use the link in your invitation instead.</p>
      </div>
    </>
  );
}
