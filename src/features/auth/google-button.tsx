import { Button } from "@/components/ui/button";
import { signInWithGoogle } from "./actions";

export function GoogleButton() {
  return (
    <>
      <form action={signInWithGoogle}>
        <Button variant="outline" className="w-full">
          Continue with Google
        </Button>
      </form>
      <div className="my-6 flex items-center gap-4 text-sm text-muted-foreground">
        <span aria-hidden className="h-px flex-1 bg-border" />
        or
        <span aria-hidden className="h-px flex-1 bg-border" />
      </div>
    </>
  );
}
