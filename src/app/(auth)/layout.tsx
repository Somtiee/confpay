import type { ReactNode } from "react";
import { FocusedLayout } from "@/components/focused-layout";
import { PayslipDemo } from "@/components/marketing/payslip-demo";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <FocusedLayout
      aside={
        <div className="mx-auto w-full max-w-md">
          <p className="mb-8 font-display text-title font-semibold text-balance">
            Only the people a payment concerns can read it.
          </p>
          <PayslipDemo />
        </div>
      }
    >
      {children}
    </FocusedLayout>
  );
}
