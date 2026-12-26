import { Bell } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { countUnread } from "@/features/notifications/queries";

/** The bell, with a dot while something is unread. */
export async function NotificationBell({
  organisationId,
  href,
}: {
  organisationId: string;
  href: Route;
}) {
  const unread = await countUnread(organisationId);
  return (
    <Button variant="ghost" size="icon" asChild className="relative">
      <Link href={href} aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"}>
        <Bell aria-hidden />
        {unread ? (
          <span
            aria-hidden
            className="absolute top-2 right-2 size-2.5 rounded-full border-2 border-background bg-accent"
          />
        ) : null}
      </Link>
    </Button>
  );
}
