import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Accept your invitation",
  // The address holds a one-time token, so it must not be indexed or sent on as a referrer.
  robots: { index: false },
  referrer: "no-referrer",
};

export default function InvitePage() {
  return (
    <>
      <h1 className="text-2xl">Accept your invitation</h1>
      <p className="mt-4 text-muted-foreground">
        Invitations cannot be accepted yet. Keep your link and ask your employer when to try again.
      </p>
    </>
  );
}
