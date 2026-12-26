import type { ReactNode } from "react";
import { EmployerShell } from "@/components/workspace/employer-shell";
import { UpgradeNotice } from "@/components/workspace/upgrade-notice";
import { requireWorkspace } from "@/server/auth/session";
import { databaseIsCurrent } from "@/server/supabase/upgrade";

export default async function EmployerLayout({ children }: { children: ReactNode }) {
  const workspace = await requireWorkspace("employer");
  const current = await databaseIsCurrent();
  return <EmployerShell {...workspace}>{current ? children : <UpgradeNotice />}</EmployerShell>;
}
