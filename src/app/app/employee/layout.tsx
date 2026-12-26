import type { ReactNode } from "react";
import { EmployeeShell } from "@/components/workspace/employee-shell";
import { UpgradeNotice } from "@/components/workspace/upgrade-notice";
import { requireWorkspace } from "@/server/auth/session";
import { databaseIsCurrent } from "@/server/supabase/upgrade";

export default async function EmployeeLayout({ children }: { children: ReactNode }) {
  const workspace = await requireWorkspace("employee");
  const current = await databaseIsCurrent();
  return <EmployeeShell {...workspace}>{current ? children : <UpgradeNotice />}</EmployeeShell>;
}
