import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { signOut } from "@/features/auth/actions";
import { defaultWorkspace } from "@/server/auth/access";
import { requireSession } from "@/server/auth/session";

export const metadata: Metadata = { title: "Your workspace" };

/** Sends people to the workspace their role gives them. */
export default async function WorkspacePage() {
  const session = await requireSession();
  const workspace = defaultWorkspace(session.memberships);
  if (workspace) redirect(`/${workspace}`);

  return (
    <div className="mx-auto flex min-h-dvh max-w-sm flex-col px-4 py-6">
      <Logo />
      <main className="flex flex-1 flex-col items-start justify-center gap-4 py-12">
        <h1 className="text-2xl">You are not in an organisation yet</h1>
        <p className="text-muted-foreground">
          You are signed in as {session.email}. If your employer uses CONFPAY, ask them to invite
          this address.
        </p>
        <form action={signOut}>
          <Button variant="outline">Sign out</Button>
        </form>
      </main>
    </div>
  );
}
