import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { ResetPasswordForm } from "@/features/auth/password-forms";
import { hasFreshProof } from "@/server/auth/proof";
import { createSupabaseClient } from "@/server/supabase/client";

export const metadata: Metadata = { title: "Choose a new password" };

export default async function ResetPasswordPage() {
  const supabase = await createSupabaseClient();
  const claims = supabase ? (await supabase.auth.getClaims()).data?.claims : undefined;

  if (!claims || !hasFreshProof(claims)) {
    return (
      <>
        <h1 className="text-title">This link has expired</h1>
        <p className="mt-3 text-muted-foreground">
          Links to choose a new password work once, for a short time.
        </p>
        <Button variant="accent" className="mt-8" asChild>
          <Link href="/forgot-password">Send a new link</Link>
        </Button>
      </>
    );
  }
  return (
    <>
      <h1 className="text-title">Choose a new password</h1>
      <p className="mt-3 text-muted-foreground">
        For {String(claims.email)}. Your other devices will be signed out.
      </p>
      <div className="mt-8">
        <ResetPasswordForm />
      </div>
    </>
  );
}
