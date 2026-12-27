import { CheckCheck, ChevronRight, type LucideIcon } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { EmptyState } from "@/components/ui/empty-state";
import { PagedList } from "@/components/ui/paged-list";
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
  newsTotal = news.length,
  newsPages,
  logTotal = log.length,
  logPages,
  action,
  quiet,
}: {
  todo: readonly Notification[];
  /** One page of it. */
  news: readonly Notification[];
  newsTotal?: number;
  newsPages?: ReactNode;
  /** What anyone did, for those who may read that. */
  log?: readonly Notification[];
  logTotal?: number;
  logPages?: ReactNode;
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
      <Group title="Needs you" entries={todo} total={todo.length} urgent />
      <Group
        title="For you"
        id="news"
        entries={news}
        total={newsTotal}
        pages={newsPages}
        action={action}
      />
      <Group
        title="In your organisation"
        id="log"
        entries={log}
        total={logTotal}
        pages={logPages}
      />
    </div>
  );
}

function Group({
  title,
  id,
  entries,
  total,
  pages,
  urgent = false,
  action,
}: {
  title: string;
  id?: string;
  total: number;
  /** The way to its other pages. Without, they are all here and it does that by itself. */
  pages?: ReactNode;
  entries: readonly Notification[];
  urgent?: boolean;
  action?: ReactNode;
}) {
  if (entries.length === 0) return null;
  return (
    <section id={id} className="pt-2">
      <div className="flex min-h-9 items-center justify-between gap-3 px-5 pt-2">
        <h2 className="flex items-center gap-2 font-sans text-xs font-semibold text-muted-foreground">
          {title}
          <span className="tabular-nums">{total}</span>
        </h2>
        {action}
      </div>
      <PagedList size={pages === undefined ? 8 : entries.length} className="pb-2">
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
      </PagedList>
      {pages}
    </section>
  );
}
