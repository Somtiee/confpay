import { Construction } from "lucide-react";
import type { ReactNode } from "react";

/** Says, at the top of an unfinished area, what works in it and what does not. */
export function DevelopmentNotice({ children }: { children: ReactNode }) {
  return (
    <div className="mb-6 flex gap-3.5 rounded-md border border-accent/30 bg-accent-soft px-4 py-3.5 text-sm">
      <Construction aria-hidden className="mt-0.5 size-4 shrink-0 text-accent-text" />
      <p>
        <span className="font-semibold">In development. </span>
        {children}
      </p>
    </div>
  );
}
