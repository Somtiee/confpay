import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { FocusedLayout } from "@/components/focused-layout";
import { Button } from "@/components/ui/button";
import { signOut } from "@/features/auth/actions";
import { OrganisationForm } from "@/features/auth/organisation-form";
import { defaultWorkspace } from "@/server/auth/access";
import { requireSession } from "@/server/auth/session";

export const metadata: Metadata = { title: "Your organisation" };

/** Sends people to the workspace their role gives them, or lets them create an organisation. */
export default async function WorkspacePage() {
  const session = await requireSession();
  const workspace = defaultWorkspace(session.memberships);
  if (workspace) redirect(`/${workspace}`);

  return (
    <FocusedLayout>
      <h1 className="text-title">Name your organisation</h1>
      <p className="mt-3 text-muted-foreground">
        You will be its owner. If you are here to be paid, do not create one: use the link in your
        employer&rsquo;s invitation.
      </p>
      <div className="mt-8">
        <OrganisationForm />
      </div>
      <form
        action={signOut}
        className="mt-8 flex flex-wrap items-center gap-x-1 text-sm text-muted-foreground"
      >
        Signed in as {session.email}.
        <Button variant="ghost" size="sm">
          Sign out
        </Button>
      </form>
    </FocusedLayout>
  );
}
