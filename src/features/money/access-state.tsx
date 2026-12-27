import { CircleSlash2, LoaderCircle, LockKeyhole, LockKeyholeOpen, PenLine } from "lucide-react";
import { cn } from "@/lib/utils";

/** The five things an encrypted figure can be, from the moment it is on the screen. */
export type Access = "encrypted" | "asking" | "decrypting" | "available" | "unavailable";

const STATES = {
  encrypted: { icon: LockKeyhole, words: "encrypted." },
  asking: { icon: PenLine, words: "Requesting authorized access." },
  decrypting: { icon: LoaderCircle, words: "Decrypting." },
  available: { icon: LockKeyholeOpen, words: "available." },
  unavailable: { icon: CircleSlash2, words: "Access unavailable." },
} as const;

/** Says in words where a figure stands. Read out as it changes. */
export function AccessState({ state, subject }: { state: Access; subject: "Balance" | "Amount" }) {
  const { icon: Icon, words } = STATES[state];
  return (
    <p
      role="status"
      className={cn(
        "flex items-center gap-2 text-sm text-muted-foreground",
        state === "available" && "text-success",
        state === "unavailable" && "text-danger",
      )}
    >
      <Icon
        aria-hidden
        className={cn("size-4 shrink-0", state === "decrypting" && "motion-safe:animate-spin")}
      />
      {state === "encrypted" || state === "available" ? `${subject} ${words}` : words}
    </p>
  );
}
