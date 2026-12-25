import type { Metadata } from "next";
import { Card } from "@/components/ui/card";
import { readsAuditLog } from "@/features/access/roles";
import { getActivity } from "@/features/activity/activity";
import { ActivityList } from "@/features/activity/activity-list";
import { requireWorkspace } from "@/server/auth/session";

export const metadata: Metadata = { title: "Activity" };

const LIMIT = 100;

export default async function ActivityPage() {
  const { membership } = await requireWorkspace("employer", readsAuditLog);
  const entries = await getActivity(membership.organisationId, LIMIT);
  return (
    <>
      <p className="mb-5 text-muted-foreground">
        Changes to roles, invitations, wallets and payment control, newest first. Entries cannot be
        edited or deleted in CONFPAY.
        {entries.length === LIMIT ? ` The last ${LIMIT} are shown.` : ""}
      </p>
      <Card>
        <ActivityList entries={entries} />
      </Card>
    </>
  );
}
