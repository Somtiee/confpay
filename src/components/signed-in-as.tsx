import { Button } from "@/components/ui/button";
import { signOut } from "@/features/auth/actions";
import { shortAddress } from "@/lib/address";
import type { Session } from "@/server/auth/session";

export function SignedInAs({ session }: { session: Session }) {
  return (
    <form
      action={signOut}
      className="mt-8 flex flex-wrap items-center gap-x-1 text-sm text-muted-foreground"
    >
      Signed in with <span className="font-mono">{shortAddress(session.wallet)}</span>
      <Button type="submit" variant="ghost" size="sm">
        Sign out
      </Button>
    </form>
  );
}
