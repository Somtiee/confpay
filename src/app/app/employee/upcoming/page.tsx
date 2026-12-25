import type { Metadata } from "next";
import { PlannedModule } from "@/components/workspace/planned-module";
import { employeeModules } from "@/config/modules";
import { requireWorkspace } from "@/server/auth/session";

export const metadata: Metadata = { title: employeeModules.upcoming.label };

export default async function UpcomingPage() {
  await requireWorkspace("employee");
  return <PlannedModule module={employeeModules.upcoming} title="Nothing scheduled yet" />;
}
