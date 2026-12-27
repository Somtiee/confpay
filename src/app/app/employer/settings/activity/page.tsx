import type { Metadata } from "next";
import { Card } from "@/components/ui/card";
import { pageHref, PageLinks } from "@/components/ui/page-bar";
import { readsAuditLog } from "@/features/access/roles";
import { getActivityPage } from "@/features/activity/activity";
import { ActivityList } from "@/features/activity/activity-list";
import { pageFrom } from "@/lib/pages";
import { requireWorkspace } from "@/server/auth/session";

export const metadata: Metadata = { title: "Activity" };

const SIZE = 20;

export default async function ActivityPage({
  searchParams,
}: PageProps<"/app/employer/settings/activity">) {
  const { membership } = await requireWorkspace("employer", readsAuditLog);
  const entries = await getActivityPage(membership.organisationId, {
    page: pageFrom((await searchParams).page),
    size: SIZE,
  });
  return (
    <>
      <p className="mb-5 text-muted-foreground">
        Changes to roles, invitations, wallets and payment control, newest first. Entries cannot be
        edited or deleted in CONFPAY.
      </p>
      <Card id="activity">
        <ActivityList entries={entries.rows} />
        <PageLinks
          {...entries}
          size={SIZE}
          href={(to) => pageHref("/app/employer/settings/activity", "activity", to)}
        />
      </Card>
    </>
  );
}
