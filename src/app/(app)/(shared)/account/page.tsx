import type { Metadata } from "next";
import { PlannedModule } from "@/components/workspace/planned-module";
import { sharedModules } from "@/config/modules";
import { requireAnyWorkspace } from "@/server/auth/session";

export const metadata: Metadata = { title: sharedModules.account.label };

export default async function AccountPage() {
  await requireAnyWorkspace();
  return <PlannedModule module={sharedModules.account} />;
}
