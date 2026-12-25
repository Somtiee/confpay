import { ShieldCheck } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { signInConfigured } from "@/server/supabase/admin";
import { SignInPanel } from "./sign-in-panel";

/** Connecting and signing in, with what it does and does not do. Used wherever someone must sign in. */
export function SignInSection({ next, label }: { next?: string | null; label?: string }) {
  if (!signInConfigured) {
    return (
      <Alert>
        Sign-in is not set up on this deployment. Add the Supabase settings from .env.example,
        including the secret key, and deploy again.
      </Alert>
    );
  }
  return (
    <>
      <SignInPanel next={next} label={label} />
      <div className="mt-6 flex gap-3 border-t pt-6 text-sm text-muted-foreground">
        <ShieldCheck aria-hidden className="mt-0.5 size-4 shrink-0" />
        <p>
          You sign a message to show that the wallet is yours. It is free and moves no funds. We
          never ask for a private key or recovery phrase.
        </p>
      </div>
    </>
  );
}
