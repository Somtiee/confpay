import type { ReactNode } from "react";
import { AuthAside } from "@/components/auth-aside";
import { FocusedLayout } from "@/components/focused-layout";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return <FocusedLayout aside={<AuthAside />}>{children}</FocusedLayout>;
}
