import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthUnavailable } from "@/features/auth/auth-unavailable";
import { SignInForm } from "@/features/auth/sign-in-form";
import { supabaseConfig } from "@/env/client";
import { getSession } from "@/server/auth/session";

export const metadata: Metadata = { title: "Sign in" };

export default async function SignInPage() {
  if (await getSession()) redirect("/workspace");

  return (
    <>
      <h1 className="text-title">Sign in</h1>
      <p className="mt-3 text-muted-foreground">To your organisation or your employee portal.</p>
      <div className="mt-8">{supabaseConfig ? <SignInForm /> : <AuthUnavailable />}</div>
      <p className="mt-8 text-sm text-muted-foreground">
        New here?{" "}
        <Link href="/register" className="text-foreground underline underline-offset-4">
          Register your organisation
        </Link>
      </p>
    </>
  );
}
