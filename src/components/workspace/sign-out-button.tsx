import { LogOut } from "lucide-react";
import { signOut } from "@/features/auth/actions";
import { SignOutForm } from "@/features/auth/sign-out-form";
import { type Session, sessionLabel } from "@/server/auth/session";

export function SignOutButton({ session }: { session: Session }) {
  return (
    <SignOutForm action={signOut} className="px-1">
      <p className="truncate text-sm font-medium">{sessionLabel(session)}</p>
      <button className="-mx-2 mt-1 flex h-10 items-center gap-2 rounded-sm px-2 text-sm text-muted-foreground transition-colors hover:text-foreground">
        <LogOut aria-hidden className="size-4" />
        Sign out
      </button>
    </SignOutForm>
  );
}
