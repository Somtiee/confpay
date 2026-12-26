import { CheckCheck, ChevronRight, type LucideIcon } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { EmptyState } from "@/components/ui/empty-state";
import { UnreadLink } from "@/features/notifications/unread-link";
import { cn } from "@/lib/utils";

export type Notification = {
  id: string;
  icon: LucideIcon;
  title: string;
  body: string;
  time?: string;
  /** Where to deal with it. */
  href?: Route;
  /** Its number, while its reader has not seen it. */
  unread?: number;
};

/** What needs someone, then what they were told, then what happened around them. Never colour alone: each has a heading. */
export function NotificationCentre({
  todo,
  news,
  log = [],
  action,
  quiet,
}: {
  todo: readonly Notification[];
  news: readonly Notification[];
  /** What anyone did, for those who may read that. */
  log?: readonly Notification[];
  /** Beside the news, such as marking it as read. */
  action?: ReactNode;
  /** Said when there is nothing in any. */
  quiet: string;
}) {
  if (todo.length + news.length + log.length === 0) {
    return (
      <EmptyState icon={CheckCheck} title="You are up to date">
        <p>{quiet}</p>
      </EmptyState>
    );
  }
  return (
    <div className="divide-y">
      <Group title="Needs you" entries={todo} urgent />
      <Group title="For you" entries={news} action={action} />
      <Group title="In your organisation" entries={log} />
    </div>
  );
}

function Group({
  title,
  entries,
  urgent = false,
  action,
}: {
  title: string;
  entries: readonly Notification[];
  urgent?: boolean;
  action?: ReactNode;
}) {
  if (entries.length === 0) return null;
  return (
    <section className="py-2">
      <div className="flex min-h-9 items-center justify-between gap-3 px-5 pt-2">
        <h2 className="flex items-center gap-2 font-sans text-xs font-semibold text-muted-foreground">
          {title}
          <span className="tabular-nums">{entries.length}</span>
        </h2>
        {action}
      </div>
      <ul>
        {entries.map(({ id, icon: Icon, title: heading, body, time, href, unread }, index) => {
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
                <span className={cn("block break-words", (urgent || unread) && "font-medium")}>
                  {heading}
                  {unread ? <span className="sr-only">, unread</span> : null}
                </span>
                <span className="block text-muted-foreground">{body}</span>
              </span>
              {unread ? (
                <span aria-hidden className="mt-2 size-2 shrink-0 rounded-full bg-accent" />
              ) : null}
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
          const linkStyles = cn(styles, "group transition-colors hover:bg-muted/60");
          return (
            <li
              key={id}
              className="animate-enter"
              style={{ animationDelay: `${Math.min(index, 8) * 45}ms` }}
            >
              {href && unread ? (
                <UnreadLink id={unread} href={href} className={linkStyles}>
                  {content}
                </UnreadLink>
              ) : href ? (
                <Link href={href} className={linkStyles}>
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
