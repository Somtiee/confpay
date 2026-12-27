import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ConfirmEmailButton } from "@/features/contact-email/confirm-button";

export const metadata: Metadata = {
  title: "Confirm your email",
  robots: { index: false },
  // The address holds a one-time token.
  referrer: "no-referrer",
};

/** Where the link in a confirmation email lands. See supabase/templates. */
export default async function ConfirmPage({ searchParams }: PageProps<"/auth/confirm">) {
  const { token_hash: fromSupabase, check } = await searchParams;
  const token = check ?? fromSupabase;
  if (typeof token !== "string") redirect("/app");
  return (
    <>
      <h1 className="text-title">Confirm your email</h1>
      <p className="mt-3 mb-8 text-muted-foreground">
        One press and your address is on your profile. You keep signing in with your wallet.
      </p>
      <ConfirmEmailButton token={token} own={check !== undefined} />
    </>
  );
}
