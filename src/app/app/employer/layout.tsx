import type { ReactNode } from "react";
import { EmployerShell } from "@/components/workspace/employer-shell";
import { UpgradeNotice } from "@/components/workspace/upgrade-notice";
import { requireWorkspace } from "@/server/auth/session";
import { databaseHas } from "@/server/supabase/upgrade";

export default async function EmployerLayout({ children }: { children: ReactNode }) {
  const workspace = await requireWorkspace("employer");
  const current = await databaseHas("payroll_calendars");
  return (
    <EmployerShell {...workspace}>
      {current ? children : <UpgradeNotice migration="20261231000000_payroll" />}
    </EmployerShell>
  );
}
