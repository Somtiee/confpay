import type { ReactNode } from "react";
import { Logo } from "@/components/brand/logo";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto flex min-h-dvh max-w-sm flex-col px-4 py-6">
      <Logo />
      <main className="flex flex-1 flex-col justify-center py-12">{children}</main>
    </div>
  );
}
