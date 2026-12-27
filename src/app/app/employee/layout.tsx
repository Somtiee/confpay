import type { ReactNode } from "react";
import { EmployeeShell } from "@/components/workspace/employee-shell";
import { UpgradeNotice } from "@/components/workspace/upgrade-notice";
import { requireWorkspace } from "@/server/auth/session";
import { databaseHas } from "@/server/supabase/upgrade";

export default async function EmployeeLayout({ children }: { children: ReactNode }) {
  const workspace = await requireWorkspace("employee");
  const current = await databaseHas("announcements");
  return (
    <EmployeeShell {...workspace}>
      {current ? children : <UpgradeNotice migration="20270103000000_employee_portal" />}
    </EmployeeShell>
  );
}
