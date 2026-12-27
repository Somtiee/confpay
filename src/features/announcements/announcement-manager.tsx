import type { ReactNode } from "react";
import { ActionButton } from "@/components/action-button";
import { Card, CardHeader } from "@/components/ui/card";
import { removeAnnouncement } from "./actions";
import { AnnouncementList } from "./announcement-list";
import type { Announcement } from "./queries";

/** What was announced, for those who may take it back. */
export const AnnouncementManager = ({
  announcements,
  pages,
}: {
  announcements: readonly Announcement[];
  /** The way to the others. */
  pages: ReactNode;
}) => (
  <Card id="announcements" className="mt-4">
    <CardHeader title="Announcements" hint="Everyone who is paid here can read these" />
    <AnnouncementList
      announcements={announcements}
      action={({ id, title }) => (
        <ActionButton
          variant="ghost"
          size="sm"
          action={removeAnnouncement.bind(null, id)}
          pendingLabel="Removing…"
          aria-label={`Remove ${title}`}
        >
          Remove
        </ActionButton>
      )}
    />
    {pages}
  </Card>
);
