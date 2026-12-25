import type { ReactNode } from "react";
import { WorkspaceShell } from "@/components/workspace/workspace-shell";
import { requireWorkspace } from "@/server/auth/session";

export default async function EmployerLayout({ children }: { children: ReactNode }) {
  const access = await requireWorkspace("employer");
  return (
    <WorkspaceShell workspace="employer" {...access}>
      {children}
    </WorkspaceShell>
  );
}
