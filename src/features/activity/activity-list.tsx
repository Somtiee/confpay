import { formatDateTime } from "@/lib/format-date";
import { describe, type Entry } from "./activity";

export function ActivityList({ entries }: { entries: readonly Entry[] }) {
  return (
    <ul className="divide-y">
      {entries.map((entry) => (
        <li
          key={entry.id}
          className="flex flex-col gap-x-6 gap-y-1 px-5 py-3.5 text-sm sm:flex-row sm:justify-between"
        >
          <span className="min-w-0 break-words">{describe(entry)}</span>
          <time dateTime={entry.created_at} className="shrink-0 text-muted-foreground">
            {formatDateTime(entry.created_at)}
          </time>
        </li>
      ))}
    </ul>
  );
}
