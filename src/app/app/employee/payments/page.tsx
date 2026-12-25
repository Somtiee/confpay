import type { Metadata } from "next";
import { PlannedModule } from "@/components/workspace/planned-module";
import { employeeModules } from "@/config/modules";
import { requireWorkspace } from "@/server/auth/session";

export const metadata: Metadata = { title: employeeModules.payments.label };

export default async function PaymentsPage() {
  await requireWorkspace("employee");
  return <PlannedModule module={employeeModules.payments} title="No payments yet" />;
}
