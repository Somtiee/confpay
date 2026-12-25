import type { Metadata } from "next";
import { PlannedModule } from "@/components/workspace/planned-module";
import { employerModules } from "@/config/modules";
import { requireWorkspace } from "@/server/auth/session";

export const metadata: Metadata = { title: employerModules.reports.label };

export default async function ReportsPage() {
  await requireWorkspace("employer");
  return <PlannedModule module={employerModules.reports} />;
}
