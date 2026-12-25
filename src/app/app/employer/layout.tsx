import type { ReactNode } from "react";
import { EmployerShell } from "@/components/workspace/employer-shell";
import { requireWorkspace } from "@/server/auth/session";

export default async function EmployerLayout({ children }: { children: ReactNode }) {
  return <EmployerShell {...await requireWorkspace("employer")}>{children}</EmployerShell>;
}
