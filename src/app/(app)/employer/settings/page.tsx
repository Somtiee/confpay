import type { Metadata } from "next";
import { PlannedModule } from "@/components/workspace/planned-module";
import { employerModules } from "@/config/modules";
import { requireWorkspace } from "@/server/auth/session";

export const metadata: Metadata = { title: employerModules.settings.label };

export default async function SettingsPage() {
  await requireWorkspace("employer");
  return <PlannedModule module={employerModules.settings} />;
}
