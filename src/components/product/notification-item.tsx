import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

/** One entry in the notification centre. Put these in a `ul`. */
export function NotificationItem({
  icon: Icon,
  title,
  children,
  time,
  unread = false,
}: {
  icon: LucideIcon;
  title: string;
  children: ReactNode;
  time: string;
  unread?: boolean;
}) {
  return (
    <li className="flex gap-3 px-4 py-3.5 text-sm">
      <span className="relative flex size-8 shrink-0 items-center justify-center rounded-sm bg-muted">
        <Icon aria-hidden className="size-4" />
        {unread ? (
          <span className="absolute -top-0.5 -right-0.5 size-2.5 rounded-full border-2 border-surface bg-accent" />
        ) : null}
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-medium">
          {unread ? <span className="sr-only">Unread: </span> : null}
          {title}
        </p>
        <p className="text-muted-foreground">{children}</p>
      </div>
      <time className="shrink-0 text-xs leading-5 text-muted-foreground">{time}</time>
    </li>
  );
}
