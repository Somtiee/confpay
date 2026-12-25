import type { Metadata } from "next";
import { PlannedModule } from "@/components/workspace/planned-module";
import { employeeModules } from "@/config/modules";
import { requireWorkspace } from "@/server/auth/session";

export const metadata: Metadata = { title: employeeModules.payslips.label };

export default async function PayslipsPage() {
  await requireWorkspace("employee");
  return <PlannedModule module={employeeModules.payslips} title="No payslips yet" />;
}
