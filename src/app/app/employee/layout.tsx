import type { ReactNode } from "react";
import { EmployeeShell } from "@/components/workspace/employee-shell";
import { requireWorkspace } from "@/server/auth/session";

export default async function EmployeeLayout({ children }: { children: ReactNode }) {
  return <EmployeeShell {...await requireWorkspace("employee")}>{children}</EmployeeShell>;
}
