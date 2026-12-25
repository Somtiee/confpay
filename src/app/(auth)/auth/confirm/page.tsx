import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Button } from "@/components/ui/button";
import { confirmLink } from "@/features/auth/confirm-link";

export const metadata: Metadata = {
  title: "Confirm it is you",
  robots: { index: false },
  // The address holds a one-time token.
  referrer: "no-referrer",
};

/** Where the links in our emails land. See supabase/templates. */
export default async function ConfirmPage({ searchParams }: PageProps<"/auth/confirm">) {
  const { token_hash: token, type } = await searchParams;
  if (typeof token !== "string" || typeof type !== "string") redirect("/sign-in?notice=link");
  const recovering = type === "recovery";

  return (
    <>
      <h1 className="text-title">{recovering ? "Choose a new password" : "Confirm your email"}</h1>
      <p className="mt-3 text-muted-foreground">
        {recovering
          ? "Continue to set a new password. If you did not ask for this, close the page and nothing changes."
          : "One press and your address is confirmed."}
      </p>
      <form action={confirmLink} className="mt-8">
        <input type="hidden" name="token_hash" value={token} />
        <input type="hidden" name="type" value={type} />
        <Button variant="accent" className="w-full">
          {recovering ? "Continue" : "Confirm my email"}
        </Button>
      </form>
    </>
  );
}
