import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Alert } from "@/components/ui/alert";
import { SignInSection } from "@/features/auth/sign-in-section";
import { getSession } from "@/server/auth/session";

export const metadata: Metadata = {
  title: "Connect your wallet",
  description: "Your wallet is your CONFPAY account. No email or password.",
};

export default async function SignInPage({ searchParams }: PageProps<"/sign-in">) {
  const { next, notice } = await searchParams;
  if (await getSession()) redirect("/app");

  return (
    <>
      <h1 className="text-title">Connect your wallet</h1>
      <p className="mt-3 text-muted-foreground">
        Your wallet is your account, for employers and employees alike. New here? Signing in creates
        one.
      </p>
      {notice === "expired" ? (
        <Alert role="status" className="mt-6">
          Your session has ended. Sign in to continue.
        </Alert>
      ) : null}
      <div className="mt-8">
        <SignInSection next={typeof next === "string" ? next : null} />
      </div>
      <p className="mt-6 text-sm text-muted-foreground">
        CONFPAY runs on BNB Smart Chain testnet.{" "}
        <Link href="/terms" className="text-foreground underline underline-offset-4">
          Testnet terms
        </Link>
      </p>
    </>
  );
}
