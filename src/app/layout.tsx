import type { Metadata } from "next";
import type { ReactNode } from "react";
import { clientEnv } from "@/env/client";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(clientEnv.NEXT_PUBLIC_SITE_URL),
  title: { default: "CONFPAY: confidential payroll", template: "%s | CONFPAY" },
  description:
    "Pay employees and contractors on BNB Chain without publishing what anyone earns. Confidential payroll, intelligent payouts.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
