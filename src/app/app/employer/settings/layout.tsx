import type { ReactNode } from "react";
import { PageHeading } from "@/components/page-heading";
import { employerModules } from "@/config/modules";
import { readsAuditLog } from "@/features/access/roles";
import { SettingsNav } from "@/features/organisation/settings-nav";
import { requireWorkspace } from "@/server/auth/session";

export default async function SettingsLayout({ children }: { children: ReactNode }) {
  const { membership } = await requireWorkspace("employer");
  return (
    <>
      <PageHeading title={employerModules.settings.label} />
      <SettingsNav showActivity={readsAuditLog(membership.role)} />
      {children}
    </>
  );
}
