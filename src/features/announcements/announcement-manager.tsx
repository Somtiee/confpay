import type { ReactNode } from "react";
import { ActionButton } from "@/components/action-button";
import { Card, CardHeader } from "@/components/ui/card";
import type { Progress } from "@/features/mail/queries";
import { removeAnnouncement } from "./actions";
import { AnnouncementList } from "./announcement-list";
import { AUDIENCES } from "./audience";
import type { Announcement } from "./queries";

/** What was announced, for those who may take it back. */
export const AnnouncementManager = ({
  announcements,
  pages,
  progress,
}: {
  announcements: readonly Announcement[];
  /** The way to the others. */
  pages: ReactNode;
  /** How the emails about them went. */
  progress: Readonly<Record<string, Progress>>;
}) => (
  <Card id="announcements" className="mt-4">
    <CardHeader title="Announcements" hint="The people you pay can read these" />
    <AnnouncementList
      announcements={announcements}
      note={({ id, audience, byEmail }) => {
        const { sent = 0, waiting = 0, failed = 0 } = progress[id] ?? {};
        return [
          `, to ${AUDIENCES[audience].toLowerCase()}`,
          byEmail && `, ${sent} by email`,
          waiting > 0 && `, ${waiting} waiting`,
          failed > 0 && `, ${failed} not sent`,
        ]
          .filter(Boolean)
          .join("");
      }}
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
