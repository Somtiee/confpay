import { formatDate } from "@/lib/format-date";
import type { ReactNode } from "react";
import type { Announcement } from "./queries";

export const AnnouncementList = ({
  announcements,
  action,
}: {
  announcements: readonly Announcement[];
  /** What can be done with each, for those who post them. */
  action?: (announcement: Announcement) => ReactNode;
}) => (
  <ul className="divide-y">
    {announcements.map((announcement) => (
      <li key={announcement.id} className="flex items-start gap-3 px-5 py-4 text-sm">
        <div className="min-w-0 flex-1">
          <h3 className="font-sans font-semibold break-words">{announcement.title}</h3>
          <p className="text-xs text-muted-foreground">{formatDate(announcement.created_at)}</p>
          <p className="mt-2 break-words whitespace-pre-line">{announcement.body}</p>
        </div>
        {action?.(announcement)}
      </li>
    ))}
  </ul>
);
