import { Eye, LockKeyhole } from "lucide-react";
import { cn } from "@/lib/utils";

const FACTS = [
  { label: "Balance", hidden: true },
  { label: "Payment amount", hidden: true },
  { label: "Sender address", hidden: false },
  { label: "Recipient address", hidden: false },
  { label: "Time, token and fees", hidden: false },
] as const;

/** What a confidential payment hides and what it does not. Shown wherever money is moved. */
export function PrivacyFacts({ className }: { className?: string }) {
  return (
    <ul aria-label="What is private" className={cn("flex flex-wrap gap-2", className)}>
      {FACTS.map(({ label, hidden }) => (
        <li
          key={label}
          className={cn(
            "inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-xs",
            hidden ? "border-transparent bg-accent-soft text-accent-text" : "text-muted-foreground",
          )}
        >
          {hidden ? (
            <LockKeyhole aria-hidden className="size-3" />
          ) : (
            <Eye aria-hidden className="size-3" />
          )}
          {label} {hidden ? "encrypted" : "public"}
        </li>
      ))}
    </ul>
  );
}
