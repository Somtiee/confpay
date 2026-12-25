import { Button } from "@/components/ui/button";
import { signOut } from "@/features/auth/actions";

export function SignedInAs({ email }: { email: string }) {
  return (
    <form
      action={signOut}
      className="mt-8 flex flex-wrap items-center gap-x-1 text-sm text-muted-foreground"
    >
      Signed in as {email}.
      <Button variant="ghost" size="sm">
        Sign out
      </Button>
    </form>
  );
}
