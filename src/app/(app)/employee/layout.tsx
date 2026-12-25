import type { ReactNode } from "react";
import { WorkspaceShell } from "@/components/workspace/workspace-shell";
import { requireWorkspace } from "@/server/auth/session";

export default async function EmployeeLayout({ children }: { children: ReactNode }) {
  const access = await requireWorkspace("employee");
  return (
    <WorkspaceShell workspace="employee" {...access}>
      {children}
    </WorkspaceShell>
  );
}
