import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { MotionProvider } from "@/components/motion/motion-provider";
import { themeScript } from "@/components/theme/theme";
import { clientEnv } from "@/env/client";
import { visitorScript } from "@/features/visitor/visitor";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(clientEnv.NEXT_PUBLIC_SITE_URL),
  title: { default: "CONFPAY: confidential payroll", template: "%s | CONFPAY" },
  description:
    "Pay employees and contractors on BNB Chain without publishing what anyone earns. Confidential payroll, intelligent payouts.",
  icons: [
    { url: "/brand/confpay-mark-light.png", media: "(prefers-color-scheme: light)" },
    { url: "/brand/confpay-mark-dark.png", media: "(prefers-color-scheme: dark)" },
  ],
};

export const viewport: Viewport = {
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f7f8fa" },
    { media: "(prefers-color-scheme: dark)", color: "#08090c" },
  ],
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    // The scripts set data attributes before React loads, so those may differ.
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript + visitorScript }} />
        <noscript>
          <style>{"[data-reveal]{opacity:1!important;transform:none!important}"}</style>
        </noscript>
      </head>
      <body>
        <MotionProvider>{children}</MotionProvider>
      </body>
    </html>
  );
}
