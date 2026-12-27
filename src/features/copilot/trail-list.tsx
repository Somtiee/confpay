import { BadgeCheck, Sparkles } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { formatDateTime } from "@/lib/format-date";
import type { TrailEntry } from "@/server/copilot/store";

/** What the copilot did, newest first. Those who oversee the organisation see everyone's. */
export function TrailList({ entries, userId }: { entries: readonly TrailEntry[]; userId: string }) {
  if (entries.length === 0) {
    return (
      <p className="mt-2 text-muted-foreground">
        Everything it looks at and every draft you confirm is listed here.
      </p>
    );
  }
  return (
    <ul
      // Scrolls, so the keyboard has to be able to get in.
      tabIndex={0}
      aria-label="What the copilot did"
      className="mt-3 -mr-2 max-h-96 space-y-3.5 overflow-y-auto overscroll-contain rounded-md pr-2 outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      {entries.map(({ id, at, byModel, who, userId: whose, what, run }) => {
        const Icon = byModel ? Sparkles : BadgeCheck;
        return (
          <li key={id} className="flex gap-2.5">
            <Icon
              aria-label={byModel ? "Asked for by the AI" : "A check without AI"}
              className={`mt-0.5 size-3.5 shrink-0 ${byModel ? "text-accent-text" : "text-success"}`}
            />
            <span className="min-w-0">
              <span className="block">{what}</span>
              {run ? (
                <Link
                  href={`/app/employer/payroll/${run.id}` as Route}
                  className="block truncate font-medium underline decoration-input/60 underline-offset-4"
                >
                  {run.name}
                </Link>
              ) : null}
              <span className="block text-xs text-muted-foreground">
                {whose === userId ? "You" : who}, {formatDateTime(at)}
              </span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}
