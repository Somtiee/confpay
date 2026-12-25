import type { Metadata } from "next";
import { PlannedModule } from "@/components/workspace/planned-module";
import { sharedModules } from "@/config/modules";
import { requireAnyWorkspace } from "@/server/auth/session";

export const metadata: Metadata = { title: sharedModules.notifications.label };

export default async function NotificationsPage() {
  await requireAnyWorkspace();
  return <PlannedModule module={sharedModules.notifications} />;
}
