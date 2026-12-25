import type { ReactNode } from "react";
import { WorkspaceShell } from "@/components/workspace/workspace-shell";
import { requireAnyWorkspace } from "@/server/auth/session";

export default async function SharedLayout({ children }: { children: ReactNode }) {
  return <WorkspaceShell {...await requireAnyWorkspace()}>{children}</WorkspaceShell>;
}
