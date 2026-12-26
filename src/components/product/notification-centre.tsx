import { CheckCheck, ChevronRight, type LucideIcon } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { EmptyState } from "@/components/ui/empty-state";
import { cn } from "@/lib/utils";

export type Notification = {
  id: string;
  icon: LucideIcon;
  title: string;
  body: string;
  time?: string;
  /** Where to deal with it. */
  href?: Route;
};

/** What needs someone, then what has happened. Never colour alone: the two have headings. */
export function NotificationCentre({
  todo,
  news,
  quiet,
}: {
  todo: readonly Notification[];
  news: readonly Notification[];
  /** Said when there is nothing in either. */
  quiet: string;
}) {
  if (todo.length + news.length === 0) {
    return (
      <EmptyState icon={CheckCheck} title="You are up to date">
        <p>{quiet}</p>
      </EmptyState>
    );
  }
  return (
    <div className="divide-y">
      <Group title="Needs you" entries={todo} urgent />
      <Group title="Recent" entries={news} />
    </div>
  );
}

function Group({
  title,
  entries,
  urgent = false,
}: {
  title: string;
  entries: readonly Notification[];
  urgent?: boolean;
}) {
  if (entries.length === 0) return null;
  return (
    <section className="py-2">
      <h2 className="flex items-center gap-2 px-5 pt-3 pb-1 font-sans text-xs font-semibold text-muted-foreground">
        {title}
        <span className="tabular-nums">{entries.length}</span>
      </h2>
      <ul>
        {entries.map(({ id, icon: Icon, title: heading, body, time, href }, index) => {
          const content = (
            <>
              <span
                className={cn(
                  "flex size-9 shrink-0 items-center justify-center rounded-sm bg-muted",
                  urgent && "bg-accent-soft text-accent-text",
                )}
              >
                <Icon aria-hidden className="size-4" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-medium break-words">{heading}</span>
                <span className="block text-muted-foreground">{body}</span>
              </span>
              {time ? (
                <span className="shrink-0 pt-0.5 text-xs text-muted-foreground">{time}</span>
              ) : null}
              {href ? (
                <ChevronRight
                  aria-hidden
                  className="mt-2 size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5"
                />
              ) : null}
            </>
          );
          const styles = "flex items-start gap-3.5 px-5 py-3 text-sm";
          return (
            <li
              key={id}
              className="animate-enter"
              style={{ animationDelay: `${Math.min(index, 8) * 45}ms` }}
            >
              {href ? (
                <Link
                  href={href}
                  className={cn(styles, "group transition-colors hover:bg-muted/60")}
                >
                  {content}
                </Link>
              ) : (
                <div className={styles}>{content}</div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
