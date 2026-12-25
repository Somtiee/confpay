import { LogOut } from "lucide-react";
import { signOut } from "@/features/auth/actions";
import type { Session } from "@/server/auth/session";

export function SignOutButton({ session }: { session: Session }) {
  return (
    <form action={signOut} className="px-3">
      <p className="truncate text-sm font-medium">{session.profile.fullName || session.email}</p>
      <button className="-mx-2 mt-1 flex h-10 items-center gap-2 rounded-sm px-2 text-sm text-muted-foreground transition-colors hover:text-foreground">
        <LogOut aria-hidden className="size-4" />
        Sign out
      </button>
    </form>
  );
}
