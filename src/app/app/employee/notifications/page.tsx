import type { Metadata } from "next";
import { PlannedModule } from "@/components/workspace/planned-module";
import { employeeModules } from "@/config/modules";
import { requireWorkspace } from "@/server/auth/session";

export const metadata: Metadata = { title: employeeModules.notifications.label };

export default async function NotificationsPage() {
  await requireWorkspace("employee");
  return <PlannedModule module={employeeModules.notifications} title="No notifications yet" />;
}
