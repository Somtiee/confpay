import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Alert } from "@/components/ui/alert";
import { supabaseConfig } from "@/env/client";
import { SignInForm } from "@/features/auth/sign-in-form";
import { getSession } from "@/server/auth/session";

export const metadata: Metadata = { title: "Sign in" };

export default async function SignInPage() {
  if (await getSession()) redirect("/workspace");

  return (
    <>
      <h1 className="text-2xl">Sign in to CONFPAY</h1>
      <div className="mt-6">
        {supabaseConfig ? (
          <SignInForm />
        ) : (
          <Alert>
            Sign-in is not set up on this deployment. Add the Supabase settings from .env.example
            and restart.
          </Alert>
        )}
      </div>
      <p className="mt-6 text-sm text-muted-foreground">
        New here?{" "}
        <Link href="/register" className="text-foreground underline underline-offset-4">
          Register your organisation
        </Link>
      </p>
    </>
  );
}
